import { generateAlertStorm } from "@/lib/alerts";
import { scenario } from "@/lib/scenario";

// Mock shaped like a Better Stack incident. Live calls (API / mcp.betterstack.com) plug in here
// behind BETTERSTACK_API_TOKEN later; keep the return shapes.

export async function getIncident(incidentId: string) {
  const alerts = generateAlertStorm(scenario);
  const byService = new Map<string, number>();
  const byDevice = new Map<string, number>();
  for (const a of alerts) {
    byService.set(a.service, (byService.get(a.service) ?? 0) + 1);
    byDevice.set(a.device, (byDevice.get(a.device) ?? 0) + 1);
  }
  return {
    id: incidentId,
    name: scenario.incident.name,
    status: "Started",
    started_at: scenario.incident.startedAt,
    alert_count: alerts.length,
    first_alert_at: alerts[0]?.at,
    by_service: Object.fromEntries(byService),
    by_device: Object.fromEntries(byDevice),
    sample: alerts.slice(0, 5),
  };
}

export async function getAlerts() {
  return generateAlertStorm(scenario);
}
