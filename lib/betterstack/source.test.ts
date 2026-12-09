import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const envState = vi.hoisted(() => ({ live: false }));
vi.mock("@/lib/env", () => ({
  env: { betterstack: { token: "tok" } },
  live: {
    get betterstack() {
      return envState.live;
    },
  },
}));

import { generateAlertStorm } from "@/lib/alerts";
import { scenario } from "@/lib/scenario";
import { getAlerts, getIncident, listRecentIncidents } from "@/lib/sources/betterstack";

import { clearIncidents, saveIncident } from "./store";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const realIncident = {
  id: "999",
  type: "incident",
  attributes: { name: "core-sw down", status: "Acknowledged", started_at: "2026-12-09T10:00:00Z", extra: 1 },
};

const KEYS = ["alert_count", "by_device", "by_service", "first_alert_at", "id", "name", "sample", "started_at", "status"];

beforeEach(() => {
  clearIncidents();
  envState.live = false;
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("lib/sources/betterstack", () => {
  it("mock mode keeps the original shape", async () => {
    const inc = await getIncident("INC-1");
    expect(Object.keys(inc).sort()).toEqual(KEYS);
    expect(inc).toMatchObject({ id: "INC-1", name: scenario.incident.name, status: "Started", started_at: scenario.incident.startedAt });
    expect(inc.alert_count).toBe(generateAlertStorm(scenario).length);
    expect(inc.sample).toHaveLength(5);
  });

  it("live mode merges real metadata with the mock storm", async () => {
    envState.live = true;
    const fetch = vi.fn(async () => json({ data: realIncident }));
    vi.stubGlobal("fetch", fetch);
    const inc = await getIncident("999");
    expect(fetch).toHaveBeenCalledOnce();
    expect(Object.keys(inc).sort()).toEqual(KEYS);
    expect(inc).toMatchObject({ id: "999", name: "core-sw down", status: "Acknowledged", started_at: "2026-12-09T10:00:00Z" });
    expect(inc.alert_count).toBe(generateAlertStorm(scenario).length);
  });

  it("live errors warn and fall back to mock", async () => {
    envState.live = true;
    vi.stubGlobal("fetch", vi.fn(async () => json({ errors: "unauthorized" }, 401)));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const inc = await getIncident("INC-1");
    expect(warn).toHaveBeenCalled();
    expect(inc.name).toBe(scenario.incident.name);
  });

  it("uses a webhook-stored incident when not live", async () => {
    saveIncident({
      id: "777", name: "from webhook", status: "Resolved", cause: null, started_at: "2026-12-01T00:00:00Z",
      resolved_at: null, url: null, received_at: "2026-12-01T00:01:00Z", event: null, raw: {},
    });
    const inc = await getIncident("777");
    expect(inc).toMatchObject({ id: "777", name: "from webhook", status: "Resolved" });
  });

  it("getAlerts is the seeded storm", async () => {
    expect(await getAlerts()).toEqual(generateAlertStorm(scenario));
  });

  it("listRecentIncidents: mock when nothing else, live list when token", async () => {
    expect(await listRecentIncidents()).toEqual([expect.objectContaining({ id: scenario.incident.id, source: "mock" })]);
    envState.live = true;
    vi.stubGlobal("fetch", vi.fn(async () => json({ data: [realIncident], pagination: null })));
    expect(await listRecentIncidents()).toEqual([expect.objectContaining({ id: "999", source: "live" })]);
  });
});
