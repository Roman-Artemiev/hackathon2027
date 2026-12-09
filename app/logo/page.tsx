import type { Metadata } from "next";
import { APPLE_SANS } from "@/components/logos/lockup";
import { IconGrid, MOODS, PAGE, Rudolph, type Mood } from "@/components/logos/rudolph";

export const metadata: Metadata = {
  title: "Rudolph logo · Grinch Hunter",
};

const ORDER: Mood[] = ["idle", "scanning", "suspicious", "shocked", "thinking", "found", "wink", "resolved", "asleep"];

export default function LogoPage() {
  return (
    <div className="h-full overflow-y-auto text-white" style={{ background: PAGE, fontFamily: APPLE_SANS }}>
      <main className="mx-auto max-w-5xl px-4 py-14 sm:px-8 sm:py-20">
        <h1 className="text-[22px] font-semibold tracking-tight">Rudolph</h1>
        <p className="mt-1 text-[15px] text-white/45">The elf who hunts the Grinch</p>

        {/* hero: icon on its construction grid + horizontal lockup */}
        <section className="mt-16 flex flex-col items-center gap-10 sm:flex-row sm:justify-center sm:gap-16">
          <div className="relative w-56 sm:w-72">
            <IconGrid className="absolute inset-0 size-full" />
            <Rudolph mood="idle" className="relative block w-full" />
          </div>
          <div className="flex items-center gap-4">
            <Rudolph mood="idle" className="w-16 shrink-0" />
            <div>
              <div className="text-[44px] font-semibold leading-none tracking-[-0.03em]">Rudolph</div>
              <div className="mt-2 text-[17px] font-medium leading-none text-white/50">Grinch Hunter</div>
            </div>
          </div>
        </section>

        {/* expression sheet: one per app state */}
        <ul className="mt-28 grid grid-cols-2 gap-x-6 gap-y-16 sm:grid-cols-3 sm:gap-y-20">
          {ORDER.map((m) => (
            <li key={m} className="flex flex-col items-center text-center">
              <div className="relative">
                <span
                  aria-hidden
                  className="absolute inset-x-6 -bottom-6 h-8 rounded-[50%] blur-xl"
                  style={{ background: MOODS[m].tile, opacity: 0.28 }}
                />
                <Rudolph mood={m} className="relative block w-28 sm:w-32" />
              </div>
              <h2 className="mt-8 text-[15px] font-semibold">{MOODS[m].label}</h2>
              <p className="mt-1 text-[13px] text-white/45">{MOODS[m].note}</p>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
