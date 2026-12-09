import Image from "next/image";
import { APPLE_SANS } from "./lockup";

export const BRAND_SRC = "/brand/rudolph.png";

export type Shape = "circle" | "squircle" | "ring" | "glow";

/** Rudolph's face, cropped round. */
export function BrandMark({ size, shape = "circle", priority }: { size: number; shape?: Shape; priority?: boolean }) {
  const radius = shape === "squircle" ? size * 0.26 : size / 2;
  const ring = shape === "ring" ? Math.max(2, Math.round(size * 0.05)) : 0;
  return (
    <span
      className="relative inline-block shrink-0"
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        padding: ring,
        background: shape === "ring" ? "linear-gradient(140deg, #ff4d4d, #f5c542 55%, #2fb36b)" : undefined,
        boxShadow:
          shape === "glow"
            ? `0 0 0 ${Math.max(1, Math.round(size * 0.02))}px rgba(255,255,255,.12), 0 ${size * 0.08}px ${size * 0.4}px rgba(230,0,10,.45)`
            : undefined,
      }}
    >
      <span
        className="block size-full overflow-hidden"
        style={{ borderRadius: shape === "squircle" ? radius - ring : "50%", boxShadow: ring ? `0 0 0 ${Math.max(1, ring / 2)}px #0b0c10` : undefined }}
      >
        <Image
          src={BRAND_SRC}
          alt=""
          width={size * 2}
          height={size * 2}
          priority={priority}
          className="size-full scale-[1.06] object-cover"
        />
      </span>
    </span>
  );
}

/** Horizontal lockup: round mark on the left, "Rudolph" on the right. */
export function BrandLockup({ size, shape = "circle", sub, priority }: { size: number; shape?: Shape; sub?: string; priority?: boolean }) {
  return (
    <span className="inline-flex items-center" style={{ gap: Math.round(size * 0.24), fontFamily: APPLE_SANS }}>
      <BrandMark size={size} shape={shape} priority={priority} />
      <span className="flex flex-col whitespace-nowrap text-white">
        <span className="font-semibold leading-none" style={{ fontSize: Math.round(size * 0.46), letterSpacing: "-0.03em" }}>
          Rudolph
        </span>
        {sub && (
          <span
            className="font-medium leading-none text-white/50"
            style={{ fontSize: Math.max(11, Math.round(size * 0.17)), marginTop: Math.round(size * 0.1) }}
          >
            {sub}
          </span>
        )}
      </span>
    </span>
  );
}
