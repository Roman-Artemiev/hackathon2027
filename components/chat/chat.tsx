"use client";

import { useChat } from "@ai-sdk/react";
import { getToolName, isToolUIPart, type UIMessage } from "ai";
import { ArrowUp, RotateCcw, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useScenario } from "@/lib/store";
import { ToolTrace } from "./tool-trace";

const QUICK = ["Find the Grinch in INC-1207", "Is it safe to roll back SW-14?"];

export function Chat() {
  const [input, setInput] = useState("");
  const { messages, sendMessage, status, stop, setMessages, error } = useChat();
  const { setAlertCount, setGrinch, setPhase, reset } = useScenario();
  const bottom = useRef<HTMLDivElement>(null);
  const busy = status === "submitted" || status === "streaming";

  useEffect(() => {
    if (error) toast.error(error.message || "Chat request failed");
  }, [error]);

  // Push tool results into the shared scenario store so the header and the map react.
  useEffect(() => {
    for (const m of messages) syncStore(m, { setAlertCount, setGrinch, setPhase });
    bottom.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, setAlertCount, setGrinch, setPhase]);

  const send = (text: string) => {
    if (!text.trim() || busy) return;
    sendMessage({ text });
    setInput("");
  };

  return (
    <section className="flex min-h-0 flex-col">
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        {messages.length === 0 && (
          <div className="space-y-3 pt-8">
            <p className="text-2xl font-semibold">500 alerts → 1 Grinch → 1 click.</p>
            <p className="text-sm text-muted-foreground">
              Ask Rudolph which network change broke production. Grok calls Better Stack and IP Fabric, code scores
              the suspects, Grok explains the evidence.
            </p>
            <div className="flex flex-wrap gap-2 pt-2">
              {QUICK.map((q) => (
                <Button key={q} variant="outline" size="sm" onClick={() => send(q)}>
                  {q}
                </Button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m) => (
          <div key={m.id} className={m.role === "user" ? "flex justify-end" : "space-y-2"}>
            {m.parts.map((part, i) => {
              if (part.type === "text") {
                return m.role === "user" ? (
                  <div key={i} className="max-w-[85%] rounded-lg bg-secondary px-3 py-2 text-sm">
                    {part.text}
                  </div>
                ) : (
                  <div key={i} className="whitespace-pre-wrap text-sm leading-relaxed">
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
        {status === "submitted" && <p className="text-sm text-muted-foreground">Rudolph is sniffing…</p>}
        <div ref={bottom} />
      </div>

      <form
        className="flex items-end gap-2 border-t p-3"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        <Button
          type="button"
          variant="ghost"
          size="icon"
          title="Reset demo"
          onClick={() => {
            stop();
            setMessages([]);
            reset();
          }}
        >
          <RotateCcw />
        </Button>
        <Textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send(input);
            }
          }}
          placeholder="What broke? e.g. find the Grinch in INC-1207"
          rows={1}
          className="max-h-32 min-h-9 resize-none"
        />
        {busy ? (
          <Button type="button" size="icon" variant="secondary" onClick={() => stop()} title="Stop">
            <Square />
          </Button>
        ) : (
          <Button type="submit" size="icon" disabled={!input.trim()} title="Send">
            <ArrowUp />
          </Button>
        )}
      </form>
    </section>
  );
}

type StoreSetters = Pick<ReturnType<typeof useScenario.getState>, "setAlertCount" | "setGrinch" | "setPhase">;

function syncStore(m: UIMessage, s: StoreSetters) {
  for (const part of m.parts) {
    if (!isToolUIPart(part) || part.state !== "output-available") continue;
    const name = getToolName(part);
    const out = part.output as Record<string, unknown>;
    if (name === "bstack_incident" && typeof out.alert_count === "number") {
      s.setAlertCount(out.alert_count);
      s.setPhase("storm");
    }
    if (name === "score_changes" && Array.isArray(out.causes)) {
      const root = (out.causes as { hostname: string; verdict: string }[]).find((c) => c.verdict === "root_cause");
      if (root) {
        s.setGrinch(root.hostname);
        s.setPhase("found");
      }
    }
  }
}
