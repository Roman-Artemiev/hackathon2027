"use client";

import { useChat } from "@ai-sdk/react";
import { getToolName, isToolUIPart, type UIMessage } from "ai";
import { ArrowDown, ArrowUp, ArrowUpRight, ChevronDown, GitCompareArrows, Lock, RotateCcw, ShieldCheck, Siren, Sparkles, Square, Terminal } from "@/components/icons";
import { BrandMark } from "@/components/logos/brand";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useScenario } from "@/lib/store";
import { cn } from "@/lib/utils";
import { Answer, CopyButton, useTypewriter } from "./answer";
import { useChatInbox } from "./inbox";
import { ModelPicker, useActiveModel, useHealth, useModel, useRestoreModel } from "./model-badge";
import { META, ToolSteps, type ToolCall } from "./tool-trace";

// What people ask on stage, in order: run the hunt, then the questions a judge or manager asks next.
const STARTERS = [
  { q: "Find the Grinch in INC-1207", hint: "500 alerts, one cause. Full hunt in ~5s", Icon: Siren, primary: true },
  { q: "What changed in the network before the outage?", hint: "IP Fabric snapshot diff", Icon: GitCompareArrows },
  { q: "How do you decide the root cause? Is it the AI guessing?", hint: "Scoring is code, Grok explains", Icon: Sparkles },
];
export const FOLLOW_UPS = [
  { q: "Explain it like I'm not a network engineer", Icon: Sparkles },
  { q: "How confident are you, and how is the score computed?", Icon: ShieldCheck },
  { q: "Why isn't db-7-01 the root cause? It has 94% CPU", Icon: Siren },
  { q: "Who made the change, and was there a ticket?", Icon: Lock },
  { q: "Is it safe to roll back chg-001?", Icon: ShieldCheck },
  { q: "How could this have been prevented?", Icon: GitCompareArrows },
  { q: "Write a Slack update for the on-call channel", Icon: Terminal },
];

export function Chat() {
  const paused = useHealth()?.paused;
  const [input, setInput] = useState("");
  const { messages, sendMessage, status, stop, error, regenerate, setMessages } = useChat();
  const synced = useRef(new Set<string>());
  const demoPrompt = useScenario((s) => s.demo.prompt);
  const lastDemo = useRef(0);

  // Guided demo: start a fresh conversation with the scripted (replay) run so timing is fixed.
  useEffect(() => {
    if (!demoPrompt || demoPrompt.nonce === lastDemo.current) return;
    lastDemo.current = demoPrompt.nonce;
    stop();
    setMessages([]);
    sendMessage({ text: demoPrompt.text }, { body: { mode: "replay" } });
  }, [demoPrompt, stop, setMessages, sendMessage]);
  const busy = status === "submitted" || status === "streaming";
  useRestoreModel();
  const active = useActiveModel();
  const model = active.label;

  // Push tool results into the shared store so the 3D map and panels react.
  useEffect(() => {
    const s = useScenario.getState();
    for (const m of messages) syncStore(m, s, synced.current);
    // Guided demo: report real progress (tools finished, answer in) so the tour waits for the chat.
    if (s.demo.running) {
      const last = messages.findLast((m) => m.role === "assistant");
      const tools = last ? last.parts.filter((p) => isToolUIPart(p) && p.state === "output-available").length : 0;
      const answered = !!last && status === "ready" && last.parts.some((p) => p.type === "text" && p.text.length > 0);
      s.setDemoProgress(tools, answered);
    }
  }, [messages, status]);

  // Follow the stream only while the reader is at the bottom; scrolling up stays put.
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const [away, setAway] = useState(false);

  const toBottom = useCallback((smooth = false) => {
    const el = scroller.current;
    if (!el) return;
    stick.current = true;
    setAway(false);
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "auto" });
  }, []);

  useLayoutEffect(() => {
    const el = scroller.current;
    const inner = content.current;
    if (!el || !inner) return;
    const ro = new ResizeObserver(() => {
      if (stick.current) el.scrollTop = el.scrollHeight;
    });
    ro.observe(inner);
    return () => ro.disconnect();
  }, []);

  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
    stick.current = near;
    setAway(!near);
  };

  const send = (text: string) => {
    if (!text.trim() || busy) return;
    sendMessage({ text: text.trim() }, { body: { model: useModel.getState().model } });
    setInput("");
    requestAnimationFrame(() => toBottom());
  };

  const lastAssistant = messages.findLast((m) => m.role === "assistant")?.id;

  // Questions asked from the ⌘K palette land here.
  const pending = useChatInbox((s) => s.pending);
  useEffect(() => {
    if (!pending || busy) return;
    const text = useChatInbox.getState().take();
    if (!text) return;
    sendMessage({ text }, { body: { model: useModel.getState().model } });
    requestAnimationFrame(() => toBottom());
  }, [pending, busy, sendMessage, toBottom]);

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      {paused && (
        <div className="mx-5 mt-3 rounded-xl bg-white/[0.04] px-3 py-2 text-[12px] leading-relaxed text-white/60 ring-1 ring-inset ring-white/10">
          <span className="font-medium text-white/80">Live AI and phone calls are paused.</span> Rudolph answers from a recorded run on the same data.
        </div>
      )}
      <div ref={scroller} onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div ref={content} className="space-y-5 px-5 py-4">
          {messages.length === 0 && <Empty model={model} onPick={send} />}

          {messages.map((m) =>
            m.role === "user" ? (
              <UserBubble key={m.id} text={textOf(m)} />
            ) : (
              <AssistantTurn key={m.id} message={m} model={model} live={busy && m.id === lastAssistant} />
            ),
          )}

          {status === "submitted" && messages.at(-1)?.role === "user" && <Pending model={model} />}

          {!busy && !error && messages.at(-1)?.role === "assistant" && <Suggestions messages={messages} onPick={send} />}

          {error && !busy && (
            <div className="flex items-center gap-2 rounded-xl bg-alert/[0.07] px-3 py-2 text-[12px] text-alert/90 ring-1 ring-inset ring-alert/20">
              <span className="min-w-0 flex-1 truncate">{error.message || "Request failed"}</span>
              <button onClick={() => regenerate({ body: { model: useModel.getState().model } })} className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-white/70 hover:bg-white/[0.06]">
                <RotateCcw className="size-3" /> Retry
              </button>
            </div>
          )}
        </div>
      </div>

      {away && (
        <button
          onClick={() => toBottom(true)}
          className="absolute bottom-[92px] left-1/2 inline-flex -translate-x-1/2 items-center gap-1 rounded-full bg-[#1a1d27]/95 px-3 py-1 text-[11.5px] text-white/75 shadow-lg ring-1 ring-white/10 backdrop-blur transition hover:text-white"
        >
          <ArrowDown className="size-3" /> {busy ? "Rudolph is typing" : "Latest"}
        </button>
      )}

      <Composer value={input} onChange={setInput} onSend={() => send(input)} onStop={stop} busy={busy} />
    </div>
  );
}

