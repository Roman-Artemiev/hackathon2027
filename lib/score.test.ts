import { describe, expect, it } from "vitest";
import { generateAlertStorm } from "./alerts";
import { scenario } from "./scenario";
import { rankCauses, scoreChanges } from "./score";
import { path } from "./topology";

describe("alert storm", () => {
  it("is 500 alerts and identical on every run", () => {
    const a = generateAlertStorm(scenario);
    const b = generateAlertStorm(scenario);
    expect(a).toHaveLength(500);
    expect(a).toEqual(b);
  });
});

describe("topology", () => {
  it("web-01 → db-7-01 goes through SW-14", () => {
    expect(path(scenario.devices, "web-01", "db-7-01")).toEqual(["web-01", "SW-01", "CORE-1", "SW-14", "db-7-01"]);
  });
});

describe("scoring", () => {
  const alerts = generateAlertStorm(scenario);
  const scored = scoreChanges(scenario, alerts);
  const causes = rankCauses(scenario, alerts, scored);

  it("ranks the SW-14 ACL change first", () => {
    expect(scored[0].change.id).toBe("chg-001");
    expect(scored[0].score).toBeGreaterThan(0.8);
  });

  it("ignores changes outside the 30 min window", () => {
    expect(scored.find((s) => s.change.id === "chg-003")?.score).toBe(0);
  });

  it("returns 3 causes: SW-14 root, db-7-01 consequence, srv-5-02 unrelated", () => {
    expect(causes.map((c) => [c.hostname, c.verdict, c.alerts])).toEqual([
      ["SW-14", "root_cause", 320],
      ["db-7-01", "consequence", 150],
      ["srv-5-02", "unrelated", 30],
    ]);
    expect(causes[0].share).toBe(0.64);
  });
});
