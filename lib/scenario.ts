import { z } from "zod";
import raw from "@/data/scenario.json";

// The contract with the 3D scene and every data source. Change it together, not alone.

export const DeviceSchema = z.object({
  hostname: z.string(),
  kind: z.enum(["router", "firewall", "core", "tor", "server"]),
  rack: z.string(),
  ip: z.string(),
  uplink: z.string().nullable(),
});

export const DiffLineSchema = z.object({
  line: z.number(),
  op: z.enum([" ", "+", "-"]),
  text: z.string(),
});

export const ChangeSchema = z.object({
  id: z.string(),
  hostname: z.string(),
  at: z.string(),
  author: z.string(),
  ticket: z.string().nullable(),
  section: z.string(),
  summary: z.string(),
  diff: z.array(DiffLineSchema),
  blocks: z.object({ dstPrefix: z.string(), port: z.number() }).nullable(),
});

export const AlertGroupSchema = z.object({
  device: z.string(),
  target: z.string().nullable(),
  service: z.string(),
  kind: z.enum(["timeout", "cpu", "disk", "latency", "error"]),
  severity: z.enum(["critical", "warning", "info"]),
  message: z.string(),
  count: z.number().int().positive(),
  startOffsetSec: z.number(),
  spreadSec: z.number(),
});

export const ScenarioSchema = z.object({
  id: z.string(),
  title: z.string(),
  seed: z.number(),
  site: z.string(),
  incident: z.object({ id: z.string(), name: z.string(), startedAt: z.string() }),
  snapshots: z.object({
    before: z.object({ id: z.string(), takenAt: z.string() }),
    after: z.object({ id: z.string(), takenAt: z.string() }),
  }),
  devices: z.array(DeviceSchema),
  changes: z.array(ChangeSchema),
  alertGroups: z.array(AlertGroupSchema),
});

export type Device = z.infer<typeof DeviceSchema>;
export type Change = z.infer<typeof ChangeSchema>;
export type AlertGroup = z.infer<typeof AlertGroupSchema>;
export type Scenario = z.infer<typeof ScenarioSchema>;

export const scenario: Scenario = ScenarioSchema.parse(raw);
