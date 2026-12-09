import { AlertChart } from "@/components/overlay/alert-chart";
import { Dock } from "@/components/overlay/dock";
import { Hud } from "@/components/overlay/hud";
import { IncidentCard } from "@/components/overlay/incident-card";
import { SceneMount } from "@/components/scene/scene-mount";
import { Sidebar } from "@/components/shell/sidebar";
import { Topbar } from "@/components/shell/topbar";

export default function Home() {
  return (
    <div className="flex h-full">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar />
        <main className="relative min-h-0 flex-1 overflow-hidden">
          <SceneMount />
          <div className="pointer-events-none absolute inset-0">
            <Hud />
            <IncidentCard />
            <AlertChart />
            <Dock />
          </div>
        </main>
      </div>
    </div>
  );
}
