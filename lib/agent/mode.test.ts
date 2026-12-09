import { afterEach, describe, expect, it, vi } from "vitest";

import { recordError, resetStatus } from "@/lib/betterstack/status";

import { health } from "./mode";

afterEach(() => {
  vi.unstubAllEnvs();
  resetStatus();
});

describe("health()", () => {
  it("reports every integration without leaking secrets", () => {
    const secrets = { BETTERSTACK_QUERY_PASSWORD: "pw-secret-123", BETTERSTACK_QUERY_USER: "user-secret-456", BETTERSTACK_SOURCE_TOKEN: "src-secret-789", BETTERSTACK_API_TOKEN: "api-secret-000" };
    for (const [k, v] of Object.entries(secrets)) vi.stubEnv(k, v);
    vi.stubEnv("BETTERSTACK_QUERY_HOST", "q.test");
    vi.stubEnv("BETTERSTACK_INGEST_HOST", "in.test");
    recordError("logsQuery", "Better Stack query 401");
    const h = health();
    expect(Object.keys(h.integrations).sort()).toEqual(["betterstackIncidents", "betterstackLogsIngest", "betterstackLogsQuery", "ipf", "xai"]);
    expect(h.integrations.betterstackLogsQuery).toMatchObject({ mode: "live", configured: true, lastError: "Better Stack query 401" });
    expect(h.integrations.betterstackLogsIngest).toMatchObject({ mode: "live", configured: true });
    for (const v of Object.values(h.integrations)) expect(v).toEqual(expect.objectContaining({ mode: expect.any(String), configured: expect.any(Boolean) }));
    const text = JSON.stringify(h);
    for (const v of Object.values(secrets)) expect(text).not.toContain(v);
    expect(typeof h.betterstack).toBe("string"); // flat field kept for existing clients
  });
});
