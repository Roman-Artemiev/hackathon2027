import { create } from "zustand";
import { hostsOn } from "./ipf/network";
import { rngFrom } from "./ipf/rng";
import { network, unitInfo, type Cab, type HoverInfo, type Layout } from "./site-layouts";
import type { Phase } from "./store";

// What the inspector panel shows: the thing under the pointer (3D rack or map city), or the pinned rack.

export type Tone = HoverInfo["status"]["tone"];
export type InspectItem = { title: string; sub: string; tone: Tone };
export type Inspect = {
  eyebrow: string;
  title: string;
  status: HoverInfo["status"];
  rows: [string, string][];
  note?: string;
  items?: InspectItem[];
  itemsLabel?: string;
  /** Index in `items` of the thing being looked at (a hovered unit inside its rack). */
  activeItem?: number;
  cables?: { from: string; to: string; tone: Tone }[];
};

type InspectState = {
  hover: Inspect | null;
  hoverId: string | null;
  /** Unit index inside the hovered rack, when the pointer is over one. */
  hoverUnit: number | null;
  /** Pinned item on the 2D map (racks pin through the scenario store's selectedRack). */
  pinned: Inspect | null;
  pinnedId: string | null;
  setHover: (i: Inspect | null, id?: string | null, unit?: number | null) => void;
  setPinned: (i: Inspect | null, id?: string | null) => void;
};
export const useInspect = create<InspectState>((set) => ({
  hover: null,
  hoverId: null,
  hoverUnit: null,
  pinned: null,
  pinnedId: null,
  setHover: (hover, id = null, unit = null) => set({ hover, hoverId: hover ? id : null, hoverUnit: hover ? unit : null }),
  setPinned: (pinned, id = null) => set({ pinned, pinnedId: pinned ? id : null }),
}));

const RANK: Record<Tone, number> = { ok: 0, warn: 1, alert: 2, grinch: 3 };
export const worst = (tones: Tone[]): Tone => tones.reduce<Tone>((a, t) => (RANK[t] > RANK[a] ? t : a), "ok");

const portName = (i: number) => `Eth1/${i + 1}`;

/** Cables (from IP Fabric links) that touch any device in this cabinet. */
export function cablesOf(cab: Cab, phase: Phase, incident: boolean) {
  const mine = new Set(cab.hosts);
  return network()
    .links.filter((l) => mine.has(l.a.hostname) || mine.has(l.b.hostname))
    .map((l) => {
      const [near, ni, far, fi] = mine.has(l.a.hostname) ? [l.a, l.ai, l.b, l.bi] : [l.b, l.bi, l.a, l.ai];
      const grinch = incident && near.hostname === "SW-14" && phase === "found";
      return { from: `${near.hostname} ${portName(ni)}`, to: `${far.hostname} ${portName(fi)}`, tone: (grinch ? "grinch" : "ok") as Tone };
    });
}

/** Whole-cabinet summary: one row per unit plus its cables. */
export function rackInspect(layout: Layout, cab: Cab, phase: Phase, grinch: string | null): Inspect {
  const units = Array.from({ length: cab.kind === "device" ? 1 : cab.units }, (_, u) => unitInfo(layout, cab, u, phase, grinch)).reverse();
  const incident = layout.id === "prague-1";
  const tone = worst(units.map((u) => u.status.tone));
  const top = units.find((u) => u.status.tone === tone) ?? units[0];
  const floor = layout.floors[cab.floor] ?? "";

  if (cab.kind === "device") return { ...units[0], cables: cablesOf(cab, phase, incident) };

  const label = tone === "ok" ? "Healthy" : top.status.label;
  return {
    eyebrow: `${floor} · ${cab.sub}`,
    title: cab.label,
    status: { label, tone },
    rows: [
      ["Units", `${cab.units} in use · 42U`],
      ["Switches", cab.hosts.length ? cab.hosts.join(", ") : "—"],
      ["Alerts", String(units.filter((u) => u.status.tone === "alert").length)],
    ],
    note: units.find((u) => u.note)?.note,
    itemsLabel: "Inside this rack",
    items: units.map((u) => ({
      title: u.title,
      sub: u.status.tone !== "ok" ? u.status.label : (u.rows.find(([k]) => k === "Role")?.[1] ?? u.eyebrow.split(" · ").slice(-1)[0]),
      tone: u.status.tone,
    })),
    cables: cablesOf(cab, phase, incident),
  };
}

// ---------------- single rack unit ----------------

const pct = (n: number) => `${Math.round(n)}%`;

/** The end host (IP Fabric host table) behind a server name, looked up on the rack's ToR switches. */
function hostFor(cab: Cab, name: string) {
  const net = network();
  for (const h of cab.hosts) {
    const tor = net.byHost.get(h);
    if (!tor) continue;
    const hit = hostsOn(net, tor).find((x) => x.dnsName?.startsWith(`${name}.`));
    if (hit) return hit;
  }
  return null;
}

/** One unit inside a cabinet: device details plus where it sits in the rack and what it's cabled to. */
export function unitInspect(layout: Layout, cab: Cab, u: number, phase: Phase, grinch: string | null): Inspect {
  const base = unitInfo(layout, cab, u, phase, grinch);
  const rack = rackInspect(layout, cab, phase, grinch);
  const r = rngFrom(`unit:${cab.id}:${u}`);
  const rows = [...base.rows];
  const has = (k: string) => rows.some(([x]) => x === k);
  const incident = layout.id === "prague-1";
  let cables: Inspect["cables"] = [];

  const dev = network().byHost.get(base.title);
  if (dev) {
    // A switch: its own links only.
    cables = cablesOf({ ...cab, hosts: [dev.hostname] }, phase, incident);
    if (!has("Memory")) rows.push(["Memory", pct(dev.memUtil)]);
  } else {
    const host = hostFor(cab, base.title);
    if (host) {
      rows.splice(0, rows.length, ...rows.filter(([k]) => k !== "Uplink" && k !== "IP"));
      rows.push(["IP", host.ip], ["MAC", host.mac], ["VLAN", String(host.vlan)], ["Switch port", `${host.edge.hostname} Eth1/${host.portIdx + 1}`]);
      cables = [{ from: `${base.title} NIC1`, to: `${host.edge.hostname} Eth1/${host.portIdx + 1}`, tone: base.status.tone === "alert" ? "alert" : "ok" }];
    } else if (cab.hosts.length) {
      rows.push(["Switch port", "not in IP Fabric host table"]);
    }
    const hot = base.status.tone === "alert";
    rows.push(
      ["CPU", pct(hot ? 70 + r() * 25 : 8 + r() * 40)],
      ["Memory", pct(35 + r() * 45)],
      ["Inlet temp", `${(21 + r() * 5).toFixed(1)} °C`],
      ["Serial", `CZ${Math.floor(1e7 + r() * 9e7)}`],
    );
  }

  // Where it sits: the rack's unit list with this one marked.
  const activeItem = (rack.items?.length ?? 0) - 1 - u;
  return {
    ...base,
    eyebrow: `${layout.floors[cab.floor] ?? ""} · ${cab.label} · ${base.eyebrow.match(/U\d+/)?.[0] ?? `unit ${u + 1}`}`,
    rows,
    itemsLabel: `In ${cab.label}`,
    items: rack.items,
    activeItem,
    cables,
  };
}
