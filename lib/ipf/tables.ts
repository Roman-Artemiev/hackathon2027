import columns from "./columns.json";
import { configIndex, lastTs } from "./configs";
import { buildNetwork, hostsOn, isUplinkIdx, portUp, siteGateway, type Device, type Network } from "./network";
import { hostnameHint, type Row, type TableQuery } from "./query";
import { hex, int, mac, numId, rngFrom, uuid } from "./rng";
import { SNAPSHOTS, resolveSnapshot, type Snapshot } from "./snapshots";

// Row providers for the IP Fabric tables the mock serves. Rows are generated on demand.

export const COLUMNS = columns as Record<string, string[]>;

let net: Network | null = null;
export const network = () => (net ??= buildNetwork(1));

export type Ctx = { snap: Snapshot; net: Network; query: TableQuery };

/** Devices that exist in a snapshot: "added" only in the last one, "removed" only before it. */
export function devicesIn(snap: Snapshot, n: Network = network()): Device[] {
  return n.devices.filter((d) => (d.lifecycle === "added" ? snap.isLast : d.lifecycle === "removed" ? !snap.isLast : true));
}

const DOMAIN = "albamart.local";
const loginType = (d: Device) => (d.p.family === "aci" || d.p.family === "viptela" ? "api" : "ssh");

function deviceRow(d: Device, snap: Snapshot): Row {
  const r = rngFrom(`disc:${d.hostname}:${snap.num}`);
  const discStart = snap.tsStart + int(r, 5, 1800) * 1000;
  const dur = int(r, 4, 90);
  const memTotal = Math.round(d.p.memGb * 1024 ** 3);
  return {
    hostname: d.hostname,
    siteName: d.site.siteName,
    rd: null,
    stpDomain: d.hostPorts ? numId(`stp:${d.site.siteName}`) : null,
    sn: d.sn,
    snHw: d.snHw,
    devLabels: [],
    id: d.id,
    loginIp: d.loginIp,
    loginIpv4: d.loginIp,
    loginIpv6: null,
    objectId: null,
    loginType: loginType(d),
    uptime: Math.max(60, d.uptime - Math.round((lastTs - snap.tsStart) / 1000)),
    reload: null,
    memoryUtilization: d.memUtil,
    memoryTotalBytes: memTotal,
    memoryUsedBytes: Math.round((memTotal * d.memUtil) / 100),
    vendor: d.p.vendor,
    family: d.p.family,
    platform: d.p.platform,
    model: d.p.model,
    configReg: d.p.family === "ios" || d.p.family === "ios-xe" ? "0x2102" : null,
    version: d.version,
    image: d.p.image,
    processor: d.p.processor,
    devType: d.p.devType,
    hostnameOriginal: d.hostname,
    hostnameProcessed: d.hostname,
    domain: DOMAIN,
    fqdn: `${d.hostname}.${DOMAIN}`,
    stack: false,
    slug: null,
    tsDiscoveryStart: discStart,
    tsDiscoveryEnd: discStart + dur * 1000,
    secDiscoveryDuration: dur,
    credentialsNotes: null,
    icon: d.p.icon ?? null,
    loginPort: loginType(d) === "ssh" ? 22 : 443,
    taskKey: uuid(`task:${d.hostname}:${snap.num}`),
  };
}

function* deviceRows(c: Ctx) {
  const h = hostnameHint(c.query.filters);
  for (const d of devicesIn(c.snap, c.net)) if (!h || d.hostname.toLowerCase() === h.toLowerCase()) yield deviceRow(d, c.snap);
}

const speedBits = (s: string) => Number(s.replace(/\D/g, "")) * (s.includes("G") ? 1e9 : 1e6);

