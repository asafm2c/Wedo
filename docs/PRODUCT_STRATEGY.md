# Product Strategy — Positioning, Core Advantage, MVP, Legal Risk

Owner: market research · Date: 2026-12-13 · Status: v1
Tags: **(certain)** / **(likely)** / **(guessing)** / **UNVERIFIED**. Supporting data: COMPETITOR_ANALYSIS.md, MARKET_RESEARCH.md, PROVIDER_RESEARCH.md, BUSINESS_MODEL.md.

---

## 1. Positioning

**For** Israeli couples (and their parents) planning a 150–1,000-guest wedding,
**who** must give the venue a guaranteed plate count at ₪340–550/plate (likely, [MR §2]),
**WEDO is** a WhatsApp-first RSVP + guest-management app
**that** gets a reliable final headcount **without a call center**,
**unlike** Easy2Give/Save-A-Date (per-record pricing + human call rounds) or Joy/Zola (email/web, no WhatsApp, no phone follow-up).

One-liner (Hebrew draft): "המספר הסופי לאולם — בלי מוקד טלפוני, במחיר קבוע." (guessing)

## 2. The one core advantage

**Automated last-mile follow-up: WhatsApp → SMS → Hebrew AI voice call, in one loop, at a flat price.** (guessing — strategic bet)

