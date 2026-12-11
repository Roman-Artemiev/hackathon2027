import { redact } from "@/lib/redact";
import { env, live } from "@/lib/env";
import { handleIpf } from "@/lib/ipf/api";
import { diffLines, sectionOf } from "@/lib/ipf/diff";
import type { PathLookupResponse } from "@/lib/ipf/pathlookup";
import type { TableResult } from "@/lib/ipf/query";
import { scenario } from "@/lib/scenario";

// IP Fabric client. With IPF_URL + IPF_TOKEN set (and DATA_MODE != mock) it talks to the real
// REST API at ${IPF_URL}/api/v7.0/...; otherwise, or on any live error, it uses the in-process
// mock in lib/ipf (same API, same code path). Return shapes are the contract with the chat tools.

const API_VERSION = process.env.IPF_API_VERSION?.trim() || "v7.0";
const TIMEOUT_MS = Number(process.env.IPF_TIMEOUT_MS) || 8000;
const MAX_CHANGES = 25;

export type Source = "live" | "mock";

type Transport = {
  source: Source;
  get(path: string, search?: Record<string, string>): Promise<unknown>;
  getText(path: string, search?: Record<string, string>): Promise<string>;
  post(path: string, body: unknown): Promise<unknown>;
};

export class IpfError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

const mockTransport: Transport = {
  source: "mock",
  async get(path, search) {
    return unwrap(handleIpf({ method: "GET", path: path.split("/"), search: new URLSearchParams(search) })).json;
  },
  async getText(path, search) {
    return unwrap(handleIpf({ method: "GET", path: path.split("/"), search: new URLSearchParams(search) })).text ?? "";
  },
  async post(path, body) {
    return unwrap(handleIpf({ method: "POST", path: path.split("/"), body })).json;
  },
};

function unwrap<T extends { status: number; json?: unknown }>(r: T): T {
  if (r.status >= 400) throw new IpfError(r.status, `IPF mock ${r.status}: ${JSON.stringify(r.json)}`);
  return r;
}

