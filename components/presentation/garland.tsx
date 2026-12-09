"use client";

import { cn } from "@/lib/utils";
import { LED } from "./parts";
import { slides } from "./slides";

/* The garland: the deck's progress as a string of the app's rack LEDs, a few per slide. They are
   lit up to where the pitch is, each in its slide's state colour (gold calm, red storm, lime the
   Grinch, green fixed), so the story's colours run along the foot as it is told. The last lit one
   breathes; the rest of the string waits, dim. */

const PER_SLIDE = 4;

export function Garland({ index, step, light, className }: { index: number; step: number; light?: boolean; className?: string }) {
  const steps = slides[index].steps ?? 1;
  /* A slide with steps lights its LEDs as its steps go by. */
  const lit = index * PER_SLIDE + Math.max(1, Math.round(((step + 1) / steps) * PER_SLIDE));
  return (
    <div aria-hidden className={cn("relative flex items-center justify-between", className)}>
      <span className={cn("absolute inset-x-0 top-1/2 h-px -translate-y-1/2", light ? "bg-black/[0.08]" : "bg-white/[0.06]")} />
      {Array.from({ length: slides.length * PER_SLIDE }, (_, j) => {
        const color = LED[slides[Math.floor(j / PER_SLIDE)].state ?? "calm"];
        const on = j < lit;
        return (
          <span
            key={j}
            className={cn("relative size-[7px] rounded-full transition-[background-color,box-shadow] duration-700", j === lit - 1 && "animate-[deck-led_2.4s_ease-in-out_infinite]")}
            style={on ? { background: color, boxShadow: `0 0 10px ${color}88` } : { background: light ? "rgba(22,22,22,0.12)" : "rgba(255,255,255,0.1)" }}
          />
        );
      })}
    </div>
  );
}

/* One LED in a slide's state colour, for the overview and the presenter's lists. */
export function SlideLed({ index, size = 8, pulse, className }: { index: number; size?: number; pulse?: boolean; className?: string }) {
  const color = LED[slides[index].state ?? "calm"];
  return (
    <span
      aria-hidden
      className={cn("inline-block shrink-0 rounded-full", pulse && "animate-[deck-led_2.4s_ease-in-out_infinite]", className)}
      style={{ width: size, height: size, background: color, boxShadow: `0 0 ${size * 1.4}px ${color}66` }}
    />
  );
}
