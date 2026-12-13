# Testing

Run: `pnpm -r --workspace-concurrency=1 --if-present test` (needs local Postgres 16 with superuser `wedo`/`wedo`).

| Suite | Count | What |
|---|---|---|
| packages/shared | 92 | phone formats, dedup 500/700/150-overlap, merge, RSVP rules, tokens, permissions, reminders (48h, Shabbat, DST 2027-03-26, date change), eligibility, templates, CSV, stats, swipe deck (1,000 contacts), voice gateway, import parsers/plan, guest-list query/filters/counts (Hebrew search), inbound reply parsing (buttons, Hebrew free text, counts, refusals, injection) |
| packages/database | 50 | real Postgres: guest_list_v visibility per role, set_rsvp_manual (version conflict, quota, history, job cancel), bulk category all-or-nothing, remove_guests (token revoke); import 500+700/150-shared via commit_import, idempotent/concurrent retries, tamper attempts, contributor privacy; RLS isolation, scoped roles, RSVP functions, queue leases/SKIP LOCKED, idempotency, kill switch, deletion |
| services/workers | 36 | campaign preview/launch, retries, exactly-once, webhooks, reminders race, opt-out, DLQ, simulated Hebrew calls, budget stop, export permissions; RSVP by reply (buttons → count → saved, change of answer, quota, shared phone, duplicate webhook, opt-out, loop cap, kill switch, closing time, role lock-down) |
| tests/e2e/rsvp-flow.mjs | 1 flow | two browser contexts: guest RSVPs 3 → dashboard +3 live → changes to decline → −3; dark mode; reload |
| tests/e2e/mobile-import-flow.cjs | 1 flow | Expo web build: swipe → review (1 new / 1 existing / 1 conflict blocks save) → resolve → commit (now entered from the list via "+ הוספה") |
| tests/e2e/mobile-guest-list.cjs | 1 flow | Expo web build: chip count = results, Hebrew search, manual RSVP in sheet, long-press bulk category + category filter, remove, import → back to list with +2 |

## Spec test matrix (Phase 21)
| ID | Status | Where |
|---|---|---|
| 01 02 03 | PASS through Postgres (commit_import); UI verified on web; not on devices | shared + db import + mobile e2e |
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
| 21 shared phone | PASS — import asks 'same family / separate person'; one personal link per household | workers + db import |
| 22 | PASS | db + workers |
| 23 DST | PASS | shared |
| 24 1,000+ guests perf | PARTIAL: 350-guest seed + 1,000-card deck; no load test | |
| 25 | PASS | workers |
| 26 | PASS (cascade only) | db |
