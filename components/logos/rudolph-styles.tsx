// Rudolph, one original elf drawn in six rendering styles.
// All share the same geometry (viewBox 0 0 240 260) so they line up in a lockup.
import { PAGE, Rudolph } from "./rudolph";

type ArtProps = { uid: string; className?: string };

const EAR_L = "M70 158 Q44 138 28 112 Q34 156 72 184 Z";
const EAR_R = "M170 158 Q196 138 212 112 Q206 156 168 184 Z";
const CONE = "M76 120 C 86 88, 102 62, 126 52 C 144 46, 162 50, 174 62 C 160 62, 150 68, 148 80 C 158 94, 164 108, 166 120 Z";
const CUFF =
  "M62 110 H178 Q182 110 182 114 V121 L170 137 L158 121 L146 137 L134 121 L120 139 L106 121 L94 137 L82 121 L70 137 L58 121 V114 Q58 110 62 110 Z";
const CUFF_LINE = "M58 121 L70 137 L82 121 L94 137 L106 121 L120 139 L134 121 L146 137 L158 121 L170 137 L182 121";
const SMILE = "M106 188 Q120 198 134 188";

/* 1. Silhouette: black elf in a lavender tile, head melts into the page. */
export function SilhouetteArt({ className }: ArtProps) {
  return <Rudolph mood="idle" className={className} />;
}

/* 2. Blob: one solid white shape, face cut out. */
export function BlobArt({ className }: ArtProps) {
  const W = "#f4f6ff";
  return (
    <svg viewBox="0 0 240 260" className={className} aria-hidden>
      <path d={EAR_L} fill={W} />
      <path d={EAR_R} fill={W} />
      <circle cx="120" cy="178" r="58" fill={W} />
      <path d={CONE} fill={W} />
      <path d={CUFF} fill={W} stroke={PAGE} strokeWidth={6} strokeLinejoin="round" />
      <circle cx="182" cy="64" r="12" fill={W} stroke={PAGE} strokeWidth={6} />
      <ellipse cx="98" cy="166" rx="9" ry="12" fill={PAGE} />
      <ellipse cx="142" cy="166" rx="9" ry="12" fill={PAGE} />
      <path d={SMILE} stroke={PAGE} strokeWidth={7} strokeLinecap="round" fill="none" />
    </svg>
  );
}

