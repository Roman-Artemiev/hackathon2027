// Six original logo marks for Grinch Hunter. Pure SVG, no images.
// Each mark takes a `uid` so gradients/patterns stay unique when rendered more than once.

type MarkProps = { uid: string; className?: string };

const LIME = "#a3e635";
const RED = "#e0313f";
const PINE = "#0f3d2a";

/* A. Sly Star: a lime star with a Santa hat and a side-eye. */
export function SlyStar({ className }: MarkProps) {
  return (
    <svg viewBox="0 0 200 200" className={className} aria-hidden>
      <path
        d="M100 40 L117.6 85.7 L166.6 88.4 L128.5 119.3 L141.1 166.6 L100 140 L58.9 166.6 L71.5 119.3 L33.4 88.4 L82.4 85.7 Z"
        fill={LIME}
        stroke={LIME}
        strokeWidth={12}
        strokeLinejoin="round"
      />
      {/* hat */}
      <path d="M80 58 C 86 34, 108 22, 128 26 C 122 36, 120 46, 120 58 Z" fill={RED} />
      <circle cx="131" cy="25" r="7.5" fill="#fff" />
      <rect x="76" y="52" width="48" height="13" rx="6.5" fill="#fff" />
      {/* brows */}
      <path d="M78 92 L96 99" stroke={PINE} strokeWidth={5} strokeLinecap="round" />
      <path d="M122 92 L104 99" stroke={PINE} strokeWidth={5} strokeLinecap="round" />
      {/* eyes, looking right */}
      <ellipse cx="88" cy="105" rx="7.5" ry="4.8" fill="#fff" />
      <ellipse cx="112" cy="105" rx="7.5" ry="4.8" fill="#fff" />
      <circle cx="91" cy="105.5" r="2.9" fill={PINE} />
      <circle cx="115" cy="105.5" r="2.9" fill={PINE} />
      {/* smirk */}
      <path d="M84 120 Q 99 131, 118 115" fill="none" stroke={PINE} strokeWidth={4.5} strokeLinecap="round" />
    </svg>
  );
}

/* B. Topology Tree: a network graph shaped like a pine. One node is the Grinch. */
export function TopologyTree({ className }: MarkProps) {
  const W = "#f4f7f2";
  const nodes: [number, number][] = [
    [75, 92],
    [125, 92],
    [52, 138],
    [100, 138],
  ];
  return (
    <svg viewBox="0 0 200 200" className={className} aria-hidden>
      <g transform="translate(100 100) scale(1.15) translate(-100 -100)">
      <g stroke={W} strokeWidth={10} strokeLinecap="round" fill="none">
        <path d="M100 50 L75 92 M100 50 L125 92 M75 92 L52 138 M75 92 L100 138 M125 92 L100 138 M125 92 L148 138 M100 138 L100 170" />
      </g>
      {nodes.map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r={11} fill={W} />
      ))}
      {/* the culprit */}
      <circle cx="148" cy="138" r="20" fill={RED} opacity={0.22} />
      <circle cx="148" cy="138" r="12" fill={RED} />
      {/* star on top: four-point sparkle */}
      <path d="M100 30 Q 103 47, 118 50 Q 103 53, 100 70 Q 97 53, 82 50 Q 97 47, 100 30 Z" fill="#ffd34d" />
      </g>
    </svg>
  );
}

/* C. Scope Ornament: a bauble inside a crosshair, with an alert pulse for a stripe. */
export function ScopeOrnament({ uid, className }: MarkProps) {
  const ink = "#173a24";
  const gold = "#c99a2e";
  return (
    <svg viewBox="0 0 200 200" className={className} aria-hidden>
      <defs>
        <clipPath id={`${uid}-ball`}>
          <circle cx="100" cy="110" r="52" />
        </clipPath>
      </defs>
      <line x1="100" y1="12" x2="100" y2="44" stroke={ink} strokeWidth={4} strokeLinecap="round" />
      <circle cx="100" cy="110" r="70" fill="none" stroke={ink} strokeWidth={4} />
      <g stroke={ink} strokeWidth={5} strokeLinecap="round">
        <line x1="20" y1="110" x2="44" y2="110" />
        <line x1="156" y1="110" x2="180" y2="110" />
        <line x1="100" y1="166" x2="100" y2="190" />
      </g>
      <circle cx="100" cy="44" r="6" fill="none" stroke={gold} strokeWidth={3.5} />
      <rect x="87" y="50" width="26" height="12" rx="3" fill={gold} />
      <circle cx="100" cy="110" r="52" fill={LIME} />
      <g clipPath={`url(#${uid}-ball)`}>
        <path
          d="M40 112 L70 112 L79 94 L91 132 L104 82 L115 122 L124 112 L160 112"
          fill="none"
          stroke={ink}
          strokeWidth={7}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </g>
      <path d="M68 86 A 38 38 0 0 1 88 70" fill="none" stroke="#fff" strokeWidth={6} strokeLinecap="round" opacity={0.8} />
    </svg>
  );
}

