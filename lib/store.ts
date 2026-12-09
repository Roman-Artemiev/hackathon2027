import { create } from "zustand";
import type { HoverInfo } from "./site-layouts";

// Scenario player state. The chat, the 3D map and every overlay read from here.

export type Phase = "calm" | "storm" | "found" | "rolledBack";
export type View = "overview" | "incidents" | "changes" | "snapshots";
export type SiteId = "prague-1" | "prague-2" | "hq" | "stores" | "logistics";

export const STEPS: { key: string; label: string; phase: Phase }[] = [
  { key: "1", label: "Detect", phase: "storm" },
  { key: "2", label: "Hunt", phase: "found" },
  { key: "3", label: "Roll back", phase: "rolledBack" },
];

export const stepIndex = (p: Phase) => ({ calm: -1, storm: 0, found: 1, rolledBack: 2 })[p];

export const INCIDENT_SNAPSHOT = 4822;

export type Floor = "all" | 0 | 1;

type State = {
  phase: Phase;
  alertCount: number;
  grinch: string | null;
  selectedRack: string | null;
  site: SiteId;
  view: View;
  snapshot: number;
  floor: Floor;
  setFloor: (f: Floor) => void;
  setPhase: (p: Phase) => void;
  setAlertCount: (n: number) => void;
  setGrinch: (h: string | null) => void;
  selectRack: (r: string | null) => void;
  setSite: (s: SiteId) => void;
  setView: (v: View) => void;
  /** Pick a snapshot: anything before the incident snapshot shows the calm network. */
  setSnapshot: (n: number) => void;
  /** Jump the whole demo to a phase (step tabs, keyboard). */
  goTo: (p: Phase) => void;
  reset: () => void;
};

const phaseState = (phase: Phase) => ({
  phase,
  alertCount: phase === "calm" || phase === "rolledBack" ? 0 : 500,
  grinch: phase === "found" ? "SW-14" : null,
  selectedRack: phase === "found" ? "R7" : null,
});

export const useScenario = create<State>((set) => ({
  phase: "calm",
  alertCount: 0,
  grinch: null,
  selectedRack: null,
  site: "prague-1",
  view: "overview",
  snapshot: INCIDENT_SNAPSHOT,
  floor: "all",
  setFloor: (floor) => set({ floor, selectedRack: null }),
  setPhase: (phase) => set({ phase }),
  setAlertCount: (alertCount) => set({ alertCount }),
  setGrinch: (grinch) => set({ grinch }),
  selectRack: (selectedRack) => set({ selectedRack }),
  setSite: (site) => set({ site, selectedRack: null, floor: "all" }),
  setView: (view) => set({ view }),
  setSnapshot: (snapshot) =>
    set((s) => ({
      snapshot,
      ...(snapshot < INCIDENT_SNAPSHOT ? phaseState("calm") : s.phase === "calm" ? phaseState("storm") : {}),
    })),
  goTo: (phase) => set({ ...phaseState(phase), snapshot: INCIDENT_SNAPSHOT, site: "prague-1", floor: phase === "calm" ? "all" : 0 }),
  reset: () => set({ ...phaseState("calm"), view: "overview", site: "prague-1", snapshot: INCIDENT_SNAPSHOT }),
}));

/** Hovered rack unit (3D → DOM tooltip). */
type HoverState = { info: HoverInfo | null; x: number; y: number; set: (info: HoverInfo | null, x?: number, y?: number) => void };
export const useHover = create<HoverState>((set) => ({
  info: null,
  x: 0,
  y: 0,
  set: (info, x = 0, y = 0) => set({ info, x, y }),
}));
