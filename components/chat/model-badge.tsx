"use client";

import { useEffect, useRef, useState } from "react";
import { create } from "zustand";
import { Check, ChevronDown } from "@/components/icons";
import { DEFAULT_MODEL, MODELS, isModelId, modelLabel, type ModelId } from "@/lib/agent/models";
import { cn } from "@/lib/utils";

type Health = { xai: "live" | "replay"; model: string; paused?: boolean };

let cached: Promise<Health | null> | null = null;
const loadHealth = () =>
  (cached ??= fetch("/api/health")
    .then((r) => (r.ok ? (r.json() as Promise<Health>) : null))
    .catch(() => null));

export function useHealth() {
  const [h, setH] = useState<Health | null>(null);
  useEffect(() => {
    let on = true;
    loadHealth().then((v) => on && setH(v));
    return () => {
      on = false;
    };
  }, []);
  return h;
}

const KEY = "rudolph.model";
const saved = (): ModelId => {
  try {
    const v = typeof window !== "undefined" ? localStorage.getItem(KEY) : null;
    return isModelId(v) ? v : DEFAULT_MODEL;
  } catch {
    return DEFAULT_MODEL;
  }
};

/** The model the chat sends with each request. Remembered per browser. */
export const useModel = create<{ model: ModelId; setModel: (m: ModelId) => void }>((set) => ({
  model: DEFAULT_MODEL,
  setModel: (model) => {
    try {
      localStorage.setItem(KEY, model);
    } catch {}
    set({ model });
  },
}));

/** Load the remembered choice after hydration (avoids SSR mismatch). */
export function useRestoreModel() {
  useEffect(() => {
    const m = saved();
    if (m !== useModel.getState().model) useModel.setState({ model: m });
  }, []);
}

/** What actually answers: the picked model, or replay when there is no xAI key. */
export function useActiveModel() {
  const model = useModel((s) => s.model);
  const h = useHealth();
  const replay = model === "replay" || h?.xai === "replay";
  return { id: model, label: replay ? "Replay" : modelLabel(model), replay, ready: !!h };
}

export function ModelBadge({ className }: { className?: string }) {
  const m = useActiveModel();
  return (
    <span
      title={m.replay ? "Replay: same tools and data, answer built by code" : "Live xAI Grok with tool calls"}
      className={cn("inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-white/[0.05] px-2 py-0.5 text-[11px] font-normal text-white/55", className)}
    >
      <XaiMark className="size-2.5 text-white/70" />
      {m.label}
      <span className={cn("size-1.5 rounded-full", !m.ready ? "bg-white/25" : m.replay ? "bg-orange-400" : "bg-ok")} />
    </span>
  );
}

/** Dropdown in the composer to switch models. Opens upward. */
export function ModelPicker({ disabled }: { disabled?: boolean }) {
  const { model, setModel } = useModel();
  const h = useHealth();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const noKey = h?.xai === "replay";

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11.5px] text-white/60 transition hover:bg-white/[0.06] hover:text-white/85 disabled:opacity-50"
      >
        <XaiMark className="size-2.5" />
        {noKey ? "Replay" : modelLabel(model)}
        <ChevronDown className={cn("size-3 transition", open && "rotate-180")} />
      </button>
      {open && (
        <div className="absolute bottom-full left-0 z-30 mb-1.5 w-60 rounded-xl border border-white/[0.08] bg-[#12141d]/98 p-1 shadow-2xl backdrop-blur-xl">
          {noKey && <p className="px-2.5 py-1.5 text-[11px] text-orange-300/80">No xAI key on the server, every model runs as replay.</p>}
          {MODELS.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setModel(m.id);
                setOpen(false);
              }}
              className={cn("flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left transition hover:bg-white/[0.06]", m.id === model && "bg-white/[0.04]")}
            >
              <span className="min-w-0 flex-1">
                <span className="block text-[12.5px] text-white/90">{m.label}</span>
                <span className="block text-[10.5px] text-white/40">{m.hint}</span>
              </span>
              {m.id === model && <Check className="size-3.5 text-grinch" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function XaiMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M3 3h4.2l13.8 18h-4.2L3 3Zm14.3 0H21l-6.5 8.5-1.9-2.4L17.3 3ZM3 21l6.6-8.6 1.9 2.4L7.2 21H3Z" />
    </svg>
  );
}
