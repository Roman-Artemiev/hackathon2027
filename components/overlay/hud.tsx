"use client";

import { Pause, Play } from "lucide-react";
import { useEffect, useState } from "react";
import { STEPS, stepIndex, useScenario } from "@/lib/store";
import { cn } from "@/lib/utils";
import { Panel } from "./panel";

const AUTOPLAY_MS = 6000;

/** Title + A/B/C/D step tabs. Space toggles autoplay, H hunts the Grinch, R rolls back, Esc resets. */
export function Hud() {
  const phase = useScenario((s) => s.phase);
  const goTo = useScenario((s) => s.goTo);
  const reset = useScenario((s) => s.reset);
  const [playing, setPlaying] = useState(false);
  const idx = stepIndex(phase);

  useEffect(() => {
    if (!playing) return;
    const id = setTimeout(() => {
      if (idx >= STEPS.length - 1) setPlaying(false);
      else goTo(STEPS[idx + 1].phase);
    }, idx < 0 ? 300 : AUTOPLAY_MS);
    return () => clearTimeout(id);
  }, [playing, idx, goTo]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest("input,textarea")) return;
      const k = e.key.toLowerCase();
      if (k === " ") {
        e.preventDefault();
        setPlaying((p) => !p);
      } else if (k === "h") goTo("found");
      else if (k === "r") goTo("rolledBack");
      else if (k === "escape") {
        setPlaying(false);
        reset();
      } else {
        const s = STEPS.find((x) => x.key.toLowerCase() === k);
        if (s) goTo(s.phase);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goTo, reset]);

  const sub =
    phase === "calm"
      ? [["10 racks", ""], ["3,881 devices", "text-sky-300"], ["347 stores", ""], ["all green", "text-ok"]]
      : phase === "rolledBack"
        ? [["10 racks", ""], ["0 alerts", "text-ok"], ["MTTR 11 min", "text-ok"], ["Christmas saved", "text-grinch"]]
        : [["10 racks", ""], ["500 alerts", "text-alert"], ["payments down", "text-orange-400"], ["change freeze on", "text-orange-300"]];

  return (
    <div className="pointer-events-none absolute left-6 top-6 space-y-4">
      <div>
        <h1 className="text-[34px] font-normal leading-none tracking-tight text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.8)]">Prague-1</h1>
        <div className="mt-2.5 flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.14em] text-white/55">
          {sub.map(([t, c], i) => (
            <span key={t} className="flex items-center gap-2">
              {i > 0 && <span className="text-white/25">•</span>}
              <span className={c}>{t}</span>
            </span>
          ))}
        </div>
      </div>

      <Panel className="flex items-center gap-1 p-1.5">
        <button
          onClick={() => setPlaying((p) => !p)}
          className="grid size-9 place-items-center rounded-lg text-white/70 transition hover:bg-white/[0.06] hover:text-white"
          aria-label={playing ? "Pause" : "Play"}
        >
          {playing ? <Pause className="size-3.5 fill-current" /> : <Play className="size-3.5 fill-current" />}
        </button>
        {STEPS.map((s, i) => (
          <button
            key={s.key}
            onClick={() => goTo(s.phase)}
            className={cn(
              "relative flex h-11 w-[118px] items-center gap-2.5 rounded-lg px-3 text-[14px] transition",
              i === idx ? "bg-white/[0.07] text-white" : "text-white/50 hover:bg-white/[0.04] hover:text-white/80",
            )}
          >
            <span
              className={cn(
                "grid size-[18px] place-items-center rounded border font-mono text-[10px]",
                i === idx ? "border-white bg-white text-black" : i < idx ? "border-ok/50 text-ok" : "border-white/20 text-white/45",
              )}
            >
              {s.key}
            </span>
            {s.label}
            <span className="absolute inset-x-3 bottom-1 h-[2px] overflow-hidden rounded bg-white/[0.06]">
              <span
                key={`${playing}-${idx}`}
                className={cn(
                  "block h-full rounded bg-white",
                  i < idx && "w-full bg-white/40",
                  i > idx && "w-0",
                  i === idx && (playing ? "animate-[grow_6s_linear_forwards]" : "w-1/3"),
                )}
              />
            </span>
          </button>
        ))}
      </Panel>
      <div className="pl-1 font-mono text-[10px] uppercase tracking-[0.18em] text-white/35">
        Click a rack · drag to orbit · <span className="text-white/65">H</span> hunt · <span className="text-white/65">R</span> roll back ·{" "}
        <span className="text-white/65">Space</span> play · <span className="text-white/65">Esc</span> reset
      </div>
    </div>
  );
}