/* D. Fuzzball: an original furry critter sticker with a holly sprig and a wink. */
export function Fuzzball({ className }: MarkProps) {
  const cx = 100;
  const cy = 112;
  const teeth = 30;
  const pts: string[] = [];
  for (let i = 0; i < teeth * 2; i++) {
    const a = (i / (teeth * 2)) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 === 0 ? 70 + ((i * 7) % 5) : 60;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`);
  }
  const fur = pts.join(" ");
  const ink = "#132a17";
  return (
    <svg viewBox="0 0 200 200" className={className} aria-hidden>
      <polygon points={fur} fill="#fff" stroke="#fff" strokeWidth={16} strokeLinejoin="round" />
      <polygon points={fur} fill={LIME} stroke={ink} strokeWidth={4} strokeLinejoin="round" />
      {/* holly */}
      <path d="M98 50 C 80 38, 62 44, 56 34 C 70 30, 88 34, 98 50 Z" fill="#1f7a3d" stroke={ink} strokeWidth={3} strokeLinejoin="round" />
      <path d="M102 50 C 120 38, 138 44, 144 34 C 130 30, 112 34, 102 50 Z" fill="#1f7a3d" stroke={ink} strokeWidth={3} strokeLinejoin="round" />
      <circle cx="94" cy="50" r="7" fill={RED} stroke={ink} strokeWidth={3} />
      <circle cx="106" cy="50" r="7" fill={RED} stroke={ink} strokeWidth={3} />
      <circle cx="100" cy="40" r="7" fill={RED} stroke={ink} strokeWidth={3} />
      {/* wink */}
      <path d="M70 102 Q 80 94, 90 102" fill="none" stroke={ink} strokeWidth={5} strokeLinecap="round" />
      {/* open sly eye */}
      <path d="M108 90 L130 96" stroke={ink} strokeWidth={5} strokeLinecap="round" />
      <ellipse cx="120" cy="104" rx="10" ry="7" fill="#fff" stroke={ink} strokeWidth={3} />
      <circle cx="123" cy="105" r="3.6" fill={ink} />
      {/* grin */}
      <path d="M68 122 Q 100 156, 136 118 Q 104 134, 68 122 Z" fill="#fff" stroke={ink} strokeWidth={4} strokeLinejoin="round" />
      <path d="M88 129 L90 139 M104 131 L104 141 M119 127 L117 137" stroke={ink} strokeWidth={2.5} strokeLinecap="round" />
    </svg>
  );
}

/* E. Candy Monogram: GH in candy-cane stripes, a hat on the H, a string of lights. */
export function CandyMonogram({ uid, className }: MarkProps) {
  const bulbs = ["#e0313f", "#ffd34d", "#2bb3ff", LIME, "#e0313f", "#ffd34d", "#2bb3ff"];
  const p0 = [24, 70];
  const p1 = [100, 128];
  const p2 = [180, 62];
  const at = (t: number) => {
    const u = 1 - t;
    return [u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1]];
  };
  return (
    <svg viewBox="0 0 200 200" className={className} aria-hidden>
      <defs>
        <pattern id={`${uid}-stripes`} width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(40)">
          <rect width="16" height="16" fill="#fff" />
          <rect width="8" height="16" fill={RED} />
        </pattern>
      </defs>
      <text
        x="100"
        y="150"
        textAnchor="middle"
        fontSize="116"
        style={{ fontFamily: "var(--font-shrikhand)" }}
        fill={`url(#${uid}-stripes)`}
        stroke="#8f1420"
        strokeWidth={3}
        paintOrder="stroke"
      >
        GH
      </text>
      {/* hat on the H */}
      <g transform="rotate(14 146 58)">
        <path d="M128 64 C 134 40, 156 30, 172 36 C 164 44, 164 54, 166 64 Z" fill={PINE} />
        <rect x="124" y="58" width="46" height="12" rx="6" fill="#fff" />
        <circle cx="174" cy="36" r="7" fill="#fff" />
      </g>
      <path d={`M${p0} Q${p1} ${p2}`} fill="none" stroke={PINE} strokeWidth={2.5} />
      {bulbs.map((c, i) => {
        const [x, y] = at((i + 0.5) / bulbs.length);
        return <ellipse key={i} cx={x} cy={y + 6} rx={4.2} ry={6} fill={c} stroke={PINE} strokeWidth={1.5} />;
      })}
    </svg>
  );
}

/* F. Field Seal: a stamp with a crosshair snowflake. */
export function FieldSeal({ uid, className }: MarkProps) {
  const bone = "#efe6cf";
  const arms = Array.from({ length: 6 }, (_, i) => (i * Math.PI) / 3 - Math.PI / 2);
  const p = (a: number, r: number) => `${(100 + r * Math.cos(a)).toFixed(1)} ${(100 + r * Math.sin(a)).toFixed(1)}`;
  const star = Array.from({ length: 10 }, (_, i) => {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    return p(a, i % 2 === 0 ? 13 : 5.5);
  }).join(" L");
  return (
    <svg viewBox="0 0 200 200" className={className} aria-hidden>
      <defs>
        <path id={`${uid}-ring`} d="M100 100 m-78 0 a78 78 0 1 1 156 0 a78 78 0 1 1 -156 0" />
      </defs>
      <circle cx="100" cy="100" r="95" fill="none" stroke={bone} strokeWidth={3} />
      <circle cx="100" cy="100" r="64" fill="none" stroke={bone} strokeWidth={2} />
      <text fontSize="11.5" letterSpacing="2.2" fill={bone} style={{ fontFamily: "var(--font-unbounded)", fontWeight: 600 }}>
        <textPath href={`#${uid}-ring`} startOffset="0">
          GRINCH HUNTER ✦ NETWORK DIVISION ✦ EST 2027 ✦
        </textPath>
      </text>
      <g stroke={bone} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" fill="none">
        {arms.map((a, i) => (
          <g key={i}>
            <path d={`M${p(a, 20)} L${p(a, 52)}`} />
            <path d={`M${p(a - 0.32, 30)} L${p(a, 40)} L${p(a + 0.32, 30)}`} />
          </g>
        ))}
      </g>
      <path d={`M${star} Z`} fill={RED} />
    </svg>
  );
}
