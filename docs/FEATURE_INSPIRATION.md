# Feature Inspiration — what to borrow from similar apps

Date: 2026-12-13 · Status: v1 · Companion to `COMPETITOR_ANALYSIS.md` (business/pricing view lives there and is not repeated here).

## How to read the "Status" column

Direct page fetching was blocked for every site tried in this research environment (easy2give.co.il, wedly.co.il, lunsoul.com, diginet.co.il, israelhayom.co.il, withjoy.com all failed DNS; hitched.co.uk refuses the search crawler). **No page was read live.** All facts come from web-search results run on 2026-12-13, which return summarised text of indexed pages. So:

- **VENDOR-SNIPPET** = the search result attributed the claim to the vendor's own site, help centre or app-store listing. This is the strongest level available here. It is still vendor marketing, seen second-hand, and wording may be paraphrased. Re-check on the live page before quoting it anywhere.
- **UNVERIFIED** = third-party article, review, forum post, sponsored content, or my own inference. Not confirmed on an official page.

Effort (S/M/L) is my estimate against the current WEDO codebase (RSVP site, campaigns, reminders, mock providers, guest list and import exist; seating, gifts, check-in, albums do not).

No Hebrew review corpus for Israeli RSVP vendors was found (searched; nothing came back), so Israeli "complaints" below are thin and marked accordingly.

---

## 1. Ideas table

### A. RSVP over WhatsApp / SMS

