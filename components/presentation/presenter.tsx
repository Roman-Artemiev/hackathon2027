"use client";

import { ArrowLeft, ArrowRight, Pause, Play, RotateCcw } from "lucide-react";
import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { useNow } from "./clock";
import { SlideLed } from "./garland";
import { Mark } from "./parts";
import { ClockState, Label, LiveCue, NextUp, PitchClock, PlanBar, SlideBudget, StepDots, timing } from "./readouts";
import { indexOf, type Move, type Run } from "./run";
import { chapterLabel, slides } from "./slides";
import { usePresenterChannel } from "./sync";

/* The presenter window (/presentation/presenter, opened from the deck with P): the deck goes on
   the projector, this stays on the laptop. It shows what to say, what to press on a live slide,
   what comes next and the clock, and its buttons and keys drive the deck. It holds no place of
   its own: it shows wherever the deck says it is, so both always agree. */

const noop = () => () => {};
const DECK_PATH = "/presentation";

export function Presenter() {
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  return mounted ? <Live /> : <div className="h-svh bg-[#0a0a0b]" />;
}

function Live() {
  const { run, send } = usePresenterChannel();
  return (
    <div className="flex h-svh flex-col bg-[#0a0a0b] text-white">
      <Header run={run} />
      {run ? <Connected run={run} send={send} /> : <Waiting />}
    </div>
  );
}

function Header({ run }: { run: Run | null }) {
  const index = run ? indexOf(run.id) : 0;
  return (
    <header className="flex h-16 shrink-0 items-center justify-between border-b border-white/[0.06] px-10">
      <p className="flex items-center gap-3 text-[16px] font-semibold tracking-[-0.01em]">
        <Mark size={26} />
        Rudolph
        <span className="font-mono text-[12px] font-normal uppercase tracking-[0.14em] text-white/40">Presenter</span>
      </p>
      <p className="flex items-center gap-2.5 font-mono text-[12px] uppercase tracking-[0.12em] text-white/45">
        <span aria-hidden className={cn("size-2 rounded-full", run ? "bg-ok shadow-[0_0_8px_rgba(62,207,126,0.7)]" : "animate-[deck-led_1.6s_ease-in-out_infinite] bg-gold")} />
        {run ? "Following the deck" : "Waiting for the deck"}
      </p>
      <p className="min-w-16 text-right font-mono text-[15px] text-white/40 tabular-nums">
        {run && (
          <>
            <span className="text-white">{index + 1}</span> / {slides.length}
          </>
        )}
      </p>
    </header>
  );
}