Why this one:
| Reason | Evidence | Tag |
|---|---|---|
| Non-responders are the expensive part; incumbents solve it with humans (4 call rounds; reps from ~₪1,450) | [CA S1, S2] | (likely) |
| AI voice all-in ≈ $0.15/min with IL-origin telephony vs human labor | [PR §4] | (guessing) |
| Flat price beats per-record pricing on big lists (400 records ≈ ₪640–960 at incumbents) | [BM §1] | (likely) |
| Not unique by claim — Lunsoul/Attending advertise voice dialers — so the moat is **Hebrew conversation quality + accurate structured result** (who's coming, how many, meal type) written straight into the list | [CA] | (guessing) |

Must-match parity (not differentiators): free digital invite, multi-admin for parents, seating chart, Excel/contacts import.

## 3. MVP scope (8–10 weeks, guessing)

| In MVP | Out (v2+) |
|---|---|
| Event creation; guest import (contacts, CSV/Excel); households with party size | Gift payments (also raises spam/financial-regulation questions) |
| Guest RSVP **web page** (no app, no login), Hebrew RTL, party-size & meal choice | Digital invite designer beyond 3 templates |
| WhatsApp Cloud API: invite + 2 reminders + day-before (templates pre-approved) | Human call-center add-on |
| "Send from my own WhatsApp" fallback (free tier; click-to-chat links) | Planner/venue dashboard |
| SMS fallback via Israeli provider | Day-of check-in/QR |
| AI voice call to non-responders (1 vendor, behind a feature flag, pilot only) | Multi-language (Arabic/Russian/English) |
| Live headcount + export for venue; basic seating (tables, drag/drop) | Native payments in app |
| Multi-admin (couple + 2 parents) | Bar/bat mitzvah & corporate templates |
| Consent/opt-out handling + audit log (see §4) | |

Success metrics (guessing): ≥85% contacts resolved (yes/no) before T-7 days; <3% headcount error vs actual attendance; <₪60 variable cost per 300-guest Premium event.

---

## 4. Israeli legal-risk section

> **⚠️ NOT LEGAL ADVICE.** This is a market researcher's summary of public secondary sources (mostly law-firm notes and press), read via search snippets on 2026-12-13. Statutory text was not reviewed in full. Engage an Israeli privacy/telecom lawyer before launch.

### 4.1 Communications Law §30A ("חוק הספאם")
| Point | Tag | Source |
|---|---|---|
| Prohibits an advertiser from sending a "דבר פרסומת" via fax, **automatic dialing system (מערכת חיוג אוטומטי)**, electronic message or SMS **without the recipient's prior express (written/recorded) consent** | (likely — statute wording quoted by Kol Zchut) | [L1][L2] |
| "דבר פרסומת" = message distributed commercially to encourage purchase of a product/service **or otherwise encourage spending money** | (likely) | [L1] |
| 2016 amendment extended to donation requests / propaganda (non-commercial) with labeling ("פרסומת" / "בקשה לתרומה"…); political messages excluded | (likely) | [L3][L4] |
| 2018 amendment: dialing via an automatic dialing system without consent is a violation **even if hung up before answer**; messages inviting recipient to call back count | (likely) | [L5] |
| Statutory damages up to **₪1,000 per message** without proof of damage; burden of proof on advertiser; class actions common | (likely) | [L1][L6] |
| Criminal fine reported up to ₪226,000 (2026) | (likely — single blog) | [L7] |
| WhatsApp marketing messages treated as within scope by commentators/claims | (likely) | [L8] |
| AI voice agent delivering ads = still an automatic dialing system (commentator view) | (guessing-likely, blog by an interested party) | [L7] |
| Israel has a **Do-Not-Call registry** for marketing calls incl. VoIP/messaging apps (scope for apps unsettled) | (likely) | [L9] |
| No general Israeli statute mandating disclosure that a caller is AI | (likely) | [L7][L10] |

**Application to WEDO (guessing):**
- A personal wedding invitation/RSVP reminder sent on behalf of the couple is **probably not** "דבר פרסומת" (no commercial purpose) → §30A likely does not apply **to the core message**.
- It **may** apply if the message carries: WEDO promotion ("created with WEDO — try free"), vendor offers, or **gift-payment links** (arguably "encouraging spending money"). → Keep invitation messages 100% non-commercial; no WEDO marketing footer in WhatsApp/SMS/calls.
- WEDO's own marketing to guests later (e.g. "planning your own event?") = clear §30A violation without consent. **Never market to guest numbers.**
- AI calls placed by an automated system: keep strictly non-commercial; respect opt-outs immediately; consider DNC-registry screening (UNVERIFIED whether required for non-marketing calls).

### 4.2 Privacy Protection Law — Amendment 13 (in force 14 Aug 2025)
| Point | Tag | Source |
|---|---|---|
| Amendment 13 entered into force **14 Aug 2025**; aligns closer to GDPR concepts | (likely — LoC, IAPP) | [L11][L12] |
| PPA gains explicit **administrative fine** powers; reported up to ₪320,000 per violation (sources conflict on amounts) | (likely) | [L12][L13][L14] |
| Statutory damages (no proof of harm) up to ₪10,000 for certain violations | (likely) | [L15] |
| Privacy Protection Officer required for certain entities (large-scale sensitive data, systematic monitoring, data brokers, public bodies) | (likely) | [L12] |
| Database registration requirements relaxed; shift to processing-based framework; "sensitive data" → "data of special sensitivity" | (likely) | [L13][L15] |

### 4.3 Privacy Protection (Data Security) Regulations 2017
| Point | Tag | Source |
|---|---|---|
| Published 8 May 2017 under §36 of the Privacy Protection Law; security levels basic/medium/high with escalating duties | (likely) | [L16][L17] |
| Medium/high databases: automatic access audit log, retained ≥24 months | (likely — PPA guidance) | [L18] |
| Thresholds for medium/high (e.g. # data subjects, # authorized users, special-sensitivity data) | UNVERIFIED (not confirmed in this research) | — |

**Application to WEDO (guessing):**
- WEDO will hold names + phone numbers of **hundreds of thousands of non-users** (guests) at scale → likely a "database" with medium-or-higher security obligations.
- **Meal/allergy fields may be health data, kosher/religious preferences may reveal religion** → possibly "data of special sensitivity". Minimize: offer fixed meal options ("vegan / kids / regular"), avoid free-text health notes, or treat as special.
- Couples upload guests who never consented to WEDO → WEDO is likely a controller (or processor for the couple?) — role must be defined; notice at first contact (who we are, why, opt-out).
- Cross-border transfer to Meta, Supabase, US AI vendors → transfer-abroad regulations apply (UNVERIFIED specifics).
- Call recordings/transcripts of AI calls = personal data; retention policy needed.

### 4.4 Questions for an Israeli lawyer
1. Is an automated WhatsApp/SMS wedding invitation or RSVP reminder, sent by a SaaS on behalf of a private couple, a "דבר פרסומת" under §30A? Does any WEDO branding change that?
2. Do gift-payment links or "save the date with registry" content turn the message into advertising ("encouraging spending money")?
3. Is a Hebrew AI voice RSVP call an "automatic dialing system" call, and is consent required even for non-commercial calls? Must we screen against the Do-Not-Call registry?
4. Must the AI caller disclose it is an AI? Any consumer-protection or recording-law (חוק האזנת סתר) issue if we record/transcribe the call?
5. Under Amendment 13: is WEDO a controller or processor of guest data? What notice must guests receive at first contact, and by whom (couple vs WEDO)?
6. Which Data Security Regulations level applies at ~500k guest records? Is a Privacy Protection Officer required?
7. Are meal/allergy/kashrut preferences "data of special sensitivity"? How should we collect them?
8. Transfer of guest data to Meta (WhatsApp), Supabase (EU/US region), and US voice-AI vendors — what mechanism/contract is required?
9. Meta requires opt-in "from your business": does a couple's possession of guests' numbers satisfy Meta policy + Israeli law, or must the first contact be guest-initiated (click-to-chat)?
10. Retention: how long may we keep guest lists/recordings after the event? Can we reuse a guest's number for a different couple's event?
11. Consumer-protection: cancellation/refund rules (חוק הגנת הצרכן, distance sale) for a per-event digital service.

---

## Sources (all checked 2026-12-13)
- [L1] Kol Zchut — compensation for spam (§30A) — https://www.kolzchut.org.il/he/פיצוי_בגין_משלוח_דברי_פרסומת_ללא_הסכמה_של_הנמען_(חוק_הספאם) — checked 2026-12-13
- [L2] Knesset — Amendment 40 law text PDF — https://fs.knesset.gov.il//17/law/17_lsr_299991.pdf — checked 2026-12-13 (not opened)
- [L3] law.co.il — Israeli anti-spam law amended for first time (2016) — https://www.law.co.il/en/news/2016/08/19/israeli-anti-spam-law-amended-for-first-time/ — checked 2026-12-13
- [L4] Barnea Jaffa Lande — amendment to the anti-spam law — https://barlaw.co.il/practice_areas/internet/client_updates/amendment-to-the-anti-spam-law/ — checked 2026-12-13
- [L5] Barnea Jaffa Lande — expanded prohibition, soliciting return call — https://barlaw.co.il/practice_areas/regulation/client_updates/anti-spam-law-expanded-prohibition-soliciting-return-call/ — checked 2026-12-13
- [L6] Israel Chamber of Commerce — spam law refresher — https://www.chamber.org.il/115485 — checked 2026-12-13
- [L7] Times of Israel blog — When AI makes the call: what Israeli law allows — https://blogs.timesofisrael.com/when-ai-makes-the-call-what-israeli-law-allows/ — checked 2026-12-13 (author runs an AI answering service)
- [L8] Protocol — spam law incl. WhatsApp — https://protocol.co.il/spam-law/ ; Bizportal spam rulings — https://www.bizportal.co.il/takdin/news/article/20016683 — checked 2026-12-13
- [L9] IAPP — Israel Do-Not-Call registry — https://iapp.org/news/a/israel-tightens-marketing-rules-with-a-do-not-call-registry — checked 2026-12-13
- [L10] Baker McKenzie — Israel AI/profiling — https://resourcehub.bakermckenzie.com/en/resources/global-data-and-cyber-handbook/emea/israel/topics/artificial-intelligence-profiling-and-automated-decision-making — checked 2026-12-13
- [L11] Library of Congress — Israel: amendment to Privacy Protection Law goes into effect — https://www.loc.gov/item/global-legal-monitor/2025-11-17/israel-amendment-to-privacy-protection-law-goes-into-effect/ — checked 2026-12-13
- [L12] IAPP — Amendment 13 ushers in sweeping reform — https://iapp.org/news/a/israel-marks-a-new-era-in-privacy-law-amendment-13-ushers-in-sweeping-reform — checked 2026-12-13
- [L13] Globes — heavy penalties for cybersecurity lapses — https://en.globes.co.il/en/article-1001517426 — checked 2026-12-13
- [L14] Baker McKenzie — regulators & penalties Israel — https://resourcehub.bakermckenzie.com/en/resources/global-data-and-cyber-handbook/emea/israel/topics/regulators-enforcement-priorities-and-penalties — checked 2026-12-13
- [L15] Chambers — Data Protection & Privacy 2026 Israel — https://chambers.com/practice-guides/guides/data-protection-privacy-2026/israel/law-and-practice — checked 2026-12-13
- [L16] gov.il — Data Security Regulations 5777-2017 (EN) — https://www.gov.il/BlobFolder/legalinfo/data_security_regulation/en/5777%E2%80%932017.pdf — checked 2026-12-13 (not opened)
- [L17] Israel Chamber of Commerce — data security regulations published 2017 — https://www.chamber.org.il/serviceslobby/legal/74023/76704/ — checked 2026-12-13
- [L18] Gornitzky memo / PPA guidance on logs — https://www.gornitzky.co.il/wp-content/uploads/2018/05/cyber-may17.pdf — checked 2026-12-13
