import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Live Better Stack mode with a mocked fetch: storm creates a real incident, find comments,
// rollback notes + resolves, reset resolves. No network.
vi.mock("@/lib/env", () => ({
  env: { xai: { model: "x" }, betterstack: { token: "tok" }, ipf: {} },
  live: { xai: false, betterstack: true, ipf: false },
}));

import { scenario } from "@/lib/scenario";
import { postFind, postReset, postRollback, postStorm } from "./service";
import { currentIncidentId, getState, reset } from "./state";

type Call = { url: string; method: string; body: unknown };
let calls: Call[] = [];
let resolveStatus = 200;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const incident = (status = "Started") => ({ data: { id: "987", type: "incident", attributes: { name: "x", status, team_id: "t650776" } } });

function fakeFetch(input: string | URL, init: RequestInit = {}) {
  const url = String(input);
  const method = init.method ?? "GET";
  calls.push({ url, method, body: init.body ? JSON.parse(init.body as string) : undefined });
  if (url.startsWith("https://ingest.test")) return Promise.resolve(new Response(null, { status: 202 }));
  if (method === "POST" && url.endsWith("/api/v3/incidents")) return Promise.resolve(json(incident(), 201));
  if (url.endsWith("/comments")) return Promise.resolve(json({ data: { id: 1, attributes: { content: "x" } } }, 201));
  if (url.endsWith("/resolve")) return Promise.resolve(resolveStatus === 200 ? json(incident("Resolved")) : json({ errors: "Incident was already resolved." }, resolveStatus));
  return Promise.resolve(json({ errors: "unexpected" }, 500));
}

const post = (body = "{}") => new Request("http://x/api", { method: "POST", body });
const bsCalls = () => calls.filter((c) => c.url.includes("betterstack.com"));

beforeEach(() => {
  reset();
  calls = [];
  resolveStatus = 200;
  vi.stubGlobal("fetch", vi.fn(fakeFetch));
  vi.stubEnv("TELEGRAM_BOT_TOKEN", "");
  vi.stubEnv("DATA_MODE", "");
  vi.stubEnv("BETTERSTACK_API_BASE", "");
  vi.stubEnv("BETTERSTACK_INCIDENTS_PATH", "");
  vi.stubEnv("BETTERSTACK_SOURCE_TOKEN", "");
  vi.stubEnv("BETTERSTACK_INGEST_HOST", "");
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("Better Stack live flow", () => {
  it("storm falls back to the mock id when BETTERSTACK_REQUESTER_EMAIL is missing", async () => {
    vi.stubEnv("BETTERSTACK_REQUESTER_EMAIL", "");
    const r = await postStorm(post());
    expect(r.status).toBe(200);
    expect(getState().betterstack).toMatchObject({ source: "mock", incidentId: "INC-1207", created: false, url: null });
    expect(getState().betterstack.errors[0]).toMatch(/BETTERSTACK_REQUESTER_EMAIL/);
    expect(bsCalls()).toHaveLength(0);
    expect(currentIncidentId()).toBe("INC-1207");
  });

  it("storm falls back to the mock id when create fails, never failing the storm", async () => {
    vi.stubEnv("BETTERSTACK_REQUESTER_EMAIL", "me@example.com");
    vi.stubGlobal("fetch", vi.fn(async () => json({ errors: "read only" }, 403)));
    const r = await postStorm(post());
    expect(r.status).toBe(200);
    expect(getState().betterstack).toMatchObject({ source: "mock", incidentId: "INC-1207" });
    expect(getState().betterstack.errors[0]).toMatch(/403/);
  });

  it("storm -> find -> rollback: create (silent), ship logs, comment causes, note, resolve", async () => {
    vi.stubEnv("BETTERSTACK_REQUESTER_EMAIL", "me@example.com");
    vi.stubEnv("BETTERSTACK_SOURCE_TOKEN", "src");
    vi.stubEnv("BETTERSTACK_INGEST_HOST", "ingest.test");

    let r = await postStorm(post());
    expect(r.status).toBe(200);
    const create = calls[0];
    expect(create).toMatchObject({ method: "POST", url: "https://uptime.betterstack.com/api/v3/incidents" });
    expect(create.body).toMatchObject({
      requester_email: "me@example.com",
      name: scenario.incident.name,
      summary: expect.stringContaining("500 alerts"),
      call: false,
      sms: false,
      email: false,
      push: false,
      critical_alert: false,
    });
    expect((create.body as { description: string }).description).toMatch(/Grinch Hunter demo/);
    expect(calls.filter((c) => c.url.startsWith("https://ingest.test"))).toHaveLength(2);
    expect(getState().betterstack).toMatchObject({
      source: "live",
      incidentId: "987",
      url: "https://uptime.betterstack.com/team/t650776/incidents/987",
      created: true,
      status: "open",
      logsShipped: 500,
      errors: [],
    });
    expect(currentIncidentId()).toBe("987");

    r = await postFind(post());
    expect(r.status).toBe(200);
    await postFind(post()); // idempotent: only one comment
    const comments = bsCalls().filter((c) => c.url.endsWith("/987/comments"));
    expect(comments).toHaveLength(1);
    expect((comments[0].body as { content: string }).content).toMatch(/top causes[\s\S]*1\. \*\*SW-14\*\*/);
    expect(getState().betterstack.commented).toBe(true);

    r = await postRollback(post());
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ note: { ok: true, source: "live", incidentId: "987" } });
    expect(bsCalls().filter((c) => c.url.endsWith("/987/comments"))).toHaveLength(2);
    expect(bsCalls().at(-1)).toMatchObject({ method: "POST", url: "https://uptime.betterstack.com/api/v3/incidents/987/resolve" });
    expect(getState().betterstack).toMatchObject({ status: "resolved", errors: [] });

    // reset after resolve: no second resolve
    const n = bsCalls().length;
    await postReset(post());
    expect(bsCalls()).toHaveLength(n);
    expect(getState().betterstack.source).toBe("mock");
  });

  it("reset resolves a still-open real incident; 409 counts as resolved", async () => {
    vi.stubEnv("BETTERSTACK_REQUESTER_EMAIL", "me@example.com");
    await postStorm(post());
    resolveStatus = 409;
    const r = await postReset(post());
    expect(r.body).toMatchObject({ closedBetterstack: { incidentId: "987", status: "resolved" } });
    expect(bsCalls().at(-1)?.url).toMatch(/\/987\/resolve$/);
  });

  it("re-running the storm resolves the previous real incident first", async () => {
    vi.stubEnv("BETTERSTACK_REQUESTER_EMAIL", "me@example.com");
    await postStorm(post());
    await postStorm(post());
    const seq = bsCalls().map((c) => c.url.replace("https://uptime.betterstack.com/api/v3/incidents", ""));
    expect(seq).toEqual(["", "/987/resolve", ""]);
  });
});
