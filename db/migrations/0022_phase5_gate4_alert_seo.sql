-- Migration 0022: Phase 5 Gate 4 — Additive DB-first Job SEO Columns
-- Additive, non-destructive, and safe to execute repeatedly via executeMultiple().
--
-- `alerts.seo_title` and `alerts.seo_description` are added idempotently via
-- `server/schema-migrations.ts` (`reconcileAdditiveSchemaColumns`), because
-- SQLite lacks `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`.
SELECT 1;
