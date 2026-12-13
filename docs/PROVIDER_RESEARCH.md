# Provider Research — Messaging, Voice AI, Backend

Owner: market research · Date: 2026-12-13 · Status: v1
Tags: **(certain)** vendor's own page · **(likely)** reseller/3rd-party · **(guessing)** estimate · **UNVERIFIED** not found.
**Caveat:** Direct fetching of developers.facebook.com and several other hosts was blocked in this environment (network allowlist). All numbers below come from search-indexed text of the cited pages, checked 2026-12-13. **Before committing budget, re-read Meta's official rate card and each vendor's pricing page.**
FX assumption used in docs: **1 USD = ₪3.20** (UNVERIFIED for today; month-end Aug-2026 was ~₪2.99 and a later report cites ~₪3.38 [P30]).

---

## 1. WhatsApp Business Platform (Meta Cloud API)

### 1.1 Pricing model
| Fact | Tag | Source |
|---|---|---|
| Since **1 Jul 2025**: billed **per delivered template message** (not per 24h conversation); rate depends on recipient market + category (marketing / utility / authentication) | (certain — Meta docs as indexed) | [P1][P2] |
| **Utility templates sent inside an open 24h customer-service window are free** | (certain — Meta docs) | [P1] |
| Free-form (non-template) messages allowed only inside the 24h window opened by the user's last message | (likely) | [P2][P3] |
| Free entry-point window (click-to-WhatsApp ads / FB page CTA): 72h, all messages free | (likely) | [P3] |
| Utility/authentication rates have **volume tiers**; in-window free utility msgs don't count toward tiers | (likely — Twilio notice) | [P3] |
| **From 1 Oct 2026: service messages (in-window replies) become billable per message, with 1,000 free service messages / month / business phone number**; utility inside the window also billed | (likely — reseller notices; Meta page not read directly) | [P4][P5][P6] |
| Change applies to API users only (bots/CRMs), not the consumer/Business app | (likely) | [P6] |

### 1.2 Israel rates (USD per delivered message)
| Category | Rate | Effective | Tag | Source |
|---|---|---|---|---|
| Marketing | **$0.0353** | 1 Jul 2026 & 1 Oct 2026 tables | (likely — SleekFlow/3rd-party tables) | [P7][P8] |
| Utility | **$0.0053** | 2026 tables | (likely) | [P7][P8] |
| Service (from 1 Oct 2026, after 1,000 free/mo) | ~$0.0053 | 1 Oct 2026 | (likely) | [P7] |
| Newer revision (unconfirmed) | marketing ~$0.0406, utility ~$0.0061 | UNVERIFIED date | (guessing — single 3rd-party table) | [P7] |
| Authentication | UNVERIFIED | — | — | — |
| ILS billing for Israel | UNVERIFIED — a blog reports utility dropped from ~₪0.08 to ~₪0.045 (Mar→May 2026), unclear basis | (guessing) | [P9] |

**Budget numbers used in BUSINESS_MODEL.md:** utility $0.0061 (conservative), marketing $0.0406 (conservative), service $0.0053.

### 1.3 Template categorization — the critical question for WEDO
| Rule | Tag | Source |
|---|---|---|
| Utility = non-promotional AND triggered by a user action/request, with transaction/account/interaction details | (certain — Meta template-categorization doc) | [P10] |
| Any mix of utility + marketing content ⇒ **marketing** | (certain) | [P10] |
| Vague content (e.g. only a variable, "Congratulations!") may be categorized marketing | (certain) | [P10] |
| Meta can re-categorize misused utility templates to marketing | (likely) | [P11] |
| Approved templates can't be edited; resubmit for changes | (likely) | [P11] |

**(guessing) Risk:** a first-contact wedding invitation to a guest who never interacted with WEDO is *not* "triggered by the user's action" → may be categorized **marketing** (~7× utility cost). Reminders ("you haven't confirmed for Dana & Avi's wedding on 12.3") might pass as utility. **Action:** submit test templates early; model both cases (done in BUSINESS_MODEL.md).

