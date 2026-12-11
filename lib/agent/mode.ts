import { logsConfig } from "@/lib/betterstack/logs";
import { queryConfig } from "@/lib/betterstack/query";
import { integrationStatus } from "@/lib/betterstack/status";
import { env, live } from "@/lib/env";
import { getAlertsStatus } from "@/lib/sources/betterstack";
import { paidPaused } from "@/lib/paused";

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

export type IntegrationHealth = { mode: "live" | "mock" | "replay"; configured: boolean; lastError: string | null };

const forcedMock = () => process.env.DATA_MODE?.trim() === "mock";

/**
 * Per-integration status for /api/health. Booleans and redacted error messages only: never keys,
 * hosts with credentials, or tokens. lastError is per server process (null = none recorded).
 */
export function integrations() {
  const query = queryConfig();
  const alerts = getAlertsStatus();
  return {
    xai: { mode: chatMode(), configured: !!env.xai.apiKey, lastError: null },
    betterstackIncidents: {
      mode: live.betterstack ? "live" : "mock",
      configured: !!env.betterstack.token,
      requesterConfigured: !!process.env.BETTERSTACK_REQUESTER_EMAIL?.trim(),
      lastError: integrationStatus("incidents").lastError,
    },
    betterstackLogsIngest: {
      mode: logsConfig() ? "live" : "mock",
      configured: !!process.env.BETTERSTACK_SOURCE_TOKEN?.trim() && !!process.env.BETTERSTACK_INGEST_HOST?.trim(),
      lastError: integrationStatus("logsIngest").lastError,
    },
    betterstackLogsQuery: {
      mode: query ? "live" : "mock",
      configured: !!process.env.BETTERSTACK_QUERY_HOST?.trim() && !!process.env.BETTERSTACK_QUERY_USER?.trim() && !!process.env.BETTERSTACK_QUERY_PASSWORD?.trim(),
      lastError: integrationStatus("logsQuery").lastError,
      alerts: alerts && { source: alerts.source, incidentId: alerts.incidentId, reason: alerts.reason, liveCount: alerts.liveCount, expectedCount: alerts.expectedCount, at: alerts.at },
    },
    ipf: { mode: live.ipf ? "live" : "mock", configured: !!env.ipf.url && !!env.ipf.token, lastError: null },
  } satisfies Record<string, IntegrationHealth & Record<string, unknown>>;
}

export function health() {
  return {
    ok: true,
    // Flat strings kept for existing clients (header badges, backend console).
    xai: chatMode(),
    paused: paidPaused(),
    betterstack: live.betterstack ? "live" : "mock",
    ipf: live.ipf ? "live" : "mock",
    model: env.xai.model,
    dataMode: forcedMock() ? "mock" : "auto",
    integrations: integrations(),
  } as const;
}
