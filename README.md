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
