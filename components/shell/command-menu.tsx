"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { create } from "zustand";
import { FOLLOW_UPS } from "@/components/chat/chat";
import { useChatInbox } from "@/components/chat/inbox";
import {
  Camera,
  GitCompareArrows,
  LayoutGrid,
  Map,
  Play,
  RotateCcw,
  Server,
  Siren,
  Sparkles,
  Terminal,
} from "@/components/icons";
import {
  Command,
  CommandDialog,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from "@/components/ui/command";
import { scenario } from "@/lib/scenario";
import { SITES } from "@/lib/site-layouts";
import { useScenario, type SiteId } from "@/lib/store";

export const usePalette = create<{
  open: boolean;
  setOpen: (o: boolean) => void;
}>((set) => ({
  open: false,
  setOpen: (open) => set({ open }),
}));

const PAGES = [
  { href: "/", label: "Overview", hint: "3D map", Icon: LayoutGrid },
  { href: "/incidents", label: "Incidents", hint: "Better Stack", Icon: Siren },
  {
    href: "/changes",
    label: "Changes",
    hint: "config diffs",
    Icon: GitCompareArrows,
  },
  { href: "/snapshots", label: "Snapshots", hint: "IP Fabric", Icon: Camera },
  {
    href: "/backend",
    label: "Backend console",
    hint: "API playground",
    Icon: Terminal,
  },
];

/** ⌘K / Ctrl+K: jump to pages, sites, devices and changes, or ask Rudolph anything. */
export function CommandMenu() {
  const { open, setOpen } = usePalette();
  const [q, setQ] = useState("");
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        usePalette.setState((s) => ({ open: !s.open }));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const run = (fn: () => void) => {
    setOpen(false);
    setQ("");
    fn();
  };
  const toMap = () =>
    pathname !== "/" && pathname !== "/backend" && router.push("/");
  const ask = (text: string) =>
    run(() => {
      toMap();
      useChatInbox.getState().ask(text);
    });
  const goSite = (id: SiteId) =>
    run(() => {
      useScenario.getState().setSite(id);
      if (pathname !== "/") router.push("/");
    });

  return (
    <CommandDialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setQ("");
      }}
      title="Search"
      description="Jump anywhere or ask Rudolph"
      className="border border-white/[0.08] bg-[#0f1118] sm:max-w-[560px]"
    >
      <Command className="bg-transparent">
        <CommandInput
          value={q}
          onValueChange={setQ}
          placeholder="Search pages, devices, changes… or ask Rudolph"
        />
        <CommandList className="max-h-[420px]">

          {q.trim() && (
            <CommandGroup heading="Rudolph" forceMount>
              <CommandItem
                value={`ask ${q}`}
                forceMount
                onSelect={() => ask(q.trim())}
              >
                <Sparkles className="text-grinch" />
                <span className="truncate">
                  Ask Rudolph: <span className="text-white">{q.trim()}</span>
                </span>
                <CommandShortcut>↵</CommandShortcut>
              </CommandItem>
            </CommandGroup>
          )}

          <CommandGroup heading="Actions">
            <CommandItem
              value="find the grinch inc-1207 hunt root cause"
              onSelect={() => ask(`Find the Grinch in ${scenario.incident.id}`)}
            >
              <Siren className="text-alert" />
              Find the Grinch in {scenario.incident.id}
            </CommandItem>
            <CommandItem
              value="run demo 30s"
              onSelect={() =>
                run(() => {
                  if (pathname !== "/") router.push("/");
                  useScenario.getState().startDemo();
                })
              }
            >
              <Play />
              Run the 30s demo
            </CommandItem>
            <CommandItem
              value="reset scene camera view"
              onSelect={() => run(() => useScenario.getState().reset())}
            >
              <RotateCcw />
              Reset the scene
            </CommandItem>
          </CommandGroup>

          <CommandGroup heading="Pages">
            {PAGES.map((p) => (
              <CommandItem
                key={p.href}
                value={`page ${p.label} ${p.hint}`}
                onSelect={() => run(() => router.push(p.href))}
              >
                <p.Icon />
                {p.label}
                <CommandShortcut>{p.hint}</CommandShortcut>
              </CommandItem>
            ))}
          </CommandGroup>

          <CommandGroup heading="Sites">
            {SITES.map((s) => (
              <CommandItem
                key={s.id}
                value={`site ${s.name} ${s.id}`}
                onSelect={() => goSite(s.id as SiteId)}
              >
                <Map />
                {s.name}
                <CommandShortcut>{s.meta}</CommandShortcut>
              </CommandItem>
            ))}
          </CommandGroup>

          <CommandGroup heading="Devices · Prague-1">
            {scenario.devices.map((d) => (
              <CommandItem
                key={d.hostname}
                value={`device ${d.hostname} ${d.kind} ${d.ip} rack ${d.rack}`}
                onSelect={() =>
                  run(() => {
                    const s = useScenario.getState();
                    s.setSite("prague-1");
                    s.selectRack(d.rack);
                    if (pathname !== "/") router.push("/");
                  })
                }
              >
                <Server />
                <span className="font-mono text-[12.5px]">{d.hostname}</span>
                <span className="text-muted-foreground">
                  {d.kind} · rack {d.rack}
                </span>
                <CommandShortcut className="font-mono">{d.ip}</CommandShortcut>
              </CommandItem>
            ))}
          </CommandGroup>

          <CommandGroup heading="Config changes">
            {scenario.changes.map((c) => (
              <CommandItem
                key={c.id}
                value={`change ${c.id} ${c.hostname} ${c.author} ${c.summary}`}
                onSelect={() => run(() => router.push("/changes"))}
              >
                <GitCompareArrows />
                <span className="shrink-0 whitespace-nowrap font-mono text-[12.5px]">{c.id}</span>
                <span className="truncate text-muted-foreground">
                  {c.hostname} · {c.summary}
                </span>
              </CommandItem>
            ))}
          </CommandGroup>

          <CommandGroup heading="Ask Rudolph">
            {FOLLOW_UPS.map((f) => (
              <CommandItem
                key={f.q}
                value={`ask ${f.q}`}
                onSelect={() => ask(f.q)}
              >
                <f.Icon />
                {f.q}
              </CommandItem>
            ))}
          </CommandGroup>
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
