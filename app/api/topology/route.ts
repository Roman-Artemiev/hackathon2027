import { connection } from "next/server";
import { getTopologyView } from "@/lib/incident/service";

// GET /api/topology?phase=calm|storm|found|rolledBack (default: current server phase)
export async function GET(req: Request) {
  await connection();
  const { status, body } = await getTopologyView(new URL(req.url));
  return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}
