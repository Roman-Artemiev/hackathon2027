import { describe, expect, it } from "vitest";
import { generateAlertStorm } from "@/lib/alerts";
import { scenario } from "@/lib/scenario";
import { analyze, failingFlow } from "./analysis";
import { mockLink, type IncidentState } from "./state";
import { buildTimeline } from "./timeline";
import { buildTopology } from "./topology";

const alerts = generateAlertStorm(scenario);
const { grinch, causes } = analyze(scenario, alerts);
const status = (v: ReturnType<typeof buildTopology>) => Object.fromEntries(v.devices.map((d) => [d.hostname, d.status]));

describe("analysis", () => {
  it("finds chg-001 on SW-14 as the Grinch", () => {
    expect(grinch).toEqual({ hostname: "SW-14", rack: "R7", changeId: "chg-001", at: "2026-12-24T02:58:00Z", summary: expect.stringContaining("ACL line 40") });
    expect(causes[0]).toMatchObject({ hostname: "SW-14", verdict: "root_cause", changeId: "chg-001" });
  });
  it("failing flow is web-01 -> db-7-01:5432", () => {
    expect(failingFlow(scenario, alerts, "chg-001")).toEqual({ src: "web-01", dst: "db-7-01", port: 5432 });
  });
});

describe("buildTopology", () => {
  it("calm: everything ok/switch, no alerts, no grinch", () => {
    const v = buildTopology(scenario, "calm", alerts, grinch);
    expect(v.alertCount).toBe(0);
    expect(v.devices.every((d) => d.status === "ok" || d.status === "switch")).toBe(true);
    expect(v.devices.every((d) => d.alertCount === 0 && !d.isGrinch)).toBe(true);
    expect(v.blastRadius).toEqual([]);
    expect(v.grinch).toBeNull();
    expect(v.racks.every((r) => r.status === "ok")).toBe(true);
  });

  it("storm: statuses from alerts, grinch not revealed yet", () => {
    const v = buildTopology(scenario, "storm", alerts, grinch);
    expect(v.alertCount).toBe(500);
    expect(status(v)).toEqual({
      "EDGE-RTR-1": "switch", "FW-1": "switch", "CORE-1": "switch",
      "SW-01": "switch", "SW-03": "switch", "SW-05": "switch", "SW-09": "switch", "SW-14": "switch",
      "web-01": "down", "web-02": "down", "app-3-01": "ok", "srv-5-02": "slow", "db-7-01": "down",
    });
    expect(v.devices.find((d) => d.hostname === "web-01")?.alertCount).toBe(180);
    expect(v.grinch).toBeNull();
    expect(v.blastRadius).toEqual([]);
  });

  it("found: grinch on SW-14 and blast radius to every failed device", () => {
    const v = buildTopology(scenario, "found", alerts, grinch);
    const sw14 = v.devices.find((d) => d.hostname === "SW-14")!;
    expect(sw14).toMatchObject({ isGrinch: true, status: "switch", rack: "R7" });
    expect(sw14.change).toEqual({ id: "chg-001", at: "2026-12-24T02:58:00Z", summary: expect.any(String), diffLine: "deny tcp any 10.7.0.0/24 eq 5432" });
    expect(v.devices.filter((d) => d.isGrinch).map((d) => d.hostname)).toEqual(["SW-14"]);
    expect(v.blastRadius).toEqual([
      { from: "SW-14", to: "db-7-01", alertCount: 470, hops: ["SW-14", "db-7-01"] },
      { from: "SW-14", to: "web-01", alertCount: 180, hops: ["SW-14", "CORE-1", "SW-01", "web-01"] },
      { from: "SW-14", to: "web-02", alertCount: 140, hops: ["SW-14", "CORE-1", "SW-03", "web-02"] },
    ]);
    expect(v.blastRadius.some((e) => e.to === "srv-5-02")).toBe(false); // unrelated disk issue
    expect(v.racks.find((r) => r.rack === "R7")).toMatchObject({ hasGrinch: true, status: "down", alertCount: 150 });
    expect(v.grinch).toMatchObject({ hostname: "SW-14", changeId: "chg-001", rolledBack: false });
  });

  it("rolledBack: all green, grinch kept as defeated, no blast radius", () => {
    const v = buildTopology(scenario, "rolledBack", alerts, grinch);
    expect(v.alertCount).toBe(0);
    expect(v.devices.every((d) => d.status === "ok" || d.status === "switch")).toBe(true);
    expect(v.blastRadius).toEqual([]);
    expect(v.grinch).toMatchObject({ hostname: "SW-14", rolledBack: true });
  });
});

describe("buildTimeline", () => {
  const base: IncidentState = { phase: "calm", grinch: null, startedAt: null, foundAt: null, rolledBackAt: null, rolledBackChange: null, note: null, betterstack: mockLink() };

  it("calm: only snapshot + changes", () => {
    const tl = buildTimeline(scenario, base, alerts);
    expect(tl.map((e) => e.type)).toEqual(["snapshot", "change", "change", "change"]);
    expect(tl.at(-1)).toMatchObject({ at: "2026-12-24T02:58:00.000Z", changeId: "chg-001", isGrinch: false });
  });

  it("rolledBack: change 02:58 -> first alert 03:00 -> found -> rollback on scenario clock", () => {
    const tl = buildTimeline(
      scenario,
      {
        ...base,
        phase: "rolledBack",
        grinch: grinch!,
        startedAt: "2026-12-09T10:00:00.000Z",
        foundAt: "2026-12-09T10:00:30.000Z",
        rolledBackAt: "2026-12-09T10:01:15.000Z",
        rolledBackChange: "chg-001",
      },
      alerts,
    );
    expect(tl.map((e) => [e.type, e.at])).toEqual([
      ["snapshot", "2026-12-23T23:00:00.000Z"],
      ["change", "2026-12-24T01:50:00.000Z"],
      ["change", "2026-12-24T02:40:00.000Z"],
      ["change", "2026-12-24T02:58:00.000Z"],
      ["snapshot", "2026-12-24T03:00:00.000Z"],
      ["incident_start", "2026-12-24T03:00:00.000Z"],
      ["first_alert", "2026-12-24T03:00:00.000Z"],
      ["found", "2026-12-24T03:00:30.000Z"],
      ["rollback", "2026-12-24T03:01:15.000Z"],
    ]);
    expect(tl.find((e) => e.changeId === "chg-001" && e.type === "change")?.isGrinch).toBe(true);
    expect(tl.find((e) => e.type === "rollback")).toMatchObject({ wallAt: "2026-12-09T10:01:15.000Z", hostname: "SW-14" });
  });
});
