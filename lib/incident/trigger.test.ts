import { beforeEach, describe, expect, it, vi } from "vitest";

// Everything mock: no network. Telegram is a no-op without its env, Better Stack is not live.
vi.mock("@/lib/env", () => ({
  env: { xai: { model: "x" }, betterstack: {}, ipf: {} },
  live: { xai: false, betterstack: false, ipf: false },
}));
vi.mock("@/lib/telegram", () => ({ sendTelegramCard: async () => {}, updateTelegramCard: async () => {} }));

import { POST as trigger } from "@/app/api/incident/trigger/route";
import { reset } from "./state";

const post = (body?: string) => new Request("http://x/api", { method: "POST", body, headers: { "content-type": "application/json" } });
const json = async (r: Response) => ({ status: r.status, body: await r.json() });

describe("POST /api/incident/trigger", () => {
  beforeEach(() => reset());

  it("runs storm + find in one call (mock)", async () => {
    const { status, body } = await json(await trigger(post()));
    expect(status).toBe(200);
    expect(body.state.phase).toBe("found");
    expect(body.grinch.hostname).toBe("SW-14");
    expect(body.trigger).toMatchObject({ incidentId: "INC-1207", attached: false, logs: { readBack: null, complete: false } });
  });

  it("find: false stops after the storm", async () => {
    const { status, body } = await json(await trigger(post(JSON.stringify({ find: false }))));
    expect(status).toBe(200);
    expect(body.state.phase).toBe("storm");
    expect(body.alertCount).toBe(500);
  });

  it("rejects bad input", async () => {
    expect((await trigger(post("{nope"))).status).toBe(400);
    expect((await trigger(post(JSON.stringify({ incidentId: "1; DROP TABLE x" })))).status).toBe(400);
    expect((await trigger(post(JSON.stringify({ waitForLogsMs: 999_999 })))).status).toBe(400);
  });

  it("attaching to an existing incident needs live Better Stack", async () => {
    const { status, body } = await json(await trigger(post(JSON.stringify({ incidentId: "123" }))));
    expect(status).toBe(400);
    expect(body.error).toMatch(/not live/);
  });
});
