import { scenario } from "../scenario";
import { uuid } from "./rng";

export type Snapshot = {
  num: number;
  id: string;
  name: string;
  tsStart: number;
  tsEnd: number;
  locked: boolean;
  isLast: boolean;
};

const after = Date.parse(scenario.snapshots.after.takenAt);
const before = Date.parse(scenario.snapshots.before.takenAt);
const lastNum = Number(scenario.snapshots.after.id);
const DAY = 86_400_000;

// Nightly 23:00 snapshots, plus the 03:00 one taken during the incident.
export const SNAPSHOTS: Snapshot[] = [
  { num: lastNum, ts: after, name: "incident INC-1207 (manual)" },
  { num: lastNum - 1, ts: before, name: "nightly" },
  { num: lastNum - 2, ts: before - DAY, name: "nightly" },
  { num: lastNum - 3, ts: before - 2 * DAY, name: "nightly" },
  { num: lastNum - 4, ts: before - 3 * DAY, name: "nightly" },
].map((s, i) => ({
  num: s.num,
  id: uuid(`snapshot:${s.num}`),
  name: `#${s.num} ${s.name}`,
  tsStart: s.ts,
  tsEnd: s.ts + (38 + i) * 60_000,
  locked: i === 2,
  isLast: i === 0,
}));

/** Accepts a UUID, "$last", "$prev", "$lastLocked", or our short "4821" ids. */
export function resolveSnapshot(ref?: string | null): Snapshot {
  if (!ref || ref === "$last") return SNAPSHOTS[0];
  if (ref === "$prev") return SNAPSHOTS[1];
  if (ref === "$lastLocked") return SNAPSHOTS.find((s) => s.locked)!;
  const s = SNAPSHOTS.find((x) => x.id === ref || String(x.num) === ref.replace(/^#/, ""));
  if (!s) throw new SnapshotNotFound(ref);
  return s;
}

export class SnapshotNotFound extends Error {
  constructor(public ref: string) {
    super(`Snapshot ${ref} not found`);
  }
}
