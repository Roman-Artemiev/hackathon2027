import { create } from "zustand";

// Scenario player state. The chat, the 3D map and the header all read from here.

export type Phase = "calm" | "storm" | "found" | "rolledBack";

type State = {
  phase: Phase;
  alertCount: number;
  grinch: string | null;
  setPhase: (p: Phase) => void;
  setAlertCount: (n: number) => void;
  setGrinch: (h: string | null) => void;
  reset: () => void;
};

export const useScenario = create<State>((set) => ({
  phase: "calm",
  alertCount: 0,
  grinch: null,
  setPhase: (phase) => set({ phase }),
  setAlertCount: (alertCount) => set({ alertCount }),
  setGrinch: (grinch) => set({ grinch }),
  reset: () => set({ phase: "calm", alertCount: 0, grinch: null }),
}));
