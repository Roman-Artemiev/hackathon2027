import { env, live } from "@/lib/env";

export type ChatMode = "live" | "replay";

/** replay when there is no xAI key or CHAT_MODE=replay. Server-only. */
export function chatMode(): ChatMode {
  if (process.env.CHAT_MODE?.trim() === "replay") return "replay";
  return live.xai ? "live" : "replay";
}

/** Pause between replay steps so the tool trace animates like a live run. REPLAY_DELAY_MS, default 350. */
export function replayDelayMs(): number {
  const n = Number(process.env.REPLAY_DELAY_MS);
  return Number.isFinite(n) && n >= 0 ? n : 350;
}

export function health() {
  return {
    ok: true,
    xai: chatMode(),
    betterstack: live.betterstack ? "live" : "mock",
    ipf: live.ipf ? "live" : "mock",
    model: env.xai.model,
  } as const;
}
