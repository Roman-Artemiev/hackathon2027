import { notFound } from "next/navigation";
import { GRINCHES } from "@/components/logos/grinch";
import { fontVars } from "@/components/logos/fonts";
import { Lockup } from "@/components/logos/lockup";

export function generateStaticParams() {
  return GRINCHES.map(({ id }) => ({ id }));
}

// Single-illustration preview, used for screenshots: /logo/preview/a ... /logo/preview/f
export default async function Preview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = GRINCHES.find((x) => x.id === id);
  if (!g) notFound();
  const { Art, meta } = g;
  return (
    <div className={`${fontVars} flex h-full items-center justify-center p-10`} style={{ background: meta.bg }}>
      <Lockup Art={Art} uid={`preview-${id}`} size={180} />
    </div>
  );
}
