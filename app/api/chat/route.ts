import { xai } from "@ai-sdk/xai";
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  isStepCount,
  streamText,
  toUIMessageStream,
  tool,
  type UIMessage,
} from "ai";
import { z } from "zod";
import { scenario } from "@/lib/scenario";
import { rankCauses, scoreChanges } from "@/lib/score";
import { getAlerts, getIncident } from "@/lib/sources/betterstack";
import { compareSnapshots, pathLookup } from "@/lib/sources/ipfabric";

export const maxDuration = 60;

const SYSTEM = `You are Rudolph, the network incident hunter inside Grinch Hunter.
Better Stack knows WHEN things broke. IP Fabric knows WHAT changed in the network. You connect them.

When the user reports an incident or asks to find the Grinch:
1. Call bstack_incident to get the incident and alert storm.
2. Call ipf_compare with snapshots ${scenario.snapshots.before.id} → ${scenario.snapshots.after.id}.
3. Call score_changes. The score is computed by code. Never override it, only explain it.
4. Call ipf_path for an affected path, once as-is and once with assumeRollback set to the top change id.
Then answer in this shape, short, no filler:
"500 alerts → 3 causes." then the 3 causes (hostname, rack, alerts, share, verdict, one-line evidence: diff line, path hop, timing),
then "Rollback check: <path result>" and "Recommend: roll back <change id> on <host>."
Always cite evidence (diff line, path hops, alert counts). Say which candidate was rejected and why.
Incident: ${scenario.incident.id}. Site: ${scenario.site}. Times are UTC.`;

const tools = {
  bstack_incident: tool({
    description: "Better Stack: fetch an incident with its alert storm summary.",
    inputSchema: z.object({ incidentId: z.string().describe("e.g. INC-1207") }),
    execute: async ({ incidentId }) => getIncident(incidentId),
  }),
  ipf_compare: tool({
    description: "IP Fabric: diff two network snapshots, returns config changes with line diffs.",
    inputSchema: z.object({ before: z.string(), after: z.string() }),
    execute: async ({ before, after }) => compareSnapshots(before, after),
  }),
  ipf_path: tool({
    description: "IP Fabric path lookup between two hosts. Set assumeRollback to a change id to simulate reverting it.",
    inputSchema: z.object({
      src: z.string(),
      dst: z.string(),
      port: z.number().optional(),
      assumeRollback: z.string().optional(),
    }),
    execute: async ({ src, dst, port, assumeRollback }) => pathLookup(src, dst, { port, assumeRollback }),
  }),
  score_changes: tool({
    description: "Deterministic suspicion score per change (time proximity × alerts under it) and the top 3 causes.",
    inputSchema: z.object({ incidentId: z.string() }),
    execute: async ({ incidentId }) => {
      void incidentId; // live Better Stack will filter by this
      const alerts = await getAlerts();
      const scored = scoreChanges(scenario, alerts);
      return {
        changes: scored.map((s) => ({
          id: s.change.id,
          hostname: s.change.hostname,
          score: s.score,
          minutesBeforeFirstAlert: s.minutesBeforeFirstAlert,
          alertsUnder: s.alertsUnder,
        })),
        causes: rankCauses(scenario, alerts, scored),
      };
    },
  }),
};

export async function POST(req: Request) {
  if (!process.env.XAI_API_KEY) {
    return Response.json({ error: "XAI_API_KEY is not set. Add it to .env.local." }, { status: 503 });
  }
  const { messages }: { messages: UIMessage[] } = await req.json();

  const result = streamText({
    model: xai(process.env.XAI_MODEL ?? "grok-4.3"),
    system: SYSTEM,
    messages: await convertToModelMessages(messages),
    tools,
    stopWhen: isStepCount(8),
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream }),
  });
}
