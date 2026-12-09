"use client";

import { ChevronLeft, ChevronRight, LayoutGrid, Maximize, Minimize, NotebookText, Presentation } from "lucide-react";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore, type ReactNode, type TouchEvent } from "react";
import { cn } from "@/lib/utils";
import { Backdrop } from "./backdrop";
import { Garland } from "./garland";
import { LiveApp, LivePill } from "./live";
import { NotesOverlay } from "./notes-overlay";
import { Overview } from "./overview";
import { GROUND, Mark, STAGE } from "./parts";
import { addressFor, afterLive, firstLive, indexOf, runFromAddress, runReducer, saveClock, type Move } from "./run";
import { chapterLabel, slides } from "./slides";
import { PRESENTER_PATH, useDeckChannel } from "./sync";
import type { ChapterId, SlideCtx } from "./types";

/* The deck's shell: one slide at a time on a fixed 1920x1080 stage scaled to the window. The
   slide lives in the address (?s=insight&step=1), so a reload lands where it was.

   The bar on top names the chapters and jumps between them. The foot holds the count, the
   controls and the garland: the deck's progress as the app's rack LEDs, lit in each slide's state
   colour (garland.tsx). Two minutes is strict, so the deck keeps a pitch clock (clock.ts) and
   shows it to the presenter only: on the stage under N, or in a window of its own under P that
   follows the deck and drives it (sync.ts).

   A live slide (SlideDef.live) leaves the stage for the real app, full-window (live.tsx): the bar,
   foot and line step aside, the slide's own render() floats over the app, and a small pill keeps
   a way back.

   Keys: arrows, space and page keys step (a slide's own steps first); Home and End jump; O the
   overview; N the notes; P the presenter window; T starts or pauses the clock, R resets it;
   F full screen; Escape closes whatever is open. Inside the app, its page keys and arrows still
   step the deck. */

const noop = () => () => {};

/* The window's size as one string, so the store's snapshot stays the same between resizes. */
function useWindowSize() {
  const size = useSyncExternalStore(
    (cb) => {
      window.addEventListener("resize", cb);
      return () => window.removeEventListener("resize", cb);
    },
    () => `${window.innerWidth}x${window.innerHeight}`,
    () => `${STAGE.w}x${STAGE.h}`,
  );
  const [w, h] = size.split("x").map(Number);
  return { w, h };
}

function useFullscreen() {
  return useSyncExternalStore(
    (cb) => {
      document.addEventListener("fullscreenchange", cb);
      return () => document.removeEventListener("fullscreenchange", cb);
    },
    () => !!document.fullscreenElement,
    () => false,
  );
}

const toggleFull = () => {
  if (document.fullscreenElement) void document.exitFullscreen();
  else void document.documentElement.requestFullscreen?.().catch(() => {});
};

/* Reuses the one presenter window if it is open already, and brings it forward. */
const openPresenter = () => window.open(PRESENTER_PATH, "rudolph-presenter", "popup,width=1280,height=800");

/* How many slides ahead of the first live one the app starts loading. */
const WARM_AHEAD = 2;

/* The deck draws only in the browser: what it shows depends on the address and the window, and
   the server knows neither. */
export function Deck() {
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  return mounted ? <Live /> : <div className="h-svh bg-[#0a0a0b]" />;
}

