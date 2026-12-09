import { connection } from "next/server";
import { compareSnapshots, deviceChanges, listSnapshots } from "@/lib/sources/ipfabric";

// Snapshots page: the snapshot list, plus a compare of any two (?before=4821&after=4822).
export async function GET(req: Request) {
  await connection();
  const q = new URL(req.url).searchParams;
  const snaps = await listSnapshots();
  const last = snaps.data[0];
  const after = q.get("after") ?? last?.num;
  const before = q.get("before") ?? snaps.data[1]?.num;
  if (!after || !before) return Response.json({ source: snaps.source, snapshots: snaps.data, compare: null });

  const [lo, hi] = Number(before) < Number(after) ? [before, after] : [after, before];
  const adjacent = snaps.data.findIndex((s) => s.num === hi) + 1 === snaps.data.findIndex((s) => s.num === lo);
  const [cmp, devs] = await Promise.all([
    compareSnapshots(lo, hi),
    // IP Fabric only tracks device adds/removes between consecutive loaded snapshots here.
    adjacent ? deviceChanges(lo, hi) : Promise.resolve(null),
  ]);
  const hiSnap = snaps.data.find((s) => s.num === hi);
  return Response.json({
    source: snaps.source,
    snapshots: snaps.data,
    compare: {
      before: lo,
      after: hi,
      changes: cmp.data.map((c) => ({
        id: c.id,
        hostname: c.hostname,
        ts: c.ts,
        author: c.author,
        ticket: c.ticket,
        // IP Fabric's summary for routine changes is generic ("1 line(s) added…"): show the changed line.
        summary: /^\d+ line\(s\)/.test(c.summary) ? ((c.diff.find((l) => l.op === "+") ?? c.diff.find((l) => l.op === "-"))?.text.trim() ?? c.summary) : c.summary,
      })),
      added: devs?.added ?? [],
      removed: devs?.removed ?? [],
      addedCount: devs ? devs.added.length : (hiSnap?.deviceAddedCount ?? 0),
      removedCount: devs ? devs.removed.length : (hiSnap?.deviceRemovedCount ?? 0),
    },
  });
}
