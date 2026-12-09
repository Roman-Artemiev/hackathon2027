"use client";

import { useEffect } from "react";
import { useScenario } from "@/lib/store";

// The presentation deck drives the guided demo from the presenter's clicker
// (components/presentation/remote.ts): Next starts the demo, Back stops it and puts the incident back
// to calm (which also resolves the demo's Better Stack incident if one is open). Same-origin window
// events; renders nothing.
export function DemoRemote() {
  useEffect(() => {
    const S = () => useScenario.getState();
    const onStart = () => {
      if (!S().demo.running) S().startDemo();
    };
    const onStop = () => {
      S().stopDemo();
      void S().resetDemo();
    };
    window.addEventListener("rudolph:demo-start", onStart);
    window.addEventListener("rudolph:demo-stop", onStop);
    const w = window as Window & { __rudolphRemote?: Record<string, boolean> };
    w.__rudolphRemote = { ...w.__rudolphRemote, demo: true };
    return () => {
      window.removeEventListener("rudolph:demo-start", onStart);
      window.removeEventListener("rudolph:demo-stop", onStop);
      if (w.__rudolphRemote) w.__rudolphRemote.demo = false;
    };
  }, []);
  return null;
}
