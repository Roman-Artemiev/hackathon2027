import { afterEach, expect, it, vi } from "vitest";
import { handleBotUpdate, helpCard, overviewCard } from "./telegram-bot";
import { sendTelegram } from "./telegram";
import { listRecentIncidents } from "./sources/betterstack";
vi.mock("./telegram", () => ({ telegramConfig: () => ({ token: "token", chats: ["1", "2"] }), sendTelegram: vi.fn(), editTelegramCard: vi.fn() }));
vi.mock("./sources/betterstack", () => ({ listRecentIncidents: vi.fn() }));
vi.mock("./incident/state", () => ({ getState: () => ({ phase: "calm", startedAt: null, grinch: null }) }));
afterEach(() => { vi.clearAllMocks(); vi.unstubAllGlobals(); });
const update = (id: number, text: string) => ({ update_id: 1, message: { message_id: 5, chat: { id, type: "private" }, from: { id }, text } });
it("ignores unknown chats and does not fetch private incident records", async () => {
  await handleBotUpdate(update(999, "/status"));
  expect(sendTelegram).not.toHaveBeenCalled();
  expect(listRecentIncidents).not.toHaveBeenCalled();
});
it("shows escaped help for an allowed recipient", async () => {
  vi.mocked(sendTelegram).mockResolvedValue([{ chatId: "1", ok: true }]);
  await handleBotUpdate(update(1, "/help"));
  expect(vi.mocked(sendTelegram).mock.calls[0][0]).toContain("Your incident companion");
  expect(helpCard("<Admin>").text).toContain("&lt;Admin&gt;");
});
it("serves live overview and acknowledges buttons without modifying an incident", async () => {
  vi.mocked(listRecentIncidents).mockResolvedValue([{ id: "9", name: "Payments <API>", status: "Resolved", started_at: null, resolved_at: null, url: null, source: "live" }]);
  vi.mocked(sendTelegram).mockResolvedValue([{ chatId: "1", ok: true }]);
  const fetcher = vi.fn().mockResolvedValue(Response.json({ ok: true })); vi.stubGlobal("fetch", fetcher);
  await handleBotUpdate({ update_id: 2, callback_query: { id: "cb1", from: { id: 1 }, data: "gh:status", message: { message_id: 15, chat: { id: 1, type: "private" }, text: "Incident detected" } } });
  expect(fetcher.mock.calls[0][0]).toContain("answerCallbackQuery");
  const text = vi.mocked(sendTelegram).mock.calls[0][0];
  expect(text).toContain("Payments &lt;API&gt;"); expect(text).toContain("No demo running");
});
it("does not report healthy services when live data is unavailable", async () => {
  vi.mocked(listRecentIncidents).mockResolvedValue([]);
  expect((await overviewCard()).text).toContain("does not confirm service health");
});
