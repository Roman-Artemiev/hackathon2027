import { afterEach, describe, expect, it, vi } from "vitest";
import { generateAlertStorm } from "@/lib/alerts";
import { scenario } from "@/lib/scenario";
import { logsConfig, shipAlerts, toLogRecord } from "./logs";

const alerts = generateAlertStorm(scenario);
const ctx = { incidentId: "42", scenarioId: scenario.id, rackOf: (d: string) => scenario.devices.find((x) => x.hostname === d)?.rack };
const config = { token: "src", url: "https://in.test" };

afterEach(() => vi.unstubAllEnvs());

describe("Better Stack logs ingest", () => {
  it("is skipped when not configured, or in DATA_MODE=mock", async () => {
    vi.stubEnv("BETTERSTACK_SOURCE_TOKEN", "");
    vi.stubEnv("BETTERSTACK_INGEST_HOST", "s1.eu.betterstackdata.com");
    expect(logsConfig()).toBeNull();
    const fetch = vi.fn();
    expect(await shipAlerts(alerts, ctx, { fetch })).toEqual({ ok: true, skipped: true, shipped: 0, batches: 0 });
    expect(fetch).not.toHaveBeenCalled();
    vi.stubEnv("BETTERSTACK_SOURCE_TOKEN", "src");
    expect(logsConfig()).toEqual({ token: "src", url: "https://s1.eu.betterstackdata.com" });
    vi.stubEnv("DATA_MODE", "mock");
    expect(logsConfig()).toBeNull();
  });

  it("ships 500 alerts as JSON arrays in batches of 250 with bearer source token", async () => {
    const fetch = vi.fn(async () => new Response(null, { status: 202 }));
    const r = await shipAlerts(alerts, ctx, { config, fetch: fetch as unknown as typeof globalThis.fetch });
    expect(r).toEqual({ ok: true, skipped: false, shipped: 500, batches: 2 });
    const calls = fetch.mock.calls as unknown as [string, RequestInit][];
    expect(calls).toHaveLength(2);
    expect(calls[0][0]).toBe("https://in.test");
    expect((calls[0][1].headers as Record<string, string>).Authorization).toBe("Bearer src");
    const batch = JSON.parse(calls[0][1].body as string);
    expect(batch).toHaveLength(250);
    expect(batch[0]).toMatchObject({ dt: alerts[0].at, device: alerts[0].device, service: alerts[0].service, kind: alerts[0].kind, incident_id: "42", scenario_id: scenario.id });
    expect(Object.keys(batch[0])).toEqual(expect.arrayContaining(["message", "level", "severity", "rack", "target"]));
  });

  it("maps severity to level and rack", () => {
    const a = alerts.find((x) => x.severity === "critical")!;
    expect(toLogRecord(a, ctx)).toMatchObject({ level: "error", severity: "critical", rack: ctx.rackOf(a.device) });
  });

  it("stops at the first failed batch and never throws", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(new Response(null, { status: 202 })).mockResolvedValueOnce(new Response(null, { status: 403 }));
    const r = await shipAlerts(alerts, ctx, { config, fetch, batchSize: 100 });
    expect(r).toMatchObject({ ok: false, shipped: 100, batches: 1, error: expect.stringContaining("403") });
    expect(fetch).toHaveBeenCalledTimes(2);
    const boom = vi.fn(async () => { throw new Error("net down"); });
    expect(await shipAlerts(alerts, ctx, { config, fetch: boom })).toMatchObject({ ok: false, shipped: 0, error: expect.stringContaining("net down") });
  });
});
