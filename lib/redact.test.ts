import { afterEach, describe, expect, it, vi } from "vitest";
import { redact } from "./redact";
import { integrationStatus, recordError, resetStatus } from "./betterstack/status";

afterEach(() => { vi.unstubAllEnvs(); resetStatus(); });

describe("credential-safe diagnostics", () => {
  it("removes every integration credential and encoded variants", () => {
    for (const name of ["XAI_API_KEY", "TELNYX_API_KEY", "ELEVENLABS_API_KEY", "TELEGRAM_BOT_TOKEN", "IPF_TOKEN", "BETTERSTACK_WEBHOOK_SECRET", "VERCEL_OIDC_TOKEN"]) {
      const value = `fixture/${name.toLowerCase()}+private`;
      vi.stubEnv(name, value);
      expect(redact(`${value} ${encodeURIComponent(value)}`)).toBe("*** ***");
    }
  });

  it("redacts headers, Telegram URLs, Basic auth and explicit client credentials", () => {
    vi.stubEnv("BETTERSTACK_QUERY_USER", "fixture-user");
    vi.stubEnv("BETTERSTACK_QUERY_PASSWORD", "fixture-password");
    const basic = Buffer.from("fixture-user:fixture-password").toString("base64");
    expect(redact(basic)).toBe("***");
    expect(redact("Bearer fixture-token Basic Zml4dHVyZQ==")).toBe("Bearer *** Basic ***");
    expect(redact("https://api.telegram.org/bot123:fixture/getMe")).toBe("https://api.telegram.org/bot***/getMe");
    expect(redact("https://fixture:password@example.com")).toBe("https://***@example.com");
    expect(redact("explicit-fixture", ["explicit-fixture"])).toBe("***");
  });

  it("redacts before truncating health errors, including long and short secrets", () => {
    vi.stubEnv("XAI_API_KEY", "fixture-private-value");
    vi.stubEnv("IPF_TOKEN", "xy");
    recordError("incidents", `${"!".repeat(295)}fixture-private-value xy`);
    expect(integrationStatus("incidents").lastError).toBe(`${"!".repeat(295)}*** *`);
    expect(redact("xy")).toBe("***");
  });
});
