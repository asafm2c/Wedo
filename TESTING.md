# Testing

Run: `pnpm -r --workspace-concurrency=1 --if-present test` (needs local Postgres 16 with superuser `wedo`/`wedo`).

| Suite | Count | What |
|---|---|---|
| packages/shared | 50 | phone formats, dedup 500/700/150-overlap, merge, RSVP rules, tokens, permissions, reminders (48h, Shabbat, DST 2027-03-26, date change), eligibility, templates, CSV, stats, swipe deck (1,000 contacts), voice gateway |
| packages/database | 31 | real Postgres: RLS isolation, scoped roles, RSVP functions, queue leases/SKIP LOCKED, idempotency, kill switch, deletion |
| services/workers | 18 | campaign preview/launch, retries, exactly-once, webhooks, reminders race, opt-out, DLQ, simulated Hebrew calls, budget stop, export permissions |
| tests/e2e/rsvp-flow.mjs | 1 flow | two browser contexts: guest RSVPs 3 → dashboard +3 live → changes to decline → −3; dark mode; reload |
| mobile swipe (scratch script) | manual-automated | web build: drag-right invites, skip+undo restores |

## Spec test matrix (Phase 21)
| ID | Status | Where |
|---|---|---|
| 01 02 03 | PASS (domain level; no device import yet) | shared |
| 04 offline | NOT DONE | needs mobile sync layer |
| 05 concurrent edit | PASS (DB) | db |
| 06 07 08 16 27 | PASS | shared + db + e2e |
| 09 10 | PASS | workers |
| 11 restart mid-campaign | PASS (lease expiry + replay no-op) | db + workers |
| 12 13 | PASS | workers |
| 14 15 28 | PASS — simulated classifier, not real ASR/LLM | shared + workers |
| 17 | PASS | db |
| 18 | PASS | workers |
| 19 date change | PASS (reminder cutoff) — no UI flow | shared |
| 20 | PASS | db + workers |
| 21 shared phone | PASS (flagged in preview; one personal link per household) | workers |
| 22 | PASS | db + workers |
| 23 DST | PASS | shared |
| 24 1,000+ guests perf | PARTIAL: 350-guest seed + 1,000-card deck; no load test | |
| 25 | PASS | workers |
| 26 | PASS (cascade only) | db |
