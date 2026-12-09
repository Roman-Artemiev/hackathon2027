import { tool } from "ai";
import { z } from "zod";
import { locate } from "@/lib/location";
import { scenario } from "@/lib/scenario";
import { rankCauses, scoreChanges } from "@/lib/score";
import { getAlerts, getIncident } from "@/lib/sources/betterstack";
import { compareSnapshots, pathLookup } from "@/lib/sources/ipfabric";

// Plain implementations, shared by the Grok tools and the replay script so both run the same code.
export const toolImpl = {
  bstack_incident: async ({ incidentId }: { incidentId: string }) => getIncident(incidentId),
  ipf_compare: async ({ before, after }: { before: string; after: string }) => compareSnapshots(before, after),
  ipf_path: async ({ src, dst, port, assumeRollback }: PathInput) => pathLookup(src, dst, { port, assumeRollback }),
  score_changes: async ({ incidentId }: { incidentId: string }) => {
    void incidentId; // live Better Stack will filter by this
    const alerts = await getAlerts();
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
      })),
      causes,
      // Where an engineer physically goes to fix it (site · floor · row · rack · unit, model, mgmt IP).
      rootLocation: root ? (locate(root.hostname)?.text ?? null) : null,
    };
  },
};

export type PathInput = { src: string; dst: string; port?: number; assumeRollback?: string };
export type ToolName = keyof typeof toolImpl;
export type IncidentResult = Awaited<ReturnType<typeof toolImpl.bstack_incident>>;
export type CompareResult = Awaited<ReturnType<typeof toolImpl.ipf_compare>>;
export type PathResult = Awaited<ReturnType<typeof toolImpl.ipf_path>>;
export type ScoreResult = Awaited<ReturnType<typeof toolImpl.score_changes>>;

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
};
