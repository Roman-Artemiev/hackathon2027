"use client";

import { memo, useEffect, useState, type CSSProperties } from "react";
import { BrandMark } from "@/components/logos/brand";
import { APPLE_SANS } from "@/components/logos/lockup";
import { generateAlertStorm } from "@/lib/alerts";
import { scenario } from "@/lib/scenario";
import { cn } from "@/lib/utils";
import { Eyebrow, In, Slide } from "../parts";
import type { SlideDef } from "../types";

/* The deck's first two slides: the title card, and the problem told as the storm itself.

   1. Cover: Rudolph's face, the name, the one line. A little snow, a red-nose glow. Nothing else.
   2. Problem: Christmas Eve, 03:00, Prague-1. INC-1207 opens and Better Stack fires: a counter races
      to 500 while a clock runs 03:00 to 03:04 and real alerts from the seeded storm (lib/alerts.ts)
      stack into a feed. Next key: the storm recedes and the question lands.

   Everything moves once on arrival and settles inside ~2.5s, so each step reads still. Layouts that
   look random are seeded, so the slide renders the same every time. */

/* Seeded PRNG (mulberry32), so the snow falls the same way on every render. */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---- Cover ---- */

/* Small flakes, mid-fall from the first frame (negative delays), so nothing has to "start". */
const FLAKES = (() => {
  const r = seeded(1224);
  return Array.from({ length: 54 }, () => {
    const size = 2 + r() * 3.4;
    const dur = 18 + r() * 18;
    return { x: r() * 100, size, dur, delay: -r() * dur, drift: Math.round((r() - 0.5) * 120), o: 0.12 + r() * 0.36 };
  });
})();

const COVER_CSS = `
@keyframes opening-snow { from { transform: translate3d(0, -40px, 0); } to { transform: translate3d(var(--drift), 1130px, 0); } }
@keyframes opening-glow { from { opacity: 0.7; scale: 0.96; } to { opacity: 1; scale: 1.04; } }
@media (prefers-reduced-motion: reduce) { .opening-snow, .opening-glow { animation: none !important; } }
`;

