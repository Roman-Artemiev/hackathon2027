import { recentChanges } from "./ipf/configs";
import { pick, rngFrom } from "./ipf/rng";
import { scenario } from "./scenario";
import { network } from "./site-layouts";

// Config changes across the estate (last 7 days): the scenario's own changes plus background noise.

export type ChangeRow = {
  id: string;
  at: number;
  hostname: string;
  site: string;
  author: string;
  ticket: string | null;
  summary: string;
  inWindow: boolean;
  grinch: boolean;
  diff?: { op: string; text: string; line: number }[];
};

const NOISE = [
  "NTP server list updated",
  "SNMPv3 user rotated",
  "Interface description changed",
  "Unused access port shut down",
  "Static route to backup DC added",
  "Syslog target updated",
  "QoS policy for POS VLAN tuned",
  "Banner text updated",
  "AAA server group reordered",
];
const AUTHORS = ["m.kral", "p.dvorak", "t.svoboda", "automation", "l.horakova", "ansible"];

let cache: ChangeRow[] | null = null;

export function allChanges(): ChangeRow[] {
  if (cache) return cache;
  const net = network();
  const firstAlert = Date.parse(scenario.incident.startedAt);
  const rows: ChangeRow[] = [];
  for (const [hostname, at] of recentChanges(net)) {
    const sc = scenario.changes.find((c) => c.hostname === hostname);
    const d = net.byHost.get(hostname);
    const r = rngFrom(`chgrow:${hostname}`);
    rows.push({
      id: sc?.id ?? `chg-${hostname}`,
      at,
      hostname,
      site: d?.site.siteName ?? scenario.site,
      author: sc?.author ?? pick(r, AUTHORS),
      ticket: sc ? sc.ticket : r() < 0.8 ? `NET-${800 + Math.floor(r() * 80)}` : null,
      summary: sc?.summary ?? pick(r, NOISE),
      inWindow: at <= firstAlert && firstAlert - at <= 30 * 60_000,
      grinch: sc?.id === "chg-001",
      diff: sc?.diff,
    });
  }
  cache = rows.sort((a, b) => b.at - a.at);
  return cache;
}
