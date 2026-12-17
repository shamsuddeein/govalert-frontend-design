# Frontend/config security hardening (audit 2026-12-17)

Scope of this change: `src/lib/api.ts`, `src/lib/adminApi.ts`, analytics,
`src/server.ts` headers, `vercel.json`, env ignore rules. It does not touch
`server/api.ts` / `server/rbac.ts`; the server-side items below still need
that work to land for the full fix.

## Done in frontend/config

- **Public tokens**: the server returns access-token JSON only and delivers
  the refresh token solely as an HttpOnly cookie. JS never receives, stores,
  or sends a refresh token: refresh/logout POST an empty body with
  `credentials: "include"` (every API fetch does). Access token is memory +
  tab-scoped `sessionStorage`, never `localStorage`. Legacy `localStorage`
  access is migrated once to session storage; legacy refresh is deleted
  without being replayed. A fresh tab attempts one cookie refresh
  (`restoreSession`, wired into the dashboard) when a prior login left the
  non-sensitive `ra_has_session` hint.
- **Admin tokens**: legacy `localStorage` admin tokens/profile are purged on
  module load and never replayed; admin refresh is cookie-only (empty body);
  login/MFA responses no longer expose `refresh` to callers and accept
  cookie-only (no JSON access) responses.
- **Admin MFA**: setup requires the current password, and replacing an
  existing authenticator also requires a current authenticator/recovery
  code (`current_code`); enable requires code + password. The security page
  collects/reuses `mfaPassword`/`mfaActionCode` for setup, replacement,
  enable, regenerate and disable, and clears them after use. Staff
  passwords must be 14+ characters with uppercase, lowercase, a number and
  a symbol (client validation mirrors the server rule).
- **Institution import**: no implicit import. The admin UI confirms, then
  sends `{source: "bundled", approve: true}`; caller-supplied items require
  an explicit `approve` boolean. `scripts/import-institutions.mjs` only
  validates locally unless `--approve` (or
  `INSTITUTIONS_IMPORT_APPROVE=true`) is given, then sends
  `{items, approve: true}`.
- **Audit log**: the legacy audit alias is deleted server-side; the frontend
  only calls the canonical content-audit endpoint (`getContentAudit`).
- **Unsubscribe**: GET is a confirmation step only and must not act (mail
  scanners/prefetch); the unsubscribe happens on explicit POST
  (`api.confirmUnsubscribe`). Analytics/headers treat `/unsubscribe` as
  sensitive.
- **Analytics**: GA, Vercel Analytics, Speed Insights and first-party
  collection do not run on `/admin`, `/dashboard`, `/sign-in`, `/login`,
  `/register`, `/forgot-password`, `/unsubscribe` or `/api`. Elsewhere,
  page views send scrubbed path/location only (no query/hash), GA automatic
  `page_view` is disabled (`send_page_view: false`), Vercel `beforeSend`
  cancels sensitive paths and strips query strings, first-party referrer is
  scrubbed to origin+path, UTM values are allow-listed, and event props drop
  token/secret/session fields and token-like values.
- **Reset token in URL**: the forgot-password page captures the token in
  memory and scrubs the query string from the address bar
  (`history.replaceState`). Trade-off: reloading that page loses the token;
  the user reopens the email link.
- **Headers**: `src/server.ts` now applies security headers to every
  response (API, SSR, sitemap, redirects, errors) via
  `src/lib/securityHeaders.ts`, instead of relying only on `vercel.json`
  (which mirrors the same values for platform/static responses). Sensitive
  paths get `Cache-Control: no-store`, `Referrer-Policy: no-referrer` and
  `X-Robots-Tag: noindex`. Handlers' stricter headers (media CSP) win.
- **CSP tightening**: added `script-src-attr 'none'`, `style-src-attr`,
  narrowed `media-src` to `'self' blob: data:`, added
  `upgrade-insecure-requests` (HTTPS only), `Cross-Origin-Opener-Policy:
  same-origin-allow-popups`, expanded `Permissions-Policy`, and set the
  deprecated `X-XSS-Protection` to `0`. The two first-party inline scripts
  we controlled were removed: theme init is now `/theme-init.js`, and the GA
  bootstrap inline script was replaced by a queued `gtag` stub in code.
- **Env hygiene**: `.gitignore`/`.dockerignore` ignore every env variant
  (`.env.*`, `.envrc`, `*.env`) except `.env.example`. Vite `envPrefix` is
  `VITE_` only; `NEXT_PUBLIC_*` is no longer exposed to the browser bundle,
  so public values must use `VITE_*` names (set `VITE_GA_MEASUREMENT_ID`,
  not the `NEXT_PUBLIC_` variant).

## CSP `unsafe-inline`: why it remains

`script-src`/`style-src` still contain `'unsafe-inline'`. Removing it from
static config would break the site: TanStack Start emits inline hydration
scripts whose contents vary per route, and React/Radix emit inline style
attributes. A safe removal needs per-request nonce plumbing through the SSR
renderer (nonce on every framework inline script/style, matching CSP header
generated in `src/server.ts` instead of static `vercel.json`), then a
report-only rollout (`Content-Security-Policy-Report-Only`) to catch
violations from Google sign-in, analytics and UI libraries before enforcing.
That is a separate, testable change; do not just delete `'unsafe-inline'`
from `vercel.json`.

## Server contracts this frontend now assumes

- Refresh tokens are HttpOnly-cookie only (public + admin), access JSON
  only, refresh endpoint accepts an empty body, logout revokes the cookie
  session. Cookies should be `HttpOnly; Secure; SameSite=Lax/Strict`,
  path-scoped, and rotate on refresh.
- Separate public/admin token audiences; block staff public login/refresh
  (audit P0) — frontend storage changes do not fix token interchange.
- MFA setup/enable require password (+ `current_code` on replacement);
  staff password policy is 14+ with a symbol.
- Institution import requires `{source: "bundled", approve: true}` or
  items with an explicit `approve` boolean.
- Legacy audit alias is deleted; only the canonical audit endpoint exists.
- Unsubscribe GET shows confirmation and does not act; POST performs it.
  The token should still be expiring/single-purpose.
- Google auth: the frontend only POSTs the ID token in the JSON body.
  The server must reject Google tokens passed as query parameters.
