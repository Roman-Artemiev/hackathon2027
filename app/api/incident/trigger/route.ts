import { postTrigger } from "@/lib/incident/trigger";

// POST /api/incident/trigger  body: { incidentId?: "<numeric Better Stack id>", find?: true, waitForLogsMs?: 15000 }
// One button: storm (new or existing Better Stack incident) -> wait for logs in Telemetry -> find.
export const maxDuration = 60;

export async function POST(req: Request) {
  const { status, body } = await postTrigger(req);
  return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}
