import { redact } from "@/lib/redact";
import { paidPaused } from "@/lib/paused";
import { cachedScript, callConfig, callStatus, hangupCall, maskNumber, placeCall, warmCall, type CallPhase } from "@/lib/call";

export const maxDuration = 60;

const PHASES: CallPhase[] = ["storm", "found", "rolledBack", "calm"];

/** GET ?preview=1&phase=found → the script. GET ?warm=1&phase=… → pre-build the call audio. GET ?id=… → call status. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  try {
    if (id) return Response.json(await callStatus(id));
    const phase = PHASES.find((p) => p === url.searchParams.get("phase")) ?? "found";
    if (url.searchParams.has("warm")) {
      const t0 = Date.now();
      await warmCall(phase);
      return Response.json({ warm: true, ms: Date.now() - t0 });
    }
    const c = callConfig();
    return Response.json({ script: await cachedScript(phase), to: c.to ? maskNumber(c.to) : null, ready: !paidPaused() && !!(c.to && c.telnyx && c.eleven), paused: paidPaused() });
  } catch (e) {
    return Response.json({ error: redact(e instanceof Error ? e.message : String(e)) }, { status: 502 });
  }
}

/** POST { phase } → Rudolph calls the configured on-call number. The number is never taken from the request. */
export async function POST(req: Request) {
  const { phase }: { phase?: string } = await req.json().catch(() => ({}));
  const p = PHASES.find((x) => x === phase) ?? "found";
  if (paidPaused()) return Response.json({ paused: true, script: await cachedScript(p).catch(() => null) });
  try {
    const script = await cachedScript(p);
    const { callId, to } = await placeCall(script);
    return Response.json({ callId, to: maskNumber(to), script });
  } catch (e) {
    return Response.json({ error: redact(e instanceof Error ? e.message : String(e)) }, { status: 502 });
  }
}

/** DELETE ?id=… → hang up that call now (the presentation deck's Back key during the live call). */
export async function DELETE(req: Request) {
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return Response.json({ error: "id required" }, { status: 400 });
  try {
    await hangupCall(id);
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: redact(e instanceof Error ? e.message : String(e)) }, { status: 502 });
  }
}