### 1.4 Opt-in
| Requirement | Tag | Source |
|---|---|---|
| Must obtain opt-in before sending business-initiated (template) messages | (certain — Meta opt-in doc) | [P12] |
| Opt-in must clearly state the person opts in to messages **from your business** on WhatsApp, and cover the categories you'll send; must explain and honor opt-out | (certain) | [P12][P13] |
| Acceptable collection: website, SMS, IVR, in-thread | (likely) | [P13] |

**(guessing) Structural problem:** guests give their numbers to the couple, not to WEDO. Meta opt-in "from your business" is not obviously satisfied by the couple's address book. Mitigations: (a) couple sends the first message from their own WhatsApp with a click-to-chat link (guest-initiated → opens free/cheap window), (b) display couple's name as sender context, (c) legal + Meta BSP review. See PRODUCT_STRATEGY.md §legal.

---

## 2. SMS to Israel

| Provider | Price / outbound SMS to IL | Tag | Source |
|---|---|---|---|
| Twilio | **$0.2575** (all carriers); failed-message fee $0.001 | (likely — reprinted list price; Twilio page exists) | [P14][P15] |
| Plivo | $0.1824–$0.4944 by carrier; "Israel All" $0.2706 | (certain — Plivo page as indexed) | [P16] |
| Vonage | €0.2019 (Telekom/Vonage reseller list, Jan 2025, ex-VAT) | (likely, dated) | [P17] |
| Infobip | ~$0.17 (third-party comparison, Jan 2025) | UNVERIFIED | [P18] |
| **Israeli bulk SMS providers (generic market)** | ₪0.019–0.14 per message depending on volume/system | (likely — vendor pages) | [P19][P20][P21][P22] |
| — Global SMS | 3 ag. @500 msgs → 1.9 ag. @100k (ex-VAT) | (likely) | [P21] |
| — Sendy | ~5 ag. → 2.5 ag. (ex-VAT) | (likely) | [P20] |
| — Responder | ₪0.04–0.14 | (likely) | [P19] |
| — Vibrate guide | 3–10 ag. incl. VAT | (likely) | [P22] |
| 019 SMS, InforU, Cellact | UNVERIFIED — no published price found; request quotes | — | — |

**Hebrew segmenting:** Hebrew = UCS-2 → 70 chars/segment at international CPaaS [P23] (likely); Israeli providers advertise 134 chars (old) / 201 chars (new system) per billing unit [P19] (likely). **⇒ Israeli local SMS is ~10–40× cheaper than Twilio** (computed: ₪0.05 vs $0.2575×3.2=₪0.82). Use a local provider for SMS. (likely)

---

## 3. Voice — telephony to Israeli mobiles

| Provider | Outbound to IL mobile | Tag | Source |
|---|---|---|---|
| Twilio (from outside IL) | **$0.1868/min**; landline $0.0294 | (certain — Twilio IL page as indexed) | [P24] |
| Twilio (originating in IL / "from certain countries") | $0.0646/min → reported **$0.0737/min from 13 Oct 2026** | (likely — reseller changelog) | [P24][P25] |
| Plivo | $0.1510/min (voice), $0.1480/min (SIP trunk) | (certain) | [P26] |
| Zadarma | ~$0.05/min (table partly garbled) | UNVERIFIED | [P25] |
| Israeli SIP (Voicenter, 019, etc.) | UNVERIFIED — request quotes | — | — |

(guessing) Telephony is ~40–60% of an AI call's cost. Getting the IL-origin rate (local Israeli number / local SIP trunk) is the single biggest voice-cost lever.

---

## 4. Voice AI platforms

