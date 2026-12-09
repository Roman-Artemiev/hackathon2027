import { create } from "zustand";
import { api, describeError, type Health, type IncidentView, type TopologyView } from "./client/incident";
import type { HoverInfo } from "./site-layouts";

// Scenario player state. The chat, the 3D map and every overlay read from here.
// The incident phase is server-driven: storm/find/rollback/resetDemo call /api/incident/*, then
// refresh GET /api/incident + /api/topology and project the result onto the flat fields below
// (phase, alertCount, grinch, selectedRack) that the components already read.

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

export type ServerAction = "storm" | "find" | "rollback" | "reset";

export type ServerState = {
  incident: IncidentView | null;
  topology: TopologyView | null;
  health: Health | null;
  /** First hydration still running. */
  loading: boolean;
  /** Action in flight (buttons disable, chat sync waits). */
  pending: ServerAction | null;
  /** Last API error message (actions or polling), null when the last call succeeded. */
  error: string | null;
  /** Bumped on every new error so the toaster fires even for a repeated message. */
  errorSeq: number;
  /** MTTR anchor: server seconds at client time `at` (ms). Skew-free live stopwatch. */
  mttr: { seconds: number; at: number; frozen: boolean } | null;
};

type State = {
  phase: Phase;
  alertCount: number;
  grinch: string | null;
  /** Rack of the server's Grinch (R7 in the scenario). */
  grinchRack: string | null;
  selectedRack: string | null;
  site: SiteId;
  view: View;
  snapshot: number;
  floor: Floor;
  server: ServerState;
  /** Guided demo: running flag + a prompt the chat should send (nonce makes repeats fire). */
  demo: { running: boolean; prompt: { text: string; nonce: number } | null; tools: number; answered: boolean };
  setDemoProgress: (tools: number, answered: boolean) => void;
  startDemo: () => void;
  stopDemo: () => void;
  demoAsk: (text: string) => void;
  /** Bumped by "Reset view" so the 3D camera flies back to the overview. */
  viewNonce: number;
  resetView: () => void;
  setFloor: (f: Floor) => void;
  setPhase: (p: Phase) => void;
  setAlertCount: (n: number) => void;
  setGrinch: (h: string | null) => void;
  selectRack: (r: string | null) => void;
  setSite: (s: SiteId) => void;
  setView: (v: View) => void;
  /** Pick a snapshot: anything before the incident snapshot shows the calm network. */
  setSnapshot: (n: number) => void;
  /** Local-only jump (legacy). UI uses advanceTo, which goes through the server. */
  goTo: (p: Phase) => void;
  /** Local-only reset of view state (legacy). UI uses resetDemo. */
  reset: () => void;

  // ---- server-driven
  /** GET /api/incident + /api/topology (+ /api/health once) and apply. */
  hydrate: () => Promise<void>;
  /** GET /api/incident; refetches topology when phase or alert count changed. */
  poll: () => Promise<void>;
  fetchHealth: () => Promise<void>;
  storm: () => Promise<boolean>;
  find: () => Promise<boolean>;
  rollback: (changeId?: string) => Promise<boolean>;
  resetDemo: () => Promise<boolean>;
  /** Drive the server to a target phase via the needed transitions (step tabs, keys, autoplay). */
  advanceTo: (p: Phase) => Promise<boolean>;
};

const phaseState = (phase: Phase) => ({
  phase,
  alertCount: phase === "calm" || phase === "rolledBack" ? 0 : 500,
  grinch: phase === "found" ? "SW-14" : null,
  selectedRack: phase === "found" ? "R7" : null,
});

const initialServer: ServerState = {
  incident: null,
  topology: null,
  health: null,
  loading: true,
  pending: null,
  error: null,
  errorSeq: 0,
  mttr: null,
};

