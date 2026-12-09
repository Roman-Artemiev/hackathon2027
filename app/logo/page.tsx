import type { Metadata } from "next";
import { BrandLockup, BrandMark, type Shape } from "@/components/logos/brand";
import { APPLE_SANS } from "@/components/logos/lockup";
import { PAGE } from "@/components/logos/rudolph";

export const metadata: Metadata = {
  title: "Rudolph logo · Grinch Hunter",
};

const SHAPES: { shape: Shape; name: string; note: string }[] = [
  { shape: "circle", name: "Circle", note: "Clean round crop. The default." },
  { shape: "ring", name: "Festive ring", note: "Red, gold and green ring around the face." },
  { shape: "glow", name: "Nose glow", note: "Soft red glow under the circle, like his nose lights up." },
  { shape: "squircle", name: "App icon", note: "Rounded square for the dock and home screen." },
];

export default function LogoPage() {
  return (
    <div className="h-full overflow-y-auto text-white" style={{ background: PAGE, fontFamily: APPLE_SANS }}>
      <main className="mx-auto max-w-5xl px-4 py-14 sm:px-8 sm:py-20">
        <h1 className="text-[22px] font-semibold tracking-tight">Rudolph</h1>
        <p className="mt-1 text-[15px] text-white/45">Main logo</p>

        {/* hero */}
        <section className="mt-10 flex aspect-[16/9] items-center justify-center rounded-[32px] ring-1 ring-white/10 sm:aspect-[21/9]">
          <span className="hidden sm:inline-flex">
            <BrandLockup size={150} shape="glow" sub="Grinch Hunter" priority />
          </span>
          <span className="inline-flex sm:hidden">
            <BrandLockup size={88} shape="glow" sub="Grinch Hunter" priority />
          </span>
        </section>

        {/* round treatments */}
        <ul className="mt-6 grid gap-5 sm:grid-cols-2">
          {SHAPES.map(({ shape, name, note }) => (
            <li key={shape}>
              <div className="flex aspect-[16/9] items-center justify-center rounded-[28px] ring-1 ring-white/10">
                <BrandLockup size={96} shape={shape} />
              </div>
              <h2 className="mt-4 text-[15px] font-semibold">{name}</h2>
              <p className="mt-1 text-[13px] text-white/45">{note}</p>
            </li>
          ))}
        </ul>

        {/* in context */}
        <section className="mt-14">
          <h2 className="text-[15px] font-semibold">In the app</h2>
          <div className="mt-4 flex flex-wrap items-center gap-8 rounded-[28px] p-6 ring-1 ring-white/10">
            <div className="flex h-12 flex-1 items-center rounded-xl bg-white/[.04] px-4">
              <BrandLockup size={28} shape="circle" />
            </div>
            <div className="flex items-end gap-4">
              {[64, 40, 24, 16].map((s) => (
                <BrandMark key={s} size={s} shape="circle" />
              ))}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
