"use client";

import { useNow, type Clock } from "./clock";
import { ClockState, NextUp, PitchClock, PlanBar, SlideBudget, StepDots, timing } from "./readouts";
import { chapterLabel, slides } from "./slides";

/* Presenter notes on the stage itself (N), for rehearsing or presenting from one screen: docked
   over the foot, dark glass, sized to read from a laptop a metre or two away. What to say on the
   left; the clock, this slide's budget and what comes next on the right. */
export function NotesOverlay({ index, step, clock, onPick }: { index: number; step: number; clock: Clock; onPick: (i: number) => void }) {
  const now = useNow();
  const t = timing(clock, index, now);
  const slide = slides[index];
  return (
    <aside
      aria-label="Presenter notes"
      className="absolute inset-x-[72px] bottom-[80px] z-40 animate-[deck-rise_320ms_cubic-bezier(.2,.8,.2,1)_both] rounded-[32px] border border-white/12 bg-[#0b0b0d]/80 px-[48px] pt-[22px] pb-[40px] shadow-[0_40px_120px_-20px_rgba(0,0,0,0.9)] backdrop-blur-2xl"
    >
      <PlanBar index={index} t={t} onPick={onPick} className="text-[24px]" />
      <div className="mt-[18px] grid grid-cols-[1fr_440px] gap-[64px]">
        <div className="min-w-0">
          <p className="flex items-center gap-[16px] font-mono text-[17px] uppercase tracking-[0.2em] text-white/40">
            <span className="text-white/80">
              {index + 1} / {slides.length}
            </span>
            <span>{chapterLabel[slide.chapter]}</span>
            <StepDots index={index} step={step} className="text-[24px]" />
          </p>
          <p className="mt-[16px] max-h-[300px] overflow-hidden text-[38px] leading-[1.36] tracking-[-0.01em] text-pretty text-white/95">{slide.notes}</p>
        </div>
        <div className="flex flex-col gap-[26px] border-l border-white/10 pl-[48px]">
          <div>
            <PitchClock t={t} className="text-[96px]" />
            <ClockState t={t} className="mt-[12px] text-[22px]" />
          </div>
          <SlideBudget t={t} className="text-[24px]" />
          <NextUp index={index} step={step} className="text-[28px]" />
        </div>
      </div>
    </aside>
  );
}
