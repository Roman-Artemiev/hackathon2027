import type { Alert } from "@/lib/alerts";

import { recordError, recordOk, redact } from "./status";

// Ship the seeded alert storm to Better Stack Telemetry (Logs) via HTTP ingest. Server-only, optional.
// Docs (checked 2026-12, https://betterstack.com/docs/logs/http-rest-api/):
//   POST https://$INGESTING_HOST   Authorization: Bearer $SOURCE_TOKEN   Content-Type: application/json
//   body: one object or a JSON array; `dt` = RFC 3339 string or UNIX time. 202 = accepted.
//   Limits: 10 MiB per request, records ideally < 100 KiB. Our 500 alerts are ~150 KiB total.
// Config: BETTERSTACK_SOURCE_TOKEN + BETTERSTACK_INGEST_HOST (both required, else skipped).
// DATA_MODE=mock disables shipping, like every other live integration.

export const LOG_BATCH_SIZE = 250;
const TIMEOUT_MS = 8000;

export type LogsConfig = { token: string; url: string };

export type LogContext = {
  incidentId: string;
  scenarioId: string;
  /** device hostname -> rack, for the `rack` field. */
  rackOf?: (device: string) => string | undefined;
};

export type ShipResult = { ok: boolean; skipped: boolean; shipped: number; batches: number; error?: string };

const read = (k: string) => process.env[k]?.trim() || undefined;

export function logsConfig(): LogsConfig | null {
  if (read("DATA_MODE") === "mock") return null;
  const token = read("BETTERSTACK_SOURCE_TOKEN");
  const host = read("BETTERSTACK_INGEST_HOST");
  if (!token || !host) return null;
  const url = /^https?:\/\//i.test(host) ? host : `https://${host}`;
  return { token, url: url.replace(/\/+$/, "") };
}

const LEVEL: Record<string, string> = { critical: "error", major: "error", error: "error", warning: "warn", minor: "warn", info: "info" };

/** Log level shipped for an alert severity (also used to filter the mock storm by level). */
export const levelOf = (severity: string) => LEVEL[severity.toLowerCase()] ?? "warn";

export function toLogRecord(a: Alert, ctx: LogContext) {
  return {
    dt: a.at,
    message: `${a.device}: ${a.message}`,
    level: levelOf(a.severity),
    severity: a.severity,
    device: a.device,
    rack: ctx.rackOf?.(a.device) ?? null,
    service: a.service,
    kind: a.kind,
    target: a.target,
    alert_id: a.id,
    incident_id: ctx.incidentId,
    scenario_id: ctx.scenarioId,
    app: "grinch-hunter",
  };
}

/** POSTs alerts in batches of LOG_BATCH_SIZE. Never throws; stops at the first failed batch. */
export async function shipAlerts(
  alerts: Alert[],
  ctx: LogContext,
  opts: { config?: LogsConfig | null; fetch?: typeof fetch; batchSize?: number } = {},
): Promise<ShipResult> {
  const config = opts.config === undefined ? logsConfig() : opts.config;
  if (!config) return { ok: true, skipped: true, shipped: 0, batches: 0 };
  const doFetch = opts.fetch ?? fetch;
  const size = Math.max(1, opts.batchSize ?? LOG_BATCH_SIZE);
  let shipped = 0;
  let batches = 0;
  const failed = (message: string): ShipResult => {
    const error = redact(message, [config.token]);
    recordError("logsIngest", error);
    return { ok: false, skipped: false, shipped, batches, error };
  };
  for (let i = 0; i < alerts.length; i += size) {
    const batch = alerts.slice(i, i + size).map((a) => toLogRecord(a, ctx));
    try {
      const res = await doFetch(config.url, {
        method: "POST",
        headers: { Authorization: `Bearer ${config.token}`, "Content-Type": "application/json" },
        body: JSON.stringify(batch),
        signal: AbortSignal.timeout(TIMEOUT_MS),
        cache: "no-store",
      });
      if (!res.ok) return failed(`Better Stack logs ingest ${res.status}`);
    } catch (e) {
      return failed(`Better Stack logs ingest failed: ${(e as Error).message}`);
    }
    shipped += batch.length;
    batches++;
  }
  recordOk("logsIngest");
  return { ok: true, skipped: false, shipped, batches };
}
