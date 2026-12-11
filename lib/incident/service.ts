import { redact } from "@/lib/redact";
import { z } from "zod";
import { sendTelegramCard, updateTelegramCard } from "@/lib/telegram";
import { demoCard, demoThreadKey } from "@/lib/telegram-messages";
import type { Alert } from "@/lib/alerts";
import { shipAlerts } from "@/lib/betterstack/logs";
import type { Cause } from "@/lib/score";
import {
  getAlerts,
  openDemoIncident,
  postIncidentNote,
  resolveDemoIncident,
  type NoteResult,
} from "@/lib/sources/betterstack";
import { pathLookup } from "@/lib/sources/ipfabric";
import { scenario } from "@/lib/scenario";
import { alertsForPhase, analyze, failingFlow, grinchForChange } from "./analysis";
import {
  MOCK_INCIDENT_ID,
  PHASES,
  TransitionError,
  formatDuration,
  getState,
  markFound,
  mttrSeconds,
  reset,
  rollback,
  setBetterstack,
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
  return getAlerts(getState().betterstack.incidentId);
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

// ---- Better Stack side effects. Each one is best-effort: failures land in state.betterstack.errors.

/** Resolve the run's real incident if we opened it and it is still open. */
async function closeBetterstack(): Promise<void> {
  const bs = getState().betterstack;
  if (bs.source !== "live" || !bs.created || bs.status === "resolved") return;
  const r = await resolveDemoIncident(bs.incidentId);
  setBetterstack(r.ok ? { status: "resolved" } : { error: r.error });
}

const rackOf = (hostname: string) => scenario.devices.find((d) => d.hostname === hostname)?.rack;

async function openBetterstack(alerts: Alert[]): Promise<void> {
  const devices = new Set(alerts.map((a) => a.device)).size;
  const services = new Set(alerts.map((a) => a.service)).size;
  const critical = alerts.filter((a) => a.severity === "critical").length;
  const opened = await openDemoIncident(
    {
      name: scenario.incident.name,
      summary: `Grinch Hunter demo: alert storm, ${alerts.length} alerts on ${devices} devices`,
      description: [
        `**Grinch Hunter demo incident** (scenario \`${scenario.id}\`, site ${scenario.site}). Simulated, safe to ignore.`,
        "",
        `${alerts.length} alerts (${critical} critical) across ${devices} devices and ${services} services.`,
        "Rudolph will post the top causes here, then resolve this incident after a verified rollback.",
      ].join("\n"),
    },
    MOCK_INCIDENT_ID,
  );
  setBetterstack({
    source: opened.source,
    incidentId: opened.incidentId,
    url: opened.url,
    created: opened.source === "live",
    status: "open",
    ...(!opened.ok && "error" in opened && opened.error ? { error: opened.error } : {}),
  });
  const logs = await shipAlerts(alerts, { incidentId: opened.incidentId, scenarioId: scenario.id, rackOf });
  setBetterstack({ logsShipped: logs.shipped, ...(logs.error ? { error: logs.error } : {}) });
}

export function causesMarkdown(causes: Cause[]): string {
  const top = causes.slice(0, 3).map((c) => {
    const change = c.changeId ? ` · change \`${c.changeId}\`` : "";
    return `${c.rank}. **${c.hostname}** (rack ${c.rack}) · ${c.verdict.replace("_", " ")} · ${c.alerts} alerts (${Math.round(c.share * 100)}%)${change}: ${c.reason}`;
  });
  return ["**Rudolph: top causes**", "", ...top].join("\n");
}

async function commentCauses(causes: Cause[]): Promise<void> {
  const bs = getState().betterstack;
  if (bs.source !== "live" || bs.commented) return;
  const r = await postIncidentNote(bs.incidentId, causesMarkdown(causes));
  setBetterstack(r.ok && r.source === "live" ? { commented: true } : { error: r.error ?? "comment not posted" });
}

async function endDemoNotification() {
  const state = getState();
  if (!state.startedAt || !["storm", "found"].includes(state.phase)) return;
  const notification = {
    phase: "ended" as const, name: scenario.incident.name, incidentId: state.betterstack.incidentId,
    startedAt: state.startedAt, at: new Date().toISOString(), alerts: 0, devices: 0,
  };
  await updateTelegramCard(demoCard(notification), demoThreadKey(notification));
}

export function postStorm(req: Request, now = new Date()): Promise<Result> {
  return withBody(req, EmptyBody, async () => {
    await closeBetterstack(); // re-running the storm: close the previous run's real incident first
    await endDemoNotification();
    startStorm(now);
    const alerts = await storm();
    await openBetterstack(alerts);
    const state = getState();
    const notification = {
      phase: "started" as const, name: scenario.incident.name, incidentId: state.betterstack.incidentId,
      startedAt: state.startedAt!, at: now.toISOString(), alerts: alerts.length,
      devices: new Set(alerts.map((a) => a.device)).size, url: state.betterstack.url,
    };
    await sendTelegramCard(demoCard(notification), demoThreadKey(notification));
    return ok({ state, alertCount: alerts.length, mttrSeconds: 0 });
  });
}

export function postFind(req: Request, now = new Date()): Promise<Result> {
  return withBody(req, EmptyBody, async () => {
    const alerts = await storm();
    const a = analyze(scenario, alerts);
    if (!a.grinch) return fail(422, "Scoring found no root-cause change", { causes: a.causes });
    markFound(a.grinch, now);
    await commentCauses(a.causes);
    const state = getState();
    const notification = {
      phase: "found" as const, name: scenario.incident.name, incidentId: state.betterstack.incidentId,
      startedAt: state.startedAt!, at: now.toISOString(), alerts: alerts.length,
      devices: new Set(alerts.map((a) => a.device)).size, url: state.betterstack.url,
      hostname: a.grinch.hostname, rack: a.grinch.rack, changeId: a.grinch.changeId, cause: a.grinch.summary,
    };
    await updateTelegramCard(demoCard(notification), demoThreadKey(notification));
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
      return fail(502, "Path check failed", { detail: redact(e instanceof Error ? e.message : String(e)) });
    }
    if (pathCheck.status !== "ok") {
      return fail(409, `Rolling back ${changeId} does not fix ${flow.src} -> ${flow.dst}:${flow.port}`, { pathCheck, state: current });
    }

    let state = rollback(changeId, target, now);
    const mttr = mttrSeconds(state, now);
    const incidentId = body.incidentId ?? state.betterstack.incidentId;
    const text = conclusionText(state, alerts.length, flow, mttr);
    let note: NoteResult;
    try {
      note = await postIncidentNote(incidentId, text);
    } catch (e) {
      note = { ok: false, source: "mock", incidentId, error: redact(e instanceof Error ? e.message : String(e)) };
    }
    setNote(note);
    if (!note.ok && note.error) setBetterstack({ error: `note: ${note.error}` });
    await closeBetterstack();
    state = getState();
    const notification = {
      phase: "recovered" as const, name: scenario.incident.name, incidentId: state.betterstack.incidentId,
      startedAt: state.startedAt!, at: now.toISOString(), alerts: alerts.length,
      devices: new Set(alerts.map((a) => a.device)).size, url: state.betterstack.url,
      hostname: target.hostname, rack: target.rack, changeId, cause: target.summary, seconds: mttr,
      flow: `${flow.src} → ${flow.dst}:${flow.port}`,
    };
    await updateTelegramCard(demoCard(notification), demoThreadKey(notification), true);
    return ok({ state, pathCheck, note, noteText: text, mttrSeconds: mttr, alertCount: 0, alertsCleared: alerts.length });
  });
}

export function postReset(req: Request): Promise<Result> {
  return withBody(req, EmptyBody, async () => {
    await closeBetterstack();
    await endDemoNotification();
    const closed = getState().betterstack;
    return ok({ state: reset(), alertCount: 0, mttrSeconds: 0, closedBetterstack: closed });
  });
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
