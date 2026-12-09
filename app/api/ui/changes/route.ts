import { connection } from "next/server";
import { toolImpl } from "@/lib/agent/tools";
import { locate } from "@/lib/location";
import { scenario } from "@/lib/scenario";
import { WINDOW_MIN } from "@/lib/score";
import { compareSnapshots, listSnapshots } from "@/lib/sources/ipfabric";

// Changes page: every config change IP Fabric saw, snapshot by snapshot (#n-1 → #n), through the
// same IP Fabric client the agent uses (live box if IPF_URL is set, otherwise the mock API).
export async function GET() {
  await connection();
  const snaps = await listSnapshots();
  const asc = [...snaps.data].sort((a, b) => a.tsStart - b.tsStart);
  const pairs = asc.slice(1).map((s, i) => [asc[i], s] as const);
  const [compares, score] = await Promise.all([
    Promise.all(pairs.map(([a, b]) => compareSnapshots(a.num, b.num).then((r) => ({ snapshot: b.num, r })))),
    toolImpl.score_changes({ incidentId: scenario.incident.id }),
  ]);
  const root = score.causes.find((c) => c.verdict === "root_cause")?.changeId ?? null;
  const scoreOf = new Map(score.changes.map((c) => [c.id, c.score]));
  const firstAlert = Date.parse(scenario.incident.startedAt);

  const changes = compares
    .flatMap(({ snapshot, r }) => r.data.map((c) => ({ ...c, snapshot })))
    .map((c) => {
      const at = Date.parse(c.ts);
      const loc = locate(c.hostname);
      return {
        ...c,
        at,
        site: loc?.site ?? "—",
        place: loc?.text ?? c.hostname,
        model: loc?.model ?? null,
        mgmtIp: loc?.mgmtIp ?? null,
        inWindow: at <= firstAlert && firstAlert - at <= WINDOW_MIN * 60_000,
        grinch: c.id === root,
        score: scoreOf.get(c.id) ?? null,
      };
    })
    .sort((a, b) => b.at - a.at);

  return Response.json({
    source: compares[0]?.r._meta.source ?? snaps.source,
    snapshots: asc.map((s) => s.num),
    incident: { id: scenario.incident.id, firstAlert: scenario.incident.startedAt, windowMin: WINDOW_MIN },
    changes,
  });
}
