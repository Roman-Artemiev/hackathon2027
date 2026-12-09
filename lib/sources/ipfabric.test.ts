import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { scenario } from "@/lib/scenario";

// Mutable stand-in for lib/env so each test can flip live mode.
const state = vi.hoisted(() => ({
  env: { ipf: { url: undefined as string | undefined, token: undefined as string | undefined } },
  live: { ipf: false },
}));
vi.mock("@/lib/env", () => state);

import { GET, POST } from "@/app/api/ipf/api/[version]/[...path]/route";
import { compareSnapshots, inventoryDevices, pathLookup } from "./ipfabric";

const expectedChanges = scenario.changes.map(({ id, hostname, at, author, ticket, section, summary, diff }) => ({
  id, hostname, status: "changed", ts: at, author, ticket, section, summary, diff,
}));

describe("ipfabric client (mock)", () => {
  beforeEach(() => {
    state.live.ipf = false;
  });

  it("inventoryDevices returns the scenario devices", async () => {
    const r = await inventoryDevices();
    expect(r._meta).toEqual({ count: scenario.devices.length, snapshot: scenario.snapshots.after.id, source: "mock" });
    expect(r.data.find((d) => d.hostname === "SW-14")).toEqual({ hostname: "SW-14", siteName: scenario.site, devType: "tor", loginIp: "10.7.0.1", rack: "R7" });
  });

  it("compareSnapshots returns exactly the scenario changes, newest first", async () => {
    const r = await compareSnapshots(scenario.snapshots.before.id, scenario.snapshots.after.id);
    expect(r._meta).toEqual({ before: "4821", after: "4822", count: 3, source: "mock" });
    expect(r.data).toEqual(expectedChanges);
  });

  it("pathLookup: blocked at SW-14, ok after rolling back chg-001, still blocked if rolling back something else", async () => {
    const blocked = await pathLookup("web-01", "db-7-01");
    expect(blocked).toEqual({
      src: "web-01",
      dst: "db-7-01",
      port: 5432,
      hops: ["web-01", "SW-01", "CORE-1", "SW-14", "db-7-01"],
      status: "blocked",
      blockedAt: { hostname: "SW-14", changeId: "chg-001", rule: "deny tcp any 10.7.0.0/24 eq 5432" },
      violations: 1,
    });
    expect((await pathLookup("web-01", "db-7-01", { assumeRollback: "chg-001" })).status).toBe("ok");
    expect((await pathLookup("web-01", "db-7-01", { assumeRollback: "chg-002" })).status).toBe("blocked");
    expect((await pathLookup("web-02", "db-7-01", { port: 443 })).status).toBe("ok");
  });
});

describe("ipfabric client (live)", () => {
  const BASE = "http://ipf.test/api/ipf";

  beforeEach(() => {
    state.live.ipf = true;
    state.env.ipf.url = BASE;
    state.env.ipf.token = "t0k";
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("talks to our own /api/ipf route like a real instance (X-API-Token, /api/v7.0 paths)", async () => {
    vi.stubEnv("IPF_MOCK_TOKEN", "t0k");
    const seen: string[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      const u = new URL(url);
      seen.push(`${init.method} ${u.pathname}`);
      const m = u.pathname.match(/^\/api\/ipf\/api\/([^/]+)\/(.*)$/)!;
      const req = new Request(url, init);
      const ctx = { params: Promise.resolve({ version: m[1], path: m[2].split("/") }) };
      return init.method === "POST" ? POST(req, ctx) : GET(req, ctx);
    });

    const cmp = await compareSnapshots("4821", "4822");
    expect(cmp._meta.source).toBe("live");
    expect(cmp.data).toEqual(expectedChanges);

    const p = await pathLookup("web-01", "db-7-01", { assumeRollback: "chg-001" });
    expect(p.status).toBe("ok");

    const inv = await inventoryDevices();
    expect(inv._meta.source).toBe("live");
    expect(inv.data.find((d) => d.hostname === "SW-14")).toMatchObject({ loginIp: "10.7.0.1", rack: "R7", devType: "l3switch" });

    expect(seen).toContain("GET /api/ipf/api/v7.0/snapshots");
    expect(seen).toContain("POST /api/ipf/api/v7.0/tables/management/configuration");
    expect(seen).toContain("POST /api/ipf/api/v7.0/graphs");
  });

  it("the mock route rejects a wrong token", async () => {
    vi.stubEnv("IPF_MOCK_TOKEN", "right");
    const res = await GET(new Request(`${BASE}/api/v7.0/snapshots`, { headers: { "X-API-Token": "wrong" } }), {
      params: Promise.resolve({ version: "v7.0", path: ["snapshots"] }),
    });
    expect(res.status).toBe(401);
  });

  it("falls back to the mock with a warning when the live API fails", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("fetch", async () => new Response("boom", { status: 502 }));
    const r = await compareSnapshots("4821", "4822");
    expect(r._meta.source).toBe("mock");
    expect(r.data).toEqual(expectedChanges);
    const inv = await inventoryDevices();
    expect(inv._meta.source).toBe("mock");
    expect(warn).toHaveBeenCalled();
  });
});

describe("ipfabric client: non-scenario changes", () => {
  it("diffs downloaded configs for background changes", async () => {
    state.live.ipf = false;
    const r = await compareSnapshots("4818", "4822");
    const other = r.data.filter((c) => !c.id.startsWith("chg-"));
    expect(other.length).toBeGreaterThan(0);
    for (const c of other) {
      expect(c.id).toMatch(/^.+@[0-9a-f]{8}$/);
      expect(c.author).toBe("unknown");
      expect(Date.parse(c.ts)).toBeLessThan(Date.parse(scenario.snapshots.before.takenAt));
      expect(c.diff.some((l) => l.op !== " ")).toBe(true);
    }
  });
});
