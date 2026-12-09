"use client";

import { Eyebrow, In, Slide, Title } from "../parts";
import type { SlideDef } from "../types";

/* STUB: replace with the real slides. Keep ids, chapters, seconds and the spirit of the notes. */
export const demoSlides: SlideDef[] = [
  {
    id: "demo",
    chapter: "demo",
    title: "Live demo",
    tone: "night",
    seconds: 30,
    notes:
      "Let me show you. This is Prague-1, live. The storm hits. I ask Rudolph to find the Grinch in INC-1207. Watch the tool calls. Four seconds later: SW-14.",
    render: () => (
      <Slide>
        <In>
          <Eyebrow dot="gold">Live demo</Eyebrow>
          <Title className="mt-6">Find the Grinch in INC-1207</Title>
        </In>
      </Slide>
    ),
  },
  {
    id: "found",
    chapter: "demo",
    title: "Found: SW-14",
    tone: "pine",
    seconds: 14,
    notes:
      "Switch 14, rack 7. One ACL line flipped from permit to deny at 02:58, by j.novak, no ticket. 64 percent of the alerts sit behind it. Before it rolls back, Rudolph checks the path in IP Fabric, so the fix is safe.",
    render: () => (
      <Slide tone="pine">
        <In>
          <Eyebrow dot="grinch">Found the Grinch</Eyebrow>
          <Title className="mt-6">SW-14 · ACL line 40 · 02:58</Title>
        </In>
      </Slide>
    ),
  },
];
