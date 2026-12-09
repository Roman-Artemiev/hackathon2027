import { connection } from "next/server";
import { scenario } from "@/lib/scenario";
import { listRecentIncidents } from "@/lib/sources/betterstack";

// Incidents page: real incidents from the Better Stack account (live when BETTERSTACK_API_TOKEN is
// set), with the demo scenario incident pinned on top so the map story is always one click away.
export async function GET() {
  await connection();
  const live = await listRecentIncidents(25);
  return Response.json({
    scenario: { id: scenario.incident.id, name: scenario.incident.name, started_at: scenario.incident.startedAt, site: scenario.site },
    incidents: live,
    source: live.some((i) => i.source === "live") ? "live" : "mock",
  });
}
