"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { generateAlertStorm } from "@/lib/alerts";
import { scenario } from "@/lib/scenario";
import { Glass, In, Led, Nose, Slide, Tag, Title } from "../parts";
import type { SlideDef } from "../types";
import { costSlide } from "./opening-cost";
import { grinchSlide } from "./opening-grinch";

/* The opening, told over the team's script (each slide's notes):

   1. eve: "Christmas Eve" and the phone: a Better Stack page lands in the app's glass and rings.
   2. problem: 500 alerts, and four of the real ones from the seeded storm (lib/alerts.ts).
   3. cost (opening-cost.tsx): three published, sourced downtime figures.
   4. grinch (opening-grinch.tsx): 3,881 LEDs, one of them lime. Where's the Grinch?

   The script is spoken, not shown: at most ~10 words on screen per slide. Slides are transparent
   over the shell's living backdrop, so nothing here paints a ground.

   One rise-in per element, then everything stays still (the phone rings once, an LED breathes). */

/* ---- eve ---- */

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

/* The deck's one quiet snowfall: a few slow flakes, mid-fall from the first frame. */
const FLAKES = (() => {
  const r = seeded(1224);
  return Array.from({ length: 28 }, () => {
    const dur = 26 + r() * 22;
    return { x: r() * 100, size: 2 + r() * 2, dur, delay: -r() * dur, drift: Math.round((r() - 0.5) * 90), o: 0.1 + r() * 0.22 };
  });
})();

const EVE_CSS = `
@keyframes opening-snow { from { transform: translate3d(0, -20px, 0); } to { transform: translate3d(var(--drift), 1100px, 0); } }
@keyframes opening-ring {
  0% { opacity: 0; transform: translateY(-36px) scale(0.97); }
  24% { opacity: 1; transform: translateY(0) scale(1); }
  32% { transform: rotate(-1.6deg); }
  40% { transform: rotate(1.6deg); }
  48% { transform: rotate(-1.1deg); }
  56% { transform: rotate(1.1deg); }
  64%, 100% { opacity: 1; transform: none; }
}
@media (prefers-reduced-motion: reduce) { .opening-snow { animation: none !important; } }
`;

/* The whole stage, out from the content box (112px in, 128px down, 104px up). */
function Snow() {
  return (
    <div aria-hidden className="pointer-events-none absolute -inset-x-[112px] -top-[128px] -bottom-[104px] overflow-hidden">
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
              "--drift": `${f.drift}px`,
              animation: `opening-snow ${f.dur}s linear ${f.delay}s infinite`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

function Eve() {
  return (
    <Slide>
      <style>{EVE_CSS}</style>
      <Snow />

      <div className="relative grid flex-1 grid-cols-[900px_600px] items-center justify-between">
        <In>
          <Title size="big">
            Christmas Eve
            <Nose />
          </Title>
        </In>

        {/* The phone lights up: a page from Better Stack, in the app's glass. It rings once. */}
        <div className="relative" style={{ animation: "opening-ring 1700ms cubic-bezier(.2,.8,.2,1) 700ms both" }}>
          <div aria-hidden className="absolute inset-x-[26px] -bottom-[18px] h-full rounded-[20px] border border-white/[0.06] bg-[#0f0f11]/80" />
          <Glass className="relative bg-[#121214]/90 px-8 py-7">
            <div className="flex items-center gap-4">
              <span className="grid size-[44px] place-items-center rounded-[11px] border border-white/10 bg-white/[0.04]">
                <Led state="storm" size={12} pulse />
              </span>
              <span className="text-[21px] text-white/55">Better Stack</span>
              <span className="ml-auto text-[19px] text-white/35">now</span>
            </div>
            <p className="mt-5 text-[30px] leading-[1.25] font-semibold tracking-[-0.015em] text-white">
              <span className="font-mono text-[26px] font-medium">{scenario.incident.id}</span> · Payments API down
            </p>
          </Glass>
        </div>
      </div>
    </Slide>
  );
}

/* ---- problem ---- */

const T0 = Date.parse(scenario.incident.startedAt);
const STORM = generateAlertStorm(scenario);

/* Four real alerts from the storm's first 4 minutes, one per device that fires (web-02, web-01,
   db-7-01, srv-5-02), newest first: every 8th alert, then the latest of each device. */
const SHOWN = STORM.filter((a) => Date.parse(a.at) - T0 < 4 * 60_000)
  .filter((_, i) => i % 8 === 0)
  .reverse()
  .filter((a, i, all) => all.findIndex((b) => b.device === a.device) === i)
  .slice(0, 4);

/* Counts up to `to` once, on arrival. */
function useCount(to: number, ms: number, delay: number) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = performance.now() + delay;
    let raf = 0;
    const tick = (t: number) => {
      const k = reduce ? 1 : Math.max(0, Math.min(1, (t - start) / ms));
      setN(Math.round(to * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, ms, delay]);
  return n;
}

function Problem() {
  const count = useCount(STORM.length, 1400, 300);
  return (
    <Slide>
      <div className="grid flex-1 grid-cols-[640px_860px] items-center justify-between">
        <In className="flex items-baseline gap-6">
          <span className="text-[260px] leading-[0.8] font-semibold tracking-[-0.06em] text-[#f2555a] tabular-nums">{count}</span>
          <span className="text-[48px] font-semibold tracking-[-0.03em] text-white/45">alerts</span>
        </In>

        <In delay={150}>
          <Glass>
            <div className="flex items-center gap-3.5 border-b border-white/[0.08] px-8 py-5">
              <Led state="storm" size={10} pulse />
              <span className="text-[21px] text-white/60">Better Stack</span>
            </div>
            <ul className="divide-y divide-white/[0.06] px-8">
              {SHOWN.map((a, i) => (
                <li key={a.id}>
                  <In delay={320 + i * 90} className="flex items-center gap-5 py-[18px]">
                    <Led state="storm" size={8} />
                    <span className="w-[96px] shrink-0 font-mono text-[18px] text-white/35 tabular-nums">{a.at.slice(11, 19)}</span>
                    <Tag className="w-[124px] shrink-0 justify-center">{a.device}</Tag>
                    <span className="min-w-0 flex-1 truncate font-mono text-[19px] text-white/50">{a.message}</span>
                  </In>
                </li>
              ))}
            </ul>
          </Glass>
        </In>
      </div>
    </Slide>
  );
}

export const openingSlides: SlideDef[] = [
  {
    id: "eve",
    state: "calm",
    chapter: "problem",
    title: "Imagine it's Christmas Eve",
    tone: "dark",
    seconds: 7,
    notes: "Imagine it's Christmas Eve. You're enjoying dinner with your family when suddenly, your phone starts ringing.",
    render: () => <Eve />,
  },
  {
    id: "problem",
    state: "storm",
    chapter: "problem",
    title: "A critical service is down",
    tone: "dark",
    seconds: 6,
    notes: "A critical service is down. 500 alerts. And just like that, your Christmas is ruined.",
    render: () => <Problem />,
  },
  costSlide,
  grinchSlide,
];

