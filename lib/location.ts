import { network } from "./site-layouts";

// Physical location of a device, for "where do I go?" answers.
// Prague-1 is a two-floor DC: floor 1 is the compute hall (racks R1–R10 in row B, two ToRs per
// rack at U41/U42), floor 2 the network room. Other sites are described by site + model.

export type Location = {
  hostname: string;
  site: string;
  floor: string | null;
  row: string | null;
  rack: string | null;
  unit: string | null;
  model: string;
  mgmtIp: string;
  uplinks: string[];
  text: string;
};

export function locate(hostname: string): Location | null {
  const d = network().byHost.get(hostname);
  if (!d) return null;
  const tor = d.role === "tor";
  const dc1 = d.site.siteName === "Prague-1";
  const floor = dc1 ? (tor ? "Floor 1 (Compute hall)" : "Floor 2 (Network room)") : null;
  const row = dc1 && tor ? "Row B" : null;
  const rack = d.rack && d.rack !== "R0" ? `Rack ${d.rack}` : null;
  const unit = tor ? (Number(hostname.replace(/\D/g, "")) % 2 ? "U41" : "U42") : null;
  const uplinks = [...d.ports]
    .filter(([, l]) => ["core", "spine", "distribution", "sdwan-edge"].includes(l.remote.role))
    .map(([i, l]) => `${d.p.ifName(i, true)} → ${l.remote.hostname}`);
  const vendor = ({ cisco: "Cisco", paloalto: "Palo Alto", fortinet: "Fortinet", f5: "F5", aruba: "Aruba" } as Record<string, string>)[d.p.vendor] ?? d.p.vendor;
  const model = `${vendor} ${d.p.model}`;
  const place = [d.site.siteName, floor, row, rack, unit].filter(Boolean).join(" · ");
  return {
    hostname,
    site: d.site.siteName,
    floor,
    row,
    rack,
    unit,
    model,
    mgmtIp: d.loginIp,
    uplinks,
    text: `${place} · ${hostname} (${model}, mgmt ${d.loginIp}${uplinks.length ? `, uplinks ${uplinks.join(", ")}` : ""})`,
  };
}
