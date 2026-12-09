import type { GrinchMeta } from "./types";

export const meta: GrinchMeta = {
  name: "Classic Rudolph",
  style: "An original friendly elf in a drooping green hat, drawn as a bold flat cartoon sticker.",
  bg: "radial-gradient(circle at 30% 45%, #151c17 0%, #0b0f0d 65%)",
  ink: "#ffffff",
  font: "shrikhand",
};

// Cut lines match the page background so overlapping shapes read as clean separate pieces.
const CUT = "#0b0f0d";
const SKIN = "#f7c9a2";
const SKIN_DARK = "#e39f78";
const CHEEK = "#f28b86";
const GREEN = "#2fae55";
const GREEN_DARK = "#1c7d3a";
const RED = "#e2373c";
const GOLD = "#f6c644";
const MOUTH_IN = "#4a1a16";

const EAR_L = "M102 238 C66 228 30 204 6 174 C16 224 50 272 104 290 Z";
const EAR_R = "M298 238 C334 228 370 204 394 174 C384 224 350 272 296 290 Z";
const EAR_L_IN = "M98 252 C74 244 50 228 32 208 C44 238 66 262 98 274 Z";
const EAR_R_IN = "M302 252 C326 244 350 228 368 208 C356 238 334 262 302 274 Z";

const HAT =
  "M94 172 C114 114 176 54 258 12 C298 38 346 76 374 126 " +
  "C354 118 336 126 324 142 C314 154 306 164 302 172 Z";
const HAT_SIDE = "M374 126 C354 118 336 126 324 142 C314 154 306 164 302 172 L278 172 C292 136 330 110 374 126 Z";

const SMILE = "M156 312 Q200 330 244 312 C238 350 162 350 156 312 Z";
const TONGUE = "M180 336 C190 326 210 326 220 336 C210 343 190 343 180 336 Z";

export default function Art({ className }: { uid: string; className?: string }) {
  return (
    <svg viewBox="0 0 400 400" className={className} aria-hidden>
      <path d={EAR_L} fill={SKIN} />
      <path d={EAR_R} fill={SKIN} />
      <path d={EAR_L_IN} fill={SKIN_DARK} />
      <path d={EAR_R_IN} fill={SKIN_DARK} />

      <circle cx="200" cy="264" r="112" fill={SKIN} stroke={CUT} strokeWidth="8" />

      <ellipse cx="160" cy="262" rx="13" ry="17" fill={CUT} />
      <ellipse cx="240" cy="262" rx="13" ry="17" fill={CUT} />
      <circle cx="165" cy="255" r="5" fill="#ffffff" />
      <circle cx="245" cy="255" r="5" fill="#ffffff" />

      <ellipse cx="128" cy="302" rx="20" ry="13" fill={CHEEK} />
      <ellipse cx="272" cy="302" rx="20" ry="13" fill={CHEEK} />
      <ellipse cx="200" cy="292" rx="13" ry="10" fill={SKIN_DARK} />

      <path d={SMILE} fill={MOUTH_IN} />
      <path d={TONGUE} fill={CHEEK} />

      <g stroke={CUT} strokeWidth="8" strokeLinejoin="round">
        <path d={HAT} fill={GREEN} />
        <path d={HAT_SIDE} fill={GREEN_DARK} stroke="none" />
        <rect x="76" y="148" width="248" height="48" rx="24" fill={RED} />
        <circle cx="372" cy="144" r="22" fill={GOLD} />
      </g>
    </svg>
  );
}
