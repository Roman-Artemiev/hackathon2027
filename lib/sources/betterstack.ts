import { generateAlertStorm, type Alert } from "@/lib/alerts";
import { BetterStackError, createBetterStackClient, incidentDashboardUrl, type BsIncident } from "@/lib/betterstack/client";
import { stormWindow } from "@/lib/betterstack/events";
import { BetterStackQueryError, queryAllEvents, queryConfig } from "@/lib/betterstack/query";
import { recordError, recordOk, redact } from "@/lib/betterstack/status";
import { getStoredIncident, recentIncidents, type StoredIncident } from "@/lib/betterstack/store";
import { env, live } from "@/lib/env";
import { scenario } from "@/lib/scenario";

// Better Stack source. Return shapes are a contract (chat tools + lib/score.ts), keep them.
//
// Live mode (BETTERSTACK_API_TOKEN set, DATA_MODE!=mock): incident METADATA (id, name, status,
// started_at) comes from the real Better Stack API. Better Stack knows nothing about our fake AlbaMart
// devices, so getIncident's storm fields (alert_count, first_alert_at, by_service, by_device, sample)
// come from the seeded mock storm. getAlerts(incidentId) reads the storm we shipped to Telemetry back
// with SQL (lib/betterstack/query.ts) when BETTERSTACK_QUERY_* is set, else the mock.
// Any live error -> console.warn + fallback.
// Fallback order: live API -> incident received via webhook (lib/betterstack/store) -> pure mock.

type Meta = { id: string; name: string; status: string; started_at: string };

const client = () => createBetterStackClient({ token: env.betterstack.token! });

function mockMeta(incidentId: string): Meta {
  return { id: incidentId, name: scenario.incident.name, status: "Started", started_at: scenario.incident.startedAt };
}

export function metaFromApi(inc: BsIncident, fallback: Meta): Meta {
  const a = inc.attributes;
  return {
    id: inc.id,
    name: a.name ?? a.cause ?? fallback.name,
    status: a.status ?? fallback.status,
    started_at: a.started_at ?? fallback.started_at,
  };
}

function metaFromStore(s: StoredIncident, fallback: Meta): Meta {
  return {
    id: s.id,
    name: s.name ?? s.cause ?? fallback.name,
    status: s.status ?? fallback.status,
    started_at: s.started_at ?? fallback.started_at,
  };
}

async function resolveMeta(incidentId: string): Promise<Meta> {
  const fallback = mockMeta(incidentId);
  if (live.betterstack) {
    try {
      const meta = metaFromApi(await client().getIncident(incidentId), fallback);
      recordOk("incidents");
      return meta;
    } catch (e) {
      if (isLiveIncidentId(incidentId)) recordError("incidents", redact(`getIncident: ${(e as Error).message}`));
      console.warn(`[betterstack] live getIncident(${incidentId}) failed, using fallback:`, redact((e as Error).message));
    }
  }
  const stored = getStoredIncident(incidentId);
  return stored ? metaFromStore(stored, fallback) : fallback;
}

export async function getIncident(incidentId: string) {
  const meta = await resolveMeta(incidentId);
  const alerts = generateAlertStorm(scenario);
  const byService = new Map<string, number>();
  const byDevice = new Map<string, number>();
  for (const a of alerts) {
    byService.set(a.service, (byService.get(a.service) ?? 0) + 1);
    byDevice.set(a.device, (byDevice.get(a.device) ?? 0) + 1);
  }
  return {
    id: meta.id,
    name: meta.name,
    status: meta.status,
    started_at: meta.started_at,
    alert_count: alerts.length,
    first_alert_at: alerts[0]?.at,
    by_service: Object.fromEntries(byService),
    by_device: Object.fromEntries(byDevice),
    sample: alerts.slice(0, 5),
  };
}

export type AlertsStatus = {
  source: "live" | "mock";
  incidentId: string | null;
  /** Why this source was used (always set). */
  reason: string;
  liveCount: number | null;
  expectedCount: number;
  errors: string[];
  at: string;
};

