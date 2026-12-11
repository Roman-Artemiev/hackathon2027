import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { generateAlertStorm } from "@/lib/alerts";
import { scenario } from "@/lib/scenario";

import { filterMock, listEvents, stormWindow } from "./events";
import { toLogRecord } from "./logs";
import {
  BetterStackQueryError,
  buildEventsQuery,
  chTime,
  decodeCursor,
  encodeCursor,
  isoFrom,
  normalizeRow,
  queryConfig,
  queryEvents,
  resetTableCache,
  resolveTable,
  validateFilters,
  type EventFilters,
  type QueryConfig,
} from "./query";
import { integrationStatus, resetStatus } from "./status";

const alerts = generateAlertStorm(scenario);
const config: QueryConfig = { url: "https://q.test", user: "u", password: "p", table: "t1_demo", timeoutMs: 1000 };
const win = stormWindow();
const base: EventFilters = { ...win, limit: 100, offset: 0 };

/** JSONEachRow body as Better Stack returns it for shipped alerts. */
function rowsBody(list = alerts, incidentId = "42", total = list.length) {
  return list
    .map((a) => {
      const raw = JSON.stringify(toLogRecord(a, { incidentId, scenarioId: scenario.id }));
      return JSON.stringify({ dt: a.at.replace("T", " ").replace("Z", "000"), raw, total });
    })
    .join("\n");
}

const okFetch = (body: string) => vi.fn<(url: URL, init: RequestInit) => Promise<Response>>(async () => new Response(body, { status: 200 }));
const call = (f: ReturnType<typeof okFetch>) => f.mock.calls[0] as unknown as [URL, RequestInit];

beforeEach(() => {
  resetTableCache();
  resetStatus();
});
afterEach(() => vi.unstubAllEnvs());

describe("queryConfig", () => {
  it("needs host + user + password, honours DATA_MODE=mock", () => {
    vi.stubEnv("BETTERSTACK_QUERY_HOST", "eu-connect.betterstackdata.com");
    vi.stubEnv("BETTERSTACK_QUERY_USER", "u");
    vi.stubEnv("BETTERSTACK_QUERY_PASSWORD", "");
    expect(queryConfig()).toBeNull();
    vi.stubEnv("BETTERSTACK_QUERY_PASSWORD", "p");
    vi.stubEnv("BETTERSTACK_QUERY_TABLE", "t9_x");
    expect(queryConfig()).toMatchObject({ url: "https://eu-connect.betterstackdata.com", user: "u", password: "p", table: "t9_x" });
    vi.stubEnv("DATA_MODE", "mock");
    expect(queryConfig()).toBeNull();
  });
});

