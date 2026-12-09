import { betterstackCard } from "../telegram-messages";
import { readFile, mkdir, writeFile, rename } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { createBetterStackClient, incidentDashboardUrl, type BsIncident } from "./client";
import { editTelegramCard, sendTelegram, telegramConfig } from "../telegram";

type State = { version: 1; delivered: Record<string, string>; messages?: Record<string, number> };
export const fingerprint = (inc: BsIncident) => JSON.stringify([inc.attributes.status, inc.attributes.acknowledged_at, inc.attributes.resolved_at]);
// Demo incidents already have richer app notifications. Suppress their polling echoes.
export const isAppDemo = (inc: BsIncident) => /^Grinch Hunter demo:/.test(inc.attributes.cause || "");
export const incidentMessage = (inc: BsIncident) => betterstackCard({
  id: inc.id, name: inc.attributes.name, cause: inc.attributes.cause, status: inc.attributes.status,
  startedAt: inc.attributes.started_at, resolvedAt: inc.attributes.resolved_at,
  url: inc.attributes.url || incidentDashboardUrl(inc.id, inc.attributes.team_id),
});

// One persistent Node process and one writer per state file. Do not use this timer on serverless hosting.
export function startTelegramPoller() {
  const token = process.env.BETTERSTACK_API_TOKEN?.trim();
  const config = telegramConfig();
  if (process.env.TELEGRAM_POLLING_ENABLED !== "true" || process.env.DATA_MODE === "mock" || !token || !config.token || !config.chats.length) return;
  const g = globalThis as typeof globalThis & { __telegramPoller?: boolean };
  if (g.__telegramPoller) return;
  g.__telegramPoller = true;
  const client = createBetterStackClient({ token });
  const file = resolve(/* turbopackIgnore: true */ process.env.TELEGRAM_STATE_FILE || ".telegram-state/delivered.json");
  const interval = Math.max(15000, Number(process.env.TELEGRAM_POLL_INTERVAL_MS) || 30000);
  let state: State | undefined;
  async function poll() {
    try {
      if (!state) {
        try {
          const parsed = JSON.parse(await readFile(/* turbopackIgnore: true */ file, "utf8"));
          if (parsed.version !== 1 || !parsed.delivered || typeof parsed.delivered !== "object") throw new Error("Invalid delivery state");
          state = parsed;
        } catch (e) {
          if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
        }
      }
      const firstRun = !state;
      const next: State = state || { version: 1, delivered: {} };
      const incidents: BsIncident[] = [];
      for (let page = 1; ; page++) {
        const result = await client.listIncidents({ page, per_page: 100 });
        incidents.push(...result.data);
        if (!result.pagination?.next && result.data.length < 100) break;
        if (result.pagination && !result.pagination.next) break;
        if (page >= 20) throw new Error("Too many incident pages");
      }
      for (const inc of incidents.reverse()) {
        for (const chat of config.chats) {
          const key = `${chat}:${inc.id}`;
          const value = fingerprint(inc);
          if (next.delivered[key] === value) continue;
          // Establish a baseline at first startup; do not resend historical incidents.
          if (firstRun || isAppDemo(inc)) { next.delivered[key] = value; continue; }
          const card = incidentMessage(inc);
          const previous = next.messages?.[key];
          const status = (inc.attributes.status || "").toLowerCase();
          // Acknowledgements and recoveries update the existing card. Reopens ring again.
          if (previous && ["acknowledged", "resolved"].includes(status)) {
            const edited = await editTelegramCard(card, chat, previous);
            if (edited.ok) {
              if (card.completionText) {
                const [summary] = await sendTelegram(card.completionText, [chat], { html: true, quiet: true, replyTo: previous });
                if (!summary?.ok) continue;
              }
              next.delivered[key] = value;
              continue;
            }
          }
          const results = await sendTelegram(card.text, [chat], { html: true, buttons: card.buttons, controls: card.controls, quiet: card.quiet });
          if (results[0]?.ok) {
            next.delivered[key] = value;
            if (results[0].messageId) (next.messages ??= {})[key] = results[0].messageId;
          }
        }
      }
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file + ".tmp", JSON.stringify(next), { mode: 0o600 });
      await rename(file + ".tmp", file);
      state = next;
      console.info(`[telegram] Better Stack poll complete (${incidents.length} incidents${firstRun ? "; baseline saved" : ""})`);
    } catch {
      console.warn("[telegram] Better Stack poll failed; retrying next interval (check API credentials and state directory)");
    } finally {
      setTimeout(poll, interval).unref();
    }
  }
  void poll();
}
