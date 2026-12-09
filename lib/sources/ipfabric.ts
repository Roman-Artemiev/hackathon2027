import { scenario } from "@/lib/scenario";
import { path as hopPath } from "@/lib/topology";

// Mock shaped like IP Fabric's API (/tables/inventory/devices, /tables/management/changes).
// Swap the bodies for real calls when we get access; keep the return shapes.

export async function inventoryDevices() {
  return {
    _meta: { count: scenario.devices.length, snapshot: scenario.snapshots.after.id },
    data: scenario.devices.map((d) => ({
      hostname: d.hostname,
      siteName: scenario.site,
      devType: d.kind,
      loginIp: d.ip,
      rack: d.rack,
    })),
  };
}

export async function compareSnapshots(before: string, after: string) {
  return {
    _meta: { before, after, count: scenario.changes.length },
    data: scenario.changes.map((c) => ({
      id: c.id,
      hostname: c.hostname,
      status: "changed" as const,
      ts: c.at,
      author: c.author,
      ticket: c.ticket,
      section: c.section,
      summary: c.summary,
      diff: c.diff,
    })),
  };
}

/** Path lookup. `assumeRollback` simulates the network with the given change reverted. */
export async function pathLookup(src: string, dst: string, opts: { port?: number; assumeRollback?: string } = {}) {
  const hops = hopPath(scenario.devices, src, dst);
  const dstIp = scenario.devices.find((d) => d.hostname === dst)?.ip ?? "";
  const port = opts.port ?? 5432;
  const blockedBy = scenario.changes.find(
    (c) =>
      c.blocks &&
      c.id !== opts.assumeRollback &&
      hops.includes(c.hostname) &&
      c.blocks.port === port &&
      dstIp.startsWith(c.blocks.dstPrefix.split(".").slice(0, 3).join(".")),
  );
  return {
    src,
    dst,
    port,
    hops,
    status: blockedBy ? ("blocked" as const) : ("ok" as const),
    blockedAt: blockedBy ? { hostname: blockedBy.hostname, changeId: blockedBy.id, rule: blockedBy.diff.find((l) => l.op === "+")?.text } : null,
    violations: blockedBy ? 1 : 0,
  };
}
