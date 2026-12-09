"use client";

import { enterSlide, freshClock, isPristine, startLate, toggleClock, type Clock } from "./clock";
import { slideFor, slides } from "./slides";

/* Where the pitch is: the slide, the step inside it, and the clock. One reducer moves all three,
   so every way of moving (keys, buttons, a swipe, the presenter window) times the same way. */

/* `via`: how the deck reached this slide (Next, Back or a jump), so the live slides run their
   onForward/onBack only for Next and Back (deck.tsx). */
export type Run = { id: string; step: number; clock: Clock; via?: "next" | "prev" | "jump" };

/* What moves the deck. The presenter window sends the same moves over the channel (sync.ts). */
export type Move =
  | { type: "next" }
  | { type: "prev" }
  | { type: "go"; index: number; step?: number }
  | { type: "step"; step: number }
  | { type: "clock"; op: "toggle" | "reset" };

export type Action = Move & { now: number };

export const indexOf = (id: string) => Math.max(0, slides.findIndex((s) => s.id === id));
export const stepsOf = (index: number) => slides[index]?.steps ?? 1;

/* The live part: the first slide that shows the app (-1 if none), and where "Exit live" goes,
   the first slide after this one that is not live. */
export const firstLive = () => slides.findIndex((s) => s.live);
export const afterLive = (index: number) => {
  const i = slides.findIndex((s, j) => j > index && !s.live);
  return i < 0 ? slides.length - 1 : i;
};

/* What the presenter is told to do on a live slide. */
const CUES: Record<string, string> = { "live-call": "Press Call in the app", "live-demo": "Press Demo · 30s" };
export const cueFor = (index: number) => {
  const s = slides[index];
  return s.live ? (s.cue ?? CUES[s.id] ?? "The app is on screen") : null;
};

/* Seconds planned before a slide starts: where the clock should read on arrival. */
export const plannedStart = (index: number) => slides.slice(0, index).reduce((sum, s) => sum + s.seconds, 0) * 1000;

function show(run: Run, index: number, step: number, now: number, via: Run["via"]): Run {
  const to = slides[Math.max(0, Math.min(slides.length - 1, index))];
  let clock = run.clock;
  if (to.id !== run.id) {
    /* The first move off the cover starts the clock, unless T started it already. The cover's
       own line was said by then, so its seconds count as run: the judges' watch started when the
       talking did, and the pace reads true from the first slide on. */
    if (indexOf(run.id) === 0 && isPristine(clock)) clock = startLate(clock, now, slides[0].seconds * 1000);
    clock = enterSlide(clock, to.id, now);
  }
  return { id: to.id, step: Math.max(0, Math.min(stepsOf(slides.indexOf(to)) - 1, step)), clock, via };
}

export function runReducer(run: Run, a: Action): Run {
  const index = indexOf(run.id);
  const steps = stepsOf(index);
  const step = Math.min(run.step, steps - 1);
  switch (a.type) {
    case "next":
      if (step < steps - 1) return { ...run, step: step + 1 };
      return index < slides.length - 1 ? show(run, index + 1, 0, a.now, "next") : run;
    /* Back lands on the last step of the slide before, the way it was left. */
    case "prev":
      if (step > 0) return { ...run, step: step - 1 };
      return index > 0 ? show(run, index - 1, stepsOf(index - 1) - 1, a.now, "prev") : run;
    case "go":
      return show(run, a.index, a.step ?? 0, a.now, "jump");
    case "step":
      return { ...run, step: Math.max(0, Math.min(steps - 1, a.step)) };
    case "clock":
      return { ...run, clock: a.op === "toggle" ? toggleClock(run.clock, a.now) : freshClock(run.id) };
  }
}

/* The clock survives a reload of the tab, so a refresh mid-pitch keeps the time. */
const CLOCK_KEY = "rudolph-deck-clock";

export function saveClock(clock: Clock) {
  try {
    window.sessionStorage.setItem(CLOCK_KEY, JSON.stringify(clock));
  } catch {
    /* Private windows may refuse: the clock just starts over on reload. */
  }
}

function savedClock(id: string): Clock {
  try {
    const raw = window.sessionStorage.getItem(CLOCK_KEY);
    const c = raw ? (JSON.parse(raw) as Clock) : null;
    if (c && typeof c.banked === "number" && c.entry) return enterSlide(c, id, Date.now());
  } catch {
    /* A clock that does not read is no clock. */
  }
  return freshClock(id);
}

/* ?s=found&step=2 opens a slide at a step (for screenshots and rehearsal). */
export function runFromAddress(): Run {
  const q = new URLSearchParams(window.location.search);
  const id = slideFor(q.get("s"));
  return { id, step: Math.max(0, Number(q.get("step")) || 0), clock: savedClock(id) };
}

/* The address for a place in the deck: bare on the cover, ?s= elsewhere, &step= past the first. */
export function addressFor(id: string, step: number) {
  const q = new URLSearchParams();
  if (indexOf(id) > 0 || step > 0) q.set("s", id);
  if (step > 0) q.set("step", String(step));
  const query = q.toString();
  return window.location.pathname + (query ? `?${query}` : "");
}
