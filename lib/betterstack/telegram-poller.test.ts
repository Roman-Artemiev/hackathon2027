import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { isAppDemo, startTelegramPoller } from "./telegram-poller";
import { editTelegramCard, sendTelegram } from "../telegram";

const list = vi.hoisted(() => vi.fn());
vi.mock("./client", async (original) => ({ ...await original<typeof import("./client")>(), createBetterStackClient: () => ({ listIncidents: list }) }));
vi.mock("../telegram", () => ({ telegramConfig: () => ({ token: "token", chats: ["1", "2"] }), sendTelegram: vi.fn(), editTelegramCard: vi.fn() }));
let dir: string;
afterEach(async () => {
  vi.useRealTimers(); vi.unstubAllEnvs(); vi.restoreAllMocks(); vi.clearAllMocks();
  delete (globalThis as typeof globalThis & { __telegramPoller?: boolean }).__telegramPoller;
  if (dir) await rm(dir, { recursive: true, force: true });
});
const incident = (status: string) => ({ id: "42", attributes: { name: "Network outage", status } });
async function saved(file: string, value: string) {
  await vi.waitFor(async () => expect((await readFile(file, "utf8"))).toContain(value));
}

it("baselines history, sends status changes to both users, retries only failed users, and persists delivery state", async () => {
  dir = await mkdtemp(join(tmpdir(), "grinch-telegram-"));
  const file = join(dir, "state.json");
  vi.stubEnv("TELEGRAM_STATE_FILE", file); vi.stubEnv("TELEGRAM_POLLING_ENABLED", "true");
  vi.stubEnv("BETTERSTACK_API_TOKEN", "test"); vi.stubEnv("DATA_MODE", "");
  vi.spyOn(console, "info").mockImplementation(() => {});
  list.mockResolvedValue({ data: [incident("Started")] });
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  startTelegramPoller();
  await saved(file, "Started");
  expect(sendTelegram).not.toHaveBeenCalled();
  list.mockResolvedValue({ data: [incident("Resolved")] });
  vi.mocked(sendTelegram).mockImplementation(async (_text, chats) => [{ chatId: chats![0], ok: chats![0] === "1" }]);
  await vi.advanceTimersByTimeAsync(30000);
  await vi.waitFor(() => expect(sendTelegram).toHaveBeenCalledTimes(2));
  await vi.waitFor(async () => expect(JSON.parse(await readFile(file, "utf8")).delivered["1:42"]).toContain("Resolved"));
  vi.mocked(sendTelegram).mockImplementation(async (_text, chats) => [{ chatId: chats![0], ok: true }]);
  await vi.advanceTimersByTimeAsync(30000);
  await vi.waitFor(() => expect(sendTelegram).toHaveBeenCalledTimes(3));
  expect(vi.mocked(sendTelegram).mock.calls[2][1]).toEqual(["2"]);
  await vi.waitFor(async () => expect(JSON.parse(await readFile(file, "utf8")).delivered["2:42"]).toContain("Resolved"));
  await vi.advanceTimersByTimeAsync(30000);
  expect(sendTelegram).toHaveBeenCalledTimes(3);
});

it("identifies app-owned demo incidents without suppressing real payment outages", () => {
  expect(isAppDemo({ id: "1", type: "incident", attributes: { cause: "Grinch Hunter demo: alert storm, 500 alerts on 4 devices" } })).toBe(true);
  expect(isAppDemo({ id: "2", type: "incident", attributes: { name: "Payments API not responding", cause: "Connection timeout" } })).toBe(false);
});

it("updates persisted incident cards after a restart and replies with a compact resolution", async () => {
  dir = await mkdtemp(join(tmpdir(), "grinch-telegram-"));
  const file = join(dir, "state.json");
  await writeFile(file, JSON.stringify({ version: 1, delivered: { "1:42": "old", "2:42": "old" }, messages: { "1:42": 101, "2:42": 202 } }));
  vi.stubEnv("TELEGRAM_STATE_FILE", file); vi.stubEnv("TELEGRAM_POLLING_ENABLED", "true");
  vi.stubEnv("BETTERSTACK_API_TOKEN", "test"); vi.stubEnv("DATA_MODE", "");
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  list.mockResolvedValue({ data: [incident("Resolved")] });
  vi.mocked(editTelegramCard).mockImplementation(async (_card, chatId, messageId) => ({ chatId, ok: true, messageId }));
  vi.mocked(sendTelegram).mockImplementation(async (_text, chats) => [{ chatId: chats![0], ok: true }]);
  startTelegramPoller();
  await saved(file, "Resolved");
  expect(editTelegramCard).toHaveBeenCalledTimes(2);
  const calls = vi.mocked(sendTelegram).mock.calls;
  expect(calls[0][2]?.replyTo).toBe(101);
  expect(calls[1][2]?.replyTo).toBe(202);
  expect(calls[0][0]).toContain("Full summary updated above");
});
