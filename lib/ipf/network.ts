import { scenario } from "../scenario";
import { CITIES, HOST_VENDORS, PLATFORMS, type Platform } from "./catalog";
import { chance, hex, int, intToIp, ipAdd, ipToInt, mac, numId, pick, rngFrom } from "./rng";

// "AlbaMart CZ": a synthetic grocery chain modelled on IP Fabric's public Albert CZ case study
// (350+ stores, 1,500+ devices, multi-vendor, ACI, SD-WAN). The demo DC (Prague-1) reuses
// data/scenario.json hostnames so the Grinch (SW-14, rack 7) lives inside the big network.

export const COMPANY = "AlbaMart CZ";

export type SiteKind = "dc" | "hq" | "logistics" | "supermarket" | "hypermarket";

export type Site = {
  id: string;
  siteName: string;
  kind: SiteKind;
  city: string;
  base: number; // site supernet as int
  storeNo?: number;
  eigrp?: boolean;
};

export type Device = {
  id: string;
  sn: string;
  snHw: string;
  hostname: string;
  site: Site;
  role: string;
  p: Platform;
  version: string;
  loginIp: string;
  uptime: number;
  memUtil: number;
  rack: string | null;
  lifecycle?: "added" | "removed";
  ports: Map<number, { remote: Device; remoteIdx: number }>;
  downNext: number;
  upNext: number;
  /** For hosts: which access ports carry an end host. */
  hostPorts: boolean;
};

export type Link = { a: Device; ai: number; b: Device; bi: number };

export type Host = {
  ip: string;
  mac: string;
  dnsName: string | null;
  vendor: string;
  vlan: number;
  kind: string;
  edge: Device;
  portIdx: number;
};

export type Network = {
  scale: number;
  sites: Site[];
  devices: Device[];
  byHost: Map<string, Device>;
  bySite: Map<string, Device[]>;
  links: Link[];
};

// Store VLAN plan (offsets inside each store /22).
export const STORE_VLANS = [
  { id: 10, name: "POS", off: 0, size: 64, kind: "pos" },
  { id: 20, name: "BACKOFFICE", off: 64, size: 64, kind: "office" },
  { id: 30, name: "STAFF-WIFI-SCANNERS", off: 128, size: 128, kind: "scanner" },
  { id: 40, name: "SELF-CHECKOUT-ESL", off: 256, size: 128, kind: "selfcheckout" },
  { id: 50, name: "CCTV-IOT-HVAC", off: 384, size: 128, kind: "cctv" },
  { id: 60, name: "GUEST-WIFI", off: 512, size: 256, kind: "guest" },
  { id: 99, name: "MGMT", off: 1008, size: 16, kind: "mgmt" },
] as const;

export const CAMPUS_VLANS = [
  { id: 110, name: "USERS", kind: "office" },
  { id: 120, name: "VOICE", kind: "office" },
  { id: 130, name: "PRINTERS", kind: "office" },
  { id: 150, name: "IOT-BMS", kind: "iot" },
  { id: 199, name: "MGMT", kind: "mgmt" },
] as const;

function weightedCities(): string[] {
  return CITIES.flatMap(([c, w]) => Array(w).fill(c) as string[]);
}