function* interfaceRows(c: Ctx) {
  const h = hostnameHint(c.query.filters);
  for (const d of devicesIn(c.snap, c.net)) {
    if (h && d.hostname.toLowerCase() !== h.toLowerCase()) continue;
    for (let i = 0; i < d.p.ports; i++) {
      const up = isUplinkIdx(d, i);
      const link = d.ports.get(i);
      const isUp = portUp(d, i);
      const speed = d.p.speed(up);
      const name = d.p.ifName(i, up);
      const r = rngFrom(`if:${d.hostname}:${i}`);
      yield {
        hostname: d.hostname,
        deviceId: d.id,
        intName: name,
        intNameAlias: null,
        nameOriginal: d.p.ifLong(i, up),
        siteName: d.site.siteName,
        l1: isUp ? "up" : "down",
        l2: isUp ? "up" : "down",
        lastStatusChange: Math.round(int(r, 3600, d.uptime)),
        reason: !isUp && !d.hostPorts ? "admin" : null,
        dscr: link ? `to ${link.remote.hostname} ${link.remote.p.ifName(link.remoteIdx, true)}` : null,
        mac: mac(`${d.hostname}:if:${i}`),
        duplex: isUp ? "full" : null,
        speed: isUp ? speed : null,
        bandwidth: speedBits(speed),
        speedValue: isUp ? speedBits(speed) : null,
        speedType: isUp ? "auto" : null,
        media: up ? "SFP" : "RJ45",
        errDisabled: null,
        mtu: d.site.kind === "dc" ? 9216 : 1500,
        primaryIp: null,
        hasTransceiver: up && isUp,
        transceiverType: up && isUp ? (speed.startsWith("100") ? "QSFP-100G-SR4" : "SFP-10G-SR") : null,
        transceiverSn: up && isUp ? `FNS${hex(`xcvr:${d.hostname}:${i}`, 8).toUpperCase()}` : null,
        transceiverPn: null,
        slug: null,
        sn: d.sn,
        snHw: d.snHw,
        stackMemberSn: null,
        clearingValue: null,
        clearingType: null,
        lastInputValue: isUp ? int(r, 0, 59) : null,
        lastInputType: isUp ? "s" : null,
        lastOutputValue: isUp ? int(r, 0, 59) : null,
        lastOutputType: isUp ? "s" : null,
        intLabels: [],
        id: numId(`if:${d.hostname}:${i}`),
        devLabels: [],
        loginIp: d.loginIp,
        loginType: loginType(d),
        rel: null,
      };
    }
  }
}

function* siteRows(c: Ctx) {
  const by = new Map<string, Device[]>();
  for (const d of devicesIn(c.snap, c.net)) by.set(d.site.siteName, [...(by.get(d.site.siteName) ?? []), d]);
  for (const s of c.net.sites) {
    const ds = by.get(s.siteName);
    if (!ds) continue;
    const r = rngFrom(`site:${s.siteName}`);
    yield {
      siteName: s.siteName,
      devicesCount: ds.length,
      usersCount: ds.filter((d) => d.hostPorts).length * int(r, 18, 30),
      stpDCount: 1,
      switchesCount: ds.filter((d) => d.p.devType.includes("switch") || d.p.devType.startsWith("aci")).length,
      vlanCount: s.kind === "dc" ? 24 : 7,
      rDCount: 1,
      routersCount: ds.filter((d) => d.p.devType === "router").length,
      networksCount: int(r, 8, 40),
      id: s.id,
      rDomains: [],
      stpDomains: [],
    };
  }
}

function* configurationRows(c: Ctx) {
  const idx = configIndex(c.net);
  const present = new Set(devicesIn(c.snap, c.net).map((d) => d.hostname));
  for (const v of idx.rows) {
    if (!present.has(v.device.hostname)) continue;
    yield {
      id: numId(`cfgrow:${v.hash}`),
      sn: v.device.sn,
      hostname: v.device.hostname,
      lastChangeAt: v.lastChangeAt,
      lastCheckAt: v.version === "current" ? SNAPSHOTS[0].tsStart : v.lastChangeAt,
      reason: v.version === "current" ? "changed" : "new",
      status: "saved",
      hash: v.hash,
      relatedHash: v.relatedHash,
    };
  }
}

