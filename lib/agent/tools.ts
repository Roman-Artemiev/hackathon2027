import { tool } from "ai";
import { z } from "zod";
import { locate } from "@/lib/location";
import { scenario } from "@/lib/scenario";
import { rankCauses, scoreChanges, WINDOW_MIN } from "@/lib/score";
import { getAlerts, getIncident, postIncidentNote } from "@/lib/sources/betterstack";
import { compareSnapshots, pathLookup } from "@/lib/sources/ipfabric";

/** Why a scored change is not the Grinch. Code decides, so Grok and the replay say the same thing. */
export function rejectReason(c: { minutesBeforeFirstAlert: number; alertsUnder: number }): string {
  if (c.minutesBeforeFirstAlert < 0) return `made ${Math.abs(c.minutesBeforeFirstAlert)} min after the first alert`;
  if (c.minutesBeforeFirstAlert > WINDOW_MIN)
    return `${c.minutesBeforeFirstAlert} min before the first alert, outside the ${WINDOW_MIN} min window`;
  if (c.alertsUnder === 0) return "no alerts on any path through it";
  return `only ${c.alertsUnder} alerts under it`;
}

// Plain implementations, shared by the Grok tools and the replay script so both run the same code.
export const toolImpl = {
  bstack_incident: async ({ incidentId }: { incidentId: string }) => getIncident(incidentId),
  ipf_compare: async ({ before, after }: { before: string; after: string }) => compareSnapshots(before, after),
  ipf_path: async ({ src, dst, port, assumeRollback }: PathInput) => pathLookup(src, dst, { port, assumeRollback }),
  score_changes: async ({ incidentId }: { incidentId: string }) => {
    const alerts = await getAlerts(incidentId); // live Telemetry storm when complete, else the seeded mock
    const scored = scoreChanges(scenario, alerts);
    const causes = rankCauses(scenario, alerts, scored);
    const root = causes.find((c) => c.verdict === "root_cause");
    return {
      changes: scored.map((s) => ({
        id: s.change.id,
        hostname: s.change.hostname,
        score: s.score,
        minutesBeforeFirstAlert: s.minutesBeforeFirstAlert,
        alertsUnder: s.alertsUnder,
        rejectReason: rejectReason(s),
      })),
      causes,
      // Where an engineer physically goes to fix it (site · floor · row · rack · unit, model, mgmt IP).
      rootLocation: root ? (locate(root.hostname)?.text ?? null) : null,
    };
  },
  incident_note: async ({ incidentId, text }: { incidentId: string; text: string }) => postIncidentNote(incidentId, text),
};

export type PathInput = { src: string; dst: string; port?: number; assumeRollback?: string };
export type ToolName = keyof typeof toolImpl;
export type IncidentResult = Awaited<ReturnType<typeof toolImpl.bstack_incident>>;
export type CompareResult = Awaited<ReturnType<typeof toolImpl.ipf_compare>>;
export type PathResult = Awaited<ReturnType<typeof toolImpl.ipf_path>>;
export type ScoreResult = Awaited<ReturnType<typeof toolImpl.score_changes>>;
export type NoteToolResult = Awaited<ReturnType<typeof toolImpl.incident_note>>;

export const tools = {
  bstack_incident: tool({
    description: "Better Stack: fetch an incident with its alert storm summary.",
    inputSchema: z.object({ incidentId: z.string().describe("e.g. INC-1207") }),
    execute: toolImpl.bstack_incident,
  }),
  ipf_compare: tool({
    description: "IP Fabric: diff two network snapshots, returns config changes with line diffs.",
    inputSchema: z.object({ before: z.string(), after: z.string() }),
    execute: toolImpl.ipf_compare,
  }),
  ipf_path: tool({
    description: "IP Fabric path lookup between two hosts. Set assumeRollback to a change id to simulate reverting it.",
    inputSchema: z.object({
      src: z.string(),
      dst: z.string(),
      port: z.number().optional(),
      assumeRollback: z.string().optional(),
    }),
    execute: toolImpl.ipf_path,
  }),
  score_changes: tool({
    description: "Deterministic suspicion score per change (time proximity × alerts under it) and the top 3 causes.",
    inputSchema: z.object({ incidentId: z.string() }),
    execute: toolImpl.score_changes,
  }),
  incident_note: tool({
    description:
      "Better Stack: write a note (Markdown) into the incident timeline. Use ONLY when the user explicitly asks to post/write/save the conclusion to Better Stack.",
    inputSchema: z.object({
      incidentId: z.string().describe("Incident id the user is working on, e.g. INC-1207 or a numeric Better Stack id"),
      text: z.string().min(1).max(5000).describe("The conclusion to record: root cause, evidence, recommended rollback"),
    }),
    execute: toolImpl.incident_note,
  }),
};