export function buildNetwork(scale = 1): Network {
  const sites: Site[] = [];
  const devices: Device[] = [];
  const links: Link[] = [];

  const site = (s: Omit<Site, "id">) => {
    const full = { ...s, id: numId(`site:${s.siteName}`) };
    sites.push(full);
    return full;
  };

  const add = (
    st: Site,
    hostname: string,
    pkey: keyof typeof PLATFORMS,
    loginIp: string,
    opts: { role: string; rack?: string; lifecycle?: Device["lifecycle"]; hostPorts?: boolean } = { role: "access" },
  ) => {
    const p = PLATFORMS[pkey];
    const r = rngFrom(`dev:${hostname}`);
    const snHw =
      p.vendor === "cisco"
        ? `${pick(r, ["FDO", "FOC", "FCW", "JAE", "FJC"])}${int(r, 20, 28)}${String(int(r, 10, 52)).padStart(2, "0")}${hex(`sn:${hostname}`, 4).toUpperCase()}`
        : p.vendor === "paloalto"
          ? `0${int(r, 10000, 99999)}${int(r, 1000000, 9999999)}`
          : p.vendor === "fortinet"
            ? `FG${p.model.replace(/\D/g, "")}F${hex(`sn:${hostname}`, 9).toUpperCase()}`
            : p.vendor === "aruba"
              ? `SG${int(r, 1, 9)}${hex(`sn:${hostname}`, 7).toUpperCase()}`
              : hex(`sn:${hostname}`, 12);
    const d: Device = {
      id: numId(`device:${hostname}`),
      sn: snHw,
      snHw,
      hostname,
      site: st,
      role: opts.role,
      p,
      version: pick(r, p.versions),
      loginIp,
      uptime: int(r, 3 * 86400, 420 * 86400),
      memUtil: Math.round((25 + r() * 55) * 100) / 100,
      rack: opts.rack ?? null,
      lifecycle: opts.lifecycle,
      ports: new Map(),
      downNext: 0,
      upNext: p.ports - p.uplinks,
      hostPorts: opts.hostPorts ?? false,
    };
    devices.push(d);
    return d;
  };

  const allocDown = (d: Device) => {
    while (d.ports.has(d.downNext)) d.downNext++;
    if (d.downNext >= d.p.ports) throw new Error(`out of ports on ${d.hostname}`);
    return d.downNext++;
  };
  const allocUp = (d: Device) => {
    while (d.upNext < d.p.ports && d.ports.has(d.upNext)) d.upNext++;
    if (d.upNext >= d.p.ports) return allocDown(d);
    return d.upNext++;
  };
  /** child's uplink → parent's downlink */
  const link = (child: Device, parent: Device, peer = false) => {
    const ai = allocUp(child);
    const bi = peer ? allocUp(parent) : allocDown(parent);
    child.ports.set(ai, { remote: parent, remoteIdx: bi });
    parent.ports.set(bi, { remote: child, remoteIdx: ai });
    links.push({ a: child, ai, b: parent, bi });
  };

  // ---------------- Prague-1: classic DC, hosts the demo scenario ----------------
  const dc1 = site({ siteName: scenario.site, kind: "dc", city: "PRAHA", base: ipToInt("10.0.0.0") });
  const sc = new Map(scenario.devices.map((d) => [d.hostname, d]));
  const ipOf = (h: string, fallback: string) => sc.get(h)?.ip ?? fallback;

  const edge1 = add(dc1, "EDGE-RTR-1", "asr1k", ipOf("EDGE-RTR-1", "10.0.0.1"), { role: "internet-edge", rack: "R0" });
  const edge2 = add(dc1, "EDGE-RTR-2", "asr1k", "10.0.0.4", { role: "internet-edge", rack: "R0" });
  const fw1 = add(dc1, "FW-1", "pa5450", ipOf("FW-1", "10.0.0.2"), { role: "dc-firewall", rack: "R0" });
  const fw2 = add(dc1, "FW-2", "pa5450", "10.0.0.5", { role: "dc-firewall", rack: "R0" });
  const core1 = add(dc1, "CORE-1", "n9k9504", ipOf("CORE-1", "10.0.0.3"), { role: "core", rack: "R0" });
  const core2 = add(dc1, "CORE-2", "n9k9504", "10.0.0.6", { role: "core", rack: "R0" });
  link(fw1, edge1);
  link(fw2, edge2);
  link(core1, fw1);
  link(core2, fw2);
  link(core1, core2, true);
  link(fw1, fw2, true);
  for (let n = 1; n <= 20; n++) {
    const h = `SW-${String(n).padStart(2, "0")}`;
    const rackNo = Math.ceil(n / 2);
    const tor = add(dc1, h, "n9k93180", ipOf(h, `10.${rackNo}.0.${n % 2 ? 2 : 3}`), { role: "tor", rack: `R${rackNo}`, hostPorts: true });
    link(tor, core1);
    link(tor, core2);
  }
  const hub1 = add(dc1, "WAN-HUB-1", "c8500", "10.0.0.10", { role: "sdwan-hub", rack: "R0" });
  const hub2 = add(dc1, "WAN-HUB-2", "c8500", "10.0.0.11", { role: "sdwan-hub", rack: "R0" });
  link(hub1, core1);
  link(hub2, core2);
  for (const [i, h] of ["LB-1", "LB-2"].entries()) link(add(dc1, h, "bigip", `10.0.0.${20 + i}`, { role: "load-balancer", rack: "R0" }), i ? core2 : core1);
  link(add(dc1, "WLC-1", "c9800", "10.0.0.30", { role: "wlc", rack: "R0" }), core1);
  for (const [i, h] of ["vmanage-1", "vsmart-1", "vbond-1"].entries())
    link(add(dc1, h, "vsmart", `10.0.0.${40 + i}`, { role: "sdwan-controller", rack: "R0" }), core1);
  for (let i = 1; i <= 4; i++)
    link(add(dc1, `OOB-${i}`, "c2960x", `10.0.0.${50 + i}`, { role: "oob", rack: "R0", lifecycle: i === 4 ? "removed" : undefined }), edge2);

  // ---------------- Prague-2: Cisco ACI fabric ----------------
  const dc2 = site({ siteName: "Prague-2", kind: "dc", city: "PRAHA", base: ipToInt("10.20.0.0") });
  const spines = [201, 202].map((n) => add(dc2, `prg2-spine-${n}`, "aciSpine", `10.20.0.${n - 190}`, { role: "spine" }));
  const leaves = [101, 102, 103, 104, 105, 106, 107, 108].map((n) =>
    add(dc2, `prg2-leaf-${n}`, "aciLeaf", `10.20.0.${n - 60}`, { role: "leaf", hostPorts: n >= 103 }),
  );
  for (const l of leaves) for (const s of spines) link(l, s);
  const prg2 = (h: string, pk: keyof typeof PLATFORMS, ip: number, role: string, leaf: Device) => {
    const d = add(dc2, h, pk, `10.20.0.${ip}`, { role });
    link(d, leaf);
    return d;
  };
  const prg2Rtr = prg2("prg2-rtr-01", "asr1k", 100, "internet-edge", leaves[0]);
  prg2("prg2-rtr-02", "asr1k", 101, "internet-edge", leaves[1]);
  prg2("prg2-fw-01", "pa5450", 102, "dc-firewall", leaves[2]);
  prg2("prg2-fw-02", "pa5450", 103, "dc-firewall", leaves[3]);
  prg2("prg2-lb-01", "bigip", 104, "load-balancer", leaves[4]);
  prg2("prg2-lb-02", "bigip", 105, "load-balancer", leaves[5]);
  prg2("prg2-wan-hub-01", "c8500", 106, "sdwan-hub", leaves[6]);
  prg2("prg2-wan-hub-02", "c8500", 107, "sdwan-hub", leaves[7]);
  prg2("prg2-wlc-01", "c9800", 108, "wlc", leaves[0]);
  for (const [i, h] of ["prg2-vmanage-2", "prg2-vsmart-2", "prg2-vbond-2"].entries()) prg2(h, "vsmart", 110 + i, "sdwan-controller", leaves[1]);
  link(prg2Rtr, edge1, true); // DCI dark fibre

  // ---------------- HQ ----------------
  const hq = site({ siteName: "HQ-PRAHA5", kind: "hq", city: "PRAHA", base: ipToInt("10.30.0.0") });
  const hqRtr = [1, 2].map((n) => add(hq, `hq-rtr-0${n}`, "c8300", `10.30.255.${n}`, { role: "sdwan-edge" }));
  const hqFw = [1, 2].map((n) => add(hq, `hq-fw-0${n}`, "fg600f", `10.30.255.${10 + n}`, { role: "campus-firewall" }));
  const hqCore = [1, 2].map((n) => add(hq, `hq-core-0${n}`, "c9500", `10.30.255.${20 + n}`, { role: "core" }));
  const hqDist = [1, 2].map((n) => add(hq, `hq-dist-0${n}`, "c9300", `10.30.255.${30 + n}`, { role: "distribution" }));
  hqFw.forEach((f, i) => link(f, hqRtr[i]));
  hqCore.forEach((c, i) => link(c, hqFw[i]));
  link(hqCore[0], hqCore[1], true);
  hqDist.forEach((d) => hqCore.forEach((c) => link(d, c)));
  hqCore.forEach((c, i) => link(add(hq, `hq-wlc-0${i + 1}`, "c9800", `10.30.255.${40 + i}`, { role: "wlc" }), c));
  const hqAcc: Device[] = [];
  for (let n = 1; n <= 20; n++) {
    const a = add(hq, `hq-acc-${String(n).padStart(2, "0")}`, "c9200", `10.30.255.${100 + n}`, { role: "access", hostPorts: true });
    link(a, hqDist[n % 2]);
    hqAcc.push(a);
  }
  for (let n = 1; n <= 60; n++) link(add(hq, `hq-ap-${String(n).padStart(3, "0")}`, "ap9120", `10.30.130.${n}`, { role: "ap" }), hqAcc[(n - 1) % 20]);

  // ---------------- Logistics (distribution centres) ----------------
  const LOG = ["JIRNY", "MODRICE", "OSTRAVA", "PLZEN", "HRADEC-KRALOVE", "CESKE-BUDEJOVICE"];
  LOG.forEach((city, li) => {
    const st = site({ siteName: `LOG-${city}`, kind: "logistics", city, base: ipToInt(`10.${40 + li}.0.0`) });
    const pre = `log-${city.toLowerCase().split("-")[0]}`;
    const net = `10.${40 + li}.255`;
    const rtrs = [1, 2].map((n) => add(st, `${pre}-rtr-0${n}`, "isr4451", `${net}.${n}`, { role: "sdwan-edge" }));
    const fw = add(st, `${pre}-fw-01`, "fg200f", `${net}.10`, { role: "campus-firewall" });
    link(fw, rtrs[0]);
    link(fw, rtrs[1]);
    const aruba = li >= 4;
    const core = add(st, `${pre}-core-01`, aruba ? "aruba8325" : "c9500", `${net}.20`, { role: "core" });
    link(core, fw);
    link(add(st, `${pre}-wlc-01`, "c9800", `${net}.30`, { role: "wlc" }), core);
    const acc: Device[] = [];
    for (let n = 1; n <= 6; n++) {
      const a = add(st, `${pre}-acc-0${n}`, aruba || n > 4 ? "aruba6300" : "c9300", `${net}.${100 + n}`, { role: "access", hostPorts: true });
      link(a, core);
      acc.push(a);
    }
    for (let n = 1; n <= 30; n++) link(add(st, `${pre}-ap-${String(n).padStart(2, "0")}`, "ap9120", `10.${40 + li}.130.${n}`, { role: "ap" }), acc[(n - 1) % 6]);
  });

  // ---------------- Stores ----------------
  const cities = weightedCities();
  const storeCount = Math.round(347 * scale);
  const storeBase = ipToInt("10.64.0.0");
  for (let i = 0; i < storeCount; i++) {
    const r = rngFrom(`store:${i}`);
    const no = i + 1;
    const hyper = r() < 90 / 347; // ~90 hypermarkets per 347 stores
    const city = cities[Math.floor(r() * cities.length)];
    const code = `${hyper ? "HM" : "ST"}${String(no).padStart(4, "0")}`;
    const base = storeBase + i * 1024;
    const eigrp = !hyper && i % 17 === 5 && i < 347; // ~20 stores still on legacy EIGRP + ISR4331
    const st = site({ siteName: `${code}-${city}`, kind: hyper ? "hypermarket" : "supermarket", city, base, storeNo: no, eigrp });
    const lc: Device["lifecycle"] = i === storeCount - 1 ? "added" : undefined; // store opened overnight
    const pre = code.toLowerCase();
    const mg = (k: number) => intToIp(base + 1008 + k);
    const legacySw = chance(r, 0.12);
    if (hyper) {
      const rtrs = [1, 2].map((n) => add(st, `${pre}-rtr-0${n}`, "c8300", mg(n), { role: "sdwan-edge", lifecycle: lc }));
      const core = add(st, `${pre}-core-01`, "c9300", mg(3), { role: "core", lifecycle: lc });
      rtrs.forEach((x) => link(core, x));
      const acc: Device[] = [];
      for (let n = 1; n <= 4; n++) {
        const a = add(st, `${pre}-sw-0${n}`, legacySw && n > 2 ? "c2960x" : "c9200", mg(3 + n), { role: "access", hostPorts: true, lifecycle: lc });
        link(a, core);
        acc.push(a);
      }
      for (let n = 1; n <= 12; n++) link(add(st, `${pre}-ap-${String(n).padStart(2, "0")}`, "ap9120", intToIp(base + 128 + 100 + n), { role: "ap", lifecycle: lc }), acc[(n - 1) % 4]);
    } else {
      const rtr = add(st, `${pre}-rtr-01`, eigrp ? "isr4331" : "c8200", mg(1), { role: "sdwan-edge", lifecycle: lc });
      const sw1 = add(st, `${pre}-sw-01`, legacySw ? "c2960x" : "c9200", mg(2), { role: "access", hostPorts: true, lifecycle: lc });
      const sw2 = add(st, `${pre}-sw-02`, legacySw || chance(r, 0.05) ? "c2960x" : "c9200", mg(3), { role: "access", hostPorts: true, lifecycle: lc });
      link(sw1, rtr);
      link(sw2, sw1);
      for (let n = 1; n <= 4; n++) link(add(st, `${pre}-ap-0${n}`, "ap9120", intToIp(base + 128 + 100 + n), { role: "ap", lifecycle: lc }), n % 2 ? sw1 : sw2);
    }
  }

  // Planted finding: duplicate hardware serials (RMA'd switch re-used in inventory).
  const dupA = devices.find((d) => d.hostname === "st0101-sw-02");
  const dupB = devices.find((d) => d.hostname === "st0202-sw-02");
  if (dupA && dupB) dupB.snHw = dupA.snHw;

  const byHost = new Map(devices.map((d) => [d.hostname, d]));
  const bySite = new Map<string, Device[]>();
  for (const d of devices) bySite.set(d.site.siteName, [...(bySite.get(d.site.siteName) ?? []), d]);
  return { scale, sites, devices, byHost, bySite, links };
}

