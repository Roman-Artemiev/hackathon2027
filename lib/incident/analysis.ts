import type { Alert } from "@/lib/alerts";
import type { Scenario } from "@/lib/scenario";
import { rankCauses, scoreChanges, type Cause, type ScoredChange } from "@/lib/score";
import type { Grinch, Phase } from "./state";

// Deterministic analysis shared by the routes: score the storm, pick the Grinch, find the failing flow.

export type Analysis = { scored: ScoredChange[]; causes: Cause[]; grinch: Grinch | null };

export function analyze(s: Scenario, alerts: Alert[]): Analysis {
  const scored = scoreChanges(s, alerts);
  const causes = rankCauses(s, alerts, scored);
  const root = causes.find((c) => c.verdict === "root_cause" && c.changeId);
  const change = root ? s.changes.find((c) => c.id === root.changeId) : undefined;
  const grinch: Grinch | null = change
    ? { hostname: change.hostname, rack: root!.rack, changeId: change.id, at: change.at, summary: change.summary }
    : null;
  return { scored, causes, grinch };
}

/** Alerts visible in a phase: the full storm while open, none in calm / after rollback. */
export function alertsForPhase(phase: Phase, storm: Alert[]): Alert[] {
  return phase === "storm" || phase === "found" ? storm : [];
}

/** Grinch for any change id (used when the human rolls back something other than the top cause). */
export function grinchForChange(s: Scenario, changeId: string): Grinch | null {
  const c = s.changes.find((x) => x.id === changeId);
  if (!c) return null;
  const rack = s.devices.find((d) => d.hostname === c.hostname)?.rack ?? "?";
  return { hostname: c.hostname, rack, changeId: c.id, at: c.at, summary: c.summary };
}

/**
 * The flow to verify before rolling back: the most frequent alerting (device → target) pair,
 * port from the root-cause change's blocked port (5432 fallback). Ties broken by name.
 */
export function failingFlow(s: Scenario, alerts: Alert[], grinchChangeId?: string) {
  const counts = new Map<string, number>();
  for (const a of alerts) if (a.target) counts.set(`${a.device}>${a.target}`, (counts.get(`${a.device}>${a.target}`) ?? 0) + 1);
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0];
  const [src, dst] = top ? top.split(">") : ["web-01", "db-7-01"];
  const blocking = s.changes.find((c) => c.id === grinchChangeId)?.blocks ?? s.changes.find((c) => c.blocks)?.blocks;
  return { src, dst, port: blocking?.port ?? 5432 };
}
