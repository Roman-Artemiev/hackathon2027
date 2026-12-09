"use client";

import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { Tone } from "./types";

/* What every slide is made of, so the deck reads as one hand. The stage is 1920x1080 in its own
   pixels. The bar takes the top 88px and the foot the bottom 72px; a slide's content sits 120px
   in from each side, from 128px down to 104px above the bottom: a box 1680 wide, 848 tall.

   Palette (app/globals.css): background #0a0a0b, foreground #ededee, alert (cranberry) #f2555a,
   ok (evergreen) #3ecf7e, gold #f2c14e, grinch (lime) #a3e635, surface #111113, surface-2 #18181b.
   Tailwind classes: text-alert, bg-ok/10, text-gold, text-grinch, bg-surface, bg-surface-2. */
export const STAGE = { w: 1920, h: 1080 } as const;

/* What the stage sits on, to the window's edges. */
export const GROUND: Record<Tone, string> = { night: "#0a0a0b", storm: "#0d0809", pine: "#07100b" };

const GLOW: Record<Tone, string | undefined> = {
  night: undefined,
  storm: "radial-gradient(1200px 700px at 78% 30%, rgba(242,85,90,0.16), transparent 65%)",
  pine: "radial-gradient(1200px 700px at 22% 70%, rgba(62,207,126,0.14), transparent 65%)",
};

/* One slide: the whole stage. Children are laid out in the content box (flex column). */
export function Slide({ tone = "night", className, children }: { tone?: Tone; className?: string; children: ReactNode }) {
  return (
    <div className="absolute inset-0 text-foreground" style={{ background: GLOW[tone] }}>
      <div className={cn("absolute inset-x-[120px] top-[128px] bottom-[104px] flex flex-col", className)}>{children}</div>
    </div>
  );
}

/* Rise and fade on arrival. Stagger with `delay` (ms). Replays every time the slide (or the
   keyed parent) mounts. */
export function In({ delay = 0, className, style, children }: { delay?: number; className?: string; style?: CSSProperties; children: ReactNode }) {
  return (
    <div className={cn("animate-[deck-rise_700ms_cubic-bezier(.2,.8,.2,1)_both]", className)} style={{ animationDelay: `${delay}ms`, ...style }}>
      {children}
    </div>
  );
}

/* The quiet line over a headline: mono, uppercase, tracked. Optional coloured dot. */
export function Eyebrow({ dot, className, children }: { dot?: "alert" | "ok" | "gold" | "grinch"; className?: string; children: ReactNode }) {
  return (
    <p className={cn("flex items-center gap-3 font-mono text-[18px] uppercase tracking-[0.22em] text-white/50", className)}>
      {dot && <span aria-hidden className={cn("size-2.5 rounded-full", { alert: "bg-alert", ok: "bg-ok", gold: "bg-gold", grinch: "bg-grinch" }[dot])} />}
      {children}
    </p>
  );
}

/* A slide's headline. One or two lines. */
export function Title({ className, children }: { className?: string; children: ReactNode }) {
  return <h2 className={cn("text-[84px] font-semibold leading-[1.02] tracking-[-0.035em] text-balance text-white", className)}>{children}</h2>;
}

/* The line under a headline. */
export function Lede({ className, children }: { className?: string; children: ReactNode }) {
  return <p className={cn("text-[30px] leading-[1.4] text-pretty text-white/60", className)}>{children}</p>;
}

/* A glass card in the app's own style. */
export function Card({ className, style, children }: { className?: string; style?: CSSProperties; children: ReactNode }) {
  return (
    <div
      className={cn("rounded-[28px] border border-white/10 bg-[#111113]/90 shadow-[0_40px_100px_-30px_rgba(0,0,0,0.9)]", className)}
      style={style}
    >
      {children}
    </div>
  );
}
