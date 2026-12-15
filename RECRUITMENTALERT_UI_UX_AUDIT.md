# RecruitmentAlert — Deep UI/UX Audit Report

- **Product:** RecruitmentAlert (`https://www.recruitmentalert.com.ng/`)
- **Repository Audited:** `govalert-frontend-design` (branch `main`, commit `21007c7`)
- **Audit Scope:** Phases 1–12 (Product Objectives, Route Reconnaissance, Visual Design, Page-by-Page UX, 8-Viewport Responsive Audit, Functional & Interactive UX, WCAG 2.2 AA Accessibility, Content Design & Trust, Performance-Related UI, Design System & Components, Competitive Benchmarking, Prioritised Roadmap)
- **Audit Mode:** Strictly read-only, non-destructive inspection. **Zero source files, configurations, dependencies, database rows, or commits were modified.**
- **Audit Evidence Sources:** Live Chrome DevTools inspection across 26 public routes and 8 viewports (`320px`–`1920px`), Performance API cold-reload telemetry, live DOM/computed-style/focus-order inspection, plus full source-code review across all 34 route files, 60 component files, `src/styles.css`, `src/lib/*`, and `public/*`.
- **Browser Session Recordings (Evidence Artifacts):**
  - `C:/Users/Deen/.gemini/antigravity/brain/ea373e9a-1b66-435c-b35c-416b997f0529/recording.mp4`
  - `C:/Users/Deen/.gemini/antigravity/brain/ea373e9a-1b66-435c-b35c-416b997f0529/recording_2.mp4`
  - `C:/Users/Deen/.gemini/antigravity/brain/ea373e9a-1b66-435c-b35c-416b997f0529/recording_3.mp4`

---

## 1. Executive Summary

### Honest Overall Assessment
RecruitmentAlert already has a **strong architectural and editorial foundation** that immediately separates it from typical ad-cluttered Nigerian job blogs. Across 26 live public routes tested in Chrome, the site delivered **zero JavaScript runtime errors, zero failed network requests, zero CSP violations, zero broken images (`65/65` agencies rendered real logos), zero horizontal page overflow across all 8 viewports (`320px`–`1920px`), clean SSR hydration (`CLS = 0`), and real HTTP `404` status handling**. Its calm white-and-emerald aesthetic, restraint from pop-ups and stock imagery, Lagos-timezone closing logic, and honest treatment of closed/paper-only recruitments are major assets worth preserving.

However, **the current interface is not yet at full production quality for its primary audience** — Nigerian job seekers predominantly browsing on budget Android/iOS mobile devices and metered mobile connections, navigating a high-scam recruitment ecosystem. Deep live testing and code inspection uncovered **39 confirmed issues** (**8 Critical, 12 High, 12 Medium, 7 Low**), concentrated in five risk clusters:

### What Works Well
- **Technical stability & SSR:** Clean TanStack Start SSR on public routes, zero runtime errors, working Google Sign-In GSI integration, zero broken images, and zero page-level horizontal overflow from `320px` to `1920px`.
- **Editorial restraint:** Clean, scannable prose on blog articles (`680px` measure, `17px/1.7`), quiet surfaces, clear `Closed` status treatment on job detail pages (`Applications closed` disabled CTA), and strong primary text contrast in both light (`8.07:1` CTA) and dark (`16.2:1` body) themes.
- **Thoughtful domain primitives:** Self-hosted official agency crests (`65/65` live coverage), `OfficialSourceLink` rendering explicit `"NO DIRECT LINK"` states instead of dead links, live `aria-live="polite"` password validation on `/register`, and a well-engineered `AccessibleModal`.

### What Does Not Work & Highest Risks
1. **Broken Navigation on Tablet & Small Mobile (`CRIT-01`, `CRIT-02`):** At `768×1024` (iPad portrait), the desktop top bar activates too early and causes `"Switch to dark theme"`, `"Blog"`, and `"Sign In"` to physically collide (`13px` and `2px` overlaps) on **every public page**. On mobile (`320×568` and `375×667`), the sticky hamburger drawer (`650px` tall, `overflow-y: visible`) clips `FAQ`, `Privacy Policy`, and `Terms of Service` permanently off-screen.
2. **Broken Search Recovery & Dead-End Discovery (`CRIT-03`, `HIGH-01`, `HIGH-11`):** On `/search`, clicking `Clear Filters` while a debounced fetch is in flight triggers a `fetchSeq` race condition that overwrites the cleared list with stale results; clicking `Clear Filters` again is a complete no-op, stranding the user. On the homepage, **all 7 hero agency quick-tags (`NNPC`, `Customs`, `EFCC`, `Police`, `CBN`, `NRS`, `Immigration`) return 0 results** below the fold with zero above-the-fold feedback, while `"All categories"` hides 10 of 12 open jobs and duplicates `ADSPHCDA`.
3. **Severe Mobile Data Bloat (`CRIT-04`):** A single unoptimized agency logo (`/api/v1/media/logo/adsphcda`) is **`1,677.61 KB` (`1.68 MB`, `2366×1928 px`)** rendered in a **`47×38 px`** box — **81.4% of the entire `2.01 MB` cold homepage load** — causing blank-logo paint delays and burning Nigerian mobile users' data on `/`, `/jobs`, and `/agencies`.
4. **Trust, Verification & Anti-Scam Contradictions (`CRIT-08`, `HIGH-05`, `HIGH-06`, `HIGH-12`):** `/verification` promises scam-spotting tips (zero present) and claims every alert links to its verification page (zero links exist; `/verification/$jobId` is 100% orphaned). `/agencies/uduth` renders a `CLOSED` job under `<h2>Active Recruitments</h2>` right below `"No verified UDUTH opening is currently listed"`. The anti-scam NNPC article warns users to immediately close any `forms.gle` link while live federal university listing FUHSO (`0037-GA`) directs applicants to `forms.gle`. Meanwhile, `SeoHead.tsx` emits SVG `/api/v1/media/*` URLs into `og:image`, breaking WhatsApp/Telegram/X link previews.
5. **Major WCAG 2.1/2.2 AA Accessibility Barriers (`CRIT-05`, `CRIT-06`, `CRIT-07`, `HIGH-07`, `HIGH-09`):** `16×16 px` password visibility button with 100% invisible keyboard focus (`focus:outline-none`), closed job cards dropping to `~2.62:1` contrast via `opacity-65`, unassociated `/search` labels and unlabeled homepage inputs, 0% `autoComplete` on public forms, missing `<header>` landmark, invalid `<dl>` child order, skipped `H1 → H3` headings, zero `prefers-reduced-motion` support, and `11–76` sub-`24px` touch targets per page at `375×667`.

---

## 2. Audit Coverage

### 2.1 Complete Route Inventory & Inspection Status

The repository contains **34 route files** under `src/routes/`. Live `sitemap.xml` exposes **100 URLs** (`13` static, `13` job details `0032-GA`–`0044-GA`, `65` agencies, `9` blog articles, `0` `/verification/*`). Live `robots.txt` allows `/` and disallows `/admin`, `/dashboard`, `/sign-in`, `/register`, `/forgot-password` (omitting `/login`).

| # | Route / URL | Source File | Inspected Live (Chrome) | Inspected in Source | Live HTTP / Final State |
|---|---|---|:---:|:---:|---|
| 1 | `/` (Homepage) | `src/routes/index.tsx` | Yes (Light + Dark + 8 VPs) | Yes | `200 OK` |
| 2 | `/jobs` | `src/routes/jobs.index.tsx` | Yes (8 VPs + Filters/Sort/Pag.) | Yes | `200 OK` |
| 3 | `/jobs/unizik-awka-recruitment-2026-0038-ga` (Open Job) | `src/routes/jobs.$jobId.tsx` | Yes (8 VPs + Save/Copy) | Yes | `200 OK` |
| 4 | `/jobs/uduth-sokoto-recruitment-2026-0034-ga` (Closed Job) | `src/routes/jobs.$jobId.tsx` | Yes (Desktop) | Yes | `200 OK` |
| 5 | `/agencies` | `src/routes/agencies.index.tsx` | Yes (8 VPs + Search/Filter/65 logos) | Yes | `200 OK` |
| 6 | `/agencies/uduth` (Agency w/ Closed Job) | `src/routes/agencies.$agencyShort.tsx` | Yes (8 VPs) | Yes | `200 OK` |
| 7 | `/agencies/ncs` (Agency w/ 0 Jobs) | `src/routes/agencies.$agencyShort.tsx` | Yes (Desktop) | Yes | `200 OK` |
| 8 | `/blog` | `src/routes/blog.index.tsx` | Yes (8 VPs + 3 Category Tabs) | Yes | `200 OK` |
| 9 | `/blog/how-to-spot-a-fake-nnpc-recruitment` | `src/routes/blog.$slug.tsx` | Yes (Desktop + 5 spot VPs) | Yes | `200 OK` |
| 10 | `/blog/official-gov-ng-recruitment-portals-the-verified-list-for-2026` | `src/routes/blog.$slug.tsx` | Yes (Desktop spot-check) | Yes | `200 OK` |
| 11 | `/blog/not-recruiting-these-agencies-say-they-have-no-open-recruitment-do-not-pay-anyone` | `src/routes/blog.$slug.tsx` | Yes (Desktop spot-check) | Yes | `200 OK` |
| 12 | `/search` | `src/routes/search.tsx` | Yes (8 VPs + Search/Reset/Filters) | Yes | `200 OK` (→ `/search?q=`) |
| 13 | `/verification` | `src/routes/verification.index.tsx` | Yes (Desktop) | Yes | `200 OK` |
| 14 | `/verification/0038-GA` | `src/routes/verification.$jobId.tsx` | Yes (Desktop) | Yes | `200 OK` |
| 15 | `/telegram` | `src/routes/telegram.tsx` | Yes (Desktop) | Yes | `200 OK` |
| 16 | `/faq` | `src/routes/faq.tsx` | Yes (Desktop + Accordion) | Yes | `200 OK` |
| 17 | `/about` | `src/routes/about.tsx` | Yes (Desktop) | Yes | `200 OK` |
| 18 | `/contact` | `src/routes/contact.tsx` | Yes (Desktop + 5 spot VPs) | Yes | `200 OK` |
| 19 | `/shamsuddeen` | `src/routes/shamsuddeen.tsx` | Yes (Desktop) | Yes | `200 OK` |
| 20 | `/privacy` | `src/routes/privacy.tsx` | Yes (Desktop + 5 spot VPs) | Yes | `200 OK` |
| 21 | `/terms` | `src/routes/terms.tsx` | Yes (Desktop) | Yes | `200 OK` |
| 22 | `/sign-in` | `src/routes/sign-in.tsx` | Yes (Desktop + 5 spot VPs + Tab focus) | Yes | `200 OK` |
| 23 | `/login` | `src/routes/login.tsx` | Yes (Desktop) | Yes | Redirect → `/sign-in` (`200 OK`) |
| 24 | `/register` | `src/routes/register.tsx` | Yes (Desktop + Live pwd checklist) | Yes | `200 OK` |
| 25 | `/forgot-password` | `src/routes/forgot-password.tsx` | Yes (Desktop) | Yes | `200 OK` |
| 26 | `/dashboard` (Unauthenticated) | `src/routes/dashboard.tsx` | Yes (Redirect verified; authed views NOT VERIFIED) | Yes | `200` → client redirect `/sign-in` |
| 27 | `/admin/login` | `src/routes/admin.login.tsx` | Yes (Desktop) | Yes | `200 OK` |
| 28 | `/non-existent-audit-test-404` | `src/routes/__root.tsx` | Yes (Desktop) | Yes | **`404 Not Found`** |
| — | `/robots.txt` & `/sitemap.xml` | `public/robots.txt`, `server/sitemap.ts` | Yes (Live fetch) | Yes | `200 OK` |
| — | `/offline.html`, `/manifest.json`, `/service-worker.js` | `public/*` | Source only (**NOT VERIFIED** live offline) | Yes | — |
| — | `/admin`, `/admin/alerts`, `/admin/jobs-create`, `/admin/agencies`, `/admin/blog`, `/admin/users`, `/admin/security` | `src/routes/admin*.tsx` | **NOT VERIFIED** (auth-gated) | Yes | Auth-gated |

*(Note: Layout wrapper files `jobs.tsx`, `agencies.tsx`, `blog.tsx`, and `__root.tsx` are also included in the 34 route files.)*

### 2.2 Viewport Matrix Tested (All 8 Required Breakpoints)

Tested in live Chrome DevTools emulation across all 8 required widths. On Windows desktop/tablet viewports with non-overlay scrollbars, `scrollWidth = innerWidth - 15px`, confirming zero horizontal page overflow.

| Route | `320×568` | `375×667` | `390×844` | `430×932` | `768×1024` | `1024×768` | `1440×900` | `1920×1080` |
|---|---|---|---|---|---|---|---|---|
| `/` | `sw=320` PASS (**Drawer clips 3 links**) | `sw=375` PASS (**Drawer clips 1 link**; 19 `<24px`) | `sw=390` PASS | `sw=430` PASS | `sw=753` **FAIL: `<Nav>` overlap** | `sw=1009` PASS | `sw=1425` PASS (Alerts card `768/1184px`) | `sw=1905` PASS (Alerts card `768/1184px`) |
| `/jobs` | `sw=320` PASS (**FPE truncated to `30px` `"FE..."`**) | `sw=375` PASS (23 `<24px`; inputs `12–14px`) | `sw=390` PASS | `sw=430` PASS | `sw=753` **FAIL: `<Nav>` overlap** | `sw=1009` PASS | `sw=1425` PASS | `sw=1905` PASS |
| `/jobs/unizik-...-0038-ga` | `sw=320` PASS (Share pushes deadline/CTA below fold) | `sw=375` PASS (19 `<24px`) | `sw=390` PASS | `sw=430` PASS | `sw=753` **FAIL: `<Nav>` overlap** | `sw=1009` PASS | `sw=1425` PASS | `sw=1905` PASS |
| `/agencies` | `sw=320` PASS | `sw=375` PASS (**76/83 `<24px`**; inputs `14px`) | `sw=390` PASS | `sw=430` PASS | `sw=753` **FAIL: `<Nav>` overlap** | `sw=1009` PASS | `sw=1425` PASS | `sw=1905` PASS |
| `/agencies/uduth` | `sw=320` PASS | `sw=375` PASS (14 `<24px`) | `sw=390` PASS | `sw=430` PASS | `sw=753` **FAIL: `<Nav>` overlap** | `sw=1009` PASS | `sw=1425` PASS | `sw=1905` PASS |
| `/blog` | `sw=320` PASS | `sw=375` PASS (21 `<24px`; `3:1` covers cropped) | `sw=390` PASS | `sw=430` PASS | `sw=753` **FAIL: `<Nav>` overlap** | `sw=1009` PASS | `sw=1425` PASS | `sw=1905` PASS |
| `/search` | `sw=320` PASS (Cramped 4-line `Found`/`Sort`) | `sw=375` PASS (`Filters` no `aria-expanded`; `12px` inputs) | `sw=390` PASS | `sw=430` PASS | `sw=753` **FAIL: `<Nav>` overlap** | `sw=1009` PASS | `sw=1425` PASS | `sw=1905` PASS |
| `/blog/how-to-spot-...` *(spot)* | `sw=320` PASS | `sw=375` PASS (18 `<24px`) | — | — | `sw=753` **FAIL: `<Nav>` overlap** | — | `sw=1425` PASS | `sw=1905` PASS |
| `/contact` *(spot)* | `sw=320` PASS (`12–14px` inputs) | `sw=375` PASS (11 `<24px`) | — | — | `sw=753` **FAIL: `<Nav>` overlap** | — | `sw=1425` PASS | `sw=1905` PASS |
| `/privacy` *(spot)* | `sw=320` PASS (stacked CTAs `gapY=24px`) | `sw=375` PASS (table scrolls `373px` in `335px`) | — | — | `sw=753` **FAIL: `<Nav>` + `0px` CTA collision** | — | `sw=1425` **FAIL: `0px` CTA collision** | `sw=1905` **FAIL: `0px` CTA collision** |
| `/sign-in` *(spot)* | `sw=320` PASS (GSI adapts `247×44px`) | `sw=375` PASS (**Eye btn `16×16px`**; 14 `<24px`) | — | — | `sw=753` **FAIL: `<Nav>` overlap** | — | `sw=1425` **FAIL: Invisible Eye focus** | `sw=1905` PASS |

### 2.3 Interactions Safely Tested
- Theme switching (`Light ↔ Dark`) and `aria-label` updates on `/`.
- Hero quick-search tags (`NNPC`, `Customs`, etc.), category pills (`Education`), and Hero `Search` submission on `/`.
- Mobile navigation drawer open/close, Escape key dismissal, link click dismissal, and bounding-box geometry at `320×568` and `375×667`.
- `/jobs` filter dropdowns (`Status: closed`, `Category: Health`), `Sort` (`Nearest Deadline`), pagination (`Page 2`, mobile `Page 1 of 2`), and 0-result search (`zzzznoresultaudit999`).
- `/jobs/unizik-...-0038-ga` `Copy link` toast/state feedback and logged-out `Save Job` toast behavior.
- `/agencies` search (`Customs`), category filter (`Civil Service`), and full-page lazy-load scroll verification of all 65 logos.
- `/blog` all 3 category tabs (`All Articles`, `Recruitment Guides`, `Tech Guides`).
- `/search` keyword search (`University`), `Clear Filters` reset (twice), 0-result state (`zzzznoresultaudit999`), and mobile `Filters` drawer toggle.
- `/faq` accordion expand/collapse and `aria-expanded` state changes.
- `/register` live password checklist transitions (`"abc"` → `"Abcdef12!"`, cleared without submitting).
- Keyboard `Tab` focus-visibility walkthrough on `/` and `/sign-in` at `1440×900`.
- Cold-reload (`ignoreCache: true`) Chrome Performance API measurement on `/`.

