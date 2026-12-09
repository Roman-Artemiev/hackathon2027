import type { ReactNode } from "react";

/* The pitch deck at /presentation: a 2-minute hackathon pitch for Rudolph (Grok Build Prague).
   One slide at a time on a fixed 1920x1080 stage, scaled to the window (deck.tsx). A slide's
   pixel sizes are the stage's pixels. Nothing scrolls. */

/* The bar's chapters, in the order the pitch is told. */
export type ChapterId = "problem" | "solution" | "demo" | "impact";

export type SlideCtx = {
  /* Where the slide is in its own steps (see SlideDef.steps). Arrow keys walk steps first. */
  step: number;
  setStep: (i: number) => void;
  next: () => void;
  /* Opens a slide by id. */
  goTo: (id: string) => void;
};

export type SlideDef = {
  /* Stable, and in the address (?s=), so a reload lands on the same slide. */
  id: string;
  chapter: ChapterId;
  /* Its line in the overview grid. */
  title: string;
  /* What the stage sits on while the slide shows. */
  tone: Tone;
  /* How many steps the arrow keys walk inside the slide before leaving it. Default 1. */
  steps?: number;
  /* What the presenter says, shown in presenter mode (N). Plain spoken English. */
  notes: string;
  /* Seconds this slide gets in the 2:00 pitch. All slides add up to <= 120. */
  seconds: number;
  render: (ctx: SlideCtx) => ReactNode;
};

/* night: the app's charcoal. storm: charcoal with a cranberry glow (the incident).
   pine: charcoal with an evergreen glow (the fix). */
export type Tone = "night" | "storm" | "pine";
