# Phase 1 Architecture Decisions & Review Conditions

Recorded during Gate 1 on branch `feat/ops-phase1-platform-core` following the owner's Phase 1 approval and Muse's independent architectural review of Gate 0.

## 1. Confirmed Owner Decisions

1. **Media storage:** Build a provider-neutral `MediaStorageAdapter` preserving existing Turso `media_assets` compatibility initially. Cloudflare R2 remains a future option, not an immediate integration or expense.
2. **Email:** Keep Resend as the transactional/alert email provider.
3. **Analytics:** Keep first-party analytics, GA4, Google Search Console, and Vercel Analytics/Speed Insights separately labelled. Never combine incompatible metrics.
4. **Telegram:** Preserve the existing approved Admin broadcast workflow for `@RecruitmentAlertch`. Human confirmation remains required.
5. **Social publishing:** Drafts only for Facebook, LinkedIn, and other external social channels. Require human review and explicit approval before any external publishing.
6. **Featured jobs:** Remain free and editorial-only. No employer billing or paid ranking.
7. **Backups:** Use existing Turso backup/snapshot facilities under the current plan. Do not add paid providers or external storage destinations without approval.
8. **API access:** Draft-only by default. Future automation API keys must never have publication or approval permissions; human approval remains mandatory.

## 2. Mandatory Architectural Corrections (Muse Review)

### A. Media Integrity — Gate 2
- Use **exact media identifiers and verified ownership mappings** only.
- **Do not** implement unsafe wildcard or prefix deletion that could accidentally remove another asset.
- Inspect existing media-key formats and references before repairing orphaned-media cleanup.
- Refuse deletion whenever an asset is still referenced by any entity.

### B. Redirect Manager — Gate 4
- Redirects must remain **strictly internal** to RecruitmentAlert.
- Reject external destinations, including absolute external URLs (`http://`, `https://`) and protocol-relative URLs (`//...`).
- Validate path normalization and encoded-path edge cases (e.g. percent-encoding, backslashes, control characters) to prevent open redirects.
- Preserve required internal query-string behaviour (including WordPress `?s=` stripping).

### C. Staff Invitations — Gate 5
- The staff invitation workflow must **never** grant or invite someone directly as `super_admin`.
- Do **not** provide a `super_admin` option in the staff invitation UI or API.
- Preserve the existing owner-controlled Super Admin account and last-Super-Admin protections.
- Other staff roles must enforce least-privilege permissions, MFA/re-authentication on sensitive mutations, and full audit logging.

### D. Content Restoration — Gate 6
- Restoring an earlier content version must **re-run all current trust, verification, and publication gates**.
- A restore must **never** automatically reinstate an old `APPROVED` or `PUBLISHED` state.
- Restored content must be validated against current requirements: original source, original publication date, actual closing date, approved official domain, genuine logo, required cover, trust score (`>= 90`), duplicate checks, and expiry checks.
- Where approval is required, restored content must enter the normal review workflow again.
