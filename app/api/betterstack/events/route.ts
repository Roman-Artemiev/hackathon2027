import { connection } from "next/server";
import { z } from "zod";

import { listEvents, stormWindow } from "@/lib/betterstack/events";
import { decodeCursor, ID_RE, LEVELS, MAX_LIMIT, MAX_RANGE_MS, NAME_RE } from "@/lib/betterstack/query";

// GET /api/betterstack/events?from&to&incident_id&device&service&level&limit&cursor
// -> { source: "live" | "mock", events: Alert[], nextCursor, total?, errors[] }
// Live: SQL over the alert logs shipped to Better Stack Telemetry. Mock (not configured or error): the
// seeded storm filtered the same way. from/to default to the storm window (scenario time 2026-12-24).

const time = z
  .string()
  .max(40)
  .refine((s) => !Number.isNaN(Date.parse(s)), "must be an ISO 8601 time")
  .transform((s) => new Date(s));

const Query = z
  .object({
    from: time.optional(),
    to: time.optional(),
    incident_id: z.string().regex(ID_RE).optional(),
    device: z.string().regex(NAME_RE).optional(),
    service: z.string().regex(NAME_RE).optional(),
    level: z.enum(LEVELS).optional(),
    limit: z.coerce.number().int().min(1).max(MAX_LIMIT).default(100),
    cursor: z.string().max(64).optional(),
  })
  .strict();

export async function GET(req: Request) {
  await connection(); // live query + runtime env: always request-time
  const params = new URL(req.url).searchParams;
  const raw: Record<string, string> = {};
  for (const [k, v] of params) {
    if (k in raw) return Response.json({ error: "Invalid query", issues: [{ path: k, message: "repeated parameter" }] }, { status: 400 });
    raw[k] = v;
  }
  const parsed = Query.safeParse(raw);
  if (!parsed.success) {
    return Response.json({ error: "Invalid query", issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })) }, { status: 400 });
  }
  const q = parsed.data;
  const win = stormWindow();
  const from = q.from ?? (q.to ? new Date(q.to.getTime() - 24 * 3600_000) : win.from);
  const to = q.to ?? (q.from ? new Date(Math.min(q.from.getTime() + MAX_RANGE_MS, Math.max(Date.now(), win.to.getTime()))) : win.to);
  if (to.getTime() <= from.getTime() || to.getTime() - from.getTime() > MAX_RANGE_MS) {
    return Response.json({ error: "Invalid query", issues: [{ path: "to", message: "to must be after from, at most 31 days" }] }, { status: 400 });
  }
  const offset = q.cursor === undefined ? 0 : decodeCursor(q.cursor);
  if (offset === null) return Response.json({ error: "Invalid query", issues: [{ path: "cursor", message: "invalid cursor" }] }, { status: 400 });

  const result = await listEvents({ from, to, incidentId: q.incident_id, device: q.device, service: q.service, level: q.level, limit: q.limit, offset });
  return Response.json(result, { headers: { "cache-control": "no-store" } });
}
