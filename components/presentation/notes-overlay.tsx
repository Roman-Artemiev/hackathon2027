"use client";

import { cn } from "@/lib/utils";
import { useNow, type Clock } from "./clock";
import { SlideLed } from "./garland";
import { ClockState, Label, LiveCue, NextUp, PitchClock, PlanBar, SlideBudget, StepDots, timing } from "./readouts";
import { chapterLabel, slides } from "./slides";

/* Presenter notes on the stage itself (N), for rehearsing or presenting from one screen: a glass
   panel docked over the foot, sized to read from a laptop a metre or two away. What to say and
   what comes next on the left; the two-minute clock and this slide's budget on the right. */
export function NotesOverlay({ index, step, clock, onPick }: { index: number; step: number; clock: Clock; onPick: (i: number) => void }) {
  const now = useNow();
  const t = timing(clock, index, now);
  const slide = slides[index];
  /* Long notes step down a size rather than lose their last line. */
  const notesSize = slide.notes.length > 260 ? "text-[32px]" : "text-[38px]";
  return (
    <aside
      aria-label="Presenter notes"
      className="pointer-events-auto absolute inset-x-[64px] bottom-[76px] z-40 animate-[deck-rise_320ms_cubic-bezier(.2,.8,.2,1)_both] rounded-[28px] border border-white/10 bg-[#0a0a0b]/88 px-[48px] pt-[22px] pb-[36px] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_40px_120px_-20px_rgba(0,0,0,0.9)] backdrop-blur-2xl"
    >
      <PlanBar index={index} t={t} onPick={onPick} className="text-[24px]" />
      <div className="mt-[16px] grid grid-cols-[minmax(0,1fr)_460px] gap-[56px]">
        <div className="flex min-w-0 flex-col">
          <div className="flex items-center gap-[14px] text-[26px]">
            <SlideLed index={index} size={9} />
            <Label className="text-white/70">
              {String(index + 1).padStart(2, "0")} / {String(slides.length).padStart(2, "0")}
            </Label>
            <Label>{chapterLabel[slide.chapter]}</Label>
            <StepDots index={index} step={step} />
          </div>
          <LiveCue index={index} className="mt-[16px] text-[34px]" />
          <p className={cn("mt-[14px] max-h-[260px] overflow-hidden leading-[1.36] tracking-[-0.01em] text-pretty text-white/92", notesSize)}>{slide.notes}</p>
          <NextUp index={index} step={step} inline className="mt-auto pt-[22px] text-[28px]" />
        </div>
        <div className="flex flex-col justify-between gap-[24px] border-l border-white/[0.08] pl-[48px]">
          <div>
            <PitchClock t={t} className="text-[100px]" />
            <ClockState t={t} className="mt-[14px] text-[22px]" />
          </div>
          <SlideBudget t={t} className="text-[24px]" />
        </div>
      </div>
    </aside>
  );
}
