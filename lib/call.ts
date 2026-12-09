// Rudolph phones the on-call engineer: ElevenLabs voice → 16 kHz WAV → Telnyx media → outbound call. Server-only.
import { toolImpl } from "@/lib/agent/tools";
import { scenario } from "@/lib/scenario";

const read = (k: string) => process.env[k]?.trim() || undefined;

export const callConfig = () => ({
  to: read("CALL_TO_NUMBER"),
  from: read("TELNYX_FROM_NUMBER") ?? "+420491200186",
  // Calm, neutral male voice ("Dan - Warm, Conversational and Polite"). Override with CALL_VOICE_ID.
  voice: read("CALL_VOICE_ID") ?? "fvVBPXuE7f1iX3dZLKFy",
  telnyx: read("TELNYX_API_KEY"),
  eleven: read("ELEVENLABS_API_KEY"),
});

export type CallPhase = "storm" | "found" | "rolledBack" | "calm";

/** Make ids speakable: "SW-14" → "S W 14", "Prague-1" → "Prague 1". */
const host = (h: string) => h.replace(/^([A-Za-z]+)-(\d+)$/, (_, a: string, n: string) => `${a.toUpperCase().split("").join(" ")} ${Number(n)}`);
const place = (p: string) => p.replace(/-/g, " ");

/**
 * What Rudolph says on the phone: one short, calm sentence set (~6 s). What broke, where, and the likely cause.
 * Built from the same scored data as the chat, so it never contradicts the UI.
 */
export async function callScript(phase: CallPhase = "found"): Promise<string> {
  const { changes, causes } = await toolImpl.score_changes({ incidentId: scenario.incident.id });
  const root = causes.find((c) => c.verdict === "root_cause");
  const change = scenario.changes.find((c) => c.id === changes.find((x) => x.id === root?.changeId)?.id);
  const where = place(scenario.site);

  if (phase === "rolledBack" && change) return `Rudolph here. Payments in ${where} are back up. The ${host(change.hostname)} change was rolled back.`;
  if (!change) return `Rudolph here. Payments are down in ${where}. I'm on it, details in the app.`;
  return `Rudolph here. Payments are down in ${where}. Likely an A C L change on switch ${host(change.hostname)}.`;
}

