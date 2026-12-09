import { z } from "zod";

// Typed Better Stack Uptime API client (server-only). JSON:API responses: { data, pagination }.
//
// Endpoint versions: the task spec and the long-standing public API use
//   https://uptime.betterstack.com/api/v3/incidents   and   /api/v2/monitors.
// The current docs (checked 2026-12) show newer versions on another host:
//   https://incidents.betterstack.com/api/v8/incidents[/{id}]   and   /api/v4/monitors.
// Attribute names used below (name, cause, status, started_at, acknowledged_at, resolved_at, url,
// pronounceable_name, monitor_type, ...) are the same in both. Override host via BETTERSTACK_API_BASE
// and paths via BETTERSTACK_INCIDENTS_PATH / BETTERSTACK_MONITORS_PATH if the defaults 404.

export const DEFAULT_BASE = "https://uptime.betterstack.com";
export const DEFAULT_INCIDENTS_PATH = "/api/v3/incidents";
export const DEFAULT_MONITORS_PATH = "/api/v2/monitors";
const TIMEOUT_MS = 8000;

const nullableStr = z.string().nullish();

// Schemas are loose (z.looseObject): unknown/extra fields pass through untouched.
export const IncidentAttributesSchema = z.looseObject({
  name: nullableStr,
  cause: nullableStr,
  status: nullableStr, // Started | Acknowledged | Resolved | Validating | Unconfirmed
  url: nullableStr,
  started_at: nullableStr,
  acknowledged_at: nullableStr,
  resolved_at: nullableStr,
  team_name: nullableStr,
  regions: z.array(z.string()).nullish(),
});

const RelRef = z.looseObject({ data: z.looseObject({ id: z.string(), type: z.string() }).nullish() });

export const IncidentSchema = z.looseObject({
  id: z.coerce.string(),
  type: z.string().default("incident"),
  attributes: IncidentAttributesSchema,
  relationships: z.looseObject({ monitor: RelRef.optional(), heartbeat: RelRef.optional() }).optional(),
});

export const MonitorSchema = z.looseObject({
  id: z.coerce.string(),
  type: z.string().default("monitor"),
  attributes: z.looseObject({
    url: nullableStr,
    pronounceable_name: nullableStr,
    monitor_type: nullableStr,
    status: nullableStr, // paused | pending | maintenance | up | validating | down
    paused: z.boolean().nullish(),
    check_frequency: z.number().nullish(),
  }),
});

export const PaginationSchema = z.looseObject({
  first: nullableStr,
  last: nullableStr,
  prev: nullableStr,
  next: nullableStr,
  total_count: z.number().nullish(),
});

const listOf = <T extends z.ZodType>(item: T) =>
  z.looseObject({ data: z.array(item), pagination: PaginationSchema.nullish() });

// Incident comment (timeline note). Verified 2026-12 against the live account:
//   GET/POST {base}{incidentsPath}/{incident_id}/comments   body: { content } (Markdown, <= 100k chars)
// Works on /api/v2, /api/v3 (uptime.betterstack.com) and /api/v8 (incidents.betterstack.com). 201 on create.
// id is a number in v2/v3 attributes and a string in v8, hence coerce.
export const IncidentCommentSchema = z.looseObject({
  id: z.coerce.string(),
  type: z.string().default("incident_comment"),
  attributes: z.looseObject({
    content: nullableStr,
    user_email: nullableStr,
    created_at: nullableStr,
    updated_at: nullableStr,
  }),
});

export type BsIncident = z.infer<typeof IncidentSchema>;
export type BsIncidentComment = z.infer<typeof IncidentCommentSchema>;
export type BsMonitor = z.infer<typeof MonitorSchema>;
export type BsPagination = z.infer<typeof PaginationSchema>;

export class BetterStackError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "BetterStackError";
  }
}

export type ClientOptions = {
  token: string;
  baseUrl?: string;
  incidentsPath?: string;
  monitorsPath?: string;
  timeoutMs?: number;
  fetch?: typeof fetch;
};

export type ListIncidentsParams = {
  from?: string;
  to?: string;
  monitor_id?: string;
  resolved?: boolean;
  page?: number;
  per_page?: number;
};

export function createBetterStackClient(opts: ClientOptions) {
  const base = (opts.baseUrl ?? process.env.BETTERSTACK_API_BASE?.trim() ?? DEFAULT_BASE).replace(/\/+$/, "") || DEFAULT_BASE;
  const incidentsPath = opts.incidentsPath ?? process.env.BETTERSTACK_INCIDENTS_PATH?.trim() ?? DEFAULT_INCIDENTS_PATH;
  const monitorsPath = opts.monitorsPath ?? process.env.BETTERSTACK_MONITORS_PATH?.trim() ?? DEFAULT_MONITORS_PATH;
  const doFetch = opts.fetch ?? fetch;
  const timeoutMs = opts.timeoutMs ?? TIMEOUT_MS;

  async function request<T extends z.ZodType>(
    method: "GET" | "POST",
    path: string,
    schema: T,
    { query, body }: { query?: Record<string, unknown>; body?: unknown } = {},
  ): Promise<z.infer<T>> {
    const url = new URL(base + path);
    for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined) url.searchParams.set(k, String(v));
    const headers: Record<string, string> = { Authorization: `Bearer ${opts.token}`, Accept: "application/json" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    let res: Response;
    try {
      res = await doFetch(url, {
        method,
        headers,
        ...(body !== undefined && { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(timeoutMs),
        cache: "no-store",
      });
    } catch (e) {
      throw new BetterStackError(`Better Stack request failed: ${(e as Error).message}`);
    }
    if (!res.ok) throw new BetterStackError(`Better Stack ${res.status} on ${url.pathname}`, res.status);
    const parsed = schema.safeParse(await res.json());
    if (!parsed.success) throw new BetterStackError(`Better Stack response did not match schema: ${parsed.error.message}`);
    return parsed.data;
  }

  const get = <T extends z.ZodType>(path: string, schema: T, query?: Record<string, unknown>) =>
    request("GET", path, schema, { query });
  const commentsPath = (id: string) => `${incidentsPath}/${encodeURIComponent(id)}/comments`;

  return {
    listIncidents: (params: ListIncidentsParams = {}) => get(incidentsPath, listOf(IncidentSchema), params),
    getIncident: async (id: string) =>
      (await get(`${incidentsPath}/${encodeURIComponent(id)}`, z.looseObject({ data: IncidentSchema }))).data,
    listMonitors: (params: { page?: number; per_page?: number } = {}) =>
      get(monitorsPath, listOf(MonitorSchema), params),
    listIncidentComments: (id: string) => get(commentsPath(id), listOf(IncidentCommentSchema)),
    /** Adds a Markdown comment to the incident timeline. */
    createIncidentComment: async (id: string, content: string) =>
      (await request("POST", commentsPath(id), z.looseObject({ data: IncidentCommentSchema }), { body: { content } })).data,
  };
}

export type BetterStackClient = ReturnType<typeof createBetterStackClient>;
