import type { Alert } from "@/lib/alerts";

import { redact } from "./status";

// Read the shipped alert logs back from Better Stack Telemetry with SQL over HTTP. Server-only.
// Docs (checked 2026-12): https://betterstack.com/docs/logs/query-api/connect-remotely/
//   POST https://<region>-connect.betterstackdata.com   HTTP Basic auth (connection username/password)
//   body = SQL (text/plain), FORMAT JSONEachRow. Tables: remote(t<team>_<source>_logs) = hot data,
//   s3Cluster(primary, t<team>_<source>_s3) WHERE _row_type = 1 = archived logs; UNION ALL both.
//   Columns: dt DateTime64(6,'UTC'), raw String (the shipped JSON). Max 4 concurrent log queries.
// Credentials: a ClickHouse connection created with POST https://telemetry.betterstack.com/api/v3/connections
//   (https://betterstack.com/docs/logs/api/connections/create/); the password is shown only once.
//
// Safety: user input is NEVER put into the SQL text. Values travel as ClickHouse query parameters
// ({name:Type} in the SQL, param_<name> in the URL) and are validated first. The only interpolated
// identifier is the table prefix from server env, which must match TABLE_RE.

export const LEVELS = ["error", "warn", "info"] as const;
export type Level = (typeof LEVELS)[number];

export const MAX_LIMIT = 1000;
export const MAX_OFFSET = 100_000;
export const MAX_RANGE_MS = 31 * 24 * 3600 * 1000;
const DEFAULT_TIMEOUT_MS = 8000;

const TABLE_RE = /^t\d+_[a-z0-9_]{1,100}$/;
export const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
export const NAME_RE = /^[A-Za-z0-9._:-]{1,128}$/;

export type QueryConfig = { url: string; user: string; password: string; table?: string; timeoutMs: number };

const read = (k: string) => process.env[k]?.trim() || undefined;

/** Host + user + password required. Table is optional here (discovered from the ingest host when missing). */
export function queryConfig(): QueryConfig | null {
  if (read("DATA_MODE") === "mock") return null;
  const host = read("BETTERSTACK_QUERY_HOST");
  const user = read("BETTERSTACK_QUERY_USER");
  const password = read("BETTERSTACK_QUERY_PASSWORD");
  if (!host || !user || !password) return null;
  const url = (/^https?:\/\//i.test(host) ? host : `https://${host}`).replace(/\/+$/, "");
  const t = Number(read("BETTERSTACK_QUERY_TIMEOUT_MS"));
  return { url, user, password, table: read("BETTERSTACK_QUERY_TABLE"), timeoutMs: Number.isFinite(t) && t > 0 ? t : DEFAULT_TIMEOUT_MS };
}

export class BetterStackQueryError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
  ) {
    super(redact(message));
    this.name = "BetterStackQueryError";
  }
}

export function assertTable(table: string): string {
  if (!TABLE_RE.test(table)) throw new BetterStackQueryError(`Invalid Better Stack table "${table.slice(0, 40)}": expected t<team>_<source>`);
  return table;
}

// ---- table discovery: source whose ingesting host is BETTERSTACK_INGEST_HOST -> t<team_id>_<table_name>

let discovered: { table: string } | { error: string; at: number } | undefined;

export function resetTableCache() {
  discovered = undefined;
}

