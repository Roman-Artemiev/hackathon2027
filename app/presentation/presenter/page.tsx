import type { Metadata } from "next";
import { Presenter } from "@/components/presentation/presenter";

export const metadata: Metadata = {
  title: "Rudolph · Presenter",
  description: "Notes, next slide and the two-minute clock, in step with the deck.",
  robots: { index: false, follow: false },
};

/* The presenter's view of the pitch, for the laptop while the deck is on the projector. */
export default function PresenterPage() {
  return <Presenter />;
}
