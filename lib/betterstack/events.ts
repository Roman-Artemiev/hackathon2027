import { redact } from "@/lib/redact";
import { generateAlertStorm, type Alert } from "@/lib/alerts";
import { scenario } from "@/lib/scenario";

import { levelOf } from "./logs";
import { BetterStackQueryError, encodeCursor, queryConfig, queryEvents, type EventFilters, type QueryConfig } from "./query";
import { recordError, recordOk } from "./status";

// Events listing for GET /api/betterstack/events: live Telemetry query when configured, else (or on
// error) the seeded storm filtered the same way. Server-only.

export type EventsResult = {
  source: "live" | "mock";
  events: Alert[];
  nextCursor: string | null;
  total?: number;
  errors: string[];
};

/** Window of the seeded storm (scenario time, 2026-12-24 ~03:00Z), padded by an hour each side. */
export function stormWindow(padMs = 3600_000): { from: Date; to: Date } {
  const alerts = generateAlertStorm(scenario);
  const first = Date.parse(alerts[0]?.at ?? scenario.incident.startedAt);
  const last = Date.parse(alerts.at(-1)?.at ?? scenario.incident.startedAt);
  return { from: new Date(first - padMs), to: new Date(last + padMs) };
}

/**
 * The mock storm filtered like the SQL query. It has no incident id of its own: it stands in for
 * whichever incident is asked for (the same fallback getAlerts() uses), so incident_id never filters it.
 */
export function filterMock(alerts: Alert[], f: EventFilters): { events: Alert[]; total: number; nextOffset: number | null } {
  const from = f.from.getTime();
  const to = f.to.getTime();
  const all = alerts.filter((a) => {
    const t = Date.parse(a.at);
    return (
      t >= from &&
      t <= to &&
      (f.device === undefined || a.device === f.device) &&
      (f.service === undefined || a.service === f.service) &&
      (f.level === undefined || levelOf(a.severity) === f.level)
    );
  });
  const events = all.slice(f.offset, f.offset + f.limit);
  const end = f.offset + events.length;
  return { events, total: all.length, nextOffset: end < all.length ? end : null };
}

export async function listEvents(f: EventFilters, opts: { config?: QueryConfig | null; fetch?: typeof fetch } = {}): Promise<EventsResult> {
  const config = opts.config === undefined ? queryConfig() : opts.config;
  const errors: string[] = [];
  if (config) {
    try {
      const page = await queryEvents(f, { config, fetch: opts.fetch });
      recordOk("logsQuery");
      return { source: "live", events: page.events, nextCursor: page.nextOffset === null ? null : encodeCursor(page.nextOffset), total: page.total, errors };
    } catch (e) {
      const msg = e instanceof BetterStackQueryError ? e.message : `Better Stack query failed: ${redact((e as Error).message)}`;
      recordError("logsQuery", msg);
      errors.push(msg);
    }
  }
  const m = filterMock(generateAlertStorm(scenario), f);
  return { source: "mock", events: m.events, nextCursor: m.nextOffset === null ? null : encodeCursor(m.nextOffset), total: m.total, errors };
}
