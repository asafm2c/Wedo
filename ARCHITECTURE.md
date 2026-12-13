# Architecture

```
 Couple phones (Expo app) ──auth/RLS──▶ Supabase (Postgres + Auth + Realtime + Storage)
                                            ▲   │ LISTEN/NOTIFY + Realtime
 Guest browser ──▶ rsvp-web (Next.js) ──anon─┘   │  (rsvp_get / rsvp_submit functions only)
                                                 ▼
                     workers (Node, service role): claim_jobs() SKIP LOCKED
                       ├─ send_message  → MessagingProvider (WhatsApp Cloud API / SMS)  [mock today]
                       ├─ send_reminder → re-check state → message
                       ├─ ai_call       → VoiceProvider → executeVoiceTool() gateway     [simulated today]
                       └─ webhooks      → HMAC verify → dedupe → apply / opt-out
```

## Key decisions (ADRs in docs/adr)
| # | Decision | Why |
|---|---|---|
| 0001 | Monorepo pnpm; Expo (RN) mobile, Next.js RSVP web, Supabase backend | one TS codebase; Supabase gives Postgres+RLS+Auth(phone OTP)+Realtime; RSVP site needs no app install |
| 0002 | Tenancy = workspace; RLS on every table; capabilities computed in SQL (`has_cap`) mirroring `permissions.ts` | isolation enforced by the DB, not by app code |
| 0003 | Durable job queue in Postgres (`jobs` + `claim_jobs` SKIP LOCKED, lease expiry, `dead` status = DLQ) | no extra infra at MVP scale; transactional with domain data; swap for pg-boss/Temporal later if needed |
| 0004 | Phone validity via libphonenumber "min" metadata | "max" rejected real Israeli numbers in newer ranges (e.g. 050-1xxxxxx) |
| 0005 | Provider interfaces (`MessagingProvider`, voice tool gateway) + mocks | vendor choice still open; no real sends before owner approval |
| 0006 | Household (`guest_groups`) is the RSVP/invitation unit; people (`guests`) and phones (`guest_phone_numbers`) are separate; phone is never identity | families share numbers; one number ≠ one person |
| 0007 | Swipe uses RN core `Animated` + `PanResponder` for now | verifiable on web in this container; migrate to Gesture Handler 3 + Reanimated 4 after real-device profiling |

## Exactly-once sending
1. Campaign creates one `messages` row per guest with `idempotency_key` UNIQUE (`invite:{group}:{campaign}`, `reminder:{group}:{n}`).
2. Job rows have `dedupe_key` UNIQUE.
3. Worker processes only `messages.status='queued'`; replays are no-ops.
4. Provider call carries the idempotency key (mock honours it; real adapters must map it to the vendor's idempotency feature or a pre-send status check).
5. Known gap: if the process dies *after* the provider accepted but *before* the DB update, a retry relies on provider-side idempotency (SMS gateways often lack it). See TASKS SEC-07.

## Realtime
Dashboard demo uses Postgres `LISTEN rsvp_changed` over SSE. Production: Supabase Realtime (Postgres Changes respects RLS).

## Not built yet
Supabase project wiring, phone OTP, mobile screens other than Swipe, invitation studio, real providers, seating, budget, admin, copilot.
