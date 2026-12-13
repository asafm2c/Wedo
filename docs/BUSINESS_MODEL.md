# Business Model — Tiers, Unit Economics, App-Store Rules

Owner: market research · Date: 2026-12-13 · Status: v1 (prices are proposals, not decisions)
Tags: **(certain)** / **(likely)** / **(guessing)** / **UNVERIFIED**. Provider numbers come from PROVIDER_RESEARCH.md (sources there, checked 2026-12-13).

---

## 1. Competitive price anchors (from COMPETITOR_ANALYSIS.md)
| Competitor | Price for 400 records | Tag |
|---|---|---|
| Easy2Give | ₪640 promo (₪1.6) – ₪720 (₪1.8/record) | (likely) |
| Lunsoul PREMIUM (voice + human round) | 8 × ₪99 = ₪792 | (likely, computed) |
| Diginet | ~₪2.4/record ⇒ ~₪960 | (likely, computed/extrapolated) |
| Wedly | Free / ₪349 / ₪499 flat | (likely) |

→ The market will pay **₪350–800 per wedding**; a free automated tier already exists (Wedly).

## 2. Tier proposal (all prices incl. VAT; (guessing) — validate with 10–20 couple interviews)

| Tier | Price | Includes | Purpose |
|---|---|---|---|
| **Free** | ₪0 | Digital invite page + RSVP web link; couple shares it from **their own** WhatsApp (no Meta cost to us); guest list, live headcount, export | Acquisition; matches Wedly free |
| **Standard** | ₪199 (≤200 guests) / ₪299 (≤400) / ₪399 (≤700) / ₪499 (≤1,000) | Automated WhatsApp invite + 2 reminder rounds + day-before navigation msg; SMS fallback (local provider); seating chart; multi-admin (parents) | Core product |
| **Premium** | ₪349 / ₪499 / ₪649 / ₪799 (same bands) | Standard + **Hebrew AI voice calls** to non-responders (up to 2 attempts) + optional human escalation (paid add-on) + day-of check-in | Replace the call center |
| **Planner** | ₪349/mo (guessing) or ₪149/event wholesale | Multi-event dashboard, white-label sender name, venue headcount export | B2B channel (planners, venues) |

Human-call add-on (if offered via partner call center): pass-through + margin; benchmark "reps from ₪1,450" at Easy2Give (likely).

## 3. Unit economics

### 3.1 Assumptions (explicit)
| Symbol | Assumption | Value | Tag |
|---|---|---|---|
| N | guests | 100 / 200 / 300 / 500 / 1000 | given |
| C | contacts (records/phones) | **C = 0.5 × N** (≈2 guests per household/phone) | (guessing) |
| FX | USD→ILS | **3.20** | UNVERIFIED |
| T | WhatsApp template msgs per contact | **2.5** (1 invite + 0.5 reminder-1 + 0.3 reminder-2 + 0.7 day-before) | (guessing) |
| p_u / p_m | WA utility / marketing per msg (IL) | **$0.0061 / $0.0406** (conservative end of found range) | (likely) |
| S | billable service (in-window) msgs per contact | **1.5** × $0.0053 (ignores 1,000 free/mo/number) | (likely rate / guessing volume) |
| SMS | share of contacts needing SMS fallback × msgs × segments × price | 10% × 2.5 × 2 × ₪0.05 | (guessing share; likely price) |
| V | share of contacts called by AI | **25%**, **1.5 billed min** per called contact | (guessing) |
| v_b / v_w | AI voice all-in $/min | **$0.15 base / $0.30 worst** | (guessing, derived) |
| I | infra per event (Supabase/Expo amortized) | ₪3 | (guessing) |
| VAT | Israel VAT | 18% ⇒ net = price / 1.18 | (likely; source not checked — UNVERIFIED) |
| F | payment processing | 2% of gross | (guessing) |

### 3.2 Formulas
- WA_base = C × T × p_u × FX  WA_worst = C × T × p_m × FX (invite categorized marketing)
- SVC = C × S × 0.0053 × FX
- SMS = C × 0.10 × 2.5 × 2 × 0.05
- VOICE = C × V × 1.5 × v × FX
- COGS_Standard = WA + SVC + SMS + I  COGS_Premium = COGS_Standard + VOICE
- Gross margin = Price/1.18 − 0.02 × Price − COGS

### 3.3 Variable cost per event (₪)
| N | C | WA utility | WA marketing | Service | SMS | Voice base | Voice worst | **COGS Std** base / worst | **COGS Prem** base / worst |
|---|---|---|---|---|---|---|---|---|---|
| 100 | 50 | 2.4 | 16.2 | 1.3 | 1.2 | 9.0 | 18.0 | **8.0 / 21.8** | **17.0 / 39.8** |
| 200 | 100 | 4.9 | 32.5 | 2.5 | 2.5 | 18.0 | 36.0 | **12.9 / 40.5** | **30.9 / 76.5** |
| 300 | 150 | 7.3 | 48.7 | 3.8 | 3.8 | 27.0 | 54.0 | **17.9 / 59.3** | **44.9 / 113.3** |
| 500 | 250 | 12.2 | 81.2 | 6.4 | 6.2 | 45.0 | 90.0 | **27.8 / 96.8** | **72.8 / 186.8** |
| 1000 | 500 | 24.4 | 162.4 | 12.7 | 12.5 | 90.0 | 180.0 | **52.6 / 190.6** | **142.6 / 370.6** |

