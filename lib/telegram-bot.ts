import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { editTelegramCard, sendTelegram, telegramConfig } from "./telegram";
import { botControls, html, localTime, type TelegramCard } from "./telegram-messages";
import { getState } from "./incident/state";
import { listRecentIncidents } from "./sources/betterstack";

type Message = { message_id: number; chat: { id: number; type?: string }; from?: { id: number; is_bot?: boolean; first_name?: string }; text?: string; date?: number };
export type BotUpdate = { update_id: number; message?: Message; callback_query?: { id: string; from: { id: number }; data?: string; message?: Message } };

export const commands = [
  { command: "status", description: "Current demo progress and recent incidents" },
  { command: "help", description: "Understand alerts and how to investigate" },
  { command: "start", description: "Meet Rudolph and open your overview" },
];

async function api(method: string, payload: Record<string, unknown> = {}) {
  const { token } = telegramConfig();
  if (!token) throw new Error("Telegram is not configured");
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload), signal: AbortSignal.timeout(10000) });
  const data = await response.json();
  if (!response.ok || !data.ok) throw new Error(`Telegram ${method} failed`);
  return data.result;
}

export function helpCard(name?: string): TelegramCard {
  return {
    text: ["🦌 <b>Your incident companion</b>", name ? `Hi ${html(name.slice(0, 40))}, I’m Rudolph.` : "I’m Rudolph. I turn alert storms into clear next steps.", "", "<b>How to read an incident</b>", "🔴 <b>Detected</b> — open the app to investigate.", "🟠 <b>Cause found</b> — review the suspected change.", "🟢 <b>Recovered</b> — rollback verified; you’re done.", "", "The original demo card updates as the investigation moves forward. Expand Technical details when you need device and change information.", "", "<b>Your controls</b>", "/status — current demo and recent incident overview", "/help — this guide", "", "🧪 Demo messages describe simulated traffic.", "Better Stack messages show actual incident records.", "", "<i>Controls show information only. Review and rollback happen in the app. Updates arrive while the app server is running.</i>"].join("\n"),
    controls: botControls(), quiet: true,
  };
}

export async function overviewCard(): Promise<TelegramCard> {
  const state = getState();
  const phase = { calm: "⚪ No demo running", storm: "🔴 Demo needs investigation", found: "🟠 Demo cause identified — awaiting rollback", rolledBack: "🟢 Demo recovered" }[state.phase];
  const lines = ["📋 <b>Your incident overview</b>", `<i>Updated ${html(localTime(new Date().toISOString()))}</i>`, "", "<b>App demo</b>", phase];
  if (state.startedAt) lines.push(`Started ${html(localTime(state.startedAt))}`);
  if (state.grinch) lines.push(`Suspect: <code>${html(state.grinch.hostname)}</code> · Rack ${html(state.grinch.rack)}`);
  lines.push("", "<b>Recent Better Stack incidents</b>");
  const recent = await listRecentIncidents(5);
  const actual = recent.filter((i) => i.source !== "mock");
  if (!actual.length) lines.push("No live incident records available. This does not confirm service health.");
  for (const inc of actual) {
    const status = (inc.status || "Unknown");
    const icon = status.toLowerCase() === "resolved" ? "🟢" : status.toLowerCase() === "acknowledged" ? "🟡" : "🔴";
    lines.push(`${icon} <b>${html((inc.name || `Incident ${inc.id}`).slice(0, 120))}</b>`, `${html(status)} · #${html(inc.id)}${inc.started_at ? ` · ${html(localTime(inc.started_at))}` : ""}`);
  }
  lines.push("", "<i>Latest records, not a complete health check. Demo records can also appear in Better Stack.</i>");
  return { text: lines.join("\n"), controls: [{ text: "↻ Refresh overview", callback_data: "gh:status" }, { text: "🦌 Help", callback_data: "gh:help" }], quiet: true };
}

export async function handleBotUpdate(update: BotUpdate) {
  const callback = update.callback_query;
  const message = callback?.message || update.message;
  const chat = message && String(message.chat.id);
  const caller = callback?.from.id || message?.from?.id;
  // Private, explicitly allowed recipients only; never grant access from /start alone.
  const allowed = !!chat && telegramConfig().chats.includes(chat) && String(caller) === chat && message?.chat.type === "private";
  if (!allowed) {
    if (callback) await api("answerCallbackQuery", { callback_query_id: callback.id, text: "This bot is private to the configured alert recipients." }).catch(() => {});
    return;
  }
  if (message?.from?.is_bot && !callback) return;
  if (callback) await api("answerCallbackQuery", { callback_query_id: callback.id, text: "Checking…" }).catch(() => {});
  const command = callback?.data || message?.text?.trim().split(/\s/)[0].split("@")[0].toLowerCase();
  let card: TelegramCard;
  if (command === "/status" || command === "gh:status") card = await overviewCard();
  else card = helpCard(command === "/start" ? message?.from?.first_name : undefined);
  // Refresh only our overview/help messages. Incident cards remain the incident's source of truth.
  if (callback && message?.text?.startsWith("📋 Your incident overview") && command === "gh:status") {
    const result = await editTelegramCard(card, chat!, message.message_id);
    if (result.ok) return;
  }
  const [result] = await sendTelegram(card.text, [chat!], { html: true, controls: card.controls, quiet: true });
  if (!result?.ok) throw new Error("Bot reply failed");
}

// Same single persistent Node server as the incident poller; no public webhook required.
export function startTelegramBot() {
  const config = telegramConfig();
  if (!config.token || !config.chats.length || process.env.TELEGRAM_BOT_ENABLED === "false") return;
  const g = globalThis as typeof globalThis & { __telegramBot?: boolean };
  if (g.__telegramBot) return;
  g.__telegramBot = true;
  const file = resolve(/* turbopackIgnore: true */ process.env.TELEGRAM_BOT_STATE_FILE || ".telegram-state/bot-offset.json");
  let offset = 0;
  let initialized = false;
  async function poll() {
    try {
      if (!initialized) {
        const info = await api("getWebhookInfo");
        if (info.url) { console.warn("[telegram] Bot commands need polling; an existing webhook is configured. Command polling stopped."); return; }
        try {
          const parsed = JSON.parse(await readFile(/* turbopackIgnore: true */ file, "utf8"));
          if (!Number.isSafeInteger(parsed.offset) || parsed.offset < 0) throw new Error("Invalid bot offset");
          offset = parsed.offset;
        } catch (e) { if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e; }
        await api("setMyCommands", { commands });
        await api("setMyShortDescription", { short_description: "🦌 Clear incident alerts, root causes and recovery updates. Your Grinch Hunter companion." });
        initialized = true;
        console.info("[telegram] Private bot commands ready (/status, /help)");
      }
      const updates: BotUpdate[] = await api("getUpdates", { offset, timeout: 0, allowed_updates: ["message", "callback_query"] });
      for (const update of updates) {
        // Avoid replaying an old backlog of greetings when commands are first enabled.
        if (!update.message?.date || update.message.date * 1000 > Date.now() - 300000) await handleBotUpdate(update);
        offset = update.update_id + 1;
        await mkdir(dirname(file), { recursive: true });
        await writeFile(file + ".tmp", JSON.stringify({ offset }), { mode: 0o600 });
        await rename(file + ".tmp", file);
      }
    } catch { console.warn("[telegram] Command polling failed; retrying shortly"); }
    setTimeout(poll, 3000).unref();
  }
  void poll();
}
