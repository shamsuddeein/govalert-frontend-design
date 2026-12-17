# Production Secret Rotation & Verification Runbook

This runbook covers owner-executed secret rotation for RecruitmentAlert production infrastructure (Turso + Vercel). Never commit or paste real secret values into Git, terminals recorded in logs, or chat transcripts.

## 1. Rotate Exposed Historical Turso Token (P0 — Owner Action Required)

Git history commits `ce075e2` and `4556450` (2026-09-07) previously contained hardcoded Turso credentials in `db/index.ts` and `scripts/migrate-to-turso-full.ts` (removed from HEAD in `7726d18` and `18a5fb9`). Even though HEAD is clean, anyone with repository history access can read old commits.

### Zero-downtime rotation steps
1. **Verify current Turso tokens** (in your private terminal):
   ```bash
   turso db tokens invalidate <db-name>   # ONLY after Step 2-4!
   ```
   First mint a brand-new token:
   ```bash
   turso db tokens create <db-name>
   ```
2. **Update Vercel Production & Preview environment variables:**
   - Open Vercel Project → **Settings → Environment Variables**.
   - Replace `TURSO_AUTH_TOKEN` with the newly minted token.
3. **Redeploy production** in Vercel and verify live health:
   - Open `https://www.recruitmentalert.com.ng/api/v1/jobs/` and confirm `200 OK`.
   - Open `https://www.recruitmentalert.com.ng/admin/login` and verify owner sign-in works.
4. **Invalidate old Turso tokens:**
   - Run `turso db tokens invalidate <db-name>` (note: this invalidates ALL previous tokens, so if you prefer single-token revocation, create a new group token or rotate after confirming the new token works, or re-mint and update Vercel immediately if Turso invalidates all group tokens).
   - Confirm the old historical token from `ce075e2` returns `401 Unauthorized` when tested privately.

## 2. Verify / Rotate Production `JWT_SECRET` (P0 — Owner Action Required)

`server/auth-security.ts` now **fails closed** if `JWT_SECRET` is missing, shorter than 32 characters, matches `.env.example` (`replace-with-a-long-random-secret`), or has low entropy.

### Rotation steps
1. Generate a 64-character hex secret locally:
   ```bash
   openssl rand -hex 32
   ```
2. Update `JWT_SECRET` in Vercel → **Settings → Environment Variables** (Production & Preview).
3. Redeploy production.
4. **Expected impact:** All existing sessions (including admin sessions) are immediately invalidated and must sign in again. If any staff member has MFA enabled, their encrypted TOTP secret uses `JWT_SECRET` as its wrapping key — **temporarily disable MFA before rotating `JWT_SECRET`, or re-enroll MFA after rotating** (or use a dedicated `MFA_ENCRYPTION_KEY` once provisioned).

## 3. Secondary Secrets Checklist

- `TELEGRAM_BOT_TOKEN` & `TELEGRAM_SECRET_TOKEN`: rotate via `@BotFather` (`/revoke`) and re-register webhook with `secret_token` if ever exposed.
- `RESEND_API_KEY`: rotate in Resend dashboard if ever exposed.
- `GA_PROPERTY_ID` & `GA_SERVICE_ACCOUNT_JSON`: optional, read-only GA4 Data API viewer service account if you want GA4 metrics inside `/admin/analytics`.
- **Owner MFA enrollment:** After deploying Phase A, sign into `/admin/security`, click **Set up Authenticator App**, scan the QR/secret in Google Authenticator / Authy / 1Password, save the 10 single-use recovery codes offline, and confirm with a 6-digit code.
