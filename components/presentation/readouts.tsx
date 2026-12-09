"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { elapsed, fmt, isPristine, isRunning, LIMIT_MS, spentOn, WARN_MS, type Clock } from "./clock";
import { LED } from "./parts";
import { cueFor, plannedStart } from "./run";
import { chapterLabel, slides } from "./slides";

/* The presenter's readouts, shared by the notes overlay on the stage (N) and the presenter window
   (P), both on the app's charcoal. Sizes inside are in em, so each place sets one font size and
   the rest follows. Labels are mono, like the app's own. */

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

/* A quiet mono label, as the app writes them. */
export function Label({ className, children }: { className?: string; children: ReactNode }) {
  return <p className={cn("font-mono text-[0.62em] uppercase tracking-[0.14em] text-white/40", className)}>{children}</p>;
}

/* White with time to spare, gold in the last 15 seconds, cranberry once over two minutes. */
const totalTone = (ms: number) => (ms > LIMIT_MS ? "text-alert" : ms > LIMIT_MS - WARN_MS ? "text-gold" : "text-white");

/* The two-minute clock: 0:00 up to 2:00. Dim while stopped. */
export function PitchClock({ t, className }: { t: Timing; className?: string }) {
  return (
    <p className={cn("font-mono font-medium leading-none whitespace-nowrap tabular-nums tracking-[-0.05em]", className)}>
      <span className={cn("transition-colors duration-500", t.running ? totalTone(t.total) : "text-white/35")}>{fmt(t.total)}</span>
      <span className="text-[0.34em] tracking-normal text-white/30"> / {fmt(LIMIT_MS)}</span>
    </p>
  );
}

/* What the clock is doing, in words, under it. */
export function ClockState({ t, className }: { t: Timing; className?: string }) {
  let text: ReactNode;
  if (t.pristine) text = <span className="text-white/45">Starts off the cover, or with T</span>;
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
        <Label className="text-[0.75em]">This slide</Label>
        <span className="font-mono tabular-nums">
          <span className={{ alert: "text-alert", gold: "text-gold", white: "text-white" }[tone]}>{fmt(t.slide)}</span>
          <span className="text-white/30"> / {fmt(t.budget)}</span>
        </span>
      </div>
      <div className="mt-[0.5em] h-[0.16em] overflow-hidden rounded-full bg-white/[0.08]">
        <div
          className={cn("h-full rounded-full transition-[width] duration-200 ease-linear", { alert: "bg-alert", gold: "bg-gold", white: "bg-white/70" }[tone])}
          style={{ width: `${Math.min(1, t.slide / Math.max(1, t.budget)) * 100}%` }}
        />
      </div>
    </div>
  );
}

/* The plan as one bar: a segment per slide, as wide as its seconds, in its state's colour, over
   the two minutes. The thin line is the clock, so a line past the lit segment means running late.
   Segments can be pressed. */
export function PlanBar({ index, t, onPick, numbered, className }: { index: number; t: Timing; onPick?: (i: number) => void; numbered?: boolean; className?: string }) {
  const span = Math.max(LIMIT_MS, plannedStart(slides.length));
  const head = Math.min(1, t.total / span);
  return (
    <div className={className}>
      <div className="relative">
        <ol className="flex gap-[0.2em]" style={{ width: `${(plannedStart(slides.length) / span) * 100}%` }}>
          {slides.map((s, i) => {
            const color = LED[s.state ?? "calm"];
            const opacity = i === index ? 1 : i < index ? 0.42 : 0.14;
            return (
              <li key={s.id} className="min-w-0" style={{ flexGrow: s.seconds, flexBasis: 0 }}>
                <button
                  type="button"
                  disabled={!onPick}
                  onClick={() => onPick?.(i)}
                  title={`${i + 1}. ${s.title} (${s.seconds}s)`}
                  className="group block w-full py-[0.35em] text-left outline-none disabled:cursor-default"
                >
                  <span
                    className={cn("block h-[0.26em] rounded-full transition-[opacity,box-shadow] duration-300", onPick && i !== index && "group-hover:opacity-70! group-focus-visible:opacity-70!")}
                    style={{ background: color, opacity, boxShadow: i === index ? `0 0 0.6em ${color}88` : undefined }}
                  />
                  {numbered && (
                    <span className={cn("mt-[0.25em] flex items-center gap-[0.3em] truncate font-mono text-[0.6em] tabular-nums", i === index ? "text-white" : "text-white/30")}>
                      {String(i + 1).padStart(2, "0")}
                      {s.live && <span className="text-alert">live</span>}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ol>
        {!t.pristine && (
          <span
            aria-hidden
            className={cn("pointer-events-none absolute top-[0.05em] h-[0.9em] w-[0.1em] -translate-x-1/2 rounded-full", t.total > LIMIT_MS ? "bg-alert" : "bg-white")}
            style={{ left: `${head * 100}%` }}
          />
        )}
      </div>
    </div>
  );
}

/* On a live slide: what to press in the app, by the red live dot. */
export function LiveCue({ index, className }: { index: number; className?: string }) {
  const cue = cueFor(index);
  if (!cue) return null;
  return (
    <p className={cn("flex items-center gap-[0.5em] leading-tight", className)}>
      <span aria-hidden className="size-[0.42em] shrink-0 animate-[deck-led_1.6s_ease-in-out_infinite] rounded-full bg-alert shadow-[0_0_0.6em_rgba(242,85,90,0.7)]" />
      <span className="font-semibold tracking-[-0.01em] text-white">{cue}</span>
    </p>
  );
}

/* Where the next press goes: a step on this slide, or the next slide. `inline` puts it on one
   line. */
export function NextUp({ index, step, inline, className }: { index: number; step: number; inline?: boolean; className?: string }) {
  const steps = slides[index].steps ?? 1;
  const after = slides[index + 1];
  const moreHere = step < steps - 1;
  const what = moreHere ? `Step ${step + 2} of ${steps}, this slide` : after ? after.title : "End of the pitch";
  const then = after && (moreHere ? `Then ${after.title}` : after.live ? "Live, in the app" : chapterLabel[after.chapter]);
  return (
    <div className={cn(inline && "flex min-w-0 items-baseline gap-[0.7em]", className)}>
      <Label className="shrink-0">Next</Label>
      <p className={cn("leading-tight font-medium tracking-[-0.01em] text-white/85", inline ? "truncate" : "mt-[0.3em]")}>{what}</p>
      {then && <p className={cn("truncate text-[0.62em] text-white/35", !inline && "mt-[0.3em]")}>{then}</p>}
    </div>
  );
}

/* The steps of a slide as small LEDs, the ones shown lit. Nothing for a one-step slide. */
export function StepDots({ index, step, className }: { index: number; step: number; className?: string }) {
  const steps = slides[index].steps ?? 1;
  if (steps < 2) return null;
  const color = LED[slides[index].state ?? "calm"];
  return (
    <span aria-label={`Step ${step + 1} of ${steps}`} className={cn("inline-flex items-center gap-[0.4em]", className)}>
      {Array.from({ length: steps }, (_, i) => (
        <span key={i} className="size-[0.36em] rounded-full" style={i <= step ? { background: color, boxShadow: `0 0 0.5em ${color}88` } : { background: "rgba(255,255,255,0.15)" }} />
      ))}
    </span>
  );
}
