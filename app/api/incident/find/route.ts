import { postFind } from "@/lib/incident/service";

// POST /api/incident/find (see lib/incident/service.ts)
export async function POST(req: Request) {
  const { status, body } = await postFind(req);
  return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}
