import { buildNetwork, type Device, type Network } from "./ipf/network";
import { scenario } from "./scenario";
import type { Phase, SiteId } from "./store";

// 3D layouts per site, derived from the generated AlbaMart CZ network.
// Data centres and HQ have two floors; stores and logistics are a single "map" floor.

export type Cab = {
  id: string;
  label: string;
  sub: string;
  floor: 0 | 1;
  x: number;
  z: number;
  w: number;
  h: number;
  d: number;
  units: number;
  kind: "rack" | "device" | "store" | "warehouse";
  hosts: string[]; // device hostnames inside (for hover details)
  tone?: "core" | "warn" | "new";
};

export type Layout = {
  id: SiteId;
  title: string;
  stats: string[];
  floors: string[];
  cabs: Cab[];
  hall: { cx: number; cz: number; w: number; d: number };
};

let net: Network | null = null;
export const network = () => (net ??= buildNetwork(1));

export const FLOOR_H = 4.4;
const RACK = { w: 0.9, h: 2.2, d: 1.1 };
const PITCH = 1.05;

type Item = Omit<Cab, "x" | "z" | "w" | "h" | "d" | "units" | "floor"> & Partial<Pick<Cab, "w" | "h" | "d" | "units">>;

function rows(items: Item[], perRow: number, floor: 0 | 1, rowGap = 3, z0?: number): Cab[] {
  const nRows = Math.ceil(items.length / perRow);
  return items.map((it, i) => {
    const r = Math.floor(i / perRow);
    const inRow = Math.min(perRow, items.length - r * perRow);
    const c = i % perRow;
    return { ...RACK, units: 12, ...it, floor, x: (c - (inRow - 1) / 2) * PITCH, z: z0 ?? (r - (nRows - 1) / 2) * rowGap };
  });
}

function hallFor(cabs: Cab[], pad = 2): Layout["hall"] {
  const xs = cabs.flatMap((c) => [c.x - c.w / 2, c.x + c.w / 2]);
  const zs = cabs.flatMap((c) => [c.z - c.d / 2, c.z + c.d / 2]);
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  return { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, w: x1 - x0 + pad * 2, d: z1 - z0 + pad * 2 };
}

const devicesOf = (siteName: string) => (network().bySite.get(siteName) ?? []).filter((d) => d.p.devType !== "ap" && d.lifecycle !== "removed");
const devItem = (d: Device, tone?: Cab["tone"]): Item => ({ id: d.hostname, label: d.hostname, sub: `${d.p.model} · ${d.role}`, kind: "device", hosts: [d.hostname], tone });

function prague1(): Layout {
  const filler = (row: string): Item[] =>
    Array.from({ length: 10 }, (_, i) => ({ id: `${row}${String(i + 1).padStart(2, "0")}`, label: `Rack ${row}${i + 1}`, sub: "42U · compute", kind: "rack", hosts: [] }));
  const named: Item[] = Array.from({ length: 10 }, (_, i) => ({
    id: `R${i + 1}`,
    label: `Rack R${i + 1}`,
    sub: "2× ToR · 10 servers",
    kind: "rack",
    hosts: [`SW-${String(2 * i + 1).padStart(2, "0")}`, `SW-${String(2 * i + 2).padStart(2, "0")}`],
  }));
  const f1 = rows([...filler("A"), ...named, ...filler("C")], 10, 0);
  const net2 = devicesOf(scenario.site).filter((d) => d.role !== "tor");
  const f2 = rows(net2.map((d) => devItem(d, d.role === "core" ? "core" : undefined)), 9, 1, 3.4);
  const cabs = [...f1, ...f2];
  return {
    id: "prague-1",
    title: "Prague-1",
    stats: ["2 floors", "10 racks", `${devicesOf(scenario.site).length} devices`],
    floors: ["Compute hall", "Network room"],
    cabs,
    hall: hallFor(cabs),
  };
}

function prague2(): Layout {
  const ds = devicesOf("Prague-2");
  const fabric = ds.filter((d) => d.role === "spine" || d.role === "leaf");
  const rest = ds.filter((d) => d.role !== "spine" && d.role !== "leaf");
  const spines = rows(fabric.filter((d) => d.role === "spine").map((d) => devItem(d, "core")), 2, 0, 3, -2);
  const leaves = rows(fabric.filter((d) => d.role === "leaf").map((d) => devItem(d)), 8, 0, 3, 1.5);
  const f2 = rows(rest.map((d) => devItem(d)), 8, 1, 3.2);
  const cabs = [...spines, ...leaves, ...f2];
  return { id: "prague-2", title: "Prague-2", stats: ["Cisco ACI", "2 spines", "8 leaves", `${ds.length} devices`], floors: ["ACI fabric", "Services"], cabs, hall: hallFor(cabs) };
}

