import { connection } from "next/server";
import { health } from "@/lib/agent/mode";

// Never prerender: the answer depends on runtime env. Never includes keys.
export async function GET() {
  await connection();
  return Response.json(health(), { headers: { "cache-control": "no-store" } });
}