/* 3. Glass: soft glossy head with a glowing visor face. */
export function GlassArt({ uid, className }: ArtProps) {
  const id = (s: string) => `${uid}-${s}`;
  return (
    <svg viewBox="0 0 240 260" className={className} aria-hidden>
      <defs>
        <radialGradient id={id("skin")} cx="38%" cy="30%" r="80%">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset=".45" stopColor="#d3d9ff" />
          <stop offset="1" stopColor="#8e98ea" />
        </radialGradient>
        <linearGradient id={id("hat")} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff8a94" />
          <stop offset="1" stopColor="#c21f3a" />
        </linearGradient>
        <linearGradient id={id("cuff")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#c9d0f5" />
        </linearGradient>
        <radialGradient id={id("bell")} cx="35%" cy="30%" r="75%">
          <stop offset="0" stopColor="#fff3c2" />
          <stop offset="1" stopColor="#e0a21b" />
        </radialGradient>
        <filter id={id("glow")} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="4" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <filter id={id("soft")} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="8" />
        </filter>
      </defs>
      <ellipse cx="120" cy="248" rx="62" ry="7" fill="#8e98ea" opacity=".35" filter={`url(#${id("soft")})`} />
      <path d={EAR_L} fill={`url(#${id("skin")})`} />
      <path d={EAR_R} fill={`url(#${id("skin")})`} />
      <circle cx="120" cy="178" r="58" fill={`url(#${id("skin")})`} />
      <path d={CONE} fill={`url(#${id("hat")})`} />
      <path d={CUFF} fill={`url(#${id("cuff")})`} />
      <circle cx="182" cy="64" r="11" fill={`url(#${id("bell")})`} />
      <rect x="74" y="148" width="92" height="46" rx="23" fill="#1b1744" />
      <rect x="74" y="148" width="92" height="46" rx="23" fill="none" stroke="#a9b1ff" strokeOpacity=".5" strokeWidth={2} />
      <g fill="#b8f05a" filter={`url(#${id("glow")})`}>
        <rect x="93" y="160" width="12" height="20" rx="6" />
        <rect x="135" y="160" width="12" height="20" rx="6" />
      </g>
      <ellipse cx="96" cy="64" rx="8" ry="16" fill="#fff" opacity=".35" transform="rotate(30 96 64)" />
    </svg>
  );
}

/* 4. Neon: glowing single-weight lines. */
export function NeonArt({ uid, className }: ArtProps) {
  const glow = `${uid}-glow`;
  const s = { fill: "none", strokeWidth: 7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <svg viewBox="0 0 240 260" className={className} aria-hidden>
      <defs>
        <filter id={glow} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="5" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <g filter={`url(#${glow})`}>
        <g stroke="#b8f05a" {...s}>
          <path d="M65 160 Q44 138 28 112 Q34 156 63 186" />
          <path d="M175 160 Q196 138 212 112 Q206 156 177 186" />
          <path d="M77 139 A58 58 0 1 0 163 139" />
          <path d={SMILE} />
        </g>
        <g fill="#b8f05a">
          <circle cx="98" cy="166" r="7" />
          <circle cx="142" cy="166" r="7" />
        </g>
        <path d={CONE} stroke="#ff4d6d" {...s} />
        <path d={CUFF_LINE} stroke="#ffffff" {...s} />
        <circle cx="182" cy="64" r="9" stroke="#ffd34d" {...s} />
      </g>
    </svg>
  );
}

/* 5. Flat color: classic app icon, elf rising out of a pine tile. */
export function FlatArt({ uid, className }: ArtProps) {
  const clip = `${uid}-tile`;
  const SKIN = "#f3c9a5";
  const TILE = "#0f3d2a";
  return (
    <svg viewBox="0 0 240 260" className={className} aria-hidden>
      <defs>
        <clipPath id={clip}>
          <rect x="20" y="20" width="200" height="200" rx="52" />
        </clipPath>
      </defs>
      <rect x="20" y="20" width="200" height="200" rx="52" fill={TILE} />
      <g clipPath={`url(#${clip})`}>
        <path d={EAR_L} fill={SKIN} />
        <path d={EAR_R} fill={SKIN} />
        <circle cx="120" cy="178" r="58" fill={SKIN} />
        <circle cx="86" cy="186" r="9" fill="#f29a9a" />
        <circle cx="154" cy="186" r="9" fill="#f29a9a" />
        <circle cx="98" cy="166" r="8" fill="#1c1410" />
        <circle cx="142" cy="166" r="8" fill="#1c1410" />
        <path d={SMILE} stroke="#1c1410" strokeWidth={6} strokeLinecap="round" fill="none" />
      </g>
      <path d={CONE} fill="#e5484d" />
      <path d={CUFF} fill="#ffffff" stroke={TILE} strokeWidth={4} strokeLinejoin="round" />
      <circle cx="182" cy="64" r="11" fill="#f5c542" stroke={TILE} strokeWidth={4} />
    </svg>
  );
}

/* 6. Pixel: 16x16 retro sprite. */
const PIXELS = [
  "..........YY....",
  ".........GYY....",
  "........GG......",
  ".......GGG......",
  "......GGGGG.....",
  ".....GGGGGG.....",
  "....GGGGGGGG....",
  "...GGGGGGGGGG...",
  "..WRWRWRWRWRWR..",
  "S..SSSSSSSSSS..S",
  ".S.SSSSSSSSSS.S.",
  "..SSSKSSSSKSSS..",
  "..SPSSSSSSSSPS..",
  "...SSSMMMMSSS...",
  "....SSSSSSSS....",
  ".....SSSSSS.....",
];
const PIXEL_COLORS: Record<string, string> = {
  G: "#2fbf71",
  Y: "#f5c542",
  W: "#ffffff",
  R: "#e5484d",
  S: "#f3c9a5",
  K: "#0b0c10",
  P: "#f29a9a",
  M: "#7a2e2e",
};

export function PixelArt({ className }: ArtProps) {
  const px = 15;
  return (
    <svg viewBox="0 0 240 260" className={className} shapeRendering="crispEdges" aria-hidden>
      <g transform="translate(0 10)">
        {PIXELS.flatMap((row, y) =>
          [...row].map((c, x) =>
            c === "." ? null : <rect key={`${x}-${y}`} x={x * px} y={y * px} width={px} height={px} fill={PIXEL_COLORS[c]} />,
          ),
        )}
      </g>
    </svg>
  );
}

export const STYLES = [
  { id: "silhouette", name: "Silhouette", note: "Bold black cutout in a lavender tile.", Art: SilhouetteArt },
  { id: "blob", name: "White blob", note: "One solid shape, face as negative space.", Art: BlobArt },
  { id: "glass", name: "Soft glass", note: "Glossy head with a glowing visor face.", Art: GlassArt },
  { id: "neon", name: "Neon", note: "Single-weight glowing lines.", Art: NeonArt },
  { id: "flat", name: "Flat color", note: "Classic app icon, rising out of a pine tile.", Art: FlatArt },
  { id: "pixel", name: "Pixel", note: "16 by 16 retro sprite.", Art: PixelArt },
];
