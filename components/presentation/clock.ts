"use client";

import { useEffect, useState } from "react";

/* The pitch clock. It is plain data (wall-clock timestamps), so the deck can hand it to the
   presenter window as is and both read the same time off their own Date.now(). It also keeps
   how long each slide has been on show, so a slide's budget can be checked against it. */

/* The pitch is two minutes, whatever the slides add up to. */
export const LIMIT_MS = 120_000;
/* Under this much left, the clock turns gold. */
export const WARN_MS = 15_000;

export type Clock = {
  /* When it last started running, or null while it is stopped. */
  since: number | null;
  /* Time run before `since`. */
  banked: number;
  /* Time already spent on each slide, by id, not counting the visit in progress. */
  spent: Record<string, number>;
  /* The slide on show and the pitch time it arrived at. */
  entry: { id: string; at: number };
};

export const freshClock = (id: string): Clock => ({ since: null, banked: 0, spent: {}, entry: { id, at: 0 } });

/* Pitch time run so far. A `now` from a tick that is a moment old never makes it go negative. */
export const elapsed = (c: Clock, now: number) => c.banked + (c.since === null ? 0 : Math.max(0, now - c.since));
export const isRunning = (c: Clock) => c.since !== null;
/* Never started: the first move off the cover starts it. */
export const isPristine = (c: Clock) => c.since === null && c.banked === 0;

export const startClock = (c: Clock, now: number): Clock => (c.since === null ? { ...c, since: now } : c);
/* Started a little late: `ms` already went by before anyone pressed anything. */
export const startLate = (c: Clock, now: number, ms: number): Clock => ({ ...c, since: now, banked: c.banked + ms });
export const pauseClock = (c: Clock, now: number): Clock => (c.since === null ? c : { ...c, banked: elapsed(c, now), since: null });
export const toggleClock = (c: Clock, now: number) => (isRunning(c) ? pauseClock(c, now) : startClock(c, now));

/* A new slide comes on: the one leaving keeps the time it had. */
export function enterSlide(c: Clock, id: string, now: number): Clock {
  if (c.entry.id === id) return c;
  const t = elapsed(c, now);
  const was = c.entry;
  return { ...c, spent: { ...c.spent, [was.id]: (c.spent[was.id] ?? 0) + (t - was.at) }, entry: { id, at: t } };
}

/* Time spent on a slide, this visit included. */
export const spentOn = (c: Clock, id: string, now: number) => (c.spent[id] ?? 0) + (c.entry.id === id ? elapsed(c, now) - c.entry.at : 0);

/* 83_000 -> "1:23". */
export function fmt(ms: number) {
  const s = Math.floor(Math.max(0, ms) / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/* The time now, a few times a second, for whatever shows a running clock. Only what is on
   screen ticks: the deck itself never re-renders for the clock. */
export function useNow(every = 250) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), every);
    return () => window.clearInterval(t);
  }, [every]);
  return now;
}
