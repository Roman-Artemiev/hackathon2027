"use client";

import { Check, ChevronDown, ChevronRight, GitCompareArrows, Loader2, Map, Siren, Sparkles, X } from "@/components/icons";
import { useState } from "react";
import { cn } from "@/lib/utils";

export type ToolCall = { id: string; name: string; state: string; input: unknown; output: unknown; error?: string };

export const META: Record<string, { source: string; label: string; Icon: typeof Siren }> = {
  bstack_incident: { source: "Better Stack", label: "Fetch incident", Icon: Siren },
  ipf_compare: { source: "IP Fabric", label: "Diff snapshots", Icon: GitCompareArrows },
  ipf_path: { source: "IP Fabric", label: "Path lookup", Icon: Map },
  score_changes: { source: "Scorer", label: "Score changes", Icon: Sparkles },
};

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" ? (v as Obj) : {});

/** Short human summary of a call's arguments. */
function args(c: ToolCall): string {
  const i = obj(c.input);
  if (c.name === "ipf_path") {
    const route = `${i.src ?? "?"} → ${i.dst ?? "?"}${i.port !== undefined ? `:${i.port}` : ""}`;
    return i.assumeRollback ? `${route} · if ${i.assumeRollback} rolled back` : route;
  }
  if (c.name === "ipf_compare") return `${i.before ?? "?"} → ${i.after ?? "?"}`;
  return Object.values(i).filter((v) => typeof v !== "object").join(", ");
}

/** One-line result so the trace reads without opening JSON. */
function result(c: ToolCall): { text: string; tone: "ok" | "bad" | "muted" } | null {
  if (c.state === "output-error") return { text: c.error ?? "failed", tone: "bad" };
  if (c.state !== "output-available") return null;
  const o = obj(c.output);
  switch (c.name) {
    case "bstack_incident":
      return typeof o.alert_count === "number" ? { text: `${o.alert_count} alerts`, tone: "muted" } : null;
    case "ipf_compare":
      return Array.isArray(o.data) ? { text: `${o.data.length} changes`, tone: "muted" } : null;
    case "score_changes": {
      const causes = Array.isArray(o.causes) ? (o.causes as Obj[]) : [];
      const root = causes.find((x) => x.verdict === "root_cause");
      return { text: root ? `root: ${root.hostname}` : `${causes.length} causes`, tone: root ? "ok" : "muted" };
    }
    case "ipf_path": {
      const blocked = obj(o.blockedAt).hostname;
      return o.status === "blocked" ? { text: `blocked at ${blocked ?? "?"}`, tone: "bad" } : { text: String(o.status ?? "ok"), tone: "ok" };
    }
  }
  return null;
}

/** The agent's tool calls as a step-by-step trace. Open while working, folds to a summary when done. */
export function ToolSteps({ calls }: { calls: ToolCall[] }) {
  const working = calls.some((c) => c.state !== "output-available" && c.state !== "output-error");
  const [pinned, setPinned] = useState<boolean | null>(null);
  const open = pinned ?? working;
  const done = calls.filter((c) => c.state === "output-available").length;

  return (
    <div className="rounded-xl border border-white/[0.06] bg-white/[0.02]">
      <button onClick={() => setPinned(!open)} className="flex w-full items-center gap-2 px-3 py-2 text-left text-[12px]">
        {working ? <Loader2 className="size-3.5 animate-spin text-white/50" /> : <Check className="size-3.5 text-ok" />}
        <span className="text-white/70">{working ? "Investigating" : "Investigated"}</span>
        <span className="text-white/35">
          {done}/{calls.length} tool calls
        </span>
        <ChevronDown className={cn("ml-auto size-3.5 text-white/35 transition", open && "rotate-180")} />
      </button>
      {open && (
        <ol className="relative space-y-0.5 px-1.5 pb-1.5">
          {calls.map((c, i) => (
            <Step key={c.id} call={c} last={i === calls.length - 1} />
          ))}
        </ol>
      )}
    </div>
  );
}

function Step({ call, last }: { call: ToolCall; last: boolean }) {
  const [open, setOpen] = useState(false);
  const meta = META[call.name] ?? { source: "Tool", label: call.name, Icon: Sparkles };
  const res = result(call);
  const running = call.state !== "output-available" && call.state !== "output-error";
  const a = args(call);

  return (
    <li className="relative">
      {!last && <span className="absolute left-[17px] top-7 bottom-0 w-px bg-white/[0.06]" />}
      <button onClick={() => setOpen((o) => !o)} className="flex w-full items-start gap-2.5 rounded-lg px-1.5 py-1.5 text-left transition hover:bg-white/[0.03]">
        <span
          className={cn(
            "relative z-10 mt-px grid size-[19px] shrink-0 place-items-center rounded-full ring-1 ring-inset",
            call.state === "output-error" ? "bg-alert/10 ring-alert/30" : running ? "bg-surface ring-white/15" : "bg-surface ring-ok/30",
          )}
        >
          {call.state === "output-error" ? (
            <X className="size-2.5 text-alert" />
          ) : running ? (
            <Loader2 className="size-2.5 animate-spin text-white/60" />
          ) : (
            <Check className="size-2.5 text-ok" />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-1.5 text-[12px]">
            <span className="inline-flex items-center gap-1 text-white/40">
              <meta.Icon className="size-3 text-white/35" />
              {meta.source}
            </span>
            <span className="text-white/80">{meta.label}</span>
            {res && (
              <span
                className={cn(
                  "ml-auto shrink-0 rounded-full px-1.5 py-px text-[10.5px]",
                  res.tone === "bad" ? "bg-alert/10 text-alert" : res.tone === "ok" ? "bg-ok/10 text-ok" : "bg-white/[0.05] text-white/55",
                )}
              >
                {res.text}
              </span>
            )}
          </span>
          {a && <span className="mt-0.5 block truncate font-mono text-[10.5px] text-white/35">{a}</span>}
        </span>
        <ChevronRight className={cn("mt-1 size-3 shrink-0 text-white/25 transition", open && "rotate-90")} />
      </button>
      {open && (
        <div className="mb-1 ml-8 mr-1.5 space-y-1.5">
          <Json label="input" value={call.input} />
          {call.state === "output-available" && <Json label="output" value={call.output} />}
          {call.error && <p className="font-mono text-[10.5px] text-alert/80">{call.error}</p>}
        </div>
      )}
    </li>
  );
}

function Json({ label, value }: { label: string; value: unknown }) {
  return (
    <div className="rounded-lg bg-black/35 px-2.5 py-2">
      <div className="mb-1 text-[9.5px] font-semibold uppercase tracking-[0.1em] text-white/30">{label}</div>
      <pre className="max-h-56 overflow-auto whitespace-pre-wrap break-all font-mono text-[10.5px] leading-[1.5] text-white/55">
        {JSON.stringify(value, null, 2)}
      </pre>
    </div>
  );
}
