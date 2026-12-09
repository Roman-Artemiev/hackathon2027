import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { generateAlertStorm } from "@/lib/alerts";
import { scenario } from "@/lib/scenario";
import { getAlerts, getAlertsStatus, resetAlertsCache } from "@/lib/sources/betterstack";

import { toLogRecord } from "./logs";
import { resetTableCache } from "./query";
import { integrationStatus, resetStatus } from "./status";

const storm = generateAlertStorm(scenario);

function body(list: typeof storm, incidentId: string) {
  return list
    .map((a) => JSON.stringify({ dt: a.at.replace("T", " ").replace("Z", "000"), raw: JSON.stringify(toLogRecord(a, { incidentId, scenarioId: scenario.id })), total: list.length }))
    .join("\n");
}

beforeEach(() => {
  resetAlertsCache();
  resetTableCache();
  resetStatus();
  vi.stubEnv("DATA_MODE", "");
  vi.stubEnv("BETTERSTACK_QUERY_HOST", "q.test");
  vi.stubEnv("BETTERSTACK_QUERY_USER", "user");
  vi.stubEnv("BETTERSTACK_QUERY_PASSWORD", "pass");
  vi.stubEnv("BETTERSTACK_QUERY_TABLE", "t1_demo");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("getAlerts(incidentId)", () => {
  it("mock without id, for mock ids, and when not configured (no fetch)", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    expect(await getAlerts()).toEqual(storm);
    expect(getAlertsStatus()).toMatchObject({ source: "mock", reason: "no incident id" });
    expect(await getAlerts("INC-1207")).toEqual(storm);
    expect(getAlertsStatus()).toMatchObject({ source: "mock", reason: "mock incident id" });
    vi.stubEnv("BETTERSTACK_QUERY_PASSWORD", "");
    expect(await getAlerts("123")).toEqual(storm);
    expect(getAlertsStatus()?.reason).toMatch(/not configured/);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("accepts a complete live storm, filtered by incident, and caches it", async () => {
    // shuffled order + live ids: the result must still be the storm sorted like the mock
    const fetch = vi.fn(async () => new Response(body([...storm].reverse(), "123")));
    vi.stubGlobal("fetch", fetch);
    const live = await getAlerts("123");
    expect(live).toEqual(storm);
    expect(getAlertsStatus()).toMatchObject({ source: "live", incidentId: "123", liveCount: 500, expectedCount: 500 });
    const [url, init] = fetch.mock.calls[0] as unknown as [URL, RequestInit];
    expect(url.searchParams.get("param_incidentId")).toBe("123");
    expect(url.searchParams.get("param_from")).toMatch(/^2026-12-24 0[12]:/);
    expect(String(init.body)).toContain("{incidentId:String}");
    await getAlerts("123");
    expect(fetch).toHaveBeenCalledOnce();
    expect(getAlertsStatus()?.reason).toBe("cached live storm");
  });

  it("partial data (ingestion lag) -> mock with the reason, retried later not immediately", async () => {
    const fetch = vi.fn(async () => new Response(body(storm.slice(0, 250), "123")));
    vi.stubGlobal("fetch", fetch);
    expect(await getAlerts("123")).toEqual(storm);
    expect(getAlertsStatus()).toMatchObject({ source: "mock", liveCount: 250, reason: expect.stringMatching(/250 != expected 500/) });
    await getAlerts("123");
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("query error -> mock, error recorded without credentials", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response('{"exception":"Authentication failed for user pass"}', { status: 401 })));
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await getAlerts("124")).toEqual(storm);
    const s = getAlertsStatus()!;
    expect(s).toMatchObject({ source: "mock", liveCount: null });
    expect(s.errors[0]).toMatch(/401/);
    expect(s.errors[0]).not.toContain("pass");
    expect(integrationStatus("logsQuery").lastError).toMatch(/401/);
  });

  it("DATA_MODE=mock never queries", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    vi.stubEnv("DATA_MODE", "mock");
    expect(await getAlerts("123")).toEqual(storm);
    expect(fetch).not.toHaveBeenCalled();
  });
});