/* The snow covers the whole stage (the content box sits 128px down, 120px in). */
function Snow() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute -inset-x-[120px] -top-[128px] -bottom-[104px] overflow-hidden [mask-image:linear-gradient(to_bottom,transparent,black_18%,black_80%,transparent)]"
    >
      {FLAKES.map((f, i) => (
        <span
          key={i}
          className="opening-snow absolute top-0 rounded-full bg-white"
          style={
            {
              left: `${f.x}%`,
              width: f.size,
              height: f.size,
              opacity: f.o,
              filter: f.size > 4.6 ? "blur(1px)" : undefined,
              "--drift": `${f.drift}px`,
              animation: `opening-snow ${f.dur}s linear ${f.delay}s infinite`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

const Arrow = () => <span className="mx-[0.45em] text-white/25">→</span>;

function Cover() {
  return (
    <Slide className="items-center justify-center text-center">
      <style>{COVER_CSS}</style>
      <Snow />

      <div className="relative -mt-10 flex flex-col items-center">
        <In className="relative">
          {/* The red nose, lighting the dark a little. */}
          <div
            aria-hidden
            className="opening-glow pointer-events-none absolute top-[64%] left-1/2 size-[820px] -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{
              background: "radial-gradient(closest-side, rgba(242,85,90,0.30), rgba(242,85,90,0.10) 45%, transparent 75%)",
              animation: "opening-glow 4.2s ease-in-out 1.4s infinite alternate both",
            }}
          />
          <div className="relative rounded-full shadow-[0_0_0_1px_rgba(255,255,255,0.10),0_50px_120px_-30px_rgba(242,85,90,0.55)]">
            <BrandMark size={252} priority />
          </div>
        </In>

        <In delay={140}>
          <h1 className="mt-12 text-[200px] leading-[0.86] font-semibold tracking-[-0.055em] text-white" style={{ fontFamily: APPLE_SANS }}>
            Rudolph
          </h1>
        </In>

        <In delay={320}>
          <p className="mt-12 text-[48px] leading-none font-medium tracking-[-0.025em] text-white/85">
            <span className="text-alert">500 alerts</span>
            <Arrow />
            <span className="text-grinch">1 Grinch</span>
            <Arrow />
            <span className="text-ok">1 click.</span>
          </p>
        </In>
      </div>

      <In delay={560} className="absolute inset-x-0 bottom-0">
        <p className="font-mono text-[20px] tracking-[0.22em] text-white/40 uppercase">Grok Build Prague · December 2026</p>
      </In>
    </Slide>
  );
}

/* ---- Problem: the storm ---- */

const T0 = Date.parse(scenario.incident.startedAt);
const WINDOW_S = 4 * 60; /* 500 alerts in about 4 minutes: the clock runs 03:00 to 03:04. */
const TOTAL = 500;
const RACE_MS = 2200;
const RACE_DELAY = 250;

/* Real alerts from the seeded storm, every 8th one in the first 4 minutes: the mix the on-call
   engineer actually sees (web-01, web-02, db-7-01, and srv-5-02's disk). */
const FEED = generateAlertStorm(scenario)
  .map((a) => ({ ...a, s: (Date.parse(a.at) - T0) / 1000 }))
  .filter((a) => a.s < WINDOW_S)
  .filter((_, i) => i % 8 === 0);

/* How many rows the feed keeps mounted; the rest have fallen off the bottom. */
const KEEP = 10;

const clock = (s: number) => new Date(T0 + Math.floor(s) * 1000).toISOString().slice(11, 19);

const PROBLEM_CSS = `
@keyframes opening-row { from { height: 0; opacity: 0; } to { height: 108px; opacity: 1; } }
@keyframes opening-card { from { transform: translateY(-14px) scale(0.98); } to { transform: none; } }
@keyframes opening-ping { 0% { transform: scale(1); opacity: 0.7; } 100% { transform: scale(2.6); opacity: 0; } }
`;

/* 0 to 1, eased out, once. Starts at 1 when the slide opens on its last step (coming back). */
function useRace(still: boolean) {
  const [p, setP] = useState(still ? 1 : 0);
  useEffect(() => {
    if (still) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = performance.now() + RACE_DELAY;
    let raf = 0;
    const tick = (t: number) => {
      const k = reduce ? 1 : Math.max(0, Math.min(1, (t - start) / RACE_MS));
      setP(1 - Math.pow(1 - k, 3));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [still]);
  return p;
}

const Feed = memo(function Feed({ shown, still }: { shown: number; still: boolean }) {
  const rows = FEED.slice(Math.max(0, shown - KEEP), shown).reverse();
  return (
    <div className="flex flex-col">
      {rows.map((a) => {
        const crit = a.severity === "critical";
        return (
          <div key={a.id} className={cn("h-[108px] shrink-0 overflow-hidden", !still && "animate-[opening-row_420ms_cubic-bezier(.2,.8,.2,1)_both]")}>
            <div
              className={cn(
                "flex h-[96px] items-center gap-6 rounded-[22px] border border-white/[0.07] bg-[#151012] px-7",
                !still && "animate-[opening-card_520ms_cubic-bezier(.2,.8,.2,1)_both]",
              )}
            >
              <span aria-hidden className={cn("size-3.5 shrink-0 rounded-full", crit ? "bg-alert shadow-[0_0_16px_rgba(242,85,90,0.7)]" : "bg-gold")} />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-3">
                  <span className="font-mono text-[22px] font-medium text-white">{a.device}</span>
                  <span className="text-[19px] text-white/40">{a.service}</span>
                </div>
                <p className="mt-1 truncate text-[26px] leading-tight tracking-[-0.01em] text-white/75">{a.message}</p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1.5">
                <span className="font-mono text-[20px] text-white/45 tabular-nums">{a.at.slice(11, 19)}</span>
                <span className={cn("font-mono text-[18px] tracking-[0.14em] uppercase", crit ? "text-alert" : "text-gold")}>{a.severity}</span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
});

function Problem({ step }: { step: number }) {
  const [still] = useState(() => step >= 1);
  const p = useRace(still);
  const s = p * WINDOW_S;
  const count = Math.round(p * TOTAL);
  const shown = FEED.filter((a) => a.s <= s).length;
  const told = step >= 1;

  return (
    <Slide tone="storm">
      <style>{PROBLEM_CSS}</style>

      <div
        className="grid flex-1 grid-cols-[600px_1fr] gap-[88px] transition-[opacity,filter,scale] duration-700 ease-[cubic-bezier(.2,.8,.2,1)]"
        style={{ opacity: told ? 0.22 : 1, filter: told ? "blur(6px) saturate(0.6)" : "none", scale: told ? "0.985" : "1" }}
      >
        {/* Left: when, and how many. */}
        <div className="flex flex-col">
          <In>
            <Eyebrow dot="alert">Christmas Eve · Prague-1</Eyebrow>
          </In>
          <In delay={80} className="my-auto">
            <div className="text-[300px] leading-[0.78] font-semibold tracking-[-0.06em] text-alert tabular-nums [text-shadow:0_0_120px_rgba(242,85,90,0.35)]">
              {count}
            </div>
            <p className="mt-10 text-[76px] leading-[1.02] font-semibold tracking-[-0.035em] text-white">
              alerts in
              <br />4 minutes.
            </p>
            {/* The clock, riding the bar from 03:00 to 03:04. */}
            <div className="mt-14">
              <div className="relative h-[6px] rounded-full bg-white/10">
                <div className="absolute inset-y-0 left-0 rounded-full bg-alert" style={{ width: `${p * 100}%` }} />
              </div>
              <div className="relative mt-4 h-[28px]">
                <span className="absolute top-0 font-mono text-[24px] text-white/80 tabular-nums" style={{ left: `${p * 100}%`, translate: `${-p * 100}% 0` }}>
                  {clock(s)}
                </span>
              </div>
            </div>
          </In>
        </div>

        {/* Right: what the on-call engineer sees. */}
        <In delay={160} className="flex min-h-0 flex-col">
          <div className="flex items-center justify-between border-b border-white/10 pb-6">
            <div className="flex items-center gap-4">
              <span aria-hidden className="relative flex size-3.5">
                {!still && <span className="absolute inset-0 rounded-full bg-alert animate-[opening-ping_1.4s_ease-out_3]" />}
                <span className="relative size-3.5 rounded-full bg-alert" />
              </span>
              <span className="font-mono text-[22px] text-alert">{scenario.incident.id}</span>
              <span className="text-[28px] font-medium tracking-[-0.015em] text-white">{scenario.incident.name}</span>
            </div>
            <span className="text-[20px] text-white/40">Better Stack</span>
          </div>
          <div className="relative mt-6 min-h-0 flex-1 overflow-hidden [mask-image:linear-gradient(to_bottom,black_55%,transparent)]">
            <Feed shown={shown} still={still} />
          </div>
        </In>
      </div>

      {/* Next key: the question. */}
      <div
        aria-hidden={!told}
        className="absolute inset-0 flex flex-col items-center justify-center text-center transition-[opacity,translate] duration-700 ease-[cubic-bezier(.2,.8,.2,1)]"
        style={{ opacity: told ? 1 : 0, translate: told ? "0 0" : "0 24px" }}
      >
        <p className="text-[104px] leading-[1.04] font-semibold tracking-[-0.04em] text-white">Every alert is a symptom.</p>
        <p className="mt-4 text-[104px] leading-[1.04] font-semibold tracking-[-0.04em] text-white/45">
          Which one is the <span className="text-alert">cause</span>?
        </p>
      </div>
    </Slide>
  );
}

export const openingSlides: SlideDef[] = [
  {
    id: "cover",
    chapter: "problem",
    title: "Rudolph",
    tone: "night",
    seconds: 6,
    notes: "This is Rudolph. It finds the Grinch in your network before he steals Christmas.",
    render: () => <Cover />,
  },
  {
    id: "problem",
    chapter: "problem",
    title: "500 alerts in 4 minutes",
    tone: "storm",
    steps: 2,
    seconds: 16,
    notes:
      "Christmas Eve, 3 AM. Santa's data center in Prague. Payments stop. In four minutes, Better Stack fires 500 alerts. Every alert is a symptom. Which one is the cause? Finding it usually takes hours.",
    render: (ctx) => <Problem step={ctx.step} />,
  },
];
