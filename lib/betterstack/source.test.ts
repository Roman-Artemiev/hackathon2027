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
import { getAlerts, getIncident, listRecentIncidents, postIncidentNote } from "@/lib/sources/betterstack";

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

  describe("postIncidentNote", () => {
    it("mock mode: no fetch, ok mock", async () => {
      const fetch = vi.fn();
      vi.stubGlobal("fetch", fetch);
      expect(await postIncidentNote("123", "note")).toEqual({ ok: true, source: "mock", incidentId: "123" });
      expect(fetch).not.toHaveBeenCalled();
    });

    it("live mode with scenario id INC-1207 stays mock", async () => {
      envState.live = true;
      const fetch = vi.fn();
      vi.stubGlobal("fetch", fetch);
      expect(await postIncidentNote("INC-1207", "note")).toEqual({ ok: true, source: "mock", incidentId: "INC-1207" });
      expect(fetch).not.toHaveBeenCalled();
    });

    it("live mode with numeric id posts a comment", async () => {
      envState.live = true;
      const fetch = vi.fn(async () => json({ data: { id: "5", type: "incident_comment", attributes: { content: "note" } } }, 201));
      vi.stubGlobal("fetch", fetch);
      expect(await postIncidentNote("1065259743", "note")).toEqual({ ok: true, source: "live", incidentId: "1065259743" });
      const [url, init] = fetch.mock.calls[0] as unknown as [URL, RequestInit];
      expect(String(url)).toMatch(/\/incidents\/1065259743\/comments$/);
      expect(init.method).toBe("POST");
      expect(JSON.parse(init.body as string)).toEqual({ content: "note" });
    });

    it("live error warns and returns ok:false mock", async () => {
      envState.live = true;
      vi.stubGlobal("fetch", vi.fn(async () => json({ errors: "nope" }, 404)));
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      const r = await postIncidentNote("42", "note");
      expect(r).toMatchObject({ ok: false, source: "mock", incidentId: "42" });
      expect(r.error).toMatch(/404/);
      expect(warn).toHaveBeenCalled();
    });
  });
});
