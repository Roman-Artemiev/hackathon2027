import { postReset } from "@/lib/incident/service";

// POST /api/incident/reset (see lib/incident/service.ts)
export async function POST(req: Request) {
  const { status, body } = await postReset(req);
  return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}
