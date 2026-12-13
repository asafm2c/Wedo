# ADR 0003-postgres-queue

Status: accepted (2026-12-13). See ARCHITECTURE.md table for decision and rationale; revisit triggers below.

- Revisit if: sustained >50 jobs/sec or need for multi-step workflows (Temporal / pg-boss)
