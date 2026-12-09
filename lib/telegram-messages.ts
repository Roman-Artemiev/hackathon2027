// Telegram HTML: escape every value supplied by an incident or a user.
export const html = (value: unknown) => String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const short = (value: string, max = 600) => html(value.length > max ? value.slice(0, max) + "…" : value);
export type TelegramCard = {
  text: string;
  buttons?: { text: string; url: string }[];
  controls?: { text: string; callback_data: string }[];
  quiet?: boolean;
  completionText?: string;
};
export const botControls = () => process.env.TELEGRAM_BOT_ENABLED === "false" ? [] : [
  { text: "📋 Latest status", callback_data: "gh:status" },
  { text: "🦌 Help", callback_data: "gh:help" },
];

export function safeLink(value?: string | null) {
  try {
    const url = new URL(value || "");
    if (url.protocol !== "https:" || url.username || url.password || url.hostname === "localhost") return undefined;
    return url.toString();
  } catch { return undefined; }
}
function buttons(incidentUrl?: string | null) {
  const app = safeLink(process.env.TELEGRAM_APP_URL);
  const incident = safeLink(incidentUrl);
  return [
    ...(app ? [{ text: "🦌 Open Grinch Hunter", url: app }] : []),
    ...(incident ? [{ text: "View incident ↗", url: incident }] : []),
  ];
}
export function localTime(value?: string | null) {
  if (!value || !Number.isFinite(Date.parse(value))) return "Time unavailable";
  try {
    return new Intl.DateTimeFormat("en-GB", { timeZone: process.env.TELEGRAM_TIMEZONE || "Europe/Prague", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZoneName: "short" }).format(new Date(value));
  } catch { return new Date(value).toISOString(); }
}
export const duration = (seconds: number) => seconds < 1 ? "under 1s" : seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;

export type DemoNotification = {
  phase: "started" | "found" | "recovered" | "ended";
  name: string;
  incidentId: string;
  startedAt: string;
  at: string;
  alerts: number;
  devices: number;
  url?: string | null;
  hostname?: string;
  rack?: string;
  changeId?: string;
  cause?: string;
  seconds?: number;
  flow?: string;
};
export const demoThreadKey = (input: Pick<DemoNotification, "incidentId" | "startedAt">) => `demo:${input.incidentId}:${input.startedAt}`;
export function demoCard(input: DemoNotification): TelegramCard {
  // Mock incident IDs repeat; the run timestamp keeps successive demos distinguishable.
  const ref = `${input.incidentId} · ${localTime(input.startedAt)}`;
  const footer = `<i>🧪 Demo · simulated traffic · ${html(ref)}</i>`;
  const technical = `<blockquote expandable><b>Technical details</b>\n<code>${html(input.hostname)}</code>${input.rack ? ` · Rack ${html(input.rack)}` : ""}${input.changeId ? ` · ${html(input.changeId)}` : ""}\n${short(input.cause || "Network configuration change")}${input.flow ? `\nPath: <code>${short(input.flow, 160)}</code>` : ""}</blockquote>`;
  if (input.phase === "ended") return {
    text: ["⚪ <b>Demo ended</b>", `<b>${short(input.name, 160)}</b>`, "", "This run was reset or replaced by a new demo.", "Recovery was not verified for this run.", "", footer].join("\n"),
    controls: botControls(), quiet: true,
  };
  if (input.phase === "started") return {
    text: ["🔴 <b>Incident detected</b>", `<b>${short(input.name, 160)}</b>`, "", `<b>Impact</b>  ${input.alerts} alerts · ${input.devices} devices`, `<b>Started</b>  ${html(localTime(input.startedAt))}`, "", "<b>Next step</b>  Open the app and select Find the Grinch.", "", "● Detected   ○ Cause found   ○ Recovered", "", footer].join("\n"),
    buttons: buttons(input.url), controls: botControls(),
  };
  if (input.phase === "found") return {
    text: ["🟠 <b>Likely cause identified</b>", `<b>${short(input.name, 160)}</b>`, "", `<b>Impact</b>  ${input.alerts} alerts · ${input.devices} devices`, `<b>Suspect</b>  <code>${html(input.hostname)}</code>${input.rack ? ` · Rack ${html(input.rack)}` : ""}`, "", "<b>Next step</b>  Review the change in the app, then roll back to verify recovery.", "", technical, "", "● Detected   ● Cause found   ○ Recovered", "", footer].join("\n"),
    buttons: buttons(input.url), controls: botControls(), quiet: true,
  };
  return {
    text: ["🟢 <b>Service recovered</b>", `<b>${short(input.name, 160)}</b>`, "", `<b>Cleared</b>  ${input.alerts} alerts`, `<b>Recovery time</b>  ${duration(input.seconds ?? 0)}`, `<b>Recovered</b>  ${html(localTime(input.at))}`, "", "✅ <b>What fixed it</b>", "Configuration rolled back. IP Fabric verified the path.", "", technical, "", "● Detected   ● Cause found   ● Recovered", "", footer].join("\n"),
    buttons: buttons(input.url), controls: botControls(), quiet: true,
    completionText: `🟢 <b>Recovered in ${duration(input.seconds ?? 0)}</b>\n${short(input.name, 160)} · ${input.alerts} alerts cleared.\n<i>Full summary updated above · Demo</i>`,
  };
}

