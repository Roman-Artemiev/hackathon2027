import type { UIMessageStreamWriter } from "ai";
import type { Alert } from "@/lib/alerts";
import { scenario } from "@/lib/scenario";
import { getAlerts } from "@/lib/sources/betterstack";
import { alertFootprint } from "@/lib/topology";
import { WINDOW_MIN } from "@/lib/score";
import {
  toolImpl,
  type CompareResult,
  type IncidentResult,
  type PathInput,
  type PathResult,
  type ScoreResult,
  type ToolName,
} from "./tools";

// Offline / replay mode: runs the same tools Grok would, in the order the system prompt asks for,
// and builds the final answer from their outputs with plain code. Deterministic, no network to xAI.

export type ReplayResults = {
  incident: IncidentResult;
  compare: CompareResult;
  score: ScoreResult;
  pathNow: PathResult;
  pathRollback: PathResult;
};

const pct = (share: number) => `${Math.round(share * 100)}%`;
const hhmm = (iso: string | undefined) => (iso ? `${iso.slice(11, 16)} UTC` : "?");
const verdictLabel = { root_cause: "root cause", consequence: "consequence", unrelated: "unrelated" } as const;

/** Pick an affected path that crosses the root-cause host: first alert with a target whose path hits it. */
export function pickAffectedPath(alerts: Alert[], rootHost: string | undefined): { src: string; dst: string } | null {
  const withTarget = alerts.filter((a): a is Alert & { target: string } => !!a.target);
  const hit = rootHost
    ? withTarget.find((a) => alertFootprint(scenario.devices, a.device, a.target).has(rootHost))
    : undefined;
  const pick = hit ?? withTarget[0];
  return pick ? { src: pick.device, dst: pick.target } : null;
}

function describePath(p: PathResult): string {
  const route = `${p.src} → ${p.dst}:${p.port}`;
  const hops = p.hops.length ? ` (hops ${p.hops.join(" → ")})` : "";
  return p.status === "blocked" && p.blockedAt
    ? `${route} blocked at ${p.blockedAt.hostname}${hops}`
    : `${route} ${p.status}${hops}`;
}

/** Final answer text in the shape the system prompt asks for. Pure, so it is unit-tested. */
export function buildReplayAnswer(r: ReplayResults): string {
  const { incident, compare, score, pathNow, pathRollback } = r;
  const causes = score.causes;
  const root = causes.find((c) => c.verdict === "root_cause");
  const top = score.changes.find((c) => c.id === root?.changeId) ?? score.changes.find((c) => c.score > 0);
  const topDiff = compare.data.find((c) => c.id === top?.id);
  const addedLine = topDiff?.diff.find((l) => l.op === "+");

  const lines: string[] = [];
  lines.push(`${incident.alert_count} alerts → ${causes.length} ${causes.length === 1 ? "cause" : "causes"}.`);
  if (root && top && topDiff) {
    const lost = pathNow.status === "blocked" ? ` ${pathNow.src} lost ${pathNow.dst}:${pathNow.port}, so payments stopped.` : "";
    lines.push(
      `What happened: at ${hhmm(topDiff.ts)} ${topDiff.author} changed ${top.hostname} (${topDiff.ticket ?? "no ticket"}). ${topDiff.summary}.${lost}`,
    );
  }
  if (score.rootLocation) lines.push(`Where to go: ${score.rootLocation}`);
  lines.push("");

  for (const c of causes) {
    lines.push(`${c.rank}. ${c.hostname} · rack ${c.rack} · ${c.alerts} alerts (${pct(c.share)}) · ${verdictLabel[c.verdict]}`);
    if (c.verdict === "root_cause" && top) {
      const evidence = [
        `${top.id} at ${hhmm(topDiff?.ts)}, ${top.minutesBeforeFirstAlert} min before the first alert (score ${top.score}).`,
        addedLine ? `Diff line ${addedLine.line}: "+ ${addedLine.text.trim()}".` : null,
        pathNow.status === "blocked" && pathNow.blockedAt?.hostname === c.hostname
          ? `Path ${pathNow.src} → ${pathNow.dst} dies at hop ${c.hostname}.`
          : null,
      ];
      lines.push(`   ${evidence.filter(Boolean).join(" ")}`);
    } else {
      lines.push(`   ${c.reason}`);
    }
  }

  const rejected = score.changes.filter((c) => c.id !== top?.id);
  if (rejected.length) {
    lines.push("", "Rejected:");
    for (const c of rejected) {
      const why =
        c.minutesBeforeFirstAlert < 0
          ? `made ${Math.abs(c.minutesBeforeFirstAlert)} min after the first alert`
          : c.minutesBeforeFirstAlert > WINDOW_MIN
            ? `${c.minutesBeforeFirstAlert} min before the first alert, outside the ${WINDOW_MIN} min window`
            : c.alertsUnder === 0
              ? "no alerts on any path through it"
              : `only ${c.alertsUnder} alerts under it`;
      lines.push(`- ${c.id} on ${c.hostname} (score ${c.score}): ${why}.`);
    }
  }

  lines.push(
    "",
    `Rollback check: now ${describePath(pathNow)}. With ${top?.id ?? "the change"} rolled back: ${pathRollback.status}${
      pathRollback.status === "ok" ? `, ${pathRollback.violations} violations` : ""
    }.`,
  );
  if (top) {
    lines.push(`Recommend: roll back ${top.id} on ${top.hostname}.`);
    const removed = topDiff?.diff.find((l) => l.op === "-");
    lines.push(
      "",
      "Next steps:",
      `- Roll back ${top.id}${removed ? `: restore line ${removed.line} to "${removed.text.trim()}"` : ""}.`,
      `- Re-run the path check ${pathNow.src} → ${pathNow.dst}:${pathNow.port}, expect ok.`,
      `- Watch ${incident.id} in Better Stack drain to 0 alerts, then post the summary.`,
    );
  } else lines.push("Recommend: no change in the window explains the storm. Escalate to the owning team.");
  return lines.join("\n");
}