| # | Idea | Where seen | Source | Status | Effort | Why it matters for Israeli weddings |
|---|---|---|---|---|---|---|
| A1 | Every message carries an RSVP button; reminders go automatically only to non-responders | Wedly | [W1] | VENDOR-SNIPPET | S (reminder targeting exists; button needs approved WhatsApp template) | Guests answer inside WhatsApp habits; no typing |
| A2 | Personal link in WhatsApp opens a short form: attending, party size, meal type, allergies, free comment, number of children | Lunsoul | [L1][L2] | VENDOR-SNIPPET | S (form exists; add children + allergy fields) | Family-sized parties; caterer needs kids' and special meals separately |
| A3 | Opt-in automatic follow-up questions (shuttle/transport, kids' meals); answers land in the guest list with a filter per category | Wedly | [W2] | VENDOR-SNIPPET | M | Shuttles (הסעות) are common for out-of-town venues; a filterable shuttle headcount is directly actionable |
| A4 | Follow-up questions shown only to guests who said "attending" | Joy | [J1] | VENDOR-SNIPPET | S | Keeps the decline path to one tap |
| A5 | Meal/dietary choice by tapping a button, no typing (vegan / vegetarian / allergies) | Attending (per sponsored article) | [P1] | UNVERIFIED | S | Kosher-style/vegan/allergy counts are a standard caterer request |
| A6 | Delivery fallback chain: WhatsApp fails → one retry next day → plain SMS | Wedly | [W3] | VENDOR-SNIPPET | M (needs delivery-status webhooks; we already have signed webhooks) | Older relatives and kosher phones without WhatsApp |
| A7 | Automatic SMS to guests with no/inactive WhatsApp account | Diginet | [D1] | VENDOR-SNIPPET | M | Same as A6 |
| A8 | Guest can change the answer at any time; re-entering the same mobile number updates the same record (no duplicate) | Diginet | [D1] | VENDOR-SNIPPET | S (we key on token; add phone-keyed update for open links) | Plans change in the last week; duplicates corrupt the venue count |
| A9 | Guest RSVPs with no account, no app, no password | Zola (also Apple Invites in earlier doc) | [Z1] | VENDOR-SNIPPET | S (already our design — keep it) | Any login step loses grandparents |
| A10 | Couple controls party size; guests cannot add their own plus-ones | Zola | [Z2] | VENDOR-SNIPPET | S (quota exists in `set_rsvp_manual`; enforce on web form too) | Per-plate cost; prevents "came with 6" surprises |
| A11 | Free-tier manual send: tap a guest, WhatsApp opens pre-filled with that guest's personal link | Lunsoul (free BASIC) | [L1] | VENDOR-SNIPPET | S (`wa.me` deep link) | Zero messaging cost for us; message arrives from the couple's own number, which guests trust |
| A12 | Automated voice dialer in 3 rounds, then one human-agent round, for non-responders only | Lunsoul PREMIUM | [L3] | VENDOR-SNIPPET | L (voice vendor not chosen yet) | Benchmark for our AI call escalation ladder |
| A13 | Robot/IVR calls restricted by terms to guests who have not confirmed, and for RSVP purpose only | Diginet terms | [D1] | VENDOR-SNIPPET | S (policy + guard; our call budget and STOP exist) | Good guardrail wording for our own terms and for the voice tool gateway |
| A14 | Guest marked "no answer" only after at least 3 call attempts | Diginet | [D1] | VENDOR-SNIPPET | S | A clear, explainable status for the couple ("לא נענה") instead of silent pending |
| A15 | Guests reply to an SMS with a number of attendees ("reply 0 if not coming") | Commonly assumed Israeli pattern | — | UNVERIFIED (searched; no source found) | M | Do not build on assumption; test with real guests first |

### B. Reminder cadence and day-of messages

| # | Idea | Where seen | Source | Status | Effort | Why it matters |
|---|---|---|---|---|---|---|
| B1 | Recommended waves at 14, 12 and 10 days before the event; wave 1 to everyone, later waves only to non-responders; then phone rounds | Easy2Give guide | [E1] | VENDOR-SNIPPET | S (make it our default schedule preset) | Matches venue deadline of final count about a week before |
| B2 | Single reminder 3 days after the invitation, non-responders only | Wedly (free tier = invite + 1 reminder) | [W1][W3] | VENDOR-SNIPPET | S | Simple default for the free tier |
| B3 | Longer ladder: invite about 4 weeks before, reminder 2 weeks later, another 1 week before, phone call 2 days before for the silent ones; day-of message; thank-you the day after | Lunsoul guide | [L4] | VENDOR-SNIPPET | S | A second preset ("early planners") |
| B4 | Three WhatsApp rounds, each sent morning and evening (6 messages); another page says "up to 8 reminders" | Lunsoul | [L3][L5] | VENDOR-SNIPPET (pages conflict) | — | Treat as an upper bound, not a target; see complaints section on nagging |
| B5 | Day-of message with times, address, table number and a navigation button; timing stated as 08:00 on the wedding day on one page and about 4 hours before reception on another | Wedly | [W1][W3] | VENDOR-SNIPPET (timing conflicts) | M (needs seating data + template) | Waze-style navigation link is expected; one message replaces several |
| B6 | Table-number SMS about 1.5 hours before reception, "instead of registration at the entrance" | Easy2Give | [E2] | VENDOR-SNIPPET | M | Cuts the queue at the entrance board |
| B7 | Table-number message triggered when the guest arrives at the entrance | Attending (per sponsored article) | [P1] | UNVERIFIED | L (needs check-in) | Only seats people who actually came; enables live re-seating |
| B8 | Scheduled table-number SMS on the event day; requires table number on every guest | Diginet | [D2][D3] | VENDOR-SNIPPET | M | Validation rule to copy: block the send if any attending guest has no table |
| B9 | Thank-you message after the event with free text | Diginet ("ראש שקט" package), WedPlanner listing | [D2][WP] | VENDOR-SNIPPET | S | Cheap delight; closes the loop |
| B10 | Thank-you personalised by guest name; suggested window is 2 weeks to a month after | Lunsoul article | [L6] | VENDOR-SNIPPET (advice, not a feature) | S | Pairs with gift tracking: thank for the gift specifically |
| B11 | Keep the invitation short; send logistics (transport, gifts) as separate later messages | Lunsoul guide | [L4] | VENDOR-SNIPPET (advice) | S | Shapes our template set: invite / logistics / day-of / thanks |
| B12 | Gift link included in the reminder / day-of message | Easy2Give, Diginet | [E3][D4] | VENDOR-SNIPPET | S once gifts exist | Catches guests who cannot attend but want to give |
| B13 | Broadcast segments: "opened but not answered", attending, declined, custom tags; recipient list frozen at send time | Paperless Post, Greenvelope, Joy | [PP1][G1][J2] | VENDOR-SNIPPET | S–M (WhatsApp read receipts give "seen but not answered") | Softer wording for people who saw the invite; avoids double-sending during a campaign |
| B14 | Separate reminder types: RSVP reminder (non-responders) vs event reminder (attending only) | Greenvelope | [G2] | VENDOR-SNIPPET | S | Prevents telling decliners where to park |
| B15 | Shared photo album by QR code, guests upload in the browser, no app; album shared back to guests afterwards | Zola; The Knot guide (GuestPix) | [Z3][K1] | VENDOR-SNIPPET (Zola) / UNVERIFIED (GuestPix, third-party product) | L | Wedly lists a shared album in its premium tier [W4]; a post-event reason to reopen the app |

### C. Guest-list management

| # | Idea | Where seen | Source | Status | Effort | Why it matters |
|---|---|---|---|---|---|---|
| C1 | Share phone contacts into a WhatsApp chat with a bot; the bot adds them and replies with the count | Wedly | [W2] | VENDOR-SNIPPET | L (inbound WhatsApp + vCard parsing) | Lets parents contribute their side without installing anything — complements our swipe import |
| C2 | Three intake paths: phone address book, manual typing, spreadsheet upload | Zola; Bridebook (Excel / Google Sheet / CSV) | [Z4][B1] | VENDOR-SNIPPET | S (paste + CSV parsers exist; UI is next task M-05) | Parents often keep an Excel |
| C3 | Self-service details link: text or email guests a form where they fill in their own info | Zola, The Knot, Appy Couple (address collection) | [Z4][K2][AC] | VENDOR-SNIPPET | M | Israeli twist: ask relatives to confirm spelling, party size and phone of household members instead of postal address (inference) |
| C4 | Households / parties as the unit: one invitation covers several people, plus-one may be named or "unknown", per-event invitation | The Knot | [K2][K3] | VENDOR-SNIPPET | M | "משפחת כהן, 5" is the normal Israeli row |
| C5 | Count packages by mobile numbers, not by head | Diginet | [D1] | VENDOR-SNIPPET | S (pricing copy) | Clear, fair-sounding unit; matches how a "record" works |
| C6 | Groups (family / friends / work) plus tags that drive which events and questions a guest sees | Wedly (groups), Joy (tags) | [W2][J1] | VENDOR-SNIPPET | M | Henna / Shabbat Chatan / wedding with different invite lists |
| C7 | Partner as collaborator so each adds their own side and both track RSVPs | Bridebook | [B1] | VENDOR-SNIPPET | S–M (roles exist in DB; invite flow is M-01) | Both families build the list |
| C8 | Relatives granted permission to add guests | Attending (per sponsored article, already in earlier doc) | [P1] | UNVERIFIED | — | Listed only for completeness; our restricted roles already model this |
| C9 | Push notification when a guest confirms or changes the answer | Diginet app listing; Paperless Post app | [D5][PP1] | VENDOR-SNIPPET | S | Dopamine loop during the RSVP fortnight; drives daily opens |
| C10 | Export any time to Excel for the venue; separate exports for meal counts and table assignments, plus PDF floor plan | Wedly (Excel), Joy (meal CSV, table CSV, PDF), The Knot (RSVP table) | [W2][J3][K2] | VENDOR-SNIPPET | S (CSV export exists; add meal and table variants) | The venue/caterer hand-off is the real deliverable |
| C11 | Manual entry of answers that arrived another way (phone, in person, paper) | The Knot | [K2] | VENDOR-SNIPPET | Done (`set_rsvp_manual`) | Keep it one tap from the list — see Joy complaint below |
| C12 | Free plan keeps accepting RSVPs past the cap; the full table is locked until upgrade | Diginet (cap stated as 100 confirmations for a wedding, 50 for other events) | [D1] | VENDOR-SNIPPET | S | Non-destructive paywall; see section F |
| C13 | "Secure" (list-only) vs "open" RSVP modes; open mode builds the list as people answer | The Knot | [K2] | VENDOR-SNIPPET | M | Personal links make the secure mode painless; open mode suits a henna or brit |

### D. Seating

| # | Idea | Where seen | Source | Status | Effort | Why it matters |
|---|---|---|---|---|---|---|
| D1 | Only guests with status "attending" flow into the seating tool | Easy2Give, Zola | [E1][Z4] | VENDOR-SNIPPET | S once seating exists | Avoids seating 400 when 310 come |
| D2 | Drag-and-drop tables over the venue sketch, with real-time arrival updates | Diginet | [D5] | VENDOR-SNIPPET | L | Israeli halls hand out a floor sketch; working on top of it is familiar |
| D3 | Tables have a number and a name; pick guests into a table (multi-select) | Easy2Give app | [E4] | VENDOR-SNIPPET | M | Multi-select matters: WedPlanner users complain about adding one at a time (earlier doc) |
| D4 | Auto-assign: fill only open seats or reshuffle all; scope by status or tag; keep parties together | Joy (AI seating) | [J3] | VENDOR-SNIPPET | L | Big lists (300–500) make manual seating the most hated task |
| D5 | Seating survives late RSVP changes without starting over | Zola | [Z4] | VENDOR-SNIPPET | M | Cancellations in the last 48 hours are routine |
| D6 | RSVP answers (meal etc.) follow the guest into the seating chart and every export | Wedibox | [WB] | VENDOR-SNIPPET | S | Caterer gets "table 12: 2 vegan" |
| D7 | Staffed entrance desk with tablets: guest identified by phone number or name, gets table number (optionally by message); staff arrive about 30 min before reception and stay until the chuppah, then help inside | Easy2Give "דיילי הושבה" | [E5] | VENDOR-SNIPPET | M for a self-serve "host mode" (search by phone/name → table) | A friend with a phone can run our host mode; no staff needed |
| D8 | Live count of arrived guests, used to decide whether to open reserve tables; vendor states about 90% of guests get registered at the desk | Easy2Give | [E5] | VENDOR-SNIPPET | M | Reserve tables (רזרבה) are a real cost decision made during the reception |
| D9 | Check-in by QR scan or name search | RSVPify; Paperless Post app | [R1][PP1] | VENDOR-SNIPPET | M | QR in the day-of WhatsApp message = instant check-in |

### E. Gifts / payment by link

| # | Idea | Where seen | Source | Status | Effort | Why it matters |
|---|---|---|---|---|---|---|
| E1 | Gift link reachable from the day-of message and from the RSVP confirmation screen | Diginet | [D4] | VENDOR-SNIPPET | M (needs a licensed payment partner) | Two natural moments: "can't come, still want to give" and at the venue |
| E2 | Card gift with a written blessing attached | Diginet app listing | [D5] | VENDOR-SNIPPET | S on top of E1 | Replaces the envelope note; feeds the thank-you message |
| E3 | Processing fee charged to the giver on top, shown before confirming; couple receives the full amount | Easy2Give | [E3] | VENDOR-SNIPPET | policy | Couples see "100% of gifts"; note Lunsoul's blog says the fee is usually borne by the couple [L7], so the market is split |
| E4 | Installments on the gift (stated as for certain events and with prior approval) | Easy2Give terms | [E3] | VENDOR-SNIPPET | L | Installments (תשלומים) are a known driver of card gifts |
| E5 | Couple uploads their own Bit QR; guests pay them directly; vendor takes no fee | Lunsoul terms | [L7] | VENDOR-SNIPPET | S | No payment licence, no money held by us — the cheapest way to ship "gifts" |
| E6 | Manual gift ledger with Excel export, alongside automatic records for card gifts | Lunsoul | [L7] | VENDOR-SNIPPET | S | Cash and cheques still dominate; couples need one ledger for all of them |
| E7 | Gifts received shown on a personal dashboard tied to the guest list | Lunsoul | [L7] | VENDOR-SNIPPET | S on top of E6 | "Who gave what" powers personalised thank-yous |
| E8 | Physical card terminal at the venue (vendor commits to one machine) | Easy2Give | [E3] | VENDOR-SNIPPET | out of scope | Shows demand for paying at the event; a QR sign covers the same need |
| E9 | Published caps: per-gift and per-event maximums (Easy2Give: 5,000 NIS per giver per card charge; Lunsoul lists daily/monthly/yearly caps tied to Bit terms) | Easy2Give, Lunsoul | [E3][L7] | VENDOR-SNIPPET | policy | Limits exist for regulatory reasons — check with counsel before designing E1 |
| E10 | Gifts into a PayBox wallet with no fee | WedPlanner listing | [WP] | VENDOR-SNIPPET | S (link-out) | Same low-risk pattern as E5 |
| E11 | Payout timing: sources conflict (within 2 business days on one page, 4 on an older terms page) | Easy2Give | [E3] | VENDOR-SNIPPET (conflict) | — | Whatever we promise, state one number |

### F. Onboarding and pricing hooks

| # | Idea | Where seen | Source | Status | Effort | Why it matters |
|---|---|---|---|---|---|---|
| F1 | Free invitation-design tools per event type (brit, bar/bat mitzvah, birthday) as acquisition pages | Wedly `/tools/*` | [W5] | VENDOR-SNIPPET | M | SEO entry points; one user has many family events over the years |
| F2 | Free core (digital invitation, guest management, seating); pay only for automated sending | Lunsoul BASIC | [L3] | VENDOR-SNIPPET | pricing | Sets the expectation that list + seating are free |
| F3 | "Start with a free digital invitation, upgrade later" | Diginet (as described on a bank partner page) | [D6] | UNVERIFIED (third-party page) | pricing | Same pattern as F2 |
| F4 | Soft cap paywall: RSVPs keep arriving, viewing the full table needs an upgrade | Diginet | [D1] | VENDOR-SNIPPET | S | The upgrade moment comes when value is already visible |
| F5 | Seating + digital table-number messages bundled free as a time-limited purchase bonus | Easy2Give sale page | [E6] | VENDOR-SNIPPET | pricing | Seating works as a closer, not as a product |
| F6 | À-la-carte unlocks for single features (seating chart, premium guest texting); prices on Zola pages conflict with earlier doc | Zola | [Z4] | VENDOR-SNIPPET (prices conflict — do not quote) | pricing | Couples pay for the one painful thing |
| F7 | Paid tier gates: guest surveys, tags, custom URL, password protection | Paperless Post Pro | [PP1] | VENDOR-SNIPPET | pricing | Shows which features others consider "pro" |
| F8 | Free up to 50 guests for a simple text-message invite | Paperless Post Flyer | [PP1] | VENDOR-SNIPPET | pricing | A small-event free tier (brit, henna) seeds later wedding use |
| F9 | Budget auto-breakdown from a target budget and guest count | Bridebook | [B1] | VENDOR-SNIPPET | M | Instant value in the first minute, before any guest is added |
| F10 | Bank / club member benefits as a distribution channel | Easy2Give (bank benefit terms document on its site) | [E7] | VENDOR-SNIPPET (existence only; terms not read) | BD | Israeli consumer clubs drive wedding purchases |
| F11 | Self-reported "over 95% response with WhatsApp + dialer" as headline proof | Lunsoul | [L2] | VENDOR-SNIPPET (self-reported number, not independent) | — | We should publish our own measured response rate once real data exists; never borrow theirs |

---

## 2. Top 10 — adopt next (ranked)

1. **Follow-up questions after "attending" (A3 + A4): shuttle, kids' meals, dietary** — smallest change to the existing RSVP form that produces numbers the caterer and bus company ask for.
2. **Delivery fallback chain WhatsApp → retry → SMS (A6/A7)** — reach is the whole product; we already have retries and signed webhooks to build on.
3. **Cadence presets with non-responder targeting (B1, B2, B3)** — ship "14/12/10 days" and "4 weeks / 2 weeks / 1 week / call" as one-tap presets instead of asking couples to design a schedule.
4. **Day-of message: time, address, navigation button, table number (B5/B6)** — every Israeli vendor found advertises it; it is the visible payoff of seating.
5. **Tap-to-send via the couple's own WhatsApp (A11)** — a free tier with zero messaging cost that also works before Meta templates are approved.
6. **Seating v1 fed only by attending guests, multi-select into tables, change-tolerant (D1, D3, D5)** — table stakes locally, and required for item 4.
7. **Gift ledger + couple's own Bit/PayBox link or QR (E5, E6, E10)** — delivers gift tracking and "pay by link at the event" without holding money or needing a payment licence.
8. **Host mode / check-in: search by phone or name → table, live arrived count (D7, D8, D9)** — turns the app into the entrance desk and gives the reserve-table decision real data.
9. **Push on every RSVP change + venue-ready exports for meals and tables (C9, C10)** — keeps the couple opening the app daily and makes the hand-off to the hall trivial.
10. **Clear "no answer after 3 attempts" status and call guardrails (A13, A14)** — makes AI calling explainable to couples and bounded for guests; write the same limits into our terms.

Deliberately not in the top 10: shared photo album (B15, large and off-core), card processing with installments (E1/E4, needs a licensed partner and legal review), WhatsApp contact-sharing bot (C1, large; our swipe import covers the couple, revisit for parents).

---

## 3. Things users complain about

International (review and forum sources; all UNVERIFIED as to how common they are):

- **Exact-name lookup fails.** The Knot's secure RSVP rejects a guest who types a nickname instead of the listed name (documented behaviour on The Knot's own help page [K2]; complaints on forums [C1]). Lesson: personal links, never name search.
- **RSVPs lost, duplicated or not showing in the dashboard**, and counts that change at the last minute [C2][C3]. Lesson: idempotent submissions, one record per guest, visible history.
- **Guests answering several times because the steps were unclear** (Joy reviews) [C3]. Lesson: after submit, show the saved answer and an explicit "change answer" path.
- **Guest list and RSVP list feel like two different things; hard to see who has answered** (Joy reviews) [C3]. Lesson: one list, status chips on top (already our design).
- **Mobile app weaker than the website; an RSVP received by text could not be entered from the phone** (Joy reviews) [C2]. Lesson: manual status change must be first-class on mobile.
- **Family-addressed invitations limited to one RSVP unless every person is entered individually** (Zola forum thread) [C4]. Lesson: party size as a number, names optional.
- **Plus-one and kids fields missing or inflexible** (The Knot feedback forum) [C5].
- **RSVP page broke after invitations were already sent** (WeddingWire forum) [C1]. Lesson: links must never change after sending.
- **Guests do not download apps; they use the web link. Less technical guests need someone to answer for them** [C2].
- **No automatic reminders** on The Knot (noted in the earlier doc) and **texting limited to US/Canada numbers** on Joy and Paperless Post [J2][PP1] — international tools are not usable for Israeli phones.
- **Trust in Joy is mixed**: Trustpilot scores shown in search differ by locale page and include reports of lost RSVPs [C3].

