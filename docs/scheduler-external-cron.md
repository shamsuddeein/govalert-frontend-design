# Scheduler external cron runbook

Problem found 24 Dec 2026: admin scheduled tasks show intervals such as
Every 15m, but the only automatic caller was Vercel cron in `vercel.json`,
once daily at 06:00 UTC (07:00 WAT). Intervals only run when the tick
endpoint is called, so due jobs waited for the daily tick or a manual
"Run Due & Queued".

## Endpoint contract (already implemented)

- `GET` or `POST https://www.recruitmentalert.com.ng/api/v1/internal/cron/tick`
- Header: `Authorization: Bearer <CRON_SECRET>`
- `CRON_SECRET` must be at least 16 characters in Vercel Production env,
  otherwise the endpoint returns 503 `CRON_SECRET_NOT_CONFIGURED`.
- Wrong or missing bearer token returns 401 and is audit-logged as
  `CRON_TICK_DENIED`.
- Each accepted tick runs due schedules plus queued jobs through the
  lease-locked worker (max 25 jobs per tick, default 20), so overlapping
  ticks cannot double-run a job. Every accepted tick is audit-logged as
  `CRON_TICK_EXECUTED`.
- Admin Operations shows last cron tick time, ticks in the last 24 hours,
  and an overdue warning when the last tick is older than 20 minutes.
  That banner is the verification surface: external cron counts as working
  only when it shows "Scheduler ticking" with a recent tick.

## Owner setup (secret never enters chat)

1. Generate a long random secret in a password manager.
2. Vercel project `govalert` → Settings → Environment Variables → add
   `CRON_SECRET` for Production with that value. Redeploy production so
   the function picks it up.
3. In the external cron service (for example cron-job.org), create a job:
   - URL: `https://www.recruitmentalert.com.ng/api/v1/internal/cron/tick`
   - Schedule: every 15 minutes
   - Method: POST (GET also works)
   - Header: `Authorization: Bearer <same secret, pasted only there>`
   - Timeout: at least 120 seconds; a tick can process up to 25 jobs.
4. Wait for the first run, then open Admin → Operations. Confirm the
   banner reads "Scheduler ticking", last tick is minutes old, and ticks
   in last 24 hours grows by about 4 per hour (about 96 per day).
5. Keep the daily Vercel cron in `vercel.json` as a backstop. It uses the
   same endpoint and secret; Vercel sends the bearer header automatically
   when `CRON_SECRET` is set.

## Failure reading

- Banner overdue + ticks/24h stuck at 1: external cron is not reaching
  the endpoint or is being rejected. Check the cron service run history
  for HTTP status: 401 means secret mismatch, 503 means `CRON_SECRET`
  missing or under 16 characters in Production, timeouts mean raise the
  cron service timeout before changing code.
- Denied ticks appear in Admin Audit as `CRON_TICK_DENIED` with the code,
  never the secret value.
- Rotating the secret: update Vercel Production and the cron service
  header to the new value, redeploy, then verify the banner again.
