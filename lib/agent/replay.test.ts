import { describe, expect, it } from "vitest";
import type { UIMessageChunk } from "ai";
import { scenario } from "@/lib/scenario";
import { buildSystemPrompt } from "./prompt";
import { buildReplayAnswer, writeReplay } from "./replay";
import { tools } from "./tools";

async function record() {
  const chunks: UIMessageChunk[] = [];
  const results = await writeReplay({ write: (c) => chunks.push(c as UIMessageChunk) }, { delayMs: 0 });
  return { chunks, results };
}

describe("agent prompt and tools", () => {
  it("prompt names the snapshots and incident", () => {
    const p = buildSystemPrompt();
    expect(p).toContain(`${scenario.snapshots.before.id} → ${scenario.snapshots.after.id}`);
    expect(p).toContain(scenario.incident.id);
  });

  it("exposes the 4 analysis tools plus incident_note", () => {
    expect(Object.keys(tools).sort()).toEqual(["bstack_incident", "incident_note", "ipf_compare", "ipf_path", "score_changes"]);
  });

  it("prompt forbids filler, mirrors the replay shape and gates incident_note", () => {
    const p = buildSystemPrompt();
    expect(p).toMatch(/No preamble/);
    for (const s of ["alerts → <N> causes.", "Rejected:", "Rollback check:", "Recommend: roll back"]) expect(p).toContain(s);
    expect(p).toMatch(/incident_note[^]*ONLY when the user explicitly asks/);
  });
});

describe("replay stream", () => {
  it("calls the tools in prompt order with real outputs", async () => {
    const { chunks } = await record();
    const calls = chunks.filter((c) => c.type === "tool-input-available");
    expect(calls.map((c) => c.toolName)).toEqual([
      "bstack_incident",
      "ipf_compare",
      "score_changes",
      "ipf_path",
      "ipf_path",
    ]);
    const outputs = chunks.filter((c) => c.type === "tool-output-available");
    expect(outputs).toHaveLength(calls.length);
    expect(outputs.map((o) => o.toolCallId)).toEqual(calls.map((c) => c.toolCallId));
    expect(new Set(calls.map((c) => c.toolCallId)).size).toBe(calls.length);
  });

  it("second path call simulates rolling back the top change", async () => {
    const { chunks, results } = await record();
    const paths = chunks.filter((c) => c.type === "tool-input-available" && c.toolName === "ipf_path");
    const root = results.score.causes.find((c) => c.verdict === "root_cause");
    expect((paths[0] as { input: Record<string, unknown> }).input.assumeRollback).toBeUndefined();
    expect((paths[1] as { input: Record<string, unknown> }).input.assumeRollback).toBe(root?.changeId);
  });

  it("streams balanced steps and one text part", async () => {
    const { chunks } = await record();
    const starts = chunks.filter((c) => c.type === "start-step").length;
    expect(starts).toBe(chunks.filter((c) => c.type === "finish-step").length);
    expect(chunks.filter((c) => c.type === "text-start")).toHaveLength(1);
    expect(chunks.filter((c) => c.type === "text-end")).toHaveLength(1);
    expect(chunks.some((c) => c.type === "start" || c.type === "finish")).toBe(false);
  });

  it("is deterministic", async () => {
    const text = (cs: UIMessageChunk[]) =>
      cs.flatMap((c) => (c.type === "text-delta" ? [c.delta] : [])).join("");
    const a = await record();
    const b = await record();
    expect(text(a.chunks)).toBe(text(b.chunks));
    expect(text(a.chunks)).toBe(buildReplayAnswer(a.results));
  });
});

describe("buildReplayAnswer", () => {
  it("follows the system prompt shape", async () => {
    const { results } = await record();
    const answer = buildReplayAnswer(results);
    const root = results.score.causes.find((c) => c.verdict === "root_cause")!;
    const lines = answer.split("\n");

    expect(lines[0]).toBe(`${results.incident.alert_count} alerts → ${results.score.causes.length} causes.`);
    for (const c of results.score.causes) expect(answer).toContain(`${c.rank}. ${c.hostname} · rack ${c.rack}`);
    expect(answer).toMatch(/^Rollback check: /m);
    expect(answer).toContain(`Recommend: roll back ${root.changeId} on ${root.hostname}.`);
    expect(answer).toMatch(/^What happened: .*no ticket/m);
    expect(answer).toContain("Where to go: Prague-1 · Floor 1 (Compute hall) · Row B · Rack R7 · U42 · SW-14");
    expect(answer).toContain("Next steps:");
    expect(answer).toContain("Rejected:");
  });

  it("cites diff line, timing and path evidence for the root cause", async () => {
    const { results } = await record();
    const answer = buildReplayAnswer(results);
    const root = results.score.causes.find((c) => c.verdict === "root_cause")!;
    const added = results.compare.data.find((c) => c.id === root.changeId)!.diff.find((l) => l.op === "+")!;
    expect(answer).toContain(`Diff line ${added.line}`);
    expect(answer).toMatch(/min before the first alert/);
    expect(results.pathNow.status).toBe("blocked");
    expect(results.pathRollback.status).toBe("ok");
    expect(answer).toContain(`blocked at ${root.hostname}`);
    expect(answer).toContain(`With ${root.changeId} rolled back: ok`);
  });

  it("lists every non-top change as rejected", async () => {
    const { results } = await record();
    const answer = buildReplayAnswer(results);
    const root = results.score.causes.find((c) => c.verdict === "root_cause")!;
    for (const c of results.score.changes.filter((c) => c.id !== root.changeId)) {
      expect(answer).toContain(`- ${c.id} on ${c.hostname}`);
    }
  });

  it("singular cause and no root cause still produce a sane answer", async () => {
    const { results } = await record();
    const answer = buildReplayAnswer({
      ...results,
      score: {
        changes: results.score.changes.map((c) => ({ ...c, score: 0 })),
        causes: [{ ...results.score.causes[2], rank: 1 }],
        rootLocation: null,
      },
    });
    expect(answer.split("\n")[0]).toBe(`${results.incident.alert_count} alerts → 1 cause.`);
    expect(answer).toContain("no change in the window explains the storm");
  });
});
