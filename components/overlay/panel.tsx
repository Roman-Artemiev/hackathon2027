import { cn } from "@/lib/utils";

/** Frosted glass panel floating over the 3D scene. */
export function Panel({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "pointer-events-auto rounded-xl border border-white/[0.08] bg-[#0b0d14]/80 shadow-2xl shadow-black/50 backdrop-blur-xl",
        className,
      )}
      {...props}
    />
  );
}

export function Eyebrow({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("font-mono text-[10px] uppercase tracking-[0.16em] text-white/40", className)} {...props} />;
}