function Live() {
  const [run, dispatch] = useReducer(runReducer, undefined, runFromAddress);
  const index = indexOf(run.id);
  const slide = slides[index];
  const steps = slide.steps ?? 1;
  const step = Math.min(run.step, steps - 1);
  const live = !!slide.live;

  const [overview, setOverview] = useState(false);
  const [notes, setNotes] = useState(false);
  const full = useFullscreen();

  /* The app loads once the pitch nears the live part, and then stays. */
  const first = firstLive();
  const near = first >= 0 && index >= first - WARM_AHEAD;
  const [warm, setWarm] = useState(near);
  if (near && !warm) setWarm(true);

  const move = useCallback((m: Move) => dispatch({ ...m, now: Date.now() }), []);

  /* The live part runs off the clicker: Next onto a live slide runs its onForward (place the call,
     start the demo), Back off it runs its onBack (hang up, stop the demo). Only one slide at a time,
     only by Next or Back: a jump runs nothing. */
  const was = useRef(index);
  useEffect(() => {
    const from = was.current;
    was.current = index;
    if (from === index) return;
    if (run.via === "next" && index === from + 1) slides[index].onForward?.();
    else if (run.via === "prev" && index === from - 1) slides[from].onBack?.();
  }, [index, run.via]);
  const next = useCallback(() => move({ type: "next" }), [move]);
  const prev = useCallback(() => move({ type: "prev" }), [move]);
  const go = useCallback((i: number) => move({ type: "go", index: i }), [move]);
  const pick = useCallback(
    (i: number) => {
      go(i);
      setOverview(false);
    },
    [go],
  );
  const stepFromApp = useCallback((dir: "next" | "prev") => (dir === "next" ? next() : prev()), [next, prev]);

  /* The presenter window hears every change and can send the same moves. */
  useDeckChannel(run, move);

  /* The address follows the slide, without adding a step to Back for every one. */
  useEffect(() => {
    const url = addressFor(slide.id, step);
    if (url !== window.location.pathname + window.location.search) window.history.replaceState(window.history.state, "", url);
  }, [slide.id, step]);

  useEffect(() => saveClock(run.clock), [run.clock]);

  /* Off a live slide the app is hidden: the keyboard comes back to the deck with it. */
  useEffect(() => {
    if (live || !(document.activeElement instanceof HTMLIFrameElement)) return;
    document.activeElement.blur();
    window.focus();
  }, [live]);

  /* Keys a slide already used are left alone, and so are space and Enter on a button, which press
     it. Typing in a field never moves the deck. */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target instanceof HTMLElement ? e.target : null;
      if (el?.closest("input, textarea, select, iframe, [contenteditable='true']")) return;
      const onControl = !!el?.closest("button, a, [role='tab']");
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;

      if (k === "Escape") {
        if (overview) setOverview(false);
        else if (notes) setNotes(false);
        else return;
      } else if (k === "o") setOverview((o) => !o);
      else if (k === "n") setNotes((n) => !n);
      else if (k === "p") openPresenter();
      else if (k === "t") move({ type: "clock", op: "toggle" });
      else if (k === "r") move({ type: "clock", op: "reset" });
      else if (k === "f") toggleFull();
      else if (overview) return;
      else if (k === "ArrowRight" || k === "ArrowDown" || k === "PageDown" || (!onControl && (k === "Enter" || (k === " " && !e.shiftKey)))) next();
      else if (k === "ArrowLeft" || k === "ArrowUp" || k === "PageUp" || (!onControl && k === " " && e.shiftKey)) prev();
      else if (k === "Home") go(0);
      else if (k === "End") go(slides.length - 1);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [overview, notes, move, next, prev, go]);

  /* A finger on a tablet: a sideways swipe steps. */
  const touch = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (e: TouchEvent) => {
    touch.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
  };
  const onTouchEnd = (e: TouchEvent) => {
    const from = touch.current;
    touch.current = null;
    if (!from || overview) return;
    const dx = e.changedTouches[0].clientX - from.x;
    const dy = e.changedTouches[0].clientY - from.y;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    if (dx < 0) next();
    else prev();
  };

  /* Stable between renders, so a slide may hang its own effects on these. */
  const ctx = useMemo<SlideCtx>(
    () => ({
      step,
      setStep: (i) => move({ type: "step", step: i }),
      next,
      goTo: (id) => {
        const i = slides.findIndex((s) => s.id === id);
        if (i >= 0) go(i);
      },
    }),
    [step, move, next, go],
  );

  const size = useWindowSize();
  const k = Math.min(size.w / STAGE.w, size.h / STAGE.h);
  const x = (size.w - STAGE.w * k) / 2;
  const y = (size.h - STAGE.h * k) / 2;
  /* A paper slide (rare) gets ink chrome; everything else is light type on charcoal. */
  const light = slide.tone === "paper";

  /* No mouse cursor on the slides: the pitch runs off the clicker, and a stray arrow on the
     projector is noise. It comes back on the live slides (the app may need a click if the judges ask)
     and while the overview or the notes are open (they are made for clicking). */
  const cursor = live || overview || notes;

  return (
    <div
      className={cn("fixed inset-0 overflow-hidden transition-colors duration-500 motion-reduce:transition-none", !cursor && "deck-no-cursor")}
      style={{ backgroundColor: GROUND[slide.tone] ?? GROUND.dark }}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      {/* The night data center behind every slide, full window, never remounted: its LEDs follow
          the slide's state. On a live slide the app covers it, so it is only hidden. */}
      <div aria-hidden className="absolute inset-0" style={{ visibility: live ? "hidden" : "visible" }}>
        <Backdrop state={slide.state ?? "calm"} paused={live} />
      </div>

      {warm && <LiveApp shown={live} onStep={stepFromApp} />}

      {/* The stage. On a live slide it is empty and sits under the app, which takes every click;
          only what the presenter opens over the app (notes, overview) lifts it above. */}
      <div
        className={cn("absolute top-0 left-0 origin-top-left overflow-hidden", live && "pointer-events-none", live && (notes || overview ? "z-20" : "z-0"))}
        style={{ width: STAGE.w, height: STAGE.h, transform: `translate(${x}px, ${y}px) scale(${k})` }}
      >
        {!live && (
          <>
            <section key={slide.id} data-slide={slide.id} aria-label={slide.title} className="absolute inset-0 animate-[deck-fade_250ms_ease-out_both]">
              {slide.render(ctx)}
            </section>

            <ChapterBar chapter={slide.chapter} light={light} onGo={go} />

            {/* The foot: the count and the controls on the left, out of the slide's way, then the
                garland to the right edge. */}
            <div className="absolute inset-x-0 bottom-0 flex h-[64px] items-center gap-[24px] px-[112px]">
              <p className={cn("min-w-[72px] font-mono text-[16px] tabular-nums", light ? "text-black/40" : "text-white/40")}>
                <span className={light ? "text-black" : "text-white"}>{index + 1}</span> / {slides.length}
              </p>
              <div className="flex items-center gap-[2px]">
                <Control light={light} label="Overview" hint="O" on={overview} onClick={() => setOverview((o) => !o)}>
                  <LayoutGrid />
                </Control>
                <Control light={light} label="Previous" hint="←" disabled={index === 0 && step === 0} onClick={prev}>
                  <ChevronLeft />
                </Control>
                <Control light={light} label="Next" hint="→" disabled={index === slides.length - 1 && step === steps - 1} onClick={next}>
                  <ChevronRight />
                </Control>
                <Control light={light} label={full ? "Leave full screen" : "Full screen"} hint="F" onClick={toggleFull}>
                  {full ? <Minimize /> : <Maximize />}
                </Control>
                <Control light={light} label="Presenter notes" hint="N" on={notes} onClick={() => setNotes((n) => !n)}>
                  <NotebookText />
                </Control>
                <Control light={light} label="Presenter window" hint="P" onClick={openPresenter}>
                  <Presentation />
                </Control>
              </div>
              <Garland index={index} step={step} light={light} className="ml-[40px] flex-1" />
            </div>
          </>
        )}

        {notes && !overview && <NotesOverlay index={index} step={step} clock={run.clock} onPick={go} />}
        {overview && <Overview at={index} onPick={pick} onClose={() => setOverview(false)} />}
      </div>

      {/* A live slide's own layer, over the app at the window's own pixels. It takes clicks only
          where its content asks for them (pointer-events-auto). */}
      {live && (
        <>
          <section key={slide.id} data-slide={slide.id} aria-label={slide.title} className="pointer-events-none fixed inset-0 z-10 animate-[deck-fade_250ms_ease-out_both]">
            {slide.render(ctx)}
          </section>
          <LivePill index={index} total={slides.length} onPrev={prev} onNext={next} onExit={() => go(afterLive(index))} />
        </>
      )}
    </div>
  );
}

