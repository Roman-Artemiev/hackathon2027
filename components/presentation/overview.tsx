"use client";

import { X } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { fmt } from "./clock";
import { GROUND } from "./parts";
import { plannedStart } from "./run";
import { chapterLabel, slides } from "./slides";
import type { ChapterId, Tone } from "./types";

/* Every slide as a card, a column per chapter, over the whole stage (O): for jumping to the slide
   a judge asks about. Each card wears its slide's ground, so the deck's rhythm shows at a glance. */

/* A hint of each ground's glow (parts.tsx keeps the slide's own). */
const CARD_GLOW: Record<Tone, string | undefined> = {
  night: undefined,
  storm: "radial-gradient(120% 90% at 85% 10%, rgba(242,85,90,0.28), transparent 60%)",
  pine: "radial-gradient(120% 90% at 15% 90%, rgba(62,207,126,0.24), transparent 60%)",
};

/* The column height the cards share; a chapter with many slides gets shorter cards. */
const COLUMN_H = 720;
const GAP = 18;

export function Overview({ at, onPick, onClose }: { at: number; onPick: (i: number) => void; onClose: () => void }) {
  const chapters = slides.reduce<{ id: ChapterId; items: number[] }[]>((all, s, i) => {
    const c = all.find((x) => x.id === s.chapter);
    if (c) c.items.push(i);
    else all.push({ id: s.chapter, items: [i] });
    return all;
  }, []);
  const most = Math.max(1, ...chapters.map((c) => c.items.length));
  const cardH = Math.min(214, (COLUMN_H - (most - 1) * GAP) / most);

  return (
    <div role="dialog" aria-label="Overview" className="absolute inset-0 z-50 flex animate-[deck-fade_200ms_ease-out_both] flex-col bg-[#0a0a0b]/96 px-[120px] backdrop-blur-xl">
      <div className="flex h-[88px] shrink-0 items-center justify-between">
        <p className="text-[24px] font-medium tracking-[-0.01em] text-white">Overview</p>
        <button
          type="button"
          onClick={onClose}
          className="flex items-center gap-[10px] rounded-full border border-white/15 px-[20px] py-[10px] text-[18px] text-white/60 outline-none transition-colors hover:border-white/30 hover:text-white focus-visible:ring-2 focus-visible:ring-white/50"
        >
          <X size={20} strokeWidth={1.75} />
          Close
          <kbd className="font-mono text-[14px] text-white/35">Esc</kbd>
        </button>
      </div>

      <div className="mt-[24px] grid flex-1 gap-[40px]" style={{ gridTemplateColumns: `repeat(${chapters.length}, minmax(0, 1fr))` }}>
        {chapters.map((c) => {
          const seconds = c.items.reduce((sum, i) => sum + slides[i].seconds, 0);
          return (
            <section key={c.id} aria-label={chapterLabel[c.id]}>
              <p className="flex items-baseline justify-between border-b border-white/12 pb-[12px] font-mono text-[16px] uppercase tracking-[0.2em] text-white/45">
                {chapterLabel[c.id]}
                <span className="tracking-normal text-white/30">{fmt(seconds * 1000)}</span>
              </p>
              <ol className="mt-[20px] flex flex-col" style={{ gap: GAP }}>
                {c.items.map((i) => (
                  <li key={slides[i].id}>
                    <Card index={i} on={i === at} height={cardH} onPick={onPick} />
                  </li>
                ))}
              </ol>
            </section>
          );
        })}
      </div>

      <p className="flex h-[104px] shrink-0 items-center justify-between font-mono text-[16px] text-white/35">
        <span>
          <Key>← →</Key> step <Key>O</Key> overview <Key>N</Key> notes <Key>P</Key> presenter window <Key>T</Key> start / pause <Key>R</Key> reset <Key>F</Key> full screen
        </span>
        <span>
          {slides.length} slides · {fmt(plannedStart(slides.length))} planned
        </span>
      </p>
    </div>
  );
}

function Card({ index, on, height, onPick }: { index: number; on: boolean; height: number; onPick: (i: number) => void }) {
  const s = slides[index];
  return (
    <button
      type="button"
      aria-current={on ? "step" : undefined}
      onClick={() => onPick(index)}
      className={cn(
        "relative flex w-full flex-col justify-between overflow-hidden rounded-[20px] border p-[22px] text-left outline-none transition-[border-color,transform] duration-200 hover:-translate-y-[2px] focus-visible:ring-2 focus-visible:ring-white/60",
        on ? "border-white/80" : "border-white/10 hover:border-white/30",
      )}
      style={{ height, backgroundColor: GROUND[s.tone], backgroundImage: CARD_GLOW[s.tone] }}
    >
      <span className="flex items-center justify-between font-mono text-[16px]">
        <span className={on ? "text-white" : "text-white/45"}>{String(index + 1).padStart(2, "0")}</span>
        <span className="text-white/35">
          {on && <span className="mr-[12px] text-white/80">Now</span>}
          {s.seconds}s
        </span>
      </span>
      <span className="line-clamp-2 text-[28px] font-semibold leading-[1.1] tracking-[-0.02em] text-white">{s.title}</span>
    </button>
  );
}

function Key({ children }: { children: ReactNode }) {
  return <kbd className="mr-[6px] ml-[18px] rounded-[6px] border border-white/15 px-[8px] py-[2px] text-white/60 first:ml-0">{children}</kbd>;
}
