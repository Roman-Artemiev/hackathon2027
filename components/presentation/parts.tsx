"use client";

import Image from "next/image";
import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { LedState, Tone } from "./types";

/* The Rudolph deck's own language. Calm and spacious (one idea per slide, a lot of dark air),
   built from the product itself, not borrowed from another deck:

   - Ground: the app's charcoal, flat. The deck and the live app are one surface.
   - Type: Geist only. Headlines big, semibold and tight; a second line in a dimmer white.
   - The red nose: a statement headline ends on a red dot instead of a full stop (<Nose />).
   - Timestamps: each slide's label is a line from the Christmas Eve incident log in Geist Mono,
     "24 Dec · 02:58 · Prague-1", led by one LED in the slide's state colour (<Stamp />).
   - The garland: the app's rack LEDs (gold calm, red storm, lime Grinch, green after the fix). The
     shell draws it as the deck's progress; slides use single LEDs (<Led />) as bullets and markers.
   - Glass: the app's own panels, a hairline and a faint lift, never white cards (<Glass />).
   - Data in mono: hostnames, IDs, times, tool names.
   - Colour by state only, one accent per slide: gold calm, cranberry storm, lime the Grinch
     (SW-14, nothing else), evergreen fixed.

   The stage is 1920x1080. The shell's bar takes the top 76px and its foot (with the garland) the
   bottom 64px; a slide's content sits 112px in from each side, from 128px down to 104px above the
   bottom: a box 1696 wide and 848 tall. */
export const STAGE = { w: 1920, h: 1080 } as const;

/* The app's palette (app/globals.css). */
export const C = {
  ground: "#0a0a0b",
  ink: "#ededee",
  gold: "#f2c14e",
  red: "#f2555a",
  grinch: "#a3e635",
  green: "#3ecf7e",
} as const;

export const LED: Record<LedState, string> = { calm: C.gold, storm: C.red, hunt: C.red, found: C.grinch, fixed: C.green };

/* What the stage sits on, to the window's edges. pine is the same charcoal with a little
   evergreen in it, for the ending. */
export const GROUND: Record<Tone, string> = { dark: C.ground, pine: "#08100c", paper: "#f3f2ee" };

/* One slide: the whole stage. Children sit in the content box (a flex column). Transparent: the
   shell paints the ground and the living backdrop (backdrop.tsx: the night data center whose rack
   LEDs follow SlideDef.state) behind every slide, so slides never paint a background of their own. */
export function Slide({ tone = "dark", className, style, children }: { tone?: Tone; className?: string; style?: CSSProperties; children: ReactNode }) {
  return (
    <div className={cn("absolute inset-0", tone === "paper" ? "text-[#161616]" : "text-[#ededee]")}>
      <div className={cn("absolute inset-x-[112px] top-[128px] bottom-[104px] flex flex-col", className)} style={style}>
        {children}
      </div>
    </div>
  );
}

/* Rise and fade on arrival. Stagger with `delay` (ms). Replays each time the slide (or a keyed
   parent) mounts. */
export function In({ delay = 0, className, style, children }: { delay?: number; className?: string; style?: CSSProperties; children: ReactNode }) {
  return (
    <div className={cn("animate-[deck-rise_560ms_cubic-bezier(.2,.8,.2,1)_both]", className)} style={{ animationDelay: `${delay}ms`, ...style }}>
      {children}
    </div>
  );
}

/* One rack LED. `pulse` breathes it slowly. */
export function Led({ state = "calm", size = 10, pulse = false, className }: { state?: LedState; size?: number; pulse?: boolean; className?: string }) {
  const color = LED[state];
  return (
    <span
      aria-hidden
      className={cn("inline-block shrink-0 rounded-full", pulse && "animate-[deck-led_2.4s_ease-in-out_infinite]", className)}
      style={{ width: size, height: size, background: color, boxShadow: `0 0 ${size * 1.4}px ${color}66` }}
    />
  );
}

/* The slide's label: a line from the incident log, in mono, led by an LED in the slide's state.
   "24 Dec · 02:58 · Prague-1". */
export function Stamp({ state = "calm", className, children }: { state?: LedState; className?: string; children: ReactNode }) {
  return (
    <p className={cn("flex items-center gap-3.5 font-mono text-[20px] leading-7 text-white/45", className)}>
      <Led state={state} size={9} />
      {children}
    </p>
  );
}

/* A headline. Two-tone: wrap the second part in <Dim>. `size`: "md" 88px for most slides, "big"
   128px for a statement. */
export function Title({ size = "md", className, children }: { size?: "md" | "big"; className?: string; children: ReactNode }) {
  return (
    <h2
      className={cn(
        "font-semibold text-balance text-white",
        size === "big" ? "text-[128px] leading-[0.94] tracking-[-0.05em]" : "text-[88px] leading-[0.98] tracking-[-0.045em]",
        className,
      )}
    >
      {children}
    </h2>
  );
}

/* The dimmer half of a two-tone headline. */
export function Dim({ children }: { children: ReactNode }) {
  return <span className="text-white/38">{children}</span>;
}

/* The red nose: the full stop of a statement headline, as Rudolph's red dot. Sized to the type. */
export function Nose({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("ml-[0.04em] inline-block size-[0.2em] rounded-full align-baseline", className)}
      style={{ background: C.red, boxShadow: `0 0 0.3em ${C.red}88` }}
    />
  );
}

/* The line under a headline. */
export function Lede({ className, children }: { className?: string; children: ReactNode }) {
  return <p className={cn("max-w-[880px] text-[30px] leading-[1.42] text-pretty text-white/55", className)}>{children}</p>;
}

/* The app's glass panel: a hairline, a faint lift, a light top edge. */
export function Glass({ className, style, children }: { className?: string; style?: CSSProperties; children: ReactNode }) {
  return (
    <div
      className={cn("rounded-[20px] border border-white/[0.08] bg-white/[0.03] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]", className)}
      style={style}
    >
      {children}
    </div>
  );
}

/* A few short lines, each led by an LED. */
export function Bullets({ lines, state = "calm", className }: { lines: ReactNode[]; state?: LedState; className?: string }) {
  return (
    <ul className={cn("grid gap-4", className)}>
      {lines.map((line, i) => (
        <li key={i} className="flex items-baseline gap-4 text-[26px] leading-[1.4] text-white/80">
          <Led state={state} size={8} className="relative -top-[3px]" />
          {line}
        </li>
      ))}
    </ul>
  );
}

/* A mono tag: a hostname, a tool, an ID. */
export function Tag({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <span className={cn("inline-flex items-center gap-2 rounded-md border border-white/10 bg-white/[0.04] px-2.5 py-1 font-mono text-[18px] leading-6 text-white/75", className)}>
      {children}
    </span>
  );
}

/* Rudolph's face, square with 10px corners (never a circle). Corners grow with size so a big mark
   keeps the same shape as the small one: 10px up to 48px, then size / 4.8. */
export function Mark({ size, className, preload }: { size: number; className?: string; preload?: boolean }) {
  const radius = Math.max(10, Math.round(size / 4.8));
  return (
    <Image
      src="/brand/rudolph.png"
      alt="Rudolph"
      width={size * 2}
      height={size * 2}
      preload={preload}
      className={cn("shrink-0 object-cover", className)}
      style={{ width: size, height: size, borderRadius: radius }}
    />
  );
}
