import { create } from "zustand";

// Scenario player state. The chat, the 3D map and every overlay read from here.

export type Phase = "calm" | "storm" | "found" | "verified" | "rolledBack";

export const STEPS: { key: string; label: string; phase: Phase }[] = [
  { key: "A", label: "Detect", phase: "storm" },
  { key: "B", label: "Correlate", phase: "found" },
  { key: "C", label: "Verify", phase: "verified" },
  { key: "D", label: "Roll back", phase: "rolledBack" },
];

export const stepIndex = (p: Phase) => ({ calm: -1, storm: 0, found: 1, verified: 2, rolledBack: 3 })[p];

type State = {
  phase: Phase;
  alertCount: number;
  grinch: string | null;
  selectedRack: string | null;
  setPhase: (p: Phase) => void;
  setAlertCount: (n: number) => void;
  setGrinch: (h: string | null) => void;
  selectRack: (r: string | null) => void;
  /** Jump the whole demo to a phase (step tabs, keyboard H/R). */
  goTo: (p: Phase) => void;
  reset: () => void;
};

export const useScenario = create<State>((set) => ({
  phase: "calm",
  alertCount: 0,
  grinch: null,
  selectedRack: null,
  setPhase: (phase) => set({ phase }),
  setAlertCount: (alertCount) => set({ alertCount }),
  setGrinch: (grinch) => set({ grinch }),
  selectRack: (selectedRack) => set({ selectedRack }),
  goTo: (phase) =>
    set({
      phase,
      alertCount: phase === "calm" || phase === "rolledBack" ? 0 : 500,
      grinch: phase === "found" || phase === "verified" ? "SW-14" : null,
      selectedRack: phase === "found" || phase === "verified" ? "R7" : null,
    }),
  reset: () => set({ phase: "calm", alertCount: 0, grinch: null, selectedRack: null }),
}));