function Empty({ model, onPick }: { model: string; onPick: (q: string) => void }) {
  return (
    <div className="space-y-4 pt-1">
      <div className="flex items-center gap-3">
        <BrandMark size={40} shape="glow" />
        <div>
          <div className="text-[15px] font-semibold tracking-tight text-white">Hi, I&apos;m Rudolph.</div>
          <div className="text-[12px] text-white/45">I sniff out who broke the network.</div>
        </div>
      </div>
      <p className="text-[13px] leading-relaxed text-white/55">
        I read <span className="text-white/80">Better Stack</span> for when it broke and <span className="text-white/80">IP Fabric</span> for what
        changed. Code scores the suspects, <span className="text-white/80">{model}</span> explains the evidence.
      </p>
      <div className="flex flex-col gap-1.5">
        {STARTERS.map(({ q, hint, Icon, primary }) => (
          <button
            key={q}
            onClick={() => onPick(q)}
            className={cn(
              "group/q flex items-center gap-3 rounded-xl px-3 py-2.5 text-left ring-1 ring-inset transition",
              primary ? "bg-grinch/[0.08] ring-grinch/25 hover:bg-grinch/[0.13]" : "bg-white/[0.035] ring-white/[0.05] hover:bg-white/[0.07]",
            )}
          >
            <span className={cn("grid size-7 shrink-0 place-items-center rounded-lg", primary ? "bg-grinch/15 text-grinch" : "bg-white/[0.06] text-white/55")}>
              <Icon className="size-3.5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className={cn("block text-[13px]", primary ? "font-medium text-white" : "text-white/80")}>{q}</span>
              <span className="block text-[11px] text-white/35">{hint}</span>
            </span>
            <ArrowUpRight className="size-3.5 shrink-0 text-white/25 transition group-hover/q:text-white/60" />
          </button>
        ))}
      </div>
    </div>
  );
}

