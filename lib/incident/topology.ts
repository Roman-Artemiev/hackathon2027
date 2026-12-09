import type { Alert } from "@/lib/alerts";
import type { Device, Scenario } from "@/lib/scenario";
import { alertFootprint, path } from "@/lib/topology";
import type { Grinch, Phase } from "./state";

// Map view for the 3D scene, derived only from scenario + alerts + the scored Grinch.
//
// Status rules (servers only; router/firewall/core/tor are always "switch"):
//   down : >= DOWN_MIN critical alerts raised BY the device, or >= DOWN_MIN critical alerts that
//          TARGET it (it is unreachable, e.g. db-7-01 behind the ACL).
//   slow : any other alert on the device (warnings: srv-5-02 disk).
//   ok   : no alerts.
// Phases: calm / rolledBack -> no alerts at all, so every server is "ok" and alertCount 0. That
// includes srv-5-02: its disk warning is unrelated to the Grinch, but the demo promises
// "500 -> 0, map turns green", so the rollback view clears it too (deliberate simplification).
// grinch / blastRadius only from "found" on (storm = we don't know yet). After rollback the grinch
// stays (isGrinch, rolledBack: true) but blastRadius is empty.

export const DOWN_MIN = 10;
export const SLOW_MIN = 1;

export type DeviceStatus = "ok" | "down" | "slow" | "switch";

export type MapDevice = {
  hostname: string;
  kind: Device["kind"];
  rack: string;
  ip: string;
  uplink: string | null;
  status: DeviceStatus;
  alertCount: number;
  isGrinch: boolean;
  change?: { id: string; at: string; summary: string; diffLine: string };
};

export type RackSummary = { rack: string; devices: number; alertCount: number; status: "ok" | "down" | "slow"; hasGrinch: boolean };

export type BlastEdge = { from: string; to: string; alertCount: number; hops: string[] };

export type TopologyView = {
  phase: Phase;
  alertCount: number;
  devices: MapDevice[];
  racks: RackSummary[];
  blastRadius: BlastEdge[];
  grinch: (Grinch & { rolledBack: boolean }) | null;
};

const NETWORK = new Set<Device["kind"]>(["router", "firewall", "core", "tor"]);

export function deviceStatus(d: Device, own: Alert[], inboundCritical: number): DeviceStatus {
  if (NETWORK.has(d.kind)) return "switch";
  const critical = own.filter((a) => a.severity === "critical").length;
  if (critical >= DOWN_MIN || inboundCritical >= DOWN_MIN) return "down";
  if (own.length >= SLOW_MIN) return "slow";
  return "ok";
}

function changeOf(s: Scenario, hostname: string): MapDevice["change"] {
  // Latest change on the device, the "+" line is what the map/tooltip shows.
  const c = s.changes.filter((x) => x.hostname === hostname).sort((a, b) => b.at.localeCompare(a.at))[0];
  if (!c) return undefined;
  const line = c.diff.find((l) => l.op === "+") ?? c.diff.find((l) => l.op === "-") ?? c.diff[0];
  return { id: c.id, at: c.at, summary: c.summary, diffLine: line?.text ?? "" };
}

const RANK: Record<RackSummary["status"], number> = { ok: 0, slow: 1, down: 2 };

export function buildTopology(s: Scenario, phase: Phase, alerts: Alert[], grinch: Grinch | null): TopologyView {
  const visible = phase === "storm" || phase === "found" ? alerts : [];
  const showGrinch = (phase === "found" || phase === "rolledBack") && grinch ? grinch : null;

  const own = new Map<string, Alert[]>();
  const inbound = new Map<string, number>();
  for (const a of visible) {
    own.set(a.device, [...(own.get(a.device) ?? []), a]);
    if (a.target && a.severity === "critical") inbound.set(a.target, (inbound.get(a.target) ?? 0) + 1);
  }

  const devices: MapDevice[] = s.devices.map((d) => {
    const list = own.get(d.hostname) ?? [];
    const change = changeOf(s, d.hostname);
    return {
      hostname: d.hostname,
      kind: d.kind,
      rack: d.rack,
      ip: d.ip,
      uplink: d.uplink,
      status: deviceStatus(d, list, inbound.get(d.hostname) ?? 0),
      alertCount: list.length,
      isGrinch: showGrinch?.hostname === d.hostname,
      ...(change ? { change } : {}),
    };
  });

  // Blast radius: every device with an alert whose footprint (own chain or path to target) runs
  // through the Grinch. alertCount = those alerts, counted on the alerting device and on the target.
  const blastRadius: BlastEdge[] = [];
  if (showGrinch && phase === "found") {
    const hit = new Map<string, number>();
    for (const a of visible) {
      if (!alertFootprint(s.devices, a.device, a.target).has(showGrinch.hostname)) continue;
      for (const h of a.target ? [a.device, a.target] : [a.device]) {
        if (h !== showGrinch.hostname) hit.set(h, (hit.get(h) ?? 0) + 1);
      }
    }
    for (const d of devices) {
      const n = hit.get(d.hostname);
      if (n && d.status !== "ok" && d.status !== "switch") {
        blastRadius.push({ from: showGrinch.hostname, to: d.hostname, alertCount: n, hops: path(s.devices, showGrinch.hostname, d.hostname) });
      }
    }
    blastRadius.sort((a, b) => b.alertCount - a.alertCount || a.to.localeCompare(b.to));
  }

  const rackNames = [...new Set(s.devices.map((d) => d.rack))].sort();
  const racks: RackSummary[] = rackNames.map((rack) => {
    const inRack = devices.filter((d) => d.rack === rack);
    const status = inRack.reduce<RackSummary["status"]>((w, d) => {
      const st = d.status === "switch" ? "ok" : d.status;
      return RANK[st] > RANK[w] ? st : w;
    }, "ok");
    return {
      rack,
      devices: inRack.length,
      alertCount: inRack.reduce((n, d) => n + d.alertCount, 0),
      status,
      hasGrinch: inRack.some((d) => d.isGrinch),
    };
  });

  return {
    phase,
    alertCount: visible.length,
    devices,
    racks,
    blastRadius,
    grinch: showGrinch ? { ...showGrinch, rolledBack: phase === "rolledBack" } : null,
  };
}
