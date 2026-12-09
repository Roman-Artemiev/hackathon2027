"use client";

/* eslint-disable @next/next/no-img-element -- small static sponsor SVGs, as in components/scene/sponsors.tsx */

import type { ReactNode } from "react";
import { Dim, In, Mark, Nose, Slide, Stamp, Title } from "../parts";
import type { SlideDef } from "../types";
import { Count } from "./closing-parts";

/* The pitch's ending, after the live call, the live demo and the stack: one calm slide that reads
   in five seconds and stays up through Q&A. What Rudolph saves, in time and in money, who it was
   built with, and thank you.

   The value story, each figure checked at its source (December 2026):
   - Industry: PagerDuty's survey of 500 IT leaders (press release, June 27, 2024,
     pagerduty.com/newsroom/study-cost-of-incidents): "the average incident takes nearly three hours
     to resolve (175 minutes) while the estimated cost of downtime is $4,537 per minute, meaning each
     incident can cost nearly $794,000." Customer-facing incidents.
   - Rudolph: INC-1207 in the app, storm to verified rollback (mttrSeconds from GET /api/incident,
     lib/incident/state.ts) under 20s (17s and 19s on the demo runs), the root cause in 4.5s on
     Grok 4.20 Fast (lib/agent/models.ts), as timed for the pitch.
   The two are not the same incident, so the slide says hours to seconds, not a multiple, and the
   money is what is at stake per incident, not a saving we claim. */

/* An arrow drawn to the figure's size. */
const Arrow = () => (
  <svg aria-hidden viewBox="0 0 100 60" className="mx-[0.14em] inline-block h-[0.32em] w-[0.5em] align-[0.18em] text-white/30" fill="none">
    <path d="M4 30h88M70 9l22 21-22 21" stroke="currentColor" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/* The value in one row: a hairline, the figure, four words of what it is, a tiny source. The time
   leads: the industry's hours dimmed, Rudolph's seconds in the fixed green. */
const FIGURES: { key: string; value: ReactNode; label: string; source: string }[] = [
  {
    key: "time",
    value: (
      <>
        <Dim>3h</Dim>
        <Arrow />
        <span className="text-[#3ecf7e]">
          &lt;
          <Count to={20} delay={500} ms={900} />s
        </span>
      </>
    ),
    label: "to resolve an incident",
    source: "PagerDuty 2024: 175 min avg · Rudolph, INC-1207 demo: cause 4.5s, verified fix under 20s",
  },
  {
    key: "minute",
    value: (
      <>
        $<Count to={4537} delay={600} ms={900} />
      </>
    ),
    label: "every minute of downtime",
    source: "PagerDuty 2024 · customer-facing incidents",
  },
  {
    key: "incident",
    value: (
      <>
        $<Count to={794} delay={700} ms={900} />K
      </>
    ),
    label: "at stake per incident",
    source: "PagerDuty 2024 · 175 min × $4,537",
  },
];

/* Real logos from public/sponsors, all light on dark. Heights balance their optical size: the xAI
   mark is a square glyph, the rest are wordmarks. */
const SPONSORS = [
  { src: "/sponsors/xai.svg", alt: "xAI", h: 28 },
  { src: "/sponsors/ipfabric.svg", alt: "IP Fabric", h: 24 },
  { src: "/sponsors/betterstack.svg", alt: "Better Stack", h: 20 },
  { src: "/sponsors/mergit.svg", alt: "mergit", h: 26 },
];

function CloseSlide() {
  return (
    <Slide tone="pine">
      <In>
        <Stamp state="fixed">24 Dec · INC-1207 resolved</Stamp>
      </In>

      <div className="my-auto">
        <In delay={80}>
          <Mark size={96} preload />
        </In>
        <In delay={160}>
          <Title size="big" className="mt-12">
            Christmas saved
            <Nose />
            <br />
            <Dim>Thank you</Dim>
          </Title>
        </In>
      </div>

      <In delay={320}>
        <dl className="grid grid-cols-[1.3fr_1fr_1fr] gap-x-16">
          {FIGURES.map((f) => (
            /* The figure first to the eye, its label first to a screen reader. */
            <div key={f.key} className="flex flex-col-reverse justify-end border-t border-white/10 pt-6">
              <dd className="mt-3 max-w-[520px] font-mono text-[15px] leading-[1.5] text-white/30">{f.source}</dd>
              <dt className="mt-2.5 text-[23px] leading-[1.35] text-white/55">{f.label}</dt>
              <dd className="text-[72px] leading-none font-semibold tracking-[-0.04em] whitespace-nowrap text-white tabular-nums">{f.value}</dd>
            </div>
          ))}
        </dl>
      </In>

      <In delay={440} className="mt-14 flex items-center justify-between border-t border-white/10 pt-7">
        <p className="text-[20px] leading-7 text-white/45">Built at Grok Build Prague with</p>
        <ul className="flex items-center gap-14">
          {SPONSORS.map((s) => (
            <li key={s.alt} className="flex opacity-80">
              <img src={s.src} alt={s.alt} style={{ height: s.h }} />
            </li>
          ))}
        </ul>
      </In>
    </Slide>
  );
}

export const closingSlides: SlideDef[] = [
  {
    id: "close",
    chapter: "impact",
    title: "Christmas saved",
    tone: "pine",
    state: "fixed",
    seconds: 5,
    notes: "Hours become seconds. One Grinch caught, Christmas saved. Thank you.",
    render: () => <CloseSlide />,
  },
];
