/* eslint-disable @next/next/no-img-element -- tiny static SVG logos, no need for next/image */

// Faint "built at / powered by" row in the map background, just left of the side panel (clear of the site title).
const LOGOS = [
  { src: "/sponsors/xai.svg", alt: "xAI", h: 15 },
  { src: "/sponsors/ipfabric.svg", alt: "IP Fabric", h: 14 },
  { src: "/sponsors/betterstack.svg", alt: "Better Stack", h: 12 },
];

export function Sponsors() {
  return (
    <div className="pointer-events-none absolute right-[384px] top-[27px] hidden items-center gap-4 opacity-40 lg:flex">
      <span className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-white/80">
        <span className="hidden 2xl:inline">Grok Build Prague</span>
        <img src="/sponsors/mergit.svg" alt="mergit" style={{ height: 13 }} />
      </span>
      <span className="h-3.5 w-px bg-white/30" />
      {LOGOS.map((l) => (
        <img key={l.alt} src={l.src} alt={l.alt} style={{ height: l.h }} />
      ))}
    </div>
  );
}