let alertsStatus: AlertsStatus | null = null;
// Accepted live storms are immutable once complete: cache them per incident. Rejections are retried
// after RETRY_MS so a UI polling /api/incident doesn't hit the 4-concurrent-query limit.
const liveAlerts = new Map<string, Alert[]>();
const rejected = new Map<string, { at: number; status: AlertsStatus }>();
const inflight = new Map<string, Promise<Alert[]>>();
const RETRY_MS = 15_000;

/** Last data-source decision of getAlerts() (null until first call). */
export const getAlertsStatus = (): AlertsStatus | null => alertsStatus;

export function resetAlertsCache() {
  alertsStatus = null;
  liveAlerts.clear();
  rejected.clear();
  inflight.clear();
}

const byTimeThenId = (a: Alert, b: Alert) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id);

/**
 * The incident's alert storm. Live (query configured + numeric Better Stack incident id): the alerts
 * shipped to Telemetry for that incident, accepted ONLY when the count equals the seeded storm's
 * (ingestion lag / partial data -> mock). Otherwise, or on any error, the seeded mock storm.
 * Scoring (lib/score.ts) relies on the full storm, hence the strict count check. Never throws.
 */
export async function getAlerts(incidentId?: string): Promise<Alert[]> {
  const mock = generateAlertStorm(scenario);
  const id = incidentId?.trim() || null;
  const decide = (source: "live" | "mock", reason: string, liveCount: number | null = null, errors: string[] = []) =>
    (alertsStatus = { source, incidentId: id, reason, liveCount, expectedCount: mock.length, errors, at: new Date().toISOString() });

  if (!id) return (decide("mock", "no incident id"), mock);
  if (!isLiveIncidentId(id)) return (decide("mock", "mock incident id"), mock);
  if (!queryConfig()) return (decide("mock", "Better Stack logs query not configured"), mock);
  const cached = liveAlerts.get(id);
  if (cached) return (decide("live", "cached live storm", cached.length), cached);
  const rej = rejected.get(id);
  if (rej && Date.now() - rej.at < RETRY_MS) return ((alertsStatus = { ...rej.status, at: new Date().toISOString() }), mock);

  let p = inflight.get(id);
  if (!p) {
    const { from, to } = stormWindow();
    p = queryAllEvents({ from, to, incidentId: id }).finally(() => inflight.delete(id));
    inflight.set(id, p);
  }
  try {
    const live = (await p).slice().sort(byTimeThenId);
    recordOk("logsQuery");
    if (live.length === mock.length) {
      liveAlerts.set(id, live);
      return (decide("live", `read ${live.length} alerts from Better Stack Telemetry`, live.length), live);
    }
    const reason = `live count ${live.length} != expected ${mock.length} (ingestion lag or partial data), using mock`;
    rejected.set(id, { at: Date.now(), status: decide("mock", reason, live.length) });
    return mock;
  } catch (e) {
    const msg = e instanceof BetterStackQueryError ? e.message : redact(`Better Stack query failed: ${(e as Error).message}`);
    recordError("logsQuery", msg);
    console.warn(`[betterstack] live getAlerts(${id}) failed, using mock:`, msg);
    rejected.set(id, { at: Date.now(), status: decide("mock", "live query failed, using mock", null, [msg]) });
    return mock;
  }
}

export type IncidentSummary = {
  id: string;
  name: string | null;
  status: string | null;
  started_at: string | null;
  resolved_at: string | null;
  url: string | null;
  source: "live" | "webhook" | "mock";
};

// Recent incidents for /api/betterstack/incidents: live list if token, plus webhook-pushed ones,
// else the mock scenario incident.
export async function listRecentIncidents(limit = 10): Promise<IncidentSummary[]> {
  const out: IncidentSummary[] = recentIncidents(limit).map((s) => ({
    id: s.id,
    name: s.name,
    status: s.status,
    started_at: s.started_at,
    resolved_at: s.resolved_at,
    url: s.url,
    source: "webhook",
  }));
  if (live.betterstack) {
    try {
      const res = await client().listIncidents({ per_page: Math.min(limit, 50) });
      const seen = new Set(out.map((x) => x.id));
      for (const inc of res.data) {
        if (seen.has(inc.id)) continue;
        out.push({
          id: inc.id,
          name: inc.attributes.name ?? inc.attributes.cause ?? null,
          status: inc.attributes.status ?? null,
          started_at: inc.attributes.started_at ?? null,
          resolved_at: inc.attributes.resolved_at ?? null,
          url: inc.attributes.url ?? null,
          source: "live",
        });
      }
      recordOk("incidents");
    } catch (e) {
      recordError("incidents", redact(`listIncidents: ${(e as Error).message}`));
      console.warn("[betterstack] live listIncidents failed, using fallback:", redact((e as Error).message));
    }
  }
  if (out.length === 0) {
    out.push({
      id: scenario.incident.id,
      name: scenario.incident.name,
      status: "Started",
      started_at: scenario.incident.startedAt,
      resolved_at: null,
      url: null,
      source: "mock",
    });
  }
  return out
    .sort((a, b) => (b.started_at ?? "").localeCompare(a.started_at ?? ""))
    .slice(0, limit);
}

