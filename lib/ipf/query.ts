// IP Fabric table query engine: { columns, filters, sort, pagination } over a row stream.

export type Row = Record<string, unknown>;

export type Filter = { [column: string]: unknown[] } | { and: Filter[] } | { or: Filter[] };

export type TableQuery = {
  columns?: string[];
  snapshot?: string;
  filters?: Filter | Record<string, unknown>;
  pagination?: { limit?: number; start?: number };
  sort?: { column: string; order?: "asc" | "desc" };
  bindVariables?: Record<string, unknown>;
  reports?: unknown;
  attributeFilters?: unknown;
};

export type TableResult = {
  data: Row[];
  _meta: { count: number; size: number; limit: number; start: number; snapshot: string | null };
};

export class QueryError extends Error {
  constructor(message: string) {
    super(message);
  }
}

const MAX_LIMIT = 10_000;

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const num = (v: unknown) => (typeof v === "number" ? v : Number(v));

function cmp(op: string, actual: unknown, expected: unknown): boolean {
  if (Array.isArray(actual)) return actual.some((a) => cmp(op, a, expected));
  const a = str(actual);
  const e = str(expected);
  switch (op) {
    case "eq":
      return typeof actual === "number" ? actual === num(expected) : a === e;
    case "neq":
      return !cmp("eq", actual, expected);
    case "ieq":
      return a.toLowerCase() === e.toLowerCase();
    case "nieq":
      return a.toLowerCase() !== e.toLowerCase();
    case "like":
      return a.includes(e);
    case "notlike":
      return !a.includes(e);
    case "ilike":
      return a.toLowerCase().includes(e.toLowerCase());
    case "inotlike":
      return !a.toLowerCase().includes(e.toLowerCase());
    case "reg":
      return new RegExp(e).test(a);
    case "nreg":
      return !new RegExp(e).test(a);
    case "ireg":
      return new RegExp(e, "i").test(a);
    case "nireg":
      return !new RegExp(e, "i").test(a);
    case "gt":
      return num(actual) > num(expected);
    case "gte":
      return num(actual) >= num(expected);
    case "lt":
      return num(actual) < num(expected);
    case "lte":
      return num(actual) <= num(expected);
    case "empty": {
      const isEmpty = actual === null || actual === undefined || a === "";
      return expected === true || expected === "true" ? isEmpty : !isEmpty;
    }
    default:
      throw new QueryError(`Unsupported filter operator "${op}"`);
  }
}

export function matches(row: Row, f: unknown): boolean {
  if (!f || typeof f !== "object") return true;
  for (const [key, val] of Object.entries(f as Record<string, unknown>)) {
    if (key === "and") {
      if (!(val as unknown[]).every((x) => matches(row, x))) return false;
    } else if (key === "or") {
      const list = val as unknown[];
      if (list.length && !list.some((x) => matches(row, x))) return false;
    } else {
      if (!Array.isArray(val) || val.length < 2) throw new QueryError(`Bad filter for "${key}"`);
      // ["color", "eq", "0"] style filters are ignored (no colors in the mock).
      if (val[0] === "color") continue;
      if (!cmp(String(val[0]), row[key], val[1])) return false;
    }
  }
  return true;
}

/** Hostnames pinned by a top-level `hostname: ["eq"|"ieq", x]` filter, so providers can skip work. */
export function hostnameHint(f: unknown): string | null {
  if (!f || typeof f !== "object") return null;
  const h = (f as Record<string, unknown>).hostname;
  if (Array.isArray(h) && (h[0] === "eq" || h[0] === "ieq") && typeof h[1] === "string") return h[1];
  return null;
}

export function runQuery(rows: Iterable<Row>, q: TableQuery, allColumns: string[], snapshot: string | null): TableResult {
  const cols = q.columns?.length ? q.columns : allColumns;
  const unknown = cols.filter((c) => !allColumns.includes(c));
  if (unknown.length) throw new QueryError(`Unknown column(s): ${unknown.join(", ")}`);
  if (q.sort && !allColumns.includes(q.sort.column)) throw new QueryError(`Unknown sort column: ${q.sort.column}`);

  const limit = Math.min(Math.max(1, Number(q.pagination?.limit ?? MAX_LIMIT)), MAX_LIMIT);
  const start = Math.max(0, Number(q.pagination?.start ?? 0));
  const project = (r: Row) => Object.fromEntries(cols.map((c) => [c, r[c] ?? null]));

  let count = 0;
  let data: Row[];
  if (q.sort) {
    const all: Row[] = [];
    for (const r of rows) if (matches(r, q.filters)) all.push(r);
    const { column, order = "asc" } = q.sort;
    const dir = order === "desc" ? -1 : 1;
    all.sort((a, b) => {
      const x = a[column];
      const y = b[column];
      if (typeof x === "number" && typeof y === "number") return (x - y) * dir;
      return str(x).localeCompare(str(y), "en", { numeric: true }) * dir;
    });
    count = all.length;
    data = all.slice(start, start + limit).map(project);
  } else {
    data = [];
    for (const r of rows) {
      if (!matches(r, q.filters)) continue;
      if (count >= start && data.length < limit) data.push(project(r));
      count++;
    }
  }
  return { data, _meta: { count, size: data.length, limit, start, snapshot } };
}
