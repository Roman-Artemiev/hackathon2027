// One-off test: ElevenLabs JARVIS voice -> mp3 -> Telnyx media -> outbound call.
// Usage: node --env-file=.env scripts/test-call.mjs +420XXXXXXXXX "Ho ho ho!"
const TO = process.argv[2];
const TEXT = process.argv[3] ?? "Ho ho ho! Merry Christmas! This is Jarvis, calling from Grinch Hunter.";
const FROM = process.env.TELNYX_FROM_NUMBER ?? "+420491200186";
const VOICE = process.env.ELEVENLABS_VOICE_ID ?? "uDsPstFWFBUXjIBimV7s"; // Rudolf elf voice (default for calls)
const APP_NAME = "grinch-hunter-alerts";
const T = { Authorization: `Bearer ${process.env.TELNYX_API_KEY}` };

async function tx(path, init = {}) {
  const r = await fetch(`https://api.telnyx.com/v2${path}`, { ...init, headers: { ...T, ...(init.headers ?? {}) } });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${path} ${r.status} ${JSON.stringify(body.errors ?? body)}`);
  return body.data;
}

if (!TO) throw new Error("pass destination number, e.g. +420...");

// 1. TTS
const tts = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE}?output_format=mp3_44100_128`, {
  method: "POST",
  headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY, "content-type": "application/json" },
  body: JSON.stringify({ text: TEXT, model_id: "eleven_multilingual_v2" }),
});
if (!tts.ok) throw new Error(`elevenlabs ${tts.status} ${await tts.text()}`);
const mp3 = new Blob([await tts.arrayBuffer()], { type: "audio/mpeg" });
console.log("tts ok", mp3.size, "bytes");

// 2. Call Control app (reuse if exists)
const ovp = (await tx("/outbound_voice_profiles"))[0];
let app = (await tx(`/call_control_applications?filter[application_name][contains]=${APP_NAME}`))[0];
if (!app) {
  app = await tx("/call_control_applications", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      application_name: APP_NAME,
      webhook_event_url: process.env.TELNYX_WEBHOOK_URL ?? "https://example.com/telnyx-webhook",
      outbound: { outbound_voice_profile_id: ovp.id },
    }),
  });
  console.log("created call control app", app.id);
}

// 3. Upload audio to Telnyx media storage
const media_name = `xmas-${Date.now()}`;
const fd = new FormData();
fd.append("media", mp3, `${media_name}.mp3`);
fd.append("media_name", media_name);
fd.append("ttl_secs", "3600");
await tx("/media", { method: "POST", body: fd });
console.log("media uploaded", media_name);

// 4. Dial; audio plays on answer, hard cap 30s
const call = await tx("/calls", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ connection_id: app.id, to: TO, from: FROM, media_name, time_limit_secs: 30 }),
});
console.log("dialing", TO, "call_control_id", call.call_control_id);

// 5. Watch until it ends
for (let i = 0; i < 45; i++) {
  await new Promise((r) => setTimeout(r, 2000));
  const s = await tx(`/calls/${encodeURIComponent(call.call_control_id)}`).catch((e) => ({ err: e.message }));
  console.log(`t+${(i + 1) * 2}s`, JSON.stringify({ alive: s.is_alive, dur: s.call_duration, err: s.err }));
  if (s.err || s.is_alive === false) break;
}
