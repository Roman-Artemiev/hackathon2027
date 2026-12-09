import type { ReactNode } from "react";

/* The pitch deck at /presentation: a 2-minute hackathon pitch for Rudolph (Grok Build Prague), in
   Rudolph's own visual language (parts.tsx): the app's charcoal, Geist, the red-nose dot, incident
   log timestamps, the LED garland. One slide at a time on a fixed 1920x1080 stage, scaled to the window
   (deck.tsx). A slide's pixel sizes are the stage's pixels. Nothing scrolls.

   The pitch, about 1:52: slides for ~72s, then the live part (~40s: the phone call, then the
   30-second product demo, both in the real app at "/", shown full-window inside the deck), then
   the result and thank you. */

/* The bar's chapters, in the order the pitch is told. */
export type ChapterId = "problem" | "solution" | "live" | "impact";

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
  /* Seconds this slide gets in the pitch. */
  seconds: number;
  /* A live slide shows the real app ("/") full-window instead of the stage. The shell keeps one
     iframe of the app alive across live slides (mounted a little before the first, so the 3D
     scene is warm) and draws the slide's render() as a small overlay on top of it. */
  live?: boolean;
  /* Live slides only: what the presenter's keys do in the app. `onForward` runs when the deck
     arrives here by Next from the slide before (the clicker, the arrows, the presenter window, the
     live pill); `onBack` runs when the deck leaves here by Back. Jumps (overview, Home/End, a link)
     run neither, so nothing fires by surprise. */
  onForward?: () => void;
  onBack?: () => void;
  /* What to do on a live slide, shown big to the presenter (N, P): "Press Call in the app". */
  cue?: string;
  /* Where the story is on this slide: its LED colour in the garland and the overview. Default calm. */
  state?: LedState;
  render: (ctx: SlideCtx) => ReactNode;
};

/* dark: the app's charcoal (the default: the deck and the live app are one surface).
   pine: the same charcoal with a little evergreen, for the ending.
   paper: a light beat; avoid unless a slide truly needs it. */
export type Tone = "paper" | "dark" | "pine";

export type LedState = "calm" | "storm" | "hunt" | "found" | "fixed";
