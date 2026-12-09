import { generateAlertStorm } from "@/lib/alerts";
import { createBetterStackClient, type BsIncident } from "@/lib/betterstack/client";
import { getStoredIncident, recentIncidents, type StoredIncident } from "@/lib/betterstack/store";
import { env, live } from "@/lib/env";
import { scenario } from "@/lib/scenario";

// Better Stack source. Return shapes are a contract (chat tools + lib/score.ts), keep them.
//
// Live mode (BETTERSTACK_API_TOKEN set, DATA_MODE!=mock): incident METADATA (id, name, status,
// started_at) comes from the real Better Stack API. Better Stack knows nothing about our fake AlbaMart
// devices, so the alert-storm fields (alert_count, first_alert_at, by_service, by_device, sample)
// always come from the seeded mock storm. Any live error -> console.warn + fallback.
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
      return metaFromApi(await client().getIncident(incidentId), fallback);
    } catch (e) {
      console.warn(`[betterstack] live getIncident(${incidentId}) failed, using fallback:`, (e as Error).message);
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

// Always the seeded mock storm: scoring needs device-level alerts Better Stack can't provide.
export async function getAlerts() {
  return generateAlertStorm(scenario);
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
    } catch (e) {
      console.warn("[betterstack] live listIncidents failed, using fallback:", (e as Error).message);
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
    const error = (e as Error).message;
    console.warn(`[betterstack] live postIncidentNote(${incidentId}) failed:`, error);
    return { ok: false, source: "mock", incidentId, error };
  }
}