export const useScenario = create<State>((set, get) => {
  const fail = (e: unknown) =>
    set((s) => ({ server: { ...s.server, error: describeError(e), errorSeq: s.server.errorSeq + 1 } }));

  /** Project a server incident view onto the flat UI fields. */
  const applyIncident = (view: IncidentView) => {
    const prev = get();
    const st = view.state;
    const phase = st.phase;
    const serverChanged = prev.server.incident?.state.phase !== phase;
    const server = {
      ...prev.server,
      incident: view,
      mttr: st.startedAt ? { seconds: view.mttrSeconds, at: Date.now(), frozen: !!st.rolledBackAt } : null,
    };
    // Looking at an older snapshot (local time travel): keep the calm picture until the server moves.
    if (prev.snapshot < INCIDENT_SNAPSHOT && !serverChanged) return set({ server });
    const reframe = serverChanged || phase !== prev.phase;
    const grinchRack = phase === "found" || phase === "rolledBack" ? (st.grinch?.rack ?? null) : null;
    set({
      phase,
      alertCount: view.alertCount,
      grinch: phase === "found" ? (st.grinch?.hostname ?? null) : null,
      grinchRack,
      // Frame the incident when the phase moves (same as the old local goTo).
      ...(reframe
        ? {
            selectedRack: phase === "found" ? grinchRack : null,
            snapshot: INCIDENT_SNAPSHOT,
            ...(phase !== "calm" ? { site: "prague-1" as const, floor: 0 as const } : { floor: "all" as const }),
          }
        : {}),
      server,
    });
  };

  const loadTopology = async () => {
    const topology = await api.topology();
    set((s) => ({ server: { ...s.server, topology } }));
  };

  /** Refetch incident + topology. keepError: after a failed action, keep its message visible. */
  const refresh = async (keepError = false) => {
    const [view, topology] = await Promise.all([api.incident(), api.topology()]);
    applyIncident(view);
    set((s) => ({ server: { ...s.server, topology, ...(keepError ? {} : { error: null }) } }));
  };

  /** Run one POST, then refresh. Returns false (and records the error) on failure. */
  const act = async (name: ServerAction, call: () => Promise<unknown>): Promise<boolean> => {
    if (get().server.pending) return false;
    set((s) => ({ server: { ...s.server, pending: name } }));
    try {
      await call();
      await refresh();
      return true;
    } catch (e) {
      fail(e);
      // A 409 means our picture is stale: resync quietly.
      await refresh(true).catch(() => {});
      return false;
    } finally {
      set((s) => ({ server: { ...s.server, pending: null } }));
    }
  };

  return {
    phase: "calm",
    alertCount: 0,
    grinch: null,
    grinchRack: null,
    selectedRack: null,
    site: "prague-1",
    view: "overview",
    snapshot: INCIDENT_SNAPSHOT,
    floor: "all",
    server: initialServer,
    // ---- guided demo + view (front)
    demo: { running: false, prompt: null, tools: 0, answered: false },
    setDemoProgress: (tools, answered) => set((s) => (s.demo.tools === tools && s.demo.answered === answered ? s : { demo: { ...s.demo, tools, answered } })),
    // The demo starts from a clean server incident so every viewer sees the same story.
    startDemo: () => {
      set((s) => ({ ...phaseState("calm"), site: "prague-1", floor: "all", snapshot: INCIDENT_SNAPSHOT, view: "overview", demo: { running: true, prompt: s.demo.prompt, tools: 0, answered: false } }));
      void get().resetDemo();
    },
    stopDemo: () => set((s) => ({ demo: { ...s.demo, running: false } })),
    demoAsk: (text) => set((s) => ({ demo: { ...s.demo, tools: 0, answered: false, prompt: { text, nonce: (s.demo.prompt?.nonce ?? 0) + 1 } } })),
    viewNonce: 0,
    resetView: () => set((s) => ({ viewNonce: s.viewNonce + 1, selectedRack: null })),
    setFloor: (floor) => set({ floor, selectedRack: null }),
    setPhase: (phase) => set({ phase }),
    setAlertCount: (alertCount) => set({ alertCount }),
    setGrinch: (grinch) => set({ grinch }),
    selectRack: (selectedRack) => set({ selectedRack }),
    setSite: (site) => set({ site, selectedRack: null, floor: "all" }),
    setView: (view) => set({ view }),
    // Snapshots are local "time travel": an older snapshot shows the calm network; the live one
    // shows the server phase again.
    setSnapshot: (snapshot) => {
      if (snapshot < INCIDENT_SNAPSHOT) return set({ snapshot, ...phaseState("calm") });
      set({ snapshot });
      const v = get().server.incident;
      if (v) applyIncident(v);
    },
    goTo: (phase) => set({ ...phaseState(phase), snapshot: INCIDENT_SNAPSHOT, site: "prague-1", floor: phase === "calm" ? "all" : 0 }),
    reset: () => set((s) => ({ ...phaseState("calm"), view: "overview", site: "prague-1", snapshot: INCIDENT_SNAPSHOT, viewNonce: s.viewNonce + 1 })),

    hydrate: async () => {
      try {
        await refresh();
      } catch (e) {
        fail(e);
      } finally {
        set((s) => ({ server: { ...s.server, loading: false } }));
      }
      void get().fetchHealth();
    },
    poll: async () => {
      if (get().server.pending) return;
      try {
        const before = get().server.incident;
        const view = await api.incident();
        if (get().server.pending) return; // an action started meanwhile; it refreshes itself
        applyIncident(view);
        if (!before || before.state.phase !== view.state.phase || before.alertCount !== view.alertCount || before.state.grinch?.hostname !== view.state.grinch?.hostname) {
          await loadTopology();
        }
        if (get().server.error) set((s) => ({ server: { ...s.server, error: null } }));
      } catch (e) {
        if (get().server.error !== describeError(e)) fail(e);
      }
    },
    fetchHealth: async () => {
      try {
        const health = await api.health();
        set((s) => ({ server: { ...s.server, health } }));
      } catch (e) {
        fail(e);
      }
    },
    storm: () => act("storm", api.storm),
    find: () => act("find", api.find),
    rollback: (changeId) => act("rollback", () => api.rollback(changeId)),
    resetDemo: async () => {
      const ok = await act("reset", api.reset);
      if (ok) set({ view: "overview", site: "prague-1", floor: "all", selectedRack: null });
      return ok;
    },
    advanceTo: async (target) => {
      const s = get();
      const cur = s.server.incident?.state.phase ?? s.phase;
      if (target === cur) return true;
      if (target === "calm") return s.resetDemo();
      if (target === "storm") return s.storm();
      // found / rolledBack: start a storm first when nothing is running.
      if (cur === "calm" || cur === "rolledBack") {
        if (!(await get().storm())) return false;
      }
      if (target === "found") return get().find();
      return get().rollback();
    },
  };
});

/** Hovered rack unit (3D → DOM tooltip). */
type HoverState = { info: HoverInfo | null; x: number; y: number; set: (info: HoverInfo | null, x?: number, y?: number) => void };
export const useHover = create<HoverState>((set) => ({
  info: null,
  x: 0,
  y: 0,
  set: (info, x = 0, y = 0) => set({ info, x, y }),
}));
