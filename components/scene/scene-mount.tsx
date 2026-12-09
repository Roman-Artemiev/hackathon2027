"use client";

import dynamic from "next/dynamic";

// three.js needs the browser; never render it on the server.
const DcScene = dynamic(() => import("./dc-scene"), {
  ssr: false,
  loading: () => <div className="absolute inset-0 bg-[#07080d]" />,
});

export function SceneMount() {
  return (
    <div className="absolute inset-0">
      <DcScene />
    </div>
  );
}
