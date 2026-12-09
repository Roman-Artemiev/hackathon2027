import { connection } from "next/server";
import { getIncidentView } from "@/lib/incident/service";

// GET /api/incident -> { state, mttrSeconds, alertCount, timeline }
export async function GET() {
  await connection();
  const { status, body } = await getIncidentView();
  return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}
