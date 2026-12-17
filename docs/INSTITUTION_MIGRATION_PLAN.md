# Institution Data Integrity & Safe Migration Plan

Date: 2026-12-17  
Scope: `data/institutions.json` (`4,344` seed records), `src/lib/institutions.ts`, `server/api.ts`, and `institutions` table.

## 1. Root-Cause Forensic Summary

Running read-only analysis against all `4,344` records in `data/institutions.json` confirmed three exact root causes:

### A. 203 Base Slug Collision Keys (973 Records Affected)
- **Cause:** `institutionSlug(name, state)` in `src/lib/institutions.ts` accepted `state` as a parameter but ignored it, returning only the slugified `name`.
- **Impact:** In `data/institutions.json`, every record already carries a unique pre-computed `slug` (0 duplicate `slug` values in the JSON seed). However, any slugless import into `POST /api/v1/admin/institutions/import` fell back to `institutionSlug(x.name, x.state)` and executed `ON CONFLICT(slug) DO UPDATE`, causing same-name state ministries (e.g. `Ministry of Health`, `Bureau of Public Procurement`, `State Universal Basic Education Board`) in different states to overwrite one another.
- **Residual Cross-Category Collisions (2 Pairs):** Even after appending normalized `state`, 2 legitimate cross-category pairs share `(name, state)`:
  1. `Kano State Polytechnic` (Kano) — present under `polytechnic-monotechnic` and `college-of-education`.
  2. `Federal School of Dental Technology and Therapy` (Enugu) — present under `polytechnic-monotechnic` and `nursing-health-technology`.

### B. 33-Record Tier Discrepancy (`B: 3,947 vs 3,914`, `C: 106 vs 139`)
- **Cause:** In `src/lib/institutions.ts`, `publishingTier()` checked `x.category === "research-specialist"` in the scope condition, then omitted `"research-specialist"` from the Tier B category allowlist. As a result, `33` verified `research-specialist` records without `official_website` were downgraded to Tier C at runtime even though their stored tier was Tier B.
- **Fix:** Added `"research-specialist"` to `TIER_B_VERIFIED_CATEGORIES`. All `4,344` records now reconcile with **0 mismatches** (`A = 291`, `B = 3,947`, `C = 106`).

### C. State Name Variants
- `data/institutions.json` contains `"Federal Capital Territory"` (77), `"FCT"` (27), `"FCT Abuja"` (5), and `null` (311).
- `normalizeStateKey()` unifies FCT variants for slug generation, deduplication, and SQL/API filtering without mutating existing display labels.

## 2. Non-Destructive Preservation & Migration Strategy

1. **Preserve all existing public URLs and slugs:** Do NOT bulk-rename existing `slug` values already stored in production Turso or `data/institutions.json`.
2. **State-aware slug generation for all new / slugless records:** `institutionSlug(name, state, category?)` now appends the normalized state slug when not already present in the name slug, and supports category disambiguation when needed.
3. **Safe collision-aware upsert in `POST /api/v1/admin/institutions/import`:**
   - Before writing a row, the importer inspects any existing row with the same `slug`.
   - If the existing row has a **different normalized `state`** or **different `category`**, the importer **NEVER overwrites** it. Instead, it computes a disambiguated slug (`institutionSlug(name, state, category)` or numeric suffix) so both legitimate institutions are preserved.
   - Records are **never automatically merged or deleted**.
4. **Move DDL, seed, and legacy tombstones out of public GET:**
   - `GET /api/v1/institutions` is now strictly **read-only** with SQL `WHERE` / `LIMIT` / `OFFSET` pagination.
   - Table initialization, legacy slug tombstones, and initial seed population run once via the idempotent startup migration marker in `content_migrations`, never per-request on public `GET`.

## 3. Production Verification Steps (Owner-Approved Deployment)

Before deploying to production:
1. Run `SELECT COUNT(*) FROM institutions;` on Turso and record the baseline count.
2. Run a dry-run audit using `node scripts/import-institutions.mjs data/institutions.json` (without `INSTITUTIONS_IMPORT_URL`) to verify collision counts and validation status locally.
3. Deploy the code change; verify `/api/v1/institutions?page=1&page_size=25` returns `200`, paginated rows, and `tier_counts: { A: 291, B: 3947, C: 106 }` with zero DB writes on GET.
4. Confirm existing `/institutions` and `/agencies/<slug>` links remain unchanged.
