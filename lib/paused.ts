/**
 * Kill switch for paid APIs (Telnyx calls, ElevenLabs TTS, Grok chat). Paused unless PAID_APIS=on.
 * While paused: calls never dial (placeholder toast instead), chat always runs the scripted replay.
 */
export const paidPaused = () => process.env.PAID_APIS?.trim() !== "on";
