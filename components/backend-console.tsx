"use client";

import Link from "next/link";
import { ArrowLeft, ArrowUpRight, Braces, Copy, Loader2, Play, Terminal } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Chat } from "@/components/chat/chat";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

const json = (value: unknown) => JSON.stringify(value, null, 2);
const presets = [
  { name: "Health", group: "System", method: "GET", path: "/api/health", body: "", note: "Check which integrations are live, mocked or replayed." },
  { name: "Recent incidents", group: "Better Stack", method: "GET", path: "/api/betterstack/incidents?limit=10", body: "", note: "Fetch recent incidents and the latest received webhook." },
  { name: "Send test webhook", group: "Better Stack", method: "POST", path: "/api/betterstack/webhook", body: json({ data: { id: "console-test", type: "incident", attributes: { name: "Backend console test", status: "Started" } } }), note: "Stores a test incident in memory. Then run Recent incidents to verify it arrived." },
  { name: "Incident state", group: "Incident", method: "GET", path: "/api/incident", body: "", note: "Server incident: phase, Grinch, Better Stack link, MTTR, alert count, timeline. The main page mirrors this." },
  { name: "Start storm", group: "Incident", method: "POST", path: "/api/incident/storm", body: "", note: "Any phase → storm. Opens a REAL Better Stack incident when Better Stack is live." },
  { name: "Find Grinch", group: "Incident", method: "POST", path: "/api/incident/find", body: "", note: "storm → found. Scores changes and comments the top causes on the incident." },
  { name: "Roll back", group: "Incident", method: "POST", path: "/api/incident/rollback", body: json({ changeId: "chg-001" }), note: "storm|found → rolledBack after an IP Fabric path check (409 when the path stays blocked)." },
  { name: "Reset", group: "Incident", method: "POST", path: "/api/incident/reset", body: "", note: "Back to calm; resolves the Better Stack incident this run opened." },
  { name: "Topology", group: "Incident", method: "GET", path: "/api/topology", body: "", note: "Device statuses, rack summary, blast radius and Grinch for the 3D map." },
  { name: "API version", group: "IP Fabric mock", method: "GET", path: "/api/ipf/api/v7.0/os/version", body: "", note: "Read the local IP Fabric mock API version." },
  { name: "Snapshots", group: "IP Fabric mock", method: "GET", path: "/api/ipf/api/v7.0/snapshots", body: "", note: "List available snapshots. Queries accept $last and $prev." },
  { name: "Device inventory", group: "IP Fabric mock", method: "POST", path: "/api/ipf/api/v7.0/tables/inventory/devices", body: json({ snapshot: "$last", columns: ["hostname", "siteName", "loginIp", "vendor", "model"], pagination: { limit: 20, start: 0 } }), note: "Query devices. Edit columns, filters, pagination or the snapshot below." },
  { name: "Path lookup", group: "IP Fabric mock", method: "POST", path: "/api/ipf/api/v7.0/graphs", body: json({ snapshot: "$last", parameters: { type: "pathLookup", protocol: "tcp", startingPoint: "web-01", destinationPoint: "db-7-01", l4Options: { dstPorts: "5432" } } }), note: "Compare $last with $prev to inspect the network path before and after the change." },
] as const;

type Health = { ok: boolean; xai: string; betterstack: string; ipf: string; model: string };
type Result = { status: number; ok: boolean; elapsed: number; body: string; path: string; method: string };
const fieldClass = "h-9 rounded-lg border border-input bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-ring";

