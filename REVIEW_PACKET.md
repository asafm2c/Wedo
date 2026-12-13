# Review packet (for an external reviewer — no secrets, no personal data)
No ChatGPT or other cross-model tool was available in this session; this file is for manual hand-off.

Please critique: (1) Postgres-as-queue with lease expiry vs a dedicated queue at ≤ 1k weddings/month; (2) RLS capability model (`has_cap` SECURITY DEFINER per row — performance at 1k+ guests); (3) household-as-RSVP-unit model; (4) exactly-once gap between provider-accept and DB commit; (5) WhatsApp opt-in when the couple, not the business, collects consent; (6) whether an AI voice follow-up is legally viable in Israel without prior consent; (7) the "flat price + automated last mile" positioning vs per-record incumbents; (8) missing edge cases.
Context files: ARCHITECTURE.md, SECURITY.md, TESTING.md, packages/database/migrations/*.sql, docs/PRODUCT_STRATEGY.md.
Decisions log: (empty — no review received yet).
