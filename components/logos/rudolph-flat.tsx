// Rudolph, flat-color illustration. One parametric elf, six iterations.
// viewBox 0 0 240 260, same geometry as the other Rudolph marks.

type Expr = "smile" | "grin" | "wink";
type Tile = "none" | "square" | "circle";

type Opts = {
  tile: Tile;
  tileColor?: string;
  /** Clip the head to the tile so he rises out of it. */
  clip?: boolean;
  hat: string;
  hatShade: string;
  cuff: string;
  bell: string;
  hair?: string;
  freckles?: boolean;
  expr: Expr;
  tilt?: number;
  tunic?: string;
  magnifier?: boolean;
  sticker?: boolean;
  snow?: boolean;
};

const SKIN = "#f6cfae";
const SKIN_SHADE = "#e3ad89";
const EAR_IN = "#ec9f8f";
const INK = "#2a1a14";

const EAR_L = "M70 158 Q44 138 28 112 Q34 156 72 184 Z";
const EAR_R = "M170 158 Q196 138 212 112 Q206 156 168 184 Z";
const EAR_L_IN = "M68 160 Q50 146 40 130 Q46 156 70 174 Z";
const EAR_R_IN = "M172 160 Q190 146 200 130 Q194 156 170 174 Z";
const CONE = "M76 120 C 86 88, 102 62, 126 52 C 144 46, 162 50, 174 62 C 160 62, 150 68, 148 80 C 158 94, 164 108, 166 120 Z";
const CONE_SHADE = "M126 52 C 144 46, 162 50, 174 62 C 160 62, 150 68, 148 80 C 158 94, 164 108, 166 120 L 140 120 C 140 98, 132 74, 126 52 Z";
const CUFF =
  "M62 110 H178 Q182 110 182 114 V121 L170 137 L158 121 L146 137 L134 121 L120 139 L106 121 L94 137 L82 121 L70 137 L58 121 V114 Q58 110 62 110 Z";
const BANGS = "M72 132 Q82 152 96 140 Q106 156 120 142 Q134 156 144 140 Q158 152 168 132 Z";

function Face({ expr, freckles, uid }: { expr: Expr; freckles?: boolean; uid: string }) {
  const eye = (x: number) => (
    <g key={x}>
      <ellipse cx={x} cy={166} rx={7.5} ry={9} fill={INK} />
      <circle cx={x + 2.5} cy={162.5} r={2.6} fill="#fff" />
    </g>
  );
  return (
    <g>
      {/* brows */}
      <path d="M88 150 Q97 146 106 150" stroke={INK} strokeWidth={3.5} strokeLinecap="round" fill="none" />
      <path d="M134 150 Q143 146 152 150" stroke={INK} strokeWidth={3.5} strokeLinecap="round" fill="none" />
      {eye(98)}
      {expr === "wink" ? (
        <path d="M134 168 Q142 160 150 168" stroke={INK} strokeWidth={4.5} strokeLinecap="round" fill="none" />
      ) : (
        eye(142)
      )}
      {/* cheeks */}
      <ellipse cx={82} cy={186} rx={10} ry={7} fill="#f2958f" opacity={0.7} />
      <ellipse cx={158} cy={186} rx={10} ry={7} fill="#f2958f" opacity={0.7} />
      {freckles &&
        [
          [76, 180],
          [84, 177],
          [80, 191],
          [156, 177],
          [164, 180],
          [160, 191],
        ].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r={1.6} fill="#b9714f" />)}
      {/* nose */}
      <ellipse cx={120} cy={180} rx={6} ry={4.5} fill={SKIN_SHADE} />
      {/* mouth */}
      {expr === "grin" ? (
        <g>
          <defs>
            <clipPath id={`${uid}-mouth`}>
              <path d="M102 192 Q120 216 138 192 Z" />
            </clipPath>
          </defs>
          <path d="M102 192 Q120 216 138 192 Z" fill="#6b2323" />
          <ellipse cx={120} cy={208} rx={10} ry={6} fill="#e86f6f" clipPath={`url(#${uid}-mouth)`} />
          <rect x={102} y={190} width={36} height={6} fill="#fff" clipPath={`url(#${uid}-mouth)`} />
        </g>
      ) : (
        <path d="M106 194 Q120 205 134 194" stroke={INK} strokeWidth={4.5} strokeLinecap="round" fill="none" />
      )}
    </g>
  );
}