### 2.4 Explicitly Unverified Areas (`NOT VERIFIED`)
Per audit rules, the following areas could not be verified live and are never claimed as confirmed runtime bugs (source-code findings in these routes are explicitly distinguished):
1. **Authenticated Applicant Dashboard runtime (`/dashboard`):** Logged-in UI flows (removing saved jobs, reading/marking notifications, adding/deleting keyword watchers, updating profile, changing password) were **NOT VERIFIED** live (no test account credentials; non-destructive rule).
2. **Authenticated Admin Console runtime (`/admin`, `/admin/alerts`, `/admin/jobs-create`, `/admin/agencies`, `/admin/blog`, `/admin/users`, `/admin/security`):** Auth-gated; inspected in source code only — live runtime is **NOT VERIFIED**.
3. **Destructive Form Submissions & External Delivery:** Submitting `/contact` (`mailto:` handler across Android/iOS WebViews), creating accounts via `/register`, Google OAuth login callback on `/sign-in`, and `KeywordSubscriptionForm` email delivery / one-click unsubscribe links were **NOT VERIFIED** live.
4. **PWA Install Prompt, Web Push & Offline Runtime:** `beforeinstallprompt` banner (triggered after 2 job views), Web Push permission flow, actual offline rendering of `/offline.html` via Service Worker, and physical iOS Safari auto-zoom behavior on `<16px` inputs were **NOT VERIFIED** on physical devices.
5. **Lighthouse CLI Automated Scores:** Lighthouse was not executed; **real Chrome Performance API measurements** (TTFB, FCP, LCP, CLS, DOMContentLoaded, Load, resource transfer weights) were collected directly instead. No Lighthouse scores are invented.
6. **Real Screen-Reader Assistive Technology Sessions:** DOM semantics, ARIA attributes, contrast ratios, and keyboard `Tab` focus were measured live, but actual audio announcement testing in NVDA, VoiceOver, and TalkBack is **NOT VERIFIED**.

---

## 3. Overall Scorecard

> *Note: Scores below (1–10) are independent professional audit judgments based on live browser testing and source inspection, not automated Lighthouse scores.*

| Category | Score | Reasoning |
|---|---:|---|
| **Visual design** | **7.5 / 10** | Calm, high-trust editorial foundation free of pop-ups, ads, and stock clutter; strong primary text contrast in light (`8.07:1` CTA) and dark (`16.2:1` body) modes. Held back by `3:1` blog covers slicing faces in `16:9` cards, glaring white hero crest tiles in dark mode, squashed horizontal wordmarks (`10–15px` tall), the `/privacy` `0px` CTA collision, and the left-aligned `768px` alerts card void on desktop. |
| **Layout and hierarchy** | **6.5 / 10** | Strong editorial readability on blog articles (`680px` measure) and static legal/about pages. Weakened by premature `ShareButtons` pushing job deadline & Apply CTA below the fold on `320px`, homepage `"All categories"` capping at 2 of 12 jobs while duplicating `ADSPHCDA`, `>4,800px` job pages dumping 12–13 related jobs, 8 inconsistent container widths, and skeleton-to-loaded layout jumps. |
| **Navigation** | **5.5 / 10** | Clean top-level labels and reliable SSR/404 routing, but **critically broken on tablet (`768px` nav overlap)** and **small mobile (`320px`/`375px` sticky drawer clipping 1–3 links off-screen)**. Also lacks `/blog` index and `/search` links in the footer, duplicates `"Verification"` in the mobile drawer, and fails to sync filter/page state to URLs on `/jobs` and `/search`. |
| **Mobile responsiveness** | **5.5 / 10** | Zero page-level horizontal overflow across all 8 viewports (`320px`–`1920px`) and well-designed mobile `/jobs` pagination (`Page 1 of 2`). Severely degraded by clipped mobile nav drawer, `320px` agency names crushed to `"FE..."` (`30px`) by uncapped `126px` logos, a `1.68 MB` logo punishing Nigerian mobile data, `11–76` sub-`24px` touch targets per page, and `12–14px` form inputs. |
| **Accessibility** | **5.0 / 10** | Good baseline skip-link, zero missing `alt` attributes, clean light/dark primary text contrast, and strong `AccessibleModal` focus management. Fails multiple WCAG 2.1/2.2 AA requirements: 100% invisible focus on `16×16px` password eye button & `/jobs` sort select, `~2.62:1` contrast on closed job cards, unassociated `/search` labels & unlabeled `/` inputs, 0% `autoComplete` on public forms, missing `<header>` landmark, invalid `<dl>` order, skipped `H1 → H3` headings, and zero `prefers-reduced-motion` support. |
| **Interaction design** | **6.0 / 10** | Zero runtime errors, clean `Copy link` toast, responsive `/faq` accordion, live `/register` password checklist, and working Google Sign-In. Undermined by the broken `/search` `Clear Filters` race/lock bug, `7/7` dead-end homepage quick-tags, client-side-only `/jobs` sorting, `/contact` `mailto:` webmail trap, `/forgot-password` dead-end, non-clickable agency cards/blog covers, and dead-end logged-out `Save Job` toast. |
| **Content presentation** | **6.5 / 10** | Restrained, helpful Nigerian recruitment copy with accurate Lagos-timezone handling, paper-only instructions, and well-proportioned blog typography. Hurt by `POSITIONS: 5 roles` vs `381 open roles` mismatch on UNIZIK, active imperative apply instructions remaining on closed job `0034-GA`, `/agencies/uduth` showing a closed job under `Active Recruitments` + `"linked below"` error, read-time mismatches (`2 min` vs `4 min`), and inconsistent source citations on older guides. |
| **Trust and credibility** | **5.5 / 10** | Genuine `65/65` official agency logos, explicit external source links, and an honest independence note inside job Verification cards. Materially damaged by `/verification/$jobId` being orphaned despite Stage 4 promising it, `/verification` lacking promised scam tips, `forms.gle` anti-scam advice contradicting live federal listing FUHSO `0037-GA`, `"Checking"` styled identical green to `"Open"`, absolute `"appear here first"` / `"only real"` wording vs `"Likely official"`, `"Official"` repetition on `/telegram` beside `@govalerts_bot`, and no visible UI notice that logos are for identification only. |
| **Consistency** | **5.0 / 10** | Visual direction feels unified at a glance, but source implementation is heavily fragmented: 280× `#0a5c38` & 240× `#3fb68e` token bypasses, two conflicting palettes (Public emerald vs Admin `#0e311d`/`#d3ab56`), 8 container widths, 12 border radii, 7 `<h1>` scales, 4 primary button recipes, 4 duplicated job-row components, duplicated `/jobs` vs `/search` interfaces, and 45/46 unused `src/components/ui/*` files. |
| **Overall user experience** | **6.0 / 10** | A credible, fast-hydrating platform with strong bones that is currently held back from production-grade usability and trust by concrete, fixable responsive, accessibility, search-state, asset-weight, and content-consistency defects. |

---

## 4. Page-by-Page Findings

### 4.1 Homepage (`/`, `src/routes/index.tsx`)

1. **Primary purpose:** Introduce RecruitmentAlert, let visitors immediately discover open Nigerian recruitment alerts or search by agency/keyword, establish trustworthiness, and convert visitors into return subscribers (Telegram or email alerts).
2. **Is that purpose immediately clear?** Partially. The calm layout and search bar clearly signal a job alert platform, but the H1 (`"Nigerian government job openings"`) conflicts with the actual featured listings (private universities `Claretian University` and `Fortune University Magama`, plus a `"Private Sector"` filter pill).
3. **Is the information organised correctly?** Partially. Putting Hero → Closing Soon → Job Openings → Live Stats → Alerts works structurally, **but** `"All categories"` caps at only **2 of 12 open listings** while duplicating `ADSPHCDA Recruitment 2026` immediately below `"Closing soon"`, and the homepage completely omits the Blog / Scam-Awareness guides section.
4. **Most important user action:** Searching/filtering active recruitments or clicking into an open job alert; secondarily, subscribing to Telegram/email alerts.
5. **Is that action visible and understandable?** Partially. The hero search bar is prominent, **but all 7 quick-search agency tags (`NNPC`, `Customs`, `EFCC`, `Police`, `CBN`, `NRS`, `Immigration`) silently return `0 results` below the fold with no scroll feedback**, and job `<h3>` titles themselves are not clickable (only `"View details ›"` is).
6. **Is anything distracting or unnecessary?** The 12-crest hero panel displays wide wordmarks (`CBN`, `INEC`, `NSCDC`) squashed to `10–15px` tall inside square boxes (`bg-white` glare in dark mode), and the `"Never miss a closing date"` card uses `max-w-3xl` (`768px`) left-aligned inside a `1,184px` container, leaving a `416px` empty right-hand void on desktop.
7. **Does the page establish sufficient trust?** Not fully above the fold. Displaying 12 official federal crests beside `"Nigerian government job openings"` with **zero non-affiliation disclaimer above the fold** (only in `<footer>`) and no logo-identification disclaimer creates a mild risk of perceived official government affiliation.
8. **What would confuse a first-time visitor?** Clicking `"NNPC"` or `"Customs"` and seeing nothing change in the viewport; seeing `"12 OPEN LISTINGS"` in stats while `"All categories"` shows only 2 listings (one duplicated from `"Closing soon"`), then jumping to 8 listings when clicking `"Education"`; seeing `"Get an email when a matching opening is published"` inside `"Never miss a closing date"` when no keyword has been typed.
9. **What would frustrate a returning visitor?** Waiting `1.46s` for a `1.68 MB` ADSPHCDA logo (`81.4%` of total page weight) to download and paint on Nigerian mobile data; no direct homepage access to recent scam-awareness or verification blog posts.
10. **What should be improved?** Compress ADSPHCDA and raster SVGs; align H1/subcopy with actual scope (Federal, State & Private) + add concise above-the-fold independence line; show 6–8 open jobs under `"All categories"` without duplicating `"Closing soon"`; route hero agency pills to `/agencies/<slug>` (or show dynamic pills for agencies currently hiring); make full job titles clickable; center or full-width the Alerts section; add a 3-card Guides & Scam Safety strip; fix `<dl>` child order and input labels.

### 4.2 Jobs Listing (`/jobs`, `src/routes/jobs.index.tsx`)

1. **Primary purpose:** Browse, filter, sort, and paginate the full catalog of open and historical recruitments.
2. **Is that purpose immediately clear?** Yes (`"Government Recruitments Feed"` + search/filter bar), though the title/H1 again omits state/private listings and shows a pulsing green dot with no inline non-affiliation note.
3. **Is the information organised correctly?** Generally clean 1-column `divide-y` feed, **but** heading hierarchy skips `H2` (`H1 → H3`), `daysLeftLabel` is omitted (present on `/`, `/agencies/*`, `/jobs/*`), and client-side sorting ranks `CLOSED` `UDUTH Sokoto` above open jobs under `Nearest Deadline`.
4. **Most important user action:** Filtering by agency/category/location/status and opening a relevant job detail or saving it.
5. **Is that action visible and understandable?** On desktop, yes; on `320×568` mobile, uncapped `126px` horizontal logos (`FPE`, `UDUTH`, `FUEK`) crush agency names into `30px` (`"FE..."`). Filter/sort/page state does not sync to the URL, breaking sharing and Browser Back.
6. **Is anything distracting or unnecessary?** In 0-result states, two redundant reset buttons appear simultaneously (`"Reset Filters"` in toolbar + `"Reset Search & Filters"` in empty state). Location options inconsistently mix `"Bauchi State"`/`"Ogun State"` with bare names (`"Lagos"`, `"Abia"`).
7. **Does the page establish sufficient trust?** Moderate. Each row shows an `Official source ↗` link, but there is no scam-awareness notice or link to `/verification`, and closed cards (`opacity-65`) drop muted text to `~2.62:1` contrast.
8. **What would confuse a first-time visitor?** Sorting by `Nearest Deadline` only reorders the current 12-item page (not all 14 listings across page 2) and puts a `CLOSED` job first; clicking the job title does nothing.
9. **What would frustrate a returning visitor?** Filtering to `Health` or `Page 2`, clicking a job, hitting Browser Back, and losing all applied filters and page position; sub-44px filter selects (`34–35px`) and `27px` sort select on mobile (`12px` font size).
10. **What should be improved?** Sync filters/sort/page to URL search params; move sorting server-side and push `CLOSED` jobs below open jobs under `Nearest Deadline`; cap logo width on mobile (or stack logo above agency name on `<480px`); replace `opacity-65` with accessible muted colors; add `id`/`name` to all 6 inputs and fix `outline-none` focus on Sort; normalize state names; fix `H1 → H2` heading structure; deduplicate reset buttons and align pagination arrows (`‹ Previous` / `Next ›`).

### 4.3 Job Detail Pages (`/jobs/$jobId`, `src/routes/jobs.$jobId.tsx`)

Inspected live on **1 Open Job** (`/jobs/unizik-awka-recruitment-2026-0038-ga`) and **1 Closed Job** (`/jobs/uduth-sokoto-recruitment-2026-0034-ga`).

1. **Primary purpose:** Give applicants verified, actionable recruitment details — status, closing date, eligibility, application steps, and the genuine official application link — while clearly distinguishing open from closed listings.
2. **Is that purpose immediately clear?** Yes on desktop; delayed on `320×568` mobile because the 2-row `ShareButtons` cluster sits **above** the cover image, deadline, and Apply CTA, pushing critical decision info below the fold.
3. **Is the information organised correctly?** Needs tightening. Readers must scroll past Share pills, cover image, 4 auto-generated `Quick answers`, and the `Verification` box before reaching `Recruitment Details`. At the bottom, `"Other open alerts"` dumps all 12–13 open jobs vertically (`>4,800px` total height).
4. **Most important user action:** Confirming eligibility/deadline and clicking the official external application link (or saving the job / joining alerts if not ready to apply).
5. **Is that action visible and understandable?** Over-duplicated rather than clean: **4 external links** point to the exact same URL (`https://careers.unizik.edu.ng/roles`), including two adjacent buttons inside the Verification card (`Open official source ›` and `Apply on official site ›`) with mixed arrow glyphs (`›` vs `↗`). Meanwhile, `Save Job` is buried at `y=3,469px` and clicking it while logged out shows a dead-end toast (`"Please sign in to save job listings to your dashboard."`) with no Sign In link.
6. **Is anything distracting or unnecessary?** Premature top `ShareButtons`; duplicate adjacent Apply buttons inside Verification; 12–13 full-length `"Other open alerts"` at the bottom; unlinked `"Verification"` card with zero link to `/verification/<ref>`.
7. **Does the page establish sufficient trust?** Strongest page on the site for independence copy (`"RecruitmentAlert is an independent summary..."`, separated advert vs platform dates, clean `Applications closed` disabled buttons on `0034-GA`), **but undermined by**:
   - Zero link to `/verification/0038-GA` despite `/verification` Stage 4 promising one;
   - `POSITIONS: 5 roles listed below` contradicting `"There are 381 open roles"` in body copy (`0038-GA`);
   - Closed job `0034-GA` keeping active imperative submission instructions in `"Who can apply?"`, `"How to Apply"` in `<title>`, and `"there is no application link"` while still linking `UDUTH Portal ↗`;
   - Verification box collapsing `"likely"` status into binary `Open`/`Closed`, and no Scam Desk (`/contact`) report-broken-link trigger.
8. **What would confuse a first-time visitor?** Seeing `5 roles listed below` right above `381 open roles`; clicking `Save Job` while signed out and getting a text-only toast with no link to sign in; seeing `"Apply on official site ›"` immediately beside `"Open official source ›"` going to the same URL.
9. **What would frustrate a returning visitor?** Scrolling `3,400px` to reach `Save Job`; skeleton container jumping from `max-w-[1184px]` to `max-w-[720px]`; loading SVG `/api/v1/media/job-cover/*` into `og:image` so WhatsApp shares fail to show the cover preview.
10. **What should be improved?** Move `ShareButtons` below the primary CTA/metadata card (or to the bottom action bar); put `Save Job` beside the top Apply CTA with a clickable Sign In redirect when logged out; eliminate duplicate Apply button inside Verification and link directly to `/verification/<ref>` + `/contact` (`Report broken/suspicious link`); cap `"Other open alerts"` to 3–4 relevant jobs + `"Browse all open alerts ›"`; update closed-job `<title>` and `Quick answers` to past-tense archival framing; fix `positions_summary` count logic.

### 4.4 Agencies Directory & Detail Pages (`/agencies`, `/agencies/$agencyShort`)

Inspected live on `/agencies`, `/agencies/uduth` (agency with closed job), and `/agencies/ncs` (agency with 0 jobs).

1. **Primary purpose:** Help users identify genuine official portals for Nigerian federal/state agencies and employers, and check whether a specific organisation is currently recruiting.
2. **Is that purpose immediately clear?** Yes — the `"Is <Agency> recruiting now?"` direct answer box on `/agencies/$agencyShort` directly matches Nigerian search intent.
3. **Is the information organised correctly?** Mostly clean, **except `/agencies/uduth` directly contradicts itself**: the answer box says `"No verified UDUTH opening is currently listed"`, immediately followed by `<h2>Active Recruitments</h2>` displaying a **`CLOSED`** job (`0034-GA`), and tells users to check the official portal `"linked below"` when the portal link sits **above** that box.
4. **Most important user action:** Finding an agency in the directory, verifying its official domain, checking open roles, or subscribing for future openings.
5. **Is that action visible and understandable?** Partially broken on `/agencies`: **none of the 65 agency cards are clickable** — users must hit the tiny `75×20px` `"View profile ›"` link (causing **76 of 83 interactive controls** to fail WCAG 2.2 AA `24×24px` at `375×667`). On `/agencies/uduth` and `/agencies/ncs`, the portal link renders a double arrow (`uduth.org.ng › ↗`).
6. **Is anything distracting or unnecessary?** Double chevron inside `/agencies` category dropdown (`All Categories ▾` text + native select chevron); double horizontal bottom border under the job row on `/agencies/uduth`; `ADSPHCDA`'s `1.68 MB` logo downloaded again on `/agencies`.
7. **Does the page establish sufficient trust?** Rendering **65/65 genuine logos** (0 fallbacks, 0 broken images) is impressive, **but** no UI notice clarifies that logos are for identification only (not endorsement), and `/agencies/uduth`'s `"Active Recruitments"` + `"CLOSED"` contradiction erodes precision.
8. **What would confuse a first-time visitor?** Clicking an agency card/logo on `/agencies` and having nothing happen; reading `"linked below"` on `/agencies/uduth` & `/agencies/ncs` and scrolling down looking for a portal link that was above; seeing a closed job under `"Active Recruitments"`.
9. **What would frustrate a returning visitor?** Checking `/agencies/ncs` (0 open jobs) and only being offered Telegram alerts — no email keyword watcher signup for that specific agency right in the empty state.
10. **What should be improved?** Make entire `/agencies` cards clickable (stretched link) and remove the hardcoded `▾` in `<option>`; fix `/agencies/$agencyShort` to split `"Active Recruitments"` (`openJobs`) from `"Past / Closed Recruitments"` (`closedJobs`), fix `"linked above"` copy, remove the duplicate `›` before `↗`, remove the double border, and add a 1-click agency email-alert form in the 0-job empty state; fix `H1 → H2` heading hierarchy and add explicit `width`/`height` on all 65 lazy logos.

