import { DemoCamera } from "@/components/demo/demo-camera";
import { DemoPlayer } from "@/components/demo/demo-player";
import { DemoRemote } from "@/components/demo/demo-remote";
import { SidePanel } from "@/components/overlay/dock";
import { HoverCard } from "@/components/overlay/hover-card";
import { Hud } from "@/components/overlay/hud";
import { SceneMount } from "@/components/scene/scene-mount";
import { AppShell } from "@/components/shell/app-shell";

export default function Home() {
  return (
    <>
      {/* The camera zooms the app during the guided demo; the demo's overlay stays outside it. */}
      <DemoCamera>
        <AppShell>
          <main data-demo="map" className="relative min-h-0 flex-1 overflow-hidden">
            <SceneMount />
            <div className="pointer-events-none absolute inset-0">
              <Hud />
              <div className="absolute bottom-5 right-5 top-5 w-[332px]">
                <SidePanel />
              </div>
            </div>
            <HoverCard />
          </main>
        </AppShell>
      </DemoCamera>
      <DemoPlayer />
      <DemoRemote />
    </>
  );
}
