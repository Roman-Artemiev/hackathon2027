import { redact } from "@/lib/redact";
import { createXai } from "@ai-sdk/xai";
import {
  convertToModelMessages,
  createUIMessageStream,
  isStepCount,
  streamText,
  toUIMessageStream,
  type UIMessage,
  type UIMessageChunk,
  type UIMessageStreamWriter,
} from "ai";
import { env } from "@/lib/env";
import { paidPaused } from "@/lib/paused";
import { chatMode, replayDelayMs } from "./mode";
import { currentIncidentId } from "@/lib/incident/state";
import { buildSystemPrompt } from "./prompt";
import { writeReplay } from "./replay";
import { tools } from "./tools";

const FALLBACK_NOTE = "(Grok is unreachable right now, switched to replay. Same tools, same data, answer built by code.)";

/** Team rule: if Grok is silent this long at the start of a run, abort it and replay. GROK_FIRST_CHUNK_MS, default 6000. */
export function firstChunkMs(): number {
  const n = Number(process.env.GROK_FIRST_CHUNK_MS);
  return Number.isFinite(n) && n > 0 ? n : 6000;
}

export class GrokSilentError extends Error {
  constructor(ms: number) {
    super(`Grok sent nothing within ${ms} ms`);
    this.name = "GrokSilentError";
  }
}

// Chunks the SDK emits on its own before the provider answers; they don't prove Grok is alive.
const HOUSEKEEPING = new Set(["start", "start-step"]);

/** Scripted run: real tool calls, deterministic answer. */
export function replayStream(signal?: AbortSignal) {
  return createUIMessageStream({
    execute: async ({ writer }) => {
      writer.write({ type: "start" });
      await writeReplay(writer, { delayMs: replayDelayMs(), signal });
      writer.write({ type: "finish", finishReason: "stop" });
    },
  });
}

/**
 * Live Grok run. If Grok fails (network, auth, rate limit) before or during the answer,
 * the stream continues with a replay instead of surfacing an error.
 */
export function liveStream(messages: UIMessage[], signal?: AbortSignal, model?: string) {
  return createUIMessageStream({
    execute: async ({ writer }) => {
      writer.write({ type: "start" });
      const failure = await pipeLive(writer, messages, signal, model);
      if (failure !== undefined && !signal?.aborted) {
        console.warn("[chat] Grok failed, falling back to replay:", redact(failure instanceof Error ? failure.message : String(failure)));
        await writeReplay(writer, { delayMs: replayDelayMs(), note: FALLBACK_NOTE, signal });
      }
      writer.write({ type: "finish", finishReason: "stop" });
    },
  });
}

/** Forwards Grok's UI chunks. Returns the error if the run failed, undefined on success. */
async function pipeLive(
  writer: UIMessageStreamWriter,
  messages: UIMessage[],
  signal?: AbortSignal,
  model = env.xai.model,
): Promise<unknown> {
  const openText = new Set<string>();
  let stepOpen = false;
  let failure: unknown;
  let lastError: unknown;
  // Watchdog: abort the live call if no real chunk arrives within firstChunkMs().
  const watchdog = new AbortController();
  const waitMs = firstChunkMs();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const silent = new Promise<"silent">((resolve) => {
    timer = setTimeout(() => resolve("silent"), waitMs);
  });
  let armed = true;
  const disarm = () => {
    armed = false;
    clearTimeout(timer);
  };
  try {
    const xai = createXai({ apiKey: env.xai.apiKey });
    const result = streamText({
      model: xai(model),
      system: buildSystemPrompt(undefined, currentIncidentId()),
      messages: await convertToModelMessages(messages),
      tools,
      stopWhen: isStepCount(8),
      maxRetries: 1,
      // The SDK's default handler logs the raw provider error object.
      // pipeLive handles failures and emits a redacted diagnostic below.
      onError: () => {},
      abortSignal: signal ? AbortSignal.any([signal, watchdog.signal]) : watchdog.signal,
    });
    const reader = toUIMessageStream({
      stream: result.stream,
      sendStart: false,
      sendFinish: false,
      onError: (e) => {
        lastError = e;
        return redact(e instanceof Error ? e.message : String(e));
      },
    }).getReader();

    for (;;) {
      const next = await (armed ? Promise.race([reader.read(), silent]) : reader.read());
      if (next === "silent") {
        failure = new GrokSilentError(waitMs);
        watchdog.abort(failure);
        await reader.cancel().catch(() => {});
        break;
      }
      const { done, value } = next;
      if (done) break;
      const chunk = value as UIMessageChunk;
      if (armed && !HOUSEKEEPING.has(chunk.type)) disarm();
      if (chunk.type === "error") {
        failure = lastError ?? new Error(chunk.errorText);
        await reader.cancel().catch(() => {});
        break;
      }
      if (chunk.type === "start-step") stepOpen = true;
      if (chunk.type === "finish-step") stepOpen = false;
      if (chunk.type === "text-start") openText.add(chunk.id);
      if (chunk.type === "text-end") openText.delete(chunk.id);
      writer.write(chunk.type === "tool-output-error" ? { ...chunk, errorText: redact(chunk.errorText) } : chunk);
    }
  } catch (e) {
    failure ??= e ?? new Error("unknown Grok error");
  } finally {
    disarm();
  }
  if (failure !== undefined) {
    // Close whatever Grok left half-open so the client state stays consistent.
    for (const id of openText) writer.write({ type: "text-end", id });
    if (stepOpen) writer.write({ type: "finish-step" });
  }
  return failure;
}

/** forceReplay: the UI's guided demo asks for the scripted run so its 30 s timing is deterministic. */
export function chatStream(messages: UIMessage[], signal?: AbortSignal, forceReplay = false, model?: string) {
  return forceReplay || paidPaused() || chatMode() === "replay" ? replayStream(signal) : liveStream(messages, signal, model);
}
