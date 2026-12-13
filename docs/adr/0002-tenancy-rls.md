# ADR 0002-tenancy-rls

Status: accepted (2026-12-13). See ARCHITECTURE.md table for decision and rationale; revisit triggers below.

- Revisit if: RLS query cost becomes a bottleneck >10k guests/workspace (profile has_cap; consider JWT claims)
