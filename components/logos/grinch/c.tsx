import type { GrinchMeta } from "./types";

export const meta: GrinchMeta = {
  name: "Rudolph Detective",
  style: "An original friendly Christmas elf peeking through a big gold magnifying glass, drawn in clean flat shapes.",
  bg: "radial-gradient(circle at 30% 50%, #131b16 0%, #0b0f0d 60%)",
  ink: "#ffffff",
  font: "unbounded",
};

const GOLD = "#f5c542";
const SKIN = "#f7c9a3";
const SKIN_DEEP = "#e8a27c";
const HAT = "#2fbf5b";
const RED = "#e8303c";
const DARK = "#2a1a14";
const SNOW = "#ffffff";

export default function Art({ className }: { uid: string; className?: string }) {
  return (
    <svg viewBox="0 0 400 400" className={className} aria-hidden>
      {/* Handle */}
      <path d="M290 296 L376 382" stroke={RED} strokeWidth="34" strokeLinecap="round" />
      <path d="M282 288 L304 310" stroke={GOLD} strokeWidth="40" />

      {/* Glass */}
      <circle cx="180" cy="186" r="148" fill="#bfe6ff" fillOpacity="0.1" />

      {/* Ears */}
      <path d="M112 192 L6 132 C22 200 66 238 116 242 Z" fill={SKIN} />
      <path d="M248 192 L354 132 C338 200 294 238 244 242 Z" fill={SKIN} />

      {/* Face */}
      <circle cx="180" cy="206" r="78" fill={SKIN} />
      <circle cx="132" cy="236" r="13" fill="#ff8fa3" fillOpacity="0.55" />
      <circle cx="228" cy="236" r="13" fill="#ff8fa3" fillOpacity="0.55" />

      {/* Bright eyes, one brow raised in curiosity */}
      <ellipse cx="154" cy="206" rx="10" ry="14" fill={DARK} />
      <ellipse cx="206" cy="206" rx="10" ry="14" fill={DARK} />
      <circle cx="158" cy="200" r="4" fill={SNOW} />
      <circle cx="210" cy="200" r="4" fill={SNOW} />
      <path d="M192 176 Q206 164 222 174" fill="none" stroke={DARK} strokeWidth="6" strokeLinecap="round" />

      {/* Nose and smile */}
      <circle cx="180" cy="228" r="8" fill={SKIN_DEEP} />
      <path d="M150 246 Q180 284 210 246 Z" fill={DARK} strokeLinejoin="round" />

      {/* Lens rim with a glint */}
      <circle cx="180" cy="186" r="148" fill="none" stroke={GOLD} strokeWidth="14" />
      <path d="M86 128 A112 112 0 0 1 132 82" fill="none" stroke={SNOW} strokeOpacity="0.55" strokeWidth="8" strokeLinecap="round" />

      {/* Elf hat poking out of the lens, tip curling right to a bell */}
      <path d="M108 138 C112 84 148 42 200 26 C238 14 272 22 300 48 C270 42 244 52 234 70 C248 90 254 112 254 138 Z" fill={HAT} />
      <rect x="98" y="126" width="164" height="28" rx="14" fill={RED} />
      <circle cx="306" cy="56" r="15" fill={GOLD} />
    </svg>
  );
}
