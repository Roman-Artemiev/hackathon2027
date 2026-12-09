"use client";

import { Eyebrow, In, Slide, Title } from "../parts";
import type { SlideDef } from "../types";

/* STUB: replace with the real slides. Keep ids, chapters, seconds and the spirit of the notes. */
export const openingSlides: SlideDef[] = [
  {
    id: "cover",
    chapter: "problem",
    title: "Rudolph",
    tone: "night",
    seconds: 6,
    notes: "Hi. This is Rudolph. It finds the Grinch in your network before he steals Christmas.",
    render: () => (
      <Slide>
        <In>
          <Eyebrow dot="grinch">Grok Build Prague</Eyebrow>
          <Title className="mt-6">Rudolph</Title>
        </In>
      </Slide>
    ),
  },
  {
    id: "problem",
    chapter: "problem",
    title: "500 alerts in 4 minutes",
    tone: "storm",
    seconds: 16,
    notes:
      "Christmas Eve, 3 AM. Santa's data center in Prague. Payments stop. In four minutes Better Stack fires 500 alerts. Every one is a symptom, not the cause. The on-call engineer has to find the one change that did it. That usually takes hours.",
    render: () => (
      <Slide tone="storm">
        <In>
          <Eyebrow dot="alert">Christmas Eve · 03:00</Eyebrow>
          <Title className="mt-6">500 alerts in 4 minutes</Title>
        </In>
      </Slide>
    ),
  },
];
