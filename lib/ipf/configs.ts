import { scenario } from "../scenario";
import type { Device, Network } from "./network";
import { hex, int, rngFrom } from "./rng";
import { SNAPSHOTS } from "./snapshots";

// Config versions: every device has a current config; devices changed recently also keep the previous one.

export type ConfigVersion = {
  device: Device;
  hash: string;
  version: "current" | "previous";
  lastChangeAt: number;
  relatedHash: string | null;
};

const lastTs = SNAPSHOTS[0].tsStart;
const prevTs = SNAPSHOTS[1].tsStart;

/** Scenario changes + background noise: ~2% of devices changed in the last 7 days. */
export function recentChanges(net: Network): Map<string, number> {
  const out = new Map<string, number>();
  for (const c of scenario.changes) out.set(c.hostname, Date.parse(c.at));
  for (const d of net.devices) {
    if (d.p.devType === "ap" || out.has(d.hostname)) continue;
    const r = rngFrom(`chg:${d.hostname}`);
    if (r() < 0.02) {
      // Background noise lands before the "before" snapshot, so comparing the scenario's two
      // snapshots returns exactly the scenario's changes.
      let ts = prevTs - int(r, 3600, 7 * 86400) * 1000;
      ts -= ts % 60_000;
      out.set(d.hostname, ts);
    }
  }
  return out;
}

let cache: { net: Network; byHash: Map<string, ConfigVersion>; rows: ConfigVersion[] } | null = null;

export function configIndex(net: Network) {
  if (cache?.net === net) return cache;
  const changes = recentChanges(net);
  const rows: ConfigVersion[] = [];
  const byHash = new Map<string, ConfigVersion>();
  for (const d of net.devices) {
    if (d.p.devType === "ap") continue;
    const changedAt = changes.get(d.hostname);
    const cur = hex(`cfg:${d.hostname}:current`, 40);
    if (changedAt) {
      const prev = hex(`cfg:${d.hostname}:previous`, 40);
      const r = rngFrom(`cfgprev:${d.hostname}`);
      const p: ConfigVersion = { device: d, hash: prev, version: "previous", lastChangeAt: changedAt - int(r, 20, 200) * 86_400_000, relatedHash: null };
      rows.push(p);
      byHash.set(prev, p);
    }
    const c: ConfigVersion = {
      device: d,
      hash: cur,
      version: "current",
      lastChangeAt: changedAt ?? lastTs - int(rngFrom(`cfgage:${d.hostname}`), 9, 400) * 86_400_000,
      relatedHash: changedAt ? hex(`cfg:${d.hostname}:previous`, 40) : null,
    };
    rows.push(c);
    byHash.set(cur, c);
  }
  cache = { net, byHash, rows };
  return cache;
}

/** ACL lines for DC1 ToRs. SW-14 line 40 depends on the version (the Grinch). */
export function torAclLines(d: Device, version: "current" | "previous"): { seq: number; text: string }[] {
  const lines: { seq: number; text: string }[] = [];
  lines.push(
    { seq: 10, text: "permit tcp 10.0.0.0/24 any eq 22" },
    { seq: 20, text: "permit udp 10.0.0.0/24 any eq snmp" },
    { seq: 30, text: "permit tcp 10.1.0.0/16 any" },
  );
  const chg = scenario.changes.find((c) => c.hostname === d.hostname && c.blocks);
  for (const l of chg?.diff ?? [
    { line: 38, op: " ", text: "permit tcp 10.2.0.0/16 any" },
    { line: 39, op: " ", text: "permit tcp 10.3.0.0/16 any" },
    { line: 40, op: " ", text: `permit tcp any 10.${d.rack?.slice(1)}.0.0/24 eq 5432` },
    { line: 41, op: " ", text: "permit icmp any any" },
  ]) {
    if (version === "current" && l.op === "-") continue;
    if (version === "previous" && l.op === "+") continue;
    lines.push({ seq: l.line, text: l.text });
  }
  lines.push({ seq: 50, text: "permit udp any any eq domain" }, { seq: 60, text: "permit tcp any any established" }, { seq: 1000, text: "deny ip any any log" });
  return lines;
}

const isScenarioHost = (h: string) => scenario.changes.some((c) => c.hostname === h);

/** Background (non-scenario) changes need a real config difference between versions. */
function noiseLines(v: ConfigVersion): string[] {
  const d = v.device;
  if (isScenarioHost(d.hostname)) return [];
  const changed = v.version === "previous" || v.relatedHash !== null;
  if (!changed) return [];
  const cur = v.version === "current";
  switch (int(rngFrom(`noise:${d.hostname}`), 0, 2)) {
    case 0:
      return [cur ? "logging host 10.0.0.61" : "logging host 10.0.0.60"];
    case 1:
      return [`snmp-server location ${d.site.city}${cur ? ` ${d.site.siteName}` : ""}`];
    default:
      return cur ? ["ip ssh version 2", "ip ssh time-out 60"] : ["ip ssh version 2"];
  }
}

export function renderConfig(v: ConfigVersion): string {
  const d = v.device;
  const out: string[] = [];
  const f = d.p.family;
  if (f === "pan-os" || f === "fortigate" || f === "big-ip" || f === "viptela" || f === "arubacx") {
    out.push(`# ${d.p.model} ${d.version}`, `# hostname ${d.hostname}`, `# config hash ${v.hash}`, `set deviceconfig system hostname ${d.hostname}`);
    for (const l of noiseLines(v)) out.push(`set deviceconfig system ${l}`);
    for (const [i, link] of d.ports) out.push(`set network interface ethernet ${d.p.ifName(i, false)} comment "to ${link.remote.hostname}"`);
    if (d.hostname === "FW-1" && v.version === "current") out.push("set address-group CDN static [ 104.16.0.0/13 ]");
    return out.join("\n") + "\n";
  }
  out.push(
    "!",
    `! Last configuration change at ${new Date(v.lastChangeAt).toUTCString()}`,
    "!",
    `version ${d.version.split("(")[0]}`,
    "service timestamps log datetime msec localtime show-timezone",
    "service password-encryption",
    "!",
    `hostname ${d.hostname}`,
    "!",
    "logging buffered 65536 informational",
    "aaa new-model",
    "aaa authentication login default group tacacs+ local",
    "!",
    "ntp server 10.0.0.123 prefer",
    "snmp-server community ******** RO SNMP-ACL",
    ...noiseLines(v),
    "!",
  );
  if (d.role === "tor") {
    out.push("ip access-list PROD-IN");
    for (const l of torAclLines(d, v.version)) out.push(`  ${l.seq} ${l.text}`);
    out.push("!");
    if (d.hostname === "SW-03" && v.version === "current") out.push("vlan 230", "  name staging-elves", "!");
  }
  for (let i = 0; i < d.p.ports; i++) {
    const link = d.ports.get(i);
    out.push(`interface ${d.p.ifLong(i, i >= d.p.ports - d.p.uplinks)}`);
    if (link) out.push(` description to ${link.remote.hostname} ${link.remote.p.ifName(link.remoteIdx, true)}`);
    if (d.role === "tor" && link && link.remote.role === "core") out.push(" ip access-group PROD-IN in");
    if (!link && d.hostPorts) out.push(" switchport mode access", " spanning-tree portfast");
    if (!link && !d.hostPorts) out.push(" shutdown");
    out.push("!");
  }
  out.push("line vty 0 15", " transport input ssh", "!", "end");
  return out.join("\n") + "\n";
}

export { lastTs };