// ---------------- per-port helpers (shared by interfaces, hosts, mac, arp) ----------------

export function isUplinkIdx(d: Device, i: number) {
  return i >= d.p.ports - d.p.uplinks;
}

export function portUp(d: Device, i: number): boolean {
  // Planted finding: one SD-WAN store edge runs on a single transport (internet link down).
  if (d.hostname === "st0077-rtr-01" && i === d.p.ports - 1) return false;
  if (d.ports.has(i)) return true;
  if (d.p.devType === "router" && isUplinkIdx(d, i)) return true; // WAN transports (MPLS + internet)
  if (!d.hostPorts || isUplinkIdx(d, i)) return false;
  const r = rngFrom(`port:${d.hostname}:${i}`);
  const p = d.site.kind === "dc" ? 0.75 : d.site.kind === "hq" ? 0.7 : 0.6;
  return r() < p;
}

const SCENARIO_HOSTS = new Map(scenario.devices.filter((d) => d.kind === "server").map((d) => [d.hostname, d]));

/** End host attached to access port i (if any). Deterministic. */
export function hostOnPort(net: Network, d: Device, i: number): Host | null {
  if (!d.hostPorts || d.ports.has(i) || isUplinkIdx(d, i) || !portUp(d, i)) return null;
  const r = rngFrom(`host:${d.hostname}:${i}`);
  const s = d.site;
  const peers = (net.bySite.get(s.siteName) ?? []).filter((x) => x.hostPorts);
  const swIdx = Math.max(0, peers.indexOf(d));

  if (s.kind === "dc" && s.siteName === scenario.site) {
    if (i >= 18) return null;
    const rackNo = Number(d.rack?.slice(1) ?? 0);
    const tor = Number(d.hostname.slice(3));
    // Scenario servers sit on port 0 of their ToR.
    if (i === 0) {
      for (const [h, sd] of SCENARIO_HOSTS) if (sd.uplink === d.hostname) return { ip: sd.ip, mac: mac(h), dnsName: `${h}.dc.albamart.local`, vendor: "Dell", vlan: 100 + rackNo, kind: "server", edge: d, portIdx: i };
    }
    const nn = String((i + 1) * 2 + (tor % 2)).padStart(2, "0");
    const name = `srv-${rackNo}-${nn}`;
    return { ip: `10.${rackNo}.0.${20 + i * 2 + (tor % 2)}`, mac: mac(name), dnsName: `${name}.dc.albamart.local`, vendor: pick(r, HOST_VENDORS.server), vlan: 100 + rackNo, kind: "server", edge: d, portIdx: i };
  }
  if (s.kind === "dc") {
    if (i >= 24) return null;
    const leaf = Number(d.hostname.slice(-3));
    const name = `prg2-vm-${leaf}-${String(i + 1).padStart(2, "0")}`;
    return { ip: `10.20.${leaf - 100}.${10 + i}`, mac: mac(name), dnsName: `${name}.dc.albamart.local`, vendor: pick(r, HOST_VENDORS.server), vlan: 200 + (leaf - 100), kind: "server", edge: d, portIdx: i };
  }
  if (s.kind === "supermarket" || s.kind === "hypermarket") {
    const v = i < 12 ? STORE_VLANS[0] : i < 18 || i >= 44 ? STORE_VLANS[1] : i < 28 ? STORE_VLANS[2] : i < 36 ? STORE_VLANS[3] : STORE_VLANS[4];
    const slot = v.id === 10 ? i : v.id === 20 ? (i < 18 ? i - 12 : i - 38) : v.id === 30 ? i - 18 : v.id === 40 ? i - 28 : i - 36;
    const ip = intToIp(s.base + v.off + 10 + swIdx * 12 + slot);
    const kind = v.kind === "cctv" && chance(r, 0.4) ? "iot" : v.kind;
    const label = `${kind}-${String(swIdx * 12 + slot + 1).padStart(2, "0")}`;
    return { ip, mac: mac(`${d.hostname}:${i}`), dnsName: chance(r, 0.6) ? `${s.siteName.toLowerCase()}-${label}.store.albamart.local` : null, vendor: pick(r, HOST_VENDORS[kind] ?? HOST_VENDORS.office), vlan: v.id, kind, edge: d, portIdx: i };
  }
  // HQ / logistics campus
  const v = i < 30 ? CAMPUS_VLANS[0] : i < 38 ? CAMPUS_VLANS[1] : i < 42 ? CAMPUS_VLANS[2] : CAMPUS_VLANS[3];
  const third = v.id === 110 ? 10 + swIdx : v.id === 120 ? 60 + swIdx : v.id === 130 ? 120 : 150;
  const ip = intToIp(s.base + third * 256 + 10 + ((swIdx * 48 + i) % 240));
  return { ip, mac: mac(`${d.hostname}:${i}`), dnsName: null, vendor: pick(r, HOST_VENDORS[v.kind] ?? HOST_VENDORS.office), vlan: v.id, kind: v.kind, edge: d, portIdx: i };
}

export function hostsOn(net: Network, d: Device): Host[] {
  if (!d.hostPorts) return [];
  const out: Host[] = [];
  for (let i = 0; i < d.p.ports; i++) {
    const h = hostOnPort(net, d, i);
    if (h) out.push(h);
  }
  return out;
}

/** Gateway (L3) device for a site's hosts. */
export function siteGateway(net: Network, s: Site): Device | undefined {
  const ds = net.bySite.get(s.siteName) ?? [];
  if (s.kind === "supermarket") return ds.find((d) => d.role === "sdwan-edge");
  if (s.siteName === scenario.site) return undefined; // ToRs route locally
  return ds.find((d) => d.role === "core") ?? ds.find((d) => d.role === "leaf");
}

export { ipAdd };
