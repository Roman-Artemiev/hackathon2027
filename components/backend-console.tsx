"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Chat } from "@/components/chat/chat";
import { ModelBadge } from "@/components/chat/model-badge";
import { Braces, Check, Copy, Loader2, Play, Terminal } from "@/components/icons";
import { BrandMark } from "@/components/logos/brand";
import { cn } from "@/lib/utils";

const json = (value: unknown) => JSON.stringify(value, null, 2);

type Preset = { name: string; group: string; method: "GET" | "POST"; path: string; body: string; note: string };
const PRESETS: Preset[] = [
  { name: "Health", group: "System", method: "GET", path: "/api/health", body: "", note: "Which integrations are live, mocked or replayed." },
  { name: "Recent incidents", group: "Better Stack", method: "GET", path: "/api/betterstack/incidents?limit=10", body: "", note: "Recent incidents and the latest received webhook." },
  {
    name: "Send test webhook",
    group: "Better Stack",
    method: "POST",
    path: "/api/betterstack/webhook",
    body: json({ data: { id: "console-test", type: "incident", attributes: { name: "Backend console test", status: "Started" } } }),
    note: "Stores a test incident in memory. Run Recent incidents after to see it.",
  },
  { name: "Incident state", group: "Incident", method: "GET", path: "/api/incident", body: "", note: "Server incident: phase, Grinch, Better Stack link, MTTR, alert count, timeline. The main page mirrors this." },
  { name: "Start storm", group: "Incident", method: "POST", path: "/api/incident/storm", body: "", note: "Any phase → storm. Opens a REAL Better Stack incident when Better Stack is live." },
  { name: "Find Grinch", group: "Incident", method: "POST", path: "/api/incident/find", body: "", note: "storm → found. Scores changes and comments the top causes on the incident." },
  { name: "Roll back", group: "Incident", method: "POST", path: "/api/incident/rollback", body: json({ changeId: "chg-001" }), note: "storm|found → rolledBack after an IP Fabric path check (409 when the path stays blocked)." },
  { name: "Reset", group: "Incident", method: "POST", path: "/api/incident/reset", body: "", note: "Back to calm; resolves the Better Stack incident this run opened." },
  { name: "Topology", group: "Incident", method: "GET", path: "/api/topology", body: "", note: "Device statuses, rack summary, blast radius and Grinch for the 3D map." },
  { name: "API version", group: "IP Fabric", method: "GET", path: "/api/ipf/api/v7.0/os/version", body: "", note: "IP Fabric API version." },
  { name: "Snapshots", group: "IP Fabric", method: "GET", path: "/api/ipf/api/v7.0/snapshots", body: "", note: "Available snapshots. Queries accept $last and $prev." },
  {
    name: "Device inventory",
    group: "IP Fabric",
    method: "POST",
    path: "/api/ipf/api/v7.0/tables/inventory/devices",
    body: json({ snapshot: "$last", columns: ["hostname", "siteName", "loginIp", "vendor", "model"], pagination: { limit: 20, start: 0 } }),
    note: "Query devices. Edit columns, filters, pagination or the snapshot.",
  },
  {
    name: "Path lookup",
    group: "IP Fabric",
    method: "POST",
    path: "/api/ipf/api/v7.0/graphs",
    body: json({ snapshot: "$last", parameters: { type: "pathLookup", protocol: "tcp", startingPoint: "web-01", destinationPoint: "db-7-01", l4Options: { dstPorts: "5432" } } }),
    note: "web-01 → db-7-01:5432. Switch $last to $prev to see the path before the change.",
  },
];
const GROUPS = [...new Set(PRESETS.map((p) => p.group))];

type Health = { ok: boolean; xai: string; betterstack: string; ipf: string; model: string };
type Result = { status: number; ok: boolean; elapsed: number; body: string; size: number; path: string; method: string };