/** Next questions worth asking, skipping ones already asked. */
function Suggestions({ messages, onPick }: { messages: UIMessage[]; onPick: (q: string) => void }) {
  const asked = new Set(messages.filter((m) => m.role === "user").map((m) => textOf(m).trim().toLowerCase()));
  const hunted = messages.some((m) => m.parts.some((p) => isToolUIPart(p) && getToolName(p) === "score_changes"));
  const pool = hunted ? FOLLOW_UPS : [{ q: STARTERS[0].q, Icon: STARTERS[0].Icon }, ...FOLLOW_UPS.slice(0, 2)];
  const next = pool.filter((f) => !asked.has(f.q.toLowerCase())).slice(0, 3);
  if (!next.length) return null;
  return (
    <div className="space-y-1.5">
      <div className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-white/25">Ask next</div>
      <div className="flex flex-wrap gap-1.5">
        {next.map(({ q, Icon }) => (
          <button
            key={q}
            onClick={() => onPick(q)}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.04] px-2.5 py-1 text-left text-[11.5px] text-white/65 ring-1 ring-inset ring-white/[0.06] transition hover:bg-white/[0.08] hover:text-white"
          >
            <Icon className="size-3 shrink-0 text-white/40" />
            {q}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Rudolph's face; a festive ring spins around it while he's answering. */
function Avatar({ live }: { live?: boolean }) {
  return (
    <span className="relative grid size-5 shrink-0 place-items-center">
      {live && (
        <span className="absolute -inset-[2.5px] animate-spin rounded-full bg-[conic-gradient(from_0deg,#ff4d4d,#f5c542,#2fb36b,#ff4d4d)] [animation-duration:2s]" />
      )}
      <span className="relative rounded-full ring-[1.5px] ring-[#0b0d15]">
        <BrandMark size={20} />
      </span>
    </span>
  );
}

function UserBubble({ text }: { text: string }) {
  return (
    <div className="flex justify-end">
      <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-white/[0.09] px-3.5 py-2 text-[13px] leading-relaxed text-white/90">
        {text}
      </div>
    </div>
  );
}

function AssistantTurn({ message, model, live }: { message: UIMessage; model: string; live: boolean }) {
  const calls: ToolCall[] = message.parts.filter(isToolUIPart).map((p) => ({
    id: p.toolCallId,
    name: getToolName(p),
    state: p.state,
    input: p.input,
    output: p.output,
    error: p.errorText,
  }));
  // Grok narrates between tool steps; that goes above the trace as muted notes, the rest is the answer.
  const lastTool = message.parts.findLastIndex(isToolUIPart);
  const chunks = (from: number, to: number) =>
    message.parts
      .slice(from, to)
      .flatMap((p) => (p.type === "text" && p.text.trim() ? [p.text.trim()] : []));
  const notes = lastTool < 0 ? [] : chunks(0, lastTool);
  const text = chunks(lastTool + 1, message.parts.length).join("\n\n");
  const reasoning = message.parts
    .flatMap((p) => (p.type === "reasoning" && p.text.trim() ? [p.text.trim()] : []))
    .join("\n\n");
  // Mounted mid-stream → animate from zero. Restored/finished messages render in full.
  const [animate] = useState(live);
  const { visible, typing } = useTypewriter(text, animate);
  const elapsed = useElapsed(live);
  const running = calls.find((c) => c.state !== "output-available" && c.state !== "output-error");

  // One plain status line so it's always clear what Rudolph is doing right now.
  const status = !live
    ? elapsed !== null
      ? `Done in ${elapsed.toFixed(1)}s`
      : null
    : running
      ? `${META[running.name]?.source ?? "Tool"}: ${(META[running.name]?.label ?? running.name).toLowerCase()}…`
      : text
        ? "Writing answer…"
        : calls.length
          ? "Reading the results…"
          : "Thinking…";

  return (
    <div className="group space-y-2.5">
      <div className="flex items-center gap-2 text-[11px] text-white/35">
        <Avatar live={live} />
        <span className="text-[12px] font-medium text-white/80">Rudolph</span>
        <span>·</span>
        <span>{model}</span>
        {status && (
          <span className={cn("ml-auto inline-flex items-center gap-1.5 tabular-nums", live ? "text-white/55" : "text-white/30")}>
            {live && <span className="size-1.5 animate-pulse rounded-full bg-grinch" />}
            {status}
            {live && elapsed !== null && <span className="text-white/30">{elapsed.toFixed(0)}s</span>}
          </span>
        )}
      </div>
      {reasoning && <Reasoning text={reasoning} live={live && !text && !running} />}
      {notes.length > 0 && (
        <div className="space-y-1 border-l border-white/[0.08] pl-3 text-[12px] leading-relaxed text-white/40">
          {notes.map((n, i) => (
            <p key={i} className="whitespace-pre-wrap">
              {n}
            </p>
          ))}
        </div>
      )}
      {calls.length > 0 && <ToolSteps calls={calls} />}
      {live && !text && !running && !reasoning && <Dots label={calls.length ? "Putting the evidence together" : "Thinking"} />}
      {visible && <Answer text={visible} typing={typing || live} />}
      {text && !live && !typing && (
        <div className="flex opacity-0 transition group-hover:opacity-100">
          <CopyButton text={text} />
        </div>
      )}
    </div>
  );
}

/** Seconds since this turn started streaming; frozen when it ends. null for turns that were never live here. */
function useElapsed(live: boolean) {
  const [start] = useState(() => (live ? Date.now() : null));
  const [now, setNow] = useState(start);
  useEffect(() => {
    if (start === null) return;
    if (!live) {
      const id = requestAnimationFrame(() => setNow(Date.now()));
      return () => cancelAnimationFrame(id);
    }
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, [live, start]);
  return start === null || now === null ? null : (now - start) / 1000;
}

/** Model's reasoning, streamed while it thinks, folded to one line after. */
function Reasoning({ text, live }: { text: string; live: boolean }) {
  const [pinned, setPinned] = useState<boolean | null>(null);
  const open = pinned ?? live;
  return (
    <div className="text-[12px]">
      <button onClick={() => setPinned(!open)} className="inline-flex items-center gap-1.5 text-white/40 transition hover:text-white/70">
        <Sparkles className={cn("size-3", live && "animate-pulse text-grinch")} />
        {live ? "Thinking" : "Show reasoning"}
        <ChevronDown className={cn("size-3 transition", open && "rotate-180")} />
      </button>
      {open && (
        <p className="mt-1.5 max-h-40 overflow-y-auto whitespace-pre-wrap border-l border-white/[0.08] pl-3 leading-relaxed text-white/40">{text}</p>
      )}
    </div>
  );
}

function Dots({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-2 text-[12.5px] text-white/45">
      <span className="flex gap-1">
        {[0, 1, 2].map((i) => (
          <span key={i} className="size-1.5 animate-bounce rounded-full bg-grinch/70" style={{ animationDelay: `${i * 120}ms` }} />
        ))}
      </span>
      {label}…
    </div>
  );
}

/** Before the first byte arrives. */
function Pending({ model }: { model: string }) {
  const elapsed = useElapsed(true);
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-[11px] text-white/35">
        <Avatar live />
        <span className="text-[12px] font-medium text-white/80">Rudolph</span>
        <span>·</span>
        <span>{model}</span>
        <span className="ml-auto tabular-nums text-white/30">{elapsed?.toFixed(0)}s</span>
      </div>
      <Dots label={`Asking ${model}`} />
    </div>
  );
}

function Composer({
  value,
  onChange,
  onSend,
  onStop,
  busy,
}: {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  onStop: () => void;
  busy: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  // Auto-grow up to ~8 lines.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 176)}px`;
  }, [value]);

  return (
    <form
      className="px-3 pb-3 pt-2"
      onSubmit={(e) => {
        e.preventDefault();
        onSend();
      }}
    >
      <div className="rounded-2xl bg-white/[0.05] ring-1 ring-inset ring-white/[0.07] transition focus-within:bg-white/[0.065] focus-within:ring-white/15">
        <textarea
          ref={ref}
          rows={1}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              onSend();
            }
          }}
          placeholder="Ask Rudolph about the incident…"
          className="block max-h-44 w-full resize-none bg-transparent px-3.5 pt-3 pb-1 text-[13px] leading-relaxed text-white outline-none placeholder:text-white/30"
        />
        <div className="flex items-center gap-2 px-2 pb-2">
          <ModelPicker disabled={busy} />
          <span className="text-[10.5px] text-white/20">
            <kbd className="font-sans">↵</kbd> send · <kbd className="font-sans">⇧↵</kbd> new line
          </span>
          {busy ? (
            <button type="button" onClick={onStop} className="ml-auto grid size-7 place-items-center rounded-lg bg-white/10 text-white/80 transition hover:bg-white/15" aria-label="Stop">
              <Square className="size-3 fill-current" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!value.trim()}
              className={cn("ml-auto grid size-7 place-items-center rounded-lg bg-white text-black transition disabled:bg-white/10 disabled:text-white/35")}
              aria-label="Send"
            >
              <ArrowUp className="size-3.5" />
            </button>
          )}
        </div>
      </div>
    </form>
  );
}

const textOf = (m: UIMessage) => m.parts.map((p) => (p.type === "text" ? p.text : "")).join("");

/**
 * Tool results drive the server incident (the store mirrors it): the first incident read during a
 * calm phase starts the storm, a root_cause verdict marks it found. Each tool call acts once.
 */
function syncStore(m: UIMessage, s: ReturnType<typeof useScenario.getState>, done: Set<string>) {
  // The guided demo drives the story itself (through the same server actions); don't double-fire.
  if (s.demo.running) return;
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
