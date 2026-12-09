"use client";

import { Eyebrow, In, Slide, Title } from "../parts";
import type { SlideDef } from "../types";

/* STUB: replace with the real slides. Keep ids, chapters, seconds and the spirit of the notes. */
export const closingSlides: SlideDef[] = [
  {
    id: "call",
    chapter: "impact",
    title: "It calls you",
    tone: "night",
    seconds: 10,
    notes: "And it calls you. Telnyx and ElevenLabs. Six seconds on the phone: what broke, what changed, what to do.",
    render: () => (
      <Slide>
        <In>
          <Eyebrow dot="ok">On call</Eyebrow>
          <Title className="mt-6">Then it calls you</Title>
        </In>
      </Slide>
    ),
  },
  {
    id: "numbers",
    chapter: "impact",
    title: "500 → 1 → 1",
    tone: "night",
    seconds: 8,
    notes: "500 alerts. One cause. One click. Under five seconds, on real APIs, and every pick is deterministic and tested.",
    render: () => (
      <Slide>
        <In>
          <Eyebrow>Impact</Eyebrow>
          <Title className="mt-6">500 alerts → 1 Grinch → 1 click</Title>
        </In>
      </Slide>
    ),
  },
  {
    id: "close",
    chapter: "impact",
    title: "Thank you",
    tone: "pine",
    seconds: 4,
    notes: "Rudolph. Christmas saved. Thank you.",
    render: () => (
      <Slide tone="pine">
        <In>
          <Title>Christmas saved.</Title>
        </In>
      </Slide>
    ),
  },
];
