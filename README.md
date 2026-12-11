# Rudolph · Grinch Hunter

500 alerts → 1 Grinch → 1 click. Better Stack knows **when** it broke, IP Fabric knows **what changed**, Rudolph (Grok) connects them.

## Run

```bash
cp .env.example .env.local   # add XAI_API_KEY
npm run dev                  # http://localhost:3000
npm test                     # scoring tests
npm run demo                 # build + start (use this for the pitch)
```

## Layout

Credential checks: install [Gitleaks v8.30.1](https://github.com/gitleaks/gitleaks/releases/tag/v8.30.1), then run `npm run secrets:check`. This scans all local Git refs and reflogs plus tracked and non-ignored source files. GitHub Actions runs it on pushes and pull requests with full history. Keep real credentials in ignored `.env.local` or deployment secrets, never `NEXT_PUBLIC_*`. The only scanner exception is an exact public ElevenLabs voice identifier. If a credential is ever committed, revoke/rotate it with its provider first; removing it from Git cannot invalidate copies.

Open `/backend` (or click **Test backend** in the header) for the API playground: editable requests for health, incidents, test webhooks and the IP Fabric mock, with status codes, timing, raw responses and agent chat. Optional mock/webhook credentials can be entered in the console when configured on the server.

- `data/scenario.json`: the contract (devices, snapshots, changes + diff, alert groups). Change only together.
- `lib/scenario.ts`: zod schema for the contract.
- `lib/alerts.ts`: seeded alert storm (same 500 alerts every run).
- `lib/topology.ts` + `lib/score.ts`: deterministic scoring. Code picks the Grinch, Grok only explains.
- `lib/sources/betterstack.ts`, `lib/sources/ipfabric.ts`: mocks in real API shape. Live calls plug in here.
- `lib/store.ts`: zustand scenario player (phase, alert count, grinch). Chat, header and map read it.
- `app/api/chat/route.ts`: Grok agent with tools `bstack_incident`, `ipf_compare`, `ipf_path`, `score_changes`.
- `components/chat/*`: chat UI with live tool trace. `components/map-placeholder.tsx`: swap for the 3D scene.

## Next

Better Stack live · 3D map (three/r3f/drei) · rollback button + diff view · Grok answer cache / offline mode.

## Telegram alerts

Set `TELEGRAM_BOT_TOKEN` and comma-separated `TELEGRAM_CHAT_IDS` in `.env.local` (never `NEXT_PUBLIC_*`). Each recipient must send `/start` to the bot. The app sends labeled demo messages when an alert storm starts and when rollback succeeds, plus notifications for uncaught server request errors. Telegram failures do not fail the app action.

For real Better Stack incidents without paid webhooks, set `TELEGRAM_POLLING_ENABLED=true` and `BETTERSTACK_API_TOKEN`, then restart `npm run dev` or `npm start`. The server polls every 30 seconds, forwarding the incident name, status, cause and link to each configured chat. The first successful poll records existing incidents without sending historical alerts. Subsequent new incidents and status changes send messages; unsuccessful recipients are retried on the next poll. Mock incidents never enter this polling path (`DATA_MODE=mock` disables it).

Keep **one persistent Node server** running with a writable, persistent `TELEGRAM_STATE_FILE` (default `.telegram-state/delivered.json`, ignored by Git). Polling continues without an open browser. Multiple replicas and serverless hosting need a separate scheduled worker and shared delivery store. If the server is stopped or offline, notifications stop; a crash between sending and saving delivery state can repeat a message. These are app-generated incident summaries, not exact copies of Better Stack's notification emails.

Telegram messages use bold status headings, short impact and recovery sections, local timestamps (`TELEGRAM_TIMEZONE`, default Europe/Prague), and incident references. Recovery messages reply to the original demo alert while that server process is alive; they are sent quietly. App-created demo incidents are excluded from polling notifications to avoid duplicate updates. Server errors on the same route are grouped for five minutes. Set `TELEGRAM_APP_URL` to a public HTTPS app URL to show an Open Grinch Hunter button; Better Stack incident links get their own button.

Telegram also supports `/start`, `/status`, `/help`, and Latest status / Help buttons. Only the configured private chat IDs can use these controls; they never execute a rollback. A demo's original card updates through detected → cause found → recovered, with expandable technical details and one short recovery reply. Reset or rerun marks the previous active demo as ended, without claiming verified recovery. Better Stack acknowledgements and resolutions update their original card when its message ID is available; reopened incidents send a new alert. Better Stack message IDs are retained in the delivery state file. Demo card references live in the server process, like the demo itself.

Command polling runs every three seconds on the same single Node server, records its offset in `TELEGRAM_BOT_STATE_FILE`, and leaves existing Telegram webhooks untouched (commands stop if one is configured). Set `TELEGRAM_BOT_ENABLED=false` to disable commands and callback buttons.
