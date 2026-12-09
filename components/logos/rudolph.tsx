// Rudolph, the elf who hunts the Grinch. One bold silhouette, face cut out as negative space.
// The head breaks out of the bottom of the tile and melts into the page (PAGE color).
// Each expression maps to an app state; the tile color carries the state.

export const PAGE = "#0b0c10";

export type Mood =
  | "idle"
  | "scanning"
  | "suspicious"
  | "shocked"
  | "thinking"
  | "found"
  | "wink"
  | "resolved"
  | "asleep";

type Spec = { tile: string; bell: string };

export const MOODS: Record<Mood, Spec & { label: string; note: string }> = {
  idle: { tile: "#cdd6f0", bell: "#f5c542", label: "Idle", note: "Watching the network" },
  scanning: { tile: "#cdd6f0", bell: "#f5c542", label: "Scanning", note: "Reading IP Fabric snapshots" },
  suspicious: { tile: "#cdd6f0", bell: "#f5c542", label: "Suspicious", note: "A change looks off" },
  shocked: { tile: "#ffb35c", bell: "#ffffff", label: "Alert storm", note: "500 alerts just landed" },
  thinking: { tile: "#cdd6f0", bell: "#f5c542", label: "Thinking", note: "Scoring the changes" },
  found: { tile: "#ff6b78", bell: "#ffffff", label: "Grinch found", note: "One change caused it" },
  wink: { tile: "#cdd6f0", bell: "#f5c542", label: "Got you", note: "Rollback is one click" },
  resolved: { tile: "#b8f05a", bell: "#ffffff", label: "Resolved", note: "Alerts cleared" },
  asleep: { tile: "#6b7390", bell: "#9aa2bd", label: "All quiet", note: "Nothing to hunt" },
};

const LX = 98;
const RX = 142;
const EY = 166;

function Eyes({ mood, f }: { mood: Mood; f: string }) {
  const line = { stroke: f, strokeWidth: 6, strokeLinecap: "round" as const, fill: "none" };
  switch (mood) {
    case "idle":
      return (
        <>
          <circle cx={LX} cy={EY} r={9} fill={f} />
          <circle cx={RX} cy={EY} r={9} fill={f} />
        </>
      );
    case "scanning":
      return (
        <>
          <ellipse cx={LX + 5} cy={EY + 1} rx={8} ry={6} fill={f} />
          <ellipse cx={RX + 5} cy={EY + 1} rx={8} ry={6} fill={f} />
        </>
      );
    case "suspicious":
      return (
        <>
          <path d={`M${LX - 10} ${EY} L${LX + 10} ${EY}`} {...line} />
          <circle cx={RX} cy={EY} r={9} fill={f} />
          <path d={`M${RX - 13} ${EY - 16} L${RX + 11} ${EY - 12}`} {...line} />
        </>
      );
    case "shocked":
      return (
        <>
          <circle cx={LX} cy={EY - 1} r={12} fill={f} />
          <circle cx={RX} cy={EY - 1} r={12} fill={f} />
        </>
      );
    case "thinking":
      return (
        <>
          <circle cx={LX + 3} cy={EY - 5} r={7} fill={f} />
          <circle cx={RX + 3} cy={EY - 5} r={7} fill={f} />
        </>
      );
    case "found":
      return (
        <>
          <path d={`M${LX - 11} ${EY - 7} L${LX + 11} ${EY + 1} L${LX + 8} ${EY + 8} L${LX - 9} ${EY + 6} Z`} fill={f} />
          <path d={`M${RX + 11} ${EY - 7} L${RX - 11} ${EY + 1} L${RX - 8} ${EY + 8} L${RX + 9} ${EY + 6} Z`} fill={f} />
        </>
      );
    case "wink":
      return (
        <>
          <circle cx={LX} cy={EY} r={9} fill={f} />
          <path d={`M${RX - 10} ${EY + 2} Q${RX} ${EY - 8} ${RX + 10} ${EY + 2}`} {...line} />
        </>
      );
    case "resolved":
      return (
        <>
          <path d={`M${LX - 10} ${EY + 3} Q${LX} ${EY - 9} ${LX + 10} ${EY + 3}`} {...line} />
          <path d={`M${RX - 10} ${EY + 3} Q${RX} ${EY - 9} ${RX + 10} ${EY + 3}`} {...line} />
        </>
      );
    case "asleep":
      return (
        <>
          <path d={`M${LX - 10} ${EY + 2} Q${LX} ${EY + 9} ${LX + 10} ${EY + 2}`} {...line} />
          <path d={`M${RX - 10} ${EY + 2} Q${RX} ${EY + 9} ${RX + 10} ${EY + 2}`} {...line} />
        </>
      );
  }
}

