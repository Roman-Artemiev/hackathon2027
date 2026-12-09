import type { GrinchMeta } from "./types";

export const meta: GrinchMeta = {
  name: "Flat Rudolph",
  style:
    "A friendly original elf built from a few flat geometric shapes with no outlines.",
  bg: "linear-gradient(160deg, #0b0f0d 0%, #111915 100%)",
  ink: "#ffffff",
  font: "unbounded",
};

const SKIN = "#f7cfa6";
const SHADE = "#eab68b";
const INK = "#2b1d16";

export default function Art({
  uid,
  className,
}: {
  uid: string;
  className?: string;
}) {
  const clip = `${uid}-face`;
  return (
    <svg viewBox="0 0 400 400" className={className} aria-hidden>
      <defs>
        <clipPath id={clip}>
          <circle cx="200" cy="262" r="104" />
        </clipPath>
      </defs>
      <g transform="translate(200 200) scale(1.04) translate(-200 -183)">
        {/* ears */}
        <path d="M108 224 L22 176 L110 298 Z" fill={SKIN} />
        <path d="M100 236 L48 204 L104 280 Z" fill="#f2a48c" />
        <path d="M292 224 L378 176 L290 298 Z" fill={SHADE} />
        <path d="M300 236 L352 204 L296 280 Z" fill="#e8937b" />

        {/* face with one shade plane */}
        <circle cx="200" cy="262" r="104" fill={SKIN} />
        <path
          d="M240 150 Q296 262 240 370 L320 370 L320 150 Z"
          fill={SHADE}
          clipPath={`url(#${clip})`}
        />

        {/* eyes, cheeks, nose, smile */}
        <circle cx="164" cy="256" r="11" fill={INK} />
        <circle cx="236" cy="256" r="11" fill={INK} />
        <circle cx="168" cy="252" r="3.5" fill="#ffffff" />
        <circle cx="240" cy="252" r="3.5" fill="#ffffff" />
        <circle cx="138" cy="292" r="16" fill="#ff8a80" opacity="0.65" />
        <circle cx="262" cy="292" r="16" fill="#ff8a80" opacity="0.65" />
        <circle cx="200" cy="282" r="8" fill="#e9a27a" />
        <path
          d="M174 304 Q200 312 226 304 Q222 332 200 334 Q178 332 174 304 Z"
          fill={INK}
        />

        {/* hat */}
        <path
          d="M128 180 L150 206 L166 186 L184 210 L200 188 L216 210 L234 186 L250 206 L272 180 Z"
          fill="#c0632e"
        />
        <path d="M100 168 L300 168 L258 14 Z" fill="#2fbf71" />
        <path d="M208 168 L300 168 L258 14 Z" fill="#23985a" />
        <rect x="88" y="150" width="224" height="38" rx="19" fill="#e5303f" />
        <circle cx="258" cy="14" r="15" fill="#f6c445" />
      </g>
    </svg>
  );
}
