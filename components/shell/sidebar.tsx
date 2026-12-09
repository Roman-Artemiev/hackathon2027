"use client";

import { Camera, GitCompareArrows, LayoutGrid, Search, Siren, Terminal } from "@/components/icons";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import { SITES } from "@/lib/site-layouts";
import { useScenario } from "@/lib/store";
import { usePalette } from "./command-menu";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", icon: LayoutGrid, label: "Overview" },
  { href: "/incidents", icon: Siren, label: "Incidents" },
  { href: "/changes", icon: GitCompareArrows, label: "Changes" },
  { href: "/snapshots", icon: Camera, label: "Snapshots" },
];

const item = (active: boolean) =>
  cn("relative flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-[13.5px] transition", active ? "bg-white/[0.07] text-white" : "text-white/60 hover:bg-white/[0.04] hover:text-white");

export function Sidebar() {
  const { phase, site, setSite, alertCount } = useScenario();
  const pathname = usePathname();
  const router = useRouter();
  const hot = phase === "storm" || phase === "found";

  return (
    <aside className="flex h-full w-[232px] shrink-0 flex-col border-r border-white/[0.06] bg-sidebar">
      <div className="flex h-14 items-center gap-2.5 px-5">
        <Image src="/rudolph.png" alt="Rudolph" width={30} height={30} className="size-[30px] rounded-lg ring-1 ring-white/10" priority />
        <span className="text-[14px] font-semibold tracking-tight">Rudolph</span>
      </div>

      <div className="px-3">
        <button onClick={() => usePalette.getState().setOpen(true)} className="flex h-9 w-full items-center gap-2 rounded-lg bg-white/[0.04] px-2.5 text-[13px] text-white/45 ring-1 ring-inset ring-white/[0.06] transition hover:text-white/70">
          <Search className="size-4" />
          Search…
          <KbdGroup className="ml-auto">
            <Kbd>⌘</Kbd>
            <Kbd>K</Kbd>
          </KbdGroup>
        </button>
      </div>

      <div className="mt-5 px-5 text-[12px] text-white/40">Platform</div>
      <nav className="mt-1.5 flex flex-col gap-0.5 px-3">
        {NAV.map((n) => (
          <Link key={n.href} href={n.href} className={item(pathname === n.href)}>
            <n.icon className="size-[18px]" />
            {n.label}
            {n.href === "/incidents" && hot && <span className="ml-auto size-1.5 rounded-full bg-alert shadow-[0_0_6px_var(--alert)]" />}
          </Link>
        ))}
      </nav>

      <div className="mt-5 px-5 text-[12px] text-white/40">Sites</div>
      <div className="mt-1.5 flex flex-col gap-0.5 px-3">
        {SITES.map((s) => {
          const isHot = s.id === "prague-1" && hot;
          return (
            <button
              key={s.id}
              onClick={() => {
                setSite(s.id);
                if (pathname !== "/") router.push("/");
              }}
              className={cn(item(site === s.id && pathname === "/"), "h-8 text-[13px]")}
            >
              <span className={cn("ml-1 size-1.5 rounded-full", isHot ? "bg-alert shadow-[0_0_6px_var(--alert)]" : "bg-primary/80")} />
              <span className="ml-1">{s.name}</span>
              <span className={cn("ml-auto text-[11.5px] tabular-nums", isHot ? "text-alert" : "text-white/30")}>{isHot ? alertCount : s.meta}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-auto px-3 pb-2">
        <Link href="/backend" className={item(pathname === "/backend")}>
          <Terminal className="size-[18px]" />
          Backend console
        </Link>
      </div>
      <div className="flex items-center gap-2.5 border-t border-white/[0.06] px-4 py-3">
        <Avatar className="size-8">
          <AvatarFallback className="bg-primary/15 text-[11px] text-primary">YT</AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <div className="text-[13px] font-medium leading-tight">Yurii T.</div>
          <div className="text-[11.5px] text-white/40">On call · night shift</div>
        </div>
      </div>
    </aside>
  );
}