export type NoteResult = { ok: boolean; source: "live" | "mock"; incidentId: string; error?: string };

/** Better Stack incident ids are numeric; scenario ids like "INC-1207" never go live. */
export const isLiveIncidentId = (id: string) => /^\d+$/.test(id.trim());

/**
 * Write Rudolph's conclusion into the incident timeline.
 * Live (Better Stack token + numeric id): POST an incident comment. Scenario ids: mock no-op (ok).
 * Live error: console.warn and { ok: false, source: "mock", error }.
 */
export async function postIncidentNote(incidentId: string, text: string): Promise<NoteResult> {
  if (!live.betterstack || !isLiveIncidentId(incidentId)) return { ok: true, source: "mock", incidentId };
  try {
    await client().createIncidentComment(incidentId.trim(), text);
    return { ok: true, source: "live", incidentId };
  } catch (e) {
    const error = redact((e as Error).message);
    console.warn(`[betterstack] live postIncidentNote(${incidentId}) failed:`, error);
    return { ok: false, source: "mock", incidentId, error };
  }
}

/** Requester for live incident creation (must be a member of the Better Stack team). Read per call. */
export const requesterEmail = () => process.env.BETTERSTACK_REQUESTER_EMAIL?.trim() || undefined;

export type OpenResult =
  | { ok: true; source: "live"; incidentId: string; url: string }
  | { ok: boolean; source: "mock"; incidentId: string; url: null; error?: string };

/**
 * Open a real Better Stack incident for the demo run, with every notification disabled.
 * Live only with token + BETTERSTACK_REQUESTER_EMAIL; otherwise (or on error) the mock id.
 * Never throws.
 */
export async function openDemoIncident(input: { name: string; summary: string; description?: string }, mockId: string): Promise<OpenResult> {
  if (!live.betterstack) return { ok: true, source: "mock", incidentId: mockId, url: null };
  const email = requesterEmail();
  if (!email) {
    const error = "BETTERSTACK_REQUESTER_EMAIL not set: real incident not created, using mock id";
    console.warn(`[betterstack] ${error}`);
    return { ok: false, source: "mock", incidentId: mockId, url: null, error };
  }
  try {
    const inc = await client().createIncident({ requesterEmail: email, ...input });
    return { ok: true, source: "live", incidentId: inc.id, url: incidentDashboardUrl(inc.id, inc.attributes.team_id) };
  } catch (e) {
    const error = `createIncident failed: ${redact((e as Error).message)}`;
    console.warn(`[betterstack] ${error}`);
    return { ok: false, source: "mock", incidentId: mockId, url: null, error };
  }
}

export type ResolveResult = { ok: boolean; source: "live" | "mock"; incidentId: string; error?: string };

/** Resolve a real incident. 409 (already resolved) counts as success. Mock ids: no-op. Never throws. */
export async function resolveDemoIncident(incidentId: string): Promise<ResolveResult> {
  if (!live.betterstack || !isLiveIncidentId(incidentId)) return { ok: true, source: "mock", incidentId };
  try {
    await client().resolveIncident(incidentId.trim(), "Rudolph (Grinch Hunter)");
    return { ok: true, source: "live", incidentId };
  } catch (e) {
    if (e instanceof BetterStackError && e.status === 409) return { ok: true, source: "live", incidentId };
    const error = `resolveIncident(${incidentId}) failed: ${redact((e as Error).message)}`;
    console.warn(`[betterstack] ${error}`);
    return { ok: false, source: "live", incidentId, error };
  }
}
