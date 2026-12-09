// Tiny in-memory store for incidents pushed by Better Stack webhooks.
// Per server process only: lost on restart and not shared between serverless instances. Fine for a demo.

export type StoredIncident = {
  id: string;
  name: string | null;
  status: string | null;
  cause: string | null;
  started_at: string | null;
  resolved_at: string | null;
  url: string | null;
  received_at: string;
  event: string | null;
  raw: unknown;
};

const MAX = 50;
const g = globalThis as unknown as { __bsIncidents?: StoredIncident[] };
const items = (g.__bsIncidents ??= []); // survives dev hot reloads

export function saveIncident(inc: StoredIncident) {
  const i = items.findIndex((x) => x.id === inc.id);
  if (i >= 0) items.splice(i, 1);
  items.unshift(inc);
  if (items.length > MAX) items.length = MAX;
}

export const recentIncidents = (limit = MAX) => items.slice(0, limit);
export const latestIncident = () => items[0] ?? null;
export const getStoredIncident = (id: string) => items.find((x) => x.id === id) ?? null;
export const clearIncidents = () => void (items.length = 0);
