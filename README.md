# RecruitmentAlert

**Your Gateway to Nigerian Government Job Opportunities.**

[recruitmentalert.com.ng](https://recruitmentalert.com.ng) is a destination for
Nigerian government recruitment: current verified openings, an agency
directory, official-portal guidance, and plain-English guides — built to be
bookmarked and returned to, not just checked when a vacancy is trending.

Every published listing shows its **official source** and the **real closing
date from the advert itself**. If an advert gives no exact closing date, the
listing carries the advert's own wording — a calendar date is never invented,
and a deadline is never calculated from the date we republished it.

## What the site does

- **Verified job listings** — federal, state, hospital, university,
  paramilitary, commission, judiciary and other public-sector openings, each
  rewritten for the reader: short title, who can apply, positions, how to
  apply, what to submit, and the deadline. Facts are preserved exactly;
  extracted advert text is never pasted as a wall.
- **Search and filters** — tokenised search across title, agency, category,
  state and positions, with real facet counts for category, state, agency and
  status (Open / Likely Official / Closed). Closing-soon listings surface
  first on the homepage.
- **Agency directory** — agency status pages (e.g. `/agencies/nnpc`) with
  genuine official logos, official domains, and current openings per agency.
- **Verification pages** — each listing has a public verification report
  showing the evidence behind its trust label.
- **Guides (blog)** — scam-prevention and how-to-apply guides, written for
  job seekers, not copied from aggregators.
- **User accounts** — register/sign in (email + password, or Google), save
  jobs, and manage a profile from the dashboard.
- **Alerts** — when a job is first published, it is broadcast to Telegram
  [@RecruitmentAlertch](https://t.me/RecruitmentAlertch), added to every
  registered user's dashboard Notifications tab, and emailed to keyword
  subscribers whose keyword matches (the homepage "all openings" capture
  matches every job). Each channel is deduplicated per job. Email sends
  through Resend when `RESEND_API_KEY` is set; without it, deliveries are
  queued in `email_deliveries` and can be sent later with
  `POST /api/v1/admin/notifications/retry-email` — never reported sent
  before a provider accepts them.
- **PWA** — installable, with offline fallback page and web-push plumbing
  (push stays disabled without VAPID keys).

Expired listings stay visible, clearly marked **closed**, with no Apply
button — they are history and evidence, not bait.

## How alerts are verified

Truth over process marketing: the site shows the official source and the
real closing date instead of selling a verification badge.

- Alerts are checked against the **official source** — the agency's own
  website or official recruitment portal. Blogs and aggregators are never
  used as the source, and a homepage or search-results URL is not accepted
  as a source; the exact announcement URL is required.
- **Verified** means evidence, not a score alone: approved + verified flag +
  verification timestamp + exact official source URL on an agency-registered
  domain + trust score ≥ 90. Scores 70–89 are labelled **Likely official**.
  Pending/held listings are never public.
- Publishing is gated in code: title, source URL, advert date, closing date
  (or the advert's own deadline wording), and description are required;
  duplicates are rejected; Telegram broadcasts are de-duplicated.
- Agency logos come from a central library of genuine official logos,
  checked against the official site — never random web branding, and never
  generic initials when an official logo is available.
  See [`docs/publishing-quality.md`](docs/publishing-quality.md) and
  [`docs/agency-logo-library.md`](docs/agency-logo-library.md).

### Monitoring — honest status

There is **no scheduled portal-monitoring worker yet**. Portal health fields
exist in the database, but a portal with no recorded check is shown as
"unknown / not checked yet" — never as online, and no uptime figure is
displayed without real check records. Admin statistics are computed from
real records only; where no data exists, the API returns null rather than an
invented number.

## Stack

- **App:** React 19 + TanStack Start / TanStack Router (SSR), Vite 8,
  Tailwind CSS v4, Radix UI primitives, Lucide icons. Homepage, listings,
  job/blog/agency detail pages are server-rendered for search.
- **API:** a single handler in `server/api.ts`, served under `/api/v1`
  (public) and `/api/v1/admin/*` (staff-only, re-checked against the database
  on every request). Custom HS256 JWT auth (24h access / 14d refresh),
  Django-compatible PBKDF2 password hashes, Google ID-token sign-in with
  audience/issuer/expiry/`email_verified` checks, and rate limits on login,
  registration and subscriptions.
- **Database:** Turso (libSQL) via `@libsql/client` + Drizzle ORM
  (`db/schema.ts`), plus legacy runtime tables carried from the earlier
  Django database (`auth_user`, `web_users`, saved jobs, notifications).
- **Admin:** staff console under `/admin` — alert queue/editor with live
  preview and publishing gate, agencies, blog CMS, users, broadcast.
  Posting a job needs no code change or deploy.
- **Telegram:** `server/telegram.ts` (grammY) — bot webhook
  (`/start`, `/latest`, `/agencies`, `/verify <url>`) and channel broadcasts.
  The webhook fails closed: no secret token configured, no webhook.
- **Hosting:** Vercel (Node 22 via Nitro). **Deploys are manual** —
  `vercel.json` sets `git.deploymentEnabled: false`, so pushing to GitHub
  does not deploy. Security headers (CSP, HSTS, frame denial, etc.) are set
  in `vercel.json`.

## Project structure

```
src/routes/     Public pages, dashboard, and /admin console (file-based routing)
src/lib/        API clients, verification logic, registries (logos/covers), tests
src/components/ Shared UI (layout, SEO/JSON-LD, agency logos, shadcn primitives)
server/         api.ts (REST API), telegram.ts (bot), sitemap.ts, content-system.ts
db/             Drizzle schema + libSQL client
public/         Agency logos, blog/job covers, PWA manifest + service worker
scripts/        Bot runner, SQLite→Turso migration, admin smoke test
docs/           Publishing quality, agency logo library, NDPC compliance
```

## Local development

Prerequisites: Node.js 20+ and npm.

```bash
npm install
cp .env.example .env   # fill in your own values; never commit real secrets
npm run dev
```

For local work you can point `TURSO_DATABASE_URL` at a local file
(`file:./users.db`) instead of a remote Turso database.

### Environment variables

| Variable | Required | Purpose |
| :--- | :--- | :--- |
| `TURSO_DATABASE_URL` | Yes | Turso (libSQL) database URL, or `file:` path locally |
| `TURSO_AUTH_TOKEN` | Remote DB | Turso auth token |
| `JWT_SECRET` | Yes | Auth token signing secret, minimum 32 characters |
| `GOOGLE_CLIENT_ID` | Google sign-in | Public OAuth client ID (server-side audience check) |
| `VITE_GOOGLE_CLIENT_ID` | Google sign-in | Same client ID, exposed to the frontend |
| `TELEGRAM_BOT_TOKEN` | Broadcasts/bot | Bot token from @BotFather |
| `TELEGRAM_CHANNEL_ID` | Broadcasts | Channel that receives alert broadcasts |
| `TELEGRAM_SECRET_TOKEN` | Webhook | Webhook secret; the webhook is rejected without it |
| `RESEND_API_KEY` | Email alerts | Resend API key; without it job-alert emails queue for retry |
| `EMAIL_FROM` | Optional | Sender, default `RecruitmentAlert <alerts@recruitmentalert.com.ng>` (domain must be verified in Resend) |
| `EMAIL_REPLY_TO` | Optional | Reply-to, default `contact@recruitmentalert.com.ng` |
| `VAPID_PUBLIC_KEY` | Optional | Web push stays disabled without it |

See [`.env.example`](.env.example) for the template. Real values live only in
the hosting provider's environment settings — never in git, chat, or docs.

## Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start the Vite development server |
| `npm run build` | Build for production |
| `npm run preview` | Preview the production build locally |
| `npm test` | Run the Vitest suite (verification, filters, dates, validation, Telegram Markdown, API mapping) |
| `npm run lint` | Run ESLint |
| `npm run format` | Format with Prettier |
| `npm run db:push` | Push the Drizzle schema to the database |
| `npm run db:studio` | Open Drizzle Studio |
| `npm run db:migrate` | Run the SQLite-to-Turso migration script |
| `npm run bot` | Run the Telegram bot (polling) |

## Deployment

1. Merge to `main` with tests green (`npm test` and `npm run build`).
2. Deploy manually to Vercel production — a push alone changes nothing live.
3. Verify the live site after deploy: homepage counts, `/jobs` search and
   filters, one job page, and `/api/v1/jobs` totals.

## Rules that keep the site trustworthy

- Never publish without the original source, original publication date, and
  actual closing date (or the advert's own deadline wording).
- Never invent dates, salaries, positions, or verification claims.
- Closed jobs show "Applications closed" and no Apply button.
- Telegram links to our job page, never straight to the official portal.
- RecruitmentAlert never charges job seekers and never asks for money in
  private messages. Any "agent" asking for payment is a scam.

## Contact

contact@recruitmentalert.com.ng · Telegram:
[@RecruitmentAlertch](https://t.me/RecruitmentAlertch)