### 4.5 Blog Listing & Scam-Awareness Articles (`/blog`, `/blog/$slug`)

Inspected live on `/blog`, `/blog/how-to-spot-a-fake-nnpc-recruitment`, `/blog/official-gov-ng-recruitment-portals-the-verified-list-for-2026`, and `/blog/not-recruiting-these-agencies-say-they-have-no-open-recruitment-do-not-pay-anyone`.

1. **Primary purpose:** Educate Nigerian job seekers on how to spot recruitment scams, verify `.gov.ng` portals, prepare applications, and understand recruitment updates.
2. **Is that purpose immediately clear?** Yes — strong headlines and readable `680px` editorial typography (`17px`, `1.7` line height).
3. **Is the information organised correctly?** Good article prose rhythm, **but** heading levels skip `H2` entirely across all 7 static articles (`H1 → H3`, and on `not-recruiting...`, `H1 → H4` Author → `H3` Related!), and read time contradicts itself between `/blog` (`2 min read`) and the article header (`4 min read`).
4. **Most important user action:** Selecting an article on `/blog`, reading verification/scam guidance, and navigating to official agency directories, open jobs, or the Scam Desk (`/contact`).
5. **Is that action visible and understandable?** Partially blocked: **all 9 cover images on `/blog` are NOT clickable** (`insideLink: false`), and the `"Read article ›"` links are `72×16px` (`<24px` WCAG 2.2 fail). Inside articles, the `"Written by Shamsuddeen Yusuf"` bio card is not linked to `/shamsuddeen`, and `how-to-spot-a-fake-nnpc-recruitment` has **zero internal links** to `/agencies/nnpc`, `/jobs`, `/verification`, or `/contact`.
6. **Is anything distracting or unnecessary?** Three `1200×400` (`3:1`) cover artworks placed inside `16:9` `object-cover` cards visibly **slice human heads/faces in half** on the left edge (desktop and mobile) and also clip horizontally inside the `2:1` article header. `"Free AI Course 2026: Dubai One Million Prompters"` is misfiled under `Recruitment Guides` instead of `Tech Guides`.
7. **Does the page establish sufficient trust?** High editorial value, **but compromised by three trust issues**:
   - `how-to-spot-a-fake-nnpc-recruitment` (`blogData.ts:620-623`) states a blanket rule to immediately close any `forms.gle` link, directly contradicting live federal university listing FUHSO (`0037-GA`) which uses `forms.gle`;
   - Older July 2026 guides lack the `### Sources` and `Last verified` dates present on December 2026 articles, and contain conflicting URLs for FCSC & NPF and legacy `FIRS` instead of `NRS`;
   - `blog.$slug.tsx:240-258` automatically converts any paragraph containing a single URL + `"apply"`/`"register"`/`"official site"` into an emerald `"Open official site ›"` CTA button — a **latent safety hazard** if a future scam-warning paragraph includes an example domain alongside `"apply"`.
8. **What would confuse a first-time visitor?** Clicking a blog card's big cover image and nothing happening; clicking `"Spot a suspicious portal?"` at the bottom of `/blog` and landing on `/agencies` instead of `/contact` (Scam Desk).
9. **What would frustrate a returning visitor?** Inconsistent read times; no search bar or category counts on `/blog` tabs (`Recruitment Guides`, `Tech Guides`).
10. **What should be improved?** Match `BlogCover` container aspect ratios to native artwork (or supply `16:9` / `2:1` covers without slicing heads); wrap entire blog cards / cover images in `<Link>`; shift static markdown `###` headings to `##`; unify read-time calculation; remove the heuristic `"Open official site"` button auto-lifter in favor of explicit markdown syntax; add `Last verified` + `Sources` and internal links (`/agencies/*`, `/contact`, `/verification`) to all scam guides; point `/blog`'s scam CTA to `/contact`.

### 4.6 Advanced Search (`/search`, `src/routes/search.tsx`)

1. **Primary purpose:** Multi-facet keyword, agency, category, state, and status search across the database.
2. **Is that purpose immediately clear?** Yes, though its existence alongside `/jobs` (which offers the exact same filters and API!) creates split mental models and is hidden from both `<Nav>` and `<Footer>`.
3. **Is the information organised correctly?** Desktop uses `max-w-7xl` (`1280px` — wider than `1184px` Nav/Footer!), orphans `"Clear Filters"` onto a sparse second row below `AGENCY` even when no filters are active, and skips `H1 → H3`. At `320px`, `"Found 14 matching recruitments in RecruitmentAlert database"` wraps into 4 cramped lines squeezed beside `"Sort:"`.
4. **Most important user action:** Filtering listings and resetting filters to explore new queries.
5. **Is that action visible and understandable?** **Critically broken (`CRIT-03`):** Clicking `Clear Filters` after typing `"University"` clears the input and dropdowns, but an in-flight debounced fetch overwrites the restored list (`fetchSeq.current` is never incremented on default-view restore), and subsequent clicks on `Clear Filters` do nothing — permanently stranding the user on stale `Found 7` results.
6. **Accessibility & Mobile defects:** All 4 filter `<label>` elements have `htmlFor=""` (DevTools: `No label associated with a form field: 4`); Sort `<select>` lacks `id`/`name`/`aria-label`; mobile `"Filters"` toggle lacks `aria-expanded`; clear-keyword `×` button is `22×22px`; inputs use `12px` font size; URL query string (`?q=`) is not updated as filters change.
7. **Recommended direction:** Fix the `fetchSeq`/`handleReset` bug immediately (P0), wire `htmlFor` + `aria-label` + `aria-expanded`, then consolidate `/search` and `/jobs` into one unified search/filter experience (keeping `/search` as a synced alias or redirect).

### 4.7 Verification Methodology & Reports (`/verification`, `/verification/$jobId`)

- **`/verification` (`verification.index.tsx`):** Clean 4-stage visual walkthrough, **but**: (1) hero subtitle & SEO promise `"how to spot recruitment scams"` yet the body has **zero scam-spotting tips** and no link to `/blog` or `/contact`; (2) Stage 4 (`line 33`) explicitly claims every alert links `"to the RecruitmentAlert verification page with the official source"`, which is **currently false**; (3) redundant `01` + `STAGE 1` labels and no explanation of `Verified Active` vs `Likely Official`.
- **`/verification/0038-GA` (`verification.$jobId.tsx`):** **100% orphaned** (`0` sitemap URLs, `0` inbound links from job pages). Confirmed live rendering bug: prints duplicate acronym **`Nnamdi Azikiwe University, Awka (UNIZIK) (UNIZIK)`**. Summary card uses `sm:grid-cols-3` for only 2 items (33% right gap), duplicates deadline (`Deadline` + `Closing date`), keeps bright green `"Checked against the official source"` badge even when expired, uses undefined class `animate-interactive`, and displays a raw URL as link text.

### 4.8 Secondary Public Pages, Auth, Dashboard & System States

| Route | Key Confirmed Findings |
|---|---|
| **`/telegram`** | Footer calls it `"Telegram Alerts"`, page H1 leads with `"Official Telegram Bot Verification"` and repeats `"Official"` 6× beside `@govalerts_bot` with **no inline non-affiliation notice**. Never documents actual bot commands (`/latest`, `/agencies`, `/verify <url>`, `/help`). `"use the Contact page on this website"` is unlinked plain text. |
| **`/faq`** | Accordion expand/collapse works cleanly (`aria-expanded` toggles `true`/`false`), **but** question buttons aren't wrapped in `<h2>` (causing `H1 → H3` footer skip) and lack `aria-controls`; `"Use the contact page"` in answers is plain unlinked text; no search/expand-all. |
| **`/about`** | Clean typography and independence statement, **but** makes overreaching absolute claims (`"only the ones that are real are posted"`, `"Nothing here is posted on a rumour"`) contradicting `"Likely official"` status; omits direct links to `/verification` and `/contact` (uses raw `mailto:`). |
| **`/contact`** | Clean 2-column layout with properly paired `<label htmlFor>` (good!), **but** presents a 5-field web form (`Send Report`) that relies solely on `window.location.href = "mailto:..."` — failing silently on desktop Chrome without mail clients and in Nigerian WhatsApp/Facebook/Telegram WebViews, with **no one-tap Copy Email / Copy Report fallback**. Missing `name`, `autoComplete`, visual `*` required markers; `12–14px` inputs; sidebar `<h3>` skips hierarchy; placeholder clips slightly and doesn't adapt to selected department. |
| **`/shamsuddeen`** | Clean founder page with accessible social `aria-label`s, **but** contradicts launch date (`"launched in December 2026"` vs July 2026 blog posts), contradicts tech stack (Django/PostgreSQL vs Turso/Vercel in `/privacy`), shifts from 3rd-person (`"He built..."`) to 1st-person (`"I am available..."`), and has a likely LinkedIn typo (`shamsuddeiin` vs `shamsuddeein`). |
| **`/privacy`** | Clean NDPA-framed table (scrolls properly on `320px`/`375px`), **but** confirmed **`0px` bottom CTA collision** (`"Email us ›"` touches `"Read the Terms of Service ›"`) at `768px`, `1440px`, `1920px`; cites `NDPR Art. 2.2` instead of **NDPA 2023 s.25**; claims Telegram chat-ID DM storage that does not exist in `server/telegram.ts`; table lacks `<caption>` and `<th scope="col">`. |
| **`/terms`** | Clean layout without CTA collision, **but** outdated `July 25, 2026` date (vs `December 14, 2026` on `/privacy`) and `"Zero Fee Guarantee"` framing doesn't mention private/state listings or international courses. |
| **`/sign-in` & `/login`** | Google Sign-In GSI loads cleanly (`200 OK`, adapts `382×44` desktop / `247×44` at `320px`). `/login` redirects cleanly to `/sign-in` (though omitted from `robots.txt` & SW `PRIVATE_PREFIXES`). **Critical A11y fail:** `16×16px` Show Password button with `focus:outline-none` (100% invisible focus). Weak 1px border-only input focus; missing `autoComplete` & `name`; `authError` lacks `role="alert"`; no `"or"` divider before Google button; no `?redirect=` return-to flow; `Forgot password? ›` sits between Email & Password in Tab order. |
| **`/register`** | Google GSI loads cleanly and live `aria-live="polite"` password checklist works well (`gray → green ✓`). **Defects:** `16×16px` Show Password button & `16×16px` checkbox; missing `autoComplete`; toast-only errors with no `aria-invalid`/`aria-describedby`; Confirm Password lacks eye toggle; inconsistent vs `/sign-in` (Google button at top, icons in inputs); password rule (`>=8 + 1 number`) conflicts with `/dashboard` (`>=8` only). |
| **`/forgot-password`** | Complete self-service dead-end (`"not switched on yet"`, raw `mailto:` only, despite Resend already being integrated); doesn't remind Google Sign-In users to sign in with Google; duplicate `"Back to Sign In"` links; awkward `"No email has been sent"` copy without a form. |
| **`/dashboard`** | Unauthenticated client redirect to `/sign-in` works (verified live), **but** omits `?redirect=/dashboard` and flashes bare `"Loading..."` with no Nav/Footer/skip-target. *(Authenticated views inspected in source only — live runtime **NOT VERIFIED**)*: source reveals broken dark-mode primary hover (`~1.9:1`), `10px` badges (`~3.0–3.5:1`), tabs missing `role="tablist"`/`role="tab"`, invalid `<button><h4><p>` nesting, `H1 → H3` skip, unsynced `?tab=`, `safeFormatDate(deadline)` bypassing `closingLabel()`, Google-only users trapped on Change Password, and no self-service NDPA delete/export UI. |
| **`/admin/login` & `/admin/*`** | `/admin/login` renders a clean chromeless card (`200 OK`, missing `autoComplete` and `"Back to Home"` link). Authenticated `/admin/*` runtime is **NOT VERIFIED** live; source reveals conflicting `#0e311d`/`#d3ab56` legacy palette, two desynced `<ThemeToggle />` states, and `ConfirmDialog` lacking focus trapping. |
| **`404`, `ErrorComponent`, `offline.html`** | Invalid URLs return genuine HTTP `404` with clean UI (could add `/jobs`, `/agencies`, `/search` links). `ErrorComponent` drops `<Nav />`, `<Footer />`, and `id="main-content"`. `offline.html` (source only) unconditionally marks `/` and `/jobs` `"Available →"`, prints raw ALL-CAPS hyphenated slugs, and uses low-contrast `#f43f5e` (~3.4:1). |

---

## 5. Critical Issues

### CRIT-01 — Site-Wide Top Navigation Bar Collision at Tablet Width (`768×1024`)
- **Classification:** Confirmed problem
- **Severity:** **Critical**
- **Exact Page / Component:** All public pages — `src/components/layout.tsx:142` (`<Nav />`)
- **What Was Observed:** The desktop horizontal navigation bar activates at Tailwind `md:` (`768px`), where the center link group and right-side utility/auth controls physically collide and overlap on every public page.
- **Steps to Reproduce:** Open any public route (e.g., `/`, `/jobs`, `/agencies`, `/blog`, `/sign-in`) at `768×1024` viewport width and inspect the top navigation bar.
- **Why It Is a Problem:** `"Blog"` is rendered partially underneath both the dark-mode toggle button and `"Sign In"`, making navigation look broken and causing accidental mis-taps on iPad portrait / small laptops.
- **Who Is Affected:** All tablet users (`768px`–`~880px` width) and desktop users with split-screen browser windows.
- **Recommended Solution:** Move the desktop navigation breakpoint from `md:` (`768px`) to `lg:` (`1024px`) so tablets receive the clean mobile drawer, OR reduce horizontal gaps/padding and compact right-side controls cleanly across `768px`–`1023px`.
- **Evidence:** Live Chrome bounding-box measurements at `768×1024`:
  - `About`: `left: 509px .. right: 545px`
  - `Switch to dark theme` (Moon button): `left: 546px .. right: 582px` (**overlaps `"Blog"` by `13px`** from `x=569` to `x=582`)
  - `Blog`: `left: 569px .. right: 596px` (**overlapped on left by `13px` AND on right by `2px`**)
  - `Sign In`: `left: 594px .. right: 638px` (**collides with `"Blog"` at `x=594..596`**)
  - `Sign Up`: `left: 650px .. right: 729px`

### CRIT-02 — Mobile Sticky Navigation Drawer Clips Bottom Links Off-Screen (`320×568` & `375×667`)
- **Classification:** Confirmed problem
- **Severity:** **Critical**
- **Exact Page / Component:** All public pages on mobile — `src/components/layout.tsx:138, 255-363`
- **What Was Observed:** `<nav>` is `sticky top-0 h-[52px]`, and its open mobile drawer renders `absolute top-[52px]` with `height: 650px` (`bottom: 702px`), `overflow-y: visible`, and `max-height: none`. Because the drawer cannot scroll internally and `<nav>` stays pinned to the viewport, bottom navigation items extend permanently beyond the bottom edge of mobile viewports. Additionally, `"Verification"` is duplicated twice inside the drawer (`layout.tsx:287` & `:356`), and there is no backdrop click-away or focus trap.
- **Steps to Reproduce:** Set viewport to `320×568` or `375×667` on `/`, tap the hamburger button (`Toggle mobile navigation menu`), and attempt to reach `FAQ`, `Privacy Policy`, or `Terms of Service`.
- **Why It Is a Problem:** Users on compact Android smartphones and iPhone SE-class screens cannot reach `FAQ`, `Privacy Policy`, or `Terms of Service` from the mobile menu at all.
- **Who Is Affected:** Mobile users on viewports `≤680px` tall (common low-cost Android devices in Nigeria, iPhone SE, and landscape phones).
- **Recommended Solution:** Add `max-h-[calc(100dvh-52px)] overflow-y-auto overscroll-contain` to the drawer container, render a dismissible backdrop behind it, remove the duplicate `"Verification"` link, increase legal link heights from `36px` to `44px`, and return focus to the menu toggle on Escape.
- **Evidence:** Live Chrome DOM geometry on `/` with drawer open:
  - At `320×568` (`vh = 568`): `FAQ` (`top: 562..bottom: 598`), `Privacy Policy` (`top: 602..bottom: 638`), `Terms of Service` (`top: 642..bottom: 678`) — **3 links clipped off-screen**.
  - At `375×667` (`vh = 667`): Drawer `bottom: 703px`, clipping `Terms of Service` (`bottom: 678px > 667px`).
  - Duplicate `/verification` entries verified at `top: 220..264` (`44px`) and `top: 522..558` (`36px`).

### CRIT-03 — Broken `"Clear Filters"` Race Condition Strands Users on Stale Search Results (`/search`)
- **Classification:** Confirmed problem
- **Severity:** **Critical**
- **Exact Page / Component:** `/search` — `src/routes/search.tsx:141-206`
- **What Was Observed:** After typing `"University"` into `#search-keyword`, clicking `"Clear Filters"` emptied the input and dropdowns, **yet the page remained stuck displaying `Found 7 matching recruitments`** (the `"University"` results). Clicking `"Clear Filters"` a second time fired **zero network requests** and changed nothing.
- **Steps to Reproduce:**
  1. Navigate to `/search`.
  2. Type `"University"` into `#search-keyword`.
  3. Click `"Clear Filters"` while or shortly after the debounced search request (`400ms` + network latency) is in flight.
  4. Observe empty input/dropdowns with stale `"Found 7 matching recruitments"`; click `"Clear Filters"` again and observe zero recovery.
- **Why It Is a Problem:** Root cause in `src/routes/search.tsx`: (a) the default-view restore branch (`lines 182-190`) restores `initialJobs` **without incrementing `fetchSeq.current`**, so an in-flight `fetchResults()` (`line 157`) still passes `seq === fetchSeq.current` when it resolves and overwrites the reset state with stale results; (b) `handleReset()` (`lines 197-206`) relies solely on React state diffs to trigger `useEffect`, so once all state values are already empty, repeated clicks on `"Clear Filters"` are a permanent no-op.
- **Who Is Affected:** Anyone searching on `/search`, especially Nigerian mobile users on slower 3G/4G connections where in-flight requests commonly overlap with filter resets.
- **Recommended Solution:** Increment `++fetchSeq.current` (and abort via `AbortController`) inside both `handleReset()` and the default-view restore branch, and explicitly restore `initialJobs` (or call `fetchResults()`) inside `handleReset()` regardless of whether inputs were already empty.
- **Evidence:** Live Chrome test on `/search`: after typing `"University"` and clicking `Clear Filters` (twice, waiting `1,200ms`), DOM confirmed `val: ""`, `selectVals: ["","","","","recent"]`, `countLine: "Found 7 matching recruitments in RecruitmentAlert database"`, `titlesCount: 7`, and zero new `/api/v1/jobs` calls. Confirmed against `src/routes/search.tsx:141-206`.