export function BackendConsole() {
  const [selected, setSelected] = useState(0);
  const [method, setMethod] = useState<string>(presets[0].method);
  const [path, setPath] = useState<string>(presets[0].path);
  const [body, setBody] = useState<string>(presets[0].body);
  const [token, setToken] = useState("");
  const [secret, setSecret] = useState("");
  const [health, setHealth] = useState<Health | null>(null);
  const [healthError, setHealthError] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const active = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/health", { cache: "no-store", signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(`Health check returned HTTP ${res.status}`);
        setHealth(await res.json());
      })
      .catch((err) => { if (!controller.signal.aborted) setHealthError(err.message); });
    return () => { controller.abort(); active.current?.abort(); };
  }, []);

  function choose(index: number) {
    setSelected(index);
    setMethod(presets[index].method);
    setPath(presets[index].path);
    setBody(presets[index].body);
    setError("");
  }

  async function run() {
    if (busy) return;
    setError("");
    setResult(null);
    let url: URL;
    try {
      url = new URL(path, window.location.origin);
      if (url.origin !== window.location.origin || !url.pathname.startsWith("/api/")) throw new Error("Use an /api/ path on this app.");
      if (method === "POST" && body.trim()) JSON.parse(body);
    } catch (err) {
      setError(err instanceof SyntaxError ? "Invalid JSON. Fix the request body before sending." : (err as Error).message);
      return;
    }
    const headers: Record<string, string> = {};
    if (method === "POST") headers["Content-Type"] = "application/json";
    if (url.pathname.startsWith("/api/ipf/") && token) headers["X-API-Token"] = token;
    if (url.pathname === "/api/betterstack/webhook" && secret) url.searchParams.set("token", secret);
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    const started = performance.now();
    const timeout = window.setTimeout(() => controller.abort(), 60_000);
    try {
      const response = await fetch(url, { method, headers, body: method === "POST" ? body || "{}" : undefined, cache: "no-store", signal: controller.signal });
      const raw = await response.text();
      let formatted = raw;
      try { formatted = json(JSON.parse(raw)); } catch { /* Keep non-JSON responses readable. */ }
      setResult({ status: response.status, ok: response.ok, elapsed: Math.round(performance.now() - started), body: formatted, path: url.pathname, method });
      if (url.pathname === "/api/health" && response.ok) { setHealth(JSON.parse(raw)); setHealthError(""); }
    } catch (err) {
      setError(controller.signal.aborted ? "Request cancelled or timed out after 60 seconds." : (err as Error).message);
    } finally {
      window.clearTimeout(timeout);
      active.current = null;
      setBusy(false);
    }
  }

  return (
    <div className="h-full overflow-y-auto">
      <header className="flex items-center justify-between gap-4 border-b px-5 py-4 sm:px-8">
        <Link href="/" className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Rudolph</Link>
        <span className="flex items-center gap-2 font-mono text-xs text-muted-foreground"><Terminal className="size-4" /> BACKEND CONSOLE</span>
      </header>
      <main className="mx-auto max-w-[1600px] space-y-7 p-5 sm:p-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div><p className="mb-2 font-mono text-xs tracking-widest text-primary">RUDOLPH / DEVELOPER TOOLS</p><h1 className="text-3xl font-semibold tracking-tight">Give the backend a spin.</h1><p className="mt-2 text-sm text-muted-foreground">Send a request, inspect the response, or run an investigation in chat.</p></div>
          <Link href="/" className="flex items-center gap-1 text-sm text-primary">Open demo <ArrowUpRight className="size-4" /></Link>
        </div>

        <div className="grid gap-3 sm:grid-cols-3" aria-live="polite">
          {([['Grok', health?.xai], ['Better Stack', health?.betterstack], ['IP Fabric', health?.ipf]] as const).map(([label, mode]) => (
            <div key={label} className="flex items-center justify-between rounded-xl border bg-card px-4 py-3"><span className="text-sm font-medium">{label}</span><span className="flex items-center gap-2 font-mono text-xs text-muted-foreground"><span className={cn("size-1.5 rounded-full", !mode ? "bg-muted-foreground" : mode === "live" ? "bg-ok" : "bg-slow")} />{mode ?? (healthError ? "unavailable" : "checking…")}</span></div>
          ))}
        </div>
        {healthError && <p role="alert" className="text-sm text-alert">{healthError}</p>}

        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
          <section className="min-w-0 overflow-hidden rounded-xl border bg-card" aria-label="API request console">
            <div className="flex items-center gap-2 border-b px-5 py-4"><Braces className="size-4 text-primary" /><h2 className="text-sm font-semibold">API playground</h2><span className="ml-auto font-mono text-[10px] text-muted-foreground">SAME-ORIGIN REQUESTS</span></div>
            <div className="space-y-5 p-5">
              <div className="flex flex-wrap gap-2">{presets.map((preset, index) => <button key={preset.name} type="button" disabled={busy} aria-pressed={selected === index} onClick={() => choose(index)} className={cn("rounded-md border px-3 py-2 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50", selected === index ? "border-primary/40 bg-primary/10 text-primary" : "text-muted-foreground hover:bg-secondary hover:text-foreground")}>{preset.name}</button>)}</div>
              <div><p className="text-sm font-medium">{presets[selected].group} / {presets[selected].name}</p><p className="mt-1 text-xs leading-relaxed text-muted-foreground">{presets[selected].note}</p></div>
              <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); void run(); }}>
                <div className="flex flex-wrap gap-2">
                  <select aria-label="HTTP method" value={method} onChange={(event) => setMethod(event.target.value)} disabled={busy} className={cn(fieldClass, "font-mono text-primary")}><option>GET</option><option>POST</option></select>
                  <Input aria-label="Request path" value={path} onChange={(event) => setPath(event.target.value)} disabled={busy} className="h-9 min-w-0 flex-1 basis-44 font-mono text-xs" spellCheck={false} />
                  {busy ? <Button type="button" variant="secondary" className="h-9" onClick={() => active.current?.abort()}><Loader2 className="animate-spin" /> Cancel</Button> : <Button type="submit" className="h-9"><Play /> Send request</Button>}
                </div>
                {method === "POST" && <div className="space-y-2"><label htmlFor="request-body" className="font-mono text-xs text-muted-foreground">REQUEST BODY · JSON</label><Textarea id="request-body" value={body} onChange={(event) => setBody(event.target.value)} disabled={busy} spellCheck={false} className="min-h-60 resize-y bg-background font-mono text-xs leading-6" /></div>}
                <details className="rounded-lg border px-3 py-2 text-xs text-muted-foreground"><summary className="cursor-pointer">Optional credentials</summary><div className="grid gap-3 pt-3 sm:grid-cols-2"><label className="space-y-2"><span>IPF mock token (X-API-Token)</span><Input type="password" autoComplete="off" value={token} onChange={(event) => setToken(event.target.value)} disabled={busy} /></label><label className="space-y-2"><span>Better Stack webhook secret</span><Input type="password" autoComplete="off" value={secret} onChange={(event) => setSecret(event.target.value)} disabled={busy} /></label></div><p className="pt-3">Only needed when configured on the server. Kept in memory for this page session.</p></details>
              </form>
              {error && <p role="alert" className="rounded-lg border border-alert/30 bg-alert/5 p-3 text-sm text-alert">{error}</p>}
            </div>
            <div className="flex min-h-12 flex-wrap items-center gap-3 border-y bg-background/50 px-5 py-3 text-xs" aria-live="polite"><span className="font-mono text-muted-foreground">RESPONSE</span>{result && <><span className={cn("font-mono", result.ok ? "text-ok" : "text-alert")}>HTTP {result.status}</span><span className="font-mono text-muted-foreground">{result.elapsed} ms</span><span className="break-all font-mono text-muted-foreground">{result.method} {result.path}</span><Button type="button" size="xs" variant="ghost" className="ml-auto" onClick={async () => { try { await navigator.clipboard.writeText(result.body); toast.success("Response copied"); } catch { toast.error("Could not copy response"); } }}><Copy /> Copy</Button></>}{busy && <span className="text-muted-foreground">Waiting for backend…</span>}</div>
            {result ? <pre tabIndex={0} aria-label="Response body" className="max-h-[560px] min-h-48 overflow-auto bg-background/50 p-5 font-mono text-xs leading-6">{result.body || "(empty response)"}</pre> : <div className="flex min-h-48 flex-col items-center justify-center gap-2 p-6 text-muted-foreground"><Terminal className="mb-1 size-6 opacity-40" /><p className="text-sm">{busy ? "Request in progress" : "Your response will appear here"}</p><p className="text-xs">Status, timing and the full response body.</p></div>}
          </section>

          <section className="flex h-[650px] min-h-0 flex-col overflow-hidden rounded-xl border bg-card xl:sticky xl:top-5" aria-label="Agent chat test"><div className="border-b px-5 py-4"><h2 className="text-sm font-semibold">Test the investigation</h2><p className="mt-1 text-xs text-muted-foreground">{health ? `${health.model} · ${health.xai} mode` : "Chat with live tool traces"}</p></div><div className="grid min-h-0 flex-1"><Chat /></div></section>
        </div>
      </main>
    </div>
  );
}