async function tx<T = Record<string, unknown>>(key: string, path: string, init: RequestInit = {}): Promise<T> {
  const r = await fetch(`https://api.telnyx.com/v2${path}`, { ...init, headers: { Authorization: `Bearer ${key}`, ...(init.headers ?? {}) } });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Telnyx ${path} ${r.status}: ${JSON.stringify(body.errors ?? body).slice(0, 300)}`);
  return body.data as T;
}

const APP_NAME = "grinch-hunter-alerts";
const RATE = 16_000;

/** Cut leading/trailing near-silence (keeps 120 ms of padding) so the call is only the message. */
function trimSilence(pcm: Uint8Array): Uint8Array {
  const v = new Int16Array(pcm.buffer, pcm.byteOffset, Math.floor(pcm.length / 2));
  const loud = (i: number) => Math.abs(v[i]) > 600;
  let a = 0;
  let b = v.length - 1;
  while (a < b && !loud(a)) a++;
  while (b > a && !loud(b)) b--;
  const pad = Math.round(RATE * 0.12);
  a = Math.max(0, a - pad);
  b = Math.min(v.length - 1, b + pad);
  return pcm.slice(a * 2, (b + 1) * 2);
}

/**
 * ElevenLabs → raw 16 kHz mono PCM, wrapped as WAV. Phone-friendly: no mp3 resampling artifacts on the line.
 * High stability and zero style keep the pitch steady and the tone matter-of-fact.
 */
export async function speak(text: string, voice: string, key: string): Promise<{ wav: Blob; secs: number }> {
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=pcm_16000`, {
    method: "POST",
    headers: { "xi-api-key": key, "content-type": "application/json" },
    body: JSON.stringify({
      text,
      model_id: "eleven_multilingual_v2",
      voice_settings: { stability: 0.8, similarity_boost: 0.75, style: 0, use_speaker_boost: true, speed: 1.05 },
    }),
  });
  if (!r.ok) throw new Error(`ElevenLabs ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const pcm = trimSilence(new Uint8Array(await r.arrayBuffer()));
  const head = new DataView(new ArrayBuffer(44));
  const tag = (o: number, t: string) => [...t].forEach((ch, i) => head.setUint8(o + i, ch.charCodeAt(0)));
  tag(0, "RIFF");
  head.setUint32(4, 36 + pcm.length, true);
  tag(8, "WAVE");
  tag(12, "fmt ");
  head.setUint32(16, 16, true);
  head.setUint16(20, 1, true); // PCM
  head.setUint16(22, 1, true); // mono
  head.setUint32(24, RATE, true);
  head.setUint32(28, RATE * 2, true);
  head.setUint16(32, 2, true);
  head.setUint16(34, 16, true);
  tag(36, "data");
  head.setUint32(40, pcm.length, true);
  return { wav: new Blob([head.buffer, new Uint8Array(pcm)], { type: "audio/wav" }), secs: Math.ceil(pcm.length / (RATE * 2)) };
}

/** Speak `text` with ElevenLabs and dial the configured number. Returns the Telnyx call id. */
export async function placeCall(text: string): Promise<{ callId: string; to: string }> {
  const c = callConfig();
  if (!c.to) throw new Error("CALL_TO_NUMBER is not set");
  if (!c.telnyx || !c.eleven) throw new Error("TELNYX_API_KEY or ELEVENLABS_API_KEY missing");

  const { wav, secs: speechSecs } = await speak(text, c.voice, c.eleven);

  const [profile] = await tx<{ id: string }[]>(c.telnyx, "/outbound_voice_profiles");
  let [app] = await tx<{ id: string }[]>(c.telnyx, `/call_control_applications?filter[application_name][contains]=${APP_NAME}`);
  if (!app) {
    app = await tx<{ id: string }>(c.telnyx, "/call_control_applications", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        application_name: APP_NAME,
        webhook_event_url: read("TELNYX_WEBHOOK_URL") ?? "https://example.com/telnyx-webhook",
        outbound: { outbound_voice_profile_id: profile.id },
      }),
    });
  }

  const media_name = `rudolph-${Date.now()}`;
  const fd = new FormData();
  fd.append("media", wav, `${media_name}.wav`);
  fd.append("media_name", media_name);
  fd.append("ttl_secs", "3600");
  await tx(c.telnyx, "/media", { method: "POST", body: fd });

  const call = await tx<{ call_control_id: string }>(c.telnyx, "/calls", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ connection_id: app.id, to: c.to, from: c.from, media_name, time_limit_secs: 60 }),
  });
  speech.set(call.call_control_id, speechSecs);
  return { callId: call.call_control_id, to: c.to };
}

const speech = new Map<string, number>();
// call_duration may include ringing, so leave room for ~12s of ring before cutting the message.
const RING_MARGIN = 14;

/** Polled by the UI every 2s. Also hangs up once the call has lasted as long as the message (60s hard cap otherwise). */
export async function callStatus(callId: string): Promise<{ alive: boolean; duration: number | null }> {
  const c = callConfig();
  if (!c.telnyx) throw new Error("TELNYX_API_KEY missing");
  const id = encodeURIComponent(callId);
  const s = await tx<{ is_alive?: boolean; call_duration?: number }>(c.telnyx, `/calls/${id}`);
  const secs = speech.get(callId);
  if (s.is_alive && secs !== undefined && (s.call_duration ?? 0) >= secs + RING_MARGIN) {
    await tx(c.telnyx, `/calls/${id}/actions/hangup`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }).catch(() => {});
    speech.delete(callId);
    return { alive: false, duration: s.call_duration ?? null };
  }
  if (!s.is_alive) speech.delete(callId);
  return { alive: !!s.is_alive, duration: s.call_duration ?? null };
}

/** Last 3 digits only, so the UI can say who it's calling without leaking the number. */
export const maskNumber = (n: string) => `•••${n.slice(-3)}`;
