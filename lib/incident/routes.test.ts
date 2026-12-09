import { beforeEach, describe, expect, it, vi } from "vitest";

// Force every source to the mock, and keep postIncidentNote observable.
vi.mock("@/lib/env", () => ({
  env: { xai: { model: "x" }, betterstack: {}, ipf: {} },
  live: { xai: false, betterstack: false, ipf: false },
}));
const note = vi.hoisted(() => ({ fn: vi.fn() }));
vi.mock("@/lib/sources/betterstack", async (orig) => ({
  ...(await orig<typeof import("@/lib/sources/betterstack")>()),
  postIncidentNote: note.fn,
}));
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), connection: async () => {} }));

import { GET as getIncident } from "@/app/api/incident/route";
import { POST as find } from "@/app/api/incident/find/route";
import { POST as resetRoute } from "@/app/api/incident/reset/route";
import { POST as rollbackRoute } from "@/app/api/incident/rollback/route";
import { POST as storm } from "@/app/api/incident/storm/route";
import { GET as topology } from "@/app/api/topology/route";
import { reset } from "./state";

const post = (body?: string) => new Request("http://x/api", { method: "POST", body, headers: { "content-type": "application/json" } });
const json = async (r: Response) => ({ status: r.status, body: await r.json() });

describe("incident routes", () => {
  beforeEach(() => {
    reset();
    note.fn.mockReset();
    note.fn.mockImplementation(async (incidentId: string) => ({ ok: true, source: "mock", incidentId }));
  });

  it("GET /api/incident in calm", async () => {
    const { status, body } = await json(await getIncident());
    expect(status).toBe(200);
    expect(body).toMatchObject({ state: { phase: "calm" }, mttrSeconds: 0, alertCount: 0 });
    expect(body.timeline.map((e: { type: string }) => e.type)).not.toContain("first_alert");
  });

  it("full demo flow: storm -> find -> rollback -> reset", async () => {
    let r = await json(await storm(post()));
    expect(r).toMatchObject({ status: 200, body: { state: { phase: "storm" }, alertCount: 500 } });

    r = await json(await find(post("{}")));
    expect(r.status).toBe(200);
    expect(r.body.state).toMatchObject({ phase: "found", grinch: { hostname: "SW-14", changeId: "chg-001", rack: "R7" } });
    expect(r.body.causes[0]).toMatchObject({ hostname: "SW-14", verdict: "root_cause" });
    expect(r.body.scored[0]).toMatchObject({ changeId: "chg-001" });

    r = await json(await topology(new Request("http://x/api/topology")));
    expect(r.body.phase).toBe("found");
    expect(r.body.blastRadius.map((e: { to: string }) => e.to)).toEqual(["db-7-01", "web-01", "web-02"]);

    r = await json(await rollbackRoute(post()));
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({
      state: { phase: "rolledBack", rolledBackChange: "chg-001", note: { ok: true } },
      pathCheck: { src: "web-01", dst: "db-7-01", port: 5432, status: "ok" },
      note: { ok: true, incidentId: "INC-1207" },
      alertCount: 0,
      alertsCleared: 500,
    });
    expect(note.fn).toHaveBeenCalledTimes(1);
    const [id, text] = note.fn.mock.calls[0];
    expect(id).toBe("INC-1207");
    expect(text).toMatch(/SW-14.*chg-001.*500 alerts cleared.*MTTR/);

    r = await json(await getIncident());
    expect(r.body).toMatchObject({ state: { phase: "rolledBack" }, alertCount: 0 });
    expect(r.body.timeline.map((e: { type: string }) => e.type)).toEqual(expect.arrayContaining(["found", "rollback"]));

    r = await json(await topology(new Request("http://x/api/topology")));
    expect(r.body).toMatchObject({ phase: "rolledBack", alertCount: 0, blastRadius: [] });

    r = await json(await rollbackRoute(post()));
    expect(r.status).toBe(409); // already rolled back

    r = await json(await resetRoute(post()));
    expect(r).toMatchObject({ status: 200, body: { state: { phase: "calm", grinch: null } } });
  });

  it("rollback of the wrong change is refused with 409 and the path result", async () => {
    await storm(post());
    const r = await json(await rollbackRoute(post(JSON.stringify({ changeId: "chg-002" }))));
    expect(r.status).toBe(409);
    expect(r.body.pathCheck).toMatchObject({ status: "blocked", blockedAt: { hostname: "SW-14", changeId: "chg-001" } });
    expect(r.body.state.phase).toBe("storm");
    expect(note.fn).not.toHaveBeenCalled();
  });

  it("rollback straight from storm works and passes incidentId through", async () => {
    await storm(post());
    const r = await json(await rollbackRoute(post(JSON.stringify({ changeId: "chg-001", incidentId: "999" }))));
    expect(r.status).toBe(200);
    expect(r.body.state.grinch.hostname).toBe("SW-14");
    expect(note.fn.mock.calls[0][0]).toBe("999");
  });

  it("note failure does not fail the rollback", async () => {
    note.fn.mockRejectedValueOnce(new Error("boom"));
    await storm(post());
    const r = await json(await rollbackRoute(post()));
    expect(r.status).toBe(200);
    expect(r.body.note).toMatchObject({ ok: false, error: "boom" });
  });

  it("bad input -> 4xx, never 500", async () => {
    expect((await rollbackRoute(post("{not json"))).status).toBe(400);
    expect((await rollbackRoute(post("[1]"))).status).toBe(400);
    expect((await rollbackRoute(post(JSON.stringify({ changeId: 42 })))).status).toBe(400);
    expect((await storm(post('"str"'))).status).toBe(400);
    expect((await find(post())).status).toBe(409); // calm
    expect((await rollbackRoute(post())).status).toBe(409); // calm
    await storm(post());
    expect((await rollbackRoute(post(JSON.stringify({ changeId: "chg-999" })))).status).toBe(404);
    const t = await json(await topology(new Request("http://x/api/topology?phase=nope")));
    expect(t.status).toBe(400);
  });

  it("GET /api/topology?phase overrides the server phase", async () => {
    const r = await json(await topology(new Request("http://x/api/topology?phase=storm")));
    expect(r).toMatchObject({ status: 200, body: { phase: "storm", alertCount: 500, grinch: null } });
    const f = await json(await topology(new Request("http://x/api/topology?phase=found")));
    expect(f.body.grinch).toMatchObject({ hostname: "SW-14" }); // derived from scoring when state has none
  });
});
