import type { ChapterId, SlideDef } from "../types";
import { closingSlides } from "./closing";
import { demoSlides } from "./demo";
import { insightSlides } from "./insight";
import { openingSlides } from "./opening";

/* The 2-minute pitch, in the order it is told. Each file owns its slides:
   opening.tsx  cover, problem (the 500-alert storm)
   insight.tsx  insight (when vs what), how it works (Grok + 4 tools, code picks, Grok explains)
   demo.tsx     live demo, found the Grinch (SW-14 diff, blast radius, safe rollback)
   closing.tsx  the phone call, the numbers, thank you */
export const slides: SlideDef[] = [...openingSlides, ...insightSlides, ...demoSlides, ...closingSlides];

export const chapterLabel: Record<ChapterId, string> = {
  problem: "Problem",
  solution: "Rudolph",
  demo: "Demo",
  impact: "Impact",
};

/* The slide a link opens: the one named, or the cover. */
export const slideFor = (id: string | null) => (id && slides.some((s) => s.id === id) ? id : slides[0].id);