export async function resolveTable(config: QueryConfig, doFetch: typeof fetch = fetch): Promise<string> {
  if (config.table) return assertTable(config.table);
  if (discovered && "table" in discovered) return discovered.table;
  if (discovered && Date.now() - discovered.at < 60_000) throw new BetterStackQueryError(discovered.error);
  const token = read("BETTERSTACK_API_TOKEN");
  const host = read("BETTERSTACK_INGEST_HOST")?.replace(/^https?:\/\//i, "").replace(/\/+$/, "");
  const fail = (error: string): never => {
    discovered = { error, at: Date.now() };
    throw new BetterStackQueryError(error);
  };
  if (!token || !host) return fail("BETTERSTACK_QUERY_TABLE not set and no BETTERSTACK_API_TOKEN + BETTERSTACK_INGEST_HOST to discover it");
  try {
    const res = await doFetch("https://telemetry.betterstack.com/api/v1/sources?per_page=50", {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(config.timeoutMs),
      cache: "no-store",
    });
    if (!res.ok) return fail(`sources API ${res.status}`);
    const body = (await res.json()) as { data?: { attributes?: { ingesting_host?: string; table_name?: string; team_id?: number | string } }[] };
    const src = body.data?.find((s) => s.attributes?.ingesting_host === host)?.attributes;
    if (!src?.table_name || src.team_id == null) {
      return fail(`ingest source ${host} is not visible to BETTERSTACK_API_TOKEN's team; set BETTERSTACK_QUERY_TABLE`);
    }
    const table = assertTable(`t${String(src.team_id).replace(/^t/, "")}_${src.table_name}`);
    discovered = { table };
    return table;
  } catch (e) {
    if (e instanceof BetterStackQueryError) throw e;
    return fail(`sources API failed: ${redact((e as Error).message)}`);
  }
}

// ---- filters

export type EventFilters = {
  from: Date;
  to: Date;
  incidentId?: string;
  device?: string;
  service?: string;
  level?: Level;
  limit: number;
  offset: number;
};

/** Throws BetterStackQueryError on anything outside the whitelist. Route handlers validate with zod first. */
export function validateFilters(f: EventFilters): EventFilters {
  const bad = (m: string): never => {
    throw new BetterStackQueryError(`Invalid filter: ${m}`, 400);
  };
  if (!(f.from instanceof Date) || Number.isNaN(f.from.getTime())) bad("from");
  if (!(f.to instanceof Date) || Number.isNaN(f.to.getTime())) bad("to");
  if (f.to.getTime() <= f.from.getTime()) bad("to must be after from");
  if (f.to.getTime() - f.from.getTime() > MAX_RANGE_MS) bad("range longer than 31 days");
  if (f.incidentId !== undefined && !ID_RE.test(f.incidentId)) bad("incident_id");
  if (f.device !== undefined && !NAME_RE.test(f.device)) bad("device");
  if (f.service !== undefined && !NAME_RE.test(f.service)) bad("service");
  if (f.level !== undefined && !(LEVELS as readonly string[]).includes(f.level)) bad("level");
  if (!Number.isInteger(f.limit) || f.limit < 1 || f.limit > MAX_LIMIT) bad("limit");
  if (!Number.isInteger(f.offset) || f.offset < 0 || f.offset > MAX_OFFSET) bad("offset");
  return f;
}

/** ClickHouse DateTime64 literal for a query parameter: "YYYY-MM-DD HH:MM:SS.ffffff" (UTC). */
export const chTime = (d: Date) => `${d.toISOString().slice(0, 23).replace("T", " ")}000`;

export type BuiltQuery = { sql: string; params: Record<string, string> };

/** Pure: SQL text with placeholders only, plus the bound values. */
export function buildEventsQuery(table: string, filters: EventFilters): BuiltQuery {
  const t = assertTable(table);
  const f = validateFilters(filters);
  const params: Record<string, string> = { from: chTime(f.from), to: chTime(f.to) };
  const where = ["dt BETWEEN {from:DateTime64(6, 'UTC')} AND {to:DateTime64(6, 'UTC')}"];
  const field = (name: string, key: keyof EventFilters & string, value: string | undefined) => {
    if (value === undefined) return;
    params[key] = value;
    where.push(`JSONExtractString(raw, '${name}') = {${key}:String}`);
  };
  field("incident_id", "incidentId", f.incidentId);
  field("device", "device", f.device);
  field("service", "service", f.service);
  field("level", "level", f.level);
  const cond = where.join(" AND ");
  const sql = [
    "SELECT dt, raw, count() OVER () AS total FROM (",
    "SELECT DISTINCT dt, raw FROM (",
    `SELECT dt, raw FROM remote(${t}_logs) WHERE ${cond}`,
    "UNION ALL",
    `SELECT dt, raw FROM s3Cluster(primary, ${t}_s3) WHERE _row_type = 1 AND ${cond}`,
    "))",
    `ORDER BY dt ASC, raw ASC LIMIT ${f.limit} OFFSET ${f.offset}`,
    "FORMAT JSONEachRow",
  ].join("\n");
  return { sql, params };
}

// ---- normalization: one row -> the app's Alert type

export type EventRow = { dt?: unknown; raw?: unknown; total?: unknown };

const str = (v: unknown): string | undefined => (typeof v === "string" && v.trim() ? v : typeof v === "number" ? String(v) : undefined);

/** "2026-12-24 03:08:58.330000" (UTC) or ISO -> ISO with ms, else undefined. */
export function isoFrom(v: unknown): string | undefined {
  const s = str(v);
  if (!s) return undefined;
  const iso = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(s) && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(s) ? `${s.replace(" ", "T")}Z` : s;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? undefined : new Date(ms).toISOString();
}

const SEVERITY_OF_LEVEL: Record<string, string> = { error: "major", warn: "warning", info: "info" };

export function normalizeRow(row: EventRow, index = 0): Alert {
  let j: Record<string, unknown> = {};
  if (typeof row.raw === "string") {
    try {
      const parsed = JSON.parse(row.raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) j = parsed as Record<string, unknown>;
    } catch {
      j = { message: row.raw };
    }
  } else if (row.raw && typeof row.raw === "object") {
    j = row.raw as Record<string, unknown>;
  }
  const at = isoFrom(j.dt) ?? isoFrom(row.dt) ?? new Date(0).toISOString();
  const device = str(j.device) ?? str(j.host) ?? str(j.hostname) ?? "unknown";
  let message = str(j.message) ?? str(j.msg) ?? "";
  if (message.startsWith(`${device}: `)) message = message.slice(device.length + 2); // logs.ts prefixes the device
  const level = str(j.level)?.toLowerCase();
  return {
    id: str(j.alert_id) ?? str(j.id) ?? `bs-${at}-${index}`,
    at,
    device,
    target: str(j.target) ?? null,
    service: str(j.service) ?? "unknown",
    kind: str(j.kind) ?? "log",
    severity: str(j.severity) ?? (level && SEVERITY_OF_LEVEL[level]) ?? "info",
    message,
  };
}

// ---- execution

export type EventsPage = { events: Alert[]; total?: number; nextOffset: number | null };

export async function runQuery(config: QueryConfig, q: BuiltQuery, doFetch: typeof fetch = fetch): Promise<EventRow[]> {
  const credentials = [config.user, config.password, Buffer.from(`${config.user}:${config.password}`).toString("base64")];
  const url = new URL(config.url);
  url.searchParams.set("max_execution_time", String(Math.ceil(config.timeoutMs / 1000)));
  for (const [k, v] of Object.entries(q.params)) url.searchParams.set(`param_${k}`, v);
  let res: Response;
  try {
    res = await doFetch(url, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${config.user}:${config.password}`).toString("base64")}`,
        "Content-Type": "text/plain", // required: a form content type makes ClickHouse see an empty query
      },
      body: q.sql,
      signal: AbortSignal.timeout(config.timeoutMs),
      cache: "no-store",
    });
  } catch (e) {
    throw new BetterStackQueryError(`Better Stack query failed: ${redact((e as Error).message, credentials)}`);
  }
  const text = await res.text();
  if (!res.ok) {
    let detail = text;
    try {
      detail = (JSON.parse(text) as { exception?: string }).exception ?? text;
    } catch {}
    throw new BetterStackQueryError(`Better Stack query ${res.status}: ${redact(detail, credentials).replace(/\s+/g, " ").trim().slice(0, 200)}`, res.status);
  }
  const rows: EventRow[] = [];
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    let row: unknown;
    try {
      row = JSON.parse(line);
    } catch {
      throw new BetterStackQueryError("Better Stack query returned a non-JSON row");
    }
    if (row && typeof row === "object" && "exception" in row) throw new BetterStackQueryError(`Better Stack query: ${redact(String((row as { exception: unknown }).exception), credentials).slice(0, 200)}`);
    rows.push(row as EventRow);
  }
  return rows;
}