function Elf({ uid, className, o }: { uid: string; className?: string; o: Opts }) {
  const id = (s: string) => `${uid}-${s}`;
  const tileShape =
    o.tile === "square" ? (
      <rect x="20" y="20" width="200" height="200" rx="52" />
    ) : o.tile === "circle" ? (
      <circle cx="120" cy="120" r="100" />
    ) : null;

  const head = (
    <>
      {o.tunic && (
        <g>
          <path d="M40 262 Q48 222 120 220 Q192 222 200 262 Z" fill={o.tunic} />
          <path d="M84 224 L98 242 L110 226 L120 244 L130 226 L142 242 L156 224 Z" fill={o.cuff} />
        </g>
      )}
      <path d={EAR_L} fill={SKIN} />
      <path d={EAR_R} fill={SKIN} />
      <path d={EAR_L_IN} fill={EAR_IN} />
      <path d={EAR_R_IN} fill={EAR_IN} />
      <circle cx="120" cy="178" r="58" fill={SKIN_SHADE} />
      <g clipPath={`url(#${id("head")})`}>
        <circle cx="112" cy="172" r="56" fill={SKIN} />
      </g>
      {o.hair && <path d={BANGS} fill={o.hair} />}
      <Face expr={o.expr} freckles={o.freckles} uid={uid} />
    </>
  );

  const hat = (
    <g transform={o.tilt ? `rotate(${o.tilt} 120 124)` : undefined}>
      <path d={CONE} fill={o.hat} />
      <g clipPath={`url(#${id("cone")})`}>
        <path d={CONE_SHADE} fill={o.hatShade} />
      </g>
      <path d={CUFF} fill={o.cuff} />
      <circle cx="182" cy="64" r="11" fill={o.bell} />
      <circle cx="179" cy="61" r="3.5" fill="#fff" opacity={0.7} />
    </g>
  );

  return (
    <svg viewBox="0 0 240 260" className={className} aria-hidden>
      <defs>
        <clipPath id={id("head")}>
          <circle cx="120" cy="178" r="58" />
        </clipPath>
        <clipPath id={id("cone")}>
          <path d={CONE} />
        </clipPath>
        {tileShape && <clipPath id={id("tile")}>{tileShape}</clipPath>}
      </defs>

      {tileShape && <g fill={o.tileColor}>{tileShape}</g>}
      {o.snow &&
        [
          [48, 60, 3],
          [70, 40, 2],
          [200, 110, 2.5],
          [44, 110, 2],
          [196, 170, 3],
        ].map(([x, y, r]) => <circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill="#fff" opacity={0.5} />)}

      {o.sticker && (
        <g fill="#fff" stroke="#fff" strokeWidth={16} strokeLinejoin="round">
          <path d={EAR_L} />
          <path d={EAR_R} />
          <circle cx="120" cy="178" r="58" />
          <path d={CONE} />
          <path d={CUFF} />
          <circle cx="182" cy="64" r="11" />
        </g>
      )}

      {o.clip && tileShape ? <g clipPath={`url(#${id("tile")})`}>{head}</g> : head}
      {hat}

      {o.magnifier && (
        <g>
          <line x1="164" y1="196" x2="204" y2="240" stroke="#8a4b2a" strokeWidth={12} strokeLinecap="round" />
          <circle cx="146" cy="168" r="27" fill="#cfe9ff" opacity={0.35} />
          <circle cx="146" cy="168" r="27" fill="none" stroke="#f5c542" strokeWidth={8} />
          <path d="M130 156 Q136 148 146 146" stroke="#fff" strokeWidth={4} strokeLinecap="round" fill="none" opacity={0.8} />
        </g>
      )}
    </svg>
  );
}

type ArtProps = { uid: string; className?: string };
const make = (o: Opts) => {
  function Art({ uid, className }: ArtProps) {
    return <Elf uid={uid} className={className} o={o} />;
  }
  return Art;
};

export const FLAT_ITERATIONS = [
  {
    id: "pine-tile",
    name: "Pine tile",
    note: "Rises out of a pine app tile. Red hat, freckles, soft shading.",
    Art: make({
      tile: "square",
      tileColor: "#0f3d2a",
      clip: true,
      hat: "#e5484d",
      hatShade: "#c0323a",
      cuff: "#ffffff",
      bell: "#f5c542",
      freckles: true,
      expr: "smile",
    }),
  },
  {
    id: "free",
    name: "Free head",
    note: "No tile. Green hat, red cuff, open grin. The most character.",
    Art: make({
      tile: "none",
      hat: "#2fb36b",
      hatShade: "#1f8d52",
      cuff: "#e5484d",
      bell: "#f5c542",
      expr: "grin",
    }),
  },
  {
    id: "badge",
    name: "Round badge",
    note: "Circle avatar with his tunic collar. Works as a chat avatar.",
    Art: make({
      tile: "circle",
      tileColor: "#c9303c",
      clip: true,
      hat: "#2fb36b",
      hatShade: "#1f8d52",
      cuff: "#ffffff",
      bell: "#f5c542",
      expr: "smile",
      tunic: "#1f8d52",
    }),
  },
  {
    id: "hunter",
    name: "Hunter",
    note: "Holding a magnifying glass up to one eye. Says what he does.",
    Art: make({
      tile: "none",
      hat: "#e5484d",
      hatShade: "#c0323a",
      cuff: "#ffffff",
      bell: "#f5c542",
      freckles: true,
      expr: "smile",
      magnifier: true,
    }),
  },
  {
    id: "wink",
    name: "Night wink",
    note: "Tilted hat and a wink on a midnight tile with snow.",
    Art: make({
      tile: "square",
      tileColor: "#1b2444",
      hat: "#e5484d",
      hatShade: "#c0323a",
      cuff: "#ffffff",
      bell: "#f5c542",
      expr: "wink",
      tilt: -8,
      snow: true,
    }),
  },
  {
    id: "sticker",
    name: "Sticker",
    note: "Thick white die-cut border. Pops on any dark surface.",
    Art: make({
      tile: "none",
      hat: "#2fb36b",
      hatShade: "#1f8d52",
      cuff: "#e5484d",
      bell: "#f5c542",
      freckles: true,
      expr: "grin",
      sticker: true,
    }),
  },
];
