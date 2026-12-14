# Data Protection & Incident Response — RecruitmentAlert

**RecruitmentAlert.com.ng**

> Status note (14 December 2026): this document describes current practice
> honestly. RecruitmentAlert is **not** registered with the Nigeria Data
> Protection Commission (NDPC), and no registration is claimed. There is no
> automated crawler or scheduled portal-monitoring worker today: alerts are
> checked by hand against official sources. There is no Celery (this is a
> Node.js/TypeScript project), no Sentry pipeline, and no automated
> retention job yet. Items below marked "planned" are not yet in place.

## Personal data held

- Account details: full name, email address, optional phone number, optional Google sign-in ID, and PBKDF2-hashed passwords.
- Saved job bookmarks, keyword-alert subscriptions, and in-app notifications (keyword alert emails are sent via Resend when `RESEND_API_KEY` is configured, and every email includes a signed one-click unsubscribe link).
- Telegram user IDs for bot subscribers.
- Web-push subscriptions, where a user enables them.
- No payment or financial data (the service is free).

Infrastructure sub-processors: Vercel (hosting and serverless API), Turso / libSQL (database), Resend (transactional alert emails), Google Identity Services (optional Google sign-in), and Telegram (optional bot/channel).

Contact for data questions: contact@recruitmentalert.com.ng. Data-subject
access and erasure requests are handled manually on request.

## Safeguards in place

- TLS for all traffic; database access over an authenticated connection.
- Passwords hashed with PBKDF2-SHA256; admin JWT secret required from the
  environment (the API fails closed without it); server-side token revocation
  on logout and password change; per-IP and per-account login throttling.
- Data minimisation: only the fields above are collected.

Planned, not yet implemented: NDPC registration assessment, a named DPO,
automated retention enforcement, error telemetry with PII scrubbing.

## Incident response (target procedure)

1. **Contain**: revoke database/API tokens, rotate secrets, take affected
   endpoints offline if needed.
2. **Assess**: determine what data was involved and who is affected.
3. **Notify**: where a breach risks data subjects' rights, notify the NDPC
   (info@ndpc.gov.ng) within 72 hours of awareness, per NDPA 2023 s.40,
   and inform affected users via the website and Telegram channel.
4. **Record**: log the incident, impact, notifications and resolution.

## Incident register

| Incident ID | Detected | Nature | Records affected | Risk | NDPC notified | Resolved |
|---|---|---|---|---|---|---|
| — | — | No incidents recorded to date | — | — | — | — |
