import { afterEach, expect, it, vi } from "vitest";
import { sendTelegram } from "./telegram";
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
it("isolates recipient failures and keeps tokens out of logs", async () => {
  vi.stubEnv("TELEGRAM_BOT_TOKEN", "secret-token");
  vi.stubEnv("TELEGRAM_CHAT_IDS", "1,2,1");
  const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ ok: true })).mockRejectedValueOnce(new Error("secret-token"));
  vi.stubGlobal("fetch", fetcher);
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  expect(await sendTelegram("test")).toEqual([{ chatId: "1", ok: true }, { chatId: "2", ok: false }]);
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(JSON.stringify(warn.mock.calls)).not.toContain("secret-token");
});
it("does not call Telegram without credentials", async () => {
  vi.stubEnv("TELEGRAM_BOT_TOKEN", "");
  const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
  expect(await sendTelegram("test", ["1"])).toEqual([]);
  expect(fetcher).not.toHaveBeenCalled();
});

it("sends HTML cards with buttons and replies recovery to each chat's original message", async () => {
  const { sendTelegramCard } = await import("./telegram");
  vi.stubEnv("TELEGRAM_BOT_TOKEN", "test"); vi.stubEnv("TELEGRAM_CHAT_IDS", "1,2");
  const fetcher = vi.fn()
    .mockResolvedValueOnce(Response.json({ ok: true, result: { message_id: 11 } }))
    .mockResolvedValueOnce(Response.json({ ok: true, result: { message_id: 22 } }))
    .mockResolvedValue(Response.json({ ok: true }));
  vi.stubGlobal("fetch", fetcher);
  await sendTelegramCard({ text: "<b>Started</b>", buttons: [{ text: "View incident", url: "https://example.com" }] }, "run-1");
  await sendTelegramCard({ text: "<b>Recovered</b>", quiet: true }, "run-1", true);
  const bodies = fetcher.mock.calls.map((call) => JSON.parse(call[1].body));
  expect(bodies[0].parse_mode).toBe("HTML");
  expect(bodies[0].reply_markup.inline_keyboard[0][0].text).toBe("View incident");
  expect(bodies[2].reply_parameters.message_id).toBe(11);
  expect(bodies[3].reply_parameters.message_id).toBe(22);
  expect(bodies[2].disable_notification).toBe(true);
});

it("updates the original incident card and sends only a compact recovery reply", async () => {
  const { sendTelegramCard, updateTelegramCard } = await import("./telegram");
  vi.stubEnv("TELEGRAM_BOT_TOKEN", "test"); vi.stubEnv("TELEGRAM_CHAT_IDS", "1");
  const fetcher = vi.fn()
    .mockResolvedValueOnce(Response.json({ ok: true, result: { message_id: 51 } }))
    .mockResolvedValueOnce(Response.json({ ok: true }))
    .mockResolvedValueOnce(Response.json({ ok: true }))
    .mockResolvedValueOnce(Response.json({ ok: true }));
  vi.stubGlobal("fetch", fetcher);
  await sendTelegramCard({ text: "Detected" }, "live-run");
  await updateTelegramCard({ text: "Cause found" }, "live-run");
  await updateTelegramCard({ text: "Full recovery details", completionText: "Recovered in 23s" }, "live-run", true);
  expect(fetcher.mock.calls.map((c) => c[0].split("/").at(-1))).toEqual(["sendMessage", "editMessageText", "editMessageText", "sendMessage"]);
  const summary = JSON.parse(fetcher.mock.calls[3][1].body);
  expect(summary.text).toBe("Recovered in 23s");
  expect(summary.reply_parameters.message_id).toBe(51);
});

it("falls back to a new full card if the original was deleted", async () => {
  const { sendTelegramCard, updateTelegramCard } = await import("./telegram");
  vi.stubEnv("TELEGRAM_BOT_TOKEN", "test"); vi.stubEnv("TELEGRAM_CHAT_IDS", "1");
  const fetcher = vi.fn()
    .mockResolvedValueOnce(Response.json({ ok: true, result: { message_id: 61 } }))
    .mockResolvedValueOnce(Response.json({ ok: false, error_code: 400 }, { status: 400 }))
    .mockResolvedValueOnce(Response.json({ ok: true, result: { message_id: 62 } }));
  vi.stubGlobal("fetch", fetcher);
  await sendTelegramCard({ text: "Detected" }, "deleted-run");
  const result = await updateTelegramCard({ text: "Full recovery details", completionText: "Short summary" }, "deleted-run", true);
  expect(result[0]?.ok).toBe(true);
  expect(JSON.parse(fetcher.mock.calls[2][1].body).text).toBe("Full recovery details");
});

it("respects Telegram retry_after and retries rate-limited delivery once", async () => {
  vi.stubEnv("TELEGRAM_BOT_TOKEN", "test");
  vi.useFakeTimers();
  const fetcher = vi.fn()
    .mockResolvedValueOnce(Response.json({ ok: false, error_code: 429, parameters: { retry_after: 2 } }, { status: 429 }))
    .mockResolvedValueOnce(Response.json({ ok: true, result: { message_id: 71 } }));
  vi.stubGlobal("fetch", fetcher);
  try {
    const promise = sendTelegram("Recovered", ["1"]);
    await vi.advanceTimersByTimeAsync(2100);
    expect((await promise)[0].ok).toBe(true);
    expect(fetcher).toHaveBeenCalledTimes(2);
  } finally { vi.useRealTimers(); }
});
