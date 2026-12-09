import type { ComponentType } from "react";

// Apple-style system stack; falls back to Geist off-Mac.
export const APPLE_SANS =
  '-apple-system, "SF Pro Display", BlinkMacSystemFont, var(--font-geist-sans), "Helvetica Neue", sans-serif';

type Props = {
  Art: ComponentType<{ uid: string; className?: string }>;
  uid: string;
  /** Mark height in px; the wordmark scales from it. */
  size: number;
  color?: string;
};

/** Horizontal lockup: mascot on the left, wordmark on the right. */
export function Lockup({ Art, uid, size, color = "#ffffff" }: Props) {
  return (
    <span className="inline-flex items-center" style={{ gap: Math.round(size * 0.2) }}>
      <span className="block shrink-0" style={{ width: size, height: size }}>
        <Art uid={uid} className="block size-full" />
      </span>
      <span
        className="whitespace-nowrap leading-none"
        style={{ fontFamily: APPLE_SANS, fontWeight: 600, fontSize: Math.round(size * 0.46), letterSpacing: "-0.03em", color }}
      >
        Rudolph
      </span>
    </span>
  );
}
