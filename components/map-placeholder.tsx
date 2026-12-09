import { scenario } from "@/lib/scenario";

// Ro's 3D scene (three + r3f + drei) replaces this. It reads the same scenario + store.
export function MapPlaceholder() {
  const racks = [...new Set(scenario.devices.map((d) => d.rack))];
  return (
    <section className="hidden min-h-0 flex-col items-center justify-center gap-6 border-l bg-[radial-gradient(ellipse_at_center,rgba(124,135,247,0.08),transparent_70%)] md:flex">
      <div className="grid grid-cols-6 gap-3">
        {racks.map((r) => (
          <div key={r} className="flex h-24 w-12 flex-col justify-end gap-1 rounded-md border bg-card p-1.5">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-1.5 rounded-sm bg-ok/70" />
            ))}
            <span className="pt-1 text-center font-mono text-[10px] text-muted-foreground">{r}</span>
          </div>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">3D map goes here</p>
    </section>
  );
}