describe("SQL building and injection safety", () => {
  const evil = ["x' OR 1=1 --", "a'); DROP TABLE t; --", "\\' OR ''='", "db-7-01\nSELECT 1", "{from:String}", "a b"];

  it("puts values only in params, never in the SQL text", () => {
    const q = buildEventsQuery("t1_demo", { ...base, incidentId: "42", device: "db-7-01", service: "payments-db", level: "error" });
    expect(q.sql).toContain("remote(t1_demo_logs)");
    expect(q.sql).toContain("s3Cluster(primary, t1_demo_s3) WHERE _row_type = 1");
    expect(q.sql).toContain("{incidentId:String}");
    expect(q.sql).not.toContain("db-7-01");
    expect(q.sql).not.toContain("payments-db");
    expect(q.params).toEqual({ from: chTime(win.from), to: chTime(win.to), incidentId: "42", device: "db-7-01", service: "payments-db", level: "error" });
    expect(q.sql.trim().endsWith("FORMAT JSONEachRow")).toBe(true);
  });

  it.each(evil)("rejects hostile filter value %j", (v) => {
    for (const k of ["incidentId", "device", "service"] as const) {
      expect(() => buildEventsQuery("t1_demo", { ...base, [k]: v })).toThrow(BetterStackQueryError);
    }
    expect(() => buildEventsQuery("t1_demo", { ...base, level: v as never })).toThrow(/level/);
  });

  it("rejects hostile table names (the only interpolated identifier)", () => {
    for (const t of ["t1_demo) UNION SELECT", "demo", "t1_Demo", "t1_x; DROP", "t1_x--"]) {
      expect(() => buildEventsQuery(t, base)).toThrow(/Invalid Better Stack table/);
    }
  });

  it("validates times, range and integers", () => {
    expect(() => validateFilters({ ...base, from: new Date("nope") })).toThrow(/from/);
    expect(() => validateFilters({ ...base, to: base.from })).toThrow(/after/);
    expect(() => validateFilters({ ...base, to: new Date(base.from.getTime() + 32 * 86400_000) })).toThrow(/31 days/);
    for (const limit of [0, 1001, 1.5, Number.NaN]) expect(() => validateFilters({ ...base, limit })).toThrow(/limit/);
    for (const offset of [-1, 2.5, 1e9]) expect(() => validateFilters({ ...base, offset })).toThrow(/offset/);
    expect(validateFilters(base)).toBe(base);
  });

  it("formats DateTime64 params in UTC with microseconds", () => {
    expect(chTime(new Date("2026-12-24T03:08:58.330Z"))).toBe("2026-12-24 03:08:58.330000");
  });

  it("sends SQL as text/plain body with basic auth and param_ URL params", async () => {
    const f = okFetch(rowsBody(alerts.slice(0, 2), "42", 2));
    await queryEvents({ ...base, device: "db-7-01" }, { config, fetch: f as never });
    const [url, init] = call(f);
    expect(String(url)).toMatch(/^https:\/\/q\.test\/\?/);
    expect(url.searchParams.get("param_device")).toBe("db-7-01");
    expect(url.searchParams.get("max_execution_time")).toBe("1");
    expect((init.headers as Record<string, string>)["Content-Type"]).toBe("text/plain");
    expect((init.headers as Record<string, string>).Authorization).toBe(`Basic ${Buffer.from("u:p").toString("base64")}`);
    expect(init.method).toBe("POST");
    expect(String(init.body)).not.toContain("db-7-01");
  });
});

describe("normalization", () => {
  it("round-trips a shipped alert into the Alert type", () => {
    const a = alerts.find((x) => x.target)!;
    const raw = JSON.stringify(toLogRecord(a, { incidentId: "42", scenarioId: scenario.id }));
    expect(normalizeRow({ dt: "2026-12-24 03:00:00.000000", raw })).toEqual(a);
  });

  it("falls back safely on missing or broken fields", () => {
    expect(normalizeRow({ dt: "2026-12-24 03:00:01.500000", raw: "not json" }, 7)).toEqual({
      id: "bs-2026-12-24T03:00:01.500Z-7",
      at: "2026-12-24T03:00:01.500Z",
      device: "unknown",
      target: null,
      service: "unknown",
      kind: "log",
      severity: "info",
      message: "not json",
    });
    expect(normalizeRow({ raw: JSON.stringify({ level: "error", host: "h1", message: 5 }) })).toMatchObject({ device: "h1", severity: "major", message: "5", at: "1970-01-01T00:00:00.000Z" });
    expect(normalizeRow({ raw: "[1,2]" })).toMatchObject({ device: "unknown" });
  });

  it("parses ClickHouse and ISO times", () => {
    expect(isoFrom("2026-12-24 03:08:58.330000")).toBe("2026-12-24T03:08:58.330Z");
    expect(isoFrom("2026-12-24T03:08:58.330Z")).toBe("2026-12-24T03:08:58.330Z");
    expect(isoFrom("garbage")).toBeUndefined();
  });
});

