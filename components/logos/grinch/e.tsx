import type { GrinchMeta } from "./types";

export const meta: GrinchMeta = {
  name: "Neon Rudolph",
  style: "An original friendly Christmas elf drawn as a single glowing neon line.",
  bg: "#070b08",
  ink: "#ffffff",
  font: "gluten",
};

const LIME = "#a3e635";
const RED = "#ff3b5c";
const SKIN = "#fff1dc";
const W = 11;

type Line = { d: string; c: string };

// Stroked neon tubes, drawn back to front.
const LINES: Line[] = [
  // Elf hat: a tall cone drooping to the right, ending in a little bell.
  { d: "M130 170 C136 112 186 58 248 56 C280 56 304 74 316 100", c: LIME },
  { d: "M272 170 C270 134 262 108 248 92 C270 88 296 94 316 100", c: LIME },
  { d: "M306 130 Q308 106 322 106 Q336 106 338 130 Z", c: SKIN },
  // Long pointed ears.
  { d: "M123 224 Q86 208 56 166 Q64 244 123 270", c: SKIN },
  { d: "M110 236 Q90 224 76 202", c: SKIN },
  { d: "M277 224 Q314 208 344 166 Q336 244 277 270", c: SKIN },
  { d: "M290 236 Q310 224 324 202", c: SKIN },
  // Round face from cuff to cuff.
  { d: "M140 196 A82 80 0 1 0 260 196", c: SKIN },
  // Raised, friendly brows.
  { d: "M148 210 Q164 200 182 208", c: SKIN },
  { d: "M218 208 Q236 200 252 210", c: SKIN },
  // Big round eyes.
  { d: "M150 242 A18 19 0 1 1 186 242 A18 19 0 1 1 150 242 Z", c: SKIN },
  { d: "M214 242 A18 19 0 1 1 250 242 A18 19 0 1 1 214 242 Z", c: SKIN },
  // Button nose.
  { d: "M192 268 Q200 278 208 268", c: SKIN },
  // Rosy cheeks.
  { d: "M134 280 Q146 272 158 280", c: RED },
  { d: "M242 280 Q254 272 266 280", c: RED },
  // Warm open smile.
  { d: "M166 290 Q200 300 234 290 Q226 322 200 322 Q174 322 166 290 Z", c: RED },
  // Hat cuff with elf points.
  {
    d: "M118 174 Q200 160 282 174 L284 192 L256 214 L230 194 L200 216 L170 194 L144 214 L116 192 Z",
    c: RED,
  },
];

// Solid dots: bright green irises and the bell clapper.
const DOTS: { cx: number; cy: number; r: number; c: string }[] = [
  { cx: 170, cy: 240, r: 10, c: LIME },
  { cx: 232, cy: 240, r: 10, c: LIME },
  { cx: 322, cy: 137, r: 5, c: SKIN },
];

const FACE_FILL = "M140 196 A82 80 0 1 0 260 196 Z";

function Tubes({ width, core }: { width: number; core?: boolean }) {
  return (
    <g fill="none" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round">
      {LINES.map((l, i) => (
        <path key={i} d={l.d} stroke={core ? "#ffffff" : l.c} />
      ))}
      {DOTS.map((p, i) => (
        <circle key={`d${i}`} cx={p.cx} cy={p.cy} r={core ? p.r * 0.45 : p.r} fill={core ? "#ffffff" : p.c} stroke="none" />
      ))}
    </g>
  );
}

export default function Art({ uid, className }: { uid: string; className?: string }) {
  const glow = `${uid}-glow`;
  return (
    <svg viewBox="0 0 400 400" className={className} aria-hidden>
      <defs>
        <filter id={glow} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur in="SourceGraphic" stdDeviation="6" />
        </filter>
      </defs>
      <g transform="translate(200 200) scale(1.1) translate(-200 -192)">
        <path d={FACE_FILL} fill={SKIN} opacity="0.06" />
        <g filter={`url(#${glow})`} opacity="0.9">
          <Tubes width={W + 3} />
        </g>
        <Tubes width={W} />
        <g opacity="0.45">
          <Tubes width={3} core />
        </g>
      </g>
    </svg>
  );
}