Israel (thin evidence):

- **Adding guests to a table one at a time** in WedPlanner (from the earlier doc's App Store source) — UNVERIFIED beyond that single review.
- **Seating sold separately from RSVP** is called out as something to check before buying (Israel Hayom guide, appears to be promotional content) [P2] — UNVERIFIED.
- **Pricing pages contradict each other** on the same vendor site (Diginet package prices; Lunsoul reminder counts and prices; Wedly day-of timing; Easy2Give payout days) — observed directly in the search results above. A single clear price and schedule is a differentiator.
- **Message fatigue**: one vendor advertises 6–8 automated reminders plus dialer plus human call [L3][L5]. No guest complaints were found, so the risk is inference — but Israeli anti-spam law exposure for unsolicited messages was noted in a news result [C6] (UNVERIFIED; legal review needed). Our existing cap of 3 reminders, quiet window, Shabbat rule and STOP handling are the right defaults.
- **Undecided guests usually do not come**; start early enough because the process takes one to two weeks (Kipa article, promotional) [P3] — UNVERIFIED.
- **Entrance-desk registration misses guests**: the vendor itself states roughly 90% coverage [E5], so arrived counts are approximate.
- No independent Hebrew review corpus (forums, Facebook groups, Google reviews) could be reached. **Recommendation:** interview 5–10 recently married couples before prioritising against this list.

---

## Sources (all via search results, checked 2026-12-13; none fetched live)

Israeli vendors
- [W1] Wedly home / RSVP guide — https://www.wedly.co.il/ , https://www.wedly.co.il/guides/event-rsvp-guide
- [W2] Wedly guest-list guide — https://www.wedly.co.il/guides/wedding-guest-list
- [W3] Wedly invitation-wording guide and comparison pages — https://www.wedly.co.il/guides/wedding-invitation-wording , https://www.wedly.co.il/compare/wedly-vs-lunsoul , https://www.wedly.co.il/compare/wedly-vs-easy2give
- [W4] Wedly home (shared album, seating, card gifts listed) — https://www.wedly.co.il/
- [W5] Wedly free tools — https://www.wedly.co.il/tools/brit-invitation , https://www.wedly.co.il/tools/bar-mitzvah-invitation , https://www.wedly.co.il/tools/birthday-invitation
- [L1] Lunsoul RSVP pages — https://lunsoul.com/ishur-hagaa , https://lunsoul.com/guest-management
- [L2] Lunsoul wedding RSVP page — https://lunsoul.com/ishur-hagaa/hatuna
- [L3] Lunsoul pricing guide — https://lunsoul.com/pricing-guide
- [L4] Lunsoul WhatsApp guide / when to send — https://lunsoul.com/whatsapp-guide , https://lunsoul.com/vendor-articles/when-to-send-invitations
- [L5] Lunsoul comparison page — https://lunsoul.com/compare
- [L6] Lunsoul thank-you article — https://lunsoul.com/vendor-articles/gift-thank-you-messages
- [L7] Lunsoul gifts: terms, blog, articles — https://lunsoul.com/terms , https://lunsoul.com/blog/digital-wedding-gifts , https://lunsoul.com/vendor-articles/credit-card-wedding-gifts
- [E1] Easy2Give RSVP service and user guide — https://easy2give.co.il/knowledge-center-posts/%D7%90%D7%95%D7%93%D7%95%D7%AA-%D7%94%D7%A9%D7%99%D7%A8%D7%95%D7%AA-%D7%90%D7%99%D7%A9%D7%95%D7%A8%D7%99-%D7%94%D7%92%D7%A2%D7%94/ , https://easy2give.co.il/knowledge-center-posts/%D7%9E%D7%93%D7%A8%D7%99%D7%9A-%D7%A9%D7%99%D7%9E%D7%95%D7%A9-%D7%9E%D7%A2%D7%A8%D7%9B%D7%AA-%D7%90%D7%99%D7%A9%D7%95%D7%A8%D7%99-%D7%94%D7%92%D7%A2%D7%94/
- [E2] Easy2Give main RSVP page (table SMS about 1.5 h before) — https://easy2give.co.il/%D7%90%D7%99%D7%A9%D7%95%D7%A8%D7%99-%D7%94%D7%92%D7%A2%D7%94/
- [E3] Easy2Give card-gift service and terms — https://easy2give.co.il/knowledge-center-posts/%D7%90%D7%95%D7%93%D7%95%D7%AA-%D7%94%D7%A9%D7%99%D7%A8%D7%95%D7%AA-%D7%94%D7%A2%D7%A0%D7%A7%D7%AA-%D7%9E%D7%AA%D7%A0%D7%94-%D7%91%D7%90%D7%A9%D7%A8%D7%90%D7%99-2/ , https://easy2give.co.il/%D7%A2%D7%9E%D7%93%D7%95%D7%AA-%D7%90%D7%A9%D7%A8%D7%90%D7%99-%D7%9C%D7%90%D7%99%D7%A8%D7%95%D7%A2-%D7%A9%D7%9C%D7%9B%D7%9D/
- [E4] Easy2Give digital seating — https://easy2give.co.il/knowledge-center-posts/%D7%90%D7%95%D7%93%D7%95%D7%AA-%D7%94%D7%A9%D7%99%D7%A8%D7%95%D7%AA-%D7%94%D7%95%D7%A9%D7%91%D7%94-%D7%93%D7%99%D7%92%D7%99%D7%98%D7%9C%D7%99%D7%AA/
- [E5] Easy2Give seating hosts — https://easy2give.co.il/knowledge-center-posts/%D7%90%D7%95%D7%93%D7%95%D7%AA-%D7%94%D7%A9%D7%99%D7%A8%D7%95%D7%AA-%D7%93%D7%99%D7%99%D7%9C%D7%99-%D7%94%D7%95%D7%A9%D7%91%D7%94/
- [E6] Easy2Give sale pages — https://easy2give.co.il/specialsale/ , https://easy2give.co.il/specialseating/
- [E7] Easy2Give bank-benefit terms (PDF on vendor site; not read) — https://easy2give.co.il/wp-content/uploads/2024/08/
- [D1] Diginet FAQ and terms — https://www.diginet.co.il/%D7%A9%D7%90%D7%9C%D7%95%D7%AA_%D7%95%D7%AA%D7%A9%D7%95%D7%91%D7%95%D7%AA , https://diginet.co.il/terms.php
- [D2] Diginet packages — https://www.diginet.co.il/%D7%97%D7%91%D7%99%D7%9C%D7%95%D7%AA_%D7%95%D7%9E%D7%97%D7%99%D7%A8%D7%99%D7%9D
- [D3] Diginet terms (seating SMS requirement) — https://diginet.co.il/?p=terms
- [D4] Diginet card gifts — https://www.diginet.co.il/%D7%9E%D7%AA%D7%A0%D7%95%D7%AA_%D7%91%D7%90%D7%A9%D7%A8%D7%90%D7%99
- [D5] Diginet App Store listing — https://apps.apple.com/us/app/diginet-%D7%90%D7%99%D7%A9%D7%95%D7%A8%D7%99-%D7%94%D7%92%D7%A2%D7%94-%D7%9C%D7%90%D7%99%D7%A8%D7%95%D7%A2/id1276595452
- [D6] Bank partner page describing Diginet — https://www.mizrahi-tefahot.co.il/info-for-our-customers/businesses-from-south/business-dignet/
- [WP] WedPlanner App Store listing — https://apps.apple.com/il/app/wedplanner-%D7%90%D7%A8%D7%92%D7%95%D7%9F-%D7%97%D7%AA%D7%95%D7%A0%D7%94/id1618735378

Israeli press / promotional (UNVERIFIED)
- [P1] Israel Hayom sponsored piece — https://www.israelhayom.co.il/mumlazim/article/21106899
- [P2] Israel Hayom wedding guide — https://www.israelhayom.co.il/article/636873
- [P3] Kipa, common RSVP mistakes — https://www.kipa.co.il/כדאי-לדעת/1133029-0/

International vendors
- [J1] Joy help: multiple events, tags, RSVP questions — https://withjoy.com/help/en/articles/11085588-how-can-i-use-joy-to-manage-rsvps-and-schedules-for-multiple-events-when-not-everyone-is-invited-to-every-event , https://withjoy.com/guest-list/
- [J2] Joy help: sending messages — https://withjoy.com/help/en/articles/17185536-sending-messages
- [J3] Joy help: seating chart — https://withjoy.com/help/en/articles/16416147-seating-chart
- [Z1] Zola guest RSVP experience — https://www.zola.com/faq/115002259432-how-can-my-guests-rsvp-online-what-does-that-experience-look-like-to-them-
- [Z2] Zola RSVP tools comparison (own article) — https://www.zola.com/expert-advice/best-online-wedding-rsvp-tools
- [Z3] Zola camera / QR album — https://www.zola.com/wedding-planning/camera
- [Z4] Zola guest list and seating chart — https://www.zola.com/wedding-planning/guests , https://www.zola.com/wedding-planning/seating-chart
- [K1] The Knot guide to QR photo sharing — https://www.theknot.com/content/qr-code-for-wedding-pictures
- [K2] The Knot Guest List Manager help — https://helpcenter.theknot.com/hc/en-us/articles/9638977891092-What-is-my-Guest-List-Manager , https://www.theknot.com/gs/guest-list
- [K3] The Knot: one invitation, multiple guests — https://www.theknot.com/content/guest-list-manager-sending-one-invitation-to-multiple-guests
- [R1] RSVPify features — https://rsvpify.com/features/ , https://rsvpify.com/secondary-events/ , https://rsvpify.com/weddings/
- [G1] Greenvelope guest messaging — https://www.greenvelope.com/knowledge/docs/messaging-guests.md
- [G2] Greenvelope reminders support article — https://support.greenvelope.com/hc/en-us/articles/360023284314
- [PP1] Paperless Post features / Flyer — https://www.paperlesspost.com/features , https://www.paperlesspost.com/flyer , https://www.paperlesspost.com/blog/paperless-post-product-features/
- [B1] Bridebook guest list tool and tools overview — https://bridebook.com/uk/wedding-planning-tools/guestlist , https://bridebook.com/uk/wedding-planning-tools
- [AC] Appy Couple App Store listing — https://apps.apple.com/uz/app/id492345619
- [WB] Wedibox custom RSVP questions — https://www.wedibox.com/help/custom-rsvp-questions
- WedSites (guest list, address collection, custom RSVP questionnaire, multi-event RSVP, drag-and-drop seating — nothing new beyond rows above) — https://wedsites.com

Reviews / forums (UNVERIFIED)
- [C1] WeddingWire forum threads — https://www.weddingwire.com/wedding-forums/wedding-website-rsvp-not-working/2b96f0069a6cf7e9.html , https://www.weddingwire.com/wedding-forums/the-knot-rsvp-website/7b04b6c915694fa1.html
- [C2] Joy App Store reviews and app-ranking blog — https://apple.co/2aSKOyO , https://unstar.app/blog/zola-the-knot-joy-weddingwire-minted-wedding-planning-apps-ranked-2026
- [C3] Trustpilot, Joy — https://www.trustpilot.com/review/withjoy.com
- [C4] WeddingWire forum on Zola RSVPs — https://www.weddingwire.com/wedding-forums/anyone-use-zola-for-rsvps/4ce98d1cac2fc928.html
- [C5] The Knot feedback forum — https://help.theknot.com/forums/263843-the-knot-all-in-one-wedding-planner-forum
- [C6] Kikar news item on unsolicited SMS — https://www.kikar.co.il/309877.html

Not covered: Hitched (site refuses the search crawler), Attending's own site (no official page surfaced in search), Save A Date and iPlan feature detail.
