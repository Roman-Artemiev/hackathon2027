import { describe, expect, it } from "vitest";
import { scenario } from "../scenario";
import { handleIpf } from "./api";
import { diffLines } from "./diff";
import type { PathLookupResponse } from "./pathlookup";
import type { TableResult } from "./query";
import { SNAPSHOTS } from "./snapshots";

const post = (table: string, body: Record<string, unknown>) => {
  const r = handleIpf({ method: "POST", path: ["tables", ...table.split("/")], body });
  expect(r.status).toBe(200);
  return r.json as TableResult;
};

describe("ipf mock: snapshots", () => {
  it("lists 5 snapshots, newest first, last one is the scenario's 'after'", () => {
    const r = handleIpf({ method: "GET", path: ["snapshots"] });
    const list = r.json as { id: string; name: string; isLastSnapshot: boolean; tsStart: number }[];
    expect(list).toHaveLength(5);
    expect(list[0].isLastSnapshot).toBe(true);
    expect(list[0].tsStart).toBe(Date.parse(scenario.snapshots.after.takenAt));
    expect(list[1].tsStart).toBe(Date.parse(scenario.snapshots.before.takenAt));
    expect(list[0].name).toContain(scenario.snapshots.after.id);
  });

  it("422s on unknown snapshot", () => {
    const r = handleIpf({ method: "POST", path: ["tables", "inventory", "devices"], body: { columns: ["hostname"], snapshot: "nope" } });
    expect(r.status).toBe(422);
  });
});

describe("ipf mock: tables", () => {
  it("inventory/devices filters, projects and reports _meta", () => {
    const r = post("inventory/devices", { columns: ["hostname", "loginIp", "siteName"], filters: { hostname: ["eq", "SW-14"] }, snapshot: "$last" });
    expect(r.data).toEqual([{ hostname: "SW-14", loginIp: "10.7.0.1", siteName: scenario.site }]);
    expect(r._meta).toMatchObject({ count: 1, size: 1, snapshot: SNAPSHOTS[0].id });
  });

  it("every scenario network device exists with the scenario IP", () => {
    const r = post("inventory/devices", { columns: ["hostname", "loginIp"], filters: { siteName: ["eq", scenario.site] } });
    const ip = new Map(r.data.map((d) => [d.hostname, d.loginIp]));
    for (const d of scenario.devices.filter((x) => x.kind !== "server")) expect(ip.get(d.hostname)).toBe(d.ip);
  });

  it("paginates and sorts", () => {
    const r = post("inventory/devices", { columns: ["hostname"], pagination: { limit: 10, start: 5 }, sort: { column: "hostname", order: "asc" } });
    expect(r._meta.count).toBeGreaterThan(3000);
    expect(r._meta).toMatchObject({ size: 10, limit: 10, start: 5 });
    const names = r.data.map((d) => String(d.hostname));
    expect([...names].sort((a, b) => a.localeCompare(b, "en", { numeric: true }))).toEqual(names);
  });

  it("supports and/or + like filters", () => {
    const r = post("inventory/devices", {
      columns: ["hostname"],
      filters: { or: [{ hostname: ["eq", "SW-14"] }, { hostname: ["eq", "FW-1"] }], and: [{ siteName: ["like", "Prague"] }] },
    });
    expect(r.data.map((d) => d.hostname).sort()).toEqual(["FW-1", "SW-14"]);
  });

  it("rejects unknown columns", () => {
    expect(handleIpf({ method: "POST", path: ["tables", "inventory", "devices"], body: { columns: ["bogus"] } }).status).toBe(422);
  });

  it("inventory/interfaces: SW-14 uplink to CORE-1", () => {
    const r = post("inventory/interfaces", { columns: ["hostname", "intName", "dscr", "l1"], filters: { hostname: ["eq", "SW-14"], dscr: ["like", "CORE-1"] } });
    expect(r.data.length).toBe(1);
    expect(r.data[0].l1).toBe("up");
  });

  it("lifecycle: a store appears only in the last snapshot", () => {
    const q = { columns: ["hostname", "status"], bindVariables: { before: scenario.snapshots.before.id, after: scenario.snapshots.after.id } };
    const r = post("management/changes/devices", q);
    expect(r.data.some((d) => d.status === "added")).toBe(true);
    expect(r.data.some((d) => d.status === "removed" && d.hostname === "OOB-4")).toBe(true);
  });
});

describe("ipf mock: configuration", () => {
  const before = Date.parse(scenario.snapshots.before.takenAt);
  const after = Date.parse(scenario.snapshots.after.takenAt);
  const window = post("management/configuration", {
    columns: ["hostname", "lastChangeAt", "hash", "relatedHash"],
    filters: { and: [{ lastChangeAt: ["gt", before] }, { lastChangeAt: ["lte", after] }] },
    sort: { column: "lastChangeAt", order: "desc" },
  });

  it("configs changed between the scenario snapshots are exactly the scenario changes", () => {
    expect(window.data.map((d) => d.hostname)).toEqual(scenario.changes.map((c) => c.hostname));
    expect(window.data.map((d) => d.lastChangeAt)).toEqual(scenario.changes.map((c) => Date.parse(c.at)));
  });

  it("download + diff of SW-14 shows the Grinch line", () => {
    const row = window.data.find((d) => d.hostname === "SW-14")!;
    const get = (hash: unknown) => handleIpf({ method: "GET", path: ["tables", "management", "configuration", "download"], search: new URLSearchParams({ hash: String(hash) }) }).text!;
    const d = diffLines(get(row.relatedHash), get(row.hash));
    expect(d.filter((l) => l.op !== " ").map((l) => `${l.op}${l.text.trim()}`)).toEqual([
      "-40 permit tcp any 10.7.0.0/24 eq 5432",
      "+40 deny tcp any 10.7.0.0/24 eq 5432",
    ]);
  });
});

describe("ipf mock: path lookup (/graphs)", () => {
  const graph = (snapshot: string) =>
    handleIpf({
      method: "POST",
      path: ["graphs"],
      body: { snapshot, parameters: { type: "pathLookup", startingPoint: "10.1.0.11", destinationPoint: "10.7.0.11", l4Options: { dstPorts: "5432" } } },
    }).json as PathLookupResponse;

  it("is dropped on SW-14 in the last snapshot", () => {
    const pl = graph("$last").graphResult.pathlookup;
    expect(pl.passingTraffic).toBe("none");
    expect(pl.path).toEqual(["web-01", "SW-01", "CORE-1", "SW-14", "db-7-01"]);
  });

  it("passes in the snapshot before the change", () => {
    expect(graph(scenario.snapshots.before.id).graphResult.pathlookup.passingTraffic).toBe("all");
  });
});
