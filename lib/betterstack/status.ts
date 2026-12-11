// Last error per Better Stack integration, for /api/health. In-memory, per server process. Server-only.
import { redact } from "@/lib/redact";
export { redact } from "@/lib/redact";

export type BsIntegration = "incidents" | "logsIngest" | "logsQuery";

type Entry = { lastError: string | null; lastErrorAt: string | null; lastOkAt: string | null };

const g = globalThis as typeof globalThis & { __bsStatus?: Record<BsIntegration, Entry> };
const fresh = (): Entry => ({ lastError: null, lastErrorAt: null, lastOkAt: null });
const store = () => (g.__bsStatus ??= { incidents: fresh(), logsIngest: fresh(), logsQuery: fresh() });

export function recordError(k: BsIntegration, message: string) {
  store()[k] = { ...store()[k], lastError: redact(message).slice(0, 300), lastErrorAt: new Date().toISOString() };
}

/** A success clears lastError. */
export function recordOk(k: BsIntegration) {
  store()[k] = { lastError: null, lastErrorAt: null, lastOkAt: new Date().toISOString() };
}

export const integrationStatus = (k: BsIntegration): Entry => ({ ...store()[k] });

export function resetStatus() {
  g.__bsStatus = undefined;
}
