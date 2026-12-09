import { afterEach, expect, it, vi } from "vitest";
import { betterstackCard, demoCard, demoThreadKey, safeLink } from "./telegram-messages";
afterEach(() => vi.unstubAllEnvs());
const demo = { phase: "started" as const, name: "Payments <API>", incidentId: "INC-1207", startedAt: "2026-12-09T12:09:58Z", at: "2026-12-09T12:09:58Z", alerts: 500, devices: 4 };
it("escapes incident data, identifies the demo run, and displays local time", () => {
  vi.stubEnv("TELEGRAM_TIMEZONE", "Europe/Prague");
  const card = demoCard(demo);
  expect(card.text).toContain("Payments &lt;API&gt;");
  expect(card.text).toContain("500 alerts · 4 devices");
  expect(card.text).toContain("13:09");
  expect(card.text).toContain("simulated traffic");
  expect(demoThreadKey(demo)).not.toBe(demoThreadKey({ ...demo, startedAt: "2026-12-09T12:29:58Z" }));
});
it("splits the recovery into cause, action and timing, with a quiet notification", () => {
  const card = demoCard({ ...demo, phase: "recovered", seconds: 23, hostname: "SW-14", rack: "R7", cause: "ACL deny", changeId: "chg-001", flow: "web-01 → db-7-01:5432" });
  expect(card.text).toContain("Service recovered");
  expect(card.text).toContain("23s");
  expect(card.text).toContain("<code>SW-14</code> · Rack R7 · chg-001");
  expect(card.text).toContain("What fixed it");
  expect(card.quiet).toBe(true);
});
it("only includes valid HTTPS buttons", () => {
  vi.stubEnv("TELEGRAM_APP_URL", "http://localhost:3000");
  expect(safeLink("javascript:alert(1)")).toBeUndefined();
  expect(safeLink("https://user:pass@example.com")).toBeUndefined();
  expect(demoCard({ ...demo, url: "https://betterstack.com/incident/1" }).buttons).toHaveLength(1);
  vi.stubEnv("TELEGRAM_APP_URL", "https://grinch.example.com");
  expect(demoCard({ ...demo, url: "https://betterstack.com/incident/1" }).buttons).toHaveLength(2);
});
it("formats resolved Better Stack incidents with duration and escaped details", () => {
  const card = betterstackCard({ id: "12", name: "Payments", cause: "<timeout>", status: "Resolved", startedAt: "2026-12-09T12:00:00Z", resolvedAt: "2026-12-09T12:00:23Z" });
  expect(card.text).toContain("Incident resolved");
  expect(card.text).toContain("23s");
  expect(card.text).toContain("&lt;timeout&gt;");
  expect(card.text).toContain("#12");
});
it("marks an interrupted run ended without claiming recovery", () => {
  const card = demoCard({ ...demo, phase: "ended" });
  expect(card.text).toContain("Demo ended");
  expect(card.text).toContain("Recovery was not verified");
  expect(card.completionText).toBeUndefined();
});
it("places technical information in expandable detail and gives the next step", () => {
  const card = demoCard({ ...demo, phase: "found", hostname: "SW-14", cause: "<ACL>" });
  expect(card.text).toContain("<blockquote expandable>");
  expect(card.text).toContain("&lt;ACL&gt;");
  expect(card.text).toContain("Next step");
  expect(card.controls?.[0].callback_data).toBe("gh:status");
});
