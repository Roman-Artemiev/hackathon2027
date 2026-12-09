import type { IncidentState } from "@/lib/incident/state";
import type { TimelineEvent } from "@/lib/incident/timeline";
import type { TopologyView } from "@/lib/incident/topology";

// Browser-side API layer for the incident flow. Type-only imports from the server modules, so no
// server code ends up in the client bundle. Every call throws ApiError on HTTP/network failure.

export type { IncidentState, TimelineEvent, TopologyView };
export type ServerPhase = IncidentState["phase"];

export type IncidentView = {
  state: IncidentState;
  mttrSeconds: number;
  alertCount: number;
  timeline: TimelineEvent[];
};

/** Response of storm / find / rollback / reset: always carries the new state. */
export type ActionResult = {
  state: IncidentState;
  mttrSeconds?: number;
  alertCount?: number;
  [k: string]: unknown;
};

/** /api/health is being extended elsewhere: keep it loose and read it with modeOf(). */
export type Health = Record<string, unknown>;

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly body: unknown,
  ) {
    super(message);
  }
}

async function request<T>(method: "GET" | "POST", path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      cache: "no-store",
      signal,
      ...(method === "POST" ? { headers: { "content-type": "application/json" }, body: JSON.stringify(body ?? {}) } : {}),
    });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new ApiError(`${path}: network error (${e instanceof Error ? e.message : String(e)})`, 0, null);
  }
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    const err = data && typeof data === "object" && "error" in data ? String((data as { error: unknown }).error) : `HTTP ${res.status}`;
    throw new ApiError(err, res.status, data);
  }
  return data as T;
}

export const api = {
  incident: (signal?: AbortSignal) => request<IncidentView>("GET", "/api/incident", undefined, signal),
  topology: (signal?: AbortSignal) => request<TopologyView>("GET", "/api/topology", undefined, signal),
  health: (signal?: AbortSignal) => request<Health>("GET", "/api/health", undefined, signal),
  storm: () => request<ActionResult>("POST", "/api/incident/storm"),
  find: () => request<ActionResult>("POST", "/api/incident/find"),
  rollback: (changeId?: string) => request<ActionResult>("POST", "/api/incident/rollback", changeId ? { changeId } : {}),
  reset: () => request<ActionResult>("POST", "/api/incident/reset"),
};

/** Human message for an action error; rollback 409 explains the still-blocked path. */
export function describeError(e: unknown): string {
  if (!(e instanceof ApiError)) return e instanceof Error ? e.message : String(e);
  const body = e.body as { pathCheck?: { status?: string; blockedAt?: { hostname?: string; changeId?: string; rule?: string } | null } } | null;
  const pc = body?.pathCheck;
  if (e.status === 409 && pc) {
    const b = pc.blockedAt;
    const at = b ? `still blocked at ${b.hostname ?? "?"}${b.changeId ? ` (${b.changeId})` : ""}${b.rule ? `: ${b.rule}` : ""}` : `path ${pc.status ?? "?"}`;
    return `${e.message}. Path ${at}`;
  }
  return e.status ? `${e.message} (HTTP ${e.status})` : e.message;
}

/** "live" | "mock" | "replay" | … from a health entry that may be a string or an object. */
export function modeOf(v: unknown): string | null {
  if (typeof v === "string") return v;
  if (typeof v === "boolean") return v ? "live" : "mock";
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    for (const k of ["mode", "source", "status", "state"]) if (typeof o[k] === "string") return o[k] as string;
    if (typeof o.live === "boolean") return o.live ? "live" : "mock";
  }
  return null;
}

/** Health-reported error text for an integration entry, if any. */
export function healthError(v: unknown): string | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const e = o.error ?? o.lastError;
  return typeof e === "string" && e ? e : null;
}

/** "INC-123" style label for the Better Stack incident id. */
export const incidentLabel = (id: string) => (/^\d+$/.test(id) ? `INC-${id}` : id);
