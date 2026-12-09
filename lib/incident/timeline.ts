import type { Alert } from "@/lib/alerts";
import type { Scenario } from "@/lib/scenario";
import type { IncidentState } from "./state";

// Incident timeline. `at` is always on the SCENARIO clock (Christmas Eve, UTC) so the story reads
// 02:58 change -> 03:00 first alert -> found -> rollback. Found/rollback are mapped from the wall
// clock: scenarioAt = incident.startedAt + (wallAt - state.startedAt). `wallAt` is the real time.

export type TimelineType = "snapshot" | "change" | "first_alert" | "incident_start" | "found" | "rollback";

export type TimelineEvent = {
  type: TimelineType;
  at: string; // ISO UTC, scenario clock
  wallAt?: string; // ISO UTC, real time (found / rollback only)
  label: string;
  hostname?: string;
  changeId?: string;
  isGrinch?: boolean;
};

const ORDER: Record<TimelineType, number> = { snapshot: 0, change: 1, incident_start: 2, first_alert: 3, found: 4, rollback: 5 };

export function buildTimeline(s: Scenario, state: IncidentState, storm: Alert[]): TimelineEvent[] {
  const grinchId = state.phase === "found" || state.phase === "rolledBack" ? state.grinch?.changeId : undefined;
  const events: TimelineEvent[] = [
    { type: "snapshot", at: s.snapshots.before.takenAt, label: `IP Fabric snapshot ${s.snapshots.before.id}` },
    ...s.changes.map(
      (c): TimelineEvent => ({
        type: "change",
        at: c.at,
        label: `${c.hostname}: ${c.summary}`,
        hostname: c.hostname,
        changeId: c.id,
        isGrinch: c.id === grinchId,
      }),
    ),
  ];

  if (state.phase !== "calm") {
    events.push({ type: "incident_start", at: s.incident.startedAt, label: `${s.incident.id} ${s.incident.name}` });
    if (storm[0]) events.push({ type: "first_alert", at: storm[0].at, label: `First alert: ${storm[0].device} ${storm[0].message}`, hostname: storm[0].device });
    events.push({ type: "snapshot", at: s.snapshots.after.takenAt, label: `IP Fabric snapshot ${s.snapshots.after.id}` });
  }

  const toScenario = (wall: string) => {
    const base = state.startedAt ? Date.parse(state.startedAt) : Date.parse(wall);
    return new Date(Date.parse(s.incident.startedAt) + Math.max(0, Date.parse(wall) - base)).toISOString();
  };
  if (state.foundAt && state.grinch) {
    events.push({
      type: "found",
      at: toScenario(state.foundAt),
      wallAt: state.foundAt,
      label: `Grinch found: ${state.grinch.hostname} (${state.grinch.changeId})`,
      hostname: state.grinch.hostname,
      changeId: state.grinch.changeId,
    });
  }
  if (state.rolledBackAt && state.rolledBackChange) {
    const host = s.changes.find((c) => c.id === state.rolledBackChange)?.hostname;
    events.push({
      type: "rollback",
      at: toScenario(state.rolledBackAt),
      wallAt: state.rolledBackAt,
      label: `Rolled back ${state.rolledBackChange}${host ? ` on ${host}` : ""}, alerts cleared`,
      hostname: host,
      changeId: state.rolledBackChange,
    });
  }

  return events
    .map((e) => ({ ...e, at: new Date(e.at).toISOString() }))
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at) || ORDER[a.type] - ORDER[b.type]);
}
