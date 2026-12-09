"use client";

import Link from "next/link";
import { scenario } from "@/lib/scenario";
import { useScenario } from "@/lib/store";

export function Header() {
  const alertCount = useScenario((s) => s.alertCount);
  return (
    <header className="flex h-12 shrink-0 items-center gap-4 border-b px-4 text-sm">
      <span className="font-semibold">
        Rudolph <span className="text-muted-foreground">·</span> <span className="text-grinch">Grinch Hunter</span>
      </span>
      <span className="hidden items-center gap-2 text-muted-foreground md:flex">
        <span className="size-2 rounded-full bg-ok" />
        LIVE · IP Fabric snapshot #{scenario.snapshots.before.id} → #{scenario.snapshots.after.id} · Better Stack{" "}
        {scenario.incident.id}
      </span>
      <Link href="/backend" className="ml-auto shrink-0 text-xs text-muted-foreground hover:text-foreground">Test backend</Link>
      <span className="flex items-center gap-2 font-medium text-alert">
        <span className="size-2 rounded-full bg-alert" />
        {alertCount} alerts
      </span>
    </header>
  );
}
