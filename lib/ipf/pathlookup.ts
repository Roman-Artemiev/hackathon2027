import { scenario, type Change } from "../scenario";
import { path as hopPath } from "../topology";
import { ipToInt } from "./rng";
import { resolveSnapshot, type Snapshot } from "./snapshots";
import { devicesIn, network } from "./tables";

// Mock of IP Fabric's unicast path lookup (POST /graphs). Paths run over the demo DC topology in
// data/scenario.json; a change with `blocks` drops matching traffic on its device in every snapshot
// taken after the change. Running the lookup on an earlier snapshot is the "rollback" simulation.

export type PathLookupBody = {
  snapshot?: string;
  parameters?: {
    type?: string;
    pathLookupType?: string;
    protocol?: string;
    startingPoint?: string;
    destinationPoint?: string;
    l4Options?: { dstPorts?: string | number; srcPorts?: string | number };
  };
};

export type GraphNode = { id: string; hostname: string; sn: string | null; type: string; label: string; siteName: string };
export type GraphEdge = { id: string; source: string; target: string; protocol: string };
export type PathEvent = {
  type: "forwarded" | "dropped";
  decidingPolicyName: string | null;
  decidingRule: string | null;
  changeId?: string;
  severityInfo: { name: "info" | "error" };
};

export type PathLookupResponse = {
  graphResult: {
    graphs: { nodes: Record<string, GraphNode>; edges: Record<string, GraphEdge> };
    pathlookup: {
      passingTraffic: "all" | "none";
      eventsSummary: { flags: string[]; topics: Record<string, Record<string, number>>; global: { message: string }[] };
      decisions: Record<string, { traces: { events: PathEvent[] }[] }>;
      path: string[];
    };
  };
  snapshot: string;
};

export function inPrefix(ip: string, cidr: string): boolean {
  const [base, bits = "32"] = cidr.split("/");
  const b = Number(bits);
  const mask = b === 0 ? 0 : (~0 << (32 - b)) >>> 0;
  return ((ipToInt(ip) & mask) >>> 0) === ((ipToInt(base) & mask) >>> 0);
}

const resolveHost = (ref: string) => scenario.devices.find((d) => d.ip === ref || d.hostname === ref);

/** The change (if any) that drops traffic to dstIp:port on `hostname` in snapshot `snap`. */
export function blockingChange(hostname: string, dstIp: string, port: number, snap: Snapshot): Change | undefined {
  return scenario.changes.find(
    (c) => c.blocks && c.hostname === hostname && Date.parse(c.at) <= snap.tsStart && c.blocks.port === port && inPrefix(dstIp, c.blocks.dstPrefix),
  );
}

export function pathLookupGraph(body: PathLookupBody): PathLookupResponse {
  const snap = resolveSnapshot(body.snapshot);
  const p = body.parameters ?? {};
  const port = Number(String(p.l4Options?.dstPorts ?? "5432").split(/[-,]/)[0]);
  const src = resolveHost(String(p.startingPoint ?? ""));
  const dst = resolveHost(String(p.destinationPoint ?? ""));
  const present = new Map(devicesIn(snap, network()).map((d) => [d.hostname, d]));

  const nodes: Record<string, GraphNode> = {};
  const edges: Record<string, GraphEdge> = {};
  const decisions: PathLookupResponse["graphResult"]["pathlookup"]["decisions"] = {};
  const global: { message: string }[] = [];
  let hops: string[] = [];
  let dropped: { change: Change; at: string } | null = null;

  if (!src || !dst) {
    global.push({ message: `Unable to resolve ${!src ? p.startingPoint : p.destinationPoint} to a known host` });
  } else {
    const full = hopPath(scenario.devices, src.hostname, dst.hostname);
    hops = full;
    for (const h of full) {
      const dev = present.get(h);
      const sd = scenario.devices.find((d) => d.hostname === h)!;
      const id = dev?.sn ?? `host-${sd.ip}`;
      nodes[id] = { id, hostname: h, sn: dev?.sn ?? null, type: dev?.p.devType ?? (sd.kind === "server" ? "host" : sd.kind), label: h, siteName: scenario.site };
      const chg: Change | undefined = dropped || h === src.hostname ? undefined : blockingChange(h, dst.ip, port, snap);
      const rule = chg?.diff.find((l) => l.op === "+")?.text ?? null;
      const policy = chg ? chg.section.replace(/^ip access-list\s+/, "") : null;
      if (chg) dropped = { change: chg, at: h };
      decisions[id] = {
        traces: [
          {
            events: [
              chg
                ? { type: "dropped", decidingPolicyName: policy, decidingRule: rule, changeId: chg.id, severityInfo: { name: "error" } }
                : { type: "forwarded", decidingPolicyName: null, decidingRule: null, severityInfo: { name: "info" } },
            ],
          },
        ],
      };
    }
    const ids = Object.keys(nodes);
    for (let k = 1; k < ids.length; k++) edges[`e${k}`] = { id: `e${k}`, source: ids[k - 1], target: ids[k], protocol: "l3" };
  }

  return {
    graphResult: {
      graphs: { nodes, edges },
      pathlookup: {
        passingTraffic: dropped || !src || !dst ? "none" : "all",
        eventsSummary: { flags: dropped ? ["acl"] : [], topics: dropped ? { ACL: { "0": 1 } } : {}, global },
        decisions,
        path: hops,
      },
    },
    snapshot: snap.id,
  };
}
