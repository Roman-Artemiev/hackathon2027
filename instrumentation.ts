import type { Instrumentation } from "next";

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startTelegramPoller } = await import("./lib/betterstack/telegram-poller");
    startTelegramPoller();
    const { startTelegramBot } = await import("./lib/telegram-bot");
    startTelegramBot();
  }
}

export const onRequestError: Instrumentation.onRequestError = async (_error, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { sendTelegramCard } = await import("./lib/telegram");
  const { serverErrorCard } = await import("./lib/telegram-messages");
  const g = globalThis as typeof globalThis & { __telegramErrors?: Map<string, number> };
  const errors = (g.__telegramErrors ??= new Map());
  const key = `${request.method}:${context.routePath}`;
  const last = errors.get(key);
  if (last && Date.now() - last < 300000) return;
  // Use the route pattern; request paths, query strings and error messages may contain secrets.
  const results = await sendTelegramCard(serverErrorCard(request.method, context.routePath));
  if (results.length && results.every((r) => r?.ok)) errors.set(key, Date.now());
  if (errors.size > 200) errors.delete(errors.keys().next().value!);
};
