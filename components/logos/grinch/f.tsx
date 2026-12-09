import type { GrinchMeta } from "./types";

export const meta: GrinchMeta = {
  name: "Rudolph App Icon",
  style: "An original friendly Christmas elf with long pointed ears and a belled hat, rising from a dark rounded app icon tile.",
  bg: "radial-gradient(circle at 50% 40%, #141b17 0%, #0b0f0d 60%, #070908 100%)",
  ink: "#ffffff",
  font: "bricolage",
};

const TILE_TOP = "#255a37";
const TILE_BOTTOM = "#10291a";
const SKIN = "#f8cba6";
const SKIN_SHADE = "#eeb28a";
const CHEEK = "#f4878f";
const EYE = "#1c2a20";
const MOUTH = "#5b1f2c";
const TONGUE = "#f27c8c";
const RED = "#e8363f";
const CUFF = "#46c96f";
const GOLD = "#f6c544";
const SNOW = "#ffffff";

// Tile: x 16..356, y 44..384. The hat tip and its bell break out of the top right corner.
const TILE = { x: 16, y: 44, w: 340, h: 340, r: 84 };

const EAR_L = "M90 270 Q52 244 24 184 Q74 206 102 238 Z";
const EAR_R = "M282 270 Q320 244 348 184 Q298 206 270 238 Z";

const HAT = "M94 170 C104 106 150 70 206 64 C252 60 296 50 334 34 C318 76 288 118 282 170 Z";
const CUFF_PATH =
  "M78 164 L294 164 L294 186 L276 204 L258 186 L240 204 L222 186 L204 204 L186 186 " +
  "L168 204 L150 186 L132 204 L114 186 L96 204 L78 186 Z";

const SMILE = "M138 308 Q186 322 234 308 Q228 358 186 358 Q144 358 138 308 Z";
const TEETH = "M144 312 Q186 324 228 312 L226 322 Q186 334 146 322 Z";
const TONGUE_PATH = "M160 346 Q186 330 212 346 Q200 358 186 358 Q172 358 160 346 Z";

export default function Art({ uid, className }: { uid: string; className?: string }) {
  const tile = `${uid}-tile`;
  const clip = `${uid}-clip`;
  return (
    <svg viewBox="0 0 400 400" className={className} aria-hidden>
      <defs>
        <linearGradient id={tile} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={TILE_TOP} />
          <stop offset="1" stopColor={TILE_BOTTOM} />
        </linearGradient>
        <clipPath id={clip}>
          <rect x={TILE.x} y={TILE.y} width={TILE.w} height={TILE.h} rx={TILE.r} />
        </clipPath>
      </defs>

      <g transform="translate(10 0)">
        <rect
          x={TILE.x}
          y={TILE.y}
          width={TILE.w}
          height={TILE.h}
          rx={TILE.r}
          fill={`url(#${tile})`}
          stroke="#a3dc4a"
          strokeOpacity={0.32}
          strokeWidth={2}
        />

        {/* face and long pointed ears, rising from the bottom of the tile */}
        <g clipPath={`url(#${clip})`}>
          <path d={EAR_L} fill={SKIN_SHADE} />
          <path d={EAR_R} fill={SKIN_SHADE} />
          <ellipse cx="186" cy="284" rx="110" ry="108" fill={SKIN} />
        </g>

        {/* rosy cheeks */}
        <ellipse cx="122" cy="300" rx="19" ry="12" fill={CHEEK} opacity={0.75} />
        <ellipse cx="250" cy="300" rx="19" ry="12" fill={CHEEK} opacity={0.75} />

        {/* bright eyes */}
        <ellipse cx="152" cy="260" rx="15" ry="18" fill={EYE} />
        <ellipse cx="220" cy="260" rx="15" ry="18" fill={EYE} />
        <circle cx="157" cy="253" r="5.5" fill={SNOW} />
        <circle cx="225" cy="253" r="5.5" fill={SNOW} />

        <ellipse cx="186" cy="290" rx="11" ry="8" fill={SKIN_SHADE} />

        {/* big smile */}
        <path d={SMILE} fill={MOUTH} />
        <path d={TONGUE_PATH} fill={TONGUE} />
        <path d={TEETH} fill={SNOW} />

        {/* elf hat: red cone, green zigzag cuff, golden bell */}
        <path d={HAT} fill={RED} />
        <path d={CUFF_PATH} fill={CUFF} stroke={CUFF} strokeWidth={6} strokeLinejoin="round" />
        <circle cx="336" cy="40" r="27" fill={GOLD} />
        <path d="M310 38 Q336 46 362 38 M336 46 L336 64" fill="none" stroke="#b5841e" strokeWidth={5} strokeLinecap="round" />
        <circle cx="326" cy="28" r="5" fill={SNOW} opacity={0.6} />
      </g>
    </svg>
  );
}