| Platform | Published per-min price | What's included | Hebrew support | Tag | Source |
|---|---|---|---|---|---|
| **ElevenLabs Agents** (ex-Conversational AI) | **$0.08/min** on paid plans; burst over concurrency $0.16; plans $0–$990/mo; free 15 min | Vendor says incl. LLM+STT+TTS; a 3rd-party says LLM & telephony extra → conflict | Agents support all Flash v2.5 / Turbo v2.5 languages (32 langs). **Hebrew in list: UNVERIFIED** (likely yes — Hebrew vendors resell ElevenLabs Hebrew voices) | (likely) | [P27][P28][P29] |
| **Vapi** | **$0.05/min platform** + STT, LLM, TTS, telephony at cost; all-in ~$0.12–0.40/min (3rd-party) | Orchestration only | Hebrew possible if chosen STT/TTS supports it (community thread) | (certain for $0.05; likely for all-in) | [P31][P32][P33] |
| **Retell AI** | ~$0.07–0.31/min PAYG depending on components; avg ~$0.23 (3rd-party) | Voice engine + LLM + telephony line items | Hebrew landing page exists but body copy inconsistent; community: non-English billed same as English | (likely) | [P34][P35][P33] |
| **OpenAI Realtime** (gpt-realtime family) | Audio $32/1M input, $64/1M output tokens; 1 token = 100ms user audio / 50ms assistant audio ⇒ ~$0.019/min listening, ~$0.077/min speaking ⇒ **~$0.10/min mixed** (computed, pre-caching). Mini: $10/$20 per 1M | Model only; needs SIP/Twilio + orchestration | Hebrew: developer reports of poor Hebrew performance; Soniox benchmark Hebrew WER 3.24% OpenAI vs 1.25% Soniox (competitor claim) | (likely) | [P36][P37][P38] |
| **Telnyx Voice AI** | $0.05/min engine (STT+TTS hosted) + LLM tokens + telephony | — | No Hebrew STT/TTS listed | (likely) | [P39] |
| **Twilio Voice** (DIY: ConversationRelay/media streams + own STT/TTS/LLM) | telephony per §3 + components | — | Depends on chosen STT/TTS | (guessing) | [P24] |

### Cheapest credible all-in Hebrew AI call (estimate)
| Stack | Formula | ≈ $/min | Tag |
|---|---|---|---|
| ElevenLabs Agents + Twilio IL-origin number | 0.08 + 0.0737 | **~$0.15** | (guessing — assumes ElevenLabs incl. LLM and Hebrew works) |
| Vapi + Deepgram/Azure STT + small LLM + ElevenLabs TTS + Twilio IL | 0.05 + ~0.01 + ~0.01 + ~0.04 + 0.0737 | ~$0.18 | (guessing) |
| OpenAI Realtime mini + Twilio IL | ~0.03 + 0.0737 + orchestration | ~$0.11–0.13 | (guessing — Hebrew quality risk) |
| Any stack with Twilio non-IL origin | + $0.1868 instead of 0.0737 | $0.27–0.35 | (guessing) |

**Budget numbers used:** base $0.15/min, worst $0.30/min. **No vendor has independently verified Hebrew quality — run a 2-week pilot with 50 real calls per stack** (guessing, recommended).

---

## 5. Backend & app tooling

| Item | Price | Tag | Source |
|---|---|---|---|
| Supabase Free | $0 (50k MAU auth) | (likely) | [P40] |
| Supabase Pro | **$25/mo** per org incl. $10 compute credit (= one Micro instance); extra project +$10 | (certain — Supabase billing docs) | [P40][P41] |
| Supabase Pro MAU | 100,000 included, then $0.00325/MAU (one source says 50k) | (likely) | [P40] |
| Supabase region | Data residency (EU region vs Israel) — UNVERIFIED; relevant for Amendment 13 transfers | — | — |
| Expo EAS Free | $0 | (certain) | [P42] |
| Expo EAS Starter | **$19/mo + usage**; $45 build credit; updates for 3k MAU | (certain — expo.dev/pricing as indexed) | [P42][P43] |
| Expo EAS Production | **$199/mo + usage** | (certain) | [P42] |
| EAS Update overage | $0.005/MAU (3rd-party) | (likely) | [P44] |
| Build concurrency | conflicting (Oct-2026 change reported) | UNVERIFIED | [P44] |

