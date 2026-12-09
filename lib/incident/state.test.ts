import { beforeEach, describe, expect, it } from "vitest";
import { TransitionError, mockLink, formatDuration, getState, markFound, mttrSeconds, reset, rollback, setNote, startStorm, type Grinch } from "./state";

const g: Grinch = { hostname: "SW-14", rack: "R7", changeId: "chg-001", at: "2026-12-24T02:58:00Z", summary: "ACL" };
const t = (s: number) => new Date(Date.UTC(2026, 11, 9, 12, 0, s));

describe("incident state", () => {
  beforeEach(() => reset());

  it("starts calm", () => {
    expect(getState()).toEqual({ phase: "calm", grinch: null, startedAt: null, foundAt: null, rolledBackAt: null, rolledBackChange: null, note: null, betterstack: mockLink() });
    expect(mttrSeconds(getState(), t(50))).toBe(0);
  });

  it("calm -> storm -> found -> rolledBack -> calm", () => {
    expect(startStorm(t(0)).phase).toBe("storm");
    const f = markFound(g, t(20));
    expect(f).toMatchObject({ phase: "found", grinch: g, foundAt: t(20).toISOString() });
    expect(markFound(g, t(30)).foundAt).toBe(t(20).toISOString()); // idempotent
    expect(mttrSeconds(getState(), t(45))).toBe(45);
    const r = rollback("chg-001", g, t(75));
    expect(r).toMatchObject({ phase: "rolledBack", rolledBackChange: "chg-001", rolledBackAt: t(75).toISOString() });
    expect(mttrSeconds(r, t(999))).toBe(75); // frozen after rollback
    expect(setNote({ ok: true, source: "mock", incidentId: "INC-1207" }).note?.ok).toBe(true);
    expect(reset().phase).toBe("calm");
    expect(getState().note).toBeNull();
  });

  it("rollback straight from storm records grinch and foundAt", () => {
    startStorm(t(0));
    expect(rollback("chg-001", g, t(10))).toMatchObject({ phase: "rolledBack", grinch: g, foundAt: t(10).toISOString() });
  });

  it("rejects invalid transitions with 409", () => {
    expect(() => markFound(g)).toThrow(TransitionError);
    expect(() => rollback("chg-001", g)).toThrow(/calm/);
    startStorm(t(0));
    rollback("chg-001", g, t(1));
    expect(() => rollback("chg-001", g)).toThrow(TransitionError);
    expect(() => markFound(g)).toThrow(TransitionError);
    try {
      markFound(g);
    } catch (e) {
      expect((e as TransitionError).status).toBe(409);
    }
  });

  it("storm restarts the clock from any phase", () => {
    startStorm(t(0));
    markFound(g, t(5));
    expect(startStorm(t(9))).toMatchObject({ phase: "storm", grinch: null, foundAt: null, startedAt: t(9).toISOString() });
  });

  it("state lives on globalThis and getState returns a copy", () => {
    const s = getState();
    s.phase = "found";
    expect(getState().phase).toBe("calm");
  });

  it("formats durations", () => {
    expect(formatDuration(7)).toBe("7s");
    expect(formatDuration(134)).toBe("2m 14s");
  });
});