type Step = { name: ToolName; input: Record<string, unknown> };

const sleep = (ms: number, signal?: AbortSignal) =>
  ms > 0 && !signal?.aborted ? new Promise<void>((r) => setTimeout(r, ms)) : Promise.resolve();

let seq = 0;
const nextId = (p: string) => `${p}_replay_${Date.now().toString(36)}_${(++seq).toString(36)}`;

/**
 * Writes a full replay run into a UI message stream: one step per tool call
 * (tool-input-available → tool-output-available), then the answer as streamed text.
 * Does not write `start`/`finish`, so it can be appended after a failed live run.
 */
export async function writeReplay(
  writer: Pick<UIMessageStreamWriter, "write">,
  opts: { delayMs?: number; note?: string; signal?: AbortSignal } = {},
): Promise<ReplayResults> {
  const delay = opts.delayMs ?? 0;
  const incidentId = scenario.incident.id;

  const run = async <T>(step: Step, exec: () => Promise<T>): Promise<T> => {
    const toolCallId = nextId("call");
    writer.write({ type: "start-step" });
    writer.write({ type: "tool-input-available", toolCallId, toolName: step.name, input: step.input });
    await sleep(delay, opts.signal);
    try {
      const output = await exec();
      writer.write({ type: "tool-output-available", toolCallId, output });
      return output;
    } catch (e) {
      writer.write({ type: "tool-output-error", toolCallId, errorText: e instanceof Error ? e.message : String(e) });
      throw e;
    } finally {
      writer.write({ type: "finish-step" });
    }
  };

  const incident = await run({ name: "bstack_incident", input: { incidentId } }, () =>
    toolImpl.bstack_incident({ incidentId }),
  );
  const cmp = { before: scenario.snapshots.before.id, after: scenario.snapshots.after.id };
  const compare = await run({ name: "ipf_compare", input: cmp }, () => toolImpl.ipf_compare(cmp));
  const score = await run({ name: "score_changes", input: { incidentId } }, () =>
    toolImpl.score_changes({ incidentId }),
  );

  const root = score.causes.find((c) => c.verdict === "root_cause");
  const topId = root?.changeId ?? score.changes.find((c) => c.score > 0)?.id;
  const topHost = score.changes.find((c) => c.id === topId)?.hostname;
  const ends = pickAffectedPath(await getAlerts(), topHost) ?? {
    src: scenario.devices[0]?.hostname ?? "",
    dst: scenario.devices.at(-1)?.hostname ?? "",
  };
  const port = scenario.changes.find((c) => c.id === topId)?.blocks?.port;
  const pathIn: PathInput = { ...ends, ...(port !== undefined && { port }) };
  const rbIn: PathInput = { ...pathIn, ...(topId && { assumeRollback: topId }) };
  const pathNow = await run({ name: "ipf_path", input: pathIn }, () => toolImpl.ipf_path(pathIn));
  const pathRollback = await run({ name: "ipf_path", input: rbIn }, () => toolImpl.ipf_path(rbIn));

  const results: ReplayResults = { incident, compare, score, pathNow, pathRollback };
  const text = (opts.note ? `${opts.note}\n\n` : "") + buildReplayAnswer(results);

  const id = nextId("text");
  writer.write({ type: "start-step" });
  writer.write({ type: "text-start", id });
  for (const chunk of text.match(/[^\n]*\n?/g) ?? [text]) {
    if (!chunk) continue;
    writer.write({ type: "text-delta", id, delta: chunk });
    await sleep(delay / 8, opts.signal);
  }
  writer.write({ type: "text-end", id });
  writer.write({ type: "finish-step" });
  return results;
}