describe("queryEvents / listEvents", () => {
  it("redacts explicit query credentials and Basic auth before truncating errors", async () => {
    const user = "fixture-query-user";
    const password = "fixture-query-password";
    const basic = Buffer.from(`${user}:${password}`).toString("base64");
    const fetch = vi.fn(async () => new Response(JSON.stringify({ exception: `${"!".repeat(195)}${password} ${basic}` }), { status: 401 }));
    const error = await queryEvents(base, { config: { ...config, user, password }, fetch: fetch as never }).catch((e: Error) => e);
    expect(error).toBeInstanceOf(BetterStackQueryError);
    expect((error as Error).message).not.toContain("fixture");
    expect((error as Error).message).not.toContain(basic);
    expect((error as Error).message).toContain("***");
  });

  it("returns normalized rows, total and next offset", async () => {
    const f = okFetch(rowsBody(alerts.slice(0, 100), "42", 500));
    const r = await queryEvents(base, { config, fetch: f as never });
    expect(r.events).toEqual(alerts.slice(0, 100));
    expect(r).toMatchObject({ total: 500, nextOffset: 100 });
  });

  it("raises ClickHouse errors with the exception text, without credentials", async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ exception: "Code: 516. u: Authentication failed" }), { status: 401 }));
    vi.stubEnv("BETTERSTACK_QUERY_USER", "secretuser42");
    const err = await queryEvents(base, { config: { ...config, user: "secretuser42" }, fetch: f as never }).catch((e) => e);
    expect(err).toBeInstanceOf(BetterStackQueryError);
    expect(err.message).toMatch(/401: Code: 516/);
    const f2 = vi.fn(async () => new Response(JSON.stringify({ exception: "secretuser42 failed" }), { status: 500 }));
    const err2 = await queryEvents(base, { config, fetch: f2 as never }).catch((e) => e);
    expect(err2.message).not.toContain("secretuser42");
  });

  it("live listing with cursor", async () => {
    const f = okFetch(rowsBody(alerts.slice(0, 100), "42", 500));
    const r = await listEvents(base, { config, fetch: f as never });
    expect(r.source).toBe("live");
    expect(decodeCursor(r.nextCursor!)).toBe(100);
    expect(integrationStatus("logsQuery").lastError).toBeNull();
  });

  it("falls back to the filtered mock storm on error, recording why", async () => {
    const f = vi.fn(async () => {
      throw new Error("ECONNRESET");
    });
    const r = await listEvents({ ...base, device: "db-7-01", limit: 10 }, { config, fetch: f as never });
    expect(r.source).toBe("mock");
    expect(r.errors[0]).toMatch(/ECONNRESET/);
    expect(r.events.every((e) => e.device === "db-7-01")).toBe(true);
    expect(r.total).toBe(alerts.filter((a) => a.device === "db-7-01").length);
    expect(integrationStatus("logsQuery").lastError).toMatch(/ECONNRESET/);
  });

  it("mock filter matches level, service and time like SQL", () => {
    const errors = filterMock(alerts, { ...base, level: "error", limit: 1000 });
    expect(errors.events.every((a) => ["critical", "major", "error"].includes(a.severity))).toBe(true);
    const none = filterMock(alerts, { ...base, from: new Date("2020-01-01"), to: new Date("2020-01-02") });
    expect(none).toEqual({ events: [], total: 0, nextOffset: null });
    const page = filterMock(alerts, { ...base, limit: 100, offset: 400 });
    expect(page).toMatchObject({ total: 500, nextOffset: null });
    expect(page.events).toHaveLength(100);
  });
});

describe("cursor", () => {
  it("round-trips and rejects junk", () => {
    expect(decodeCursor(encodeCursor(250))).toBe(250);
    for (const c of ["", "abc", Buffer.from('{"o":-1}').toString("base64url"), Buffer.from('{"o":"1; DROP"}').toString("base64url"), "x".repeat(65)]) {
      expect(decodeCursor(c)).toBeNull();
    }
  });
});

describe("table discovery", () => {
  it("maps the ingest host to t<team>_<table>, or explains why not", async () => {
    vi.stubEnv("BETTERSTACK_API_TOKEN", "tok");
    vi.stubEnv("BETTERSTACK_INGEST_HOST", "s2.eu.betterstackdata.com");
    const src = (host: string) => ({ data: [{ attributes: { ingesting_host: host, table_name: "grinch_demo", team_id: 77 } }] });
    const f = vi.fn(async () => new Response(JSON.stringify(src("s2.eu.betterstackdata.com"))));
    expect(await resolveTable({ ...config, table: undefined }, f as never)).toBe("t77_grinch_demo");
    resetTableCache();
    const g = vi.fn(async () => new Response(JSON.stringify(src("other"))));
    await expect(resolveTable({ ...config, table: undefined }, g as never)).rejects.toThrow(/not visible.*BETTERSTACK_QUERY_TABLE/);
  });
});
