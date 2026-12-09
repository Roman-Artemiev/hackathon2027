"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { BrandLockup } from "@/components/logos/brand";
import { cn } from "@/lib/utils";
import { GROUND, STAGE } from "./parts";
import { chapterLabel, slideFor, slides } from "./slides";
import type { ChapterId, SlideCtx } from "./types";

/* The deck's shell (Linwood-style): one slide at a time on a fixed 1920x1080 stage scaled to the
   window. The slide lives in the address (?s=cover), so a reload lands where it was.
   Keys: arrows / space / page keys step (a slide's own steps first), Home / End jump, F full screen. */

const noop = () => () => {};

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

export function Deck() {
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  return mounted ? <Live /> : <div className="h-svh bg-background" />;
}

function Live() {
  /* ?s=found&step=2 opens a slide at a step (for screenshots and rehearsal). */
  const [pos, setPos] = useState(() => {
    const q = new URLSearchParams(window.location.search);
    return { id: slideFor(q.get("s")), step: Math.max(0, Number(q.get("step")) || 0) };
  });
  const index = Math.max(0, slides.findIndex((s) => s.id === pos.id));
  const slide = slides[index];
  const steps = slide.steps ?? 1;
  const step = Math.min(pos.step, steps - 1);

  const go = useCallback((i: number, at = 0) => {
    const to = slides[Math.max(0, Math.min(slides.length - 1, i))];
    setPos({ id: to.id, step: at });
  }, []);
  const next = useCallback(() => {
    if (step < steps - 1) setPos((p) => ({ ...p, step: step + 1 }));
    else if (index < slides.length - 1) go(index + 1);
  }, [go, index, step, steps]);
  const prev = useCallback(() => {
    if (step > 0) setPos((p) => ({ ...p, step: step - 1 }));
    else if (index > 0) go(index - 1, (slides[index - 1].steps ?? 1) - 1);
  }, [go, index, step]);
  const goTo = useCallback((id: string) => go(slides.findIndex((s) => s.id === id)), [go]);

  /* The address follows the slide. */
  useEffect(() => {
    const url = index > 0 ? `${window.location.pathname}?s=${slide.id}` : window.location.pathname;
    if (url !== window.location.pathname + window.location.search) window.history.replaceState(window.history.state, "", url);
  }, [index, slide.id]);

  const toggleFull = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.().catch(() => {});
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target instanceof HTMLElement ? e.target : null;
      if (el?.closest("input, textarea, select, [contenteditable='true']")) return;
      const k = e.key;
      if (k === "ArrowRight" || k === "ArrowDown" || k === "PageDown" || (k === " " && !e.shiftKey)) next();
      else if (k === "ArrowLeft" || k === "ArrowUp" || k === "PageUp" || (k === " " && e.shiftKey)) prev();
      else if (k === "Home") go(0);
      else if (k === "End") go(slides.length - 1);
      else if (k === "f" || k === "F") toggleFull();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, next, prev, toggleFull]);

  const size = useWindowSize();
  const k = Math.min(size.w / STAGE.w, size.h / STAGE.h);
  const x = (size.w - STAGE.w * k) / 2;
  const y = (size.h - STAGE.h * k) / 2;

  const ctx: SlideCtx = { step, setStep: (i) => setPos((p) => ({ ...p, step: Math.max(0, Math.min(steps - 1, i)) })), next, goTo };
  const chapters = slides.reduce<{ id: ChapterId; first: number }[]>((all, s, i) => (all.some((c) => c.id === s.chapter) ? all : [...all, { id: s.chapter, first: i }]), []);

  return (
    <div className="fixed inset-0 overflow-hidden transition-colors duration-500" style={{ backgroundColor: GROUND[slide.tone] }}>
      <div className="absolute top-0 left-0 origin-top-left overflow-hidden" style={{ width: STAGE.w, height: STAGE.h, transform: `translate(${x}px, ${y}px) scale(${k})` }}>
        <section key={slide.id} aria-label={slide.title} className="absolute inset-0 animate-[deck-fade_250ms_ease-out_both]">
          {slide.render(ctx)}
        </section>

        {/* The bar: the lockup (back to the cover) and the chapters. */}
        <nav aria-label="Chapters" className="absolute inset-x-0 top-0 flex h-[88px] items-center justify-between px-[120px]">
          <button type="button" aria-label="Back to the first slide" onClick={() => go(0)} className="transition-opacity hover:opacity-70">
            <BrandLockup size={40} />
          </button>
          <ol className="flex items-center gap-8">
            {chapters.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  aria-current={c.id === slide.chapter ? "step" : undefined}
                  onClick={() => go(c.first)}
                  className={cn("text-[18px] transition-colors", c.id === slide.chapter ? "font-medium text-white" : "text-white/40 hover:text-white/70")}
                >
                  {chapterLabel[c.id]}
                </button>
              </li>
            ))}
          </ol>
        </nav>

        {/* The foot: where the deck is. */}
        <div className="absolute inset-x-0 bottom-0 flex h-[72px] items-center px-[120px] font-mono text-[16px] text-white/40">
          <span className="text-white">{index + 1}</span>&nbsp;/ {slides.length}
        </div>

        {/* How far through, on the stage's bottom edge. */}
        <div aria-hidden className="absolute inset-x-0 bottom-0 h-[2px] bg-white/10">
          <div className="h-full origin-left bg-white/60 transition-transform duration-500" style={{ transform: `scaleX(${(index + 1) / slides.length})` }} />
        </div>
      </div>
    </div>
  );
}