export function betterstackCard(input: { id: string; name?: string | null; cause?: string | null; status?: string | null; startedAt?: string | null; resolvedAt?: string | null; url?: string | null }): TelegramCard {
  const status = (input.status || "unknown").toLowerCase();
  const resolved = status === "resolved";
  const acknowledged = status === "acknowledged";
  const title = resolved ? "🟢 Incident resolved" : acknowledged ? "🟡 Incident acknowledged" : ["started", "unconfirmed"].includes(status) ? "🔴 Incident detected" : "🔵 Incident updated";
  const start = Date.parse(input.startedAt || "");
  const end = Date.parse(input.resolvedAt || "");
  return {
    text: [`<b>${title}</b>`, `<b>${short(input.name || `Incident ${input.id}`, 160)}</b>`, "", `<b>Status</b>  ${html(input.status || "Unknown")}`, ...(input.cause && input.cause !== input.name ? [`<b>Details</b>  ${short(input.cause)}`] : []), ...(input.startedAt ? [`<b>Started</b>  ${html(localTime(input.startedAt))}`] : []), ...(resolved && Number.isFinite(start) && Number.isFinite(end) && end >= start ? [`<b>Duration</b>  ${duration(Math.floor((end - start) / 1000))}`] : []), ...(resolved && input.resolvedAt ? [`<b>Resolved</b>  ${html(localTime(input.resolvedAt))}`] : []), "", resolved ? "The incident is closed in Better Stack." : acknowledged ? "The incident has been acknowledged. Follow progress below." : "Open the incident for details and next steps.", "", `<i>Better Stack · #${html(input.id)}</i>`].join("\n"),
    buttons: buttons(input.url), controls: botControls(), quiet: resolved,
    ...(resolved ? { completionText: `🟢 <b>Incident resolved</b>\n${short(input.name || `Incident ${input.id}`, 160)}\n<i>Full summary updated above · Better Stack #${html(input.id)}</i>` } : {}),
  };
}

export function serverErrorCard(method: string, route: string): TelegramCard {
  return { text: ["🔴 <b>App needs attention</b>", "Grinch Hunter encountered a server error.", "", `<b>Where</b>  <code>${short(method + " " + route, 250)}</code>`, `<b>When</b>  ${html(localTime(new Date().toISOString()))}`, "", "Check the server logs for the cause. Repeated errors on this route are grouped for 5 minutes.", "", "<i>Grinch Hunter · Server error</i>"].join("\n"), buttons: buttons(), controls: botControls() };
}
