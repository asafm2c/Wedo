# CLAUDE.md — WEDO

Read `PROGRESS.md` first; it is the source of truth for state and next steps.

## Layout
- `packages/shared` — pure domain logic (phone/E.164, dedup+merge, RSVP rules, permissions, reminders, eligibility, templates, CSV, stats, swipe deck, voice tool gateway). Node-only code lives in `src/tokens.ts`, exported as `@wedo/shared/server` (never import it from mobile).
- `packages/database/migrations` — SQL, applied in filename order. `0000_local_supabase_shim.sql` is LOCAL ONLY (fakes Supabase `auth.uid()` + roles); never apply to Supabase.
- `services/workers` — queue worker, mock providers, campaigns, reminders, webhooks, simulated voice call, export, demo seed.
- `apps/rsvp-web` — Next.js 15 public RSVP site + `/demo` dashboard (only when `DEMO_MODE=1`).
- `apps/mobile` — Expo SDK 58 app (Swipe screen so far).

## Commands
- Local Postgres 16: `pg_ctlcluster 16 main start` (role `wedo`/`wedo`).
- All tests: `pnpm -r --workspace-concurrency=1 --if-present test` (DB suites each recreate their own database).
- Typecheck: `pnpm -r --if-present typecheck`.
- Demo: see README "Run the demo".

## Rules
- Never send real messages or calls; providers are mocks until the owner approves real accounts.
- Never put real phone numbers / names in fixtures; demo phones use +97255 5xxxxxx.
- Every tenant table needs `workspace_id` + RLS + a test in `packages/database/tests`.
- Writes crossing trust boundaries (anon guest, worker, voice AI) go through narrow SECURITY DEFINER functions, not table grants.
- Do not mark a task DONE in TASKS.md without a test that ran and passed.
- TypeScript pinned to ~5.9 (Next 15 and Expo tooling are not verified on TS 6/7).
