import type { NoteResult } from "@/lib/sources/betterstack";

// Server-side scenario state for the demo. Lives on globalThis so it survives HMR in `next dev`
// (one process, one demo). No randomness: the only input besides calls is the injected clock.

export type Phase = "calm" | "storm" | "found" | "rolledBack";
export const PHASES = ["calm", "storm", "found", "rolledBack"] as const satisfies readonly Phase[];

export type Grinch = {
  hostname: string;
  rack: string;
  changeId: string;
  at: string; // change time, ISO UTC (scenario clock)
  summary: string;
};

export type IncidentState = {
  phase: Phase;
  grinch: Grinch | null;
  startedAt: string | null; // wall clock, when the storm was started
  foundAt: string | null;
  rolledBackAt: string | null;
  rolledBackChange: string | null;
  note: NoteResult | null;
};

export class TransitionError extends Error {
  readonly status = 409;
  constructor(
    message: string,
    public readonly state: IncidentState,
  ) {
    super(message);
  }
}

const initial = (): IncidentState => ({
  phase: "calm",
  grinch: null,
  startedAt: null,
  foundAt: null,
  rolledBackAt: null,
  rolledBackChange: null,
  note: null,
});

const KEY = Symbol.for("grinch-hunter.incident-state");
type G = typeof globalThis & { [KEY]?: IncidentState };

function store(): IncidentState {
  const g = globalThis as G;
  return (g[KEY] ??= initial());
}

function save(next: IncidentState): IncidentState {
  (globalThis as G)[KEY] = next;
  return { ...next };
}

const iso = (now: Date) => now.toISOString();

export function getState(): IncidentState {
  return { ...store() };
}

/** Any phase → storm. Restarts the clock (re-running the demo without /reset works). */
export function startStorm(now = new Date()): IncidentState {
  return save({ ...initial(), phase: "storm", startedAt: iso(now) });
}

/** storm|found → found. Idempotent while found (keeps the first foundAt). */
export function markFound(grinch: Grinch, now = new Date()): IncidentState {
  const s = store();
  if (s.phase !== "storm" && s.phase !== "found") {
    throw new TransitionError(`Cannot mark found in phase "${s.phase}" (start the storm first).`, { ...s });
  }
  return save({ ...s, phase: "found", grinch, foundAt: s.foundAt ?? iso(now) });
}

/** storm|found → rolledBack. Rolling back without an explicit find also records the grinch. */
export function rollback(changeId: string, grinch: Grinch, now = new Date()): IncidentState {
  const s = store();
  if (s.phase !== "storm" && s.phase !== "found") {
    throw new TransitionError(`Cannot roll back in phase "${s.phase}".`, { ...s });
  }
  const at = iso(now);
  return save({
    ...s,
    phase: "rolledBack",
    grinch: s.grinch ?? grinch,
    foundAt: s.foundAt ?? at,
    rolledBackAt: at,
    rolledBackChange: changeId,
  });
}

export function setNote(note: NoteResult): IncidentState {
  return save({ ...store(), note });
}

export function reset(): IncidentState {
  return save(initial());
}

/** Seconds from storm start to rollback (or to `now` while still open). 0 when calm. */
export function mttrSeconds(s: IncidentState, now = new Date()): number {
  if (!s.startedAt) return 0;
  const end = s.rolledBackAt ? Date.parse(s.rolledBackAt) : now.getTime();
  return Math.max(0, Math.floor((end - Date.parse(s.startedAt)) / 1000));
}

export function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m ? `${m}m ${String(s).padStart(2, "0")}s` : `${s}s`;
}
