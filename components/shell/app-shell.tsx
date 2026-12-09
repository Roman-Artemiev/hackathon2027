import { ArrowDown, ArrowUp } from "@/components/icons";
import { ServerSync } from "@/components/server-sync";
import { CommandMenu } from "./command-menu";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";

/** Sidebar + top bar around every page. */
export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-full bg-background">
      <ServerSync />
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar />
        {children}
      </div>
      <CommandMenu />
    </div>
  );
}

/** Scrollable content area for the non-map pages. */
export function PageBody({ title, description, actions, children }: { title: string; description: string; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <main className="min-h-0 flex-1 overflow-y-auto bg-background">
      <div className="mx-auto w-full max-w-[1280px] px-8 py-8">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h1 className="text-[22px] font-semibold tracking-[-0.02em]">{title}</h1>
            <p className="mt-1 text-[13.5px] text-muted-foreground">{description}</p>
          </div>
          {actions}
        </div>
        <div className="mt-6">{children}</div>
      </div>
    </main>
  );
}

export function Card({ className = "", children }: { className?: string; children: React.ReactNode }) {
  return <div className={`rounded-2xl border border-white/[0.06] bg-card ${className}`}>{children}</div>;
}

export type Trend = { dir: "up" | "down"; text: string; good: boolean };

/** Trend badge like "↑ 8.0%": green when the move is good, cranberry when it's bad. */
export function TrendBadge({ t }: { t: Trend }) {
  const Icon = t.dir === "up" ? ArrowUp : ArrowDown;
  return (
    <span className={`inline-flex items-center gap-1 text-[12px] font-medium ${t.good ? "text-ok" : "text-alert"}`}>
      <span className={`grid size-4 place-items-center rounded-full ${t.good ? "bg-ok/90 text-black" : "bg-alert/90 text-white"}`}>
        <Icon className="size-2.5" />
      </span>
      {t.text}
    </span>
  );
}

export function StatCard({ label, value, hint, tone = "text-white", trend }: { label: string; value: string; hint?: string; tone?: string; trend?: Trend }) {
  return (
    <Card className="px-5 py-4">
      <div className="flex items-center justify-between">
        <div className="text-[13px] text-muted-foreground">{label}</div>
        {trend && <TrendBadge t={trend} />}
      </div>
      <div className="mt-4 flex items-baseline gap-2">
        <span className={`text-[28px] font-semibold tabular-nums leading-none tracking-[-0.02em] ${tone}`}>{value}</span>
        {hint && <span className="text-[12.5px] text-muted-foreground">{hint}</span>}
      </div>
    </Card>
  );
}
