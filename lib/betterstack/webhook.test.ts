import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET } from "@/app/api/betterstack/incidents/route";
import { POST } from "@/app/api/betterstack/webhook/route";

import { clearIncidents, latestIncident } from "./store";
import { checkSecret } from "./webhook";

vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@/lib/env", () => ({ env: { betterstack: {} }, live: { betterstack: false } }));

const post = (body: unknown, qs = "") =>
  POST(new Request(`http://x/api/betterstack/webhook${qs}`, { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }));

const payload = {
  data: { id: "42", type: "incident", attributes: { name: "router flap", status: "Started", started_at: "2026-12-09T09:00:00Z", foo: 1 } },
};

beforeEach(() => clearIncidents());
afterEach(() => vi.unstubAllEnvs());

describe("webhook + incidents routes", () => {
  it("stores a JSON:API incident and lists it", async () => {
    const res = await post(payload);
    expect(res.status).toBe(200);
    expect(latestIncident()).toMatchObject({ id: "42", name: "router flap", status: "Started" });
    const list = await (await GET(new Request("http://x/api/betterstack/incidents"))).json();
    expect(list.incidents[0]).toMatchObject({ id: "42", source: "webhook" });
    expect(list.latest_webhook.id).toBe("42");
  });

  it("accepts a flat custom-template payload", async () => {
    expect((await post({ id: 7, name: "flat", status: "Resolved" })).status).toBe(200);
    expect(latestIncident()?.id).toBe("7");
  });

  it("rejects bad JSON and unknown shapes", async () => {
    expect((await post("{nope")).status).toBe(400);
    expect((await post({ hello: "world" })).status).toBe(422);
  });

  it("enforces the shared secret when set", async () => {
    vi.stubEnv("BETTERSTACK_WEBHOOK_SECRET", "s3cret");
    expect((await post(payload)).status).toBe(401);
    expect((await post(payload, "?token=wrong")).status).toBe(401);
    expect((await post(payload, "?token=s3cret")).status).toBe(200);
    expect(checkSecret(null, "")).toBe(true);
  });

  it("incidents GET returns the mock incident when empty", async () => {
    const list = await (await GET(new Request("http://x/api/betterstack/incidents?limit=abc"))).json();
    expect(list.incidents).toEqual([expect.objectContaining({ source: "mock" })]);
    expect(list.latest_webhook).toBeNull();
  });
});
