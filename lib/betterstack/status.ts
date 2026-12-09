// Last error per Better Stack integration, for /api/health. In-memory, per server process. Server-only.
// Messages must already be redacted (see redact()).

export type BsIntegration = "incidents" | "logsIngest" | "logsQuery";

type Entry = { lastError: string | null; lastErrorAt: string | null; lastOkAt: string | null };

const g = globalThis as typeof globalThis & { __bsStatus?: Record<BsIntegration, Entry> };
const fresh = (): Entry => ({ lastError: null, lastErrorAt: null, lastOkAt: null });
const store = () => (g.__bsStatus ??= { incidents: fresh(), logsIngest: fresh(), logsQuery: fresh() });

export function recordError(k: BsIntegration, message: string) {
  store()[k] = { ...store()[k], lastError: message.slice(0, 300), lastErrorAt: new Date().toISOString() };
}

/** A success clears lastError. */
export function recordOk(k: BsIntegration) {
  store()[k] = { lastError: null, lastErrorAt: null, lastOkAt: new Date().toISOString() };
}

export const integrationStatus = (k: BsIntegration): Entry => ({ ...store()[k] });

export function resetStatus() {
  g.__bsStatus = undefined;
}

/** Remove every configured secret value from a message before it is stored or returned. */
export function redact(message: string): string {
  let out = message;
  for (const k of ["BETTERSTACK_API_TOKEN", "BETTERSTACK_SOURCE_TOKEN", "BETTERSTACK_QUERY_USER", "BETTERSTACK_QUERY_PASSWORD"]) {
    const v = process.env[k]?.trim();
    if (v && v.length >= 4) out = out.split(v).join("***");
  }
  return out;
}