/** Device inventory changes between two snapshots (added / removed / changed). */
function* changeRows(c: Ctx) {
  const bv = (c.query.bindVariables ?? {}) as Record<string, unknown>;
  const after = bv.after ? resolveSnapshot(String(bv.after)) : c.snap;
  const before = bv.before ? resolveSnapshot(String(bv.before)) : SNAPSHOTS[SNAPSHOTS.indexOf(after) + 1] ?? after;
  const a = new Map(devicesIn(after, c.net).map((d) => [d.hostname, d]));
  const b = new Map(devicesIn(before, c.net).map((d) => [d.hostname, d]));
  const row = (d: Device, status: string, snap: Snapshot) => {
    const dev = deviceRow(d, snap);
    return { id: numId(`chg:${d.hostname}:${status}`), status, hostname: d.hostname, sn: d.sn, loginIp: d.loginIp, loginIpv4: d.loginIp, loginIpv6: null, image: dev.image, configReg: dev.configReg, processor: dev.processor, reload: null, version: d.version, uptime: dev.uptime };
  };
  for (const [h, d] of a) if (!b.has(h)) yield row(d, "added", after);
  for (const [h, d] of b) if (!a.has(h)) yield row(d, "removed", before);
}

function* hostRows(c: Ctx) {
  for (const d of devicesIn(c.snap, c.net)) {
    const gw = siteGateway(c.net, d.site);
    for (const h of hostsOn(c.net, d)) {
      yield {
        ip: h.ip,
        vrf: "",
        dnsName: h.dnsName,
        siteName: d.site.siteName,
        edges: [{ hostname: d.hostname, intName: d.p.ifName(h.portIdx, false), sn: d.sn }],
        gateways: gw ? [{ hostname: gw.hostname, sn: gw.sn }] : [{ hostname: d.hostname, sn: d.sn }],
        accessPoints: [],
        mac: h.mac,
        vendor: h.vendor,
        vlan: h.vlan,
        id: numId(`host:${h.ip}`),
        type: h.kind === "server" ? "static" : "dhcp",
        uniqId: numId(`hostu:${h.ip}:${h.mac}`),
      };
    }
  }
}

export function snapshotRow(s: Snapshot, n: Network = network()): Row {
  const ds = devicesIn(s, n);
  const prev = SNAPSHOTS[SNAPSHOTS.indexOf(s) + 1];
  const prevNames = prev ? new Set(devicesIn(prev, n).map((d) => d.hostname)) : null;
  const names = new Set(ds.map((d) => d.hostname));
  const ifCount = ds.reduce((a, d) => a + d.p.ports, 0);
  return {
    id: s.id,
    creatorUsername: s.isLast ? "j.novak" : null,
    status: "done",
    finishStatus: "done",
    state: "loaded",
    loadedSize: 180_000_000 + ds.length * 41_000,
    unloadedSize: 22_000_000 + ds.length * 5_000,
    name: s.name,
    note: null,
    sites: [...new Set(ds.map((d) => d.site.siteName))],
    fromArchive: false,
    loading: false,
    locked: s.locked,
    deviceAddedCount: prevNames ? ds.filter((d) => !prevNames.has(d.hostname)).length : 0,
    deviceRemovedCount: prevNames ? [...prevNames].filter((h) => !names.has(h)).length : 0,
    interfaceActiveCount: Math.round(ifCount * 0.55),
    interfaceCount: ifCount,
    interfaceEdgeCount: Math.round(ifCount * 0.4),
    totalDevCount: ds.length,
    isLastSnapshot: s.isLast,
    tsChange: s.tsEnd,
    tsEnd: s.tsEnd,
    tsStart: s.tsStart,
    userCount: ds.filter((d) => d.hostPorts).length * 22,
  };
}

function* snapshotRows(c: Ctx) {
  for (const s of SNAPSHOTS) yield snapshotRow(s, c.net);
}

export const TABLES: Record<string, (c: Ctx) => Iterable<Row>> = {
  "inventory/devices": deviceRows,
  "inventory/sites": siteRows,
  "inventory/interfaces": interfaceRows,
  "management/configuration": configurationRows,
  "management/changes/devices": changeRows,
  "management/snapshots": snapshotRows,
  "addressing/hosts": hostRows,
};