/* The bar: Rudolph's mark and name (back to the cover), then the chapters, each opening on its
   first slide. */
function ChapterBar({ chapter, light, onGo }: { chapter: ChapterId; light: boolean; onGo: (i: number) => void }) {
  const chapters = slides.reduce<{ id: ChapterId; first: number }[]>((all, s, i) => (all.some((c) => c.id === s.chapter) ? all : [...all, { id: s.chapter, first: i }]), []);
  return (
    <nav aria-label="Chapters" className="absolute inset-x-0 top-0 flex h-[76px] items-center justify-between px-[112px]">
      <button
        type="button"
        aria-label="Rudolph: back to the first slide"
        onClick={() => onGo(0)}
        className="flex items-center gap-[12px] rounded-[10px] outline-none transition-opacity hover:opacity-70 focus-visible:ring-2 focus-visible:ring-white/50"
      >
        <Mark size={32} />
        <span className={cn("text-[22px] font-semibold tracking-[-0.02em]", light ? "text-black" : "text-white")}>Rudolph</span>
      </button>
      <ol className="flex items-center gap-[30px]">
        {chapters.map((c) => {
          const on = c.id === chapter;
          return (
            <li key={c.id}>
              <button
                type="button"
                aria-current={on ? "step" : undefined}
                onClick={() => onGo(c.first)}
                className={cn(
                  "rounded-sm text-[17px] leading-6 whitespace-nowrap outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-white/50",
                  on ? cn("font-medium", light ? "text-black" : "text-white") : light ? "text-black/40 hover:text-black/70" : "text-white/40 hover:text-white/70",
                )}
              >
                {chapterLabel[c.id]}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/* One of the foot's buttons: quiet at rest, lit while what it opens is open. */
function Control({ light, label, hint, on, disabled, onClick, children }: { light: boolean; label: string; hint: string; on?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={on}
      title={`${label} (${hint})`}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "grid size-[42px] place-items-center rounded-[10px] outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-white/50 disabled:pointer-events-none disabled:opacity-30 [&_svg]:size-[22px] [&_svg]:stroke-[1.6]",
        light ? "text-black/40 hover:text-black/85" : "text-white/40 hover:text-white/85",
        on && (light ? "bg-black/[0.05] text-black/85" : "bg-white/[0.07] text-white/85"),
      )}
    >
      {children}
    </button>
  );
}
