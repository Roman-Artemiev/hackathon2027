import { configIndex, renderConfig } from "./configs";
import { pathLookupGraph, type PathLookupBody } from "./pathlookup";
import { QueryError, runQuery, type TableQuery } from "./query";
import { SNAPSHOTS, SnapshotNotFound, resolveSnapshot } from "./snapshots";
import { COLUMNS, TABLES, network, snapshotRow } from "./tables";

// Transport-agnostic mock of the IP Fabric REST API (paths relative to /api/v7.x).
// Used by the Next route handlers (app/api/ipf/...) and in-process by lib/sources/ipfabric.ts.

export const MOCK_API_VERSION = "v7.0";
export const MOCK_RELEASE = "7.0.15+2";

export type IpfRequest = { method: string; path: string[]; body?: unknown; search?: URLSearchParams };
export type IpfResponse = { status: number; json?: unknown; text?: string };

const err = (status: number, message: string, code = "API_ERROR"): IpfResponse => ({ status, json: { code, message } });

export function handleIpf(req: IpfRequest): IpfResponse {
  const method = req.method.toUpperCase();
  const p = req.path.filter(Boolean);
  const route = p.join("/");
  try {
    if (method === "GET" && route === "os/version") return { status: 200, json: { apiVersion: MOCK_API_VERSION, releaseVersion: MOCK_RELEASE } };

    if (method === "GET" && route === "snapshots") return { status: 200, json: SNAPSHOTS.map((s) => snapshotRow(s)) };
    if (method === "GET" && p[0] === "snapshots" && p.length === 2) return { status: 200, json: snapshotRow(resolveSnapshot(p[1])) };

    if (method === "GET" && route === "tables/management/configuration/download") {
      const hash = req.search?.get("hash") ?? "";
      const v = configIndex(network()).byHash.get(hash);
      return v ? { status: 200, text: renderConfig(v) } : err(404, `Configuration ${hash} not found`, "NOT_FOUND");
    }

    if (method === "POST" && p[0] === "tables") {
      const table = p.slice(1).join("/");
      const provider = TABLES[table];
      if (!provider) return err(404, `Table ${table} is not available`, "NOT_FOUND");
      const query = (req.body ?? {}) as TableQuery;
      if (!Array.isArray(query.columns) || query.columns.length === 0) return err(422, "columns must be a non-empty array", "VALIDATION_ERROR");
      // management/configuration is not snapshot-bound in IP Fabric.
      const snapshotBound = table !== "management/configuration" && table !== "management/snapshots";
      const snap = resolveSnapshot(snapshotBound ? query.snapshot : undefined);
      const rows = provider({ snap, net: network(), query });
      return { status: 200, json: runQuery(rows, query, COLUMNS[table], snapshotBound ? snap.id : null) };
    }

    if (method === "POST" && route === "graphs") {
      const body = (req.body ?? {}) as PathLookupBody;
      if (body.parameters?.type !== "pathLookup") return err(422, 'Only parameters.type "pathLookup" is supported by the mock', "VALIDATION_ERROR");
      return { status: 200, json: pathLookupGraph(body) };
    }

    return err(404, `No route for ${method} /${route}`, "NOT_FOUND");
  } catch (e) {
    if (e instanceof SnapshotNotFound) return err(422, e.message, "SNAPSHOT_NOT_FOUND");
    if (e instanceof QueryError) return err(422, e.message, "VALIDATION_ERROR");
    if (e instanceof SyntaxError) return err(422, `Invalid regular expression: ${e.message}`, "VALIDATION_ERROR");
    throw e;
  }
}
