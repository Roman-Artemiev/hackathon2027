"use client";

import { In, Led, Slide } from "../parts";
import type { SlideDef } from "../types";

/* "It's not just your problem." Three published figures, spoken over, each checked on the
   publisher's own page (December 2026):

   - $600B: Splunk with Oxford Economics, The Hidden Costs of Downtime (newsroom.cisco.com, May 19,
     2026): "the aggregate cost of unplanned downtime for Global 2000 companies has surged to $600
     billion annually".
   - Over $300K an hour: ITIC 2024 Hourly Cost of Downtime Report, Part 1 (itic-corp.com, Sept 3,
     2024): "The average cost of a single hour of downtime now exceeds $300,000 for over 90% of
     mid-size and large enterprises."
   - The top cause: Uptime Institute, Annual Outage Analysis 2026 (report PDF, Figure 11, n=122):
     the most common causes of network-related outages, "Configuration/change management failure
     41%", first of the list. The text: network outages "are driven primarily by configuration and
     change management failures".

   Nothing else on the slide is a number. */

/* Each label at most 4 words; the precise claim sits in the tiny mono source line under it. */
const FIGURES = [
  { figure: "$600B", label: "a year, Global 2000", source: "Splunk and Oxford Economics, 2026" },
  { figure: "$300K+", label: "per hour of downtime", source: "ITIC 2024 · over 90% of mid-size and large firms" },
  { figure: "No. 1", label: "cause: a bad change", source: "Uptime Institute 2026 · network outages, 41%" },
];

function Cost() {
  return (
    <Slide>
      <div className="my-auto grid grid-cols-3 gap-16">
        {FIGURES.map((f, i) => (
          <In key={f.figure} delay={i * 140}>
            <Led state="storm" size={10} />
            <p className="mt-8 text-[136px] leading-[0.86] font-semibold tracking-[-0.055em] text-white tabular-nums">{f.figure}</p>
            <p className="mt-7 text-[34px] leading-[1.2] font-medium tracking-[-0.02em] text-white/55">{f.label}</p>
            <p className="mt-10 max-w-[500px] font-mono text-[16px] leading-6 text-white/30">{f.source}</p>
          </In>
        ))}
      </div>
    </Slide>
  );
}

export const costSlide: SlideDef = {
  id: "cost",
  state: "storm",
  chapter: "problem",
  title: "It's not just your problem",
  tone: "dark",
  seconds: 8,
  notes: "And it's not just your problem. This has already happened to hundreds of companies worldwide, causing massive financial losses.",
  render: () => <Cost />,
};
