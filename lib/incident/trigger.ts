import { redact } from "@/lib/redact";
import { z } from "zod";
import { generateAlertStorm } from "@/lib/alerts";
import { createBetterStackClient, incidentDashboardUrl } from "@/lib/betterstack/client";
import { stormWindow } from "@/lib/betterstack/events";
import { shipAlerts } from "@/lib/betterstack/logs";
import { queryConfig, queryEvents } from "@/lib/betterstack/query";
import { env, live } from "@/lib/env";
import { scenario } from "@/lib/scenario";
import { resetAlertsCache, resolveDemoIncident } from "@/lib/sources/betterstack";
import { postFind, postStorm, readBody, type Result } from "./service";
import { getState, setBetterstack, startStorm } from "./state";

// One-button trigger: storm -> wait for the logs to land in Better Stack Telemetry -> find.
// Optional `incidentId` attaches the hunt to an EXISTING Better Stack incident (e.g. one a judge just
// created in the Better Stack UI) instead of opening a new one.

export const TriggerBody = z.object({
  incidentId: z.string().trim().regex(/^\d{1,20}$/, "must be a numeric Better Stack incident id").optional(),
  find: z.boolean().default(true),
  waitForLogsMs: z.number().int().min(0).max(30_000).default(15_000),
});

const POLL_MS = 2_000;
const rackOf = (hostname: string) => scenario.devices.find((d) => d.hostname === hostname)?.rack;
const internal = () => new Request("http://internal/", { method: "POST" });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Wait until Telemetry returns the full storm for this incident. Never throws. */
export async function waitForLogs(incidentId: string, expected: number, maxMs: number) {
  const started = Date.now();
  if (!queryConfig() || maxMs === 0) return { readBack: null as number | null, waitedMs: 0, complete: false };
  const { from, to } = stormWindow();
  let readBack: number | null = null;
  for (;;) {
    try {
      const page = await queryEvents({ from, to, incidentId, limit: 1, offset: 0 });
      readBack = page.total ?? readBack;
    } catch {
      /* lag or transient error: keep polling until the deadline */
    }
    const waitedMs = Date.now() - started;
    if (readBack === expected) return { readBack, waitedMs, complete: true };
    if (waitedMs + POLL_MS > maxMs) return { readBack, waitedMs, complete: false };
    await sleep(POLL_MS);
  }
}

/** Start the storm on an existing real incident: no new incident is created. */
async function attachStorm(incidentId: string, now: Date): Promise<Result> {
  if (!live.betterstack) return { status: 400, body: { error: "Better Stack is not live: set BETTERSTACK_API_TOKEN" } };
  let url: string;
  try {
    const inc = await createBetterStackClient({ token: env.betterstack.token! }).getIncident(incidentId);
    url = incidentDashboardUrl(inc.id, inc.attributes.team_id);
  } catch (e) {
    return { status: 404, body: { error: `Better Stack incident ${incidentId} not found or not readable: ${redact((e as Error).message)}` } };
  }
  const prev = getState().betterstack;
  if (prev.source === "live" && prev.created && prev.status !== "resolved" && prev.incidentId !== incidentId) {
    await resolveDemoIncident(prev.incidentId);
  }
  startStorm(now);
  const alerts = generateAlertStorm(scenario);
  // created: true -> rollback/reset resolve it, which is what the trigger button means.
  setBetterstack({ source: "live", incidentId, url, created: true, status: "open", commented: false, logsShipped: 0 });
  const logs = await shipAlerts(alerts, { incidentId, scenarioId: scenario.id, rackOf });
  setBetterstack({ logsShipped: logs.shipped, ...(logs.error ? { error: logs.error } : {}) });
  return { status: 200, body: { state: getState(), alertCount: alerts.length, mttrSeconds: 0 } };
}

export async function postTrigger(req: Request, now = new Date()): Promise<Result> {
  const raw = await readBody(req);
  if (!raw.ok) return raw.result;
  const parsed = TriggerBody.safeParse(raw.value);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message }));
    return { status: 400, body: { error: "Invalid body", issues } };
  }
  const body = parsed.data;

  const storm = body.incidentId ? await attachStorm(body.incidentId, now) : await postStorm(internal(), now);
  if (storm.status !== 200) return storm;

  const bs = getState().betterstack;
  const expected = generateAlertStorm(scenario).length;
  const logs =
    bs.source === "live" && bs.logsShipped > 0
      ? await waitForLogs(bs.incidentId, expected, body.waitForLogsMs)
      : { readBack: null, waitedMs: 0, complete: false };
  if (logs.complete) resetAlertsCache(); // drop any "partial data" verdict cached while we waited

  const trigger = {
    incidentId: bs.incidentId,
    attached: !!body.incidentId,
    url: bs.url,
    logs: { shipped: bs.logsShipped, expected, ...logs },
  };
  if (!body.find) return { status: 200, body: { trigger, ...(storm.body as object) } };

  const find = await postFind(internal(), new Date());
  return { status: find.status, body: { trigger, ...(find.body as object) } };
}