function hq(): Layout {
  const ds = devicesOf("HQ-PRAHA5");
  const f1 = rows(ds.filter((d) => d.role !== "access").map((d) => devItem(d, d.role === "core" ? "core" : undefined)), 8, 0);
  const f2 = rows(ds.filter((d) => d.role === "access").map((d) => devItem(d)), 10, 1);
  const cabs = [...f1, ...f2];
  return { id: "hq", title: "HQ Praha 5", stats: ["Campus", `${ds.length} devices`, "60 APs"], floors: ["Core & WAN", "Access floors"], cabs, hall: hallFor(cabs) };
}

function logistics(): Layout {
  const sites = network().sites.filter((s) => s.kind === "logistics");
  const cabs: Cab[] = sites.map((s, i) => ({
    id: s.siteName,
    label: s.siteName,
    sub: `${devicesOf(s.siteName).length} devices · 30 APs`,
    floor: 0,
    x: ((i % 3) - 1) * 4.2,
    z: (Math.floor(i / 3) - 0.5) * 4,
    w: 3.2,
    h: 0.9,
    d: 2.4,
    units: 4,
    kind: "warehouse",
    hosts: devicesOf(s.siteName).map((d) => d.hostname),
  }));
  return { id: "logistics", title: "Logistics", stats: ["6 distribution centres", `${cabs.reduce((a, c) => a + c.hosts.length, 0)} devices`], floors: ["Map"], cabs, hall: hallFor(cabs, 1.5) };
}

function stores(): Layout {
  const sites = network().sites.filter((s) => s.kind === "supermarket" || s.kind === "hypermarket");
  const per = 20;
  const p = 0.62;
  const cabs: Cab[] = sites.map((s, i) => {
    const hyper = s.kind === "hypermarket";
    return {
      id: s.siteName,
      label: s.siteName,
      sub: `${hyper ? "Hypermarket" : "Supermarket"}${s.eigrp ? " · legacy EIGRP" : ""}`,
      floor: 0,
      x: ((i % per) - (per - 1) / 2) * p,
      z: (Math.floor(i / per) - Math.ceil(sites.length / per) / 2) * p,
      w: hyper ? 0.5 : 0.38,
      h: hyper ? 0.75 : 0.42,
      d: hyper ? 0.5 : 0.38,
      units: 2,
      kind: "store",
      hosts: devicesOf(s.siteName).map((d) => d.hostname),
      tone: s.storeNo === 77 ? "warn" : i === sites.length - 1 ? "new" : undefined,
    };
  });
  const hyper = sites.filter((s) => s.kind === "hypermarket").length;
  return { id: "stores", title: "Stores", stats: [`${sites.length} stores`, `${hyper} hypermarkets`, "SD-WAN"], floors: ["Map"], cabs, hall: hallFor(cabs, 1) };
}

const cache = new Map<SiteId, Layout>();
export function layoutFor(id: SiteId): Layout {
  if (!cache.has(id)) cache.set(id, { "prague-1": prague1, "prague-2": prague2, hq, logistics, stores }[id]());
  return cache.get(id)!;
}

export const SITES: { id: SiteId; name: string; meta: string }[] = [
  { id: "prague-1", name: "Prague-1", meta: "DC" },
  { id: "prague-2", name: "Prague-2", meta: "ACI" },
  { id: "hq", name: "HQ Praha 5", meta: "Campus" },
  { id: "stores", name: "Stores", meta: "347" },
  { id: "logistics", name: "Logistics", meta: "6" },
];

// ---------------- hover details ----------------

export type HoverInfo = {
  eyebrow: string;
  title: string;
  status: { label: string; tone: "ok" | "alert" | "warn" | "grinch" };
  rows: [string, string][];
  note?: string;
};

const days = (s: number) => `${Math.round(s / 86400)} d`;
const HOT_RACKS: Record<string, number> = { R1: 180, R2: 140, R7: 150, R3: 0, R5: 30 };
const SCENARIO_SERVER: Record<string, string> = { R1: "web-01", R2: "web-02", R3: "app-3-01", R5: "srv-5-02", R7: "db-7-01" };

