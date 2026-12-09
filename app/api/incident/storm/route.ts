import { postStorm } from "@/lib/incident/service";

// POST /api/incident/storm (see lib/incident/service.ts)
export async function POST(req: Request) {
  const { status, body } = await postStorm(req);
  return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}