### CRIT-04 — Massive Unoptimized `1.68 MB` Agency Logo Dominates Mobile Data Payload (`/`, `/jobs`, `/agencies`)
- **Classification:** Confirmed problem
- **Severity:** **Critical**
- **Exact Page / Component:** `/api/v1/media/logo/adsphcda?v=20261214170644` — rendered via `src/components/AgencyLogo.tsx` across `/`, `/jobs`, `/agencies`, and job detail pages; plus `public/` base64-wrapped SVGs (`server/content-system.ts`).
- **What Was Observed:** On a cold reload of `/`, total page transfer was **`2,060.51 KB` (`2.01 MB`)**, of which a **single agency logo (`adsphcda`) accounted for `1,677.61 KB` (`81.4%` of total page weight)** with natural dimensions `2366×1928 px` rendered at **`47×38 px`**. During initial light-mode capture, the ADSPHCDA logo box appeared visually blank while taking `1,456 ms` to download and decode. The same `1.68 MB` asset is re-downloaded on `/jobs` and `/agencies`. Second heaviest image: `claretian-university` (`74.79 KB`, `255×237` → `41×38`). Additionally, 77 of 78 `.svg` files in `public/` are base64-wrapped raster PNG/JPEGs (~33% wire inflation).
- **Steps to Reproduce:** Open Chrome DevTools Network tab (Disable Cache) and hard-reload `https://www.recruitmentalert.com.ng/`, `/jobs`, or `/agencies`.
- **Why It Is a Problem:** In Nigeria, mobile data is expensive and 3G/congested 4G connections are common. Downloading `1.68 MB` for a `47×38 px` thumbnail wastes users' data, causes blank/pop-in logo tiles, and drags Window Load past `2.0s` even on fast desktop broadband.
- **Who Is Affected:** Every visitor to `/`, `/jobs`, and `/agencies` — disproportionately mobile users on metered Nigerian cellular networks.
- **Recommended Solution:** Enforce upload/ingestion resizing and compression in `admin/ImageUpload` and `server/content-system.ts` (e.g., max `256×256 px` WebP/PNG ≤ `25 KB` for agency logos, max `1200×400` / `1200×630` WebP ≤ `80 KB` for covers); immediately re-encode `adsphcda` (and `claretian-university`) in Turso `media_assets`; stop wrapping raster bitmaps inside `.svg` base64 shells.
- **Evidence:** Live Chrome cold-reload Performance API on `/`:
  - Total transfer: `2,060.51 KB` across 27 resources (`TTFB: 302ms`, `FCP: 1,388ms`, `LCP: 1,388ms`, `DCL: 1,402ms`, `Load: 2,042ms`, `CLS: 0`).
  - `/api/v1/media/logo/adsphcda?v=20261214170644`: `1,677.61 KB` transfer, `1,456 ms` duration, `2366×1928` → `47×38 px`.

### CRIT-05 — 100% Invisible Keyboard Focus (`WCAG 2.4.7 FAIL`) & `16×16 px` Password Toggle (`WCAG 2.5.8 FAIL`)
- **Classification:** Confirmed problem
- **Severity:** **Critical**
- **Exact Page / Component:** `/sign-in` (`src/routes/sign-in.tsx:114-121`), `/register` (`src/routes/register.tsx:147-154`), `/jobs` (`src/routes/jobs.index.tsx:413`), and `src/styles.css:195-215`
- **What Was Observed:** Global `*:focus-visible` rules are defined inside `@layer base` (`src/styles.css:207`). In Tailwind CSS v4, `@layer utilities` (`focus:outline-none`, `outline-none`) overrides `@layer base`. As a result, the password show/hide `<button>` on `/sign-in` and `/register` has `focus:outline-none` with zero ring/border fallback — rendering **completely invisible keyboard focus** — and has zero padding around `size-4`, measuring **`16×16 px`** (failing WCAG 2.2 AA SC 2.5.8 `24×24 px` minimum). The `/jobs` Sort `<select>` (`jobs.index.tsx:413`) has the same bare `outline-none` focus loss.
- **Steps to Reproduce:** Open `/sign-in` at `1440×900` and press `Tab` 4 times until focus lands on the eye icon inside the password input; inspect computed `outlineStyle` and `boxShadow`. Resize to `375×667` and measure the eye button bounding box.
- **Why It Is a Problem:** Keyboard-only and switch users lose track of focus completely during authentication; mobile touch users struggle to hit a `16×16 px` target inside a password input.
- **Who Is Affected:** Keyboard-only users, motor-impaired users, screen-magnifier users, and mobile touch users signing in or registering.
- **Recommended Solution:** Remove `focus:outline-none` / `outline-none` unless replaced by an explicit high-contrast `focus-visible:ring-2 focus-visible:ring-[#0a5c38] dark:focus-visible:ring-[#3fb68e]`; expand the password toggle button to at least `size-9` (`36×36px`) or `size-11` (`44×44px`) hit area while keeping the visual `16px` icon centered.
- **Evidence:** Live Chrome keyboard `Tab` audit on `/sign-in` (`1440×900`): Tab stop #4 (`Show password` button) reported `:focus-visible = true`, `outlineStyle: "none"`, `boxShadow: "none"`. Live touch-target audit at `375×667`: `16×16 px`. Confirmed in `src/routes/sign-in.tsx:118`, `src/routes/register.tsx:151`, `src/routes/jobs.index.tsx:413`, `src/styles.css:207`.

### CRIT-06 — Unassociated Form Labels, Unlabeled Inputs, Missing `autoComplete` & Missing Error ARIA (`WCAG 1.3.1 / 1.3.5 / 3.3.2 / 4.1.3`)
- **Classification:** Confirmed problem
- **Severity:** **Critical**
- **Exact Page / Component:** `/search` (`src/routes/search.tsx:321, 323, 348, 372, 427`), `/` (`src/routes/index.tsx:159, 410`), `/sign-in`, `/register`, `/contact`, `/dashboard`, `/admin/login`
- **What Was Observed:**
  1. On `/search`, all 4 filter `<label>` elements (`AGENCY`, `JOB CATEGORY`, `STATE / TERRITORY`, `STATUS`) omit `htmlFor` (`htmlFor: ""`) even though their `<select>` controls have IDs (`search-agency`, etc.), and the Sort `<select>` lacks `id`, `name`, and `aria-label`.
  2. On `/`, both the Hero search `<input>` and `KeywordSubscriptionForm` email `<input>` have no `<label>`, `aria-label`, `id`, or `name`.
  3. **100% of public personal-data forms** omit `autoComplete` (`sign-in.tsx`, `register.tsx`, `contact.tsx`, `dashboard.tsx`, `index.tsx` — only `admin.security.tsx` uses `autoComplete`).
  4. Zero public forms use `aria-invalid` or `role="alert"` on error banners (`sign-in.tsx:133`, `index.tsx:185`, `register.tsx:45-67`, `dashboard.tsx:179-214`).
- **Steps to Reproduce:** Open Chrome DevTools Issues panel on `/`, `/search`, `/sign-in`, `/register`, and `/jobs`.
- **Why It Is a Problem:** Screen-reader users hear unlabeled `"edit text"` / `"combo box"` controls, cannot hear form errors automatically announced, and password managers / browser autofill cannot reliably identify login, registration, and profile fields (WCAG 1.3.1, 1.3.5, 3.3.1, 3.3.2, 4.1.3 failures).
- **Who Is Affected:** Screen-reader users, cognitive-disability users, and all mobile users relying on password managers and autofill.
- **Recommended Solution:** Add matching `htmlFor` to all 4 `/search` labels and `aria-label` to Sort; add visually hidden `<label>` or `aria-label` + `id`/`name` to `/` search and email inputs; add WCAG 1.3.5 `autoComplete` tokens (`email`, `current-password`, `new-password`, `name`, `given-name`, `family-name`, `tel`) to all personal-data fields; bind inline errors with `role="alert"`, `aria-invalid`, and `aria-describedby`.
- **Evidence:** Live Chrome DevTools Issues panel:
  - `/search`: `No label associated with a form field (count: 4)`, `A form field element should have an id or name attribute (count: 1)` (DOM confirmed `htmlFor: ""` on all 4 labels).
  - `/`: `A form field element should have an id or name attribute (count: 2)`.
  - `/jobs`: `A form field element should have an id or name attribute (count: 6)`.
  - `/sign-in`, `/register`, `/admin/login`: Chrome verbose autocomplete warnings on password fields.

### CRIT-07 — WCAG AA Contrast Failures on Closed Job Cards, Disabled Source Links & Dark-Mode Dashboard Controls
- **Classification:** Confirmed problem
- **Severity:** **Critical**
- **Exact Page / Component:** `/` (`src/routes/index.tsx:581`), `/jobs` (`src/routes/jobs.index.tsx:433`), `src/components/OfficialSourceLink.tsx:26`, `/dashboard` (`src/routes/dashboard.tsx:446, 519, 570-573`)
- **What Was Observed:**
  1. Closed job rows (`UDUTH Sokoto Recruitment 2026`) apply `opacity-65` to the entire container. On `#ffffff`, `#6e6e73` (`5.07:1` at 100%) blended at `0.65` opacity becomes `#a1a1a4`, dropping contrast to **`~2.62:1`** (fails WCAG 2.1 AA `4.5:1` for normal/small text).
  2. `OfficialSourceLink.tsx:26` renders disabled `"NO DIRECT LINK"` text with `text-muted-foreground/50` (`~2.0:1` contrast).
  3. *(Source confirmed; dark dashboard hover)* `dashboard.tsx:446, 519` applies `bg-primary text-primary-foreground hover:bg-[#0a5c38]/95`. In dark mode, `text-primary-foreground` is `#0c1015` (near-black), so hovering turns the background dark green `#0a5c38` behind near-black text (**`~1.9:1`**). Notification type badges (`dashboard.tsx:570-573`, `10px`) drop to `~3.0–3.5:1`.
- **Steps to Reproduce:** Visit `/jobs` in light mode and inspect the `UDUTH Sokoto` (`CLOSED`) card's metadata text (`opacity: 0.65`); inspect `dashboard.tsx:446, 519` in source.
- **Why It Is a Problem:** Low-vision users and users viewing mobile screens outdoors in bright Nigerian sunlight cannot read closing dates, agency names, or button labels on closed listings and dark-mode controls.
- **Who Is Affected:** Low-vision users, older applicants, and outdoor mobile readers.
- **Recommended Solution:** Remove blanket `opacity-65` from closed job cards; instead differentiate closed rows using an explicit `CLOSED` badge, muted neutral border/surface tint, and `text-muted-foreground` (`≥4.6:1`) without reducing opacity. Fix `OfficialSourceLink` to full `text-muted-foreground`, and use semantic `hover:bg-primary/90` on dashboard buttons.
- **Evidence:** Live Chrome computed-style check on `/jobs` (`UDUTH Sokoto` card: `opacity: 0.65` over `#ffffff` with `#6e6e73` text → `~2.62:1`); source lines `index.tsx:581`, `jobs.index.tsx:433`, `OfficialSourceLink.tsx:26`, `dashboard.tsx:446, 519, 570-573`.

### CRIT-08 — Material Trust, Verification & Anti-Scam Contradictions Across Core Flows
- **Classification:** Confirmed problem
- **Severity:** **Critical**
- **Exact Page / Component:** `/verification` (`verification.index.tsx:33, 61, 79`), `/verification/$jobId` (`verification.$jobId.tsx`), `/jobs/$jobId`, `/blog/how-to-spot-a-fake-nnpc-recruitment` (`blogData.ts:620-623`), `jobStructuredContent.ts:19`, `/` (`index.tsx:216, 270, 305-311`), `/about` (`about.tsx:55, 72`), `/faq` (`faq.tsx:21, 29`)
- **What Was Observed:** Five concrete trust contradictions directly undermine RecruitmentAlert's core value proposition as an anti-scam verification source:
  1. **Broken Verification Cross-Link Promise:** `/verification` Stage 4 (`verification.index.tsx:33`) promises every alert links `"to the RecruitmentAlert verification page with the official source"`, yet `/verification/$jobId` has **0 inbound links** from `/jobs/$jobId` and **0 URLs** in `sitemap.xml`.
  2. **Empty Scam-Spotting Promise:** `/verification` header & SEO (`verification.index.tsx:61, 79`) promise `"how to spot recruitment scams"`, yet the page body contains **zero scam-spotting tips** and no link to `/blog` or `/contact`.
  3. **Anti-Scam Rule Contradicts Live Listing:** `blogData.ts:620-623` instructs readers to *"close it immediately"* if a link redirects to `forms.gle`, while live federal university listing FUHSO (`0037-GA`, `jobStructuredContent.ts:19`) explicitly instructs applicants to apply via `forms.gle` / Google Forms.
  4. **Unchecked Status Styled Identical to Verified:** `StatusBadge` (`index.tsx:305-311`) renders `"unknown"` (`"Checking"`) in the **exact same emerald green** (`#137333` / `#3fb68e`) as `"verified"` (`"Open"`), visually equating unverified listings with verified ones.
  5. **Overreaching Absolute Claims:** Copy claims `"When a real one is confirmed, it will appear here first"` (`index.tsx:216`), `"only the ones that are real are posted"` (`about.tsx:55`), `"Every recruitment is listed only when it is traced to the official source, with its real closing date"` (`faq.tsx:21`), and `"public utility"` (`faq.tsx:29`) — directly contradicting live `"Likely official — not fully verified"` status, `unconfirmedApplyBefore` dates, and independent non-government ownership.
- **Why It Is a Problem:** In Nigeria's recruitment market — where fake portals routinely impersonate federal agencies — any visible contradiction between what a verification platform promises and what it renders destroys user confidence immediately.
- **Who Is Affected:** Every job seeker evaluating whether to trust a listing or external link on RecruitmentAlert.
- **Recommended Solution:** Link every `/jobs/$jobId` Verification box directly to `/verification/<ref>`; add a concise, actionable Scam-Spotting Checklist + links to `/blog` & `/contact` on `/verification`; nuance the `forms.gle` blog guidance (distinguishing official university/institutional forms linked from a verified `.edu.ng`/`.gov.ng` notice vs unsolicited scam forms); style `"Checking"` (`unknown`) in neutral gray/slate instead of emerald green; replace absolute `"appear here first"` / `"only real"` / `"public utility"` wording with accurate, transparent verification claims.
- **Evidence:** Verified live on `/verification`, `/verification/0038-GA`, `/jobs/unizik-...-0038-ga`, `/blog/how-to-spot-a-fake-nnpc-recruitment`, `sitemap.xml` (`0` verification URLs), and confirmed at exact source lines cited above.

---

## 6. High-Priority Improvements

### HIGH-01 — Homepage Hero Quick-Search Dead-End, `"All categories"` 2-Job Cap & Scope/Affiliation Mismatch (`/`)
- **Classification:** Confirmed problem
- **Severity:** **High**
- **Exact Page / Component:** `/` (`src/routes/index.tsx:370-462, 503-628`)
- **What Was Observed:**
  1. All **7** hero agency pills (`NNPC`, `Customs`, `EFCC`, `Police`, `CBN`, `NRS`, `Immigration`) return `0 results`. Clicking `"NNPC"` silently updates `#recruitments` below the fold (`Showing 0 results for "NNPC"`) with **no scroll or above-the-fold feedback**.
  2. `"All categories"` displays only **2 of 12 open jobs** (`Claretian University`, `ADSPHCDA`) while duplicating `ADSPHCDA` from `"Closing soon"` right above it — clicking `"Education"` unexpectedly expands the list to **8 jobs**.
  3. H1 reads `"Nigerian government job openings"` beside 12 federal crests with **zero non-affiliation notice above the fold**, while featuring private universities (`Claretian University`, `Fortune University`) and `"Private Sector"`.
