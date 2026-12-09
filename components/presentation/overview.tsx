"use client";

import { X } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { fmt } from "./clock";
import { SlideLed } from "./garland";
import { plannedStart } from "./run";
import { chapterLabel, slides } from "./slides";
import type { ChapterId } from "./types";

/* Every slide as a glass card, a column per chapter, over the whole stage (O): for jumping to the
   slide a judge asks about. Each card's LED is its slide's state, so the story's colours read
   across the columns the way they run along the garland. */

/* The column height the cards share; a chapter with many slides gets shorter cards. */
const COLUMN_H = 720;
const GAP = 16;

export function Overview({ at, onPick, onClose }: { at: number; onPick: (i: number) => void; onClose: () => void }) {
  const chapters = slides.reduce<{ id: ChapterId; items: number[] }[]>((all, s, i) => {
    const c = all.find((x) => x.id === s.chapter);
    if (c) c.items.push(i);
    else all.push({ id: s.chapter, items: [i] });
    return all;
  }, []);
  const most = Math.max(1, ...chapters.map((c) => c.items.length));
  const cardH = Math.min(196, (COLUMN_H - (most - 1) * GAP) / most);

  return (
    <div
      role="dialog"
      aria-label="Overview"
      className="pointer-events-auto absolute inset-0 z-50 flex animate-[deck-fade_200ms_ease-out_both] flex-col bg-[#0a0a0b]/97 px-[112px] text-white backdrop-blur-xl"
    >
      <div className="flex h-[76px] shrink-0 items-center justify-between">
        <p className="flex items-baseline gap-[18px]">
          <span className="text-[24px] font-semibold tracking-[-0.02em]">Overview</span>
          <span className="font-mono text-[16px] text-white/40">
            {slides.length} slides · {fmt(plannedStart(slides.length))} planned
          </span>
        </p>
        <button
          type="button"
          onClick={onClose}
          className="flex items-center gap-[10px] rounded-full border border-white/10 bg-white/[0.03] px-[18px] py-[9px] text-[17px] text-white/60 outline-none transition-colors hover:border-white/25 hover:text-white focus-visible:ring-2 focus-visible:ring-white/50"
        >
          <X size={18} strokeWidth={1.75} />
          Close
          <kbd className="font-mono text-[14px] text-white/30">esc</kbd>
        </button>
      </div>

      <div className="mt-[36px] grid flex-1 gap-[32px]" style={{ gridTemplateColumns: `repeat(${chapters.length}, minmax(0, 1fr))` }}>
        {chapters.map((c) => {
          const seconds = c.items.reduce((sum, i) => sum + slides[i].seconds, 0);
          return (
            <section key={c.id} aria-label={chapterLabel[c.id]}>
              <p className="flex items-baseline justify-between border-b border-white/[0.08] pb-[12px] font-mono text-[15px] uppercase tracking-[0.14em] text-white/45">
                {chapterLabel[c.id]}
                <span className="tracking-normal text-white/30">{fmt(seconds * 1000)}</span>
              </p>
              <ol className="mt-[18px] flex flex-col" style={{ gap: GAP }}>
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

      <p className="flex h-[96px] shrink-0 items-center gap-[6px] font-mono text-[15px] text-white/35">
        <Key>← →</Key> step <Key>O</Key> overview <Key>N</Key> notes <Key>P</Key> presenter window <Key>T</Key> clock <Key>R</Key> reset <Key>F</Key> full screen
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
        "flex w-full flex-col justify-between rounded-[20px] border p-[22px] text-left shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] outline-none transition-[border-color,background-color] duration-200 focus-visible:ring-2 focus-visible:ring-white/60",
        on ? "border-white/35 bg-white/[0.07]" : "border-white/[0.08] bg-white/[0.03] hover:border-white/20 hover:bg-white/[0.05]",
      )}
      style={{ height }}
    >
      <span className="flex items-center gap-[12px] font-mono text-[15px] tabular-nums">
        <SlideLed index={index} size={8} pulse={on} />
        <span className={on ? "text-white" : "text-white/45"}>{String(index + 1).padStart(2, "0")}</span>
        {s.live && <span className="uppercase tracking-[0.14em] text-alert">live</span>}
        <span className="ml-auto text-white/30">{s.seconds}s</span>
      </span>
      <span className="line-clamp-2 text-[27px] font-semibold leading-[1.1] tracking-[-0.025em] text-white">{s.title}</span>
    </button>
  );
}

function Key({ children }: { children: ReactNode }) {
  return <kbd className="ml-[16px] rounded-[6px] border border-white/12 bg-white/[0.03] px-[8px] py-[2px] text-white/60 first:ml-0">{children}</kbd>;
}