/** One page of events, normalized. Throws BetterStackQueryError. */
export async function queryEvents(filters: EventFilters, opts: { config?: QueryConfig | null; fetch?: typeof fetch } = {}): Promise<EventsPage> {
  const config = opts.config === undefined ? queryConfig() : opts.config;
  if (!config) throw new BetterStackQueryError("Better Stack query not configured");
  const table = await resolveTable(config, opts.fetch);
  const rows = await runQuery(config, buildEventsQuery(table, filters), opts.fetch);
  const totalRaw = Number(rows[0]?.total);
  const total = Number.isFinite(totalRaw) ? totalRaw : filters.offset === 0 ? 0 : undefined;
  const events = rows.map((r, i) => normalizeRow(r, filters.offset + i));
  const end = filters.offset + events.length;
  const more = total !== undefined ? end < total : events.length === filters.limit;
  return { events, total, nextOffset: more && end <= MAX_OFFSET ? end : null };
}

/** Every event of a filter set (pages of MAX_LIMIT, at most maxPages). */
export async function queryAllEvents(filters: Omit<EventFilters, "limit" | "offset">, opts: { config?: QueryConfig | null; fetch?: typeof fetch; maxPages?: number } = {}): Promise<Alert[]> {
  const out: Alert[] = [];
  let offset: number | null = 0;
  for (let page = 0; offset !== null && page < (opts.maxPages ?? 5); page++) {
    const r: EventsPage = await queryEvents({ ...filters, limit: MAX_LIMIT, offset }, opts);
    out.push(...r.events);
    offset = r.nextOffset;
  }
  return out;
}

// ---- opaque cursor (offset), validated on decode

export const encodeCursor = (offset: number) => Buffer.from(JSON.stringify({ o: offset })).toString("base64url");

export function decodeCursor(cursor: string): number | null {
  if (cursor.length > 64) return null;
  try {
    const o = (JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")) as { o?: unknown }).o;
    return typeof o === "number" && Number.isInteger(o) && o >= 0 && o <= MAX_OFFSET ? o : null;
  } catch {
    return null;
  }
}
