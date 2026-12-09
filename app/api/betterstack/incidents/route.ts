import { connection } from "next/server";

import { latestIncident } from "@/lib/betterstack/store";
import { listRecentIncidents } from "@/lib/sources/betterstack";

// Recent incidents: webhook-pushed + live Better Stack list (if token), else the mock scenario incident.
export async function GET(req: Request) {
  await connection(); // in-memory store + live API: always request-time
  const raw = Number(new URL(req.url).searchParams.get("limit") ?? 10);
  const limit = Number.isFinite(raw) ? Math.min(Math.max(Math.trunc(raw), 1), 50) : 10;
  const incidents = await listRecentIncidents(limit);
  const latest = latestIncident();
  return Response.json({
    incidents,
    latest_webhook: latest && { id: latest.id, status: latest.status, event: latest.event, received_at: latest.received_at },
  });
}
