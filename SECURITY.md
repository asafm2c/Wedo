# Security & Privacy

## Implemented and tested
| Control | Where | Test |
|---|---|---|
| Tenant isolation via RLS (FORCE) on all tables | migrations/0002 | db.test.ts "TEST 17" (read/update/delete/insert/self-add/stop across tenants) |
| Anonymous role has zero table grants; guests use `rsvp_get`/`rsvp_submit` only | 0002 | "anon has no direct table access" |
| Scoped roles (CONTRIBUTOR sees own guests only; VIEWER read-only, no export) | 0002, permissions.ts | db + shared tests |
| OWNER row immutable by others; no promotion to OWNER | 0002 policy, canChangeRole | tests |
| RSVP tokens: 256-bit random, only SHA-256 stored, revocable, expirable, rotated on each send | tokens.ts, rsvp_tokens | TEST 27 |
| Quota + deadline + event status enforced in DB function (not just UI) | rsvp_submit | TEST 16, 20 |
| Strict input schemas (mass-assignment rejected) | zod `.strict()` web + shared | tests + curl probe |
| Join codes: hashed, single-use, expiring | join_workspace | test |
| Optimistic concurrency on guest edits | update_group | TEST 05 |
| Webhooks: HMAC verify (constant-time) → dedupe → apply | webhooks.ts | TEST 13 |
| Opt-out by reply (HE/EN keywords) sticks per phone across re-imports | opt_outs | TEST 18 |
| Kill switches: workspace + global (messaging/calls) checked at send time | stop_all_automations, system_controls | TEST 20 |
| Voice-AI tool gateway: strict schemas, bound to one guest, quota, time limit, explicit confirmation flag | voice.ts | TEST 28 |
| CSV formula-injection neutralization; venue export without phones | csv.ts, export.ts | tests |
| No PII in logs (maskPhone); audit_logs meta excludes phones/bodies | | convention, not enforced by test yet |
| Headers: no-referrer (tokens in URL), nosniff, DENY framing, HSTS, noindex, no-store on RSVP | next.config.mjs | curl probe |
| Address book stays on device; only name+phone fields requested | contacts.ts | code review only |

## Known gaps (tracked in TASKS.md)
- SEC-01 Phone OTP auth not wired (Supabase Auth + OTP rate limits).
- SEC-04 Rate limiter is in-memory per instance → needs shared store.
- SEC-05 No CSP header yet.
- SEC-06 Account/workspace deletion: cascade works (TEST 26) but no user-facing flow, no data-export endpoint, no retention job.
- SEC-07 Crash between provider-accept and DB-commit can double-send on providers without idempotency.
- SEC-08 Dependency scanning (`pnpm audit` / Dependabot) not in CI; no CI at all yet.
- SEC-09 Swipe decisions keyed by contact hash must use an HMAC with a per-workspace key (column exists; not implemented).
- SEC-10 `import_match` lets an importing member learn whether a number is already on the list (names hidden for restricted roles). A CONTRIBUTOR could probe membership by importing numbers. Mitigations TODO: rate limit + audit volume alerts.
- Worker uses service role: every worker query must scope by id explicitly — needs a lint/test sweep.

## Legal — NOT legal advice; needs an Israeli lawyer before launch
See docs/PRODUCT_STRATEGY.md §legal. Open questions: whether an invitation sent via a commercial platform is "advertising" under Communications Law §30A (risk grows with any WEDO branding/upsell in the message); Meta opt-in rules when the opt-in is collected by the couple, not the business; robocall rules for AI voice; Privacy Protection Law Amendment 13 obligations (database registration/notification, security regulations level, DPO); call recording consent; GDPR for foreign guests.
Defaults chosen meanwhile: WhatsApp needs explicit guest opt-in; voice disabled by default; AI identifies itself as automated; no recording; reminders capped at 3; Shabbat-aware send windows.