(guessing) Guests should RSVP via web link (no app install) → guest MAU never hits Expo/Supabase auth billing; only couples/planners are app MAU. Infra cost per event ≈ negligible (<₪3).

---

## Sources (all checked 2026-12-13)
- [P1] Meta — Pricing on the WhatsApp Business Platform — https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing — checked 2026-12-13 (snippet only; fetch blocked)
- [P2] Zoho — per-message pricing from 1 Jul 2025 — https://help.zoho.com/portal/en-gb/community/topic/whatsapp-pricing-changes-pay-per-message-starting-july-1-2025 — checked 2026-12-13
- [P3] Twilio — Changes to WhatsApp pricing July 2025 — https://support.twilio.com/hc/en-us/articles/30304057900699-Notice-Changes-to-WhatsApp-s-Pricing-July-2025 — checked 2026-12-13
- [P4] Alibaba Cloud — WhatsApp rate adjustments & service-message billing — https://www.alibabacloud.com/help/en/chatapp/whatsapp-message-rate-adjustments-and-service-conversation-message-billing — checked 2026-12-13
- [P5] Srugim — WhatsApp business messages to cost money from Oct 2026 — https://www.srugim.co.il/101011905 — checked 2026-12-13
- [P6] Israel Hayom tech — https://www.israelhayom.co.il/tech/apps/article/21489948 — checked 2026-12-13
- [P7] SleekFlow — WhatsApp business price tables — https://sleekflow.io/blog/whatsapp-business-price — checked 2026-12-13
- [P8] Invent — WhatsApp pricing Israel — https://www.useinvent.com/pt/whatsapp-pricing/israel — checked 2026-12-13
- [P9] Times of Israel blog — Israel Q2 2026 bot pricing reset — https://blogs.timesofisrael.com/israels-quiet-q2-2026-bot-pricing-reset/ — checked 2026-12-13
- [P10] Meta — Template categorization — https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-categorization — checked 2026-12-13
- [P11] WATI — template categories — https://support.wati.io/en/articles/11463498-understanding-whatsapp-template-message-categories — checked 2026-12-13
- [P12] Meta — Get opt-in for WhatsApp — https://developers.facebook.com/documentation/business-messaging/whatsapp/getting-opt-in — checked 2026-12-13
- [P13] Infobip — WhatsApp opt-in — https://www.infobip.com/docs/whatsapp/opt-in — checked 2026-12-13
- [P14] Twilio SMS pricing Israel — https://www.twilio.com/en-us/sms/pricing/il — checked 2026-12-13
- [P15] Close — telephony pricing Israel (Twilio list) — https://close.com/telephony-pricing/israel — checked 2026-12-13
- [P16] Plivo SMS pricing Israel — https://www.plivo.com/sms/pricing/il/ — checked 2026-12-13
- [P17] Telekom "Communication Services by Vonage" price list (Jan 2025) — https://developer.telekom.com/uploads/Magenta_Business_API_C_Paa_S_Pricelist_10_01_2025_a116316b5b.pdf — checked 2026-12-13
- [P18] sent.dm — Israel SMS pricing — https://sent.dm/en/resources/sms-pricing/israel-sms-pricing — checked 2026-12-13
- [P19] Responder SMS — https://www.responder.co.il/sms/ — checked 2026-12-13
- [P20] Sendy — SMS cost — https://sendy.co.il/blog/sms-cost — checked 2026-12-13
- [P21] Global SMS packages — https://www.globalsms.co.il/%D7%97%D7%91%D7%99%D7%9C%D7%95%D7%AA-sms.html — checked 2026-12-13
- [P22] Vibrate — SMS pricing Israel 2026 — https://www.vibrate.co.il/he/article/sms-pricing-israel-2026 — checked 2026-12-13
- [P23] sent.dm FAQ (Hebrew 70 chars) — https://www.sent.dm/resources/israel-sms-pricing — checked 2026-12-13
- [P24] Twilio Voice pricing Israel — https://www.twilio.com/en-us/voice/pricing/il — checked 2026-12-13
- [P25] GoHighLevel changelog — voice pricing updates 13 Oct 2026 — https://ideas.gohighlevel.com/changelog/voice-pricing-updates-effective-october-13-2026 ; Zadarma — https://zadarma.com/en/tariffs/calls/israel/ — checked 2026-12-13
- [P26] Plivo voice pricing Israel — https://www.plivo.com/voice/pricing/il/ — checked 2026-12-13
- [P27] ElevenLabs Agents pricing — https://elevenlabs.io/pricing/agents — checked 2026-12-13
- [P28] Stork — ElevenLabs Agents pricing 2026 — https://www.stork.ai/blog/elevenlabs-agents-pricing-2026 — checked 2026-12-13
- [P29] ElevenLabs — languages for Agents — https://help.elevenlabs.io/hc/en-us/articles/29298127196945 , https://elevenlabs.io/docs/models — checked 2026-12-13
- [P30] Bizportal FX month-end table — https://www.bizportal.co.il/forex/news/article/20050182 ; https://www.bizportal.co.il/forex/news/article/20050100 — checked 2026-12-13
- [P31] Vapi docs pricing — https://docs.vapi.ai/pricing — checked 2026-12-13
- [P32] Trillet / Activepieces — Vapi real per-minute — https://trillet.ai/blogs/vapi-pricing-per-minute , https://www.activepieces.com/blog/vapi-pricing-2026-the-real-cost-per-minute — checked 2026-12-13
- [P33] Vapi support — Hebrew agent thread — https://support.vapi.ai/t/26878072/inquiry-about-creating-a-hebrew-language-agent-using-vapi-ai — checked 2026-12-13
- [P34] Retell pricing — https://retellai.com/pricing ; eesel guide — https://www.eesel.ai/blog/retell-ai-pricing — checked 2026-12-13
- [P35] Retell community — non-English pricing; Retell Hebrew page — https://community.retellai.com/t/differential-pricing-for-non-english-languages/1112 , https://www.retellai.com/languages-ai/hebrew-ai — checked 2026-12-13
- [P36] OpenAI gpt-realtime model page / pricing — https://developers.openai.com/api/docs/models/gpt-realtime , https://openai.com/api/pricing/ — checked 2026-12-13
- [P37] OpenAI realtime costs guide — https://developers.openai.com/docs/guides/realtime-costs — checked 2026-12-13
- [P38] OpenAI community — Realtime Hebrew issues; Soniox Hebrew compare — https://community.openai.com/t/realtime-api-not-working-well-in-hebrew/1088205 , https://soniox.com/compare-stt/soniox-vs-openai/hebrew — checked 2026-12-13
- [P39] Telnyx Voice AI agents pricing — https://telnyx.com/pricing/voice-ai-agents — checked 2026-12-13
- [P40] Supabase pricing — https://supabase.com/pricing — checked 2026-12-13
- [P41] Supabase billing docs — https://supabase.com/docs/guides/platform/billing-on-supabase — checked 2026-12-13
- [P42] Expo pricing — https://expo.dev/pricing — checked 2026-12-13
- [P43] Expo billing plans docs — https://docs.expo.dev/billing/plans/ — checked 2026-12-13
- [P44] PricingSaaS Expo diffs / Toolradar — https://pricingsaas.com/companies/expo/diffs/2026W43 , https://toolradar.com/tools/expo/pricing — checked 2026-12-13
