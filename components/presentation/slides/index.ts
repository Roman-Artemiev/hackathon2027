import type { ChapterId, SlideDef } from "../types";
import { closingSlides } from "./closing";
import { demoSlides } from "./demo";
import { insightSlides } from "./insight";
import { openingSlides } from "./opening";
import { stackSlides } from "./stack";

/* The pitch, about 2:00, in the order it is told. The first part follows the team's script
   (~68s of slides), then the live part in the real app (call 10s, 30-second demo), then a short
   ending. Each file owns its slides:
   opening.tsx  eve 7s ("Imagine it's Christmas Eve"), problem 6s (500 alerts), cost 8s (not just
                you: what outages cost), grinch 7s (a Grinch is hiding; how do you find him?)
   insight.tsx  insight 12s (Better Stack: what broke and when; IP Fabric: how the network works
                and what changed; someone must connect the dots), rudolph 28s (meet Rudolph,
                powered by Grok; then the "why" lines over it: back to their families, one Grinch,
                one Christmas, let's go Grinch hunting)
   demo.tsx     live-call 10s, live-demo 30s: the real app, full-window (SlideDef.live)
   stack.tsx    stack 6s: under the hood, what is live
   closing.tsx  close 5s: the result and thank you
   The live part is slides 7 and 8 of 10 (about 70% to 80% of the deck). */
export const slides: SlideDef[] = [...openingSlides, ...insightSlides, ...demoSlides, ...stackSlides, ...closingSlides];

export const chapterLabel: Record<ChapterId, string> = {
  problem: "Problem",
  solution: "Rudolph",
  live: "Live",
  impact: "Result",
};

/* The slide a link opens: the one named, or the cover. */
export const slideFor = (id: string | null) => (id && slides.some((s) => s.id === id) ? id : slides[0].id);
