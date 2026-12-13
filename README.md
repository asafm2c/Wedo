# WEDO (working name) — wedding RSVP & guest management

Hebrew-first (RTL) platform: couples build one shared guest list from both phones, send personal RSVP links, and get an accurate headcount through reminders and (opt-in) AI voice follow-up.

**Status: v0.1–v0.2 foundation. Not an MVP yet.** See `PROGRESS.md`.

## Run the demo (local, no accounts needed)
```bash
pnpm install
pg_ctlcluster 16 main start            # or any Postgres 16 with a superuser wedo/wedo
WEDO_TEST_DB=wedo_demo node packages/database/scripts/reset-local.mjs
cd services/workers && DATABASE_URL=postgres://wedo:wedo@localhost:5432/wedo_demo npx tsx src/seed.ts   # prints 3 RSVP links
cd ../../apps/rsvp-web && DATABASE_URL=postgres://wedo:wedo@localhost:5432/wedo_demo npx next build
DEMO_MODE=1 DATABASE_URL=postgres://wedo:wedo@localhost:5432/wedo_demo npx next start -p 3100
# open http://localhost:3100/demo  and  http://localhost:3100/r/<token from seed output>
```
Mobile (web preview of the Swipe screen): `cd apps/mobile && npx expo start --web`. On a phone you need an Expo development build (see DEPLOYMENT.md).

## Tests
`pnpm -r --workspace-concurrency=1 --if-present test` → 119 tests (58 domain, 43 Postgres/RLS/import, 18 worker integration).
Browser E2E: `node tests/e2e/rsvp-flow.mjs <token>` with the demo server running.

Docs: ARCHITECTURE · SECURITY · TESTING · DESIGN_SYSTEM · DEPLOYMENT · COST_ANALYSIS · ROADMAP · TASKS · docs/ (research, ADRs, legal questions).
