# Tasks
Agent names are role labels; only one real subagent (research) ran in this session.

| ID | Description | Deps | Acceptance | Tests | Status | Owner |
|---|---|---|---|---|---|---|
| F-01 | Monorepo + TS config | – | all packages typecheck | typecheck | DONE | ATLAS |
| F-02 | Schema + RLS + functions | F-01 | isolation suite green | db 31 | DONE | MAYA |
| F-03 | Domain core (shared) | F-01 | spec TESTs 01-03,06-10,16,23,27,28 | shared 50 | DONE | MAYA/IRIS |
| F-04 | Supabase project + migrations via CLI | owner approval | migrations apply on real Supabase; db tests run against it | db | TODO | ATLAS |
| SEC-01 | Phone OTP auth (Supabase) + rate limits | F-04 | two phones log in; OTP throttled | e2e | TODO | VERA |
| M-01 | Expo navigation (5 tabs), auth screens, create/join wedding | SEC-01 | flows work on iOS+Android dev builds | detox/maestro | TODO | NOAH |
| M-02 | Swipe screen | F-03 | drag/buttons/undo/resume; 1,000 contacts smooth on device | deck tests + web drag | PARTIAL (web-verified only) | NOAH/LUNA |
| M-03 | Import commit: swipe → preview → merge decisions → commit_import | F-03 | TEST 01-03/21 end-to-end; idempotent retry; no sends | db import 12 + shared + mobile web E2E | PARTIAL — logic + DB + UI verified; runs against in-memory backend in the app until F-04; not on a real device | NOAH/MAYA |
| Q-01 | Move fixture phones in packages/database/tests/db.test.ts + import.test.ts to the +97255 5xxxxxx demo range (CLAUDE.md rule; e.g. +972501234567 may be a real number) | — | grep finds no +97250/52/54 in tests | existing suites | TODO | — |
| M-05 | CSV / Excel / VCF / paste import UI (parsers for paste+CSV done) | M-03 | file picker → same review screen | e2e | TODO | NOAH |
| M-04 | Guest list screen + filters + bulk actions | M-01 | spec Phase 6 | shared guestList 7 + db guestList 7 + mobile-guest-list E2E | PARTIAL — list/search/status+side+category filters/sort/manual RSVP/bulk category/remove verified on web build with in-memory backend; DB functions verified; not wired to Supabase (F-04), not on a real device | NOAH |
| W-01 | RSVP website | F-02 | guest RSVP + change + live dashboard | e2e flow | DONE (local) | LUNA |
| W-02 | Invitation studio + 20 templates + image/PDF import | M-01 | spec Phase 7 | visual | TODO | LUNA |
| C-01 | Queue, campaigns, reminders, webhooks (mock) | F-02 | TESTs 09-13,18,20,21 | workers 18 | DONE | LEO |
| C-04 | RSVP by reply inside WhatsApp/SMS: answer buttons, head count, free Hebrew text, safe fallbacks | C-01 | button/text → RSVP via rsvp_submit_inbound; quota; ambiguous phone not guessed; opt-out/kill switch/loop cap | shared inboundRsvp 27 + workers inbound 18 | DONE on mock provider. Real WhatsApp needs approved Meta templates (C-02) | MAYA |
| C-02 | Real WhatsApp Cloud API sandbox adapter | owner account | template approved; test number receives | integration | BLOCKED (account) | LEO |
| C-03 | Israeli SMS adapter | owner account | delivery report webhook works | integration | BLOCKED (account) | LEO |
| V-01 | Voice vendor bake-off with real Hebrew calls (owner's own phone) | owner approval + keys | scored recordings, latency, ₪/min | manual | BLOCKED | IRIS |
| SEC-04 | Shared rate limiter | F-04 | limits hold across instances | test | TODO | VERA |
| SEC-05 | CSP header | W-01 | no inline-script violations | e2e | TODO | VERA |
| SEC-07 | Provider-accept/DB-commit crash window | C-02 | documented per-provider idempotency | test | TODO | LEO |
| SEC-08 | CI (GitHub Actions: Postgres service, tests, audit) | repo | green on PR | CI | TODO | KAI |
| L-01 | Legal review (spam law, Amendment 13, Meta opt-in, robocalls) | – | written opinion | – | TODO (owner) | VERA |
| B-01 | Name selection: domain/handle/trademark checks | – | 3 shortlisted names cleared | – | TODO | SOL |

## Path to "ready on mocks" (owner request 2026-12-13: finish everything against mock providers, then only swap in real ones)
Ordered. Ideas marked (FI) come from docs/FEATURE_INSPIRATION.md (search-snippet research, unverified against live pages).
| ID | What | Status |
|---|---|---|
| R-01 | Local API layer: `GuestApi`/`ImportApi` over real Postgres (RLS + RPCs) with a mock OTP login, so the app runs on the real schema instead of memoryStore | TODO |
| R-02 | Mobile: login (mock OTP), create/join wedding, invite partner | TODO |
| R-03 | Mobile: add single guest form, edit guest (name/phones/quota/side), split wrongly merged guests | TODO |
| R-04 | Mobile: file/paste import UI (M-05) | TODO |
| R-05 | Mobile: Invitations tab — template editor, pre-send preview (recipients/ineligible/cost), approve, progress, per-guest delivery; tap-to-send from own WhatsApp (FI) | TODO |
| R-06 | Mobile: Home dashboard (port /demo), "needs attention" queue (unclear replies, failed sends) | TODO |
| R-07 | Follow-up questions after "attending": dietary, shuttle, kids' meals (FI) — web + reply flow + filters | TODO |
| R-08 | Delivery fallback WhatsApp → retry → SMS; reminder cadence presets; "no answer after 3 attempts" status (FI) | TODO |
| R-09 | Day-of message (time, navigation link, table number) + thank-you message (FI) | TODO |
| R-10 | Seating v1: tables, assign attending guests, late changes (FI) | TODO |
| R-11 | Gifts ledger + couple's own Bit/PayBox link (FI); budget | TODO |
| R-12 | Settings: reminder rules, roles/permissions UI, emergency stop, export, delete data | TODO |
| R-13 | AI copilot over the guest list (mock LLM, tool gateway like voice) | TODO |
| R-14 | Chat simulator in /demo: play the guest side of a WhatsApp conversation against the mock provider | TODO |
| R-15 | Real-device pass (Expo Go / dev build) — cannot be done in this container | BLOCKED on owner device |