function Connected({ run, send }: { run: Run; send: (m: Move) => void }) {
  const now = useNow();
  const index = indexOf(run.id);
  const slide = slides[index];
  const steps = slide.steps ?? 1;
  const step = Math.min(run.step, steps - 1);
  const t = timing(run.clock, index, now);
  const atStart = index === 0 && step === 0;
  const atEnd = index === slides.length - 1 && step === steps - 1;

  /* The laptop's keys (or a clicker pointed at this window) drive the deck too. */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target instanceof HTMLElement ? e.target : null;
      if (el?.closest("input, textarea, select, [contenteditable='true']")) return;
      const onControl = !!el?.closest("button, a");
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (k === "ArrowRight" || k === "ArrowDown" || k === "PageDown" || (!onControl && (k === "Enter" || (k === " " && !e.shiftKey)))) send({ type: "next" });
      else if (k === "ArrowLeft" || k === "ArrowUp" || k === "PageUp" || (!onControl && k === " " && e.shiftKey)) send({ type: "prev" });
      else if (k === "Home") send({ type: "go", index: 0 });
      else if (k === "End") send({ type: "go", index: slides.length - 1 });
      else if (k === "t") send({ type: "clock", op: "toggle" });
      else if (k === "r") send({ type: "clock", op: "reset" });
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [send]);

  return (
    <>
      <PlanBar index={index} t={t} numbered onPick={(i) => send({ type: "go", index: i })} className="shrink-0 px-10 pt-5 text-[18px]" />

      <main className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(320px,420px)] gap-6 px-10 pt-6 pb-6">
        <Panel className="flex min-h-0 flex-col p-8">
          <div className="flex items-center gap-3 text-[18px]">
            <SlideLed index={index} size={8} />
            <Label>{chapterLabel[slide.chapter]}</Label>
            <StepDots index={index} step={step} />
          </div>
          <h1 className="mt-3 text-[24px] font-semibold tracking-[-0.02em] text-white/60">{slide.title}</h1>
          <LiveCue index={index} className="mt-5 text-[clamp(26px,2.6vw,40px)]" />
          <p key={slide.id} className="mt-5 min-h-0 flex-1 animate-[deck-fade_250ms_ease-out_both] overflow-y-auto text-[clamp(28px,2.8vw,46px)] leading-[1.34] tracking-[-0.01em] text-pretty text-white">
            {slide.notes}
          </p>
        </Panel>

        <aside aria-label="Timing" className="flex flex-col gap-6">
          <Panel className="p-7">
            <PitchClock t={t} className="text-[clamp(56px,5.6vw,92px)]" />
            <ClockState t={t} className="mt-3 text-[15px]" />
            <SlideBudget t={t} className="mt-7 text-[17px]" />
          </Panel>
          <Panel className="p-7">
            <NextUp index={index} step={step} className="text-[24px]" />
          </Panel>
        </aside>
      </main>

      <footer className="flex shrink-0 items-center gap-3 border-t border-white/[0.06] px-10 py-5">
        <Button onClick={() => send({ type: "prev" })} disabled={atStart} className="w-40 border border-white/10 bg-white/[0.03] text-white/80 hover:border-white/25 hover:text-white">
          <ArrowLeft className="size-5" />
          Back
        </Button>
        <Button onClick={() => send({ type: "next" })} disabled={atEnd} className="w-64 bg-white text-black hover:bg-white/85">
          Next
          <ArrowRight className="size-5" />
        </Button>
        <span className="flex-1" />
        <Button onClick={() => send({ type: "clock", op: "toggle" })} className="w-36 text-white/70 hover:bg-white/[0.06] hover:text-white">
          {t.running ? <Pause className="size-[18px]" /> : <Play className="size-[18px]" />}
          {t.running ? "Pause" : t.pristine ? "Start" : "Resume"}
          <Kbd>T</Kbd>
        </Button>
        <Button onClick={() => send({ type: "clock", op: "reset" })} disabled={t.pristine} className="w-32 text-white/70 hover:bg-white/[0.06] hover:text-white">
          <RotateCcw className="size-[18px]" />
          Reset
          <Kbd>R</Kbd>
        </Button>
      </footer>
    </>
  );
}

/* No deck answered: say how to get one. */
function Waiting() {
  return (
    <main className="grid flex-1 place-items-center px-10">
      <div className="max-w-[520px] animate-[deck-rise_500ms_cubic-bezier(.2,.8,.2,1)_both] text-center">
        <p className="text-[32px] font-semibold tracking-[-0.03em]">Waiting for the deck</p>
        <p className="mt-3 text-[17px] leading-relaxed text-white/50">
          Open the deck in another window of this browser and put it on the projector. This view follows it, and its keys and buttons drive it.
        </p>
        <Button onClick={() => window.open(DECK_PATH, "rudolph-deck")} className="mx-auto mt-8 w-52 bg-white text-black hover:bg-white/85">
          Open the deck
          <ArrowRight className="size-5" />
        </Button>
      </div>
    </main>
  );
}

/* The app's glass panel. */
function Panel({ className, children }: { className?: string; children: ReactNode }) {
  return <section className={cn("rounded-[20px] border border-white/[0.08] bg-white/[0.03] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]", className)}>{children}</section>;
}

function Button({ onClick, disabled, className, children }: { onClick: () => void; disabled?: boolean; className?: string; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "flex h-14 items-center justify-center gap-2.5 rounded-2xl text-[17px] font-medium outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-white/60 disabled:pointer-events-none disabled:opacity-30",
        className,
      )}
    >
      {children}
    </button>
  );
}

function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="ml-1 font-mono text-[12px] text-white/30">{children}</kbd>;
}