function Mouth({ mood, f }: { mood: Mood; f: string }) {
  const line = { stroke: f, strokeWidth: 6, strokeLinecap: "round" as const, fill: "none" };
  switch (mood) {
    case "idle":
    case "wink":
      return <path d="M106 204 Q120 214 134 204" {...line} />;
    case "scanning":
      return <path d="M112 207 L130 207" {...line} />;
    case "suspicious":
      return <path d="M108 208 Q118 203 134 206" {...line} />;
    case "shocked":
      return <ellipse cx={120} cy={209} rx={7} ry={9} fill={f} />;
    case "thinking":
      return <circle cx={126} cy={208} r={4.5} fill={f} />;
    case "found":
      return <path d="M104 203 Q120 221 136 203 Z" fill={f} />;
    case "resolved":
      return <path d="M102 202 Q120 226 138 202 Z" fill={f} />;
    case "asleep":
      return <path d="M114 208 L126 208" {...line} />;
  }
}

/** One Rudolph icon. viewBox 0 0 240 260; tile is 20..220. */
export function Rudolph({ mood = "idle", className }: { mood?: Mood; className?: string }) {
  const { tile, bell } = MOODS[mood];
  return (
    <svg viewBox="0 0 240 260" className={className} aria-hidden>
      <rect x="20" y="20" width="200" height="200" rx="52" fill={tile} />
      {/* ears */}
      <path d="M70 158 Q44 138 28 112 Q34 156 72 184 Z" fill={PAGE} />
      <path d="M170 158 Q196 138 212 112 Q206 156 168 184 Z" fill={PAGE} />
      {/* head, runs off the bottom of the tile */}
      <circle cx="120" cy="178" r="58" fill={PAGE} />
      {/* hat cone, tip flops right */}
      <path
        d="M76 120 C 86 88, 102 62, 126 52 C 144 46, 162 50, 174 62 C 160 62, 150 68, 148 80 C 158 94, 164 108, 166 120 Z"
        fill={PAGE}
      />
      {/* zigzag elf cuff, outlined in tile color so it separates from head and cone */}
      <path d="M62 110 H178 Q182 110 182 114 V121 L170 137 L158 121 L146 137 L134 121 L120 139 L106 121 L94 137 L82 121 L70 137 L58 121 V114 Q58 110 62 110 Z" fill={PAGE} stroke={tile} strokeWidth={5} strokeLinejoin="round" />
      <circle cx="182" cy="64" r="11" fill={bell} stroke={tile} strokeWidth={4} />
      <Eyes mood={mood} f={tile} />
      <g transform="translate(0 -16)">
        <Mouth mood={mood} f={tile} />
      </g>
      {mood === "asleep" && (
        <path d="M44 60 h16 l-16 16 h16 M68 44 h10 l-10 10 h10" stroke={PAGE} strokeWidth={4} fill="none" strokeLinejoin="round" strokeLinecap="round" />
      )}
    </svg>
  );
}

/** iOS-style construction grid, aligned to the tile (20..220). */
export function IconGrid({ className }: { className?: string }) {
  const s = { stroke: "rgba(255,255,255,.22)", strokeWidth: 0.8, fill: "none" };
  return (
    <svg viewBox="0 0 240 260" className={className} aria-hidden>
      <rect x="20" y="20" width="200" height="200" rx="52" {...s} />
      <circle cx="120" cy="120" r="100" {...s} />
      <circle cx="120" cy="120" r="64" {...s} />
      <rect x="44" y="34" width="152" height="172" rx="8" {...s} />
      <path d="M8 8 L232 232 M232 8 L8 232 M120 4 V236 M4 120 H236 M53 4 V236 M187 4 V236 M4 53 H236 M4 187 H236" {...s} />
    </svg>
  );
}
