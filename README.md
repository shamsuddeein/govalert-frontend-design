# RecruitmentAlert

RecruitmentAlert (recruitmentalert.com.ng) publishes verified Nigerian
government recruitment alerts. Every listing shows the official source and
the real closing date from the advert itself. If an advert gives no exact
closing date, the listing carries the advert's own wording — a calendar
date is never invented.

## How alerts are verified

Alerts are checked by hand against the official source: the agency's own
website or official recruitment portal. Blogs and aggregators are never
used as the source. An opening is published only when the official source
confirms it is real and current, with its positions and official
application link. Expired listings stay visible, marked closed.

## Monitoring — honest status

There is **no scheduled portal-monitoring worker yet**. Portal health
fields exist in the database, but a portal with no recorded check is shown
as "unknown / not checked yet" — never as online, and no uptime figure is
displayed without real check records. Admin statistics are computed from
real records only; where no data exists (for example visitor analytics,
which are not collected), the API returns null rather than an invented
number. Building a real checker that records HTTP results and timestamps
is a future phase.

Published alerts are broadcast to the Telegram channel
[@RecruitmentAlertch](https://t.me/RecruitmentAlertch). Broadcasts link to
the RecruitmentAlert job page; the official application link lives on that
page.

## Stack

- **App:** React 19 with TanStack Start / TanStack Router, Tailwind CSS v4,
  Radix UI, Lucide icons. Job, blog and agency detail pages and the main
  listings are server-rendered.
- **API:** a single handler in `server/api.ts`, served under `/api/v1`.
- **Database:** Turso (libSQL) via `@libsql/client` and Drizzle ORM
  (`db/schema.ts`).
- **Admin:** a staff-only console under `/admin` for alerts, agencies,
  portals, blog posts, users and broadcast messages.
- **Telegram:** `server/telegram.ts` (grammY) handles the bot webhook and
  channel broadcasts.
- **Hosting:** Vercel. Deploys are manual — `vercel.json` disables
  automatic git deployments, so pushing to GitHub does not deploy.

## Local development

Prerequisites: Node.js 20+ and npm.

```bash
npm install
npm run dev
```

The app expects these environment variables (set them in your shell or a
local `.env` file; never commit real values):

| Variable | Purpose |
| :--- | :--- |
| `TURSO_DATABASE_URL` | Turso (libSQL) database URL |
| `TURSO_AUTH_TOKEN` | Turso auth token |
| `JWT_SECRET` | Signing secret for auth tokens |
| `TELEGRAM_BOT_TOKEN` | Telegram bot token (broadcasts/webhook) |
| `TELEGRAM_CHANNEL_ID` | Telegram channel that receives broadcasts |
| `TELEGRAM_SECRET_TOKEN` | Optional webhook secret check |
| `VAPID_PUBLIC_KEY` | Optional; web push stays disabled without it |

## Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start the Vite development server |
| `npm run build` | Build for production |
| `npm run preview` | Preview the production build locally |
| `npm test` | Run the Vitest suite |
| `npm run lint` | Run ESLint |
| `npm run format` | Format with Prettier |
| `npm run db:push` | Push the Drizzle schema to the database |
| `npm run db:studio` | Open Drizzle Studio |
| `npm run db:migrate` | Run the SQLite-to-Turso migration script |
| `npm run bot` | Run the Telegram bot script |

## Contact

contact@recruitmentalert.com.ng
