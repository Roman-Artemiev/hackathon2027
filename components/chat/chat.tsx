"use client";

import { useChat } from "@ai-sdk/react";
import { getToolName, isToolUIPart, type UIMessage } from "ai";
import { ArrowUp, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useScenario } from "@/lib/store";
import { ToolTrace } from "./tool-trace";

const QUICK = ["Find the Grinch in INC-1207", "Is it safe to roll back SW-14?"];

export function Chat() {
  const [input, setInput] = useState("");
  const { messages, sendMessage, status, stop, error } = useChat();
  const bottom = useRef<HTMLDivElement>(null);
  const synced = useRef(new Set<string>());
  const busy = status === "submitted" || status === "streaming";

  useEffect(() => {
    if (error) toast.error(error.message || "Chat request failed");
  }, [error]);

  // Push tool results into the shared store so the 3D map and panels react.
  useEffect(() => {
    const s = useScenario.getState();
    for (const m of messages) syncStore(m, s, synced.current);
    bottom.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const send = (text: string) => {
    if (!text.trim() || busy) return;
    sendMessage({ text });
    setInput("");
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3">
        {messages.length === 0 && (
          <div className="space-y-3 pt-2">
            <p className="text-[15px] leading-snug text-white/85">
              500 alerts → <span className="text-grinch">1 Grinch</span> → 1 click.
            </p>
            <p className="text-[12.5px] leading-relaxed text-white/50">
              I read Better Stack and IP Fabric, code scores the suspects, I explain the evidence.
            </p>
            <div className="flex flex-col gap-1.5 pt-1">
              {QUICK.map((q) => (
                <button
                  key={q}
                  onClick={() => send(q)}
                  className="rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-left text-[13px] text-white/75 transition hover:border-white/15 hover:bg-white/[0.06] hover:text-white"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m) => (
          <div key={m.id} className={m.role === "user" ? "flex justify-end" : "space-y-1.5"}>
            {m.parts.map((part, i) => {
              if (part.type === "text") {
                return m.role === "user" ? (
                  <div key={i} className="max-w-[85%] rounded-lg bg-white/[0.08] px-3 py-1.5 text-[13px]">
                    {part.text}
                  </div>
                ) : (
                  <div key={i} className="whitespace-pre-wrap text-[13px] leading-relaxed text-white/85">
                    {part.text}
                  </div>
                );
              }
              if (isToolUIPart(part)) {
                return <ToolTrace key={i} name={getToolName(part)} state={part.state} input={part.input} output={part.output} />;
              }
              return null;
            })}
          </div>
        ))}
        {status === "submitted" && <p className="font-mono text-[11px] text-white/40">Rudolph is sniffing…</p>}
        <div ref={bottom} />
      </div>

      <form
        className="flex items-center gap-2 border-t border-white/[0.07] p-2.5"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask Rudolph…"
          className="h-9 flex-1 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 text-[13px] outline-none placeholder:text-white/35 focus:border-white/20"
        />
        {busy ? (
          <button type="button" onClick={() => stop()} className="grid size-9 place-items-center rounded-lg bg-white/10" aria-label="Stop">
            <Square className="size-3.5" />
          </button>
        ) : (
          <button type="submit" disabled={!input.trim()} className="grid size-9 place-items-center rounded-lg bg-white text-black transition disabled:bg-white/10 disabled:text-white/40" aria-label="Send">
            <ArrowUp className="size-4" />
          </button>
        )}
      </form>
    </div>
  );
}

/**
 * Tool results drive the server incident (the store mirrors it): the first incident read during a
 * calm phase starts the storm, a root_cause verdict marks it found. Each tool call acts once.
 */
function syncStore(m: UIMessage, s: ReturnType<typeof useScenario.getState>, done: Set<string>) {
  const phase = s.server.incident?.state.phase;
  if (!phase) return; // not hydrated (e.g. /backend page): never guess the server phase
  for (const part of m.parts) {
    if (!isToolUIPart(part) || part.state !== "output-available" || done.has(part.toolCallId)) continue;
    const name = getToolName(part);
    const out = part.output as Record<string, unknown>;
    if (name === "bstack_incident" && typeof out.alert_count === "number") {
      if (s.server.pending) return; // retry on the next messages update
      done.add(part.toolCallId);
      if (phase === "calm") void s.storm();
    }
    if (name === "score_changes" && Array.isArray(out.causes)) {
      const root = (out.causes as { hostname: string; verdict: string }[]).find((c) => c.verdict === "root_cause");
      if (!root) {
        done.add(part.toolCallId);
        continue;
      }
      if (s.server.pending) return;
      done.add(part.toolCallId);
      if (phase === "storm") void s.find();
      else if (phase === "calm") void s.advanceTo("found");
    }
  }
}
