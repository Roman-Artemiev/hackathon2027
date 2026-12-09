import type { GrinchMeta } from "./types";

export const meta: GrinchMeta = {
  name: "Rudolph Silhouette",
  style: "An original friendly Christmas elf as one flat silhouette with a tall drooping hat and a happy face cut out as negative space.",
  bg: "radial-gradient(circle at 50% 42%, #131b16 0%, #0b0f0d 60%, #070a08 100%)",
  ink: "#ffffff",
  font: "bricolage",
};

const SKIN = "#ffd2a8";
const NOSE = "#f4a97f";
const BLUSH = "#ff8a8a";
const HAT = "#a3e635";
const CUFF = "#ff3b47";
const GOLD = "#ffcc33";

// Long pointed elf ears, bases tucked behind the head.
const EAR_L = "M112 262 C82 250 44 234 10 220 C26 268 60 310 110 326 Z";
const EAR_R = "M288 262 C318 250 356 234 390 220 C374 268 340 310 290 326 Z";

// Tall hat that droops over to the right and ends in a bell.
const HAT_D =
  "M110 190 C126 118 176 42 244 14 C300 -6 338 50 342 128 C330 84 310 58 280 56 C280 96 288 140 296 176 Z";

// Zigzag cuff over the forehead.
const CUFF_D =
  "M94 188 L306 170 L310 206 L290 224 L270 206 L250 228 L230 208 L210 232 L190 210 L170 232 L150 212 L130 230 L112 212 L94 226 Z";

// Negative space: closed happy eyes and a wide open smile.
const EYE_L = "M144 294 Q163 270 182 294";
const EYE_R = "M218 294 Q237 270 256 294";
const SMILE = "M142 330 Q200 356 258 330 Q250 380 200 380 Q150 380 142 330 Z";

export default function Art({ uid, className }: { uid: string; className?: string }) {
  const face = `${uid}-face`;
  const bell = `${uid}-bell`;
  return (
    <svg viewBox="0 0 400 400" className={className} aria-hidden>
      <defs>
        <mask id={face} maskUnits="userSpaceOnUse" x="0" y="0" width="400" height="400">
          <rect width="400" height="400" fill="#fff" />
          <g fill="none" stroke="#000" strokeWidth="14" strokeLinecap="round">
            <path d={EYE_L} />
            <path d={EYE_R} />
          </g>
          <path d={SMILE} fill="#000" />
        </mask>
        <mask id={bell} maskUnits="userSpaceOnUse" x="0" y="0" width="400" height="400">
          <rect width="400" height="400" fill="#fff" />
          <path d="M329 149 L355 149" stroke="#000" strokeWidth="6" strokeLinecap="round" />
        </mask>
      </defs>

      <g fill={SKIN}>
        <path d={EAR_L} />
        <path d={EAR_R} />
        <ellipse cx="200" cy="292" rx="106" ry="104" mask={`url(#${face})`} />
      </g>
      <circle cx="130" cy="330" r="13" fill={BLUSH} />
      <circle cx="270" cy="330" r="13" fill={BLUSH} />
      <ellipse cx="200" cy="314" rx="12" ry="9" fill={NOSE} />

      <path d={HAT_D} fill={HAT} />
      <path d={CUFF_D} fill={CUFF} stroke={CUFF} strokeWidth="8" strokeLinejoin="round" />
      <circle cx="342" cy="140" r="21" fill={GOLD} mask={`url(#${bell})`} />
    </svg>
  );
}
