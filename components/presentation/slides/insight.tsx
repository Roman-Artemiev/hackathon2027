"use client";

import { Eyebrow, In, Slide, Title } from "../parts";
import type { SlideDef } from "../types";

/* STUB: replace with the real slides. Keep ids, chapters, seconds and the spirit of the notes. */
export const insightSlides: SlideDef[] = [
  {
    id: "insight",
    chapter: "solution",
    title: "When + what",
    tone: "night",
    seconds: 14,
    notes:
      "The answer already exists. It is just split across two tools. Better Stack knows when it broke. IP Fabric knows what changed. Nobody joins them. Rudolph does.",
    render: () => (
      <Slide>
        <In>
          <Eyebrow>The insight</Eyebrow>
          <Title className="mt-6">Better Stack knows when. IP Fabric knows what.</Title>
        </In>
      </Slide>
    ),
  },
  {
    id: "how",
    chapter: "solution",
    title: "How it works",
    tone: "night",
    seconds: 18,
    notes:
      "Rudolph is a Grok agent with four tools. It pulls the incident, compares network snapshots from before and after, traces the traffic path, and scores every change. Code picks the suspect. Grok only explains it. So it does not guess.",
    render: () => (
      <Slide>
        <In>
          <Eyebrow>How it works</Eyebrow>
          <Title className="mt-6">Code picks the Grinch. Grok explains.</Title>
        </In>
      </Slide>
    ),
  },
];
