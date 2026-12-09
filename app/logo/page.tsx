import type { Metadata } from "next";
import type { ComponentType, CSSProperties } from "react";
import { CandyMonogram, FieldSeal, Fuzzball, ScopeOrnament, SlyStar, TopologyTree } from "@/components/logos/marks";
import { GRINCHES } from "@/components/logos/grinch";
import { WORDMARK, fontVars } from "@/components/logos/fonts";

export const metadata: Metadata = {
  title: "Logo options · Grinch Hunter",
};

const GRAIN =
  "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(%23n)' opacity='.18'/></svg>\")";

type Option = {
  key: string;
  name: string;
  font: string;
  why: string;
  Mark: ComponentType<{ uid: string; className?: string }>;
  bg: CSSProperties;
  word: { text: string; style: CSSProperties };
};

const OPTIONS: Option[] = [
  {
    key: "star",
    name: "Sly Star",
    font: "Bricolage Grotesque 800",
    why: "A Christmas star that's up to something. Works as an app icon and a chat avatar.",
    Mark: SlyStar,
    bg: { background: "linear-gradient(160deg, #05070d 0%, #14233a 55%, #4a6283 100%)" },
    word: {
      text: "Grinch Hunter",
      style: { fontFamily: "var(--font-bricolage)", fontWeight: 800, color: "#e8f1ff", letterSpacing: "-0.03em" },
    },
  },
  {
    key: "tree",
    name: "Topology Tree",
    font: "Unbounded 600",
    why: "The tree is a network graph and the one red node is the Grinch. The whole product in one shape.",
    Mark: TopologyTree,
    bg: {
      backgroundImage: `${GRAIN}, radial-gradient(circle at 30% 40%, #1f8a4c 0%, #0f4a2c 45%, #08261a 100%)`,
    },
    word: {
      text: "grinch hunter",
      style: { fontFamily: "var(--font-unbounded)", fontWeight: 600, color: "#f4f7f2", letterSpacing: "-0.02em" },
    },
  },
  {
    key: "ornament",
    name: "Scope Ornament",
    font: "Fraunces 900",
    why: "A bauble in a crosshair, striped with an alert pulse. Hunting, holidays and monitoring at once.",
    Mark: ScopeOrnament,
    bg: { background: "#f3e7b6" },
    word: {
      text: "Grinch Hunter",
      style: { fontFamily: "var(--font-fraunces)", fontWeight: 900, color: "#173a24", letterSpacing: "-0.02em" },
    },
  },
  {
    key: "fuzz",
    name: "Fuzzball",
    font: "Gluten 800",
    why: "The mascot route. A winking sticker for the deck, the loading screen and the T-shirt.",
    Mark: Fuzzball,
    bg: {
      backgroundColor: "#c21f2f",
      backgroundImage: "repeating-linear-gradient(135deg, rgba(255,255,255,.07) 0 18px, transparent 18px 36px)",
    },
    word: {
      text: "Grinch Hunter",
      style: { fontFamily: "var(--font-gluten)", fontWeight: 800, color: "#fff7ec" },
    },
  },
  {
    key: "candy",
    name: "Candy Monogram",
    font: "Shrikhand",
    why: "A loud GH monogram in candy-cane stripes. Fun on swag, too busy below 32 px.",
    Mark: CandyMonogram,
    bg: { background: "radial-gradient(circle at 50% 30%, #ffffff 0%, #e6efe9 100%)" },
    word: {
      text: "Grinch Hunter",
      style: { fontFamily: "var(--font-shrikhand)", color: "#c21f2f" },
    },
  },
  {
    key: "seal",
    name: "Field Seal",
    font: "Unbounded 600 + Fraunces italic",
    why: "A ranger badge with a crosshair snowflake. The serious one, for judges who run real networks.",
    Mark: FieldSeal,
    bg: { backgroundImage: `${GRAIN}, linear-gradient(180deg, #123530 0%, #0b211e 100%)` },
    word: {
      text: "Grinch Hunter",
      style: { fontFamily: "var(--font-fraunces)", fontStyle: "italic", fontWeight: 700, color: "#efe6cf" },
    },
  },
];

export default function LogoPage() {
  return (
    <div className={`${fontVars} h-full overflow-y-auto bg-[#0a0f0c] text-[#e9efe9]`}>
      <main className="mx-auto max-w-6xl px-4 py-12 sm:px-8 sm:py-16">
        <header className="mb-12 max-w-xl">
          <h1
            className="text-4xl leading-[1.05] sm:text-6xl"
            style={{ fontFamily: "var(--font-bricolage)", fontWeight: 800, letterSpacing: "-0.04em" }}
          >
            Six ways to draw the Grinch
          </h1>
          <p className="mt-4 text-base leading-relaxed text-[#9fb2a4]">
            2D illustrations, each drawn in a different style. Open one on its own at /logo/preview/a to f.
          </p>
        </header>

        <ul className="mb-24 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
          {GRINCHES.map(({ id, Art, meta }) => (
            <li key={id}>
              <a
                href={`/logo/preview/${id}`}
                className="flex aspect-[4/5] flex-col items-center justify-center gap-4 overflow-hidden rounded-[28px] p-6 outline-offset-4 focus-visible:outline-2 focus-visible:outline-[#a3e635]"
                style={{ background: meta.bg }}
              >
                <Art uid={`${id}-hero`} className="w-[86%]" />
                <span
                  className="text-center text-[clamp(1.6rem,3.2vw,2.1rem)] leading-none"
                  style={{ ...WORDMARK[meta.font], color: meta.ink }}
                >
                  Grinch Hunter
                </span>
              </a>
              <h2 className="mt-4 text-lg font-semibold" style={{ fontFamily: "var(--font-bricolage)" }}>
                {meta.name}
              </h2>
              <p className="mt-1 max-w-[42ch] text-[15px] leading-relaxed text-[#b8c7bc]">{meta.style}</p>
            </li>
          ))}
        </ul>

        <h2
          className="mb-8 text-2xl sm:text-3xl"
          style={{ fontFamily: "var(--font-bricolage)", fontWeight: 800, letterSpacing: "-0.03em" }}
        >
          Earlier marks
        </h2>

        <ul className="grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
          {OPTIONS.map(({ key, name, font, why, Mark, bg, word }) => (
            <li key={key}>
              <div
                className="relative flex aspect-[4/5] flex-col items-center justify-center gap-5 overflow-hidden rounded-[28px] p-8"
                style={bg}
              >
                <Mark uid={`${key}-hero`} className="w-[68%] drop-shadow-[0_10px_24px_rgba(0,0,0,.25)]" />
                <span className="text-center text-[clamp(1.6rem,3.2vw,2.1rem)] leading-none" style={word.style}>
                  {word.text}
                </span>
              </div>

              <div className="mt-4 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <h2 className="text-lg font-semibold" style={{ fontFamily: "var(--font-bricolage)" }}>
                    {name}
                  </h2>
                  <p className="text-sm text-[#7f9486]">{font}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2" aria-label={`${name} at icon sizes`}>
                  <span className="grid size-12 place-items-center rounded-xl" style={bg}>
                    <Mark uid={`${key}-48`} className="size-9" />
                  </span>
                  <span className="grid size-8 place-items-center rounded-lg" style={bg}>
                    <Mark uid={`${key}-32`} className="size-6" />
                  </span>
                  <span className="grid size-6 place-items-center rounded-md" style={bg}>
                    <Mark uid={`${key}-16`} className="size-4" />
                  </span>
                </div>
              </div>
              <p className="mt-2 max-w-[42ch] text-[15px] leading-relaxed text-[#b8c7bc]">{why}</p>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