export function BackendConsole() {
  const [selected, setSelected] = useState(0);
  const [method, setMethod] = useState<"GET" | "POST">(PRESETS[0].method);
  const [path, setPath] = useState(PRESETS[0].path);
  const [body, setBody] = useState(PRESETS[0].body);
  const [token, setToken] = useState("");
  const [secret, setSecret] = useState("");
  const [health, setHealth] = useState<Health | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [copied, setCopied] = useState(false);
  const active = useRef<AbortController | null>(null);

  useEffect(() => {
    const c = new AbortController();
    fetch("/api/health", { cache: "no-store", signal: c.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((h) => h && setHealth(h))
      .catch(() => {});
    return () => {
      c.abort();
      active.current?.abort();
    };
  }, []);

  const choose = (i: number) => {
    setSelected(i);
    setMethod(PRESETS[i].method);
    setPath(PRESETS[i].path);
    setBody(PRESETS[i].body);
    setError("");
  };

  async function run() {
    if (busy) return;
    setError("");
    let url: URL;
    try {
      url = new URL(path, window.location.origin);
      if (url.origin !== window.location.origin || !url.pathname.startsWith("/api/")) throw new Error("Use an /api/ path on this app.");
      if (method === "POST" && body.trim()) JSON.parse(body);
    } catch (err) {
      setError(err instanceof SyntaxError ? `Invalid JSON: ${err.message}` : (err as Error).message);
      return;
    }
    const headers: Record<string, string> = {};
    if (method === "POST") headers["Content-Type"] = "application/json";
    if (url.pathname.startsWith("/api/ipf/") && token) headers["X-API-Token"] = token;
    if (url.pathname === "/api/betterstack/webhook" && secret) url.searchParams.set("token", secret);
    const c = new AbortController();
    active.current = c;
    setBusy(true);
    const t0 = performance.now();
    const timeout = window.setTimeout(() => c.abort(), 60_000);
    try {
      const res = await fetch(url, { method, headers, body: method === "POST" ? body || "{}" : undefined, cache: "no-store", signal: c.signal });
      const raw = await res.text();
      let pretty = raw;
      try {
        pretty = json(JSON.parse(raw));
      } catch {}
      setResult({ status: res.status, ok: res.ok, elapsed: Math.round(performance.now() - t0), body: pretty, size: raw.length, path: url.pathname, method });
      if (url.pathname === "/api/health" && res.ok) setHealth(JSON.parse(raw));
    } catch (err) {
      setError(c.signal.aborted ? "Cancelled or timed out after 60s." : (err as Error).message);
    } finally {
      window.clearTimeout(timeout);
      active.current = null;
      setBusy(false);
    }
  }

  const preset = PRESETS[selected];

  return (
    <main className="flex min-h-0 flex-1 gap-4 bg-background p-4">
      {/* Endpoints */}
      <aside className="flex w-[232px] shrink-0 flex-col gap-4 overflow-y-auto">
        <div className="rounded-2xl border border-white/[0.06] bg-card p-1.5">
          {([
            ["Grok", health?.xai],
            ["Better Stack", health?.betterstack],
            ["IP Fabric", health?.ipf],
          ] as const).map(([label, mode]) => (
            <div key={label} className="flex items-center justify-between rounded-lg px-2.5 py-1.5 text-[12.5px]">
              <span className="text-white/75">{label}</span>
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-white/45">
                <span className={cn("size-1.5 rounded-full", !mode ? "bg-white/25" : mode === "live" ? "bg-ok" : "bg-orange-400")} />
                {mode ?? "…"}
              </span>
            </div>
          ))}
        </div>

        {GROUPS.map((g) => (
          <div key={g}>
            <div className="px-2 pb-1 text-[11px] font-medium text-white/35">{g}</div>
            <div className="flex flex-col gap-0.5">
              {PRESETS.map((p, i) =>
                p.group !== g ? null : (
                  <button
                    key={p.name}
                    disabled={busy}
                    onClick={() => choose(i)}
                    className={cn(
                      "flex items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[13px] transition disabled:opacity-50",
                      selected === i ? "bg-white/[0.07] text-white" : "text-white/60 hover:bg-white/[0.04] hover:text-white",
                    )}
                  >
                    <MethodTag m={p.method} />
                    <span className="truncate">{p.name}</span>
                  </button>
                ),
              )}
            </div>
          </div>
        ))}

        <details className="mt-auto rounded-xl border border-white/[0.06] px-3 py-2 text-[12px] text-white/50">
          <summary className="cursor-pointer select-none">Optional credentials</summary>
          <div className="space-y-2 pt-2">
            <input type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} placeholder="IPF X-API-Token" className={field} />
            <input type="password" autoComplete="off" value={secret} onChange={(e) => setSecret(e.target.value)} placeholder="Better Stack webhook secret" className={field} />
            <p className="text-[11px] text-white/30">Only if the server requires them. Kept in memory.</p>
          </div>
        </details>
      </aside>

      {/* Request + response */}
      <section className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-white/[0.06] bg-card">
        <form
          className="space-y-2 border-b border-white/[0.06] p-4"
          onSubmit={(e) => {
            e.preventDefault();
            void run();
          }}
        >
          <div className="flex items-center gap-2">
            <select
              aria-label="HTTP method"
              value={method}
              onChange={(e) => setMethod(e.target.value as "GET" | "POST")}
              disabled={busy}
              className="h-9 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2 font-mono text-[12.5px] text-primary outline-none"
            >
              <option>GET</option>
              <option>POST</option>
            </select>
            <input
              aria-label="Request path"
              value={path}
              onChange={(e) => setPath(e.target.value)}
              disabled={busy}
              spellCheck={false}
              className="h-9 min-w-0 flex-1 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 font-mono text-[12.5px] text-white/90 outline-none focus:border-white/20"
            />
            {busy ? (
              <button type="button" onClick={() => active.current?.abort()} className="flex h-9 items-center gap-2 rounded-lg bg-white/10 px-3 text-[13px] text-white/85">
                <Loader2 className="size-4 animate-spin" /> Cancel
              </button>
            ) : (
              <button type="submit" className="flex h-9 items-center gap-2 rounded-lg bg-primary px-3.5 text-[13px] font-medium text-primary-foreground transition hover:opacity-90">
                <Play className="size-4" /> Send
                <kbd className="ml-0.5 rounded bg-black/15 px-1 font-sans text-[10.5px]">⌘↵</kbd>
              </button>
            )}
          </div>
          <p className="text-[12px] text-white/40">
            <span className="text-white/65">
              {preset.group} · {preset.name}
            </span>{" "}
            · {preset.note}
          </p>
        </form>

        {method === "POST" && (
          <div className="flex h-[34%] min-h-28 flex-col border-b border-white/[0.06]">
            <div className="flex items-center gap-2 px-4 pt-2.5 text-[11px] font-medium text-white/35">
              <Braces className="size-3.5" /> Request body · JSON
            </div>
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  void run();
                }
              }}
              disabled={busy}
              spellCheck={false}
              className="min-h-0 flex-1 resize-none bg-transparent px-4 py-2 font-mono text-[12px] leading-[1.6] text-white/80 outline-none"
            />
          </div>
        )}

        <div className="flex h-11 shrink-0 items-center gap-3 border-b border-white/[0.06] px-4 text-[12px]" aria-live="polite">
          <span className="font-medium text-white/45">Response</span>
          {busy && (
            <span className="inline-flex items-center gap-1.5 text-white/45">
              <Loader2 className="size-3.5 animate-spin" /> waiting…
            </span>
          )}
          {result && !busy && (
            <>
              <span className={cn("rounded-full px-2 py-0.5 font-mono text-[11px]", result.ok ? "bg-ok/10 text-ok" : "bg-alert/10 text-alert")}>{result.status}</span>
              <span className="whitespace-nowrap font-mono text-white/40">{result.elapsed} ms</span>
              <span className="whitespace-nowrap font-mono text-white/40">{fmtSize(result.size)}</span>
              <span className="min-w-0 truncate font-mono text-white/30">
                {result.method} {result.path}
              </span>
              <button
                type="button"
                className="ml-auto inline-flex items-center gap-1 rounded-md px-2 py-1 text-white/50 transition hover:bg-white/[0.05] hover:text-white"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(result.body);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1200);
                  } catch {
                    toast.error("Could not copy");
                  }
                }}
              >
                {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />} {copied ? "Copied" : "Copy"}
              </button>
            </>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-auto">
          {error ? (
            <p role="alert" className="m-4 rounded-lg border border-alert/30 bg-alert/5 p-3 text-[13px] text-alert">
              {error}
            </p>
          ) : result ? (
            <pre className="p-4 font-mono text-[12px] leading-[1.6] text-white/70">
              <JsonView text={result.body || "(empty response)"} />
            </pre>
          ) : (
            <div className="grid h-full place-items-center text-center text-white/35">
              <div>
                <Terminal className="mx-auto mb-2 size-6 opacity-50" />
                <p className="text-[13px]">Pick an endpoint and hit Send</p>
                <p className="text-[11.5px] text-white/25">Status, timing and the full body show up here.</p>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Chat */}
      <section className="flex w-[400px] shrink-0 flex-col overflow-hidden rounded-2xl border border-white/[0.06] bg-card">
        <div className="flex items-center gap-2.5 border-b border-white/[0.06] px-4 py-3">
          <BrandMark size={24} />
          <div className="min-w-0">
            <div className="text-[13px] font-semibold">Test the investigation</div>
            <div className="truncate text-[11px] text-white/40">Live tool calls, same backend</div>
          </div>
          <ModelBadge className="ml-auto" />
        </div>
        <Chat />
      </section>
    </main>
  );
}

