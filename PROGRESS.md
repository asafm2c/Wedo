# PROGRESS — read this first in a new session
Last updated: 2026-12-13 (session 3)

## What exists and is verified
- **Domain core** `packages/shared` — 50 tests pass.
- **Database** 4 migrations; RLS tenant isolation, scoped roles, RSVP/join/queue/stop functions — 31 tests against real Postgres 16 pass.
- **Workers** campaigns with preview + cost cap, exactly-once sending, retries/DLQ, reminders (48h, max 3, window, Shabbat, DST, pre-send re-check), signed + deduped webhooks, STOP opt-out, simulated Hebrew AI call through a guarded tool gateway, call budget, CSV export — 18 tests pass.
- **RSVP website** (Next.js 15, RTL, light/dark) + **demo dashboard** with live updates — production build OK; browser E2E passes (RSVP 3 → dashboard +3 live → decline → −3).
- **Mobile** Expo SDK 58 app: Swipe screen with on-device contact loading; typechecks, web export bundles, drag-to-invite and undo verified in a browser. **Never run on a real iPhone/Android or simulator** (none available in this container).
- **Research**: docs/COMPETITOR_ANALYSIS, MARKET_RESEARCH, PROVIDER_RESEARCH, BUSINESS_MODEL, PRODUCT_STRATEGY — from web-search snippets; official pages could not be fetched; items marked UNVERIFIED.

## Session 2 (2026-12-13): import flow
- shared: paste + CSV parsers, `buildImportPlan` (defaults: link exact matches, create new, block on name conflicts).
- DB `0004_import.sql`: `import_match` (names hidden from restricted roles) + `commit_import` (atomic, idempotent by client session UUID, links validate tenant + matching phone, both-sides → `shared`).
- Mobile: Swipe → "המשך (N)" → ImportReviewScreen → commit. Uses `src/api/memory.ts` until Supabase exists; `src/api/supabase.ts` is written but untested.
- Decision: hidden-name matches default to link (restricted members can't judge); couple can split later. Split/unmerge UI does not exist yet.

## Session 3 (2026-12-13): guest list (M-04)
- shared `guestList.ts`: query/filter/sort/status counts, Hebrew-folded search. DB `0005_guest_list.sql`: `guest_list_v` (security_invoker, so RLS applies), `set_rsvp_manual` (optimistic version check, quota, history via='manual', cancels pending reminder jobs), `set_group_category` (all-or-nothing), `remove_guests` (soft delete, revokes tokens, cancels jobs).
- Mobile: App opens on the guest list with a tab bar (only "מוזמנים" is built; others are placeholders). "+ הוספה" → swipe → review → back to list. In-memory backend `src/api/memoryStore.ts` (348 synthetic guests) shared by list and import; `src/api/memory.ts` removed.
- Header "טרם ענו" = invited and pending (same as the chip); not-yet-invited is its own chip.
- Counts now: shared 65, db 50, workers 18; E2E: rsvp-flow, mobile-import-flow, mobile-guest-list.

## Session 3b (2026-12-13): RSVP by reply + direction change
- Owner decision: build the whole product against mock providers until only the provider swap remains. Ordered plan: TASKS.md "Path to ready on mocks" (R-01…R-15). Start with R-01.
- `shared/inboundRsvp.ts` decides (buttons / Hebrew text / count); `workers/webhooks.ts` resolves the household (message context first; same phone on several households without context → flagged, never guessed), writes via `rsvp_submit_inbound` (0006), queues a `reply` message (capped 6/day per household, blocked by opt-out and kill switch, not counted as a contact attempt).
- Known design issue, not fixed: every reminder rotates the RSVP token, so the link in the original invitation stops working after a reminder is sent.
- docs/FEATURE_INSPIRATION.md: competitor feature ideas from search snippets only (sites could not be fetched).
- Counts: shared 92, db 50, workers 36.

## Simulated / mocked
WhatsApp, SMS (MockProvider), AI voice (deterministic Hebrew classifier, not ASR/LLM), auth (local `auth.uid()` shim), realtime (pg LISTEN/SSE instead of Supabase Realtime).

## Needs owner accounts / keys
Supabase project · Meta WhatsApp Business account + verified number + approved templates · Israeli SMS provider · Voice AI vendor (ElevenLabs/Vapi/Retell trial) + Israeli caller ID · Apple Developer + Google Play · Expo EAS · domain.

## Next tasks (in order)
1. F-04 Supabase + SEC-01 OTP → M-01 create/join wedding; implement `GuestApi` over Supabase (view + RPCs from 0005) and swap out memoryStore.
2. M-05 file/paste import UI; guest split/unmerge; add-single-guest form.
3. Mobile home/dashboard tab (port /demo).
4. W-02 invitation studio.
5. V-01 voice vendor bake-off (needs owner approval).

## Handover
- Local DB: `pg_ctlcluster 16 main start`; role wedo/wedo; `WEDO_TEST_DB=wedo_demo node packages/database/scripts/reset-local.mjs`; seed via `services/workers/src/seed.ts`.
- Gotchas: next build needs webpack `extensionAlias` for shared's `.js` imports; Metro has the same mapping in `apps/mobile/metro.config.js`; `expo install` needs api.expo.dev (blocked here) — versions were taken from `expo/bundledNativeModules.json`.
