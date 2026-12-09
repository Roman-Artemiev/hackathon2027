import { describe, expect, it, vi } from "vitest";

import { BetterStackError, createBetterStackClient } from "./client";

const incident = {
  id: 123456789,
  type: "incident",
  attributes: {
    name: "uptime homepage",
    cause: "Status 404",
    status: "Started",
    started_at: "2020-03-09T17:37:56.662Z",
    resolved_at: null,
    some_future_field: { nested: true },
  },
  relationships: { monitor: { data: { id: "2", type: "monitor" } }, heartbeat: { data: null } },
};
const pagination = { first: "x", last: "x", prev: null, next: null, total_count: 1 };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function setup(res: Response | (() => Promise<Response>)) {
  const fetch = vi.fn(typeof res === "function" ? res : async () => res);
  const c = createBetterStackClient({ token: "tok", baseUrl: "https://bs.test/", fetch: fetch as unknown as typeof globalThis.fetch });
  return { c, fetch };
}

describe("Better Stack client", () => {
  it("lists incidents with bearer auth, query params and timeout signal", async () => {
    const { c, fetch } = setup(json({ data: [incident], pagination }));
    const res = await c.listIncidents({ per_page: 5, resolved: false });
    expect(res.data[0].id).toBe("123456789");
    expect(res.data[0].attributes.status).toBe("Started");
    expect((res.data[0].attributes as Record<string, unknown>).some_future_field).toEqual({ nested: true });
    expect(res.pagination?.total_count).toBe(1);
    const [url, init] = fetch.mock.calls[0] as unknown as [URL, RequestInit];
    expect(url.toString()).toBe("https://bs.test/api/v3/incidents?per_page=5&resolved=false");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer tok");
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("gets one incident", async () => {
    const { c, fetch } = setup(json({ data: incident, included: [] }));
    const inc = await c.getIncident("123456789");
    expect(inc.attributes.name).toBe("uptime homepage");
    expect(String((fetch.mock.calls[0] as unknown[])[0])).toBe("https://bs.test/api/v3/incidents/123456789");
  });

  it("lists monitors", async () => {
    const { c } = setup(
      json({ data: [{ id: "1", type: "monitor", attributes: { url: "https://a", status: "up", pronounceable_name: "A" } }], pagination }),
    );
    const res = await c.listMonitors();
    expect(res.data[0].attributes.status).toBe("up");
  });

  it("throws BetterStackError on HTTP errors, bad shapes and network failures", async () => {
    await expect(setup(json({ errors: "nope" }, 401)).c.listIncidents()).rejects.toMatchObject({ status: 401 });
    await expect(setup(json({ data: "nope" })).c.listIncidents()).rejects.toBeInstanceOf(BetterStackError);
    await expect(
      setup(async () => {
        throw new Error("boom");
      }).c.getIncident("1"),
    ).rejects.toBeInstanceOf(BetterStackError);
  });
});