- **Steps to Reproduce:** Load `/`, click `"NNPC"` (observe viewport doesn't move or explain 0 results), then scroll to `"Job Openings"` under `"All categories"` (2 jobs) vs `"Education"` (8 jobs).
- **Why It Is a Problem:** First-time visitors immediately hit dead ends on the most prominent interactive chips on the page, underestimate how many real openings exist, and see conflicting scope/affiliation signals.
- **Who Is Affected:** All first-time and returning homepage visitors.
- **Recommended Solution:** Either link hero agency chips directly to `/agencies/<slug>` (where users get the `"Is NNPC recruiting now?"` answer + official portal) or dynamically render chips for agencies/sectors with active openings; show 6–8 open listings under `"All categories"` without duplicating `"Closing soon"`; align H1/subcopy (`"Verified Nigerian Government & Public-Sector Job Alerts"` + a single muted line `"Independent alert platform — not affiliated with any government agency"`); auto-scroll with feedback if filtering in place.
- **Evidence:** Live Chrome testing on `/` (`1440×900` & `320×568`): `heroHasDisclaimer: false`, `"All categories"` rendered 2 cards (`ADSPHCDA` duplicated in `"Closing soon"`), `"Education"` rendered 8 cards, clicking `"NNPC"` left `scrollY = 0` with `0` results below fold.

### HIGH-02 — Uncapped Horizontal Agency Logos Crush Agency Names to `"FE..."` (`30px`) on Small Mobile (`/jobs`)
- **Classification:** Confirmed problem
- **Severity:** **High**
- **Exact Page / Component:** `/jobs` (`src/routes/jobs.index.tsx:435-443`), `/` (`src/routes/index.tsx:584-591`), `src/components/AgencyLogo.tsx:85`
- **What Was Observed:** `AgencyLogo` allows wide banner logos up to `2.6×` height (`125–126px` wide). On `/jobs` at `320×568`, placing a `126px` logo + `93px` `"LIKELY OFFICIAL"` status badge on the same single-line flex row as a `truncate` agency name crushes `Federal Polytechnic, Ede` (`scrollW: 170px`) to **`30px` (`"FE..."`)** and `Usmanu Danfodiyo University Teaching Hospital` (`scrollW: 393px`) to **`78px` (`"USMANU D..."`)**. On desktop, varying logo widths (`42px` vs `125px`) also create jagged title alignment down the feed.
- **Why It Is a Problem:** Mobile readers cannot tell which institution is recruiting when scanning `/jobs`.
- **Who Is Affected:** Small-screen mobile users (`320px`–`390px`) and desktop readers scanning `/jobs`.
- **Recommended Solution:** Constrain list-row logos inside a consistent fixed-width container (e.g., `w-12 h-12` or `max-w-[72px]`) and allow agency names to wrap to 2 lines (matching `/search`, which remained readable at `320px`) or place the status badge on a clean metadata sub-row below `<480px`.
- **Evidence:** Live Chrome DOM geometry on `/jobs` at `320×568`: `FPE` logo `126px` + badge `93px` → agency text `clientW: 30px`, `scrollW: 170px` (`"FE..."`); `UDUTH` logo `126px` + badge `45px` → `clientW: 78px`, `scrollW: 393px` (`"USMANU D..."`).

### HIGH-03 — Broken Nigerian Mobile & Webmail Flows on `/contact` (`mailto:` Trap) and `/forgot-password` (Dead-End)
- **Classification:** Confirmed problem
- **Severity:** **High**
- **Exact Page / Component:** `/contact` (`src/routes/contact.tsx:21-34, 146-152`) and `/forgot-password` (`src/routes/forgot-password.tsx:33-44`)
- **What Was Observed:**
  1. `/contact` renders a full 5-field web form (`Send Report`), but submitting executes `window.location.href = "mailto:..."` with no backend API endpoint. Its fallback (`lines 148-150`) is merely another `mailto:` link with **no one-tap `"Copy Email"` or `"Copy Report Text"` button**.
  2. `/forgot-password` states `"Resetting your password by email is not switched on yet"` and sends users to manual email — even though Resend (`server/email.ts`) already sends keyword alert emails. It also fails to remind Google Sign-In users that they can log in directly with Google.
- **Why It Is a Problem:** In Nigeria, most job seekers open links inside WhatsApp, Facebook, or Telegram in-app WebViews or use webmail in Chrome without a configured OS mail handler — meaning `mailto:` silently fails or drops the entire scam report they just typed. Password lockout with no self-service reset causes immediate user abandonment.
- **Who Is Affected:** Users reporting fake recruitment portals, broken links, or locked out of accounts.
- **Recommended Solution:** Back `/contact` with a rate-limited `POST /api/v1/contact` endpoint (delivering via existing Resend integration) AND provide an instant `"Copy email address"` / `"Copy report"` fallback; implement tokenized self-service password reset on `/forgot-password` via Resend and add a `"Signed up with Google? Continue with Google"` shortcut.
- **Evidence:** Live inspection + source `src/routes/contact.tsx:21-34, 146-152`, `src/routes/forgot-password.tsx:33-44`, `server/email.ts`. *(Actual `mailto:` failure on physical Android WebViews is marked Potential/Not verified on hardware; the lack of API persistence and copy fallback is Confirmed.)*

### HIGH-04 — Job Detail Information Architecture, CTA Redundancy, Metadata Contradictions & Logged-Out Save Friction (`/jobs/$jobId`)
- **Classification:** Confirmed problem
- **Severity:** **High**
- **Exact Page / Component:** `/jobs/$jobId` (`src/routes/jobs.$jobId.tsx:490-995`)
- **What Was Observed:**
  1. **Premature Share Bar:** `ShareButtons` sits at `y=361` above the cover image, deadline, and Apply CTA — pushing all key action items below the fold on `320×568`.
  2. **4 Redundant External Apply Links:** The exact same application URL appears 4 times, including **two adjacent buttons inside the Verification card** (`Open official source ›` and `Apply on official site ›`) with mixed arrows (`›` vs `↗`).
  3. **Buried `Save Job` & Dead-End Logged-Out Toast:** `Save Job` sits at `y=3,469px`. Clicking it while signed out displays `"Please sign in to save job listings to your dashboard."` with **no clickable Sign In action/link**.
  4. **Metadata Contradiction (`0038-GA`):** Top summary states `POSITIONS: 5 roles listed below`, immediately followed by `"There are 381 open roles"`.
  5. **Closed Job Copy Contradiction (`0034-GA`):** Keeps active imperative application steps in `"Who can apply?"`, keeps `"How to Apply"` in `<title>`, and says `"there is no application link"` while linking `UDUTH Portal ↗` (`fcc.gov.ng/...`).
  6. **Unbounded Related Section:** `"Other open alerts"` stacks all 12–13 open jobs vertically (`>4,800px` total page height).
- **Why It Is a Problem:** Increases time-to-decision on mobile, creates visual CTA clutter, contradicts factual role counts, confuses readers on closed archival listings, and drops logged-out users who try to bookmark a job.
- **Who Is Affected:** Every applicant reading a recruitment alert.
- **Recommended Solution:** Move `ShareButtons` below the primary action block; pair `Save Job` next to the top Apply CTA (with clickable `Sign in` toast action or `?redirect=` navigation when signed out); keep one Apply CTA per section and link Verification card directly to `/verification/<ref>` + `/contact`; cap `"Other open alerts"` to 3–4 relevant roles; fix `positions_summary` wording (`"5 position groups (381 roles)"`); adapt closed job `<title>` and `Quick answers` to archival past tense.
- **Evidence:** Live Chrome inspection of `/jobs/unizik-awka-recruitment-2026-0038-ga` (`1440×900` & `320×568`) and `/jobs/uduth-sokoto-recruitment-2026-0034-ga`.

### HIGH-05 — Agency Detail Contradicts Closed Listings, Renders Double Arrows & Wrong Directional Copy (`/agencies/$agencyShort`)
- **Classification:** Confirmed problem
- **Severity:** **High**
- **Exact Page / Component:** `/agencies/$agencyShort` (`src/routes/agencies.$agencyShort.tsx:181, 267-320`)
- **What Was Observed:** Live on `/agencies/uduth` (and partially `/agencies/ncs`):
  1. `openJobs` (`line 181`) is computed but never passed to the listing section, so **`CLOSED` job `0034-GA` renders under `<h2>Active Recruitments</h2>`** directly below `"No verified UDUTH opening is currently listed"`, labeled `"Deadline"` instead of `"Closed"`.
  2. Official portal link renders a **double arrow (`uduth.org.ng › ↗` / `updates.customs.gov.ng › ↗`)** (hardcoded `›` inside `<span>` + external `↗` SVG).
  3. `"Is UDUTH recruiting now?"` tells users to `"check the official portal linked below"`, even though the portal link is rendered **above** that box.
  4. Renders two parallel horizontal bottom borders under the job row.
- **Why It Is a Problem:** Directly tells users an agency is NOT recruiting and then immediately lists a job under `"Active Recruitments"`, causing confusion and mistrust.
- **Who Is Affected:** Users verifying whether a specific Nigerian agency is recruiting.
- **Recommended Solution:** Render `openJobs` under `<h2>Active Recruitments</h2>` and `closedJobs` under a separate `<h2>Past / Closed Recruitments</h2>` with `"Closed"` date labels; change `"linked below"` to `"linked above"` (or repeat the link inside the answer card); remove the hardcoded `›` inside `OfficialSourceLink`/portal anchor; remove the duplicate border.
- **Evidence:** Live Chrome DOM and screenshot verification on `/agencies/uduth` and `/agencies/ncs`; confirmed in `src/routes/agencies.$agencyShort.tsx:181, 267-320`.

### HIGH-06 — Blog `3:1` Covers Slice Faces in `16:9` Cards, Non-Clickable Covers, Read-Time Mismatch & Markdown CTA Hazard (`/blog`, `/blog/$slug`)
- **Classification:** Confirmed problem
- **Severity:** **High**
- **Exact Page / Component:** `/blog` (`src/routes/blog.index.tsx:230`), `src/components/BlogCover.tsx:24-32`, `src/lib/blogCovers.ts:42-91`, `/blog/$slug` (`src/routes/blog.$slug.tsx:128, 240-258`)
- **What Was Observed:**
  1. Three covers (`How to write your CV`, `How to build a Telegram bot`, `Official gov.ng recruitment portals`) have `1200×400` (`3:1`) natural dimensions inside `16:9` (`309×174` desktop / `343×193` mobile) `object-cover` cards — clipping ~41% of horizontal artwork and **visibly slicing people's heads/faces in half** on the left edge (also cropped inside `2:1` article header).
  2. All **9/9 cover images** on `/blog` are NOT clickable (`insideLink: false`).
  3. Read-time mismatch: `/blog` card says **`2 min read`** for `how-to-spot-a-fake-nnpc-recruitment`, while the article header says **`4 min read`**.
  4. *(Source-confirmed latent safety hazard)* `blog.$slug.tsx:240-258` automatically promotes any paragraph with 1 URL + `"apply"`/`"register"`/`"official site"` into a prominent emerald `"Open official site ›"` CTA button. *(Live check confirmed none of the 3 inspected articles currently trigger a false scam CTA, but any future scam guide citing a fake domain near `"apply"` will render as an official CTA.)*
- **Why It Is a Problem:** Cropped faces look amateurish and undermine editorial authority; non-clickable card thumbnails break universal web expectations; heuristic CTA lifting creates a serious anti-scam editorial hazard.
- **Who Is Affected:** All blog readers on desktop and mobile, plus content editors publishing scam alerts.
- **Recommended Solution:** Standardize cover aspect ratios (`16:9` or `2:1` artwork matching container, or `aspect-[3/1]` for `3:1` banners) with explicit `width`/`height`; wrap the full blog card / cover image in `<Link>`; share one read-time utility between `/blog` and `/blog/$slug`; remove heuristic link-to-button promotion in `blog.$slug.tsx`.
- **Evidence:** Live Chrome inspection on `/blog` (`1440×900` & `375×667`), `/blog/how-to-spot-a-fake-nnpc-recruitment`, and `/blog/official-gov-ng-recruitment-portals-the-verified-list-for-2026`; source `BlogCover.tsx:24-32`, `blogCovers.ts:42-91`, `blog.index.tsx:230`, `blog.$slug.tsx:240-258`.

### HIGH-07 — Site-Wide Mobile Touch-Target Failures (`<24×24px` WCAG 2.2 AA) & `<16px` Form Inputs (iOS Auto-Zoom Risk)
- **Classification:** Confirmed problem (touch targets & DOM font sizes); Potential problem (physical iOS Safari zoom — `NOT VERIFIED` on iOS hardware)
- **Severity:** **High**
- **Exact Page / Component:** Site-wide across all 10 tested routes (`layout.tsx`, `OfficialSourceLink.tsx`, `agencies.index.tsx`, `jobs.index.tsx`, `blog.index.tsx`, `jobs.$jobId.tsx`, `sign-in.tsx`, `search.tsx`, `contact.tsx`)
- **What Was Observed:** Live bounding-box measurement at `375×667` confirmed **11 to 76 interactive elements `< 24×24 px`** (WCAG 2.2 AA SC 2.5.8 failure) on every tested page:
  - `/agencies`: **76 / 83 `<24px`** (all 65 `View profile ›` links are `75×20px` + 11 footer links `16px` tall)
  - `/jobs`: **23 `<24px`** (all 12 `Official source ↗` links `91×17px` + 11 footer links; filter selects `35px`, Sort `27px`)
  - `/blog`: **21 `<24px`** (all 9 `Read article ›` links `72×16px` + 11 footer links)
  - `/` & `/jobs/unizik-...`: **19 `<24px`** each (`View details ›` `85×18px`, `Save Job` `80×21px`, breadcrumbs `15px` tall, footer links `16px` tall)
  - `/sign-in`: **14 `<24px`** (including `16×16px` eye button & `Forgot password? ›`)
  - Additionally, form inputs/selects across `/`, `/jobs`, `/agencies`, `/search`, `/contact`, and `/sign-in` use `12px–14px` computed font size (`text-xs`/`text-sm`), which triggers iOS Safari viewport auto-zoom on focus.
- **Why It Is a Problem:** Frustrates thumb navigation on mobile devices, increases mis-taps on tightly packed links, fails WCAG 2.2 AA SC 2.5.8, and degrades mobile form typing on iOS.
- **Who Is Affected:** All mobile/touch users (majority of Nigerian web traffic) and motor-impaired users.
- **Recommended Solution:** Make agency and blog cards full clickable targets (`stretched-link` pattern); add vertical padding (`py-1.5` / `min-h-[36px]–[44px]`) to standalone action links, `OfficialSourceLink`, breadcrumbs, and footer links; raise mobile form input/select font size to `text-base sm:text-sm` (`16px` on `<640px`).
- **Evidence:** Live Chrome `375×667` interactive geometry table across all 10 routes (Section 2.2 / touch-target logs).

### HIGH-08 — `/privacy` Bottom CTA `0px` Horizontal Collision (`768px`, `1440px`, `1920px`)
- **Classification:** Confirmed problem
- **Severity:** **High**
- **Exact Page / Component:** `/privacy` (`src/routes/privacy.tsx:143-149`)
- **What Was Observed:** At `768×1024`, `1440×900`, and `1920×1080`, the `"Email us ›"` pill (`right: 479px`) directly touches `"Read the Terms of Service ›"` (`left: 479px`) with **`gapX: 0 px`**. *(At `320px` and `375px`, they stack cleanly with `gapY: 24px`.)*
- **Why It Is a Problem:** Visibly broken layout on the site's legal compliance page directly harms perceived professionalism and trust.
- **Who Is Affected:** Tablet and desktop visitors reading the Privacy Policy.
- **Recommended Solution:** Wrap both links in `<div className="mt-8 flex flex-wrap items-center gap-4">`.
- **Evidence:** Live Chrome bounding-box measurements at `768×1024`, `1440×900`, and `1920×1080` (`Email us ›` `right: 479`, `Read the Terms of Service ›` `left: 479`, `gapX: 0`); confirmed in `src/routes/privacy.tsx:143-149`.

### HIGH-09 — Structural Accessibility Violations: Missing `<header>`, Invalid `<dl>`, Skipped Headings, Missing Widget ARIA & Zero Reduced-Motion Support
- **Classification:** Confirmed problem
- **Severity:** **High**
- **Exact Page / Component:** Site-wide (`layout.tsx`, `styles.css`, `index.tsx`, `jobs.index.tsx`, `agencies.index.tsx`, `search.tsx`, `blog.$slug.tsx`, `faq.tsx`, `dashboard.tsx`, `privacy.tsx`)
- **What Was Observed:**
  1. **Missing `<header>` landmark (`header: 0`)** site-wide (`<nav>` is mounted directly without `<header>` or `aria-label="Primary"`).
  2. **Invalid HTML5 `<dl>` structure on `/` (`index.tsx:653`):** Renders `<dd>` before `<dt>` inside each stat `<div>` (should be `<dt>` then `<dd>`, reversed visually with CSS `flex-col-reverse`).
  3. **Skipped heading levels (`H1 → H3`):** Confirmed live on `/jobs`, `/agencies`, `/search`, `/blog/*` (all 7 static articles start at `###`, zero `##`), `/dashboard` (source), and via footer `<h3>` on pages without `<h2>` (`/faq`, `/sign-in`, `/register`, `/shamsuddeen`). Error states (`jobs.$jobId.tsx:453`, `agencies.$agencyShort.tsx:149`, `verification.$jobId.tsx:94`) omit `<h1>`.
  4. **Missing ARIA & invalid HTML5 nesting:** `/dashboard` tabs lack `role="tablist"`/`role="tab"`/`aria-selected` and nest `<h4>`/`<p>` inside `<button>` (`dashboard.tsx:551-587`); `/search` mobile `"Filters"` button lacks `aria-expanded` (verified `null` live); `/faq` questions aren't wrapped in `<h2>` and lack `aria-controls`; breadcrumbs use `<div>` instead of `<nav aria-label="Breadcrumb"><ol>`; `/privacy` table omits `<caption>` and `<th scope="col">`; `blog.$slug` loading, `dashboard` auth-check, and `ErrorComponent` omit `id="main-content"`.
  5. **Zero `prefers-reduced-motion` support:** Zero `@media (prefers-reduced-motion: reduce)` rules in `src/styles.css` or `motion-reduce:` utilities anywhere, leaving `.pulsing-dot`, `animate-pulse`, `animate-in`, and `behavior: "smooth"` active for vestibular-sensitive users.
- **Why It Is a Problem:** Breaks landmark navigation, heading-outline scanning, and custom widget interaction for assistive-technology users, and ignores OS reduced-motion preferences (WCAG 1.3.1, 2.3.3, 4.1.2).
- **Who Is Affected:** Screen-reader users, keyboard navigators, and vestibular/motion-sensitive users.
- **Recommended Solution:** Wrap `<Nav>` in `<header>` with `<nav aria-label="Primary">`; fix `<dl>` order with `flex-col-reverse`; normalize `H1 → H2 → H3` across listing/article/footer/error views; add proper WAI-ARIA tablist/accordion/breadcrumb/disclosure attributes and fix `<button><h4>` nesting; add a global `@media (prefers-reduced-motion: reduce)` block in `src/styles.css` and check `matchMedia` before JS smooth-scrolling.
- **Evidence:** Live Chrome DOM landmark/heading/ARIA checks across 26 routes + source audit (`styles.css`, `layout.tsx:138,411`, `index.tsx:653`, `search.tsx:300`, `faq.tsx:109`, `dashboard.tsx:264-356, 551-587`, `blogData.ts`).

### HIGH-10 — CSS Cascade Bugs & Dark-Mode Surface Collapse (`src/styles.css`)
- **Classification:** Confirmed problem
- **Severity:** **High**
- **Exact Page / Component:** `src/styles.css:21-26, 66-93, 180` and 15+ routes using `bg-muted/50 dark:bg-muted/20`
- **What Was Observed:**
  1. **Unlayered `img, svg, video, canvas { max-width: 100%; height: auto; }` (`styles.css:78-81`):** Placed outside `@layer base`. In Tailwind CSS v4, unlayered declarations beat `@layer utilities`, silently overriding utility height classes (`h-14`, `size-[28px]`, `h-16`) on non-square images/SVGs unless inline `style={{ height }}` is passed.
  2. **Dead `@theme` font-size tokens (`styles.css:21-26`):** Defines `--font-size-xs` through `--font-size-3xl`, which Tailwind CSS v4 ignores (v4 requires `--text-*`), so the intended type scale never activates.
  3. **Dark-mode `--muted` surface collapse (`styles.css:180`):** `--muted` in `.dark` is `rgba(63, 182, 142, 0.08)` (`8%` alpha). Combining it with `dark:bg-muted/20` multiplies opacity (`0.08 × 0.20 = 1.6%` alpha), causing panels like `"Government recruitment is 100% free"` and search/filter cards to visually vanish into `#0c1015`.
- **Why It Is a Problem:** Causes subtle dark-mode legibility/grouping loss across 15+ pages and creates unpredictable CSS specificity traps whenever developers apply Tailwind height or font-size utilities.
- **Who Is Affected:** Dark-mode readers and frontend maintainers.
- **Recommended Solution:** Move the media reset inside `@layer base`; rename `--font-size-*` to `--text-*` (after checking visual impact on existing `text-lg`/`text-2xl`/`text-3xl` usages); change `.dark --muted` to an opaque or higher-contrast surface (`#141b24`) or standardize dark cards on `dark:bg-card` / `dark:bg-white/[0.04]` without nested `/20` opacity multiplication.
- **Evidence:** Confirmed live in Chrome dark mode on `/` (`"Government recruitment is 100% free"` panel nearly indistinguishable from `#0c1015`) and verified in `src/styles.css:21-26, 78-81, 180`.

### HIGH-11 — Unsynced Filter/Page URLs, Client-Side-Only Sorting & Duplicated Search Architecture (`/jobs` vs `/search`)
- **Classification:** Confirmed problem
- **Severity:** **High**
- **Exact Page / Component:** `/jobs` (`src/routes/jobs.index.tsx`) and `/search` (`src/routes/search.tsx`)
- **What Was Observed:**
  1. Changing Page, Status, Category, or Search on `/jobs` (and filters on `/search`) never updates the URL query string (`location.href` stays `/jobs` or `/search?q=`), so filtered views cannot be shared/bookmarked and Browser Back resets everything.
  2. Changing `Sort` to `Nearest Deadline` on `/jobs` fires **zero API calls** — it only sorts the 12 items currently loaded on Page 1 (missing items on Page 2) and places `CLOSED` `UDUTH Sokoto` (`9 Dec`) above open `NOH Igbobi` (`28 Dec`).
  3. `/jobs` and `/search` query the exact same endpoint (`api.getPublicJobs`) with the exact same 4 filters + sort, yet ship two completely divergent UIs (`1184px` vs `1280px`, `300ms` vs `400ms` debounce, `12` vs `50` page size, different cards, different radii), while `/search` is absent from both `<Nav>` and `<Footer>`.
- **Why It Is a Problem:** Breaks basic job-board navigation workflows (Back button, sharing filtered lists on WhatsApp), produces inaccurate deadline sorting, and doubles UI maintenance burden.
- **Who Is Affected:** All job seekers filtering, sorting, and sharing vacancies.
- **Recommended Solution:** Sync `/jobs` filter/sort/page params to TanStack Router search params (`validateSearch`); perform sorting server-side and always sort open/active jobs ahead of closed jobs under `Nearest Deadline`; consolidate `/search` and `/jobs` around one unified filter/result component (redirecting or aliasing `/search?q=...` cleanly).
- **Evidence:** Live Chrome interactive network + URL checks on `/jobs` (`Health + Nearest Deadline` placed closed `UDUTH` first; `Page 2` / `Status=closed` kept URL at `/jobs`) and `/search`.

### HIGH-12 — Broken Social Preview `og:image` on Migrated SVG Media, Uncached `/api/v1/media/*` in Service Worker & `/telegram` Government-Impersonation Risk
- **Classification:** Confirmed problem
- **Severity:** **High**
- **Exact Page / Component:** `src/components/SeoHead.tsx:46-48`, `public/service-worker.js:23-31, 85`, `/telegram` (`src/routes/telegram.tsx:48-87`)
- **What Was Observed:**
  1. **`SeoHead.tsx:46-48`:** `resolveSocialImage()` falls back to `/og-share.png` ONLY when `pathname.endsWith(".svg")`. Migrated covers at `/api/v1/media/job-cover/0038-GA?v=...` and `/api/v1/media/blog-cover/...` have no `.svg` extension despite serving `Content-Type: image/svg+xml` — so `og:image` and `twitter:image` emit SVG URLs that WhatsApp, Telegram, X, Facebook, and LinkedIn fail to render.
  2. **`public/service-worker.js:85`:** Skips all `/api/` paths, meaning migrated logos and covers under `/api/v1/media/*` are never cached by the Service Worker for repeat/offline mobile visits, while lines `23-31` eagerly pre-cache `119.9 KB` `icon-512.png` on every first visit.
  3. **`/telegram` (`telegram.tsx:48-87`):** Repeats `"Official"` 6 times (`Official Telegram Bot Verification`, `Official Bot Username`, `official website`, `Official Channel`) directly beside **`@govalerts_bot`** with **no** independence disclaimer in `<main>`, and never documents the bot's actual commands (`/latest`, `/agencies`, `/verify <url>`, `/help`).
- **Why It Is a Problem:** Nigerian recruitment alerts spread primarily through WhatsApp and Telegram shares — broken social preview cards severely reduce click-through trust; missing media caching wastes repeat mobile data; `"Official"` + `@govalerts_bot` without an inline independence notice risks misrepresenting RecruitmentAlert as a government channel.
- **Who Is Affected:** Users sharing alerts on WhatsApp/Telegram, repeat mobile visitors, and visitors landing on `/telegram`.
- **Recommended Solution:** Serve raster WebP/PNG (not SVG) for job/blog covers OR detect `/api/v1/media/(job-cover|blog-cover)` SVG assets in `SeoHead.tsx` and fall back to `/og-share.png` (or rasterize OG variants); cache immutable `/api/v1/media/*` (with `?v=`) in Service Worker and drop `icon-512.png` from eager precache; add a prominent non-affiliation banner and command reference to `/telegram`, softening `"Official"` to `"Verified RecruitmentAlert Telegram"`.
- **Evidence:** Confirmed in `src/components/SeoHead.tsx:46-48`, `public/service-worker.js:23-31, 85`, `src/routes/telegram.tsx:48-87`, and live `/telegram` inspection. *(Note: Live Chrome proved `/api/v1/media/*` SVG images rendered HTTP `200` with `0` CSP violations in Chromium; however, strict CSP browsers blocking `data:` inside `default-src 'none'` remains a **Potential problem** until assets are converted from base64-SVG to pure raster WebP/PNG.)*

---

## 7. Medium- and Low-Priority Improvements

### 7.1 Medium-Priority Confirmed Issues (`MED-01` – `MED-12`)

| ID | Page / Component | Classification | Observation & Impact | Recommended Solution & Evidence |
|---|---|---|---|---|
| **MED-01** | `/agencies` (`agencies.index.tsx`) | Confirmed problem | Hardcoded `"All Categories ▾"` inside native `<select>` produces double chevrons; 65 agency cards aren't clickable (only `View profile ›` works); 65 lazy logos omit explicit `width`/`height` (14 on `/`). | Remove `▾` from `<option>`; make entire card a link; set explicit `width`/`height` on `AgencyLogo`/`AgencyCrest` (`Live DevTools: 65 lazy-image dimension issues`). |
| **MED-02** | `/verification/0038-GA` (`verification.$jobId.tsx`) | Confirmed problem | Duplicate acronym **`Nnamdi Azikiwe University, Awka (UNIZIK) (UNIZIK)`**; summary grid uses `sm:grid-cols-3` for 2 cells (33% empty space); duplicates deadline rows; stays bright green when closed; references undefined CSS class `animate-interactive` (`:226`); raw URL link text. | Deduplicate acronym if already inside `agency_name`; change to `sm:grid-cols-2`; show closed banner on expired jobs; remove `animate-interactive`; format source link label (`Live verified on /verification/0038-GA`). |
| **MED-03** | Site-wide Navigation & Discovery (`layout.tsx`, `index.tsx`, `blog.index.tsx`, `faq.tsx`, `telegram.tsx`) | Confirmed problem | Homepage has no Blog/Guides section; `<Footer>` omits `/blog` index (links only to 1 NNPC article) and `/search`; mobile drawer duplicates `/verification`; `/blog` scam CTA routes to `/agencies` instead of `/contact`; `/faq` & `/telegram` mention `"Contact page"` as unlinked text. | Add a 3-card Guides strip on `/`; add `/blog` & `/search` to `<Footer>`; remove duplicate mobile drawer link; link `/blog` scam CTA & inline mentions to `/contact` (`layout.tsx:287,356,382`, `blog.index.tsx:272`). |
| **MED-04** | Dark Mode & Visual Framing (`AgencyLogo.tsx`, `index.tsx`, `jobs.$jobId.tsx`, `sonner.tsx`) | Confirmed problem | 12 hero agency tiles stay pure white (`bg-white`) on `#0c1015` dark ground; wide horizontal wordmarks (`CBN`, `INEC`, `NSCDC`) squash to `10–15px` tall in `69×64` tiles; inconsistent logo framing (`Claretian` baked white box vs transparent `ADSPHCDA`; `UNIZIK` dark chip on light mode); `StatusBadge` `new`/`warning` dots lack `dark:` colors; 12+ CTAs use `focus-visible:outline-[#0a5c38]` without `dark:` override; `Sonner` toaster doesn't sync `.dark`. | Tone dark crest tiles (`dark:bg-white/90` with subtle border or adaptive padding) and use wider rectangular slots for horizontal wordmarks; add `dark:` colors to `StatusBadge` dots and CTA focus outlines; sync `Toaster theme` to `.dark` (`Live dark mode check + AgencyLogo.tsx:70, index.tsx:288-295, sonner.tsx:7`). |
| **MED-05** | `/jobs` & `/search` Filter/List Polish | Confirmed problem | `/jobs` location dropdown mixes `"Bauchi State"`/`"Ogun State"` with bare names (`"Lagos"`, `"Abia"`); double reset buttons in 0-result state; non-windowed desktop pagination (`1..N`); mixed `← Previous` / `Next ›` arrows; `<h3>` job titles on `/` and `/jobs` aren't clickable; `/search` cramped 4-line `Found`/`Sort` row at `320px` and permanently visible row-2 `Clear Filters`. | Normalize state names in API/UI; show 1 reset CTA; add windowed pagination (`1 … 4 5 6 … N`); standardize chevron glyphs (`‹` / `›`); link `<h3>` job titles; stack `/search` `Found`/`Sort` on `<480px` and render `Clear Filters` only when `hasActiveFilters` (`Live verified at 320px & 1440px`). |
| **MED-06** | Homepage Layout & Copy (`index.tsx:447, 553, 653, 704`) | Confirmed problem | `"Never miss a closing date"` card (`max-w-3xl`, `768px`) is left-aligned inside `1,184px` container leaving a `416px` desktop void, and says `"when a matching opening is published"` with no keyword entered; category pill bar fade mask dims rightmost visible chip even without overflow; `LiveStats` squeezes 3 columns into `85px` each at `320px`. | Center (`mx-auto`) or expand Alerts card into a balanced 2-column strip with homepage-specific copy; apply scroll fade mask only when overflowing; allow `LiveStats` clean wrapping (`grid-cols-1 sm:grid-cols-3` or compact 3-col labels) (`Live verified at 320px, 1440px, 1920px`). |
| **MED-07** | Auth & Dashboard Consistency (`/sign-in`, `/register`, `/dashboard`) | Confirmed problem | `/sign-in` vs `/register` layout drift (Google button bottom vs top, no `"or"` divider, icons in inputs on register only, Confirm Password lacks eye toggle, password rules `>=8 + digit` vs `>=8` on `/dashboard`); `/dashboard` flashes bare `"Loading..."` before redirect, drops `?redirect=`, doesn't sync `?tab=` to URL, traps Google-only users on Change Password, uses `safeFormatDate(deadline)` instead of `closingLabel()`, and lacks self-service NDPA delete/export UI. | Standardize auth card layout (`Google` + `"or"` divider + consistent inputs/toggles + unified password rule); add `?redirect=` flow; show clean Nav/skeleton while checking session; sync `?tab=`; use `closingLabel()` on saved jobs; allow Google-only accounts to set password or skip current password; add NDPA export/delete controls (`Live + source dashboard.tsx:201-755`). |
| **MED-08** | Content, Legal & Brand Drift (`privacy.tsx`, `terms.tsx`, `shamsuddeen.tsx`, `blogData.ts`, `agenciesData.ts`) | Confirmed problem | Legacy `"GovAlerts"` / `@govalerts_bot` / `-GA` mixed with `RecruitmentAlert`; `FIRS` vs `NRS` split; unreferenced `@RecruitmentAlertNG` in `twitter:site`; launch timeline contradiction (`shamsuddeen.tsx` "December 2026" vs July 2026 blog posts); tech-stack contradiction (`Turso` vs `Django/PostgreSQL`); `privacy.tsx` cites `NDPR Art. 2.2` instead of **NDPA 2023 s.25** and claims unimplemented Telegram chat-ID storage; conflicting FCSC & NPF URLs across repo files; `"Free AI Course"` filed under `Recruitment Guides`. | Audit & align brand name, official portal URLs (single source of truth in `nigeria_portals.json`/DB), launch/policy dates, and NDPA 2023 s.25 citation; remove phantom Telegram DM claims from `/privacy`; move AI course to `Tech Guides` (`Source verified across cited files`). |
| **MED-09** | Logo Disclosure, Alt Text & Decorative SVGs (`layout.tsx`, `AgencyLogo.tsx`, `BlogCover.tsx`, 30+ SVGs) | Confirmed problem | `agencyLogos.ts:7-9` notes logos are for identification only (not endorsement), yet **nowhere in the UI is this shown**; `AgencyLogo.tsx:43,55` sets `alt="${short} official logo"` even on initials monogram fallbacks; `<Logo />` repeats `alt="RecruitmentAlert"` right beside `"RecruitmentAlert"` text; 30+ decorative SVGs omit `aria-hidden="true"`; repeated `"View details ›"` / `"Remove"` / `"Read article ›"` links lack context `aria-label`s. | Surface a concise footer/directory logo-identification note; use `aria-hidden="true"` on monogram fallbacks & `<Logo />` image (`alt=""`); add `aria-hidden="true"` to decorative icons and contextual `aria-label`s to repeated card actions (`Source verified across 15+ files`). |
| **MED-10** | Design-System Fragmentation (`styles.css`, `src/routes/*`, `src/components/*`) | Confirmed problem | 280× `#0a5c38` & 240× `#3fb68e` hardcoded hexes bypassing CSS tokens; 2 conflicting palettes (Public emerald vs Admin `#0e311d`/`#d3ab56`); 8 container `max-w-*` widths; 12 border radii; 7 `<h1>` scales; 4 primary button recipes; 4 duplicated job-row implementations; `AgencyLogo` vs `AgencyCrest` ~90% duplicated; skeleton-to-loaded layout mismatches (`JobCardSkeleton` 3-col → 1-col; `agencies.index` 4-col → 3-col; `jobs.$jobId` `1184px` → `720px`). | Consolidate tokens & primitives incrementally (see Section 10) without replacing the stack (`Full repo grep & component audit`). |
| **MED-11** | Asset & Client Bundle Hygiene (`public/*`, `index.tsx`, `src/components/ui/*`) | Confirmed problem | 77/78 SVGs in `public/` (`1.54 MB`) are base64-wrapped rasters (~33% wire inflation); `apple-touch-icon.png` (`24.6 KB`, `180×180`) loads on every page for a `28–32px` header mark; 374-line stale 2024 `agenciesData.ts` (with fake `"2 mins ago"` timestamps & misclassified `NIMC`/`NAF`/`NCS`) is bundled into homepage JS; 45 of 46 `src/components/ui/*` shadcn files are unused. | Convert raster-in-SVG assets to native WebP/PNG; use a lightweight `64×64` PNG/SVG brand mark in `<Nav>`/`<Footer>`; remove unused `agenciesData.ts` homepage import; prune unused shadcn primitives when refactoring (`Public inventory + index.tsx:4,573`). |
| **MED-12** | Blog Attribution, Sources & Markdown Coverage (`blog.$slug.tsx`, `blogData.ts`) | Confirmed problem | 3 July 2026 recruitment guides lack `Sources` & `Last verified` dates; `blog.$slug.tsx` hardcodes `"SY"` + Founder bio regardless of author and doesn't link to `/shamsuddeen`; custom markdown parser drops `####`, blockquotes, and tables as raw text; `how-to-spot-a-fake-nnpc-recruitment` lacks internal links to `/agencies/nnpc`, `/jobs`, or `/verification`. | Add `Last verified` & `Sources` to all guides; link author card to `/shamsuddeen` and derive initials dynamically; add blockquote/table/`h4` rendering; interlink scam articles to agency & verification pages (`Live + blog.$slug.tsx:308-344, 585-597`). |

### 7.2 Low-Priority Confirmed Issues (`LOW-01` – `LOW-07`)

- **LOW-01 (`/shamsuddeen`, Confirmed):** Bio shifts from 3rd-person (`"He built..."`, `lines 59-65`) to 1st-person (`"I am available..."`, `line 68`), and LinkedIn handle uses `shamsuddeiin` (`-eiin`) vs `shamsuddeein` (`-eein`) on GitHub/X — verify and standardize.
- **LOW-02 (`/contact`, Confirmed):** Required inputs omit visual `*` or `(optional)` indicators; `SUBJECT / PORTAL URL` placeholder clips slightly at right edge and defaults to `"e.g., Account sync issue"` even when `"Broken official link"` is chosen.
- **LOW-03 (`/sign-in`, Confirmed):** `Forgot password? ›` (`sign-in.tsx:97`) sits in keyboard `Tab` order between Email (`Tab #1`) and Password (`Tab #3`), interrupting linear form entry (place below password or after Sign In).
- **LOW-04 (`/verification`, Confirmed):** Redundant step labeling (`01` + `STAGE 1`) and no inline legend defining `Verified Active` vs `Likely Official` statuses.
- **LOW-05 (`404`, `ErrorComponent`, `offline.html`, Confirmed in source / 404 live):** 404 page offers only `"Go home"` (add `/jobs`, `/agencies`, `/search`); `ErrorComponent` drops `<Nav />`, `<Footer />`, and `id="main-content"`; `offline.html` unconditionally marks `/` and `/jobs` `"Available →"`, prints ALL-CAPS hyphenated slugs, and uses low-contrast `#f43f5e` (~3.4:1).
- **LOW-06 (`/admin/login` & `/admin`, Confirmed `/admin/login` live, `/admin` source):** `/admin/login` lacks a `"Back to Home"` link; `admin.tsx:174, 287` mounts two `<ThemeToggle />` instances with desynced React state; `admin/ConfirmDialog.tsx` omits focus trapping & scroll lock (unlike `AccessibleModal`).
- **LOW-07 (PWA & Code Hygiene, Confirmed in source):** `/login` omitted from `robots.txt` & SW `PRIVATE_PREFIXES`; `icon-maskable.png` omitted from SW precache; Android push `badge` uses full-color `/icon-192.png` instead of a monochrome mask; `Divider` is duplicated 3×; `jobs.$jobId.tsx:662` hand-rolls a back button instead of `<BackButton />`.

### 7.3 Potential Problems & Optional Enhancements (Distinct from Confirmed Defects)

- **Potential Problem — Cross-Browser CSP on Base64-SVG Media:** `/api/v1/media/*` serves `Content-Security-Policy: default-src 'none'; sandbox` (`server/api.ts:980`). While live Chrome rendered all migrated SVGs cleanly (`200 OK`, `0` CSP errors), stricter SVG/CSP implementations (e.g., Firefox/Safari edge cases) can block embedded `data:` rasters inside SVGs. Converting migrated images to native WebP/PNG resolves both the 33% bloat and any future CSP risk.
- **Potential Problem — Acronym-to-Logo Fallback Drift:** `FIRS`, `FMH`, `FME`, `FMA` in `data/nigeria_portals.json` / `agenciesData.ts` do not match `LOCAL_LOGO_SLUGS` (`nrs`, `fmoh`, `fmoe`, `fmard`) and will fall back to monogram initials if seeded verbatim; `server/content-system.ts:308-329` keys `agencyByKey` by raw lowercased acronym instead of `agencyLogoSlug()`.
- **Enhancement — Agency-Specific Email Alerts:** Add an inline keyword/agency email subscription box inside the 0-job empty state on `/agencies/$agencyShort` (currently Telegram-only).
- **Enhancement — FAQ Search & Expand All:** Add quick keyword filtering and `"Expand all"` to `/faq`.
- **Enhancement — Web Push Preference Control:** Expose an explicit Web Push opt-in/opt-out toggle inside `/dashboard` Settings instead of coupling push solely to `PwaInstallPrompt`.
- **Enhancement — Generic Coat-of-Arms Substitution:** `fmard.svg`, `fmw.svg`, `bauchi-jsc.svg`, and `ogunteach.svg` currently use federal/state coats of arms; replace with agency-specific crests if/when official marks become available.

---

## 8. Positive Findings (Preserve These Strengths!)

1. **Zero Horizontal Page Overflow Across All 8 Viewports (`320px`–`1920px`):** All 11 tested routes held `scrollWidth <= innerWidth` cleanly, with intentional horizontal scroll containers (`overflow-x: auto`) working properly on the `/privacy` data table and homepage category strip.
2. **Rock-Solid Live Runtime Stability:** Across all 26 inspected public routes, Chrome recorded **0 site JS errors, 0 failed network requests, 0 CSP violations, and 0 broken images**.
3. **100% Real Agency Logo Coverage Live (`65/65`):** Every agency in `/agencies` rendered a real logo image with zero initials fallbacks, Clearbit URLs cleanly sanitized out, and `darkChip` handling for white wordmarks (`NSCDC`, `FMOE`, `NUC`).
4. **Strong SSR, SEO & HTTP Correctness:** Clean SSR HTML hydration (`CLS = 0`, cold `TTFB: 302ms`, `LCP: 1,388ms`), genuine HTTP `404` on invalid URLs, clean `/login` → `/sign-in` redirect, valid `robots.txt` and `sitemap.xml` (100 URLs), and FOUC-preventing inline theme initialization.
5. **Calm, Credible Editorial Tone:** Zero intrusive ads, zero clickbait pop-ups, zero generic stock photos, restrained borders and whitespace, and very comfortable blog article readability (`680px` measure, `17px/1.7`).
6. **Domain-Specific Honesty:** Clear `Applications closed` disabled buttons on closed jobs, Lagos-timezone closing logic (`Africa/Lagos`), honest `Exact closing unconfirmed — apply well before ...` phrasing, paper-only application handling, and `OfficialSourceLink`'s explicit `"NO DIRECT LINK"` state.
7. **Good Baseline Accessibility & Micro-Interactions:** Working `Skip to main content` link (`__root.tsx:154`), exemplary `ThemeToggle` focus ring, strong primary contrast in both light (`8.07:1` CTA) and dark (`16.2:1` body, `7.54:1` dark emerald), accessible `AccessibleModal` (Escape, focus trap, focus restoration), clean `Copy link` toast/state toggle, responsive Google Sign-In GSI iframe (`247×44px` at `320px`), live `aria-live="polite"` password validation checklist on `/register`, and clean mobile `/jobs` pagination (`Page 1 of 2`).

---

## 9. Recommended Design Improvements & Competitive Benchmarking

### 9.1 Concrete Before → After Improvements

#### 1. Navigation Bar (Tablet `768px` & Mobile `320px`/`375px`)
- **Before:** Desktop horizontal nav triggers at `md:` (`768px`), causing `🌙` + `Blog` + `Sign In` to collide by `13px`/`2px`. Mobile drawer renders `650px` tall with `overflow-y: visible` inside a `sticky` header, clipping `FAQ`, `Privacy Policy`, and `Terms of Service` off-screen while duplicating `Verification`.
- **After:** Keep hamburger drawer through `lg:` (`1024px`) so `768px` tablets get clean, uncrowded navigation; constrain drawer to `max-h-[calc(100dvh-52px)] overflow-y-auto` with a click-away scrim, remove the duplicate `Verification` entry, and give all drawer links `min-h-[44px]`.

#### 2. Homepage Hero, Agency Pills & Listings Feed (`/`)
- **Before:** H1 says `"Nigerian government job openings"` (zero non-affiliation line above the fold); 7 static agency tags all trigger 0-result states below the fold with no scroll; `"All categories"` shows only 2 of 12 open jobs and duplicates `ADSPHCDA`; `"Never miss a closing date"` sits left-aligned (`768px` in `1,184px`); no Blog/Scam Guides section.
- **After:**
  - Refined H1 + subcopy covering Federal, State & Selected Employers + 1-line muted badge: `"Independent recruitment alert platform — not affiliated with any government agency"`.
  - Turn the 7 agency pills into direct `/agencies/<slug>` quick-verification links (labeled `"Check popular agencies:"`) OR dynamically populate search tags from active hiring agencies/categories so clicks never dead-end.
  - Display `6–8` open listings under `"All categories"` (deduplicated from `"Closing soon"`), with clickable `<h3>` titles.
  - Center/full-width the `"Never miss a closing date"` card with clear copy (`"Get weekly alerts or track a specific agency"`), and add a 3-card **Guides & Scam Safety** section right above the footer.

#### 3. Job Detail Above-the-Fold Hierarchy (`/jobs/$jobId`)
- **Before (`320×568`):** Back → Breadcrumb → Title → Logo → **2-row Share pills** → Cover Image → Metadata & Apply CTA pushed completely below the fold; `Save Job` buried at `y=3,469px`; two identical Apply buttons side-by-side inside Verification; 0 link to `/verification/<ref>`; 12–13 stacked `"Other open alerts"`.
- **After (`320×568` & Desktop):**
  - Top Action Cluster immediately after Title + Agency + Status Badge: **Deadline + Official Source Domain + Primary `Apply on official site ↗` CTA + `Save Job` button** (clickable Sign-In redirect when logged out) — visible above the fold on mobile!
  - Cover Illustration → `Quick answers` (clearly labeled `"RecruitmentAlert Summary"`) → `Verification` box (single `"View full verification report ›"` link to `/verification/<ref>` + `"Report broken or suspicious link"` to `/contact` — no duplicate Apply button) → `Recruitment Details` → `ShareButtons` bar → max **4** related openings + `"View all open alerts ›"`.

#### 4. Agency Profile Active vs Past Listings (`/agencies/$agencyShort`)
- **Before (`/agencies/uduth`):** Portal link renders `uduth.org.ng › ↗`; answer card says `"check the official portal linked below"` (it's above); `<h2>Active Recruitments</h2>` immediately lists a `CLOSED` job under `"No verified opening"`.
- **After:** Single clean external icon (`uduth.org.ng ↗`); answer card links directly to the official portal inline (no directional mismatch); split `<h2>Active Recruitments (0)</h2>` (empty state with both Telegram **and** email alert signup for UDUTH) from `<h2>Past / Closed Recruitments (1)</h2>` labeled `Closed 9 Dec 2026`.

#### 5. Contact & Scam Desk (`/contact`)
- **Before:** 5-field web form silently invokes `window.location.href = "mailto:..."` with no server delivery and no copy button.
- **After:** Submits directly to `POST /api/v1/contact` (via Resend) with instant confirmation receipt + fallback `"Copy support email"` and `"Copy formatted report"` buttons so users on restricted mobile WebViews never lose a scam report.

---

### 9.2 Competitive Product Benchmarking (Phase 11)

> *Note: External patterns below are clearly separated from confirmed defects on RecruitmentAlert. Only patterns that fit RecruitmentAlert's Nigerian audience, trust mission, and lean architecture are recommended.*

| Platform | Relevant Pattern Worth Adapting | Why It Fits RecruitmentAlert (Without Overbuilding) |
|---|---|---|
| **GOV.UK / Civil Service Jobs (UK)** | Ultra-clear status & closing-date summary card at the very top of every vacancy; strict separation of official facts vs guidance; restrained accessible contrast (`≥4.5:1`) with zero `opacity` dimming on closed records. | Directly matches RecruitmentAlert's calm editorial voice and fixes the job detail above-the-fold hierarchy (`HIGH-04`) and closed-card contrast (`CRIT-07`). |
| **USAJOBS** | Consistent, scannable metadata summary block (Open/Close dates, Agency, Location, Hiring Path) + explicit `"This job is closed"` top banner that hides active apply steps while preserving archival reference. | Directly solves closed-job copy contradictions (`0034-GA`) and `Active Recruitments` vs `Past Recruitments` separation on agency pages (`HIGH-05`). |
| **Indeed / LinkedIn Jobs** | URL-synced filter/sort/page state (so Back & sharing always preserve context), full clickable job/company cards (no tiny target hunting), and `Save` button placed directly beside `Apply` with seamless return-to-job login (`?redirect=`). | Solves `HIGH-07` (`/agencies` `76/83` touch targets), `HIGH-11` (unsynced URLs), and `HIGH-04` (buried `Save Job` + logged-out toast dead-end). |
| **Jobberman Nigeria / MyJobMag** | Mobile-first lightweight cards with compact logo frames (`40–48px` fixed box) so long Nigerian institution names wrap cleanly at `320px`–`375px`, plus prominent WhatsApp/Telegram share previews with reliable raster OG cards. | Directly addresses Nigerian low-bandwidth constraints (`CRIT-04`), `320px` agency-name truncation (`HIGH-02`), and broken SVG `og:image` previews (`HIGH-12`). |

*Patterns explicitly NOT recommended:* Heavy client-side SPAs, ad banners, forced login walls before viewing official portals, cluttered multi-panel split-screen job readers, or fake `"Verified 100% Guaranteed"` trust seals.

---

## 10. Component and Design-System Recommendations

All recommendations below **preserve the existing stack** (TanStack Start, React 19, Vite 8, Tailwind CSS v4, Drizzle/Turso, grammY) without introducing new UI frameworks.

### 10.1 Preserve As-Is (or with Targeted Polish)
- **`AccessibleModal.tsx`:** Well-engineered Escape handling, focus trap, focus restoration, and ARIA. Reuse it to replace the bare modal logic inside `admin/ConfirmDialog.tsx`.
- **`OfficialSourceLink.tsx`:** Strong domain primitive; simply raise disabled text contrast (`text-muted-foreground` instead of `/50`), add `py-1.5` touch padding, and remove duplicate `›` arrows at call sites.
- **`ShareButtons.tsx`:** Clean canonical URL sharing and toast feedback; just bump touch height to `min-h-[40px]–[44px]` and relocate below key job metadata.
- **`BackButton.tsx`:** Consistent across 17/18 routes; adopt it in `jobs.$jobId.tsx:662` too and bump vertical tap height to `min-h-[36px]–[40px]`.
- **`SeoHead.tsx`:** Solid canonical + JSON-LD helper; patch `resolveSocialImage()` for `/api/v1/media/*` SVG routes.

### 10.2 Standardize & Consolidate (Evidence-Driven)
1. **Fix `src/styles.css` Foundation First:**
   - Wrap `img, svg, video, canvas { max-width: 100%; height: auto; }` inside `@layer base`.
   - Fix dead `--font-size-*` tokens (either migrate intentionally to `--text-*` or remove dead declarations).
   - Replace dark-mode `--muted: rgba(63, 182, 142, 0.08)` with a visible surface token (`#141b24`) so `bg-muted/50` doesn't collapse to `1.6%` opacity in dark mode.
   - Add a global `@media (prefers-reduced-motion: reduce)` rule and move focus-visible ring helpers into reusable utility classes that work in both light (`#0a5c38`) and dark (`#3fb68e`) modes.
2. **Retire Hardcoded Hexes in Favor of Semantic Tokens:**
   - Replace the 280× `#0a5c38`, 240× `#3fb68e`, 41× `#0c1015`, and 21× `#f5f5f7` overrides with `bg-primary`, `text-primary`, `text-primary-foreground`, and `bg-muted`.
   - Harmonize Admin console (`#0e311d` / `#d3ab56`) onto the same token family (or isolate into explicit `--admin-*` semantic variables) so dark-mode and hover contrast never break.
3. **Extract Shared Primitives Out of `src/routes/index.tsx`:**
   - Move `StatusBadge`, `JobCardSkeleton`, `JobsEmptyState`, `JobsErrorState`, `KeywordSubscriptionForm`, and `Job` types into `src/components/jobs/` instead of cross-importing them from the homepage route file.
4. **Unify Duplicated Components:**
   - **1 `AgencyMark` component** merging `AgencyLogo.tsx` and `AgencyCrest.tsx` (~90% duplicated), with fixed-box list framing (preventing `320px` `"FE..."` truncation), consistent `alt` behavior (`aria-hidden` on monogram fallback), and explicit `width`/`height`.
   - **1 `JobListRow` component** unifying the 4 divergent job list implementations (`index.tsx`, `jobs.index.tsx`, `search.tsx`, `agencies.$agencyShort.tsx`), ensuring consistent `closingLabel()`, `daysLeftLabel()`, clickable `<h3>` titles, and matching 1-column skeleton rows (fixing skeleton-to-loaded layout jumps).
   - **1 `Breadcrumb` component** (`<nav aria-label="Breadcrumb"><ol>`) replacing the 3 ad-hoc `<div>` styles across detail pages (can adopt the already-installed `src/components/ui/breadcrumb.tsx` or a clean 30-line wrapper).
   - **1 `Divider` export** (removing the 2 duplicate local copies).
5. **Standardize Layout Scales:**
   - Reduce 8 page widths to **3 semantic containers**: Wide (`max-w-[1184px]` for Nav/Footer/Directory/Feeds), Editorial (`max-w-[760px]` for Job Detail, Agency Detail, Blog Article, Legal, About, Verification), and Narrow (`max-w-md` for Auth).
   - Reduce 12 border radii to **3 tokens**: `rounded-lg` (inputs/controls), `rounded-2xl` (cards/panels), `rounded-full` (primary pills/badges).
   - Standardize 1 primary button recipe (`min-h-[44px] rounded-full bg-primary text-primary-foreground hover:bg-primary/90 focus-visible:ring-2 ...`) and 1 `<h1>` scale per page archetype (Hero / Directory / Detail).
   - After approval, prune the 45 unused `src/components/ui/*` files (and unused packages/imports like `TrustScoreBadge.tsx`, `speedIndicator.tsx`, and homepage `agenciesData.ts`) to reduce bundle and maintenance noise.

---

## 11. Implementation Roadmap

### P0 — Critical (Fix Immediately Before Further Feature Work)

| ID | Problem | Proposed Change | Expected Benefit | Affected Pages / Components | Dependencies | Complexity |
|---|---|---|---|---|---|---|
| **P0-1** | `768×1024` tablet `<Nav>` overlap (`CRIT-01`) + mobile sticky drawer clips 1–3 links off-screen & duplicates `Verification` (`CRIT-02`) | Shift desktop nav breakpoint to `lg:` (`1024px`); add `max-h-[calc(100dvh-52px)] overflow-y-auto` + backdrop scrim + focus return to mobile drawer; remove duplicate `Verification` link; wrap `<Nav>` in `<header>` with `aria-label="Primary"`. | Eliminates site-wide broken tablet header and unlocks unreachable legal/FAQ links on mobile. | `src/components/layout.tsx` | None | **Low** |
| **P0-2** | `/search` `"Clear Filters"` race condition & permanent stale-results lock (`CRIT-03`) | Increment `++fetchSeq.current` (and abort in-flight fetches) in `handleReset()` and default-view restore; restore `initialJobs` explicitly inside `handleReset()`. | Restores reliable filter clearing on slow mobile networks. | `src/routes/search.tsx` | None | **Low** |
| **P0-3** | `1.68 MB` ADSPHCDA logo (`81.4%` of homepage weight) & oversized base64-SVG assets (`CRIT-04`) | Re-encode `adsphcda` & `claretian-university` to compressed WebP/PNG (`≤25 KB`, max `256×256px`); enforce server-side image size/dimension optimization in upload/migration pipeline; replace base64-wrapped raster SVGs with native WebP/PNG. | Cuts homepage mobile data payload by `~80%+` (~`2.01 MB` → `~350 KB`), eliminates blank logo paint on 3G/4G. | Turso `media_assets`, `server/content-system.ts`, `src/components/admin/ImageUpload.tsx`, `public/agencies/*`, `public/jobs/*`, `public/blog/*` | Media migration / re-seed script | **Medium** |
| **P0-4** | Invisible keyboard focus on `16×16px` password toggle & `/jobs` sort select (`CRIT-05`) | Remove bare `focus:outline-none`/`outline-none` (or pair with high-contrast light/dark `focus-visible:ring-2`); enlarge password toggle hit area to `min-size-[40px]`; fix `*:focus-visible` cascade. | Fixes hard WCAG 2.1 AA (SC 2.4.7) and WCAG 2.2 AA (SC 2.5.8) failures on login, signup, and jobs feed. | `src/routes/sign-in.tsx`, `src/routes/register.tsx`, `src/routes/jobs.index.tsx`, `src/styles.css` | None | **Low** |
| **P0-5** | Unassociated `/search` labels, unlabeled `/` inputs, 0% `autoComplete` on public forms, missing error ARIA (`CRIT-06`) | Add `htmlFor` to all 4 `/search` labels & `aria-label` to Sort; add labels/`id`/`name` to `/` search & email inputs; add `autoComplete` tokens across all public forms; add `role="alert"` & `aria-invalid` to form errors. | Achieves WCAG 1.3.1, 1.3.5, 3.3.1, 3.3.2, 4.1.3 compliance and enables mobile autofill/password managers. | `src/routes/search.tsx`, `src/routes/index.tsx`, `src/routes/sign-in.tsx`, `src/routes/register.tsx`, `src/routes/contact.tsx`, `src/routes/dashboard.tsx` | None | **Low** |
| **P0-6** | Contrast failures on closed job cards (`opacity-65` → `2.62:1`), disabled `OfficialSourceLink` (`2.0:1`), and dark `/dashboard` button hover (`1.9:1`) (`CRIT-07`) | Remove `opacity-65` from closed rows (use explicit muted surface + `CLOSED` badge); raise `OfficialSourceLink` disabled text to `text-muted-foreground`; fix `dashboard.tsx:446,519` dark hover and `10px` badge contrast. | Restores WCAG AA readability in bright daylight and dark mode. | `src/routes/index.tsx`, `src/routes/jobs.index.tsx`, `src/components/OfficialSourceLink.tsx`, `src/routes/dashboard.tsx` | None | **Low** |
| **P0-7** | Core trust & verification contradictions (`CRIT-08`) | Link `/jobs/$jobId` Verification box to `/verification/<ref>` (and include verification URLs or clarify Stage 4); add Scam-Spotting Checklist + `/blog` & `/contact` links to `/verification`; change `StatusBadge` `"Checking"` (`unknown`) from green to neutral slate; nuance `forms.gle` rule in NNPC article; tone down `"appear here first"` / `"only real"` / `"public utility"` claims. | Closes the biggest credibility gaps between platform promises and actual live content. | `src/routes/jobs.$jobId.tsx`, `src/routes/verification.index.tsx`, `src/routes/index.tsx`, `src/routes/about.tsx`, `src/routes/faq.tsx`, `src/lib/blogData.ts` | None | **Low** |

### P1 — High Priority (Address Immediately After P0)

| ID | Problem | Proposed Change | Expected Benefit | Affected Pages / Components | Dependencies | Complexity |
|---|---|---|---|---|---|---|
| **P1-1** | Homepage hero 7/7 dead-end pills, `"All categories"` 2-job cap & `ADSPHCDA` duplication, missing above-the-fold non-affiliation line (`HIGH-01`) | Route hero agency pills to `/agencies/<slug>` (or show dynamic active-hiring pills); show 6–8 deduplicated open listings under `"All categories"`; refine H1/subcopy + add 1-line independence disclaimer above fold; make `<h3>` job titles clickable; add Guides & Scam Safety strip. | Eliminates hero dead-ends, surfaces 4× more open jobs immediately, and clarifies independent status upfront. | `src/routes/index.tsx` | None | **Medium** |
| **P1-2** | `320px` `/jobs` agency names truncated to `"FE..."` (`30px`) by uncapped `126px` logos (`HIGH-02`) | Standardize feed logo container width (`max-w-[64px]`–`[72px]` on mobile or stack logo/badge) and allow 2-line agency name wrapping. | Makes every agency legible on compact `320px`–`375px` Nigerian smartphones and aligns desktop feed columns. | `src/components/AgencyLogo.tsx`, `src/routes/jobs.index.tsx`, `src/routes/index.tsx` | None | **Low** |
| **P1-3** | `/contact` `mailto:` webmail trap & `/forgot-password` dead-end (`HIGH-03`) | Add rate-limited `POST /api/v1/contact` backed by Resend + one-tap Copy Email/Report buttons; build tokenized Resend password-reset flow on `/forgot-password` + `"Continue with Google"` reminder. | Ensures scam reports actually reach the team from mobile WebViews and unblocks locked-out users. | `src/routes/contact.tsx`, `src/routes/forgot-password.tsx`, `server/api.ts`, `server/email.ts` | Resend env config | **Medium** |
| **P1-4** | Job detail IA, premature `ShareButtons`, duplicate Apply buttons, buried `Save Job`, `5` vs `381` roles mismatch, closed-job copy (`HIGH-04`) | Move `ShareButtons` below CTA/details; place `Save Job` beside top Apply CTA with clickable Sign-In redirect when signed out; remove duplicate Verification Apply button; cap `"Other open alerts"` to 4; fix `positions_summary` & closed-job archival copy/`<title>`. | Brings key decision info and primary Apply/Save CTAs above the fold on mobile and removes factual contradictions. | `src/routes/jobs.$jobId.tsx`, `src/lib/jobStructuredContent.ts` | P0-7 | **Medium** |
| **P1-5** | `/agencies/$agencyShort` shows `CLOSED` under `Active Recruitments`, double arrow `› ↗`, `"linked below"` error, double border (`HIGH-05`) | Split `openJobs` (`Active Recruitments`) vs `closedJobs` (`Past / Closed Recruitments`); fix `"linked above"` copy; remove duplicate `›` glyph and double bottom border; fix `/verification/0038-GA` duplicate `(UNIZIK) (UNIZIK)`. | Eliminates direct factual contradictions on agency and verification pages. | `src/routes/agencies.$agencyShort.tsx`, `src/routes/verification.$jobId.tsx` | None | **Low** |
| **P1-6** | `/blog` `3:1` covers slicing faces, non-clickable covers, read-time mismatch, heuristic CTA auto-lifter hazard (`HIGH-06`) | Match cover ratios (`16:9`/`2:1` artwork or `aspect-[3/1]` framing) with explicit `width`/`height`; wrap card/cover in `<Link>`; unify read-time helper; remove heuristic link-to-emerald-CTA lifter; fix `###` → `##` headings. | Fixes visual polish, clickability, and eliminates an anti-scam editorial hazard. | `src/components/BlogCover.tsx`, `src/routes/blog.index.tsx`, `src/routes/blog.$slug.tsx`, `src/lib/blogCovers.ts`, `src/lib/blogData.ts` | Re-export cropped covers (optional) | **Medium** |
| **P1-7** | Site-wide `<24px` touch targets (`76/83` on `/agencies`) & `<16px` mobile form inputs (`HIGH-07`) + `/privacy` `0px` CTA collision (`HIGH-08`) | Make `/agencies` & `/blog` full cards clickable; add vertical tap padding to `OfficialSourceLink`, breadcrumbs, action links, and footer links; use `text-base sm:text-sm` on mobile inputs; wrap `/privacy` bottom CTAs in `flex flex-wrap gap-4`. | Achieves WCAG 2.2 AA touch-target compliance, prevents iOS Safari zoom, and fixes broken `/privacy` layout. | `src/routes/agencies.index.tsx`, `src/routes/blog.index.tsx`, `src/routes/privacy.tsx`, `src/components/layout.tsx`, `src/components/OfficialSourceLink.tsx`, form routes | None | **Medium** |
| **P1-8** | Structural A11y (`<dl>` order, `H1→H3`, widget ARIA, `<button><h4>`, `prefers-reduced-motion`) & CSS fixes (`styles.css` unlayered reset, dark `--muted`) (`HIGH-09`, `HIGH-10`) | Fix `<dl>` child order on `/`; fix `H1→H2` hierarchy across feeds/footer/errors; add `tablist`/`aria-expanded`/`aria-controls`/`<nav>` breadcrumbs; remove `<button><h4>` nesting in `/dashboard`; add `prefers-reduced-motion`; move `img, svg { height: auto }` inside `@layer base`; fix dark `--muted` surface contrast. | Eliminates systemic WCAG A/AA failures and restores dark-mode surface hierarchy and Tailwind v4 utility predictability. | `src/styles.css`, `src/routes/index.tsx`, `src/routes/jobs.index.tsx`, `src/routes/agencies.index.tsx`, `src/routes/search.tsx`, `src/routes/faq.tsx`, `src/routes/dashboard.tsx`, `src/routes/privacy.tsx` | None | **Medium** |
| **P1-9** | Unsynced `/jobs` & `/search` URLs, client-side-only sorting (`CLOSED` ranked first), and duplicate search UX (`HIGH-11`) | Sync filters/sort/page to URL search params via TanStack Router; enforce server-side `Nearest Deadline` sorting (active jobs always before closed); unify `/jobs` and `/search` filter/result UI and link Search cleanly. | Fixes Back button & sharing, delivers accurate deadline sorting across all pages, and eliminates duplicated search UI. | `src/routes/jobs.index.tsx`, `src/routes/search.tsx`, `server/api.ts`, `src/components/layout.tsx` | P0-2 | **High** |
| **P1-10** | Broken `og:image` on `/api/v1/media/*` SVG covers, SW media caching gap & `/telegram` impersonation wording (`HIGH-12`) | Serve raster OG images (or fallback to `/og-share.png` for SVG media in `SeoHead.tsx`); cache immutable `/api/v1/media/*?v=` in SW and drop `119.9 KB` `icon-512.png` from eager precache; soften `"Official"` wording on `/telegram` + add non-affiliation notice & bot command guide. | Restores rich WhatsApp/Telegram share cards, improves repeat mobile performance, and reduces impersonation risk. | `src/components/SeoHead.tsx`, `public/service-worker.js`, `src/routes/telegram.tsx` | P0-3 (for native WebP/PNG covers) | **Low** |

### P2 — Medium Priority (Consolidation, Consistency & Trust Polish)

| ID | Problem | Proposed Change | Expected Benefit | Affected Pages / Components | Dependencies | Complexity |
|---|---|---|---|---|---|---|
| **P2-1** | Design-system fragmentation: 280× hardcoded hexes, 4 job-row copies, 2 logo components, 8 widths, skeleton jumps (`MED-10`) | Extract `StatusBadge`/`JobListRow`/`AgencyMark`/`Breadcrumb` into `src/components/`; migrate hardcoded hexes to CSS tokens; align skeleton layouts to loaded layouts; standardize 3 page widths & 3 radii. | Cuts UI drift, removes skeleton layout shift, and speeds up future frontend updates. | `src/components/*`, `src/routes/*`, `src/styles.css` | P1-8 | **High** |
| **P2-2** | Auth & `/dashboard` polish (`MED-07`): layout drift, no `?redirect=`, unsynced `?tab=`, `closingLabel()`, Google-only password trap, NDPA controls | Align `/sign-in` & `/register` (consistent Google placement + `"or"` divider + Confirm Password toggle + unified password rule); wire `?redirect=` and `?tab=`; use `closingLabel()` on saved jobs; add self-service NDPA export/delete and fix Google-only Settings UX. | Smoother sign-in/signup conversion and genuine NDPA 2023 self-service compliance. | `src/routes/sign-in.tsx`, `src/routes/register.tsx`, `src/routes/dashboard.tsx`, `server/api.ts` | P0-4, P0-5 | **Medium** |
| **P2-3** | Dark-mode visual polish (`MED-04`) & `/agencies` / `/jobs` minor UX bugs (`MED-01`, `MED-05`, `MED-06`) | Tone white hero crests in dark mode & give horizontal wordmarks wider aspect slots; sync `Sonner` theme; add dark `StatusBadge` dots & focus outlines; remove double `▾` on `/agencies`; normalize state names (`Bauchi State` → `Bauchi`); add windowed pagination & consistent `‹`/`›` arrows; center homepage Alerts card. | Elevated visual finish across both themes and smoother filtering/pagination. | `src/routes/index.tsx`, `src/routes/jobs.index.tsx`, `src/routes/agencies.index.tsx`, `src/components/AgencyLogo.tsx`, `src/components/ui/sonner.tsx` | P2-1 | **Medium** |
| **P2-4** | Legal, brand, portal URL & editorial consistency (`MED-08`, `MED-09`, `MED-12`) | Unify `RecruitmentAlert` branding & `NRS` (replace `FIRS`); reconcile FCSC/NPF official URLs to one source of truth; fix `privacy.tsx` NDPA 2023 s.25 citation & phantom Telegram DM claim; align launch/policy dates; add footer logo-identification note; add `aria-hidden` to 30+ decorative SVGs & contextual `aria-label`s; add `Sources`/`Last verified` & `/shamsuddeen` links to blog articles. | Eliminates editorial, legal, and brand contradictions and tightens screen-reader clarity. | `src/routes/privacy.tsx`, `src/routes/terms.tsx`, `src/routes/shamsuddeen.tsx`, `src/routes/blog.$slug.tsx`, `src/lib/blogData.ts`, `src/lib/agenciesData.ts`, `src/components/layout.tsx` | None | **Medium** |
| **P2-5** | Bundle & asset cleanup (`MED-11`) | Replace `24.6 KB` `apple-touch-icon.png` in `<Nav>`/`<Footer>` with a lightweight `~2–4 KB` brand icon; remove unused `agenciesData.ts` import from homepage; prune unused `src/components/ui/*` files (`45/46`). | Lighter client JS/asset weight and cleaner repository. | `src/components/layout.tsx`, `src/routes/index.tsx`, `src/components/ui/*` | P2-1 | **Medium** |

### P3 — Optional Polish & Enhancements

| ID | Problem | Proposed Change | Expected Benefit | Affected Pages / Components | Dependencies | Complexity |
|---|---|---|---|---|---|---|
| **P3-1** | Low-priority copy, tab-order & error-page refinements (`LOW-01`–`LOW-07`) | Fix `/shamsuddeen` 3rd→1st person shift & verify LinkedIn slug; add `*` markers & dynamic placeholder on `/contact`; move `Forgot password?` after password field in Tab order; add `/jobs`/`/agencies`/`/search` links to `404` and restore Nav/Footer on `ErrorComponent`; improve `offline.html` formatting/contrast; add `"Back to Home"` to `/admin/login`; reuse `AccessibleModal` in `ConfirmDialog`; fix `robots.txt`/`SW` `/login` & Android monochrome push badge. | Smooths out edge cases across secondary, error, offline, and admin entry routes. | `src/routes/shamsuddeen.tsx`, `src/routes/contact.tsx`, `src/routes/sign-in.tsx`, `src/routes/__root.tsx`, `public/offline.html`, `public/robots.txt`, `public/service-worker.js`, `src/routes/admin.login.tsx`, `src/components/admin/ConfirmDialog.tsx` | None | **Low** |
| **P3-2** | Return-visitor & discovery enhancements | Add email alert signup to 0-job `/agencies/$agencyShort` empty state; add FAQ search/expand-all; add explicit Web Push toggle in `/dashboard` Settings; replace generic coat-of-arms SVGs (`fmard`, `fmw`, `bauchi-jsc`, `ogunteach`) if agency-specific marks exist. | Increases subscriber retention and self-service discoverability. | `src/routes/agencies.$agencyShort.tsx`, `src/routes/faq.tsx`, `src/routes/dashboard.tsx`, `public/agencies/*` | P1-3, P2-2 | **Medium** |

---

## 12. Final Professional Verdict

### 1. Is the current UI production-quality?
**Not fully — it is a strong beta / early-production release (`6.0 / 10`), not yet a hardened production product.** The engineering core (SSR, zero console errors, zero broken images, clean visual restraint) is clearly above average for Nigerian recruitment portals, **but** live tablet nav collisions, clipped mobile navigation links, a `1.68 MB` logo thumbnail, a permanently stuck `/search` reset bug, hard WCAG 2.1/2.2 AA failures, and direct trust/verification contradictions prevent it from meeting high-traffic production standards today.

### 2. What are its biggest weaknesses?
1. **Mobile & tablet navigation breakage** (`768px` top-bar overlap; `320px`/`375px` drawer clipping legal & FAQ links; `320px` `"FE..."` agency truncation; pervasive `<24px` touch targets).
2. **Mobile data waste** (`1.68 MB` ADSPHCDA logo = `81.4%` of cold homepage payload, plus base64-wrapped raster SVGs and uncached `/api/v1/media/*`).
3. **Trust & content contradictions** (orphaned `/verification/$jobId` vs Stage 4 promise; empty scam-tips promise on `/verification`; `forms.gle` scam rule vs live FUHSO listing; `CLOSED` job under `Active Recruitments` on `/agencies/uduth`; `"Checking"` styled identical green to `"Open"`).
4. **Core discovery & recovery friction** (broken `/search` `Clear Filters`, `7/7` dead-end hero agency pills, unsynced `/jobs` URLs & client-only sort, `/contact` `mailto:` trap, `/forgot-password` dead-end).
5. **Accessibility & design-system drift** (invisible focus on `16×16px` eye button, `~2.62:1` closed-card contrast, unassociated labels, 0% `autoComplete`, 280× hardcoded hexes, and 4 duplicated job-row implementations).

### 3. What is already good enough?
- **Visual identity & restraint:** The calm, ad-free white/neutral/emerald editorial palette and readable blog typography (`680px`, `17px/1.7`) already communicate far more professionalism than competing job blogs.
- **Core architecture & SSR stability:** TanStack Start SSR hydration, zero horizontal overflow across all 8 viewports, zero JS/network/CSP errors, genuine HTTP `404`, and `65/65` live agency logos.
- **Honest domain primitives:** Lagos-timezone date handling, `Applications closed` disabled buttons, paper-only notices, `OfficialSourceLink` `"NO DIRECT LINK"` states, `AccessibleModal`, and live password validation on `/register`.

### 4. What must be fixed first?
Execute **P0 (`P0-1` through `P0-7`)** in a single focused stabilization pass — all 7 items are Low-to-Medium complexity and immediately eliminate the broken tablet/mobile nav, stuck `/search` reset, `1.68 MB` mobile payload bomb, hard WCAG focus/label/contrast failures, and direct trust contradictions. Follow immediately with **P1 (`P1-1` through `P1-10`)** to fix homepage dead-ends, `/jobs` mobile truncation, `/contact` & `/forgot-password`, job/agency detail contradictions, blog cover cropping, touch targets, and broken SVG `og:image` previews.

### 5. What should not be changed?
- **Do NOT replace the technology stack** (TanStack Start, React 19, Vite 8, Tailwind CSS v4, Drizzle/Turso, grammY).
- **Do NOT visually redesign the calm editorial aesthetic** into a flashy, card-heavy, or ad-styled portal — fix consistency and contrast within the existing visual language.
- **Do NOT weaken honest verification boundaries** (keep explicit closing dates, `unconfirmedApplyBefore` phrasing, paper-only notices, `"NO DIRECT LINK"` states, and independence disclaimers — strengthen and unify them instead).
- **Do NOT introduce pop-ups, interstitials, or forced login gates** blocking access to official government recruitment links.
