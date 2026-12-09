import { callConfig, callScript, callStatus, maskNumber, placeCall, type CallPhase } from "@/lib/call";

export const maxDuration = 60;

const PHASES: CallPhase[] = ["storm", "found", "rolledBack", "calm"];

/** GET ?preview=1&phase=found → the script. GET ?id=… → call status. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  try {
    if (id) return Response.json(await callStatus(id));
    const phase = PHASES.find((p) => p === url.searchParams.get("phase")) ?? "found";
    const c = callConfig();
    return Response.json({ script: await callScript(phase), to: c.to ? maskNumber(c.to) : null, ready: !!(c.to && c.telnyx && c.eleven) });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
}

/** POST { phase } → Rudolph calls the configured on-call number. The number is never taken from the request. */
export async function POST(req: Request) {
  const { phase }: { phase?: string } = await req.json().catch(() => ({}));
  const p = PHASES.find((x) => x === phase) ?? "found";
  try {
    const script = await callScript(p);
    const { callId, to } = await placeCall(script);
    return Response.json({ callId, to: maskNumber(to), script });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
}
