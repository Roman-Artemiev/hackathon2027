import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";

import { IncidentSchema } from "./client";
import { saveIncident, type StoredIncident } from "./store";

// Better Stack outgoing "Incident webhook" payload. The docs (checked 2026-12) say deliveries are
// JSON:API incidents ({ data: { id, type: "incident", attributes, relationships } }) plus a top-level
// `comment` on comment events, but publish no full default example. We therefore also accept a flat
// shape ({ id, name, status, ... }) so custom request-body templates work too. Extra fields pass through.
// No signature scheme is documented, so auth is a shared secret in the URL (?token=...).

const JsonApiPayload = z.looseObject({ data: IncidentSchema, event: z.string().nullish() });
const FlatPayload = z.looseObject({
  id: z.coerce.string(),
  name: z.string().nullish(),
  cause: z.string().nullish(),
  status: z.string().nullish(),
  started_at: z.string().nullish(),
  resolved_at: z.string().nullish(),
  url: z.string().nullish(),
  event: z.string().nullish(),
});
export const WebhookPayloadSchema = z.union([JsonApiPayload, FlatPayload]);

export function toStored(payload: z.infer<typeof WebhookPayloadSchema>, now = new Date()): StoredIncident {
  const received_at = now.toISOString();
  const api = JsonApiPayload.safeParse(payload);
  if (api.success) {
    const a = api.data.data.attributes;
    return {
      id: api.data.data.id,
      name: a.name ?? null,
      status: a.status ?? null,
      cause: a.cause ?? null,
      started_at: a.started_at ?? null,
      resolved_at: a.resolved_at ?? null,
      url: a.url ?? null,
      received_at,
      event: api.data.event ?? null,
      raw: payload,
    };
  }
  const flat = FlatPayload.parse(payload);
  return {
    id: flat.id,
    name: flat.name ?? null,
    status: flat.status ?? null,
    cause: flat.cause ?? null,
    started_at: flat.started_at ?? null,
    resolved_at: flat.resolved_at ?? null,
    url: flat.url ?? null,
    received_at,
    event: flat.event ?? null,
    raw: payload,
  };
}

const digest = (s: string) => createHash("sha256").update(s).digest();

/** True when no secret is configured, or when `given` matches it (constant-time). */
export function checkSecret(given: string | null, secret = process.env.BETTERSTACK_WEBHOOK_SECRET?.trim()) {
  if (!secret) return true;
  if (!given) return false;
  return timingSafeEqual(digest(given), digest(secret));
}

export type WebhookResult = { status: number; body: Record<string, unknown> };

export async function handleWebhook(req: Request): Promise<WebhookResult> {
  if (!checkSecret(new URL(req.url).searchParams.get("token"))) {
    return { status: 401, body: { ok: false, error: "invalid token" } };
  }
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return { status: 400, body: { ok: false, error: "invalid JSON" } };
  }
  const parsed = WebhookPayloadSchema.safeParse(json);
  if (!parsed.success) {
    return { status: 422, body: { ok: false, error: "unrecognized payload", issues: parsed.error.issues } };
  }
  const inc = toStored(parsed.data);
  saveIncident(inc);
  return { status: 200, body: { ok: true, id: inc.id, status: inc.status } };
}
