# Publishing System Quality — permanent rules (2026-12-12)

1. **Logo**: genuine official logo from the organisation's site, central
   library `public/agencies/` + `src/lib/agencyLogos.ts`; initials only
   as flagged temporary fallback. See `docs/agency-logo-library.md`.
2. **Verification is evidence, not score**: public "verified" requires
   APPROVED + trust ≥90 + `is_verified` + `verified_at` + direct official
   source URL (`src/lib/verification.ts`, tests alongside). Pending/held/
   rejected listings are never public, including by direct ID link.
3. **Source**: exact announcement page required to publish; agency
   homepages and social/aggregator hosts are rejected; host must match
   the agency's registered official domains (FCC shared board allowed).
4. **Publishing gate**: APPROVED requires title, source, closing
   date/deadline, advert published date, description/intro. Duplicates
   (same source, or same agency + title) return 409 unless deliberately
   overridden. Drafts stay PENDING/HELD.
5. **Mobile admin**: collapsible sections, 44px targets, final-review
   checklist before publish; trust score defaults to 0, never 100;
   source URL is never auto-filled from a portal homepage.
6. **Telegram**: delivery recorded in `audit_logs`
   (TELEGRAM_BROADCAST_SENT/FAILED with message id); duplicate broadcast
   for the same alert is prevented unless `force_broadcast`. A preview
   or a score is never proof of delivery.
7. **Content audit**: `GET /api/v1/admin/content-audit` (staff) lists
   published-listing issues by risk: missing essentials/logo, homepage
   source, expired, unsupported verified claim, duplicate source.
