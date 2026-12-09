import { cn } from "@/lib/utils";

/** Frosted glass surface floating over the 3D scene. */
export function Panel({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "pointer-events-auto rounded-2xl border border-white/[0.06] bg-[#111113]/80 shadow-[0_12px_40px_-12px_rgba(0,0,0,0.7)] ring-1 ring-inset ring-white/[0.02] backdrop-blur-2xl",
        className,
      )}
      {...props}
    />
  );
}

export function Eyebrow({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("text-[11px] font-medium text-white/40", className)} {...props} />;
}

/** Small rounded status pill with a dot. */
export function StatusPill({ tone, children, className }: { tone: "ok" | "alert" | "warn" | "grinch" | "muted"; children: React.ReactNode; className?: string }) {
  const t = {
    ok: "bg-ok/10 text-ok",
    alert: "bg-alert/10 text-alert",
    warn: "bg-orange-400/10 text-orange-300",
    grinch: "bg-grinch/10 text-grinch",
    muted: "bg-white/[0.06] text-white/60",
  }[tone];
  const dot = { ok: "bg-ok", alert: "bg-alert animate-pulse", warn: "bg-orange-400", grinch: "bg-grinch", muted: "bg-white/40" }[tone];
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-medium", t, className)}>
      <span className={cn("size-1.5 rounded-full", dot)} />
      {children}
    </span>
  );
}
