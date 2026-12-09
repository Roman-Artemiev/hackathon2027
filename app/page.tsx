import { AlertChart } from "@/components/overlay/alert-chart";
import { Dock } from "@/components/overlay/dock";
import { HoverCard } from "@/components/overlay/hover-card";
import { Hud } from "@/components/overlay/hud";
import { IncidentCard } from "@/components/overlay/incident-card";
import { Views } from "@/components/overlay/views";
import { SceneMount } from "@/components/scene/scene-mount";
import { ServerSync } from "@/components/server-sync";
import { Sidebar } from "@/components/shell/sidebar";
import { Topbar } from "@/components/shell/topbar";

export default function Home() {
  return (
    <div className="flex h-full">
      <ServerSync />
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar />
        <main className="relative min-h-0 flex-1 overflow-hidden">
          <SceneMount />
          <div className="pointer-events-none absolute inset-0">
            <Hud />
            <Views />
            <AlertChart />
            <div className="absolute bottom-5 right-5 top-5 flex w-[340px] flex-col gap-3">
              <IncidentCard />
              <Dock />
            </div>
          </div>
          <HoverCard />
        </main>
      </div>
    </div>
  );
}
