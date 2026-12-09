import { cn } from "@/lib/utils";

/** Where the page's data comes from: live API or the IP Fabric mock that speaks the real API. */
export function SourceBadge({ name, source }: { name: string; source: string | undefined }) {
  const live = source === "live";
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-medium", live ? "bg-ok/10 text-ok" : "bg-white/[0.06] text-white/55")}>
      <span className={cn("size-1.5 rounded-full", live ? "bg-ok animate-pulse" : "bg-white/40")} />
      {name} · {live ? "live" : source ? "mock API" : "loading"}
    </span>
  );
}

export function Skeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="space-y-2 p-4">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-12 animate-pulse rounded-xl bg-white/[0.04]" style={{ animationDelay: `${i * 80}ms` }} />
      ))}
    </div>
  );
}
