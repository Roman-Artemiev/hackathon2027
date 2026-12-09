import type { Device } from "./scenario";

/** Chain from a device up to the edge, including the device itself. */
export function upstream(devices: Device[], hostname: string): string[] {
  const byName = new Map(devices.map((d) => [d.hostname, d]));
  const chain: string[] = [];
  let cur = byName.get(hostname);
  while (cur && !chain.includes(cur.hostname)) {
    chain.push(cur.hostname);
    cur = cur.uplink ? byName.get(cur.uplink) : undefined;
  }
  return chain;
}

/** Hop list src → common ancestor → dst. */
export function path(devices: Device[], src: string, dst: string): string[] {
  const up = upstream(devices, src);
  const down = upstream(devices, dst);
  const meet = up.find((h) => down.includes(h));
  if (!meet) return [...up, ...down.reverse()];
  return [...up.slice(0, up.indexOf(meet) + 1), ...down.slice(0, down.indexOf(meet)).reverse()];
}

/** Devices an alert depends on: its own chain, plus the path to its target if any. */
export function alertFootprint(devices: Device[], device: string, target: string | null): Set<string> {
  return new Set(target ? path(devices, device, target) : upstream(devices, device));
}
