"use client";

import dynamic from "next/dynamic";
import { useScenario } from "@/lib/store";
import GeoMap from "./geo-map";
import { Inspector } from "./inspector";
import { Sponsors } from "./sponsors";

// three.js needs the browser; never render it on the server.
const DcScene = dynamic(() => import("./dc-scene"), {
  ssr: false,
  loading: () => <div className="absolute inset-0 bg-[#07080d]" />,
});

/** Buildings (DCs, HQ) are a fixed-angle 3D view; wide-area sites (Stores, Logistics) are a 2D map of Czechia. */
export function SceneMount() {
  const site = useScenario((s) => s.site);
  const nonce = useScenario((s) => s.viewNonce);
  const flat = site === "stores" || site === "logistics";
  return (
    <div className="absolute inset-0">
      {flat ? <GeoMap key={`${site}-${nonce}`} site={site} /> : <DcScene />}
      {flat && <Sponsors />}
      <Inspector />
    </div>
  );
}