const field = "h-8 w-full rounded-md border border-white/[0.08] bg-white/[0.03] px-2 text-[12px] text-white outline-none focus:border-white/20";
const fmtSize = (n: number) => (n < 1024 ? `${n} B` : `${(n / 1024).toFixed(1)} KB`);

function MethodTag({ m }: { m: "GET" | "POST" }) {
  return (
    <span className={cn("w-9 shrink-0 rounded px-1 py-px text-center font-mono text-[9.5px] font-semibold", m === "GET" ? "bg-ok/10 text-ok" : "bg-orange-400/10 text-orange-300")}>
      {m}
    </span>
  );
}

/** Tiny JSON highlighter: keys, strings, numbers, literals. */
function JsonView({ text }: { text: string }) {
  const re = /("(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*"(?:\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g;
  const out: React.ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(re)) {
    const i = m.index ?? 0;
    if (i > last) out.push(text.slice(last, i));
    const tok = m[0];
    const cls = tok.endsWith(":") ? "text-sky-300/90" : tok.startsWith('"') ? "text-grinch/85" : /true|false|null/.test(tok) ? "text-orange-300" : "text-violet-300";
    out.push(
      <span key={i} className={cls}>
        {tok}
      </span>,
    );
    last = i + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return <>{out}</>;
}
