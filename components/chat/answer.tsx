"use client";

import { ArrowRightLeft, Check, Copy, MapPoint, ShieldCheck } from "@/components/icons";
import { Fragment, useEffect, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Reveals `text` progressively so answers type out in real time, for live Grok tokens and replay alike.
 * Speeds up when it falls behind, so it never lags the stream by more than a beat.
 */
export function useTypewriter(text: string, animate: boolean) {
  const [shown, setShown] = useState(() => (animate ? 0 : text.length));
  useEffect(() => {
    if (shown === text.length) return;
    // Text shrank (narration moved above the tool trace): start the new answer from zero.
    const id = requestAnimationFrame(() =>
      setShown((s) => (s > text.length ? 0 : Math.min(text.length, s + 2 + Math.floor((text.length - s) / 40)))),
    );
    return () => cancelAnimationFrame(id);
  }, [shown, text]);
  return { visible: text.slice(0, shown), typing: shown < text.length };
}

type Verdict = "root" | "cons" | "unrel";
type Block =
  | { k: "headline"; text: string }
  | { k: "summary"; text: string }
  | { k: "where"; text: string }
  | { k: "cause"; rank: string; host: string; meta: string[]; verdict: Verdict | null; evidence: string[] }
  | { k: "label"; text: string }
  | { k: "bullet"; text: string }
  | { k: "rollback"; text: string }
  | { k: "recommend"; text: string }
  | { k: "note"; text: string }
  | { k: "heading"; text: string }
  | { k: "p"; text: string };

const verdictOf = (s: string): Verdict | null =>
  /root[ _]cause/i.test(s) ? "root" : /consequence/i.test(s) ? "cons" : /unrelated|rejected/i.test(s) ? "unrel" : null;

/** Turns Rudolph's plain-text answer (replay or Grok markdown) into typed blocks. */
function parse(text: string): Block[] {
  const blocks: Block[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const prev = blocks.at(-1);
    // Indented line right under a cause row is that cause's evidence.
    if (/^\s{2,}/.test(raw) && prev?.k === "cause") {
      prev.evidence.push(line);
      continue;
    }
    const clean = line.replace(/^#+\s*/, "");
    const cause = clean.match(/^(\d+)\.\s+(.+·.+)$/);
    // Grok's compact row: `SW-14 R7 320 0.64 root_cause "evidence" (more evidence)`
    const row = clean.match(/^(?:\d+\.\s+)?(\S+)\s+(R\d+)\s+(\d+)\s+(0?\.\d+|1(?:\.0+)?)\s+(root[_ ]cause|consequence|unrelated)\b[:\s-]*(.*)$/i);
    if (/^\d+ alerts? →/.test(clean)) blocks.push({ k: "headline", text: clean });
    else if (/^\**what happened/i.test(clean)) blocks.push({ k: "summary", text: clean.replace(/^\**what happened:?\**:?\s*/i, "") });
    else if (/^\**where to go/i.test(clean)) blocks.push({ k: "where", text: clean.replace(/^\**where to go:?\**:?\s*/i, "") });
    else if (row) {
      const [, host, rack, alerts, share, verdict, rest] = row;
      const rank = String(blocks.filter((b) => b.k === "cause").length + 1);
      const evidence = rest.trim() ? [rest.trim().replace(/^"([^"]+)"/, "$1")] : [];
      blocks.push({ k: "cause", rank, host, meta: [`rack ${rack}`, `${alerts} alerts`, `${Math.round(Number(share) * 100)}%`], verdict: verdictOf(verdict), evidence });
    } else if (cause) {
      const [host, ...meta] = cause[2].split(/\s+·\s+/);
      const verdict = verdictOf(meta.at(-1) ?? "");
      blocks.push({ k: "cause", rank: cause[1], host: host.replace(/\*\*/g, ""), meta: verdict ? meta.slice(0, -1) : meta, verdict, evidence: [] });
    } else if (/^\**recommend/i.test(clean)) blocks.push({ k: "recommend", text: clean.replace(/^\**recommend(ation)?:?\**:?\s*/i, "") });
    else if (/^\**rollback check/i.test(clean)) blocks.push({ k: "rollback", text: clean.replace(/^\**rollback check:?\**:?\s*/i, "") });
    else if (/^\(.*\)$/.test(clean)) blocks.push({ k: "note", text: clean.slice(1, -1) });
    else if (/^[A-Z][\w ]{1,24}:$/.test(clean)) blocks.push({ k: "label", text: clean.slice(0, -1) });
    else if (/^[-*•]\s+/.test(clean)) blocks.push({ k: "bullet", text: clean.replace(/^[-*•]\s+/, "") });
    else if (/^#/.test(line)) blocks.push({ k: "heading", text: clean });
    else blocks.push({ k: "p", text: clean });
  }
  return blocks;
}

/** **bold**, `code`, and change ids / hostnames get a mono highlight. */
function Inline({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|"\+ [^"]+")/g);
  return (
    <>
      {parts.map((p, i) => {
        if (/^\*\*.+\*\*$/.test(p)) return <strong key={i} className="font-semibold text-white">{p.slice(2, -2)}</strong>;
        if (/^`.+`$/.test(p) || /^"\+ .+"$/.test(p))
          return (
            <code key={i} className="rounded-md bg-white/[0.07] px-1.5 py-px font-mono text-[11.5px] text-white/85">
              {p.replace(/^[`"]|[`"]$/g, "")}
            </code>
          );
        return <Fragment key={i}>{p}</Fragment>;
      })}
    </>
  );
}

const VERDICT = {
  root: { label: "root cause", pill: "bg-grinch/15 text-grinch", edge: "border-grinch/40 bg-grinch/[0.04]" },
  cons: { label: "consequence", pill: "bg-orange-400/12 text-orange-300", edge: "border-white/[0.06] bg-white/[0.025]" },
  unrel: { label: "unrelated", pill: "bg-white/[0.06] text-white/45", edge: "border-white/[0.05] bg-transparent" },
} as const;

export function Answer({ text, typing }: { text: string; typing: boolean }) {
  const blocks = parse(text);
  return (
    <div className="space-y-2 text-[13px] leading-relaxed text-white/75">
      {blocks.map((b, i) => {
        const last = i === blocks.length - 1;
        const caret = typing && last ? <Caret /> : null;
        switch (b.k) {
          case "headline":
            return (
              <p key={i} className="text-[15px] font-semibold tracking-tight text-white">
                {b.text}
                {caret}
              </p>
            );
          case "where": {
            // "Prague-1 · Floor 1 (Compute hall) · Row B · Rack R7 · U42 · SW-14 (model, mgmt …)"
            const cut = b.text.endsWith(")") ? b.text.lastIndexOf(" (") : -1;
            const place = cut > 0 ? b.text.slice(0, cut) : b.text;
            const detail = cut > 0 ? b.text.slice(cut + 2, -1) : "";
            const parts = place.split(" · ");
            return (
              <div key={i} data-demo="ans-where" className="rounded-xl border border-primary/25 bg-primary/[0.06] px-3 py-2.5">
                <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-primary/80">
                  <MapPoint className="size-3.5" />
                  Where to go
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-1">
                  {parts.map((p, j) => (
                    <span key={j} className="flex items-center gap-1">
                      {j > 0 && <span className="text-white/25">›</span>}
                      <span className={cn("rounded-md px-1.5 py-0.5 text-[12px]", j === parts.length - 1 ? "bg-grinch/15 font-mono font-medium text-grinch" : "bg-white/[0.06] text-white/85")}>{p}</span>
                    </span>
                  ))}
                </div>
                {detail && <div className="mt-1.5 font-mono text-[11px] leading-relaxed text-white/45">{detail}</div>}
                {caret}
              </div>
            );
          }
          case "summary":
            return (
              <div key={i} data-demo="ans-what" className="rounded-xl bg-white/[0.04] px-3 py-2.5">
                <div className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-white/35">What happened</div>
                <p className="mt-0.5 text-[13.5px] leading-relaxed text-white/90">
                  <Inline text={b.text} />
                  {caret}
                </p>
              </div>
            );
          case "cause": {
            const v = b.verdict ? VERDICT[b.verdict] : null;
            return (
              <div key={i} data-demo={b.verdict === "root" ? "ans-root" : undefined} className={cn("rounded-xl border px-3 py-2.5", v?.edge ?? "border-white/[0.06]")}>
                <div className="flex items-center gap-2">
                  <span className="grid size-5 shrink-0 place-items-center rounded-full bg-white/[0.07] text-[10.5px] font-semibold tabular-nums text-white/70">{b.rank}</span>
                  <span className="truncate font-mono text-[12.5px] font-medium text-white">{b.host}</span>
                  {v && <span className={cn("ml-auto shrink-0 rounded-full px-2 py-px text-[10.5px] font-medium", v.pill)}>{v.label}</span>}
                </div>
                {b.meta.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-x-2 pl-7 text-[11.5px] text-white/45">
                    {b.meta.map((m) => (
                      <span key={m}>{m}</span>
                    ))}
                  </div>
                )}
                {b.evidence.map((e, j) => (
                  <p key={j} className="mt-1.5 pl-7 text-[12px] text-white/65">
                    <Inline text={e} />
                  </p>
                ))}
                {caret}
              </div>
            );
          }
          case "label":
            return (
              <p key={i} className="pt-1 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-white/35">
                {b.text}
              </p>
            );
          case "heading":
            return (
              <p key={i} className="pt-1 text-[13.5px] font-semibold text-white">
                <Inline text={b.text} />
                {caret}
              </p>
            );
          case "bullet":
            return (
              <p key={i} className="flex gap-2 text-[12px] text-white/50">
                <span className="mt-[7px] size-1 shrink-0 rounded-full bg-white/25" />
                <span>
                  <Inline text={b.text} />
                  {caret}
                </span>
              </p>
            );
          case "rollback":
            return (
              <div key={i} className="flex gap-2.5 rounded-xl bg-white/[0.03] px-3 py-2 text-[12px] text-white/65">
                <ArrowRightLeft className="mt-0.5 size-3.5 shrink-0 text-white/40" />
                <span>
                  <Inline text={b.text} />
                  {caret}
                </span>
              </div>
            );
          case "recommend":
            return (
              <div key={i} data-demo="ans-fix" className="flex gap-2.5 rounded-xl bg-grinch/10 px-3 py-2.5 ring-1 ring-inset ring-grinch/20">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-grinch" />
                <div>
                  <div className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-grinch/70">Recommendation</div>
                  <div className="font-medium text-grinch">
                    <Inline text={b.text} />
                    {caret}
                  </div>
                </div>
              </div>
            );
          case "note":
            return (
              <p key={i} className="rounded-lg bg-orange-400/[0.06] px-2.5 py-1.5 text-[11.5px] text-orange-200/70">
                {b.text}
                {caret}
              </p>
            );
          default:
            return (
              <p key={i}>
                <Inline text={b.text} />
                {caret}
              </p>
            );
        }
      })}
      {typing && blocks.length === 0 && <Caret />}
    </div>
  );
}

function Caret() {
  return <span className="ml-0.5 inline-block h-[1.05em] w-[2px] translate-y-[3px] animate-pulse rounded-full bg-grinch align-baseline" />;
}

export function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      onClick={() => {
        navigator.clipboard?.writeText(text).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1200);
        });
      }}
      className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-white/35 transition hover:bg-white/[0.05] hover:text-white/70"
      aria-label="Copy answer"
    >
      {done ? <Check className="size-3" /> : <Copy className="size-3" />}
      {done ? "Copied" : "Copy"}
    </button>
  );
}
