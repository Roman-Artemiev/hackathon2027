import { z } from "zod";
import { getAlerts, postIncidentNote, type NoteResult } from "@/lib/sources/betterstack";
import { pathLookup } from "@/lib/sources/ipfabric";
import { scenario } from "@/lib/scenario";
import { alertsForPhase, analyze, failingFlow, grinchForChange } from "./analysis";
import {
  PHASES,
  TransitionError,
  formatDuration,
  getState,
  markFound,
  mttrSeconds,
  reset,
  rollback,
  setNote,
  startStorm,
  type IncidentState,
  type Phase,
} from "./state";
import { buildTimeline } from "./timeline";
import { buildTopology } from "./topology";

// Route logic, framework-free: every function returns { status, body } so routes stay one-liners
// and tests can call them directly.

export type Result = { status: number; body: unknown };

const ok = (body: unknown, status = 200): Result => ({ status, body });
const fail = (status: number, error: string, extra: Record<string, unknown> = {}): Result => ({ status, body: { error, ...extra } });

/** Parse a JSON request body. Empty body = {}. Never throws. */
export async function readBody(req: Request): Promise<{ ok: true; value: unknown } | { ok: false; result: Result }> {
  let text: string;
  try {
    text = await req.text();
  } catch {
    return { ok: false, result: fail(400, "Unreadable request body") };
  }
  if (!text.trim()) return { ok: true, value: {} };
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false, result: fail(400, "Body is not valid JSON") };
  }
}

const issues = (e: z.ZodError) => e.issues.map((i) => ({ path: i.path.join("."), message: i.message }));

export const EmptyBody = z.looseObject({});
export const RollbackBody = z.object({
  changeId: z.string().trim().min(1).max(100).optional(),
  incidentId: z.string().trim().min(1).max(100).optional(),
});
export const TopologyQuery = z.object({ phase: z.enum(PHASES).optional() });

async function storm() {
  return getAlerts();
}

export async function getIncidentView(now = new Date()): Promise<Result> {
  const state = getState();
  const alerts = await storm();
  return ok({
    state,
    mttrSeconds: mttrSeconds(state, now),
    alertCount: alertsForPhase(state.phase, alerts).length,
    timeline: buildTimeline(scenario, state, alerts),
  });
}

async function withBody<T>(req: Request, schema: z.ZodType<T>, fn: (body: T) => Promise<Result>): Promise<Result> {
  const raw = await readBody(req);
  if (!raw.ok) return raw.result;
  const parsed = schema.safeParse(raw.value);
  if (!parsed.success) return fail(400, "Invalid body", { issues: issues(parsed.error) });
  try {
    return await fn(parsed.data);
  } catch (e) {
    if (e instanceof TransitionError) return fail(409, e.message, { state: e.state });
    throw e;
  }
}

export function postStorm(req: Request, now = new Date()): Promise<Result> {
  return withBody(req, EmptyBody, async () => {
    const state = startStorm(now);
    const alerts = await storm();
    return ok({ state, alertCount: alerts.length, mttrSeconds: 0 });
  });
}

export function postFind(req: Request, now = new Date()): Promise<Result> {
  return withBody(req, EmptyBody, async () => {
    const alerts = await storm();
    const a = analyze(scenario, alerts);
    if (!a.grinch) return fail(422, "Scoring found no root-cause change", { causes: a.causes });
    const state = markFound(a.grinch, now);
    return ok({
      state,
      alertCount: alerts.length,
      mttrSeconds: mttrSeconds(state, now),
      grinch: a.grinch,
      causes: a.causes,
      scored: a.scored.map((x) => ({
        changeId: x.change.id,
        hostname: x.change.hostname,
        at: x.change.at,
        score: x.score,
        timeScore: x.timeScore,
        topoScore: x.topoScore,
        alertsUnder: x.alertsUnder,
        minutesBeforeFirstAlert: x.minutesBeforeFirstAlert,
      })),
    });
  });
}

export function conclusionText(state: IncidentState, alertsCleared: number, flow: { src: string; dst: string; port: number }, mttr: number) {
  const g = state.grinch;
  const change = scenario.changes.find((c) => c.id === state.rolledBackChange);
  const who = change ? ` by ${change.author}` : "";
  const when = change ? ` at ${change.at.slice(11, 16)} UTC` : "";
  return [
    `Rudolph: Grinch found on ${g?.hostname ?? change?.hostname ?? "?"}${g ? ` (rack ${g.rack})` : ""}.`,
    `Root cause: ${state.rolledBackChange}${who}${when}: ${change?.summary ?? g?.summary ?? ""}.`,
    `Rolled back; path ${flow.src} -> ${flow.dst}:${flow.port} verified OK with IP Fabric.`,
    `${alertsCleared} alerts cleared. MTTR ${formatDuration(mttr)}.`,
  ].join(" ");
}

export function postRollback(req: Request, now = new Date()): Promise<Result> {
  return withBody(req, RollbackBody, async (body) => {
    const current = getState();
    if (current.phase !== "storm" && current.phase !== "found") {
      return fail(409, `Cannot roll back in phase "${current.phase}".`, { state: current });
    }
    const alerts = await storm();
    const a = analyze(scenario, alerts);
    const changeId = body.changeId ?? a.grinch?.changeId;
    if (!changeId) return fail(422, "No root-cause change to roll back; pass changeId");
    const target = grinchForChange(scenario, changeId);
    if (!target) return fail(404, `Unknown change "${changeId}"`, { known: scenario.changes.map((c) => c.id) });

    // Verify first: does the failing flow pass with this change reverted?
    const flow = failingFlow(scenario, alerts, a.grinch?.changeId);
    let pathCheck;
    try {
      pathCheck = await pathLookup(flow.src, flow.dst, { port: flow.port, assumeRollback: changeId });
    } catch (e) {
      return fail(502, "Path check failed", { detail: e instanceof Error ? e.message : String(e) });
    }
    if (pathCheck.status !== "ok") {
      return fail(409, `Rolling back ${changeId} does not fix ${flow.src} -> ${flow.dst}:${flow.port}`, { pathCheck, state: current });
    }

    let state = rollback(changeId, target, now);
    const mttr = mttrSeconds(state, now);
    const incidentId = body.incidentId ?? scenario.incident.id;
    const text = conclusionText(state, alerts.length, flow, mttr);
    let note: NoteResult;
    try {
      note = await postIncidentNote(incidentId, text);
    } catch (e) {
      note = { ok: false, source: "mock", incidentId, error: e instanceof Error ? e.message : String(e) };
    }
    state = setNote(note);
    return ok({ state, pathCheck, note, noteText: text, mttrSeconds: mttr, alertCount: 0, alertsCleared: alerts.length });
  });
}

export function postReset(req: Request): Promise<Result> {
  return withBody(req, EmptyBody, async () => ok({ state: reset(), alertCount: 0, mttrSeconds: 0 }));
}

export async function getTopologyView(url: URL): Promise<Result> {
  const parsed = TopologyQuery.safeParse({ phase: url.searchParams.get("phase") || undefined });
  if (!parsed.success) return fail(400, "Invalid phase", { allowed: PHASES, issues: issues(parsed.error) });
  const state = getState();
  const phase: Phase = parsed.data.phase ?? state.phase;
  const alerts = await storm();
  // Grinch: the recorded one if the server state has it, else the deterministic scoring result.
  const grinch = state.grinch ?? analyze(scenario, alerts).grinch;
  return ok(buildTopology(scenario, phase, alerts, grinch));
}
