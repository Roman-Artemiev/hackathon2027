"use client";

import { ChevronRight, Loader2 } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

// Renders a Grok tool call as a terminal-style trace line: › ipf.compare(4821,4822)
const LABEL: Record<string, string> = {
  bstack_incident: "bstack.incident",
  ipf_compare: "ipf.compare",
  ipf_path: "ipf.path",
  score_changes: "score",
};

export function ToolTrace({
  name,
  state,
  input,
  output,
}: {
  name: string;
  state: string;
  input: unknown;
  output: unknown;
}) {
  const [open, setOpen] = useState(false);
  const done = state === "output-available";
  const failed = state === "output-error";
  const args = input && typeof input === "object" ? Object.values(input).join(",") : "";

  return (
    <div className="rounded-md border bg-card/60 font-mono text-xs">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-2 px-3 py-1.5 text-left"
      >
        <ChevronRight className={cn("size-3 text-muted-foreground transition-transform", open && "rotate-90")} />
        <span className="text-primary">›</span>
        <span>
          {LABEL[name] ?? name}({args})
        </span>
        <span className="ml-auto">
          {done ? (
            <span className="text-ok">ok</span>
          ) : failed ? (
            <span className="text-alert">error</span>
          ) : (
            <Loader2 className="size-3 animate-spin text-muted-foreground" />
          )}
        </span>
      </button>
      {open && (
        <pre className="max-h-64 overflow-auto border-t px-3 py-2 text-[11px] text-muted-foreground">
          {JSON.stringify(output ?? input, null, 2)}
        </pre>
      )}
    </div>
  );
}
