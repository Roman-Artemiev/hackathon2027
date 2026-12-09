import type { Metadata } from "next";
import { Deck } from "@/components/presentation/deck";

export const metadata: Metadata = {
  title: "Rudolph · Pitch",
  description: "500 alerts → 1 Grinch → 1 click. The 2-minute pitch.",
  robots: { index: false, follow: false },
};

/* The pitch as slides. No app shell: the deck is the whole page. */
export default function PresentationPage() {
  return (
    <main>
      <Deck />
    </main>
  );
}