function liveTransport(baseUrl: string, token: string): Transport {
  const call = async (method: string, path: string, opts: { search?: Record<string, string>; body?: unknown } = {}) => {
    const qs = opts.search ? `?${new URLSearchParams(opts.search)}` : "";
    const res = await fetch(`${baseUrl}/api/${API_VERSION}/${path}${qs}`, {
      method,
      headers: { "X-API-Token": token, "Content-Type": "application/json", Accept: "application/json, text/plain" },
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    if (!res.ok) throw new IpfError(res.status, `IPF ${method} /${path} → ${res.status} ${redact(await res.text(), [token]).slice(0, 200)}`);
    return res;
  };
  return {
    source: "live",
    get: async (path, search) => (await call("GET", path, { search })).json(),
    getText: async (path, search) => (await call("GET", path, { search })).text(),
    post: async (path, body) => (await call("POST", path, { body })).json(),
  };
}

/** Run against the live API when configured; on any error warn and redo the work on the mock. */
async function withIpf<T>(label: string, fn: (t: Transport) => Promise<T>): Promise<T & { source: Source }> {
  if (live.ipf && env.ipf.url && env.ipf.token) {
    try {
      return { ...(await fn(liveTransport(env.ipf.url, env.ipf.token))), source: "live" as const };
    } catch (e) {
      console.warn(`[ipfabric] live ${label} failed, falling back to mock:`, redact(e instanceof Error ? e.message : String(e)));
    }
  }
  return { ...(await fn(mockTransport)), source: "mock" as const };
}

const table = (t: Transport, name: string, body: Record<string, unknown>) => t.post(`tables/${name}`, body) as Promise<TableResult>;

/** Our scenario's short snapshot ids ("4821") mean "previous" / "last" on any IP Fabric instance. */
export function snapshotRef(id: string): string {
  if (id === scenario.snapshots.after.id) return "$last";
  if (id === scenario.snapshots.before.id) return "$prev";
  return id;
}

type SnapshotInfo = { id: string; name?: string | null; tsStart: number; state?: string; status?: string; isLastSnapshot?: boolean };

async function snapshotTs(t: Transport, ref: string): Promise<number> {
  const list = ((await t.get("snapshots")) as SnapshotInfo[])
    .filter((s) => (s.state ? s.state === "loaded" : true))
    .sort((a, b) => b.tsStart - a.tsStart);
  const s = ref === "$last" ? list[0] : ref === "$prev" ? list[1] : list.find((x) => x.id === ref || x.name?.startsWith(`#${ref} `));
  if (!s) throw new IpfError(404, `Snapshot ${ref} not found`);
  return s.tsStart;
}

const iso = (ms: number) => new Date(ms).toISOString().replace(".000Z", "Z");

// ---------------------------------------------------------------- inventory

export type InventoryDevice = { hostname: string; siteName: string; devType: string; loginIp: string; rack: string };

export async function inventoryDevices() {
  if (live.ipf) {
    const r = await withIpf("inventoryDevices", async (t) => {
      const res = await table(t, "inventory/devices", {
        columns: ["hostname", "siteName", "devType", "loginIp"],
        filters: { siteName: ["eq", scenario.site] },
        snapshot: "$last",
        pagination: { limit: 1000, start: 0 },
        sort: { column: "hostname", order: "asc" },
      });
      const rack = new Map(scenario.devices.map((d) => [d.hostname, d.rack]));
      return {
        _meta: { count: res._meta.count, snapshot: res._meta.snapshot ?? "$last" },
        data: res.data.map(
          (d): InventoryDevice => ({
            hostname: String(d.hostname),
            siteName: String(d.siteName),
            devType: String(d.devType),
            loginIp: String(d.loginIp ?? ""),
            rack: rack.get(String(d.hostname)) ?? "",
          }),
        ),
      };
    });
    if (r.source === "live") return { _meta: { ...r._meta, source: r.source }, data: r.data };
  }
  // Mock: the demo DC exactly as data/scenario.json describes it (servers included).
  return {
    _meta: { count: scenario.devices.length, snapshot: scenario.snapshots.after.id, source: "mock" as Source },
    data: scenario.devices.map(
      (d): InventoryDevice => ({ hostname: d.hostname, siteName: scenario.site, devType: d.kind, loginIp: d.ip, rack: d.rack }),
    ),
  };
}

// ---------------------------------------------------------------- snapshot compare (config diffs)

export type ConfigChange = {
  id: string;
  hostname: string;
  status: "changed";
  ts: string;
  author: string;
  ticket: string | null;
  section: string;
  summary: string;
  diff: { line: number; op: " " | "+" | "-"; text: string }[];
};

type ConfigRow = { hostname: string; sn: string; lastChangeAt: number; hash: string; relatedHash: string | null };

async function previousHash(t: Transport, row: ConfigRow): Promise<string | null> {
  if (row.relatedHash) return row.relatedHash;
  const res = await table(t, "management/configuration", {
    columns: ["hostname", "lastChangeAt", "hash"],
    filters: { and: [{ hostname: ["eq", row.hostname] }, { lastChangeAt: ["lt", row.lastChangeAt] }] },
    sort: { column: "lastChangeAt", order: "desc" },
    pagination: { limit: 1, start: 0 },
  });
  return (res.data[0]?.hash as string | undefined) ?? null;
}

async function toChange(t: Transport, row: ConfigRow): Promise<ConfigChange> {
  // Same device + same timestamp as a scenario change: it is that change (keeps ids/author/ticket
  // stable when IPF_URL points at our own mock). A real instance never matches by accident.
  const known = scenario.changes.find((c) => c.hostname === row.hostname && Date.parse(c.at) === row.lastChangeAt);
  if (known) {
    const { id, hostname, at, author, ticket, section, summary, diff } = known;
    return { id, hostname, status: "changed", ts: at, author, ticket, section, summary, diff };
  }
  const prev = await previousHash(t, row);
  const [after, before] = await Promise.all([
    t.getText("tables/management/configuration/download", { hash: row.hash }),
    prev ? t.getText("tables/management/configuration/download", { hash: prev }) : Promise.resolve(""),
  ]);
  const diff = diffLines(before, after);
  const first = diff.find((l) => l.op !== " ");
  const section = first ? sectionOf(after, first.line) : "global";
  const adds = diff.filter((l) => l.op === "+").length;
  const dels = diff.filter((l) => l.op === "-").length;
  return {
    id: `${row.hostname}@${row.hash.slice(0, 8)}`,
    hostname: row.hostname,
    status: "changed",
    ts: iso(row.lastChangeAt),
    author: "unknown",
    ticket: null,
    section,
    summary: prev ? `${adds} line(s) added, ${dels} removed under ${section}` : "First saved configuration",
    diff,
  };
}

export async function compareSnapshots(before: string, after: string) {
  const r = await withIpf("compareSnapshots", async (t) => {
    const [tsBefore, tsAfter] = await Promise.all([snapshotTs(t, snapshotRef(before)), snapshotTs(t, snapshotRef(after))]);
    const res = await table(t, "management/configuration", {
      columns: ["hostname", "sn", "lastChangeAt", "hash", "relatedHash"],
      filters: { and: [{ lastChangeAt: ["gt", tsBefore] }, { lastChangeAt: ["lte", tsAfter] }] },
      sort: { column: "lastChangeAt", order: "desc" },
      pagination: { limit: MAX_CHANGES, start: 0 },
    });
    const data = await Promise.all((res.data as unknown as ConfigRow[]).map((row) => toChange(t, row)));
    return { data };
  });
  return { _meta: { before, after, count: r.data.length, source: r.source }, data: r.data };
}

// ---------------------------------------------------------------- path lookup

type PathResult = {
  src: string;
  dst: string;
  port: number;
  hops: string[];
  status: "blocked" | "ok";
  blockedAt: { hostname: string; changeId: string; rule: string | undefined } | null;
  violations: number;
};

async function resolveIp(t: Transport, host: string): Promise<string> {
  const sd = scenario.devices.find((d) => d.hostname === host);
  if (sd) return sd.ip;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) return host;
  const dev = await table(t, "inventory/devices", {
    columns: ["hostname", "loginIp"],
    filters: { hostname: ["ieq", host] },
    snapshot: "$last",
    pagination: { limit: 1, start: 0 },
  });
  if (dev.data[0]?.loginIp) return String(dev.data[0].loginIp);
  const h = await table(t, "addressing/hosts", {
    columns: ["ip", "dnsName"],
    filters: { dnsName: ["ilike", `${host}.`] },
    snapshot: "$last",
    pagination: { limit: 1, start: 0 },
  });
  return h.data[0]?.ip ? String(h.data[0].ip) : host;
}

type ParsedPath = { hops: string[]; drop: { hostname: string; changeId?: string; rule?: string } | null };

/** Best-effort parse of a /graphs pathLookup response (exact real schema unverified, see report). */
export function parsePathResponse(json: unknown): ParsedPath {
  const gr = ((json as { graphResult?: unknown })?.graphResult ?? json) as Partial<PathLookupResponse["graphResult"]>;
  const nodes = (gr.graphs?.nodes ?? {}) as Record<string, { hostname?: string; label?: string }>;
  const edges = Object.values(gr.graphs?.edges ?? {}) as { source: string; target: string }[];
  const pl = gr.pathlookup;
  const name = (id: string) => nodes[id]?.hostname ?? nodes[id]?.label ?? id;

  let hops: string[];
  if (Array.isArray(pl?.path)) hops = pl.path.map(String);
  else {
    const targets = new Set(edges.map((e) => e.target));
    const start = Object.keys(nodes).find((id) => !targets.has(id)) ?? edges[0]?.source;
    hops = [];
    const seen = new Set<string>();
    for (let cur: string | undefined = start; cur && !seen.has(cur); cur = edges.find((e) => e.source === cur)?.target) {
      seen.add(cur);
      hops.push(name(cur));
    }
  }

  let drop: ParsedPath["drop"] = null;
  for (const [id, dec] of Object.entries(pl?.decisions ?? {})) {
    for (const tr of dec.traces ?? []) {
      const ev = (tr.events ?? []).find((e) => /drop|den|block/i.test(String(e.type)));
      if (ev && !drop) drop = { hostname: name(id), changeId: ev.changeId, rule: ev.decidingRule ?? undefined };
    }
  }
  if (!drop && pl?.passingTraffic === "none" && hops.length) drop = { hostname: hops[hops.length - 1] };
  return { hops, drop };
}

async function lookup(t: Transport, srcIp: string, dstIp: string, port: number, snapshot: string) {
  const json = await t.post("graphs", {
    parameters: {
      type: "pathLookup",
      pathLookupType: "unicast",
      protocol: "tcp",
      startingPoint: srcIp,
      destinationPoint: dstIp,
      groupBy: "siteName",
      networkMode: false,
      securedPath: true,
      l4Options: { srcPorts: "1024-65535", dstPorts: String(port) },
      ttl: 128,
      fragmentOffset: 0,
      firstHopAlgorithm: { type: "automatic" },
    },
    snapshot,
  });
  return parsePathResponse(json);
}

const changeHost = (id: string) => scenario.changes.find((c) => c.id === id)?.hostname ?? (id.includes("@") ? id.split("@")[0] : null);

/** Path lookup. `assumeRollback` simulates the network with the given change reverted. */
export async function pathLookup(src: string, dst: string, opts: { port?: number; assumeRollback?: string } = {}): Promise<PathResult> {
  const port = opts.port ?? 5432;
  const r = await withIpf("pathLookup", async (t) => {
    const [srcIp, dstIp] = await Promise.all([resolveIp(t, src), resolveIp(t, dst)]);
    let res = await lookup(t, srcIp, dstIp, port, "$last");
    // Rollback simulation: if the drop sits on the rolled-back change's device, re-run on the
    // snapshot taken before that change.
    if (res.drop && opts.assumeRollback && changeHost(opts.assumeRollback) === res.drop.hostname) {
      const pre = await lookup(t, srcIp, dstIp, port, snapshotRef(scenario.snapshots.before.id));
      res = { hops: res.hops, drop: pre.drop };
    }
    return res;
  });
  const drop = r.drop;
  return {
    src,
    dst,
    port,
    hops: r.hops,
    status: drop ? "blocked" : "ok",
    blockedAt: drop
      ? {
          hostname: drop.hostname,
          changeId: drop.changeId ?? scenario.changes.find((c) => c.hostname === drop.hostname && c.blocks)?.id ?? "unknown",
          rule: drop.rule,
        }
      : null,
    violations: drop ? 1 : 0,
  };
}

// ---------------------------------------------------------------- snapshots (UI pages)

export type SnapshotSummary = {
  id: string;
  num: string;
  name: string;
  tsStart: number;
  locked: boolean;
  isLast: boolean;
  totalDevCount: number;
  deviceAddedCount: number;
  deviceRemovedCount: number;
  creator: string | null;
};

type SnapshotRowRaw = SnapshotInfo & {
  locked?: boolean;
  totalDevCount?: number;
  deviceAddedCount?: number;
  deviceRemovedCount?: number;
  creatorUsername?: string | null;
};

/** All loaded snapshots, newest first. */
export async function listSnapshots() {
  const r = await withIpf("listSnapshots", async (t) => ({ rows: (await t.get("snapshots")) as SnapshotRowRaw[] }));
  const data: SnapshotSummary[] = r.rows
    .filter((s) => (s.state ? s.state === "loaded" : true))
    .sort((a, b) => b.tsStart - a.tsStart)
    .map((s) => ({
      id: s.id,
      num: s.name?.match(/^#(\d+)/)?.[1] ?? s.id.slice(0, 8),
      name: (s.name ?? "").replace(/^#\d+\s*/, "") || "snapshot",
      tsStart: s.tsStart,
      locked: !!s.locked,
      isLast: !!s.isLastSnapshot,
      totalDevCount: s.totalDevCount ?? 0,
      deviceAddedCount: s.deviceAddedCount ?? 0,
      deviceRemovedCount: s.deviceRemovedCount ?? 0,
      creator: s.creatorUsername ?? null,
    }));
  return { source: r.source, data };
}

/** Devices added / removed between two snapshots (IP Fabric management/changes/devices). */
export async function deviceChanges(before: string, after: string) {
  const r = await withIpf("deviceChanges", async (t) => {
    const res = await table(t, "management/changes/devices", {
      columns: ["hostname", "status"],
      bindVariables: { before: snapshotRef(before), after: snapshotRef(after) },
      pagination: { limit: 200, start: 0 },
    });
    return { rows: res.data as { hostname: string; status: string }[] };
  });
  return {
    source: r.source,
    added: r.rows.filter((x) => x.status === "added").map((x) => x.hostname),
    removed: r.rows.filter((x) => x.status === "removed").map((x) => x.hostname),
  };
}
