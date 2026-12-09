"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { elapsed, fmt, isPristine, isRunning, LIMIT_MS, spentOn, WARN_MS, type Clock } from "./clock";
import { plannedStart } from "./run";
import { chapterLabel, slides } from "./slides";

/* The presenter's readouts, shared by the notes overlay on the stage (N) and the presenter window
   (P). Sizes inside are in em, so each place sets one font size and the rest follows. */

export type Timing = {
  /* Pitch time run. */
  total: number;
  /* Time on this slide, and what it was given. */
  slide: number;
  budget: number;
  /* How far behind the plan (negative: ahead). The plan is each slide's seconds, end to end. */
  pace: number;
  running: boolean;
  pristine: boolean;
};

export function timing(clock: Clock, index: number, now: number): Timing {
  const s = slides[index];
  const total = elapsed(clock, now);
  const slide = spentOn(clock, s.id, now);
  const budget = s.seconds * 1000;
  return {
    total,
    slide,
    budget,
    /* Arriving late counts, and so does staying past the slide's budget. */
    pace: total - (plannedStart(index) + Math.min(slide, budget)),
    running: isRunning(clock),
    pristine: isPristine(clock),
  };
}

/* White with time to spare, gold in the last 15 seconds, cranberry once over two minutes. */
const totalTone = (ms: number) => (ms > LIMIT_MS ? "text-alert" : ms > LIMIT_MS - WARN_MS ? "text-gold" : "text-white");

/* The two-minute clock: 0:00 up to 2:00. Dim while stopped. */
export function PitchClock({ t, className }: { t: Timing; className?: string }) {
  return (
    <p className={cn("font-mono font-medium leading-none tabular-nums tracking-[-0.04em]", className)}>
      <span className={t.running ? totalTone(t.total) : "text-white/40"}>{fmt(t.total)}</span>
      <span className="text-[0.4em] tracking-normal text-white/30"> / {fmt(LIMIT_MS)}</span>
    </p>
  );
}

/* What the clock is doing, in words, under it. */
export function ClockState({ t, className }: { t: Timing; className?: string }) {
  let text: ReactNode;
  if (t.pristine) text = <span className="text-white/45">Starts when you leave the cover, or press T</span>;
  else if (!t.running) text = <span className="text-gold">Paused · T to go on</span>;
  else {
    const s = Math.round(t.pace / 1000);
    if (Math.abs(s) < 2) text = <span className="text-ok">On pace</span>;
    else if (s > 0) text = <span className={s >= 8 ? "text-alert" : "text-gold"}>{s}s behind</span>;
    else text = <span className="text-ok">{-s}s ahead</span>;
  }
  return <p className={cn("leading-snug", className)}>{text}</p>;
}

/* This slide's time against its budget, with a bar that fills as it is used. */
export function SlideBudget({ t, className }: { t: Timing; className?: string }) {
  const over = t.slide > t.budget;
  const near = !over && t.budget - t.slide < 3000 && t.slide > 0;
  const tone = over ? "alert" : near ? "gold" : "white";
  return (
    <div className={className}>
      <div className="flex items-baseline justify-between gap-[1em]">
        <span className="text-white/45">This slide</span>
        <span className="font-mono tabular-nums">
          <span className={{ alert: "text-alert", gold: "text-gold", white: "text-white" }[tone]}>{fmt(t.slide)}</span>
          <span className="text-white/35"> / {fmt(t.budget)}</span>
        </span>
      </div>
      <div className="mt-[0.45em] h-[0.22em] overflow-hidden rounded-full bg-white/10">
        <div
          className={cn("h-full rounded-full transition-[width] duration-200 ease-linear", { alert: "bg-alert", gold: "bg-gold", white: "bg-white/75" }[tone])}
          style={{ width: `${Math.min(1, t.slide / Math.max(1, t.budget)) * 100}%` }}
        />
      </div>
    </div>
  );
}

/* The plan as one bar: a segment per slide, as wide as its seconds, over the two minutes. The line
   is the clock, so a line past the lit segment means running late. Segments can be pressed. */
export function PlanBar({ index, t, onPick, numbered, className }: { index: number; t: Timing; onPick?: (i: number) => void; numbered?: boolean; className?: string }) {
  const span = Math.max(LIMIT_MS, plannedStart(slides.length));
  const head = Math.min(1, t.total / span);
  return (
    <div className={cn("relative", className)}>
      <ol className="flex gap-[0.2em]" style={{ width: `${(plannedStart(slides.length) / span) * 100}%` }}>
        {slides.map((s, i) => (
          <li key={s.id} className="min-w-0" style={{ flexGrow: s.seconds, flexBasis: 0 }}>
            <button
              type="button"
              disabled={!onPick}
              onClick={() => onPick?.(i)}
              title={`${i + 1}. ${s.title} (${s.seconds}s)`}
              className="group block w-full py-[0.35em] text-left outline-none disabled:cursor-default"
            >
              <span
                className={cn(
                  "block h-[0.3em] rounded-full transition-colors duration-300",
                  i === index ? "bg-white" : i < index ? "bg-white/35" : "bg-white/12",
                  onPick && i !== index && "group-hover:bg-white/55 group-focus-visible:bg-white/55",
                )}
              />
              {numbered && <span className={cn("mt-[0.35em] block truncate font-mono text-[0.55em]", i === index ? "text-white" : "text-white/35")}>{i + 1}</span>}
            </button>
          </li>
        ))}
      </ol>
      {!t.pristine && (
        <span
          aria-hidden
          className={cn("pointer-events-none absolute top-0 h-[1em] w-[0.12em] -translate-x-1/2 rounded-full", t.total > LIMIT_MS ? "bg-alert" : t.total > LIMIT_MS - WARN_MS ? "bg-gold" : "bg-gold/90")}
          style={{ left: `${head * 100}%` }}
        />
      )}
    </div>
  );
}

/* Where the next press goes: a step on this slide, or the next slide. */
export function NextUp({ index, step, className }: { index: number; step: number; className?: string }) {
  const steps = slides[index].steps ?? 1;
  const after = slides[index + 1];
  const moreHere = step < steps - 1;
  return (
    <div className={className}>
      <p className="font-mono text-[0.6em] uppercase tracking-[0.2em] text-white/40">Next</p>
      <p className="mt-[0.3em] leading-tight text-white/85">{moreHere ? `Step ${step + 2} of ${steps}, this slide` : after ? after.title : "End of the pitch"}</p>
      {after && <p className="mt-[0.2em] truncate text-[0.7em] text-white/40">{moreHere ? `Then ${after.title}` : chapterLabel[after.chapter]}</p>}
    </div>
  );
}

/* The steps of a slide as dots, the one on show lit. Nothing for a one-step slide. */
export function StepDots({ index, step, className }: { index: number; step: number; className?: string }) {
  const steps = slides[index].steps ?? 1;
  if (steps < 2) return null;
  return (
    <span aria-label={`Step ${step + 1} of ${steps}`} className={cn("inline-flex items-center gap-[0.4em]", className)}>
      {Array.from({ length: steps }, (_, i) => (
        <span key={i} className={cn("size-[0.45em] rounded-full", i <= step ? "bg-white/80" : "bg-white/20")} />
      ))}
    </span>
  );
}
