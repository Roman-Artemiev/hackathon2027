import { notFound } from "next/navigation";
import { GRINCHES } from "@/components/logos/grinch";
import { WORDMARK, fontVars } from "@/components/logos/fonts";

// Single-illustration preview, used for screenshots: /logo/preview/a ... /logo/preview/f
export default async function Preview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = GRINCHES.find((x) => x.id === id);
  if (!g) notFound();
  const { Art, meta } = g;
  return (
    <div
      className={`${fontVars} flex h-full flex-col items-center justify-center gap-6 p-10`}
      style={{ background: meta.bg }}
    >
      <Art uid={`preview-${id}`} className="w-[min(78vw,62vh)]" />
      <span className="text-[clamp(2rem,6vw,3.5rem)] leading-none" style={{ ...WORDMARK[meta.font], color: meta.ink }}>
        Grinch Hunter
      </span>
    </div>
  );
}