function deviceInfo(d: Device, eyebrow: string): HoverInfo {
  return {
    eyebrow,
    title: d.hostname,
    status: { label: d.p.eol ? "End of support soon" : "Up", tone: d.p.eol ? "warn" : "ok" },
    rows: [
      ["Model", `${d.p.vendor} ${d.p.model}`],
      ["Version", d.version],
      ["Mgmt IP", d.loginIp],
      ["Serial", d.snHw],
      ["Uptime", days(d.uptime)],
      ["Ports", `${d.ports.size} linked / ${d.p.ports}`],
    ],
  };
}

/** `rackAlerts`: per-rack alert counts from /api/topology; falls back to the scripted HOT_RACKS. */
export function unitInfo(layout: Layout, cab: Cab, u: number, phase: Phase, grinch: string | null, rackAlerts?: Record<string, number>): HoverInfo {
  const live = layout.id === "prague-1" && (phase === "storm" || phase === "found");
  const floor = layout.floors[cab.floor] ?? "";

  if (cab.kind === "store" || cab.kind === "warehouse") {
    const s = network().sites.find((x) => x.siteName === cab.id)!;
    const ds = cab.hosts.map((h) => network().byHost.get(h)!).filter(Boolean);
    const edge = ds.find((d) => d.role === "sdwan-edge");
    const single = s.storeNo === 77;
    return {
      eyebrow: `${s.kind} · ${s.city}`,
      title: cab.label,
      status: single ? { label: "1 of 2 WAN links down", tone: "warn" } : cab.tone === "new" ? { label: "Opened tonight", tone: "ok" } : { label: "Healthy", tone: "ok" },
      rows: [
        ["Devices", `${ds.length} + ${s.kind === "hypermarket" ? 12 : s.kind === "logistics" ? 30 : 4} APs`],
        ["WAN edge", edge ? `${edge.p.model}` : "—"],
        ["Routing", s.eigrp ? "EIGRP (legacy)" : "SD-WAN / OMP"],
        ["Subnet", `${[24, 16, 8, 0].map((sh) => (s.base >>> sh) & 255).join(".")}/22`],
      ],
    };
  }

  if (cab.kind === "device") {
    const d = network().byHost.get(cab.hosts[0]);
    if (d) return deviceInfo(d, `${floor} · ${cab.sub.split(" · ")[1] ?? ""}`);
  }

  if (cab.id.startsWith("R")) {
    const n = Number(cab.id.slice(1));
    const alerts = rackAlerts ? rackAlerts[cab.id] : HOT_RACKS[cab.id];
    if (u >= cab.units - 2) {
      const h = cab.hosts[u - (cab.units - 2)];
      const d = network().byHost.get(h)!;
      const isGrinch = h === grinch;
      const info = deviceInfo(d, `${floor} · rack ${cab.id} · U${41 - (cab.units - 1 - u)} · top of rack`);
      if (isGrinch) {
        info.status = { label: "Grinch: ACL changed 02:58", tone: "grinch" };
        info.note = "ACL PROD-IN line 40: permit → deny tcp any 10.7.0.0/24 eq 5432 · j.novak · no ticket";
      } else if (live && h === "SW-14") info.status = { label: "Changed 02:58", tone: "warn" };
      return info;
    }
    const scen = u === 0 ? SCENARIO_SERVER[cab.id] : undefined;
    const sd = scen ? scenario.devices.find((x) => x.hostname === scen) : undefined;
    const name = scen ?? `srv-${n}-${String(u * 2 + 3).padStart(2, "0")}`;
    const hot = live && alerts !== undefined && alerts > 0 && (u === 0 || u % 3 === 1);
    return {
      eyebrow: `${floor} · rack ${cab.id} · U${3 + u * 3}`,
      title: name,
      status: hot ? { label: `${scen ? alerts : Math.round((alerts ?? 0) / 6)} alerts · db timeout`, tone: "alert" } : { label: "Healthy", tone: "ok" },
      rows: [
        ["Role", scen ? (scen.startsWith("db") ? "payments-db (Postgres)" : scen.startsWith("web") ? "payments-api" : "app") : "compute"],
        ["Model", u % 2 ? "HPE ProLiant DL380 Gen11" : "Dell PowerEdge R760"],
        ["IP", sd?.ip ?? `10.${n}.0.${20 + u * 2}`],
        ["Uplink", cab.hosts[u % 2] ?? "—"],
      ],
    };
  }

  return {
    eyebrow: `${floor} · ${cab.label}`,
    title: `${cab.id} · U${3 + u * 3}`,
    status: { label: "Healthy", tone: "ok" },
    rows: [
      ["Role", "compute / storage"],
      ["Model", u % 2 ? "Dell PowerEdge R660" : "NetApp AFF A400"],
      ["Power", `${(0.4 + ((u * 7) % 5) / 10).toFixed(1)} kW`],
    ],
  };
}
