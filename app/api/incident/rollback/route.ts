import { postRollback } from "@/lib/incident/service";

// POST /api/incident/rollback (see lib/incident/service.ts)
export async function POST(req: Request) {
  const { status, body } = await postRollback(req);
  return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}
