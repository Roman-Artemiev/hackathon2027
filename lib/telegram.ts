import type { TelegramCard } from "./telegram-messages";

// Server-only Telegram delivery. Never include request URLs or tokens in errors.
export function telegramConfig() {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chats = [...new Set((process.env.TELEGRAM_CHAT_IDS || process.env.TELEGRAM_CHAT_ID || "").split(",").map((id) => id.trim()).filter(Boolean))];
  return { token, chats };
}

export type TelegramOptions = { html?: boolean; buttons?: TelegramCard["buttons"]; controls?: TelegramCard["controls"]; quiet?: boolean; replyTo?: number };

export async function sendTelegram(text: string, chats = telegramConfig().chats, options: TelegramOptions = {}) {
  const { token } = telegramConfig();
  if (!token || !chats.length) return [];
  return Promise.all(chats.map(async (chatId) => {
    try {
      const { response, data } = await telegramFetch("sendMessage", {
        chat_id: chatId, text: options.html ? text : text.slice(0, 4000),
        ...(options.html ? { parse_mode: "HTML" } : {}),
        disable_notification: options.quiet ?? false,
        ...(options.replyTo ? { reply_parameters: { message_id: options.replyTo, allow_sending_without_reply: true } } : {}),
        ...(options.buttons?.length || options.controls?.length ? { reply_markup: cardMarkup(options) } : {}),
        link_preview_options: { is_disabled: true },
      });
      if (!response.ok || data.ok !== true) throw new Error("delivery rejected");
      return { chatId, ok: true, ...(data.result?.message_id ? { messageId: data.result.message_id as number } : {}) };
    } catch {
      console.warn(`[telegram] delivery failed for chat ${chatId}`);
      return { chatId, ok: false };
    }
  }));
}

// Replies keep each recovery attached to its own alert, even with multiple demo runs.
const g = globalThis as typeof globalThis & { __telegramThreads?: Map<string, number> };
const threads = (g.__telegramThreads ??= new Map());
export async function sendTelegramCard(card: TelegramCard, threadKey?: string, reply = false) {
  const chats = telegramConfig().chats;
  return Promise.all(chats.map(async (chat) => {
    const key = `${threadKey}:${chat}`;
    const [result] = await sendTelegram(card.text, [chat], { html: true, buttons: card.buttons, controls: card.controls, quiet: card.quiet, replyTo: reply ? threads.get(key) : undefined });
    if (result?.ok && result.messageId && threadKey && !reply) {
      threads.set(key, result.messageId);
      if (threads.size > 200) threads.delete(threads.keys().next().value!);
    }
    return result;
  }));
}

/** Edit the status card in place; a deleted/missing original falls back to a new card. */
export async function editTelegramCard(card: TelegramCard, chatId: string, messageId: number) {
  const { token } = telegramConfig();
  if (!token) return { chatId, ok: false };
  try {
    const { response, data } = await telegramFetch("editMessageText", {
      chat_id: chatId, message_id: messageId, text: card.text, parse_mode: "HTML",
      link_preview_options: { is_disabled: true }, reply_markup: cardMarkup(card),
    });
    if (response.ok && data.ok || data.error_code === 400 && String(data.description).includes("message is not modified")) return { chatId, ok: true, messageId };
    return { chatId, ok: false };
  } catch { return { chatId, ok: false }; }
}

export function cardMarkup(card: Pick<TelegramCard, "buttons" | "controls">) {
  return { inline_keyboard: [
    ...(card.buttons?.length ? card.buttons.map((button) => [button]) : []),
    ...(card.controls?.length ? [card.controls] : []),
  ] };
}

export async function updateTelegramCard(card: TelegramCard, threadKey: string, completed = false) {
  return Promise.all(telegramConfig().chats.map(async (chat) => {
    const key = `${threadKey}:${chat}`;
    const previous = threads.get(key);
    if (previous) {
      const edited = await editTelegramCard(card, chat, previous);
      if (edited.ok) {
        if (completed && card.completionText) {
          const [result] = await sendTelegram(card.completionText, [chat], { html: true, quiet: true, replyTo: previous });
          return result;
        }
        return edited;
      }
    }
    const [result] = await sendTelegram(card.text, [chat], { html: true, buttons: card.buttons, controls: card.controls, quiet: card.quiet });
    if (result?.ok && result.messageId) threads.set(key, result.messageId);
    return result;
  }));
}

// Respect Telegram flood control; rapid lifecycle updates can briefly exceed per-chat limits.
async function telegramFetch(method: string, payload: Record<string, unknown>) {
  const { token } = telegramConfig();
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload), signal: AbortSignal.timeout(10000),
    });
    const data = await response.json();
    const retry = Number(data.parameters?.retry_after);
    if ((response.status === 429 || data.error_code === 429) && attempt === 0 && retry > 0 && retry <= 30) {
      await new Promise((resolve) => setTimeout(resolve, retry * 1000 + 100));
      continue;
    }
    return { response, data };
  }
}
