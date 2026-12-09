"use client";

import { ChevronLeft, ChevronRight, LayoutGrid, Maximize, Minimize, NotebookText, Presentation } from "lucide-react";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore, type ReactNode, type TouchEvent } from "react";
import { BrandLockup } from "@/components/logos/brand";
import { cn } from "@/lib/utils";
import { NotesOverlay } from "./notes-overlay";
import { Overview } from "./overview";
import { GROUND, STAGE } from "./parts";
import { addressFor, indexOf, runFromAddress, runReducer, saveClock, type Move } from "./run";
import { chapterLabel, slides } from "./slides";
import { PRESENTER_PATH, useDeckChannel } from "./sync";
import type { ChapterId, SlideCtx } from "./types";

/* The deck's shell (Linwood-style): one slide at a time on a fixed 1920x1080 stage scaled to the
   window. The slide lives in the address (?s=found&step=2), so a reload lands where it was.

   The bar on top names the chapters and jumps between them; the foot holds the count and the
   controls, quiet until wanted. Two minutes is strict, so the deck keeps a pitch clock (clock.ts)
   and shows it to the presenter only: on the stage under N, or in a window of its own under P
   that follows the deck and can drive it (sync.ts).

   Keys: arrows, space and page keys step (a slide's own steps first); Home and End jump; O the
   overview; N the notes; P the presenter window; T starts or pauses the clock, R resets it;
   F full screen; Escape closes whatever is open. */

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

/* The deck draws only in the browser: what it shows depends on the address and the window, and
   the server knows neither. */
export function Deck() {
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  return mounted ? <Live /> : <div className="h-svh bg-background" />;
}

function Live() {
  const [run, dispatch] = useReducer(runReducer, undefined, runFromAddress);
  const index = indexOf(run.id);
  const slide = slides[index];
  const steps = slide.steps ?? 1;
  const step = Math.min(run.step, steps - 1);

  const [overview, setOverview] = useState(false);
  const [notes, setNotes] = useState(false);
  const full = useFullscreen();

  const move = useCallback((m: Move) => dispatch({ ...m, now: Date.now() }), []);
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

  /* The presenter window hears every change and can send the same moves. */
  useDeckChannel(run, move);

  /* The address follows the slide, without adding a step to Back for every one. */
  useEffect(() => {
    const url = addressFor(slide.id, step);
    if (url !== window.location.pathname + window.location.search) window.history.replaceState(window.history.state, "", url);
  }, [slide.id, step]);

  useEffect(() => saveClock(run.clock), [run.clock]);

  /* Keys a slide already used are left alone, and so are space and Enter on a button, which press
     it. Typing in a field never moves the deck; a key pressed inside the live app's frame never
     reaches this window at all. */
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

  return (
    <div
      className="fixed inset-0 overflow-hidden transition-colors duration-500 motion-reduce:transition-none"
      style={{ backgroundColor: GROUND[slide.tone] }}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      <div className="absolute top-0 left-0 origin-top-left overflow-hidden" style={{ width: STAGE.w, height: STAGE.h, transform: `translate(${x}px, ${y}px) scale(${k})` }}>
        <section key={slide.id} aria-label={slide.title} className="absolute inset-0 animate-[deck-fade_250ms_ease-out_both]">
          {slide.render(ctx)}
        </section>

        <ChapterBar chapter={slide.chapter} onGo={go} />

        {/* The foot: where the deck is, then the controls, on the left, out of the slide's way. */}
        <div className="absolute bottom-0 left-0 flex h-[72px] items-center gap-[20px] pl-[120px]">
          <p className="min-w-[64px] font-mono text-[16px] text-white/40 tabular-nums">
            <span className="text-white/90">{index + 1}</span> / {slides.length}
          </p>
          <div className="flex items-center gap-[2px]">
            <Control label="Previous" hint="←" disabled={index === 0 && step === 0} onClick={prev}>
              <ChevronLeft />
            </Control>
            <Control label="Next" hint="→" disabled={index === slides.length - 1 && step === steps - 1} onClick={next}>
              <ChevronRight />
            </Control>
            <Control label="Overview" hint="O" on={overview} onClick={() => setOverview((o) => !o)}>
              <LayoutGrid />
            </Control>
            <Control label="Presenter notes" hint="N" on={notes} onClick={() => setNotes((n) => !n)}>
              <NotebookText />
            </Control>
            <Control label="Presenter window" hint="P" onClick={openPresenter}>
              <Presentation />
            </Control>
            <Control label={full ? "Leave full screen" : "Full screen"} hint="F" onClick={toggleFull}>
              {full ? <Minimize /> : <Maximize />}
            </Control>
          </div>
        </div>

        {/* How far through, on the stage's bottom edge. */}
        <div aria-hidden className="absolute inset-x-0 bottom-0 h-[2px] bg-white/10">
          <div
            className="h-full origin-left bg-white/60 transition-transform duration-500 motion-reduce:transition-none"
            style={{ transform: `scaleX(${(index + 1) / slides.length})` }}
          />
        </div>

        {notes && !overview && <NotesOverlay index={index} step={step} clock={run.clock} onPick={go} />}
        {overview && <Overview at={index} onPick={pick} onClose={() => setOverview(false)} />}
      </div>
    </div>
  );
}

/* The bar: the lockup (back to the cover) and the chapters, each opening on its first slide. */
function ChapterBar({ chapter, onGo }: { chapter: ChapterId; onGo: (i: number) => void }) {
  const chapters = slides.reduce<{ id: ChapterId; first: number }[]>((all, s, i) => (all.some((c) => c.id === s.chapter) ? all : [...all, { id: s.chapter, first: i }]), []);
  return (
    <nav aria-label="Chapters" className="absolute inset-x-0 top-0 flex h-[88px] items-center justify-between px-[120px]">
      <button type="button" aria-label="Back to the first slide" onClick={() => onGo(0)} className="rounded-full outline-none transition-opacity hover:opacity-70 focus-visible:ring-2 focus-visible:ring-white/50">
        <BrandLockup size={40} />
      </button>
      <ol className="flex items-center gap-8">
        {chapters.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              aria-current={c.id === chapter ? "step" : undefined}
              onClick={() => onGo(c.first)}
              className={cn(
                "rounded-sm text-[18px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-white/50",
                c.id === chapter ? "font-medium text-white" : "text-white/40 hover:text-white/70",
              )}
            >
              {chapterLabel[c.id]}
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/* One of the foot's buttons: quiet at rest, lit while what it opens is open. */
function Control({ label, hint, on, disabled, onClick, children }: { label: string; hint: string; on?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={on}
      title={`${label} (${hint})`}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "grid size-[44px] place-items-center rounded-[10px] outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-white/50 disabled:pointer-events-none disabled:opacity-25 [&_svg]:size-[22px] [&_svg]:stroke-[1.75]",
        on ? "bg-white/8 text-white/90" : "text-white/40 hover:text-white/85",
      )}
    >
      {children}
    </button>
  );
}