### 3.4 Gross margin per event (₪)
| N | Tier | Price | Net of VAT | Proc. fee | GM base | GM% base | GM worst | GM% worst |
|---|---|---|---|---|---|---|---|---|
| 100 | Std | 199 | 168.6 | 4.0 | 156.7 | 93% | 142.9 | 85% |
| 100 | Prem | 349 | 295.8 | 7.0 | 271.8 | 92% | 249.0 | 84% |
| 200 | Std | 199 | 168.6 | 4.0 | 151.7 | 90% | 124.1 | 74% |
| 200 | Prem | 349 | 295.8 | 7.0 | 257.9 | 87% | 212.3 | 72% |
| 300 | Std | 299 | 253.4 | 6.0 | 229.5 | 91% | 188.1 | 74% |
| 300 | Prem | 499 | 422.9 | 10.0 | 368.0 | 87% | 299.6 | 71% |
| 500 | Std | 399 | 338.1 | 8.0 | 302.3 | 89% | 233.3 | 69% |
| 500 | Prem | 649 | 550.0 | 13.0 | 464.2 | 84% | 350.2 | 64% |
| 1000 | Std | 499 | 422.9 | 10.0 | 360.3 | 85% | 222.3 | 53% |
| 1000 | Prem | 799 | 677.1 | 16.0 | 518.5 | 77% | 290.5 | 43% |

**Read-outs (guessing):**
1. Messaging cost is small even in the worst case; **WhatsApp categorization (utility vs marketing) is a ~6.7× swing** on the messaging line.
2. **Voice is the dominant variable cost**; telephony origin (IL number $0.0737 vs foreign $0.1868/min) matters more than which AI vendor.
3. Not modeled: support time per event (likely the real cost driver), human call-center add-on, CAC (Instagram/vendor referrals), refunds, Meta BSP markup if using a BSP instead of direct Cloud API.
4. Free tier cost ≈ ₪0 variable because the couple sends from their own WhatsApp.

## 4. Apple / Google in-app purchase rules

| Question | Rule | Tag | Source |
|---|---|---|---|
| Apple: unlocking features/functionality in the app | **Guideline 3.1.1** — "If you want to unlock features or functionality within your app… you must use in-app purchase" | (likely — quoted in Apple dev forums; current wording not read) | [B1][B2] |
| Apple: goods/services consumed outside the app | **Guideline 3.1.3(e)** — "If your app enables people to purchase physical goods or services that will be consumed outside of the app, you must use purchase methods other than in-app purchase" | (likely — quoted text) | [B3][B4] |
| Apple: multiplatform/web-purchased access | **3.1.3(b)** multiplatform services — content bought elsewhere may be accessed in-app (if also offered via IAP) | (likely) | [B5] |
| Google Play | Play billing required for digital content/features; **not** for physical goods/services; digital goods consumed only outside the app also exempt | (certain — Play Payments policy as indexed) | [B6][B7] |

**Analysis (guessing — get an App Review pre-check):**
- WEDO Premium is mostly **SaaS functionality used inside the app** (dashboard, seating, analytics) → Apple likely treats it as digital → **3.1.1 IAP** if sold in the iOS app.
- The messaging/calls are delivered to third parties outside the app (closer to a "service", like a print or call-center order), but Apple historically treats software-delivered services as digital; 3.1.3(e) is meant for real-world services (rides, food). **Do not rely on 3.1.3(e).**
- **Recommended path:** sell on the web (Israeli card processor/Bit); iOS app = companion that unlocks web-purchased events ("reader-like"/multiplatform 3.1.3(b) pattern) **without in-app purchase buttons or external purchase links** (Israel is not under US/EU anti-steering carve-outs — UNVERIFIED). Same on Android, or implement Play Billing if selling in-app.
- If IAP is used: Apple/Google commission (15% small-business programs — UNVERIFIED, not checked today) would cut Standard margins by ~15 pts.

## Sources (all checked 2026-12-13)
- [B1] Apple App Review Guidelines — https://developer.apple.com/app-store/review/guidelines/ — checked 2026-12-13 (not opened directly)
- [B2] Apple dev forum — Guideline 3.1.1 — https://developer.apple.com/forums/thread/748871 — checked 2026-12-13
- [B3] Apple dev forum — 3.1.3(e) — https://developer.apple.com/forums/thread/687921 — checked 2026-12-13
- [B4] App Review Guidelines UK PDF (Nov 2025) — https://developer.apple.com/support/downloads/terms/app-review-guidelines/App-Review-Guidelines-English-UK.pdf — checked 2026-12-13
- [B5] Apple dev forum — 3.1.1/3.1.3(b) cross-platform SaaS — https://developer.apple.com/forums/thread/825551 — checked 2026-12-13
- [B6] Google Play Payments policy — https://support.google.com/googleplay/android-developer/answer/9858738 — checked 2026-12-13
- [B7] Google Play — understanding payments policy — https://support.google.com/googleplay/android-developer/answer/10281818 — checked 2026-12-13
