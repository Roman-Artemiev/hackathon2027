import { afterEach, expect, it, vi } from "vitest";

vi.mock("@/lib/call", () => ({
  callStatus: vi.fn(), hangupCall: vi.fn(), cachedScript: vi.fn(),
  callConfig: vi.fn(), maskNumber: vi.fn(), placeCall: vi.fn(), warmCall: vi.fn(),
}));

import { callStatus, hangupCall, cachedScript } from "@/lib/call";
import { GET, POST, DELETE } from "@/app/api/call/route";

afterEach(() => { vi.unstubAllEnvs(); vi.resetAllMocks(); });

it.each(["GET", "POST", "DELETE"])("keeps provider credentials out of %s call errors", async (method) => {
  const credential = "fixture-call-credential";
  vi.stubEnv("TELNYX_API_KEY", credential);
  vi.stubEnv("PAID_APIS", "on");
  const failure = new Error(`Provider rejected ${credential}`);
  vi.mocked(callStatus).mockRejectedValue(failure);
  vi.mocked(hangupCall).mockRejectedValue(failure);
  vi.mocked(cachedScript).mockRejectedValue(failure);
  const handler = { GET, POST, DELETE }[method]!;
  const response = await handler(new Request("https://example.test/api/call?id=fixture", { method }));
  expect(response.status).toBe(502);
  expect(await response.json()).toEqual({ error: "Provider rejected ***" });
});
