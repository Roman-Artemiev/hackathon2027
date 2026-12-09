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
import { chatMode, replayDelayMs } from "./mode";
import { SYSTEM_PROMPT } from "./prompt";
import { writeReplay } from "./replay";
import { tools } from "./tools";

const FALLBACK_NOTE = "(Grok is unreachable right now, switched to replay. Same tools, same data, answer built by code.)";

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
        console.warn("[chat] Grok failed, falling back to replay:", failure);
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
  try {
    const xai = createXai({ apiKey: env.xai.apiKey });
    const result = streamText({
      model: xai(model),
      system: SYSTEM_PROMPT,
      messages: await convertToModelMessages(messages),
      tools,
      stopWhen: isStepCount(8),
      abortSignal: signal,
    });
    const reader = toUIMessageStream({
      stream: result.stream,
      sendStart: false,
      sendFinish: false,
      onError: (e) => {
        lastError = e;
        return e instanceof Error ? e.message : String(e);
      },
    }).getReader();

    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = value as UIMessageChunk;
      if (chunk.type === "error") {
        failure = lastError ?? new Error(chunk.errorText);
        await reader.cancel().catch(() => {});
        break;
      }
      if (chunk.type === "start-step") stepOpen = true;
      if (chunk.type === "finish-step") stepOpen = false;
      if (chunk.type === "text-start") openText.add(chunk.id);
      if (chunk.type === "text-end") openText.delete(chunk.id);
      writer.write(chunk);
    }
  } catch (e) {
    failure ??= e ?? new Error("unknown Grok error");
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
  return forceReplay || chatMode() === "replay" ? replayStream(signal) : liveStream(messages, signal, model);
}
