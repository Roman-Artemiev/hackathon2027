import type { Alert } from "./alerts";
import type { Change, Scenario } from "./scenario";
import { alertFootprint, upstream } from "./topology";

// Deterministic scoring. Grok never decides the cause, it only explains this output.

export const WINDOW_MIN = 30;
const W_TIME = 0.3;
const W_TOPO = 0.7;

export type ScoredChange = {
  change: Change;
  minutesBeforeFirstAlert: number;
  timeScore: number;
  alertsUnder: number;
  topoScore: number;
  score: number;
};

export type Cause = {
  rank: number;
  hostname: string;
  rack: string;
  alerts: number;
  share: number;
  verdict: "root_cause" | "consequence" | "unrelated";
  reason: string;
  changeId: string | null;
};

const round = (n: number) => Math.round(n * 100) / 100;

export function scoreChanges(s: Scenario, alerts: Alert[]): ScoredChange[] {
  if (alerts.length === 0) return [];
  const firstAlert = Math.min(...alerts.map((a) => Date.parse(a.at)));
  const footprints = alerts.map((a) => alertFootprint(s.devices, a.device, a.target));

  return s.changes
    .map((change) => {
      const minutes = (firstAlert - Date.parse(change.at)) / 60_000;
      const inWindow = minutes >= 0 && minutes <= WINDOW_MIN;
      const timeScore = inWindow ? 1 - minutes / WINDOW_MIN : 0;
      const alertsUnder = footprints.filter((fp) => fp.has(change.hostname)).length;
      const topoScore = alertsUnder / alerts.length;
      const score = inWindow ? W_TIME * timeScore + W_TOPO * topoScore : 0;
      return {
        change,
        minutesBeforeFirstAlert: round(minutes),
        timeScore: round(timeScore),
        alertsUnder,
        topoScore: round(topoScore),
        score: round(score),
      };
    })
    .sort((a, b) => b.score - a.score);
}

/** Collapse the storm into candidate devices and label each one. */
export function rankCauses(s: Scenario, alerts: Alert[], scored: ScoredChange[]): Cause[] {
  const top = scored.find((c) => c.score > 0);
  const rackOf = (h: string) => s.devices.find((d) => d.hostname === h)?.rack ?? "?";

  // An alert that targets something is a path problem: blame the changed hop on that path.
  // Otherwise the alert belongs to its own device.
  const buckets = new Map<string, Alert[]>();
  for (const a of alerts) {
    const onPath = top && a.target && alertFootprint(s.devices, a.device, a.target).has(top.change.hostname);
    const key = onPath ? top!.change.hostname : a.device;
    buckets.set(key, [...(buckets.get(key) ?? []), a]);
  }

  return [...buckets.entries()]
    .map(([hostname, list]) => {
      const share = round(list.length / alerts.length);
      let verdict: Cause["verdict"];
      let reason: string;
      let changeId: string | null = null;
      if (top && hostname === top.change.hostname) {
        verdict = "root_cause";
        changeId = top.change.id;
        reason = `${top.change.summary} at ${top.change.at.slice(11, 16)} UTC. Rollback clears ${Math.round(share * 100)}% of alerts.`;
      } else if (top && upstream(s.devices, hostname).includes(top.change.hostname)) {
        verdict = "consequence";
        reason = `Sits below ${top.change.hostname}, so it is a symptom of the change, not the cause.`;
      } else {
        verdict = "unrelated";
        reason = `No recent change on its path. Local issue: ${list[0].message}.`;
      }
      return { hostname, rack: rackOf(hostname), alerts: list.length, share, verdict, reason, changeId };
    })
    .sort((a, b) => b.alerts - a.alerts)
    .slice(0, 3)
    .map((c, i) => ({ ...c, rank: i + 1 }));
}
