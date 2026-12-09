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
      <span className="flex flex-col whitespace-nowrap" style={{ fontFamily: APPLE_SANS, color }}>
        <span
          className="leading-none"
          style={{ fontWeight: 600, fontSize: Math.round(size * 0.44), letterSpacing: "-0.03em" }}
        >
          Rudolph
        </span>
        <span
          className="leading-none opacity-55"
          style={{ fontWeight: 500, fontSize: Math.max(10, Math.round(size * 0.17)), letterSpacing: "-0.005em", marginTop: Math.round(size * 0.09) }}
        >
          Grinch Hunter
        </span>
      </span>
    </span>
  );
}
