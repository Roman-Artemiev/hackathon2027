"use client";

/* eslint-disable @next/next/no-img-element -- small static sponsor SVGs, as in components/scene/sponsors.tsx */

import type { ReactNode } from "react";
import { In, Mark, Slide, Stamp } from "../parts";
import type { SlideDef } from "../types";
import { Count } from "./closing-parts";

/* The pitch's ending, after the live call, the live demo and the stack: one calm slide that reads
   in five seconds and stays up through Q&A. What Rudolph saves, in time and in money, who it was
   built with, and thank you.

   The value story (December 2026). The claim is a multiple, not an exact time, because how much
   Rudolph saves depends on how much of an incident goes to finding the cause, which is the part he
   does in seconds. Resolution gets 1 / (1 - f) times faster when a share f of it was finding the
   cause: f = 1/2 gives 2x, 2/3 gives 3x, 80% gives 5x. "3x" is the middle of what is reported:
   - NETSCOUT, Cisco Live 2025 survey of 319 IT professionals (netscout.com/blog/how-break-away-
     legacy-troubleshooting-and-accelerate-mttr, Sept 22, 2025): "More than 70 percent of the
     respondents reported 25 to 75 percent of the overall resolution time was spent in the MTTK
     stage, and 8.8 percent indicated it was more than 75 percent of the time."
   - New Relic (newrelic.com/blog/observability/how-to-improve-mttr, May 6, 2026), citing The
     Visible Ops Handbook: "roughly 80% of MTTR is spent just identifying which change or component
     caused the outage in the first place."
   The savings apply 3x to PagerDuty's averages (press release, June 27, 2024,
   pagerduty.com/newsroom/study-cost-of-incidents): "the average incident takes nearly three hours
   to resolve (175 minutes) while the estimated cost of downtime is $4,537 per minute." 3x faster
   leaves 58 of 175 minutes: about 117 minutes (~2h) saved, x $4,537 = about $530K per incident.
   They are estimates and the slide says so. Rudolph's own run (INC-1207, cause in 4.5s, verified
   rollback under 20s) is why the cause step can count as seconds. */

/* The value in one row: a hairline, the figure, a few words of what it is, a tiny source. The
   multiple leads, in the fixed green; the two savings follow from it. */
const FIGURES: { key: string; value: ReactNode; label: string; source: string }[] = [
  {
    key: "faster",
    value: (
      <span className="text-[#3ecf7e]">
        <Count to={3} delay={500} ms={700} />×
      </span>
    ),
    label: "faster to resolve",
    source: "cause found in seconds · finding it is 25–80% of an incident (NETSCOUT 2025, Visible Ops)",
  },
  {
    key: "time",
    value: (
      <>
        ~<Count to={2} delay={600} ms={700} />h
      </>
    ),
    label: "saved per incident",
    source: "estimate · PagerDuty 2024 average incident, 175 min, at 3×",
  },
  {
    key: "money",
    value: (
      <>
        ~$<Count to={530} delay={700} ms={900} />K
      </>
    ),
    label: "saved per incident",
    source: "estimate · ~117 min × $4,537 per minute (PagerDuty 2024)",
  },
];

/* The team, linked from the QR codes. */
const PEOPLE = [
  { name: "Yurii Tovarnytskyi", qr: "/presentation/qr-yurii.svg" },
  { name: "Roman Artemiev", qr: "/presentation/qr-roman.svg" },
];

/* A QR code on its white tile. */
function Code({ src, size, alt }: { src: string; size: number; alt: string }) {
  return (
    <div className="rounded-[18px] bg-white p-3 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.8)]">
      <img src={src} alt={alt} width={size} height={size} className="block" style={{ width: size, height: size }} />
    </div>
  );
}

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

      {/* Where to find us: the app and the two of us, as QR codes the room can scan off the screen.
          Dark modules on white, so they read from the back of a room; public/presentation/qr-*.svg,
          each checked to decode to its link. */}
      <div className="my-auto flex items-end gap-16">
        <In delay={80}>
          <Code src="/presentation/qr-app.svg" size={232} alt="QR code: noetia.org" />
          <div className="mt-6 flex items-center gap-3.5">
            <Mark size={40} preload />
            <div>
              <p className="text-[28px] leading-none font-semibold tracking-[-0.03em] text-white">Try Rudolph</p>
              <p className="mt-2 font-mono text-[18px] leading-none text-white/50">noetia.org</p>
            </div>
          </div>
        </In>
        {PEOPLE.map((who, i) => (
          <In key={who.name} delay={180 + i * 100}>
            <Code src={who.qr} size={164} alt={`QR code: ${who.name} on LinkedIn`} />
            <p className="mt-6 text-[24px] leading-none font-semibold tracking-[-0.02em] text-white">{who.name}</p>
            <p className="mt-2 font-mono text-[18px] leading-none text-white/50">LinkedIn</p>
          </In>
        ))}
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
    title: "Try it · thank you",
    tone: "pine",
    state: "fixed",
    seconds: 5,
    notes: "Three times faster, about two hours saved every incident. Scan to try Rudolph or find us on LinkedIn. Thank you.",
    render: () => <CloseSlide />,
  },
];
