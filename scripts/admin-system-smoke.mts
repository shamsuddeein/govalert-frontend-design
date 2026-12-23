// Local smoke tests for the RecruitmentAlert Admin System.
// Runs the real API handler against a throwaway file database.
// Production Turso is never touched.
import { createClient } from "@libsql/client";
import { createServer } from "node:http";
import { readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, extname } from "node:path";
import { pathToFileURL } from "node:url";
import crypto from "node:crypto";
import zlib from "node:zlib";

const DB_PATH = join(tmpdir(), `admin-system-smoke-${process.pid}.db`);
const DB_URL = `file:${DB_PATH.replace(/\\/g, "/")}`;
const ORIGIN = "http://127.0.0.1:8977";
const PUBLIC_DIR = join(process.cwd(), "public");

await Promise.all([
  rm(DB_PATH, { force: true }),
  rm(`${DB_PATH}-wal`, { force: true }),
  rm(`${DB_PATH}-shm`, { force: true }),
]);

process.env.TURSO_DATABASE_URL = DB_URL;
process.env.JWT_SECRET = "local-smoke-test-secret-at-least-32-chars-long";
delete process.env.TELEGRAM_BOT_TOKEN;
delete process.env.TELEGRAM_CHANNEL_ID;

const results: { name: string; pass: boolean; detail: string }[] = [];
function check(name: string, pass: boolean, detail = "") {
  results.push({ name, pass, detail });
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

// Serve public/ so the content migration can fetch legacy assets
// same-origin, exactly as it will in production.
const mime: Record<string, string> = { ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp" };
const staticServer = createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url || "/", ORIGIN).pathname);
    const data = await readFile(join(PUBLIC_DIR, path));
    res.writeHead(200, { "content-type": mime[extname(path)] || "application/octet-stream" });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end("not found");
  }
});
await new Promise<void>((r) => staticServer.listen(8977, "127.0.0.1", r));

// Seed a minimal production-like database.
const seed = createClient({ url: DB_URL });
await seed.executeMultiple(`
CREATE TABLE agencies (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, acronym TEXT NOT NULL, official_domains TEXT, logo_url TEXT, category TEXT NOT NULL DEFAULT 'OTHER', is_active INTEGER NOT NULL DEFAULT 1, description TEXT, subscriber_count INTEGER NOT NULL DEFAULT 0, total_alerts_sent INTEGER NOT NULL DEFAULT 0, created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP, slug TEXT NOT NULL UNIQUE, avg_confidence_score INTEGER NOT NULL DEFAULT 90, false_positives INTEGER NOT NULL DEFAULT 0, scam_domains_blocked INTEGER NOT NULL DEFAULT 0, vetted_score INTEGER NOT NULL DEFAULT 100);
CREATE TABLE portals (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, url TEXT NOT NULL, scrape_method TEXT NOT NULL DEFAULT 'REQUESTS', check_interval_minutes INTEGER NOT NULL DEFAULT 30, is_active INTEGER NOT NULL DEFAULT 1, status TEXT NOT NULL DEFAULT 'unknown', last_checked_at TEXT, last_successful_check_at TEXT, last_change_detected_at TEXT, consecutive_failures INTEGER NOT NULL DEFAULT 0, uptime_percentage REAL NOT NULL DEFAULT 0, notes TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP, agency_id INTEGER, confidence INTEGER, country TEXT DEFAULT 'NG', health_status TEXT DEFAULT 'UNKNOWN', poll_interval INTEGER, priority TEXT NOT NULL DEFAULT 'MEDIUM', response_time_ms INTEGER NOT NULL DEFAULT 0, tags TEXT, location_state TEXT DEFAULT 'Federal');
CREATE TABLE alerts (id INTEGER PRIMARY KEY AUTOINCREMENT, event_type TEXT NOT NULL DEFAULT 'RECRUITMENT_OPEN', title TEXT NOT NULL, positions TEXT, deadline TEXT, location_state TEXT, location TEXT, description TEXT, closing_date TEXT, requirements TEXT, source_url TEXT NOT NULL, content_excerpt TEXT, trust_score INTEGER NOT NULL DEFAULT 50, ai_classification TEXT NOT NULL DEFAULT 'UNCERTAIN', ai_confidence REAL NOT NULL DEFAULT 0, ai_red_flags TEXT, status TEXT NOT NULL DEFAULT 'APPROVED', is_verified INTEGER NOT NULL DEFAULT 1, verified_at TEXT, admin_notes TEXT, recipients_count INTEGER NOT NULL DEFAULT 0, sent_at TEXT, report_count INTEGER NOT NULL DEFAULT 0, created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP, agency_id INTEGER, portal_id INTEGER, verified_by_id INTEGER, recruitment_event_id INTEGER, trust_score_overridden_at TEXT, trust_score_overridden_by_id INTEGER, decision_source TEXT DEFAULT 'AI_ASSISTED', trust_category TEXT);
CREATE TABLE blog_posts (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, slug TEXT NOT NULL UNIQUE, excerpt TEXT, category TEXT DEFAULT 'Verification Guide', author TEXT DEFAULT 'GovAlert Verification Team', read_time TEXT DEFAULT '4 min read', is_published INTEGER NOT NULL DEFAULT 1, created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP, body TEXT, meta_description TEXT, published_date TEXT, reading_time INTEGER DEFAULT 4, content TEXT);
CREATE TABLE auth_user (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT, email TEXT, password TEXT, is_active INTEGER DEFAULT 1, is_staff INTEGER DEFAULT 0, is_superuser INTEGER DEFAULT 0, first_name TEXT DEFAULT '', last_name TEXT DEFAULT '', last_login TEXT, date_joined TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE web_users (id INTEGER PRIMARY KEY AUTOINCREMENT, phone TEXT DEFAULT '', categories_of_interest TEXT DEFAULT '[]', created_at TEXT, updated_at TEXT, user_id INTEGER, auth_provider TEXT DEFAULT 'email', google_sub TEXT DEFAULT '');
CREATE TABLE keyword_subscriptions (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL, query_text TEXT NOT NULL, is_active INTEGER NOT NULL DEFAULT 1, created_at TEXT DEFAULT CURRENT_TIMESTAMP, last_matched_at TEXT);
CREATE TABLE audit_logs (id INTEGER PRIMARY KEY AUTOINCREMENT, action TEXT NOT NULL, details TEXT, actor TEXT DEFAULT 'System', ip_address TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
`);

// Admin user (local only).
const salt = crypto.randomBytes(16).toString("base64");
const hash = crypto.pbkdf2Sync("local-admin-pass", salt, 600000, 32, "sha256").toString("base64");
await seed.execute({
  sql: "INSERT INTO auth_user (username, email, password, is_active, is_staff, is_superuser) VALUES ('admin', 'admin@local.test', ?, 1, 1, 1)",
  args: [`pbkdf2_sha256$600000$${salt}$${hash}`],
});

// One agency with a registered official domain + portal.
await seed.execute({
  sql: "INSERT INTO agencies (name, acronym, slug, official_domains, category, vetted_score) VALUES ('Nigeria Customs Service', 'NCS', 'ncs', ?, 'Security and Law Enforcement', 95)",
  args: [JSON.stringify(["customs.gov.ng"])],
});
await seed.execute("INSERT INTO portals (name, url, agency_id, location_state) VALUES ('NCS Recruitment', 'https://recruitment.customs.gov.ng', 1, 'Federal')");

// Seven existing alerts like production ids 32-38, unstructured text.
for (let id = 32; id <= 38; id++) {
  await seed.execute({
    sql: `INSERT INTO alerts (id, title, positions, deadline, description, closing_date, requirements, source_url, trust_score, status, is_verified, agency_id, portal_id)
          VALUES (?, ?, 'Officer', '28 December 2026', 'Old unstructured description text.', '2026-12-28', 'Degree', ?, 95, 'APPROVED', 1, 1, 1)`,
    args: [id, `Existing Alert ${id}`, `https://recruitment.customs.gov.ng/existing/${id}`],
  });
}
seed.close();

const { handleApiRequest } = await import(pathToFileURL(join(process.cwd(), "server/api.ts")).href);

async function api(path: string, init: RequestInit = {}) {
  const res = await handleApiRequest(new Request(`${ORIGIN}${path}`, init));
  if (!res) {
    return { status: 404, json: null, text: "", headers: new Headers() };
  }
  const text = await res.text();
  let json: any = null;
  try { json = JSON.parse(text); } catch { /* binary/text */ }
  return { status: res.status, json, text, headers: res.headers };
}
const jsonInit = (method: string, body: any, token?: string): RequestInit => ({
  method,
  headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
  body: JSON.stringify(body),
});

// 1. Public jobs list triggers the one-time content migration.
const list1 = await api("/api/v1/jobs/");
check("public jobs list responds", list1.status === 200 && Array.isArray(list1.json?.results), `status ${list1.status}, count ${list1.json?.count}`);

const db = createClient({ url: DB_URL });
const count = async (sql: string) => Number((await db.execute(sql)).rows[0].c);
const logoCount = await count("SELECT COUNT(*) AS c FROM media_assets WHERE kind='logo'");
const jobCoverCount = await count("SELECT COUNT(*) AS c FROM media_assets WHERE kind='job-cover'");
const blogCoverCount = await count("SELECT COUNT(*) AS c FROM media_assets WHERE kind='blog-cover'");
const blogCount = await count("SELECT COUNT(*) AS c FROM blog_posts");
const { JOB_COVER_ENTRIES } = await import(pathToFileURL(join(process.cwd(), "src/lib/jobCovers.ts")).href);
const { BLOG_COVER_ENTRIES } = await import(pathToFileURL(join(process.cwd(), "src/lib/blogCovers.ts")).href);
const { BLOG_SLUG_REDIRECTS } = await import(pathToFileURL(join(process.cwd(), "src/lib/permanent-redirects.ts")).href);
const { blogPosts: staticBlogPosts } = await import(pathToFileURL(join(process.cwd(), "src/lib/blogData.ts")).href);
const expectedJobCoverCount = Object.keys(JOB_COVER_ENTRIES).length;
const expectedBlogCoverCount = Object.keys(BLOG_COVER_ENTRIES).filter((slug) => !BLOG_SLUG_REDIRECTS[slug]).length;
check("migration stored agency logos in DB", logoCount >= 50, `${logoCount} logos`);
check("migration stored job covers in DB", jobCoverCount === expectedJobCoverCount, `${jobCoverCount}/${expectedJobCoverCount} job covers`);
check("migration stored blog covers in DB", blogCoverCount === expectedBlogCoverCount, `${blogCoverCount}/${expectedBlogCoverCount} blog covers`);
check("migration seeded static blog articles in DB (prod DB rows preserved)", blogCount === staticBlogPosts.length, `${blogCount} articles seeded from static list (expected ${staticBlogPosts.length})`);
const structured = await db.execute("SELECT description, cover_image_url, positions_summary FROM alerts WHERE id=32");
check("structured description migrated to DB", String(structured.rows[0].description).includes("##"), String(structured.rows[0].description).slice(0, 60));
check("job cover URL points at media API", String(structured.rows[0].cover_image_url).startsWith("/api/v1/media/job-cover/0032-GA"), String(structured.rows[0].cover_image_url));

// 2. Media endpoint serves bytes with cache headers.
const media = await handleApiRequest(new Request(`${ORIGIN}${structured.rows[0].cover_image_url}`));
const mediaBytes = (await media.arrayBuffer()).byteLength;
check("media endpoint serves cover bytes", media.status === 200 && mediaBytes > 1000, `${mediaBytes} bytes, cache: ${media.headers.get("cache-control")}`);

// 3. Migration is idempotent (second request changes nothing).
const before = await count("SELECT COUNT(*) AS c FROM media_assets");
await api("/api/v1/jobs/");
const after = await count("SELECT COUNT(*) AS c FROM media_assets");
check("migration idempotent", before === after, `${before} -> ${after}`);

// 4. Admin login.
const login = await api("/api/v1/admin/auth/login", jsonInit("POST", { email: "admin@local.test", password: "local-admin-pass" }));
const token = login.json?.access || login.json?.token || login.json?.access_token;
check("admin login works", login.status === 200 && Boolean(token), `status ${login.status}`);

// 5. Validation: generic gov.ng and wrong domain rejected, registered accepted.
const baseJob = {
  agency_id: 1, event_type: "RECRUITMENT_OPEN", title: "Nigeria Customs Service Recruitment 2026",
  positions: "Officer", deadline: "28 December 2026", closing_date: "2026-12-28",
  original_published_date: "2026-12-10", intro: "Customs is recruiting officers.",
  positions_summary: "Officer cadre", description: "Intro.\n\n## Who can apply\n\n- Degree\n\n## How to apply\n\n1. Open the portal\n\n> Never pay anyone.",
  requirements: "Degree", trust_score: 95, status: "PENDING",
};
const generic = await api("/api/v1/admin/alerts/", jsonInit("POST", { ...baseJob, status: "APPROVED", source_url: "https://www.gov.ng/recruitment" }, token));
check("generic gov.ng source rejected", generic.status === 400, `status ${generic.status}: ${generic.json?.error || ""}`);
const wrong = await api("/api/v1/admin/alerts/", jsonInit("POST", { ...baseJob, status: "APPROVED", source_url: "https://customs-recruitment.example.com/apply" }, token));
check("wrong-domain source rejected", wrong.status === 400, `status ${wrong.status}: ${wrong.json?.error || ""}`);

// 6. Create job with cover upload.
const png1x1 = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const created = await api("/api/v1/admin/alerts/", jsonInit("POST", { ...baseJob, source_url: "https://recruitment.customs.gov.ng/apply", cover_data_url: png1x1 }, token));
check("create job on registered domain accepted", created.status === 200 || created.status === 201, `status ${created.status}`);
const dupCreate = await api("/api/v1/admin/alerts/", jsonInit("POST", { ...baseJob, title: "Duplicate Source URL Test", source_url: "https://recruitment.customs.gov.ng/apply" }, token));
check("duplicate source URL rejected with 409", dupCreate.status === 409, `status ${dupCreate.status}`);
const newId = created.json?.alert?.id;
check("cover upload stored + URL returned", String(created.json?.alert?.cover_image || "").includes("/api/v1/media/job-cover/"), created.json?.alert?.cover_image || "none");

// 7. Dry-run publish builds Telegram preview WITHOUT modifying DB status or publishing publicly,
//    then real publish (broadcast: false) actually publishes the alert.
const dryPublish = await api(`/api/v1/admin/alerts/${newId}/publish/`, jsonInit("POST", { broadcast: true, dry_run: true }, token));
const preList = await api("/api/v1/jobs/");
const leakedInPublic = (preList.json?.results || []).some((j: any) => j.title === baseJob.title);
const postDrySingle = await api(`/api/v1/admin/alerts/${newId}/`, { headers: { authorization: `Bearer ${token}` } });
check("dry_run publish builds preview without publishing or changing DB status",
  dryPublish.status === 200 &&
  dryPublish.json?.dry_run === true &&
  dryPublish.json?.telegram?.dryRun === true &&
  dryPublish.json?.telegram?.sent === false &&
  postDrySingle.json?.status === "PENDING" &&
  !leakedInPublic,
  `status=${dryPublish.status} dbStatus=${postDrySingle.json?.status} leaked=${leakedInPublic}`);
check("publish URL is our job page", String(dryPublish.json?.url || "").includes("/jobs/"), dryPublish.json?.url || "");

const publish = await api(`/api/v1/admin/alerts/${newId}/publish/`, jsonInit("POST", { broadcast: false }, token));
check("real publish succeeds and transitions alert to APPROVED", publish.status === 200 && publish.json?.dry_run === false, `status ${publish.status}: ${publish.json?.detail || publish.json?.error || ""}`);

// 8. Published job appears in public list + detail with cover + trust label.
const list2 = await api("/api/v1/jobs/");
const found = (list2.json?.results || []).find((j: any) => j.title === baseJob.title);
check("published job in public list", Boolean(found), found ? `ref ${found.ref}, status ${found.status}` : "not found");
check("trust 95 labelled verified", found?.status === "verified" || found?.is_verified === true, `status=${found?.status} is_verified=${found?.is_verified}`);
const detail = await api(`/api/v1/jobs/${found?.ref}/`);
check("job detail has DB cover + structured description",
  String(detail.json?.cover_image || "").includes("/api/v1/media/") && String(detail.json?.description || "").includes("## Who can apply"),
  `cover=${detail.json?.cover_image}`);

// 9. Trust 70 = Likely official, excluded from default list (PR #88) and not labelled Verified on ?status=likely.
const likely = await api("/api/v1/admin/alerts/", jsonInit("POST", { ...baseJob, title: "Likely Official Test Recruitment 2026", trust_score: 70, status: "APPROVED", source_url: "https://recruitment.customs.gov.ng/apply2" }, token));
const listDefault = await api("/api/v1/jobs/");
const likelyInDefault = (listDefault.json?.results || []).find((j: any) => j.title.includes("Likely Official Test"));
const listLikely = await api("/api/v1/jobs/?status=likely");
const likelyFound = (listLikely.json?.results || []).find((j: any) => j.title.includes("Likely Official Test"));
check("trust 70 excluded from default list and not labelled verified", !likelyInDefault && Boolean(likelyFound) && likelyFound.is_verified !== true && likelyFound.status !== "verified",
  `inDefault=${Boolean(likelyInDefault)} status=${likelyFound?.status} is_verified=${likelyFound?.is_verified}`);

// 10. Edit title live.
await api(`/api/v1/admin/alerts/${newId}/`, jsonInit("PATCH", { title: "Nigeria Customs Service Recruitment 2026 (Updated)" }, token));
const detail2 = await api(`/api/v1/jobs/${found?.ref}/`);
check("edit title live immediately", detail2.json?.title?.includes("(Updated)"), detail2.json?.title || "");

// 11. Close job: closing date in the past -> closed status publicly.
await api(`/api/v1/admin/alerts/${newId}/`, jsonInit("PATCH", { closing_date: "2020-01-01", event_type: "RECRUITMENT_CLOSED" }, token));
const detail3 = await api(`/api/v1/jobs/${found?.ref}/`);
check("closed job shows closed", detail3.json?.status === "closed" || detail3.json?.event_type === "RECRUITMENT_CLOSED",
  `status=${detail3.json?.status} event=${detail3.json?.event_type}`);

// 12. Agency logo upload.
const agencyPatch = await api("/api/v1/admin/agencies/1/", jsonInit("PATCH", { logo_data_url: png1x1 }, token));
check("agency logo upload accepted", agencyPatch.status === 200 && String(agencyPatch.json?.logoUrl || agencyPatch.json?.logo_url || "").includes("/api/v1/media/logo/"),
  `status ${agencyPatch.status}, logo=${agencyPatch.json?.logoUrl || ""}`);
const logoMedia = await handleApiRequest(new Request(`${ORIGIN}${agencyPatch.json?.logoUrl}`));
check("uploaded logo serves from media API", logoMedia.status === 200, `status ${logoMedia.status}, type ${logoMedia.headers.get("content-type")}`);

// 13. Blog create with cover -> public list + article.
const blog = await api("/api/v1/admin/blog/", jsonInit("POST", {
  title: "Smoke Test Guide", slug: "smoke-test-guide", excerpt: "Testing.",
  content: "## Heading\n\nBody text.", category: "Verification Guide",
  author: "Shamsuddeen Yusuf", is_published: true, cover_data_url: png1x1,
}, token));
check("blog create with cover accepted", blog.status === 200 || blog.status === 201, `status ${blog.status}`);
const blogList = await api("/api/v1/blog/");
const blogFound = (blogList.json?.results || blogList.json || []).find?.((p: any) => p.slug === "smoke-test-guide");
check("blog article in public list with DB cover", Boolean(blogFound) && String(blogFound.coverImageUrl || blogFound.cover_image_url || blogFound.cover_image || "").includes("/api/v1/media/blog-cover/"),
  `cover=${blogFound?.coverImageUrl || "none"}`);
const blogDetail = await api("/api/v1/blog/smoke-test-guide/");
check("blog article detail serves", blogDetail.status === 200 && String(blogDetail.json?.content || blogDetail.json?.body || "").includes("Body text"), `status ${blogDetail.status}`);

// 14. SVG upload refused (script risk), oversized refused.
const svgUpload = await api(`/api/v1/admin/alerts/${newId}/`, jsonInit("PATCH", { cover_data_url: "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=" }, token));
check("SVG upload refused", svgUpload.status === 400, `status ${svgUpload.status}`);

// 15. Unauthenticated admin access refused.
const noAuth = await api("/api/v1/admin/alerts/");
check("admin API requires auth", noAuth.status === 401 || noAuth.status === 403, `status ${noAuth.status}`);

// 16. Admin Alerts tabs filter by status (2026-12-12 bug: every tab
// listed the same approved jobs) and stats separate total from today.
for (const status of ["PENDING", "REJECTED", "HELD", "SUPERSEDED"]) {
  const tab = await api(`/api/v1/admin/alerts/?status=${status}`, { headers: { authorization: `Bearer ${token}` } });
  const rows = tab.json?.results || [];
  check(`alerts tab ${status} only returns ${status}`, rows.every((r: any) => r.status === status),
    `count ${rows.length}`);
}
const approvedTab = await api("/api/v1/admin/alerts/?status=APPROVED", { headers: { authorization: `Bearer ${token}` } });
check("alerts tab APPROVED only returns APPROVED",
  (approvedTab.json?.results || []).length > 0 &&
  (approvedTab.json.results as any[]).every((r) => r.status === "APPROVED"),
  `count ${approvedTab.json?.results?.length}`);
const stats = await api("/api/v1/admin/alerts/stats/", { headers: { authorization: `Bearer ${token}` } });
check("alert stats total is separate from today",
  typeof stats.json?.approved_total === "number" &&
  stats.json.approved_total >= (approvedTab.json?.results?.length || 0) &&
  typeof stats.json?.approved_today === "number",
  `total=${stats.json?.approved_total} today=${stats.json?.approved_today} pending=${stats.json?.pending_count}`);

// 16b. Dashboard bootstrap: one permission-filtered response replaces the
// dashboard's five calls; recent alerts are lightweight and capped at 5.
const bootstrapNoAuth = await api("/api/v1/admin/bootstrap/");
check("admin bootstrap requires auth", bootstrapNoAuth.status === 401 || bootstrapNoAuth.status === 403,
  `status ${bootstrapNoAuth.status}`);
const bootstrap = await api("/api/v1/admin/bootstrap/", { headers: { authorization: `Bearer ${token}` } });
check("admin bootstrap returns all dashboard sections in one response",
  bootstrap.status === 200 &&
  typeof bootstrap.json?.user_stats?.total_web_users === "number" &&
  typeof bootstrap.json?.alert_stats?.approved_total === "number" &&
  typeof bootstrap.json?.agency_count === "number" && bootstrap.json.agency_count >= 1 &&
  Array.isArray(bootstrap.json?.recent_alerts) && bootstrap.json.recent_alerts.length > 0 &&
  bootstrap.json.recent_alerts.length <= 5 &&
  bootstrap.json.recent_alerts.every((r: any) => r.title && r.status && !("description" in r) && !("evidence_snapshot" in r)) &&
  typeof bootstrap.json?.content_audit?.published === "number" &&
  Array.isArray(bootstrap.json?.content_audit?.issues) &&
  Object.keys(bootstrap.json?.errors || {}).length === 0,
  `status ${bootstrap.status}, agencies=${bootstrap.json?.agency_count}, recent=${bootstrap.json?.recent_alerts?.length}, errors=${JSON.stringify(bootstrap.json?.errors || {})}`);
const pagedAlerts = await api("/api/v1/admin/alerts/?status=APPROVED&page=1&page_size=2", { headers: { authorization: `Bearer ${token}` } });
check("admin alerts page_size bounds results with full count",
  pagedAlerts.status === 200 &&
  (pagedAlerts.json?.results || []).length === 2 &&
  pagedAlerts.json?.count >= (approvedTab.json?.results?.length || 0) &&
  pagedAlerts.json?.page_size === 2,
  `results=${pagedAlerts.json?.results?.length} count=${pagedAlerts.json?.count}`);

// 17. Media endpoint ETag / 304 conditional caching.
const etag = media.headers.get("etag");
const notModified = etag
  ? await handleApiRequest(new Request(`${ORIGIN}${structured.rows[0].cover_image_url}`, { headers: { "if-none-match": etag } }))
  : null;
check("media endpoint supports ETag + 304", Boolean(etag) && notModified?.status === 304, `etag=${etag || "none"}, status=${notModified?.status ?? "skip"}`);

// 18. Disguised HTML with image/png data URI prefix is rejected by magic-byte check.
const fakePng = `data:image/png;base64,${Buffer.from("<script>alert(1)</script>").toString("base64")}`;
const fakePngRes = await api(`/api/v1/admin/alerts/${newId}/`, jsonInit("PATCH", { cover_data_url: fakePng }, token));
check("disguised non-PNG payload rejected", fakePngRes.status === 400, `status ${fakePngRes.status}`);

// 19. Admin reject/hold persist admin_notes.
const pendingForHold = await api("/api/v1/admin/alerts/", jsonInit("POST", {
  ...baseJob,
  title: "Hold Audit Test 2026",
  status: "PENDING",
  source_url: "https://recruitment.customs.gov.ng/hold-test",
}, token));
const holdId = pendingForHold.json?.alert?.id;
await api(`/api/v1/admin/alerts/${holdId}/hold/`, jsonInit("POST", { admin_notes: "Waiting for gazette confirmation" }, token));
const heldSingle = await api(`/api/v1/admin/alerts/${holdId}/`, { headers: { authorization: `Bearer ${token}` } });
check("hold persists admin_notes", heldSingle.status === 200 && heldSingle.json?.status === "HELD" && heldSingle.json?.admin_notes === "Waiting for gazette confirmation",
  `status=${heldSingle.json?.status} notes=${heldSingle.json?.admin_notes}`);

// 20. Admin portals filter respects ?agency= and users filter maps keyword -> KEYWORD_SUBSCRIBER.
const portalsMatch = await api("/api/v1/admin/portals/?agency=1", { headers: { authorization: `Bearer ${token}` } });
const portalsMiss = await api("/api/v1/admin/portals/?agency=9999", { headers: { authorization: `Bearer ${token}` } });
check("admin portals filters by agency", Array.isArray(portalsMatch.json) && portalsMatch.json.length === 1 && Array.isArray(portalsMiss.json) && portalsMiss.json.length === 0,
  `match=${portalsMatch.json?.length}, miss=${portalsMiss.json?.length}`);

// Keyword alerts require a signed-in public user account:
// unauthenticated posts and admin-audience JWTs are both refused (401).
const kwUnauth = await api("/api/v1/keyword-subscriptions/", jsonInit("POST", { email: "watcher@local.test", query_text: "customs" }));
check("keyword subscription requires sign-in", kwUnauth.status === 401, `status ${kwUnauth.status}`);
const kwAdminRejected = await api("/api/v1/keyword-subscriptions/", jsonInit("POST", { query_text: "customs" }, token));
check("admin JWT rejected on public keyword subscription endpoint (audience isolation)", kwAdminRejected.status === 401, `status ${kwAdminRejected.status}`);

// 21. Non-staff user is rejected from /api/v1/admin/auth/login with 403.
const regUser = await api("/api/auth/register/", jsonInit("POST", {
  name: "Regular Applicant",
  email: "applicant@local.test",
  password: "ApplicantPassword123",
}));
check("regular user registration succeeds", regUser.status === 201 && Boolean(regUser.json?.access), `status ${regUser.status}`);
const nonStaffAdminLogin = await api("/api/v1/admin/auth/login", jsonInit("POST", {
  email: "applicant@local.test",
  password: "ApplicantPassword123",
}));
check("non-staff user rejected on admin login", nonStaffAdminLogin.status === 403, `status ${nonStaffAdminLogin.status}`);

// Signed-in regular public user can save a keyword subscription and appears in admin users filter.
const kwSaved = await api("/api/v1/keyword-subscriptions/", jsonInit("POST", { query_text: "customs" }, regUser.json?.access));
check("signed-in keyword subscription saved", kwSaved.status === 200, `status ${kwSaved.status}`);
const kwUsers = await api("/api/v1/admin/users/?user_type=keyword", { headers: { authorization: `Bearer ${token}` } });
check("admin users maps keyword filter", kwUsers.status === 200 && (kwUsers.json?.results || []).some((u: any) => u.user_type === "KEYWORD_SUBSCRIBER"),
  `count=${kwUsers.json?.count}`);

// 22. Password change rotates token_version, invalidating old JWT and returning working new JWT.
const oldUserToken = regUser.json?.access;
const pwChange = await api("/api/v1/auth/password/change/", jsonInit("POST", {
  old_password: "ApplicantPassword123",
  new_password: "NewApplicantPassword456",
}, oldUserToken));
const oldTokenCheck = await api("/api/v1/auth/me/", { headers: { authorization: `Bearer ${oldUserToken}` } });
const newTokenCheck = await api("/api/v1/auth/me/", { headers: { authorization: `Bearer ${pwChange.json?.access || ""}` } });
check("password change revokes old JWT and issues fresh JWT",
  pwChange.status === 200 && oldTokenCheck.status === 401 && newTokenCheck.status === 200,
  `change=${pwChange.status}, old=${oldTokenCheck.status}, new=${newTokenCheck.status}`);

// 23. Media endpoint unwraps raster-in-SVG wrappers to native raster bytes for OG/social previews.
const ogCoverRes = await handleApiRequest(new Request("http://127.0.0.1/api/v1/media/job-cover/0032-GA?og=1"));
const ogCoverMime = ogCoverRes?.headers.get("content-type") || "";
check("media ?og=1 serves raster image (not SVG)",
  ogCoverRes?.status === 200 && /^image\/(jpeg|png|webp)$/i.test(ogCoverMime),
  `status=${ogCoverRes?.status}, mime=${ogCoverMime}`);

const headCoverRes = await handleApiRequest(
  new Request("http://127.0.0.1/api/v1/media/job-cover/0032-GA?v=smoke", { method: "HEAD" }),
);
check("media HEAD returns headers without body",
  headCoverRes?.status === 200 &&
    Number(headCoverRes?.headers.get("content-length") || 0) > 0 &&
    (await headCoverRes?.text()) === "",
  `status=${headCoverRes?.status}, length=${headCoverRes?.headers.get("content-length")}`);

const r2Dry = await api("/api/v1/admin/media/r2-backfill", jsonInit("POST", { dry_run: true, limit: 5 }, token));
const r2ApplyRefused = await api("/api/v1/admin/media/r2-backfill", jsonInit("POST", { dry_run: false, limit: 1 }, token));
check("R2 backfill dry-run manifest + apply refused in turso mode",
  r2Dry.status === 200 && r2Dry.json?.dryRun === true && r2Dry.json?.storageMode === "turso" &&
    Array.isArray(r2Dry.json?.items) && r2ApplyRefused.status === 409,
  `dry=${r2Dry.status}/${r2Dry.json?.selected} apply=${r2ApplyRefused.status}`);

// 24. Agency logo upload enforces the 250 KB cap (prevents 1.68 MB uncompressed uploads).
const bigPngBuf = Buffer.alloc(300 * 1024, 0);
Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(bigPngBuf, 0);
const bigLogoRes = await api("/api/v1/admin/agencies/1", jsonInit("PATCH", {
  logo_data_url: `data:image/png;base64,${bigPngBuf.toString("base64")}`,
}, token));
check("oversized agency logo (>250 KB) rejected with 400",
  bigLogoRes.status === 400,
  `status=${bigLogoRes.status}`);

// 25. Contact form validates input and logs valid submissions.
const badContact = await api("/api/v1/contact", jsonInit("POST", {
  name: "Test", email: "not-an-email", department: "Scam report", subject: "Fake URL", message: "Details",
}));
const goodContact = await api("/api/v1/contact", jsonInit("POST", {
  name: "Amina Bello", email: "amina@example.com", department: "Scam report", subject: "Suspicious portal", message: "Fake URL found.",
}));
check("contact endpoint validates email and accepts valid report",
  badContact.status === 400 && goodContact.status === 200 && goodContact.json?.ok === true,
  `bad=${badContact.status}, good=${goodContact.status}`);

// 26. NDPA 2023 self-service data export & account deletion work cleanly for non-staff accounts.
const freshUserToken = pwChange.json?.access || "";
const exportRes = await api("/api/v1/auth/me/export/", { headers: { authorization: `Bearer ${freshUserToken}` } });
check("NDPA data export returns user profile and collections",
  exportRes.status === 200 && exportRes.json?.profile?.email === "applicant@local.test" && Array.isArray(exportRes.json?.saved_jobs),
  `status=${exportRes.status}`);

const deleteMeRes = await api("/api/v1/auth/me/", { method: "DELETE", headers: { authorization: `Bearer ${freshUserToken}` } });
const postDeleteCheck = await api("/api/v1/auth/me/", { headers: { authorization: `Bearer ${freshUserToken}` } });
check("NDPA self-delete removes user account and invalidates session",
  deleteMeRes.status === 200 && deleteMeRes.json?.ok === true && postDeleteCheck.status === 401,
  `delete=${deleteMeRes.status}, postCheck=${postDeleteCheck.status}`);

// 27. Public /api/v1/jobs defaults to urgency sort (open jobs first, closed after open).
const urgencyList = await api("/api/v1/jobs/");
const urgencyResults = Array.isArray(urgencyList.json?.results) ? urgencyList.json.results : [];
const firstClosedIdx = urgencyResults.findIndex((j: any) => j.status === "closed");
const lastOpenIdx = urgencyResults.reduce((acc: number, j: any, idx: number) => (j.status !== "closed" ? idx : acc), -1);
check("public jobs sort open jobs before closed jobs by default",
  urgencyList.status === 200 && urgencyResults.length > 0 && (firstClosedIdx === -1 || firstClosedIdx > lastOpenIdx),
  `firstClosed=${firstClosedIdx}, lastOpen=${lastOpenIdx}`);

// 28. Phase A: HttpOnly cookie auth, refresh-token rotation + reuse detection, MFA lifecycle, and session revocation.
const { generateTotpCode } = await import(pathToFileURL(join(process.cwd(), "server/auth-security.ts")).href);
const extractCookies = (headers: Headers) => {
  const list = typeof (headers as any).getSetCookie === "function"
    ? (headers as any).getSetCookie() as string[]
    : (headers.get("set-cookie") ? [headers.get("set-cookie")!] : []);
  return list.map((c) => c.split(";")[0]).join("; ");
};
const mergeCookies = (base: string, next: string) => {
  const map = new Map<string, string>();
  for (const src of [base, next]) {
    for (const part of src.split(";")) {
      const idx = part.indexOf("=");
      if (idx <= 0) continue;
      map.set(part.slice(0, idx).trim(), part.slice(idx + 1).trim());
    }
  }
  return Array.from(map.entries()).map(([k, v]) => `${k}=${v}`).join("; ");
};

const cookieLogin = await api("/api/v1/admin/auth/login", jsonInit("POST", { email: "admin@local.test", password: "local-admin-pass" }));
const cookieHeader1 = extractCookies(cookieLogin.headers);
check("admin login sets HttpOnly access and refresh cookies",
  cookieHeader1.includes("ra_admin_access=") && cookieHeader1.includes("ra_admin_refresh="),
  cookieHeader1 ? "cookies present" : "missing cookies");

const meViaCookie = await api("/api/v1/admin/auth/me/", { headers: { cookie: cookieHeader1 } });
check("admin /auth/me authenticates via HttpOnly cookie without Bearer header",
  meViaCookie.status === 200 && meViaCookie.json?.email === "admin@local.test",
  `status=${meViaCookie.status}`);

// Refresh rotation
const refresh1 = await api("/api/v1/admin/auth/refresh/", { method: "POST", headers: { cookie: cookieHeader1, "content-type": "application/json" }, body: "{}" });
const cookieHeader2 = extractCookies(refresh1.headers);
const meAfterRotate = await api("/api/v1/admin/auth/me/", { headers: { cookie: cookieHeader2 } });
check("admin refresh rotates cookies and new session works",
  refresh1.status === 200 && Boolean(refresh1.json?.access) && meAfterRotate.status === 200,
  `refresh=${refresh1.status}, me=${meAfterRotate.status}`);

// Refresh reuse detection (replaying cookieHeader1 must revoke family and invalidate cookieHeader2)
const replayRefresh = await api("/api/v1/admin/auth/refresh/", { method: "POST", headers: { cookie: cookieHeader1, "content-type": "application/json" }, body: "{}" });
const meAfterReuse = await api("/api/v1/admin/auth/me/", { headers: { cookie: cookieHeader2 } });
check("reusing rotated refresh token triggers family revocation",
  replayRefresh.status === 401 && meAfterReuse.status === 401,
  `replay=${replayRefresh.status}, postReuseMe=${meAfterReuse.status}`);

// Fresh login for MFA + session tests
const mfaLogin1 = await api("/api/v1/admin/auth/login", jsonInit("POST", { email: "admin@local.test", password: "local-admin-pass" }));
const mfaCookies1 = extractCookies(mfaLogin1.headers);

const mfaSetupNoPass = await api("/api/v1/admin/auth/mfa/setup/", {
  method: "POST",
  headers: { cookie: mfaCookies1, "content-type": "application/json" },
  body: "{}",
});
check("admin MFA setup requires current password re-authentication (400)", mfaSetupNoPass.status === 400, `status=${mfaSetupNoPass.status}`);

const mfaSetup = await api("/api/v1/admin/auth/mfa/setup/", {
  method: "POST",
  headers: { cookie: mfaCookies1, "content-type": "application/json" },
  body: JSON.stringify({ password: "local-admin-pass" }),
});
const totpSecret = mfaSetup.json?.secret || "";
const totpCode1 = totpSecret ? generateTotpCode(totpSecret, Date.now()) : "";
const mfaEnable = await api("/api/v1/admin/auth/mfa/enable/", {
  method: "POST",
  headers: { cookie: mfaCookies1, "content-type": "application/json" },
  body: JSON.stringify({ code: totpCode1, password: "local-admin-pass" }),
});
const recoveryCodes: string[] = mfaEnable.json?.recovery_codes || [];
check("admin MFA setup and enable returns 10 recovery codes",
  mfaSetup.status === 200 && mfaEnable.status === 200 && recoveryCodes.length === 10,
  `setup=${mfaSetup.status}, enable=${mfaEnable.status}, codes=${recoveryCodes.length}`);

// Login now demands MFA challenge
const mfaChallengeLogin = await api("/api/v1/admin/auth/login", jsonInit("POST", { email: "admin@local.test", password: "local-admin-pass" }));
check("MFA-enabled admin login returns challenge instead of tokens",
  mfaChallengeLogin.status === 200 && mfaChallengeLogin.json?.mfa_required === true && Boolean(mfaChallengeLogin.json?.mfa_challenge) && !mfaChallengeLogin.json?.access,
  `mfa_required=${mfaChallengeLogin.json?.mfa_required}`);

// Complete login using a single-use recovery code
const mfaVerifyRecovery = await api("/api/v1/admin/auth/mfa/verify/", jsonInit("POST", {
  mfa_challenge: mfaChallengeLogin.json?.mfa_challenge,
  code: recoveryCodes[0],
}));
const mfaAuthedCookies = extractCookies(mfaVerifyRecovery.headers);
check("MFA verification succeeds with single-use recovery code",
  mfaVerifyRecovery.status === 200 && mfaAuthedCookies.includes("ra_admin_access="),
  `status=${mfaVerifyRecovery.status}`);

// Reusing the same recovery code must fail
const mfaChallenge2 = await api("/api/v1/admin/auth/login", jsonInit("POST", { email: "admin@local.test", password: "local-admin-pass" }));
const mfaReuseRecovery = await api("/api/v1/admin/auth/mfa/verify/", jsonInit("POST", {
  mfa_challenge: mfaChallenge2.json?.mfa_challenge,
  code: recoveryCodes[0],
}));
check("reused recovery code is rejected",
  mfaReuseRecovery.status === 401,
  `status=${mfaReuseRecovery.status}`);

// Active sessions listing + revoke
const sessionsList = await api("/api/v1/admin/auth/sessions/", { headers: { cookie: mfaAuthedCookies } });
check("active admin sessions endpoint lists tracked sessions",
  sessionsList.status === 200 && Array.isArray(sessionsList.json?.results) && sessionsList.json.results.length >= 1,
  `count=${sessionsList.json?.results?.length}`);

// Disable MFA using another unused recovery code
const mfaDisable = await api("/api/v1/admin/auth/mfa/disable/", {
  method: "POST",
  headers: { cookie: mfaAuthedCookies, "content-type": "application/json" },
  body: JSON.stringify({ password: "local-admin-pass", code: recoveryCodes[1] }),
});
check("admin MFA disable succeeds with password + recovery code",
  mfaDisable.status === 200 && mfaDisable.json?.enabled === false,
  `status=${mfaDisable.status}`);

// Logout clears cookies and revokes access
const logoutRes = await api("/api/v1/admin/auth/logout/", { method: "POST", headers: { cookie: mfaAuthedCookies } });
const meAfterLogout = await api("/api/v1/admin/auth/me/", { headers: { cookie: mfaAuthedCookies } });
check("admin logout revokes session and clears cookies",
  logoutRes.status === 200 && meAfterLogout.status === 401,
  `logout=${logoutRes.status}, postLogoutMe=${meAfterLogout.status}`);

// 29. Phase B: Independent Agency Domain Verification (prevent self-certification).
const phaseBLogin = await api("/api/v1/admin/auth/login", jsonInit("POST", { email: "admin@local.test", password: "local-admin-pass" }));
let phaseBCookies = extractCookies(phaseBLogin.headers);

// Seed a regular non-superuser staff account: without an explicit staff_roles row,
// it must fail closed to read_only (403 on mutations) before super_admin assigns editor.
const editorSalt = crypto.randomBytes(16).toString("base64");
const editorHash = crypto.pbkdf2Sync("EditorPass123456", editorSalt, 600000, 32, "sha256").toString("base64");
const editorInsert = await db.execute({
  sql: "INSERT INTO auth_user (username, email, password, is_active, is_staff, is_superuser) VALUES ('editor_staff', 'editor@local.test', ?, 1, 1, 0)",
  args: [`pbkdf2_sha256$600000$${editorSalt}$${editorHash}`],
});
const editorUserId = Number(editorInsert.lastInsertRowid);
const loginEditor = async () => {
  const res = await api("/api/v1/admin/auth/login", jsonInit("POST", { email: "editor@local.test", password: "EditorPass123456" }));
  return extractCookies(res.headers);
};
let editorCookies = await loginEditor();

const unassignedStaffBlocked = await api("/api/v1/admin/alerts/", {
  method: "POST",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({
    ...baseJob,
    title: "Unassigned Staff Read-Only Block Test",
    source_url: "https://recruitment.customs.gov.ng/unassigned-block",
    status: "PENDING",
  }),
});
check("unassigned non-superuser staff defaults to read_only and is blocked from creating alerts (403)",
  unassignedStaffBlocked.status === 403,
  `status=${unassignedStaffBlocked.status}`);

// Sensitive role assignment must fail closed (403 STEP_UP_REQUIRED) before step-up verification
const preStepUpRoleBlocked = await api(`/api/v1/admin/staff/${editorUserId}/role/`, {
  method: "PATCH",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ role: "editor" }),
});
const phaseBReauth = await api("/api/v1/admin/auth/reauth", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ password: "local-admin-pass" }),
});
phaseBCookies = mergeCookies(phaseBCookies, extractCookies(phaseBReauth.headers));
check("sensitive role update blocks before step-up (403 STEP_UP_REQUIRED) and succeeds after /reauth",
  preStepUpRoleBlocked.status === 403 &&
  preStepUpRoleBlocked.json?.code === "STEP_UP_REQUIRED" &&
  phaseBReauth.status === 200 &&
  phaseBCookies.includes("ra_admin_stepup="),
  `pre=${preStepUpRoleBlocked.status}/${preStepUpRoleBlocked.json?.code} reauth=${phaseBReauth.status}`);

// Explicitly assign editor role via super_admin; role change must revoke existing staff sessions
const oldEditorCookies = editorCookies;
const assignEditorRole = await api(`/api/v1/admin/staff/${editorUserId}/role/`, {
  method: "PATCH",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ role: "editor" }),
});
const oldEditorRevoked = await api("/api/v1/admin/auth/me/", { headers: { cookie: oldEditorCookies } });
editorCookies = await loginEditor();
check("super_admin explicitly assigns editor role and revokes prior staff sessions",
  assignEditorRole.status === 200 && oldEditorRevoked.status === 401,
  `assign=${assignEditorRole.status}, priorSessionMe=${oldEditorRevoked.status}`);

// Custom agency CANNOT self-certify domain to publish APPROVED immediately
const customApprovedAttempt = await api("/api/v1/admin/alerts/", {
  method: "POST",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({
    ...baseJob,
    agency_id: null,
    custom_agency_name: "Independent Verification Test Commission",
    custom_agency_acronym: "IVTC",
    title: "IVTC Recruitment 2026",
    source_url: "https://careers.ivtc.gov.ng/vacancies/2026",
    status: "APPROVED",
  }),
});
check("custom agency cannot self-certify official domain to publish APPROVED",
  customApprovedAttempt.status === 400,
  `status=${customApprovedAttempt.status}: ${customApprovedAttempt.json?.error || ""}`);

// Verify domain was queued as 'pending' and NOT added to agencies.official_domains
const dvList = await api("/api/v1/admin/domain-verifications/?status=pending", { headers: { cookie: phaseBCookies } });
const ivtcPending = (dvList.json?.results || []).find((r: any) => r.domain === "careers.ivtc.gov.ng");
check("custom agency candidate domain queued as pending verification",
  dvList.status === 200 && Boolean(ivtcPending) && ivtcPending.status === "pending",
  ivtcPending ? `id=${ivtcPending.id} status=${ivtcPending.status}` : "not queued");

// Non-superuser staff cannot approve the domain
const editorApproveAttempt = await api(`/api/v1/admin/domain-verifications/${ivtcPending?.id}/review/`, {
  method: "POST",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({ status: "approved", evidence_notes: "self-approval attempt" }),
});
check("ordinary staff cannot approve official domains (403)",
  editorApproveAttempt.status === 403,
  `status=${editorApproveAttempt.status}`);

// Independent domain review: even a super_admin cannot approve a domain they submitted themselves
const selfSubmittedDv = await api("/api/v1/admin/agencies/1/domains/", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({
    domain: "self-review-check.customs.gov.ng",
    evidence_url: "https://self-review-check.customs.gov.ng/about",
    evidence_notes: "Self-review guard verification.",
  }),
});
const selfReviewAttempt = await api(`/api/v1/admin/domain-verifications/${selfSubmittedDv.json?.verification?.id}/review/`, {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ status: "approved", evidence_notes: "Attempting self-approval" }),
});
check("domain submitter cannot self-approve even as super_admin (403)",
  selfSubmittedDv.status === 201 && selfReviewAttempt.status === 403,
  `submit=${selfSubmittedDv.status}, selfReview=${selfReviewAttempt.status}`);

// Authorized administrator (different from submitter editor_staff) approves the domain with evidence
const adminApproveDv = await api(`/api/v1/admin/domain-verifications/${ivtcPending?.id}/review/`, {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({
    status: "approved",
    evidence_url: "https://careers.ivtc.gov.ng/about",
    evidence_notes: "Verified against official federal gazette.",
  }),
});
check("authorized admin approves pending domain and syncs official_domains",
  adminApproveDv.status === 200 && Array.isArray(adminApproveDv.json?.official_domains) && adminApproveDv.json.official_domains.includes("careers.ivtc.gov.ng"),
  `status=${adminApproveDv.status}`);

// Now publishing on the verified domain succeeds
const customPostApproval = await api("/api/v1/admin/alerts/", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({
    ...baseJob,
    agency_id: ivtcPending?.agency_id,
    title: "IVTC Recruitment 2026 Verified",
    source_url: "https://careers.ivtc.gov.ng/vacancies/2026",
    status: "APPROVED",
  }),
});
check("alert publishes after independent domain approval",
  customPostApproval.status === 201,
  `status=${customPostApproval.status}`);

// Revoking the domain removes it from official_domains and blocks subsequent APPROVED alerts
const adminRevokeDv = await api(`/api/v1/admin/domain-verifications/${ivtcPending?.id}/review/`, {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ status: "revoked", reason: "Domain compromised or expired." }),
});
const blockedAfterRevoke = await api("/api/v1/admin/alerts/", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({
    ...baseJob,
    agency_id: ivtcPending?.agency_id,
    title: "IVTC Post-Revoke Attempt 2026",
    source_url: "https://careers.ivtc.gov.ng/vacancies/2027",
    status: "APPROVED",
  }),
});
check("revoking a domain removes it and blocks new APPROVED alerts",
  adminRevokeDv.status === 200 && !(adminRevokeDv.json?.official_domains || []).includes("careers.ivtc.gov.ng") && blockedAfterRevoke.status === 400,
  `revoke=${adminRevokeDv.status}, blocked=${blockedAfterRevoke.status}`);

// 30. Phase C: Institution pagination, tier reconciliation, and state-aware collision protection.
const pubInst = await api("/api/v1/institutions?page=1&page_size=10");
check("public /api/v1/institutions paginates and reconciles tier counts",
  pubInst.status === 200 &&
  Array.isArray(pubInst.json?.results) &&
  pubInst.json.results.length === 10 &&
  pubInst.json.page === 1 &&
  pubInst.json.page_size === 10 &&
  pubInst.json.tier_counts?.A === 291 &&
  pubInst.json.tier_counts?.B === 3947 &&
  pubInst.json.tier_counts?.C === 106,
  `len=${pubInst.json?.results?.length} total=${pubInst.json?.total} tiers=${JSON.stringify(pubInst.json?.tier_counts)}`);

// Import same-name institutions in different states without slugs -> must create two distinct rows
const collisionImport = await api("/api/v1/admin/institutions/import/", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({
    items: [
      {
        name: "Smoke Test Ministry of Works",
        category: "state-mda",
        state: "Lagos",
        source_url: "https://lagosstate.gov.ng/works",
      },
      {
        name: "Smoke Test Ministry of Works",
        category: "state-mda",
        state: "Kaduna",
        source_url: "https://kdsg.gov.ng/works",
      },
      {
        name: "Smoke Test Ministry of Works",
        slug: "smoke-test-ministry-of-works-lagos",
        category: "state-mda",
        state: "Kano",
        source_url: "https://kanostate.gov.ng/works",
      },
    ],
  }),
});
const adminInstSearch = await api("/api/v1/admin/institutions?search=Smoke%20Test%20Ministry%20of%20Works&page=1&page_size=20", {
  headers: { cookie: phaseBCookies },
});
const matchedStates = (adminInstSearch.json?.results || []).map((r: any) => r.state).sort();
check("same-name institutions across states preserved without overwrite",
  collisionImport.status === 200 &&
  collisionImport.json?.imported === 3 &&
  collisionImport.json?.disambiguated === 1 &&
  matchedStates.length === 3 &&
  matchedStates.join(",") === "Kaduna,Kano,Lagos",
  `states=${matchedStates.join(",")} disambiguated=${collisionImport.json?.disambiguated}`);

// 31. Phase D: Server-enforced RBAC across all 5 admin roles.
const superMe = await api("/api/v1/admin/auth/me/", { headers: { cookie: phaseBCookies } });
const staffListRes = await api("/api/v1/admin/staff/", { headers: { cookie: phaseBCookies } });
const editorStaffRow = (staffListRes.json?.results || []).find((s: any) => s.username === "editor_staff");
check("owner resolves to super_admin and can list staff roles",
  superMe.status === 200 && superMe.json?.role === "super_admin" && staffListRes.status === 200 && Boolean(editorStaffRow),
  `role=${superMe.json?.role} staffCount=${staffListRes.json?.count}`);

// Owner cannot self-demote
const selfDemote = await api(`/api/v1/admin/staff/${superMe.json?.id}/role/`, {
  method: "PATCH",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ role: "editor" }),
});
check("super_admin cannot self-demote (400)", selfDemote.status === 400, `status=${selfDemote.status}`);

// Role: read_only -> GET allowed, mutations return 403
const setReadOnly = await api(`/api/v1/admin/staff/${editorStaffRow?.id}/role/`, {
  method: "PATCH",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ role: "read_only" }),
});
editorCookies = await loginEditor();
const roAlertsGet = await api("/api/v1/admin/alerts/", { headers: { cookie: editorCookies } });
const roAlertPost = await api("/api/v1/admin/alerts/", {
  method: "POST",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({ ...baseJob, title: "RO Blocked", source_url: "https://recruitment.customs.gov.ng/ro-test" }),
});
const roBroadcast = await api("/api/v1/admin/broadcast/", {
  method: "POST",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({ text: "Unauthorized broadcast" }),
});
const roNotifQueueBlk = await api("/api/v1/admin/notifications/queue", { headers: { cookie: editorCookies } });
const roNotifCountsBlk = await api("/api/v1/admin/notifications/counts?alert_ids=1", { headers: { cookie: editorCookies } });
const roTgQueueBlk = await api("/api/v1/admin/telegram-queue", { headers: { cookie: editorCookies } });
const roSocialDraftsBlk = await api("/api/v1/admin/social-drafts", { headers: { cookie: editorCookies } });
check("read_only role can read alerts (200) but cannot read notification/telegram/social queues, create alerts, or broadcast (403)",
  setReadOnly.status === 200 && roAlertsGet.status === 200 && roAlertPost.status === 403 && roBroadcast.status === 403 && roNotifQueueBlk.status === 403 && roNotifCountsBlk.status === 403 && roTgQueueBlk.status === 403 && roSocialDraftsBlk.status === 403,
  `get=${roAlertsGet.status} post=${roAlertPost.status} broadcast=${roBroadcast.status} nq=${roNotifQueueBlk.status} ncnt=${roNotifCountsBlk.status} tg=${roTgQueueBlk.status} soc=${roSocialDraftsBlk.status}`);

// Role: content_manager -> can create PENDING draft, blocked from publishing APPROVED or reading users
await api(`/api/v1/admin/staff/${editorStaffRow?.id}/role/`, {
  method: "PATCH",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ role: "content_manager" }),
});
editorCookies = await loginEditor();
const cmDraft = await api("/api/v1/admin/alerts/", {
  method: "POST",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({ ...baseJob, title: "CM Draft Test 2026", status: "PENDING", source_url: "https://recruitment.customs.gov.ng/cm-draft" }),
});
const cmPublishBlocked = await api("/api/v1/admin/alerts/", {
  method: "POST",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({ ...baseJob, title: "CM Publish Blocked 2026", status: "APPROVED", source_url: "https://recruitment.customs.gov.ng/cm-pub" }),
});
const cmUsersBlocked = await api("/api/v1/admin/users/", { headers: { cookie: editorCookies } });
check("content_manager can save PENDING drafts (201) but cannot publish (403) or view users (403)",
  cmDraft.status === 201 && cmPublishBlocked.status === 403 && cmUsersBlocked.status === 403,
  `draft=${cmDraft.status} publish=${cmPublishBlocked.status} users=${cmUsersBlocked.status}`);

// Role: administrator -> can view users & approve domains, blocked from managing staff roles & deleting users
await api(`/api/v1/admin/staff/${editorStaffRow?.id}/role/`, {
  method: "PATCH",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ role: "administrator" }),
});
editorCookies = await loginEditor();
const adminUsersOk = await api("/api/v1/admin/users/", { headers: { cookie: editorCookies } });
const adminRoleBlocked = await api(`/api/v1/admin/staff/${superMe.json?.id}/role/`, {
  method: "PATCH",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({ role: "read_only" }),
});
const adminDeleteUserBlocked = await api("/api/v1/admin/users/99999/", {
  method: "DELETE",
  headers: { cookie: editorCookies },
});
check("administrator can view users (200) but cannot manage staff roles (403) or delete users (403)",
  adminUsersOk.status === 200 && adminRoleBlocked.status === 403 && adminDeleteUserBlocked.status === 403,
  `users=${adminUsersOk.status} rolePatch=${adminRoleBlocked.status} delUser=${adminDeleteUserBlocked.status}`);

// 32. Phase E: Body size limits (413), paginated audit logs, persistent rate_limits, and blog partial PUT preservation.
const oversizedPayload = JSON.stringify({
  name: "Test",
  email: "test@example.com",
  department: "General",
  subject: "Oversized",
  message: "A".repeat(300 * 1024),
});
const bodyLimitRes = await api("/api/v1/contact", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: oversizedPayload,
});
check("oversized JSON payload (>256 KB) rejected with 413",
  bodyLimitRes.status === 413,
  `status=${bodyLimitRes.status}`);

const auditLogsRes = await api("/api/v1/admin/audit-logs?page=1&page_size=25", { headers: { cookie: phaseBCookies } });
const auditActions = new Set((auditLogsRes.json?.results || []).map((r: any) => r.action));
check("paginated admin audit logs capture security, RBAC, domain, and publish actions",
  auditLogsRes.status === 200 &&
  auditLogsRes.json?.count >= 5 &&
  auditActions.has("ADMIN_ROLE_UPDATED") &&
  auditActions.has("ADMIN_ACCESS_DENIED"),
  `total=${auditLogsRes.json?.count}`);

const rateLimitRows = await count("SELECT COUNT(*) AS c FROM rate_limits");
check("persistent DB-backed rate_limits table records rate buckets",
  rateLimitRows >= 1,
  `buckets=${rateLimitRows}`);

const createdBlogId = blog.json?.id;
const partialBlogPut = await api(`/api/v1/admin/blog/${createdBlogId}/`, {
  method: "PUT",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ excerpt: "Updated excerpt only." }),
});
check("blog partial PUT preserves is_published when omitted",
  partialBlogPut.status === 200 && partialBlogPut.json?.is_published === true && partialBlogPut.json?.excerpt === "Updated excerpt only.",
  `status=${partialBlogPut.status} published=${partialBlogPut.json?.is_published}`);

// 33. Stage 3 Security Hardening: CSRF Origin guard (403/415) & immediate single-session access cookie revocation.
const csrfBadOrigin = await api("/api/v1/admin/alerts/", {
  method: "POST",
  headers: {
    cookie: phaseBCookies,
    origin: "https://evil-attacker.example",
    "content-type": "application/json",
  },
  body: JSON.stringify({ title: "CSRF Attempt" }),
});
const csrfTextPlain = await api("/api/v1/admin/alerts/", {
  method: "POST",
  headers: {
    cookie: phaseBCookies,
    origin: ORIGIN,
    "content-type": "text/plain",
  },
  body: JSON.stringify({ title: "CSRF Text Plain Attempt" }),
});
check("CSRF guard blocks cross-origin (403) and simple text/plain cookie mutations (415)",
  csrfBadOrigin.status === 403 && csrfTextPlain.status === 415,
  `badOrigin=${csrfBadOrigin.status}, textPlain=${csrfTextPlain.status}`);

// Immediate single-session revocation: create a second device session, revoke ONLY it,
// verify its existing access cookie immediately returns 401 while the first session stays 200!
const secondDeviceLogin = await api("/api/v1/admin/auth/login", jsonInit("POST", { email: "admin@local.test", password: "local-admin-pass" }));
const secondDeviceCookies = extractCookies(secondDeviceLogin.headers);
const secondDeviceSessions = await api("/api/v1/admin/auth/sessions/", { headers: { cookie: secondDeviceCookies } });
const currentSecondSess = (secondDeviceSessions.json?.results || []).find((s: any) => s.is_current);
const revokeSecond = await api(`/api/v1/admin/auth/sessions/${currentSecondSess?.id}/revoke/`, {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: "{}",
});
const secondMeAfterRevoke = await api("/api/v1/admin/auth/me/", { headers: { cookie: secondDeviceCookies } });
const firstMeStillAlive = await api("/api/v1/admin/auth/me/", { headers: { cookie: phaseBCookies } });
check("revoking a single session immediately invalidates its access cookie without affecting sibling sessions",
  revokeSecond.status === 200 && secondMeAfterRevoke.status === 401 && firstMeStillAlive.status === 200,
  `revoke=${revokeSecond.status}, revokedMe=${secondMeAfterRevoke.status}, siblingMe=${firstMeStillAlive.status}`);

// 34. Phase 1 Gate 2: Media integrity (RBAC media:read/write/delete, in-use refusal, exact-key soft quarantine, replace, restore & audit).
const mediaListRes = await api("/api/v1/admin/media?status=all&limit=200", { headers: { cookie: phaseBCookies } });
const inUseJobCover = (mediaListRes.json?.results || []).find(
  (m: any) => m.kind === "job-cover" && m.usageCount >= 1 && !m.isQuarantined,
);
check("admin media endpoint lists reconciled assets with exact usage counts",
  mediaListRes.status === 200 && mediaListRes.json?.reconciled === true && Boolean(inUseJobCover),
  `total=${mediaListRes.json?.total} reconciled=${mediaListRes.json?.reconciled}`);

const mediaDetailRes = await api(`/api/v1/admin/media/${inUseJobCover?.id}`, { headers: { cookie: phaseBCookies } });
check("admin media detail endpoint returns tracked usages list alongside summary",
  mediaDetailRes.status === 200 &&
  Array.isArray(mediaDetailRes.json?.usages) &&
  mediaDetailRes.json.usages.some((u: any) => u.entityType === "alert") &&
  !JSON.stringify(mediaDetailRes.json).includes("dataBase64"),
  `status=${mediaDetailRes.status} usages=${mediaDetailRes.json?.usages?.length}`);

// Refuses quarantining an in-use asset (409 IN_USE)
const deleteInUseRes = await api(`/api/v1/admin/media/${inUseJobCover?.id}`, {
  method: "DELETE",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ reason: "Attempted delete of in-use cover" }),
});
check("quarantining an in-use media asset is refused with 409 IN_USE",
  deleteInUseRes.status === 409 && deleteInUseRes.json?.code === "IN_USE",
  `status=${deleteInUseRes.status} code=${deleteInUseRes.json?.code}`);

// Verify no admin media payload exposes raw dataBase64/data_base64
const mediaListRaw = JSON.stringify(mediaListRes.json || {});
check("admin media list responses never expose dataBase64 payloads",
  !mediaListRaw.includes("dataBase64") && !mediaListRaw.includes("data_base64"),
  `hasDataBase64=${mediaListRaw.includes("dataBase64") || mediaListRaw.includes("data_base64")}`);

// Editor has media:read + media:write, but is blocked from media:delete (quarantine, restore, reconcile, quarantine_old) and self-verification
await api(`/api/v1/admin/staff/${editorStaffRow?.id}/role/`, {
  method: "PATCH",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ role: "editor" }),
});
editorCookies = await loginEditor();
const editorUpload = await api("/api/v1/admin/media", {
  method: "POST",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({
    kind: "job-cover",
    owner_key: "gate2-smoke-asset",
    data_url: png1x1,
    alt_text: "Gate 2 smoke test cover",
  }),
});
const uploadedMediaId = editorUpload.json?.asset?.id;
const editorDeleteBlocked = await api(`/api/v1/admin/media/${uploadedMediaId}`, {
  method: "DELETE",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({ reason: "Editor delete attempt" }),
});
const editorReconcileBlocked = await api("/api/v1/admin/media/reconcile", {
  method: "POST",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: "{}",
});
const editorSelfVerifyBlocked = await api("/api/v1/admin/media", {
  method: "POST",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({
    kind: "logo",
    owner_key: "gate2-self-verify-attempt",
    data_url: png1x1,
    verification_status: "verified",
  }),
});
check("editor can upload media (201) but is blocked from delete (403), reconcile (403), and self-verification (403)",
  editorUpload.status === 201 && Boolean(uploadedMediaId) && editorDeleteBlocked.status === 403 && editorReconcileBlocked.status === 403 && editorSelfVerifyBlocked.status === 403,
  `upload=${editorUpload.status} del=${editorDeleteBlocked.status} reconcile=${editorReconcileBlocked.status} selfVerify=${editorSelfVerifyBlocked.status}`);

// Independent media verification: super_admin can verify editor's upload, but cannot self-verify own upload
const superVerifyEditorAsset = await api(`/api/v1/admin/media/${uploadedMediaId}`, {
  method: "PATCH",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ verification_status: "verified" }),
});
const superOwnUpload = await api("/api/v1/admin/media", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({
    kind: "logo",
    owner_key: "gate2-super-own-logo",
    data_url: png1x1,
  }),
});
const superSelfVerifyBlocked = await api(`/api/v1/admin/media/${superOwnUpload.json?.asset?.id}`, {
  method: "PATCH",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ verification_status: "verified" }),
});
check("independent media verification allows verifying another user's upload (200) and blocks self-verification (403)",
  superVerifyEditorAsset.status === 200 && superVerifyEditorAsset.json?.asset?.verificationStatus === "verified" && superOwnUpload.status === 201 && superSelfVerifyBlocked.status === 403,
  `verifyOther=${superVerifyEditorAsset.status} selfVerify=${superSelfVerifyBlocked.status}`);

// Super admin quarantines unused uploaded asset -> public GET returns 404 -> manual assignment of quarantined/missing URL rejected -> restore -> public GET returns 200
const uploadedAssetUrl = String(editorUpload.json?.asset?.url || "");
const quarantineOk = await api(`/api/v1/admin/media/${uploadedMediaId}`, {
  method: "DELETE",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ reason: "Smoke test quarantine" }),
});
const publicWhileQuarantined = await handleApiRequest(new Request(`${ORIGIN}${uploadedAssetUrl}`));

// Manual assignment of quarantined media URL (409) or nonexistent media URL (400) is rejected
const assignQuarantined = await api("/api/v1/admin/alerts/", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({
    ...baseJob,
    title: "Gate 2 Quarantined Cover Reject Test 2026",
    status: "PENDING",
    source_url: "https://recruitment.customs.gov.ng/gate2-quarantined-reject",
    cover_image: uploadedAssetUrl,
  }),
});
const assignMissing = await api("/api/v1/admin/alerts/", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({
    ...baseJob,
    title: "Gate 2 Missing Cover Reject Test 2026",
    status: "PENDING",
    source_url: "https://recruitment.customs.gov.ng/gate2-missing-reject",
    cover_image: "/api/v1/media/job-cover/nonexistent-cover-xyz.png",
  }),
});
check("manual assignment of quarantined (409) or missing (400) media URL is rejected on entity creation",
  assignQuarantined.status === 409 && assignMissing.status === 400,
  `quarantined=${assignQuarantined.status} missing=${assignMissing.status}`);

const restoreOk = await api(`/api/v1/admin/media/${uploadedMediaId}/restore`, {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: "{}",
});
const publicAfterRestore = await handleApiRequest(new Request(`${ORIGIN}${uploadedAssetUrl}`));
check("quarantined asset returns 404 publicly and serves 200 again immediately after restore",
  quarantineOk.status === 200 && publicWhileQuarantined?.status === 404 && restoreOk.status === 200 && publicAfterRestore?.status === 200,
  `quarantine=${quarantineOk.status} pub404=${publicWhileQuarantined?.status} restore=${restoreOk.status} pub200=${publicAfterRestore?.status}`);

// Public media HTTP contract: immutable versioned Cache-Control, unversioned 86400 Cache-Control, nosniff, sandbox CSP, ETag + 304, ?og=1
const unversionedCoverUrl = String(inUseJobCover?.url || "").split("?")[0];
const versionedCoverUrl = `${unversionedCoverUrl}?v=testver`;
const pubVersioned = await handleApiRequest(new Request(`${ORIGIN}${versionedCoverUrl}`));
const pubUnversioned = await handleApiRequest(new Request(`${ORIGIN}${unversionedCoverUrl}`));
const pubEtag = pubUnversioned?.headers.get("etag") || "";
const pub304 = await handleApiRequest(new Request(`${ORIGIN}${unversionedCoverUrl}`, {
  headers: { "if-none-match": pubEtag },
}));
const pubOg = await handleApiRequest(new Request(`${ORIGIN}${unversionedCoverUrl}?og=1`));
check("public media endpoint preserves immutable/86400 Cache-Control, nosniff, sandbox CSP, ETag 304, and ?og=1",
  pubVersioned?.headers.get("cache-control") === "public, max-age=31536000, s-maxage=31536000, immutable" &&
  pubUnversioned?.headers.get("cache-control") === "public, max-age=86400, s-maxage=86400, stale-while-revalidate=86400" &&
  pubUnversioned?.headers.get("x-content-type-options") === "nosniff" &&
  pubUnversioned?.headers.get("content-security-policy") === "default-src 'none'; sandbox" &&
  Boolean(pubEtag) && pub304?.status === 304 && pubOg?.status === 200,
  `vCC=${pubVersioned?.headers.get("cache-control")} cc=${pubUnversioned?.headers.get("cache-control")} 304=${pub304?.status} og=${pubOg?.status}`);

// Deleting an alert quarantines ONLY its exact versioned cover (leaving other alerts' covers intact)
const disposableAlert = await api("/api/v1/admin/alerts/", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({
    ...baseJob,
    title: "Gate 2 Disposable Cover Test 2026",
    status: "PENDING",
    source_url: "https://recruitment.customs.gov.ng/gate2-disposable",
    cover_data_url: png1x1,
  }),
});
const dispAlertId = disposableAlert.json?.alert?.id;
const dispCoverUrl = String(disposableAlert.json?.alert?.cover_image || "");
const dispDeleteRes = await api(`/api/v1/admin/alerts/${dispAlertId}`, {
  method: "DELETE",
  headers: { cookie: phaseBCookies },
});
const dispCoverAfterDelete = await handleApiRequest(new Request(`${ORIGIN}${dispCoverUrl}`));
const intactCoverAfterDelete = await handleApiRequest(new Request(`${ORIGIN}${inUseJobCover?.url}`));
check("deleting alert soft-quarantines only its exact cover without affecting other alerts' covers",
  disposableAlert.status === 201 && dispDeleteRes.status === 200 && dispCoverAfterDelete?.status === 404 && intactCoverAfterDelete?.status === 200,
  `create=${disposableAlert.status} del=${dispDeleteRes.status} dispCover=${dispCoverAfterDelete?.status} intactCover=${intactCoverAfterDelete?.status}`);

// Header-only fake 33-byte PNG must be rejected by real container decoder (400)
const fakeHeaderPngBuf = Buffer.alloc(33, 0);
Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(fakeHeaderPngBuf, 0);
fakeHeaderPngBuf.writeUInt32BE(13, 8);
fakeHeaderPngBuf.write("IHDR", 12, 4, "ascii");
fakeHeaderPngBuf.writeUInt32BE(2, 16);
fakeHeaderPngBuf.writeUInt32BE(2, 20);
fakeHeaderPngBuf[24] = 8;
fakeHeaderPngBuf[25] = 2;
const fakePngReject = await api("/api/v1/admin/media", {
  method: "POST",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({
    kind: "job-cover",
    owner_key: "gate2-fake-png",
    data_url: `data:image/png;base64,${fakeHeaderPngBuf.toString("base64")}`,
  }),
});
check("header-only fake 33-byte PNG is rejected (400) by full container decoder",
  fakePngReject.status === 400,
  `status=${fakePngReject.status}`);

// Build a genuine valid 2x2 PNG (with valid CRC-32 + zlib IDAT + IEND) for replace tests
function makeValidSmokePng(width: number, height: number): string {
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    crcTable[n] = c >>> 0;
  }
  const crc32 = (b: Buffer) => {
    let c = 0xffffffff;
    for (let i = 0; i < b.length; i += 1) c = crcTable[(c ^ b[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0);
    out.write(type, 4, 4, "ascii");
    data.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
    return out;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const raw = Buffer.alloc((1 + width * 3) * height, 0x33);
  for (let y = 0; y < height; y += 1) raw[y * (1 + width * 3)] = 0;
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
  return `data:image/png;base64,${png.toString("base64")}`;
}
const png2x2DataUrl = makeValidSmokePng(2, 2);

// Editor lacks media:delete: requesting quarantine_old=true returns 403; default replace succeeds with oldQuarantined=false
const editorReplaceQuarantineBlocked = await api(`/api/v1/admin/media/${uploadedMediaId}/replace`, {
  method: "POST",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({ data_url: png2x2DataUrl, quarantine_old: true }),
});
const editorReplaceNoQuarantine = await api(`/api/v1/admin/media/${uploadedMediaId}/replace`, {
  method: "POST",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({ data_url: png2x2DataUrl, reason: "Editor non-quarantine replace" }),
});
const oldStillLiveAfterEditorReplace = await handleApiRequest(new Request(`${ORIGIN}${uploadedAssetUrl}`));
const editorNewAssetId = editorReplaceNoQuarantine.json?.newAsset?.id;
const editorNewAssetUrl = String(editorReplaceNoQuarantine.json?.newAsset?.url || "");
const editorReplaceRaw = JSON.stringify(editorReplaceNoQuarantine.json || {});
check("editor replace blocks quarantine_old=true (403), leaves old asset active on default replace, and never leaks dataBase64",
  editorReplaceQuarantineBlocked.status === 403 &&
  editorReplaceNoQuarantine.status === 200 &&
  editorReplaceNoQuarantine.json?.oldQuarantined === false &&
  oldStillLiveAfterEditorReplace?.status === 200 &&
  !editorReplaceRaw.includes("dataBase64") && !editorReplaceRaw.includes("data_base64"),
  `block=${editorReplaceQuarantineBlocked.status} ok=${editorReplaceNoQuarantine.status} oldQ=${editorReplaceNoQuarantine.json?.oldQuarantined} oldPub=${oldStillLiveAfterEditorReplace?.status}`);

// Super admin (has media:delete) replaces asset -> quarantines exact old asset (404) and serves new asset (200)
const superReplaceRes = await api(`/api/v1/admin/media/${editorNewAssetId}/replace`, {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ data_url: makeValidSmokePng(3, 3), reason: "Super admin replace" }),
});
const oldAfterSuperReplace = await handleApiRequest(new Request(`${ORIGIN}${editorNewAssetUrl}`));
const newAfterSuperReplace = await handleApiRequest(new Request(`${ORIGIN}${superReplaceRes.json?.newAsset?.url || ""}`));
const superReplaceRaw = JSON.stringify(superReplaceRes.json || {});
check("super_admin media replace uploads new asset, quarantines exact old asset (404), serves new asset (200), and omits dataBase64",
  superReplaceRes.status === 200 &&
  superReplaceRes.json?.oldQuarantined === true &&
  oldAfterSuperReplace?.status === 404 &&
  newAfterSuperReplace?.status === 200 &&
  !superReplaceRaw.includes("dataBase64") && !superReplaceRaw.includes("data_base64"),
  `replace=${superReplaceRes.status} old404=${oldAfterSuperReplace?.status} new200=${newAfterSuperReplace?.status}`);

// Indirect entity cover edit by editor (without media:delete) must NOT quarantine old blog cover
const editorBlogCreate = await api("/api/v1/admin/blog/", {
  method: "POST",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({
    slug: "gate2-editor-blog-cover-rbac",
    title: "Gate 2 Editor Blog Cover RBAC Test",
    excerpt: "Verifying editor blog edit does not bypass media:delete",
    content: "Safe test article body content for RBAC validation.",
    category: "Guides",
    author: "Editorial Team",
    is_published: false,
    cover_data_url: png1x1,
  }),
});
const editorBlogId = editorBlogCreate.json?.id;
const editorBlogOldCover = String(
  editorBlogCreate.json?.cover_image ||
  editorBlogCreate.json?.cover_image_url ||
  editorBlogCreate.json?.coverImageUrl ||
  "",
);
const editorBlogSwap = await api(`/api/v1/admin/blog/${editorBlogId}/`, {
  method: "PUT",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({ cover_data_url: png2x2DataUrl }),
});
const oldBlogCoverAfterEditorSwap = await handleApiRequest(new Request(`${ORIGIN}${editorBlogOldCover}`));
check("indirect blog cover swap by editor (no media:delete) preserves old asset (200) instead of bypassing quarantine RBAC",
  (editorBlogCreate.status === 200 || editorBlogCreate.status === 201) && editorBlogSwap.status === 200 && Boolean(editorBlogOldCover) && oldBlogCoverAfterEditorSwap?.status === 200,
  `create=${editorBlogCreate.status} swap=${editorBlogSwap.status} oldCover=${oldBlogCoverAfterEditorSwap?.status}`);
if (editorBlogId) {
  // Independent super_admin reviewer publishes the draft so downstream Phase 2 Gate 1 admin=public published count parity stays aligned
  await api(`/api/v1/admin/blog/${editorBlogId}/`, {
    method: "PUT",
    headers: { cookie: phaseBCookies, "content-type": "application/json" },
    body: JSON.stringify({ is_published: true }),
  });
}

// Atomic alert creation with cover_data_url: failure-injection during cover attach must roll back alert, media_assets, and media_usages cleanly so retry succeeds without duplicates
const assetsBeforeFailInject = await count("SELECT COUNT(*) AS c FROM media_assets");
const usagesBeforeFailInject = await count("SELECT COUNT(*) AS c FROM media_usages");
await db.execute(`CREATE TRIGGER fail_alert_cover_attach_smoke
  BEFORE UPDATE OF cover_image_url ON alerts
  WHEN NEW.title = 'Gate 2 Atomic Cover Failure Injection'
  BEGIN
    SELECT RAISE(ABORT, 'INJECTED_COVER_ATTACH_FAILURE');
  END`);
const failedAtomicCreate = await api("/api/v1/admin/alerts/", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({
    ...baseJob,
    title: "Gate 2 Atomic Cover Failure Injection",
    status: "PENDING",
    source_url: "https://recruitment.customs.gov.ng/gate2-atomic-fail-inject",
    cover_data_url: png1x1,
  }),
});
const leakedAlertCount = await count("SELECT COUNT(*) AS c FROM alerts WHERE title = 'Gate 2 Atomic Cover Failure Injection'");
const assetsAfterFailInject = await count("SELECT COUNT(*) AS c FROM media_assets");
const usagesAfterFailInject = await count("SELECT COUNT(*) AS c FROM media_usages");
await db.execute("DROP TRIGGER IF EXISTS fail_alert_cover_attach_smoke");
const retryAtomicCreate = await api("/api/v1/admin/alerts/", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({
    ...baseJob,
    title: "Gate 2 Atomic Cover Failure Injection",
    status: "PENDING",
    source_url: "https://recruitment.customs.gov.ng/gate2-atomic-fail-inject",
    cover_data_url: png1x1,
  }),
});
const retryCoverServe = await handleApiRequest(new Request(`${ORIGIN}${String(retryAtomicCreate.json?.alert?.cover_image || "")}`));
check("alert creation with cover_data_url rolls back alert+media+usage on cover attach failure and retries cleanly without duplicate",
  failedAtomicCreate.status === 500 &&
  leakedAlertCount === 0 &&
  assetsAfterFailInject === assetsBeforeFailInject &&
  usagesAfterFailInject === usagesBeforeFailInject &&
  retryAtomicCreate.status === 201 &&
  retryCoverServe?.status === 200,
  `failStatus=${failedAtomicCreate.status} leakedAlerts=${leakedAlertCount} assetDelta=${assetsAfterFailInject - assetsBeforeFailInject} usageDelta=${usagesAfterFailInject - usagesBeforeFailInject} retryStatus=${retryAtomicCreate.status} coverPub=${retryCoverServe?.status}`);

// Verify media audit actions were recorded
const mediaAuditRes = await api("/api/v1/admin/audit-logs?page=1&page_size=50", { headers: { cookie: phaseBCookies } });
const mediaAuditActions = new Set((mediaAuditRes.json?.results || []).map((r: any) => r.action));
check("audit logs record MEDIA_UPLOADED, MEDIA_REPLACED, MEDIA_QUARANTINED, and MEDIA_RESTORED",
  mediaAuditActions.has("MEDIA_UPLOADED") && mediaAuditActions.has("MEDIA_REPLACED") && mediaAuditActions.has("MEDIA_QUARANTINED") && mediaAuditActions.has("MEDIA_RESTORED"),
  `actions=${Array.from(mediaAuditActions).filter((a: any) => String(a).startsWith("MEDIA_")).join(",")}`);

// 35. Phase 1 Gate 3: Typed settings, immutable version history, safe feature flags, and no-secrets posture.
const publicSiteCfgBefore = await api("/api/v1/site-config");
check("public /api/v1/site-config exposes only public-readable settings and public flags without auth",
  publicSiteCfgBefore.status === 200 &&
  publicSiteCfgBefore.json?.settings?.["site.closing_soon_window_days"] === 14 &&
  publicSiteCfgBefore.json?.settings?.["editorial.default_trust_threshold_verified"] === undefined &&
  publicSiteCfgBefore.json?.flags?.["ops.media_library_beta"] === undefined,
  `status=${publicSiteCfgBefore.status}`);

// Editor has settings:read (200) but is blocked from writing settings/flags (403)
const editorSettingsRead = await api("/api/v1/admin/settings", { headers: { cookie: editorCookies } });
const editorSettingsWriteBlocked = await api("/api/v1/admin/settings/site.closing_soon_window_days", {
  method: "PATCH",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({ value: 5 }),
});
const editorFlagWriteBlocked = await api("/api/v1/admin/feature-flags/ui.closing_soon_strip", {
  method: "PATCH",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({ enabled: false, rollout_mode: "off" }),
});
check("editor can read settings (200) but is blocked from mutating settings/flags (403)",
  editorSettingsRead.status === 200 && editorSettingsWriteBlocked.status === 403 && editorFlagWriteBlocked.status === 403,
  `read=${editorSettingsRead.status} setPatch=${editorSettingsWriteBlocked.status} flagPatch=${editorFlagWriteBlocked.status}`);

// Administrator can update non-super-admin operational settings, but is blocked from requiresSuperAdmin settings
await api(`/api/v1/admin/staff/${editorStaffRow?.id}/role/`, {
  method: "PATCH",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ role: "administrator" }),
});
const adminRoleCookies = await loginEditor();
const adminWindowPatch = await api("/api/v1/admin/settings/site.closing_soon_window_days", {
  method: "PATCH",
  headers: { cookie: adminRoleCookies, "content-type": "application/json" },
  body: JSON.stringify({ value: 10, reason: "Administrator updates closing soon window", expected_version: 0 }),
});
const adminSuperSettingBlocked = await api("/api/v1/admin/settings/editorial.default_trust_threshold_verified", {
  method: "PATCH",
  headers: { cookie: adminRoleCookies, "content-type": "application/json" },
  body: JSON.stringify({ value: 85 }),
});
check("administrator updates non-super-admin setting (200 v1) and is blocked from Super Admin editorial threshold (403)",
  adminWindowPatch.status === 200 && adminWindowPatch.json?.setting?.version === 1 && adminSuperSettingBlocked.status === 403,
  `patch=${adminWindowPatch.status} v=${adminWindowPatch.json?.setting?.version} superBlock=${adminSuperSettingBlocked.status}`);

// Secret & validation guards block secret keys, secret values, and open redirect banner URLs
const secretKeyBlocked = await api("/api/v1/admin/settings/JWT_SECRET", {
  method: "PATCH",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ value: "attempt" }),
});
const secretValBlocked = await api("/api/v1/admin/settings/site.announcement_banner_text", {
  method: "PATCH",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ value: "Leaked key re_1234567890abcdef123456" }),
});
const openRedirectBannerBlocked = await api("/api/v1/admin/settings/site.announcement_banner_href", {
  method: "PATCH",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ value: "//evil.example/steal" }),
});
const arbitraryCreateBlocked = await api("/api/v1/admin/settings", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ key: "custom.unallowlisted", value: "x" }),
});
check("settings reject secret keys (400), secret values (400), external banner hrefs (400), and arbitrary keys (400)",
  secretKeyBlocked.status === 400 && secretValBlocked.status === 400 && openRedirectBannerBlocked.status === 400 && arbitraryCreateBlocked.status === 400,
  `key=${secretKeyBlocked.status} val=${secretValBlocked.status} href=${openRedirectBannerBlocked.status} post=${arbitraryCreateBlocked.status}`);

// Super Admin updates closing_soon_window_days -> stale version conflict (409) -> rollback to v1 -> v3
const superWindowV2 = await api("/api/v1/admin/settings/site.closing_soon_window_days", {
  method: "PATCH",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ value: 5, reason: "Urgent 5-day highlight", expected_version: 1 }),
});
const staleVersionConflict = await api("/api/v1/admin/settings/site.closing_soon_window_days", {
  method: "PATCH",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ value: 21, expected_version: 1 }),
});
const rollbackSettingV1 = await api("/api/v1/admin/settings/site.closing_soon_window_days/rollback", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ target_version: 1, expected_version: 2, reason: "Restore 10-day window" }),
});
const settingHistoryRes = await api("/api/v1/admin/settings/site.closing_soon_window_days/history", {
  headers: { cookie: phaseBCookies },
});
const publicSiteCfgUpdated = await api("/api/v1/site-config");
check("setting optimistic locking (409), immutable history (v3<-v1), and live /api/v1/site-config update work end-to-end",
  superWindowV2.status === 200 &&
  staleVersionConflict.status === 409 &&
  rollbackSettingV1.status === 200 &&
  rollbackSettingV1.json?.setting?.version === 3 &&
  settingHistoryRes.json?.count === 3 &&
  publicSiteCfgUpdated.json?.settings?.["site.closing_soon_window_days"] === 10,
  `v2=${superWindowV2.status} conflict=${staleVersionConflict.status} rbV=${rollbackSettingV1.json?.setting?.version} live=${publicSiteCfgUpdated.json?.settings?.["site.closing_soon_window_days"]}`);

// Feature flag staff_only scoping + rollback + integrations no-secret posture
const flagStaffOnly = await api("/api/v1/admin/feature-flags/ui.closing_soon_strip", {
  method: "PATCH",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ enabled: true, rollout_mode: "staff_only", reason: "Verify before public" }),
});
const anonSiteCfgFlag = await api("/api/v1/site-config");
const staffSiteCfgFlag = await api("/api/v1/site-config", { headers: { cookie: phaseBCookies } });
const flagRollback = await api("/api/v1/admin/feature-flags/ui.closing_soon_strip/rollback", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ target_version: 1, reason: "Keep staff_only via rollback" }),
});
const integrationsRes = await api("/api/v1/admin/integrations/status", { headers: { cookie: phaseBCookies } });
const integrationsRaw = JSON.stringify(integrationsRes.json || {});
check("feature flag staff_only gates anonymous vs staff site-config and integrations never expose secrets",
  flagStaffOnly.status === 200 &&
  anonSiteCfgFlag.json?.flags?.["ui.closing_soon_strip"] === false &&
  staffSiteCfgFlag.json?.flags?.["ui.closing_soon_strip"] === true &&
  flagRollback.status === 200 &&
  integrationsRes.status === 200 &&
  !integrationsRaw.includes(String(process.env.JWT_SECRET || "local-smoke-test")),
  `flag=${flagStaffOnly.status} anon=${anonSiteCfgFlag.json?.flags?.["ui.closing_soon_strip"]} staff=${staffSiteCfgFlag.json?.flags?.["ui.closing_soon_strip"]} int=${integrationsRes.status}`);

// Verify Gate 3 audit log actions were recorded
const gate3AuditRes = await api("/api/v1/admin/audit-logs?page=1&page_size=50", { headers: { cookie: phaseBCookies } });
const gate3Actions = new Set((gate3AuditRes.json?.results || []).map((r: any) => r.action));
check("audit logs record SETTING_UPDATED, SETTING_ROLLED_BACK, FEATURE_FLAG_UPDATED, and FEATURE_FLAG_ROLLED_BACK",
  gate3Actions.has("SETTING_UPDATED") &&
  gate3Actions.has("SETTING_ROLLED_BACK") &&
  gate3Actions.has("FEATURE_FLAG_UPDATED") &&
  gate3Actions.has("FEATURE_FLAG_ROLLED_BACK"),
  `actions=${Array.from(gate3Actions).filter((a: any) => String(a).startsWith("SETTING_") || String(a).startsWith("FEATURE_FLAG_")).join(",")}`);

// 36. Phase 1 Gate 4: Redirect Manager (clean legacy seeds matching PERMANENT_REDIRECTS without placeholder junk, RBAC, internal-only + placeholder + loop/chain validation, runtime HTTP 301 & query parity).
const { getLegacyRedirectSeeds } = await import("../server/redirects");
const expectedLegacySeedCount = getLegacyRedirectSeeds().length;
const redirectsListRes = await api("/api/v1/admin/redirects", { headers: { cookie: phaseBCookies } });
const junkRedir1 = await api("/api/v1/admin/redirects", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ source_path: "/jobs/undefined", target_path: "/jobs" }),
});
const junkRedir2 = await api("/api/v1/admin/redirects", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ source_path: "/agencies/%24agencyShort", target_path: "/agencies" }),
});
check(`admin redirects endpoint seeds ${expectedLegacySeedCount} clean legacy redirects (no placeholder junk) and rejects undefined/$ placeholders`,
  redirectsListRes.status === 200 &&
  expectedLegacySeedCount >= 28 &&
  redirectsListRes.json?.total === expectedLegacySeedCount &&
  redirectsListRes.json?.legacy_count === expectedLegacySeedCount &&
  junkRedir1.status === 400 &&
  junkRedir2.status === 400,
  `total=${redirectsListRes.json?.total} legacy=${redirectsListRes.json?.legacy_count} expected=${expectedLegacySeedCount} junk=${junkRedir1.status}/${junkRedir2.status}`);

// Editor has redirects:read (200) but is blocked from creating redirects (403)
await api(`/api/v1/admin/staff/${editorStaffRow?.id}/role/`, {
  method: "PATCH",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ role: "editor" }),
});
editorCookies = await loginEditor();
const editorRedirRead = await api("/api/v1/admin/redirects", { headers: { cookie: editorCookies } });
const editorRedirCreateBlocked = await api("/api/v1/admin/redirects", {
  method: "POST",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({ source_path: "/ed-blocked", target_path: "/jobs" }),
});
check("editor can view redirects (200) but cannot create redirects (403)",
  editorRedirRead.status === 200 && editorRedirCreateBlocked.status === 403,
  `read=${editorRedirRead.status} post=${editorRedirCreateBlocked.status}`);

// External, protocol-relative, encoded open redirects, protected routes, and self-loops rejected
const badExternalRedir = await api("/api/v1/admin/redirects", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ source_path: "/bad-ext", target_path: "https://evil.example/jobs" }),
});
const badProtoRedir = await api("/api/v1/admin/redirects", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ source_path: "/bad-proto", target_path: "//evil.example/jobs" }),
});
const badEncodedRedir = await api("/api/v1/admin/redirects", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ source_path: "/bad-enc", target_path: "/%2f/evil.example" }),
});
const badProtectedRedir = await api("/api/v1/admin/redirects", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ source_path: "/admin", target_path: "/jobs" }),
});
const badLoopRedir = await api("/api/v1/admin/redirects", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ source_path: "/self-loop", target_path: "/self-loop" }),
});
check("redirects reject external (400), protocol-relative (400), encoded (400), protected route (400), and self-loop (409)",
  badExternalRedir.status === 400 &&
  badProtoRedir.status === 400 &&
  badEncodedRedir.status === 400 &&
  badProtectedRedir.status === 400 &&
  badLoopRedir.status === 409,
  `ext=${badExternalRedir.status} proto=${badProtoRedir.status} enc=${badEncodedRedir.status} prot=${badProtectedRedir.status} loop=${badLoopRedir.status}`);

// Runtime server handler (src/server.ts) honors DB redirects + query strings + ?s= stripping, and toggle/delete updates live
const customRedirCreate = await api("/api/v1/admin/redirects", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ source_path: "/gate4-custom-old", target_path: "/agencies", status_code: 301, notes: "Smoke test custom redirect" }),
});
const customRedirId = customRedirCreate.json?.redirect?.id;
const serverEntryMod = await import(pathToFileURL(join(process.cwd(), "src/server.ts")).href);
const serverFetch = serverEntryMod.default.fetch;
const legacyHttpRes = await serverFetch(new Request(`${ORIGIN}/portals?utm_source=smoke`), {}, {});
const emptySRes = await serverFetch(new Request(`${ORIGIN}/jobs?s=`), {}, {});
const customHttpRes = await serverFetch(new Request(`${ORIGIN}/gate4-custom-old?ref=test`), {}, {});
const customPauseRes = await api(`/api/v1/admin/redirects/${customRedirId}`, {
  method: "PATCH",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ is_active: false }),
});
const customDeleteRes = await api(`/api/v1/admin/redirects/${customRedirId}`, {
  method: "DELETE",
  headers: { cookie: phaseBCookies },
});
const gate4AuditRes = await api("/api/v1/admin/audit-logs?page=1&page_size=25", { headers: { cookie: phaseBCookies } });
const gate4Actions = new Set((gate4AuditRes.json?.results || []).map((r: any) => r.action));
check("server HTTP redirects preserve query strings, strip ?s=, toggle/delete cleanly, and log audit actions",
  customRedirCreate.status === 201 &&
  legacyHttpRes.status === 301 &&
  legacyHttpRes.headers.get("location") === "/agencies?utm_source=smoke" &&
  emptySRes.status === 301 &&
  emptySRes.headers.get("location") === "/jobs" &&
  customHttpRes.status === 301 &&
  customHttpRes.headers.get("location") === "/agencies?ref=test" &&
  customPauseRes.status === 200 &&
  customDeleteRes.status === 200 &&
  gate4Actions.has("REDIRECT_CREATED") &&
  gate4Actions.has("REDIRECT_TOGGLED") &&
  gate4Actions.has("REDIRECT_DELETED"),
  `legacyLoc=${legacyHttpRes.headers.get("location")} sLoc=${emptySRes.headers.get("location")} customLoc=${customHttpRes.headers.get("location")}`);

// 37. Phase 1 Gate 5: Staff Invitations, Web-User Promotion, Step-Up Re-Auth & Self-Action Guards.
const gate5Login = await api("/api/v1/admin/auth/login", jsonInit("POST", { email: "admin@local.test", password: "local-admin-pass" }));
let gate5Cookies = extractCookies(gate5Login.headers);

// Fresh login without step-up must block creating staff invitations (403 STEP_UP_REQUIRED)
const inviteBlockedNoStepUp = await api("/api/v1/admin/staff/invitations", {
  method: "POST",
  headers: { cookie: gate5Cookies, "content-type": "application/json" },
  body: JSON.stringify({ email: "blocked-no-stepup@agency.gov.ng", role: "editor" }),
});
const badReauth = await api("/api/v1/admin/auth/reauth", {
  method: "POST",
  headers: { cookie: gate5Cookies, "content-type": "application/json" },
  body: JSON.stringify({ password: "wrong-password" }),
});
const goodReauth = await api("/api/v1/admin/auth/reauth", {
  method: "POST",
  headers: { cookie: gate5Cookies, "content-type": "application/json" },
  body: JSON.stringify({ password: "local-admin-pass" }),
});
gate5Cookies = mergeCookies(gate5Cookies, extractCookies(goodReauth.headers));
const stepUpStatusRes = await api("/api/v1/admin/auth/step-up-status", { headers: { cookie: gate5Cookies } });
check("Gate 5 step-up blocks sensitive invite before verification (403), rejects bad password (401), and activates after /reauth",
  inviteBlockedNoStepUp.status === 403 &&
  inviteBlockedNoStepUp.json?.code === "STEP_UP_REQUIRED" &&
  badReauth.status === 401 &&
  goodReauth.status === 200 &&
  stepUpStatusRes.json?.active === true &&
  stepUpStatusRes.json?.method === "password",
  `pre=${inviteBlockedNoStepUp.status} bad=${badReauth.status} ok=${goodReauth.status} active=${stepUpStatusRes.json?.active}`);

// Architectural Correction C: super_admin cannot be invited & self-invite is blocked
const superAdminInviteBlocked = await api("/api/v1/admin/staff/invitations", {
  method: "POST",
  headers: { cookie: gate5Cookies, "content-type": "application/json" },
  body: JSON.stringify({ email: "attempted-super@agency.gov.ng", role: "super_admin" }),
});
const selfInviteBlocked = await api("/api/v1/admin/staff/invitations", {
  method: "POST",
  headers: { cookie: gate5Cookies, "content-type": "application/json" },
  body: JSON.stringify({ email: "admin@local.test", role: "editor" }),
});
const createdInviteRes = await api("/api/v1/admin/staff/invitations", {
  method: "POST",
  headers: { cookie: gate5Cookies, "content-type": "application/json" },
  body: JSON.stringify({ email: "invited.cm@agency.gov.ng", role: "content_manager", expires_in_hours: 48, note: "Gate 5 smoke hire" }),
});
const inviteToken = createdInviteRes.json?.invite_token || "";
const previewRes = await api(`/api/v1/admin/auth/invite-preview?token=${encodeURIComponent(inviteToken)}`);
const acceptRes = await api("/api/v1/admin/auth/invite-accept", jsonInit("POST", {
  token: inviteToken,
  password: "InvitedStaffStrong#2026!",
  first_name: "Invited",
  last_name: "Manager",
}));
const replayAcceptRes = await api("/api/v1/admin/auth/invite-accept", jsonInit("POST", {
  token: inviteToken,
  password: "InvitedStaffStrong#2026!",
}));
const invitedLoginRes = await api("/api/v1/admin/auth/login", jsonInit("POST", {
  email: "invited.cm@agency.gov.ng",
  password: "InvitedStaffStrong#2026!",
}));
check("staff invitations block super_admin (403) & self-invite (403), onboard single-use invite (201->200), block replay (410), and allow login",
  superAdminInviteBlocked.status === 403 &&
  selfInviteBlocked.status === 403 &&
  createdInviteRes.status === 201 &&
  Boolean(inviteToken) &&
  previewRes.status === 200 &&
  previewRes.json?.role === "content_manager" &&
  acceptRes.status === 200 &&
  replayAcceptRes.status === 410 &&
  invitedLoginRes.status === 200 &&
  invitedLoginRes.json?.user?.role === "content_manager",
  `superBlk=${superAdminInviteBlocked.status} selfBlk=${selfInviteBlocked.status} create=${createdInviteRes.status} accept=${acceptRes.status} replay=${replayAcceptRes.status} role=${invitedLoginRes.json?.user?.role}`);

// Revoke invitation flow
const revokableRes = await api("/api/v1/admin/staff/invitations", {
  method: "POST",
  headers: { cookie: gate5Cookies, "content-type": "application/json" },
  body: JSON.stringify({ email: "revoke.me@agency.gov.ng", role: "read_only" }),
});
const revokeActionRes = await api(`/api/v1/admin/staff/invitations/${revokableRes.json?.invitation?.id}/revoke`, {
  method: "POST",
  headers: { cookie: gate5Cookies, "content-type": "application/json" },
  body: "{}",
});
const revokedPreviewRes = await api(`/api/v1/admin/auth/invite-preview?token=${encodeURIComponent(revokableRes.json?.invite_token || "")}`);
check("revoking pending staff invitation blocks preview/acceptance (410)",
  revokableRes.status === 201 && revokeActionRes.status === 200 && revokedPreviewRes.status === 410,
  `create=${revokableRes.status} revoke=${revokeActionRes.status} preview=${revokedPreviewRes.status}`);

// Web-user promotion flow + public session revocation + super_admin/self-promotion guard
const webRegRes = await api("/api/v1/auth/register", jsonInit("POST", {
  name: "Candidate Promote",
  email: "promote.me@agency.gov.ng",
  password: "WebCandidate99",
}));
const webRegCookies = extractCookies(webRegRes.headers);
const promotedUserId = webRegRes.json?.user?.id;
const superPromoteBlocked = await api(`/api/v1/admin/users/${promotedUserId}/promote`, {
  method: "POST",
  headers: { cookie: gate5Cookies, "content-type": "application/json" },
  body: JSON.stringify({ role: "super_admin" }),
});
const selfPromoteBlocked = await api(`/api/v1/admin/users/${superMe.json?.id}/promote`, {
  method: "POST",
  headers: { cookie: gate5Cookies, "content-type": "application/json" },
  body: JSON.stringify({ role: "editor" }),
});
const promoteOkRes = await api(`/api/v1/admin/users/${promotedUserId}/promote`, {
  method: "POST",
  headers: { cookie: gate5Cookies, "content-type": "application/json" },
  body: JSON.stringify({ role: "editor", reason: "Verified agency liaison" }),
});
const oldWebMeAfterPromote = await api("/api/v1/auth/me", { headers: { cookie: webRegCookies } });
const promotedAdminLogin = await api("/api/v1/admin/auth/login", jsonInit("POST", {
  email: "promote.me@agency.gov.ng",
  password: "WebCandidate99",
}));
check("web-user promotion blocks super_admin (403) & self-promote (403), promotes to editor, revokes web session (401), and permits admin login",
  webRegRes.status === 201 &&
  superPromoteBlocked.status === 403 &&
  selfPromoteBlocked.status === 403 &&
  promoteOkRes.status === 200 &&
  oldWebMeAfterPromote.status === 401 &&
  promotedAdminLogin.status === 200 &&
  promotedAdminLogin.json?.user?.role === "editor",
  `reg=${webRegRes.status} superBlk=${superPromoteBlocked.status} selfBlk=${selfPromoteBlocked.status} promote=${promoteOkRes.status} webMe=${oldWebMeAfterPromote.status} role=${promotedAdminLogin.json?.user?.role}`);

// Last-Super-Admin suspension block + MFA step-up verification check + Gate 5 audit actions
const suspendLastSuperBlocked = await api(`/api/v1/admin/users/web/${superMe.json?.id}/toggle-active`, {
  method: "PATCH",
  headers: { cookie: gate5Cookies, "content-type": "application/json" },
  body: "{}",
});
// MFA step-up on owner: enable MFA, attempt password-only /reauth (400 MFA_CODE_REQUIRED), verify with TOTP (200), then restore MFA off cleanly
const g5MfaStart = await api("/api/v1/admin/auth/mfa/setup/", {
  method: "POST",
  headers: { cookie: gate5Cookies, "content-type": "application/json" },
  body: JSON.stringify({ password: "local-admin-pass" }),
});
const g5Secret = g5MfaStart.json?.secret || "";
const g5MfaEnable = await api("/api/v1/admin/auth/mfa/enable/", {
  method: "POST",
  headers: { cookie: gate5Cookies, "content-type": "application/json" },
  body: JSON.stringify({ password: "local-admin-pass", code: generateTotpCode(g5Secret) }),
});
gate5Cookies = mergeCookies(gate5Cookies, extractCookies(g5MfaEnable.headers));
const g5PassOnlyBlocked = await api("/api/v1/admin/auth/reauth", {
  method: "POST",
  headers: { cookie: gate5Cookies, "content-type": "application/json" },
  body: JSON.stringify({ password: "local-admin-pass" }),
});
const g5TotpReauth = await api("/api/v1/admin/auth/reauth", {
  method: "POST",
  headers: { cookie: gate5Cookies, "content-type": "application/json" },
  body: JSON.stringify({ code: generateTotpCode(g5Secret, Date.now() + 30_000) }),
});
gate5Cookies = mergeCookies(gate5Cookies, extractCookies(g5TotpReauth.headers));
const g5AuditRes = await api("/api/v1/admin/audit-logs?page=1&page_size=40", { headers: { cookie: gate5Cookies } });
const g5Actions = new Set((g5AuditRes.json?.results || []).map((r: any) => r.action));
check("MFA step-up rejects password-only (400), accepts valid TOTP (200), blocks suspending self/last super_admin, and records Gate 5 audits",
  suspendLastSuperBlocked.status === 403 &&
  g5MfaEnable.status === 200 &&
  g5PassOnlyBlocked.status === 400 &&
  g5PassOnlyBlocked.json?.code === "MFA_CODE_REQUIRED" &&
  g5TotpReauth.status === 200 &&
  g5TotpReauth.json?.method === "mfa_totp" &&
  g5Actions.has("ADMIN_STEP_UP_VERIFIED") &&
  g5Actions.has("STAFF_INVITED") &&
  g5Actions.has("STAFF_INVITE_REVOKED") &&
  g5Actions.has("STAFF_INVITE_ACCEPTED") &&
  g5Actions.has("USER_PROMOTED_TO_STAFF"),
  `selfSuspend=${suspendLastSuperBlocked.status} passOnly=${g5PassOnlyBlocked.status} totpReauth=${g5TotpReauth.status}`);

// 38. Phase 1 Gate 6: Content Versioning, Correction D Trust-Gated Restore, Before/After Audit Diffs & Safe CSV Export.
const g6AlertCreate = await api("/api/v1/admin/alerts/", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({
    ...baseJob,
    agency_id: 1,
    title: "Gate 6 Versioned Recruitment 2026",
    closing_date: "2099-12-28",
    original_published_date: "2026-12-10",
    source_url: "https://recruitment.customs.gov.ng/gate6-v1",
    cover_data_url: png1x1,
    status: "APPROVED",
    trust_score: 96,
  }),
});
const g6AlertId = g6AlertCreate.json?.alert?.id;
await api(`/api/v1/admin/alerts/${g6AlertId}/`, {
  method: "PATCH",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({
    title: "=CMD|'/C calc'!A0 Gate 6 Formula-Like Title",
    status: "HELD",
  }),
});
const g6VersionsRes = await api(`/api/v1/admin/content-versions/alert/${g6AlertId}`, {
  headers: { cookie: phaseBCookies },
});
const g6RestoreRes = await api(`/api/v1/admin/content-versions/alert/${g6AlertId}/restore`, {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ target_version: 1, reason: "Restore v1 for fresh editorial verification" }),
});
const g6AlertAfterRestore = await api(`/api/v1/admin/alerts/${g6AlertId}/`, {
  headers: { cookie: phaseBCookies },
});
check("Gate 6 captures immutable versions (v1->v2->v3) and Correction D restores APPROVED v1 as PENDING/unverified",
  g6AlertCreate.status === 201 &&
  g6VersionsRes.status === 200 &&
  g6VersionsRes.json?.count === 2 &&
  g6RestoreRes.status === 200 &&
  g6RestoreRes.json?.restored_status === "PENDING" &&
  g6RestoreRes.json?.version?.version === 3 &&
  g6AlertAfterRestore.json?.title === "Gate 6 Versioned Recruitment 2026" &&
  g6AlertAfterRestore.json?.status === "PENDING" &&
  g6AlertAfterRestore.json?.is_verified === false,
  `vCount=${g6VersionsRes.json?.count} restore=${g6RestoreRes.status} status=${g6AlertAfterRestore.json?.status} verified=${g6AlertAfterRestore.json?.is_verified}`);

// Audit diffs + CSV export + formula injection neutralization + RBAC + DB append-only trigger check
const cmLoginRes = await api("/api/v1/admin/auth/login", jsonInit("POST", {
  email: "invited.cm@agency.gov.ng",
  password: "InvitedStaffStrong#2026!",
}));
const cmCookies = extractCookies(cmLoginRes.headers);
const cmAuditExportBlocked = await api("/api/v1/admin/audit-logs/export", { headers: { cookie: cmCookies } });

await db.execute({
  sql: "INSERT INTO audit_logs (action, details, actor, entity_type, entity_id) VALUES (?, ?, 'admin', 'alert', ?)",
  args: ["=CMD|'/C calc'!A0", "@SUM(1,1)", String(g6AlertId)],
});
const g6AuditDiffRes = await api(`/api/v1/admin/audit-logs?entity_type=alert&entity_id=${g6AlertId}&has_diff=true`, {
  headers: { cookie: phaseBCookies },
});
const g6CsvExportRes = await api(`/api/v1/admin/audit-logs/export?entity_type=alert&entity_id=${g6AlertId}`, {
  headers: { cookie: phaseBCookies },
});
let auditDeleteBlocked = false;
try {
  await db.execute("DELETE FROM audit_logs WHERE id = 1");
} catch (err: any) {
  if (/AUDIT_LOG_IMMUTABLE/i.test(String(err?.message || err))) auditDeleteBlocked = true;
}
check("audit diffs record before/after, CSV export neutralizes formulas, content_manager export is 403, and DB delete is blocked",
  g6AuditDiffRes.status === 200 &&
  (g6AuditDiffRes.json?.results || []).length >= 2 &&
  Boolean(g6AuditDiffRes.json?.results?.[0]?.diff) &&
  cmAuditExportBlocked.status === 403 &&
  g6CsvExportRes.status === 200 &&
  String(g6CsvExportRes.headers.get("content-type") || "").includes("text/csv") &&
  g6CsvExportRes.text.includes("CONTENT_VERSION_RESTORED") &&
  g6CsvExportRes.text.includes("'=CMD") &&
  g6CsvExportRes.text.includes("'@SUM(1,1)") &&
  auditDeleteBlocked,
  `diffs=${(g6AuditDiffRes.json?.results || []).length} cmExport=${cmAuditExportBlocked.status} csvStatus=${g6CsvExportRes.status} triggerBlock=${auditDeleteBlocked}`);

// 39. Phase 1 Gate 7: Durable Background Operations, CRON_SECRET Fail-Closed Auth, Idempotency & RBAC.
delete process.env.CRON_SECRET;
const cronUnconfigured = await api("/api/v1/internal/cron/tick", { method: "POST", body: "{}" });
process.env.CRON_SECRET = "smoke-cron-secret-at-least-32-chars";
const cronBadToken = await api("/api/v1/internal/cron/tick", {
  method: "POST",
  headers: { authorization: "Bearer wrong-cron-secret", "content-type": "application/json" },
  body: "{}",
});
const cronOk = await api("/api/v1/internal/cron/tick", {
  method: "POST",
  headers: {
    authorization: `Bearer ${process.env.CRON_SECRET}`,
    "content-type": "application/json",
  },
  body: JSON.stringify({ max_jobs: 5 }),
});
const cmOpsReadBlocked = await api("/api/v1/admin/ops/jobs", { headers: { cookie: cmCookies } });
const cmOpsWorkerBlocked = await api("/api/v1/admin/ops/worker/run", {
  method: "POST",
  headers: { cookie: cmCookies, "content-type": "application/json" },
  body: "{}",
});
const g7Enqueue1 = await api("/api/v1/admin/ops/jobs", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({
    job_type: "portal_health_digest",
    idempotency_key: "smoke-digest-key",
    payload: { source: "smoke" },
  }),
});
const g7EnqueueDup = await api("/api/v1/admin/ops/jobs", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({
    job_type: "portal_health_digest",
    idempotency_key: "smoke-digest-key",
  }),
});
const g7WorkerRun = await api("/api/v1/admin/ops/worker/run", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ max_jobs: 5, include_due_schedules: false }),
});
const g7QueueCancelSeed = await api("/api/v1/admin/ops/jobs", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ job_type: "session_rate_limit_prune", idempotency_key: "smoke-cancel-me" }),
});
const g7CancelRes = await api(`/api/v1/admin/ops/jobs/${g7QueueCancelSeed.json?.job?.id}/cancel`, {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: "{}",
});
const g7SchedulePause = await api("/api/v1/admin/ops/schedules/portal-health-digest", {
  method: "PATCH",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ enabled: false, interval_minutes: 720 }),
});
const g7JobsList = await api("/api/v1/admin/ops/jobs?limit=20", { headers: { cookie: phaseBCookies } });
const g7DigestRow = (g7JobsList.json?.jobs || []).find((j: any) => j.id === g7Enqueue1.json?.job?.id);

check("Gate 7 cron auth fails closed (503/401/200), RBAC enforces jobs:read/manage, enqueue deduplicates, worker completes, and cancel/schedule work",
  cronUnconfigured.status === 503 &&
  cronBadToken.status === 401 &&
  cronOk.status === 200 &&
  cmOpsReadBlocked.status === 403 &&
  cmOpsWorkerBlocked.status === 403 &&
  g7Enqueue1.status === 201 &&
  g7EnqueueDup.status === 200 &&
  g7EnqueueDup.json?.deduplicated === true &&
  g7EnqueueDup.json?.job?.id === g7Enqueue1.json?.job?.id &&
  g7WorkerRun.status === 200 &&
  g7DigestRow?.status === "succeeded" &&
  g7CancelRes.status === 200 &&
  g7CancelRes.json?.job?.status === "cancelled" &&
  g7SchedulePause.status === 200 &&
  g7SchedulePause.json?.schedule?.enabled === false &&
  g7SchedulePause.json?.schedule?.intervalMinutes === 720,
  `cron=${cronUnconfigured.status}/${cronBadToken.status}/${cronOk.status} cm=${cmOpsReadBlocked.status}/${cmOpsWorkerBlocked.status} enq=${g7Enqueue1.status}/${g7EnqueueDup.status} digest=${g7DigestRow?.status} cancel=${g7CancelRes.json?.job?.status}`);

// 40. Phase 2 Gate 1: Draft Blog Preview (D1), Media Library Attach/Clear (D3/D5), & Published Slug 301 Redirect RBAC (D2).
const sharedBlogCoverUrl = "/api/v1/media/blog-cover/how-to-spot-a-fake-nnpc-recruitment";
const p2DraftCreate = await api("/api/v1/admin/blog", {
  method: "POST",
  headers: { cookie: cmCookies, "content-type": "application/json" },
  body: JSON.stringify({
    title: "Gate 1 Draft Preview Article",
    slug: "gate1-draft-preview-article",
    excerpt: "Draft excerpt summary",
    meta_description: "Gate 1 SEO meta description override",
    content: "## Verification Steps\n\nAlways verify official portals first.",
    category: "recruitment",
    cover_image: sharedBlogCoverUrl,
    is_published: false,
  }),
});
const draftId = Number(p2DraftCreate.json?.id || 0);
const pubDraftHidden = await api("/api/v1/blog/gate1-draft-preview-article");
const unauthPreviewHidden = await api("/api/v1/blog/gate1-draft-preview-article?preview=1");
const staffPreviewOk = await api("/api/v1/blog/gate1-draft-preview-article?preview=1", {
  headers: { cookie: cmCookies },
});
const previewCacheHeader = String(staffPreviewOk.headers.get("cache-control") || "").toLowerCase();

const attachedUsageRow = await db.execute({
  sql: "SELECT COUNT(*) AS c FROM media_usages WHERE entity_type='blog_post' AND entity_id = ? AND usage_role='blog_cover'",
  args: [draftId],
});
const clearCoverRes = await api(`/api/v1/admin/blog/${draftId}`, {
  method: "PATCH",
  headers: { cookie: cmCookies, "content-type": "application/json" },
  body: JSON.stringify({ cover_image: "", slug: "gate1-draft-renamed" }),
});
const clearedUsageRow = await db.execute({
  sql: "SELECT COUNT(*) AS c FROM media_usages WHERE entity_type='blog_post' AND entity_id = ? AND usage_role='blog_cover'",
  args: [draftId],
});
const sharedCoverStillAlive = await handleApiRequest(new Request(`${ORIGIN}${sharedBlogCoverUrl}`));

// Publish draft via independent publisher (Phase 3 Gate 1 blocks self-publishing by non-admin author),
// then test D2 RBAC for published slug rename -> 301 redirect
await api(`/api/v1/admin/blog/${draftId}`, {
  method: "PATCH",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ is_published: true }),
});
const cmPublishedRenameBlocked = await api(`/api/v1/admin/blog/${draftId}`, {
  method: "PATCH",
  headers: { cookie: cmCookies, "content-type": "application/json" },
  body: JSON.stringify({ slug: "gate1-published-blocked" }),
});
const adminPublishedRenameOk = await api(`/api/v1/admin/blog/${draftId}`, {
  method: "PATCH",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ slug: "gate1-published-renamed" }),
});
const redirLookup = await api("/api/v1/admin/redirects?search=gate1-draft-renamed", {
  headers: { cookie: phaseBCookies },
});
const hasAuto301 = ((redirLookup.json?.results || []) as Array<{
  sourcePath?: string;
  targetPath?: string;
  statusCode?: number;
  isActive?: boolean;
}>).some(
  (r) =>
    r.sourcePath === "/blog/gate1-draft-renamed" &&
    r.targetPath === "/blog/gate1-published-renamed" &&
    Number(r.statusCode) === 301 &&
    Boolean(r.isActive),
);
const renamedPubGet = await api("/api/v1/blog/gate1-published-renamed");

check(
  "Phase 2 Gate 1: staff-only draft ?preview=1 (404 pub/unauth -> 200 no-store staff), cover attach/clear syncs usages safely, and published slug rename enforces redirects:write & creates 301",
  p2DraftCreate.status === 201 &&
  p2DraftCreate.json?.meta_description === "Gate 1 SEO meta description override" &&
  pubDraftHidden.status === 404 &&
  unauthPreviewHidden.status === 404 &&
  staffPreviewOk.status === 200 &&
  staffPreviewOk.json?._draft_preview === true &&
  previewCacheHeader.includes("no-store") &&
  Number(attachedUsageRow.rows[0].c) === 1 &&
  clearCoverRes.status === 200 &&
  clearCoverRes.json?.cover_image === null &&
  clearCoverRes.json?.slug === "gate1-draft-renamed" &&
  Number(clearedUsageRow.rows[0].c) === 0 &&
  sharedCoverStillAlive.status === 200 &&
  cmPublishedRenameBlocked.status === 403 &&
  adminPublishedRenameOk.status === 200 &&
  adminPublishedRenameOk.json?.redirect_created?.targetPath === "/blog/gate1-published-renamed" &&
  hasAuto301 &&
  renamedPubGet.status === 200,
  `create=${p2DraftCreate.status} pub=${pubDraftHidden.status} unauthPrev=${unauthPreviewHidden.status} staffPrev=${staffPreviewOk.status} clear=${clearCoverRes.status} cmBlk=${cmPublishedRenameBlocked.status} adminRename=${adminPublishedRenameOk.status} redir=${hasAuto301}`,
);

// 41. Phase 2 Gate 1 Bug Fix Parity: idempotent double backfill, admin=public blog count & alias dedupe, and media filter=picker count/pagination parity.
const mediaPage1 = await api("/api/v1/admin/media?kind=blog-cover&status=active&limit=24&offset=0", {
  headers: { cookie: phaseBCookies },
});
const mediaPage2 = await api("/api/v1/admin/media?kind=blog-cover&status=active&limit=24&offset=24", {
  headers: { cookie: phaseBCookies },
});
const mediaPicker = await api("/api/v1/admin/media?kind=blog-cover&status=active&limit=200", {
  headers: { cookie: phaseBCookies },
});
const filterEqualsPicker =
  mediaPage1.status === 200 &&
  mediaPage2.status === 200 &&
  mediaPicker.status === 200 &&
  mediaPage1.json?.count === mediaPicker.json?.results?.length &&
  mediaPage1.json?.total === mediaPicker.json?.results?.length &&
  mediaPage1.json?.results?.length === 24 &&
  mediaPage1.json?.results?.length + mediaPage2.json?.results?.length === mediaPicker.json?.results?.length &&
  (mediaPicker.json?.results || []).every((r: { kind?: string; isQuarantined?: boolean }) => r.kind === "blog-cover" && !r.isQuarantined);

await db.execute({
  sql: `INSERT INTO blog_posts (
    title, slug, excerpt, category, author, read_time, is_published,
    created_at, updated_at, body, meta_description, published_date, reading_time, content
  ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, 4, ?)`,
  args: [
    "Spot Fake NNPC Recruitment Warning Signs",
    "spot-fake-nnpc-recruitment-warning-signs",
    "Duplicate smoke alias row",
    "recruitment",
    "Shamsuddeen Yusuf",
    "4 min read",
    new Date().toISOString(),
    new Date().toISOString(),
    "Duplicate smoke body",
    "Duplicate smoke meta",
    "2026-12-01",
    "Duplicate smoke body",
  ],
});
const blogDryRes = await api("/api/v1/admin/blog/dedupe", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ dry_run: true }),
});
const cmDedupeBlocked = await api("/api/v1/admin/blog/dedupe", {
  method: "POST",
  headers: { cookie: cmCookies, "content-type": "application/json" },
  body: JSON.stringify({ dry_run: false }),
});
const blogApplyRes = await api("/api/v1/admin/blog/dedupe", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ dry_run: false }),
});
const adminBlogAfter = await api("/api/v1/admin/blog", { headers: { cookie: phaseBCookies } });
const pubBlogAfter = await api("/api/v1/blog");
const mediaDupInspectRes = await api("/api/v1/admin/media/duplicates", { headers: { cookie: phaseBCookies } });

check(
  "Phase 2 Gate 1 bug fixes: media filter=picker count/pagination parity, dry-run reports duplicate IDs, blog dedupe aligns admin=public & preserves 301",
  filterEqualsPicker &&
  blogDryRes.status === 200 &&
  (blogDryRes.json?.duplicateIds || []).length >= 1 &&
  cmDedupeBlocked.status === 403 &&
  blogApplyRes.status === 200 &&
  (blogApplyRes.json?.removedIds || []).length >= 1 &&
  adminBlogAfter.json?.duplicate_count === 0 &&
  adminBlogAfter.json?.count === pubBlogAfter.json?.count &&
  mediaDupInspectRes.status === 200 &&
  typeof mediaDupInspectRes.json?.canonicalExpectedCount === "number",
  `filterPicker=${filterEqualsPicker} p1Count=${mediaPage1.json?.count}/${mediaPage1.json?.total} picker=${mediaPicker.json?.results?.length} blogAdmin=${adminBlogAfter.json?.count} blogPub=${pubBlogAfter.json?.count} dupAfter=${adminBlogAfter.json?.duplicate_count}`,
);

// 42. Phase 2 Gate 2: Agency profiles backfill & logo appearance hints persistence across Admin, Public, Jobs, and Versions
const ncsPublic = await api("/api/v1/agencies/ncs");
const gate2AgencyCreate = await api("/api/v1/admin/agencies/", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({
    name: "Nigerian Civil Defence Smoke Agency",
    acronym: "NSCDC-SMK",
    slug: "nscdc-smoke",
    category: "Security and Law Enforcement",
    description: "Smoke-tested agency profile with custom appearance hints.",
    logo_data_url: png1x1,
    logo_needs_dark_chip: true,
    logo_is_wide: true,
    vetted_score: 92,
  }),
});
const gate2AgencyId = Number(gate2AgencyCreate.json?.id);
const gate2AgencyPatch = await api(`/api/v1/admin/agencies/${gate2AgencyId}/`, {
  method: "PATCH",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({
    logo_needs_dark_chip: false,
    logo_is_wide: true,
  }),
});
const gate2AgencyPub = await api("/api/v1/agencies/nscdc-smoke");
const gate2AdminList = await api("/api/v1/admin/agencies/", {
  headers: { cookie: phaseBCookies },
});
const gate2AdminItem = (Array.isArray(gate2AdminList.json) ? gate2AdminList.json : []).find(
  (a: { id?: number }) => a.id === gate2AgencyId,
);

await db.execute({
  sql: "UPDATE agencies SET official_domains = ? WHERE id = ?",
  args: [JSON.stringify(["nscdc-smoke.gov.ng"]), gate2AgencyId],
});

const gate2JobCreate = await api("/api/v1/admin/alerts/", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({
    ...baseJob,
    agency_id: gate2AgencyId,
    title: "Gate 2 Logo Appearance Hints Smoke Vacancy",
    closing_date: "2099-12-28",
    original_published_date: "2026-12-10",
    source_url: "https://nscdc-smoke.gov.ng/gate2-smoke-notice",
    positions: "Inspectors",
    status: "PENDING",
    cover_data_url: png1x1,
    trust_score: 95,
  }),
});
const gate2JobId = gate2JobCreate.json?.alert?.id;
const gate2PublishRes = await api(`/api/v1/admin/alerts/${gate2JobId}/publish/`, {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ broadcast: false }),
});
const gate2JobsList = await api(`/api/v1/jobs/?agency=${encodeURIComponent("nscdc-smoke")}`);
const gate2JobsListMatch = gate2JobsList.json?.results?.[0];
const gate2JobRef = gate2JobsListMatch?.ref || `JOB-${String(gate2JobId).padStart(4, "0")}`;
const gate2JobDetail = await api(`/api/v1/jobs/${gate2JobRef}/`);

const gate2AgencyRestore = await api(`/api/v1/admin/content-versions/agency/${gate2AgencyId}/restore`, {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ target_version: 1, reason: "Restore Gate 2 dark chip flag" }),
});
const gate2AgencyAfterRestore = await api("/api/v1/agencies/nscdc-smoke");

check(
  "Phase 2 Gate 2: NCS profile backfilled, dark/wide hints persist in Admin, Public Agencies, Public Jobs, and Version Restore",
  ncsPublic.status === 200 &&
  String(ncsPublic.json?.description || "").includes("Customs") &&
  gate2AgencyCreate.status === 201 &&
  gate2AgencyCreate.json?.logo_needs_dark_chip === true &&
  gate2AgencyCreate.json?.logo_is_wide === true &&
  gate2AgencyPatch.status === 200 &&
  gate2AgencyPub.status === 200 &&
  gate2AgencyPub.json?.logo_needs_dark_chip === false &&
  gate2AgencyPub.json?.logo_is_wide === true &&
  gate2AdminItem?.logo_needs_dark_chip === false &&
  gate2AdminItem?.logo_is_wide === true &&
  gate2JobCreate.status === 201 &&
  gate2PublishRes.status === 200 &&
  gate2JobsListMatch?.agency_logo_needs_dark_chip === false &&
  gate2JobsListMatch?.agency_logo_is_wide === true &&
  gate2JobDetail.status === 200 &&
  gate2JobDetail.json?.agency_logo_needs_dark_chip === false &&
  gate2JobDetail.json?.agency_logo_is_wide === true &&
  gate2AgencyRestore.status === 200 &&
  gate2AgencyAfterRestore.json?.logo_needs_dark_chip === true &&
  gate2AgencyAfterRestore.json?.logo_is_wide === true,
  `ncsDescLen=${String(ncsPublic.json?.description || "").length} create=${gate2AgencyCreate.status} patch=${gate2AgencyPatch.status} jobCreate=${gate2JobCreate.status}(${gate2JobCreate.json?.error || ""}) pub=${gate2PublishRes.status}(${gate2PublishRes.json?.error || ""}) listCnt=${gate2JobsList.json?.count} detail=${gate2JobDetail.status} jobList=${gate2JobsListMatch?.agency_logo_is_wide} restoreDark=${gate2AgencyAfterRestore.json?.logo_needs_dark_chip}`,
);

// 43. Phase 2 Gate 3: Agency & Candidate Status Hubs in DB/Admin, Kaduna SUBEB seeded backfill, RBAC, Public /agencies/<slug>, Sitemap, and Version Snapshot/Restore
const hubsListRes = await api("/api/v1/admin/status-hubs", { headers: { cookie: phaseBCookies } });
const cmHubCreateBlocked = await api("/api/v1/admin/status-hubs", {
  method: "POST",
  headers: { cookie: cmCookies, "content-type": "application/json" },
  body: JSON.stringify({
    agency_slug: "cm-blocked-hub",
    checked_date: "2026-12-20",
    checked_label: "Checked 20 Dec 2026",
    headline: "Blocked",
    summary: "Blocked summary",
  }),
});

const subebInitialPublic = await api("/api/v1/agencies/kaduna-subeb");
const subebHubSeeded = (hubsListRes.json?.results || []).find(
  (h: { agency_slug?: string }) => h.agency_slug === "kaduna-subeb",
);

const customHubAgencyRes = await api("/api/v1/admin/agencies/", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({
    name: "Smoke Test Custom Hub Agency",
    acronym: "SMKHUB",
    slug: "smoke-custom-hub",
    category: "Education",
    description: "Custom agency created in Admin to verify status hub creation and versioning.",
    logo_data_url: png1x1,
    vetted_score: 92,
  }),
});

const customHubCreate = await api("/api/v1/admin/status-hubs", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({
    agency_slug: "smoke-custom-hub",
    checked_date: "2026-12-20",
    checked_label: "Checked 20 Dec 2026",
    headline: "Smoke Hub v1 opens 21 Dec 2026",
    summary: "Verified Smoke Hub teacher recruitment schedule.",
    official_portal_label: "portal.smoke.gov.ng",
    official_portal_url: "https://portal.smoke.gov.ng",
    seo_title: "Smoke Hub v1 SEO Title",
    seo_description: "Smoke Hub v1 SEO Description",
    guide_links: [
      { slug: "kaduna-subeb-recruitment-2026-opens-21-december", label: "Smoke Hub dates & requirements" },
    ],
    official_links: [
      { label: "portal.smoke.gov.ng", url: "https://portal.smoke.gov.ng", note: "Official portal" },
    ],
    faqs: [{ question: "When does Smoke Hub open?", answer: "21 Dec 2026." }],
    related_slugs: ["nysc", "jamb"],
  }),
});
const customHubId = Number(customHubCreate.json?.id);

const todayLagosGate3 = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());
const customHubPatch = await api(`/api/v1/admin/status-hubs/${customHubId}`, {
  method: "PATCH",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({
    checked_date: todayLagosGate3,
    checked_label: "Checked Today 2026",
    headline: "Smoke Hub v2 Applications Live",
    applications_open: true,
    seo_title: "Smoke Hub v2 SEO Title",
    faqs: [
      { question: "When does Smoke Hub open?", answer: "Open now since 21 Dec 2026." },
      { question: "When does it close?", answer: "3 Jan 2027." },
    ],
  }),
});

const customHubPublicRes = await api("/api/v1/agencies/smoke-custom-hub");
const { handleSitemapRequest } = await import("../server/sitemap");
const gate3SitemapXml = await (await handleSitemapRequest()).text();

const customHubVersionsRes = await api(`/api/v1/admin/content-versions/agency_status_hub/${customHubId}`, {
  headers: { cookie: phaseBCookies },
});
const customHubRestoreRes = await api(`/api/v1/admin/content-versions/agency_status_hub/${customHubId}/restore`, {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ target_version: 1, reason: "Smoke test status hub restore to v1" }),
});
const customHubPublicAfterRestore = await api("/api/v1/agencies/smoke-custom-hub");

const customHubDeactivateRes = await api(`/api/v1/admin/status-hubs/${customHubId}`, {
  method: "DELETE",
  headers: { cookie: phaseBCookies },
});
const customHubPublicDisabled = await api("/api/v1/agencies/smoke-custom-hub");

const seededSlugs = new Set(
  (hubsListRes.json?.results || []).map((h: { agency_slug?: string }) => h.agency_slug),
);

check(
  "Phase 2 Gate 3: status hubs backfilled (INEC/EFCC/NYSC/JAMB/kaduna-subeb/etc), RBAC enforced, Admin CRUD + SEO + FAQs + Sitemap + Restore work end-to-end",
  hubsListRes.status === 200 &&
  seededSlugs.has("inec") &&
  seededSlugs.has("efcc") &&
  seededSlugs.has("nysc") &&
  seededSlugs.has("jamb") &&
  seededSlugs.has("ogunteach") &&
  seededSlugs.has("kaduna-subeb") &&
  subebInitialPublic.status === 200 &&
  String(subebInitialPublic.json?.status_hub?.summary || "").includes("40 years of age or below") &&
  String(subebInitialPublic.json?.status_hub?.officialPortalUrl || "") === "https://portal.subeb.kdsg.gov.ng" &&
  Boolean(subebHubSeeded?.id) &&
  cmHubCreateBlocked.status === 403 &&
  customHubAgencyRes.status === 201 &&
  customHubCreate.status === 201 &&
  customHubPatch.status === 200 &&
  customHubPublicRes.status === 200 &&
  customHubPublicRes.json?.status_hub?.headline === "Smoke Hub v2 Applications Live" &&
  customHubPublicRes.json?.status_hub?.seoTitle === "Smoke Hub v2 SEO Title" &&
  customHubPublicRes.json?.status_hub?.faqs?.length === 2 &&
  customHubPublicRes.json?.related_status_links?.length === 2 &&
  gate3SitemapXml.includes("<loc>https://www.recruitmentalert.com.ng/agencies/kaduna-subeb</loc>") &&
  gate3SitemapXml.includes(`<loc>https://www.recruitmentalert.com.ng/agencies/smoke-custom-hub</loc>\n    <lastmod>${todayLagosGate3}</lastmod>`) &&
  customHubVersionsRes.status === 200 &&
  customHubVersionsRes.json?.count === 2 &&
  customHubRestoreRes.status === 200 &&
  customHubPublicAfterRestore.json?.status_hub?.headline === "Smoke Hub v1 opens 21 Dec 2026" &&
  customHubDeactivateRes.status === 200 &&
  customHubPublicDisabled.json?.status_hub === null &&
  customHubPublicDisabled.json?.status_hub_disabled === true,
  `hubs=${hubsListRes.json?.count} subeb=${subebInitialPublic.status} cm=${cmHubCreateBlocked.status} create=${customHubCreate.status} pub=${customHubPublicRes.json?.status_hub?.headline} vers=${customHubVersionsRes.json?.count} restore=${customHubRestoreRes.status} dis=${customHubPublicDisabled.json?.status_hub_disabled}`,
);

// 44. Phase 2 Gate 4: DB-backed CMS Pages, FAQ, Homepage, SEO Hubs & Navigation/Footer
const cmsListRes = await api("/api/v1/admin/cms-pages", { headers: { cookie: phaseBCookies } });
const cmsPublicAllRes = await api("/api/v1/cms");
const cmsFaqPublicInitial = await api("/api/v1/cms/faq");
const cmsSiteConfigInitial = await api("/api/v1/site-config");

const seededCmsKeys = new Set(
  (cmsListRes.json?.results || []).map((p: { page_key?: string }) => p.page_key),
);
const faqRecord = (cmsListRes.json?.results || []).find(
  (p: { page_key?: string }) => p.page_key === "faq",
) as { id?: number; seo_title?: string } | undefined;
const chromeRecord = (cmsListRes.json?.results || []).find(
  (p: { page_key?: string }) => p.page_key === "site_chrome",
) as { id?: number } | undefined;

const cmCmsPatchBlocked = await api(`/api/v1/admin/cms-pages/${faqRecord?.id || 1}`, {
  method: "PATCH",
  headers: { cookie: cmCookies, "content-type": "application/json" },
  body: JSON.stringify({ headline: "Blocked Content Manager CMS Edit" }),
});

const editorCmsRead = await api("/api/v1/admin/cms-pages", {
  headers: { cookie: editorCookies },
});

const editorCmsPatchBlocked = await api(`/api/v1/admin/cms-pages/${faqRecord?.id || 1}`, {
  method: "PATCH",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({ headline: "Blocked Editor CMS Edit" }),
});

const badChromeNavPatch = await api(`/api/v1/admin/cms-pages/${chromeRecord?.id || 1}`, {
  method: "PATCH",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({
    content: {
      primaryLinks: [{ label: "Bad Link", to: "javascript:alert(1)" }],
    },
  }),
});

const backslashChromeNavPatch = await api(`/api/v1/admin/cms-pages/${chromeRecord?.id || 1}`, {
  method: "PATCH",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({
    content: {
      primaryLinks: [{ label: "Backslash Link", to: "/\\evil.example" }],
    },
  }),
});

const backslashRoutePathPatch = await api(`/api/v1/admin/cms-pages/${faqRecord?.id || 1}`, {
  method: "PATCH",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({
    route_path: "/faq\\evil",
  }),
});

const faqPatch1 = await api(`/api/v1/admin/cms-pages/${faqRecord?.id}`, {
  method: "PATCH",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({
    headline: "Frequently Asked Questions (Smoke v2)",
    seo_title: "Smoke FAQ SEO Title v2",
    checked_date: "2026-12-23",
    reason: "Gate 4 smoke v2 update",
  }),
});

const faqPatch2 = await api(`/api/v1/admin/cms-pages/${faqRecord?.id}`, {
  method: "PATCH",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({
    headline: "Frequently Asked Questions (Smoke v3)",
    checked_date: "2026-12-24",
    reason: "Gate 4 smoke v3 update",
  }),
});

const cmsFaqPublicAfterPatch = await api("/api/v1/cms/faq");
const gate4SitemapXml = await (await handleSitemapRequest()).text();
const cmsFaqVersionsRes = await api(`/api/v1/admin/content-versions/cms_page/${faqRecord?.id}`, {
  headers: { cookie: phaseBCookies },
});
const cmsFaqRestoreRes = await api(`/api/v1/admin/content-versions/cms_page/${faqRecord?.id}/restore`, {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ target_version: 1, reason: "Smoke test CMS FAQ restore to v1" }),
});
const cmsFaqPublicAfterRestore = await api("/api/v1/cms/faq");

check(
  "Phase 2 Gate 4: 13 CMS/FAQ/Home/Hub/Nav entries backfilled, RBAC enforced, unsafe nav rejected, SEO/Sitemap/Versioning & Restore work end-to-end",
  cmsListRes.status === 200 &&
  (cmsListRes.json?.count || 0) >= 13 &&
  seededCmsKeys.has("site_chrome") &&
  seededCmsKeys.has("home") &&
  seededCmsKeys.has("faq") &&
  seededCmsKeys.has("university-jobs") &&
  seededCmsKeys.has("healthcare-jobs") &&
  seededCmsKeys.has("institutions") &&
  seededCmsKeys.has("about") &&
  seededCmsKeys.has("contact") &&
  seededCmsKeys.has("verification") &&
  seededCmsKeys.has("telegram") &&
  seededCmsKeys.has("privacy") &&
  seededCmsKeys.has("terms") &&
  seededCmsKeys.has("shamsuddeen") &&
  cmsPublicAllRes.status === 200 &&
  cmsFaqPublicInitial.status === 200 &&
  Array.isArray(cmsSiteConfigInitial.json?.site_chrome?.primaryLinks) &&
  cmCmsPatchBlocked.status === 403 &&
  editorCmsRead.status === 200 &&
  editorCmsPatchBlocked.status === 403 &&
  badChromeNavPatch.status === 400 &&
  backslashChromeNavPatch.status === 400 &&
  backslashRoutePathPatch.status === 400 &&
  faqPatch1.status === 200 &&
  faqPatch2.status === 200 &&
  cmsFaqPublicAfterPatch.status === 200 &&
  cmsFaqPublicAfterPatch.json?.headline === "Frequently Asked Questions (Smoke v3)" &&
  gate4SitemapXml.includes("<loc>https://www.recruitmentalert.com.ng/faq</loc>\n    <lastmod>2026-12-24</lastmod>") &&
  cmsFaqVersionsRes.status === 200 &&
  (cmsFaqVersionsRes.json?.count || 0) >= 2 &&
  cmsFaqRestoreRes.status === 200 &&
  cmsFaqPublicAfterRestore.json?.headline === "Frequently Asked Questions",
  `list=${cmsListRes.status}:${cmsListRes.json?.count} cm=${cmCmsPatchBlocked.status} edRead=${editorCmsRead.status} edPatch=${editorCmsPatchBlocked.status} badNav=${badChromeNavPatch.status} bsNav=${backslashChromeNavPatch.status} bsRoute=${backslashRoutePathPatch.status} pub=${cmsFaqPublicAfterPatch.json?.headline} vers=${cmsFaqVersionsRes.json?.count} restore=${cmsFaqRestoreRes.status}`,
);

// =========================================================================
// 45. Phase 2 Gate 5: Parity Verification, Reconciliation & Cutover Readiness
// =========================================================================
const parityInspectRes = await api("/api/v1/admin/phase2-parity", {
  headers: { cookie: phaseBCookies },
});
const parityEditorReadRes = await api("/api/v1/admin/phase2-parity", {
  headers: { cookie: editorCookies },
});
const parityEditorReconcileBlocked = await api("/api/v1/admin/phase2-parity/reconcile", {
  method: "POST",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({ dry_run: true }),
});
const parityCmReconcileBlocked = await api("/api/v1/admin/phase2-parity/reconcile", {
  method: "POST",
  headers: { cookie: cmCookies, "content-type": "application/json" },
  body: JSON.stringify({ dry_run: false }),
});
const parityDryRunRes = await api("/api/v1/admin/phase2-parity/reconcile", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ dry_run: true }),
});
const parityReconcileRes = await api("/api/v1/admin/phase2-parity/reconcile", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ dry_run: false }),
});
const parityAfterInspectRes = await api("/api/v1/admin/phase2-parity", {
  headers: { cookie: phaseBCookies },
});
const parityAuditLogsRes = await api("/api/v1/admin/audit-logs?page=1&page_size=25", {
  headers: { cookie: phaseBCookies },
});

check(
  "Phase 2 Gate 5: Read-only parity check, dry-run safe, reconcile to READY_FOR_CUTOVER, RBAC + audit enforced",
  parityInspectRes.status === 200 &&
  typeof parityInspectRes.json?.readiness === "string" &&
  parityInspectRes.json?.legacyCodePreserved === true &&
  parityEditorReadRes.status === 200 &&
  parityEditorReconcileBlocked.status === 403 &&
  parityCmReconcileBlocked.status === 403 &&
  parityDryRunRes.status === 200 &&
  parityDryRunRes.json?.dryRun === true &&
  parityDryRunRes.json?.after?.readiness === parityInspectRes.json?.readiness &&
  parityReconcileRes.status === 200 &&
  parityReconcileRes.json?.dryRun === false &&
  parityReconcileRes.json?.after?.readiness === "READY_FOR_CUTOVER" &&
  parityAfterInspectRes.status === 200 &&
  parityAfterInspectRes.json?.readiness === "READY_FOR_CUTOVER" &&
  parityAfterInspectRes.json?.readyForCutover === true &&
  parityAfterInspectRes.json?.domains?.blogs?.parityOk === true &&
  parityAfterInspectRes.json?.domains?.media?.parityOk === true &&
  parityAfterInspectRes.json?.domains?.agencies?.parityOk === true &&
  parityAfterInspectRes.json?.domains?.status_hubs?.parityOk === true &&
  parityAfterInspectRes.json?.domains?.cms_pages?.parityOk === true &&
  parityAfterInspectRes.json?.domains?.redirects?.parityOk === true &&
  parityAuditLogsRes.status === 200 &&
  Array.isArray(parityAuditLogsRes.json?.results) &&
  parityAuditLogsRes.json.results.some((l: any) => l.action === "PHASE2_PARITY_RECONCILED"),
  `inspect=${parityInspectRes.status}:${parityInspectRes.json?.readiness} edRead=${parityEditorReadRes.status} edRec=${parityEditorReconcileBlocked.status} cmRec=${parityCmReconcileBlocked.status} dry=${parityDryRunRes.status} rec=${parityReconcileRes.status}:${parityReconcileRes.json?.after?.readiness}:afterBlockers=${JSON.stringify(parityReconcileRes.json?.after?.blockers)} afterGet=${parityAfterInspectRes.json?.readiness} audit=${parityAuditLogsRes.status}:${parityAuditLogsRes.json?.results?.length}`,
);

// =========================================================================
// 46. Phase 3 Gate 1: Verification Checklist, Em-dash & Reviewer Separation,
//     Super Admin Cover Exception & Signed Expiring Preview Links
// =========================================================================
const emDashDraftRes = await api("/api/v1/admin/alerts", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({
    agency_id: 1,
    event_type: "RECRUITMENT_OPEN",
    title: "NCS Phase 3 Checklist Test 2027",
    intro: "Nigeria Customs Service — Recruitment notice details.",
    description: "Structured application instructions and required qualifications.",
    positions: "Assistant Superintendent",
    deadline: "30 June 2027",
    closing_date: "2027-06-30",
    original_published_date: "2026-12-20",
    source_url: "https://recruitment.customs.gov.ng/phase3-smoke-1",
    trust_score: 95,
    status: "PENDING",
    evidence_notes: "Verified against NCS portal announcement.",
  }),
});
const p3AlertId = emDashDraftRes.json?.alert?.id;
const p3ChecklistInitial = await api(`/api/v1/admin/alerts/${p3AlertId}/checklist`, {
  headers: { cookie: phaseBCookies },
});
const emDashPublishBlocked = await api(`/api/v1/admin/alerts/${p3AlertId}/publish`, {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ broadcast: false }),
});
// Fix em dash and test signed preview token + revocation while still PENDING draft
await api(`/api/v1/admin/alerts/${p3AlertId}`, {
  method: "PATCH",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ intro: "Nigeria Customs Service recruitment notice details." }),
});
const p3PreviewCreate = await api("/api/v1/admin/preview-tokens", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ entity_type: "alert", entity_id: p3AlertId, ttl_hours: 12 }),
});
const p3JobRef = `000${p3AlertId}-GA`.slice(-7);
const p3UnauthDraft = await api(`/api/v1/jobs/${p3JobRef}`);
const p3SignedPreviewRes = await api(`/api/v1/jobs/${p3JobRef}?preview_token=${encodeURIComponent(String(p3PreviewCreate.json?.token || ""))}`);
const p3RevokeRes = await api(`/api/v1/admin/preview-tokens/${p3PreviewCreate.json?.id}/revoke`, {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({}),
});
const p3RevokedPreviewRes = await api(`/api/v1/jobs/${p3JobRef}?preview_token=${encodeURIComponent(String(p3PreviewCreate.json?.token || ""))}`);

// Test D3 Super Admin cover exception + D1 strict reviewer separation
const p3StepUpReauth = await api("/api/v1/admin/auth/reauth", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ code: generateTotpCode(g5Secret, Date.now() + 90_000) }),
});
const p3OwnerStepUpCookies = p3StepUpReauth.status === 200
  ? mergeCookies(phaseBCookies, extractCookies(p3StepUpReauth.headers))
  : gate5Cookies;

const setListForP3 = await api("/api/v1/admin/settings?category=editorial", { headers: { cookie: p3OwnerStepUpCookies } });
const covSetting = (setListForP3.json?.results || []).find((s: any) => s.key === "editorial.require_cover_for_publish");
const revSetting = (setListForP3.json?.results || []).find((s: any) => s.key === "editorial.require_independent_reviewer");

await api("/api/v1/admin/settings/editorial.require_cover_for_publish", {
  method: "PATCH",
  headers: { cookie: p3OwnerStepUpCookies, "content-type": "application/json" },
  body: JSON.stringify({ value: true, expected_version: covSetting?.version || 0, reason: "Enable cover gate for Phase 3 smoke" }),
});
await api("/api/v1/admin/settings/editorial.require_independent_reviewer", {
  method: "PATCH",
  headers: { cookie: p3OwnerStepUpCookies, "content-type": "application/json" },
  body: JSON.stringify({ value: true, expected_version: revSetting?.version || 0, reason: "Enable strict two-person gate for Phase 3 smoke" }),
});

const p3SelfApproveBlocked = await api(`/api/v1/admin/alerts/${p3AlertId}/publish`, {
  method: "POST",
  headers: { cookie: p3OwnerStepUpCookies, "content-type": "application/json" },
  body: JSON.stringify({ broadcast: false }),
});
// Turn off strict reviewer to test solo Super Admin D3 cover exception vs missing-cover block
await api("/api/v1/admin/settings/editorial.require_independent_reviewer", {
  method: "PATCH",
  headers: { cookie: p3OwnerStepUpCookies, "content-type": "application/json" },
  body: JSON.stringify({ value: false, expected_version: (revSetting?.version || 0) + 1, reason: "Restore solo owner default" }),
});
const p3MissingCoverBlocked = await api(`/api/v1/admin/alerts/${p3AlertId}/publish`, {
  method: "POST",
  headers: { cookie: p3OwnerStepUpCookies, "content-type": "application/json" },
  body: JSON.stringify({ broadcast: false }),
});
const p3CoverExceptionPublish = await api(`/api/v1/admin/alerts/${p3AlertId}/publish`, {
  method: "POST",
  headers: { cookie: p3OwnerStepUpCookies, "content-type": "application/json" },
  body: JSON.stringify({
    broadcast: false,
    cover_exception: true,
    exception_reason: "Emergency gazette notice released before artwork completed.",
  }),
});
await api("/api/v1/admin/settings/editorial.require_cover_for_publish", {
  method: "PATCH",
  headers: { cookie: p3OwnerStepUpCookies, "content-type": "application/json" },
  body: JSON.stringify({ value: false, expected_version: (covSetting?.version || 0) + 1, reason: "Restore cover policy after smoke" }),
});

const p3PublishedDetail = await api(`/api/v1/admin/alerts/${p3AlertId}`, {
  headers: { cookie: phaseBCookies },
});

// Also verify submitted & unsubmitted blog posts block self-publishing by editor,
// blog em-dash & cover gates work identically to alerts, and independent reviewer publishes cleanly.
const p3EditorDirectPubBlocked = await api("/api/v1/admin/blog", {
  method: "POST",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({
    title: "Editor Direct Publish Blocked",
    slug: "editor-direct-publish-blocked",
    excerpt: "Blocked direct publish.",
    content: "## Body\n\nShould not self-publish.",
    is_published: true,
  }),
});
const p3BlogDraftRes = await api("/api/v1/admin/blog", {
  method: "POST",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({
    title: "Phase 3 Editor Draft Preview Test",
    slug: "phase3-editor-draft-preview-test",
    excerpt: "Draft excerpt",
    content: "## Draft Section\n\nPending review content.",
    is_published: false,
  }),
});
const p3BlogId = p3BlogDraftRes.json?.id;
const p3BlogUnsubmittedSelfPubBlocked = await api(`/api/v1/admin/blog/${p3BlogId}`, {
  method: "PATCH",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({ is_published: true }),
});
const p3BlogSubmitRes = await api(`/api/v1/admin/blog/${p3BlogId}/submit-review`, {
  method: "POST",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({}),
});
const p3BlogSelfApproveBlocked = await api(`/api/v1/admin/blog/${p3BlogId}`, {
  method: "PATCH",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({ is_published: true }),
});
const p3BlogPreviewCreate = await api("/api/v1/admin/preview-tokens", {
  method: "POST",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({ entity_type: "blog_post", entity_id: p3BlogId, ttl_hours: 4 }),
});
const p3BlogSignedPreview = await api(`/api/v1/blog/phase3-editor-draft-preview-test?preview_token=${encodeURIComponent(String(p3BlogPreviewCreate.json?.token || ""))}`);
const p3BlogEmDashBlocked = await api("/api/v1/admin/blog", {
  method: "POST",
  headers: { cookie: p3OwnerStepUpCookies, "content-type": "application/json" },
  body: JSON.stringify({
    title: "Owner Em Dash — Blog Blocked",
    slug: "owner-em-dash-blog-blocked",
    excerpt: "Blocked",
    content: "Body without cover",
    is_published: true,
  }),
});
// Turn on cover gate temporarily to prove blog cover gate + Super Admin cover exception
await api("/api/v1/admin/settings/editorial.require_cover_for_publish", {
  method: "PATCH",
  headers: { cookie: p3OwnerStepUpCookies, "content-type": "application/json" },
  body: JSON.stringify({ value: true, expected_version: (covSetting?.version || 0) + 2, reason: "Test blog cover gate" }),
});
const p3BlogNoCoverBlocked = await api(`/api/v1/admin/blog/${p3BlogId}`, {
  method: "PATCH",
  headers: { cookie: p3OwnerStepUpCookies, "content-type": "application/json" },
  body: JSON.stringify({ is_published: true }),
});
const p3BlogCoverExceptionPublish = await api(`/api/v1/admin/blog/${p3BlogId}`, {
  method: "PATCH",
  headers: { cookie: p3OwnerStepUpCookies, "content-type": "application/json" },
  body: JSON.stringify({
    is_published: true,
    cover_exception: true,
    exception_reason: "Editorial cover artwork pending design approval.",
  }),
});
await api("/api/v1/admin/settings/editorial.require_cover_for_publish", {
  method: "PATCH",
  headers: { cookie: p3OwnerStepUpCookies, "content-type": "application/json" },
  body: JSON.stringify({ value: false, expected_version: (covSetting?.version || 0) + 3, reason: "Restore cover policy after blog gate smoke" }),
});

check(
  "Phase 3 Gate 1: Checklist + em-dash & cover gates (jobs+blogs), signed preview + revoke + log redaction, strict reviewer separation, D3 Super Admin cover exception & real verified_by",
  emDashDraftRes.status === 201 &&
  p3ChecklistInitial.status === 200 &&
  p3ChecklistInitial.json?.checklist?.canPublish === false &&
  emDashPublishBlocked.status === 400 &&
  p3PreviewCreate.status === 201 &&
  p3UnauthDraft.status === 404 &&
  p3SignedPreviewRes.status === 200 &&
  p3SignedPreviewRes.json?._draft_preview === true &&
  String(p3SignedPreviewRes.headers.get("cache-control") || "").includes("no-store") &&
  String(p3SignedPreviewRes.headers.get("x-robots-tag") || "").includes("noindex") &&
  p3RevokeRes.status === 200 &&
  p3RevokedPreviewRes.status === 404 &&
  p3SelfApproveBlocked.status === 403 &&
  p3SelfApproveBlocked.json?.code === "INDEPENDENT_REVIEWER_REQUIRED" &&
  p3MissingCoverBlocked.status === 400 &&
  p3CoverExceptionPublish.status === 200 &&
  p3PublishedDetail.status === 200 &&
  Boolean(p3PublishedDetail.json?.verified_by) &&
  p3PublishedDetail.json?.trust_breakdown?.computedScore >= 85 &&
  p3EditorDirectPubBlocked.status === 403 &&
  p3BlogDraftRes.status === 201 &&
  p3BlogUnsubmittedSelfPubBlocked.status === 403 &&
  p3BlogSubmitRes.status === 200 &&
  p3BlogSelfApproveBlocked.status === 403 &&
  p3BlogPreviewCreate.status === 201 &&
  p3BlogSignedPreview.status === 200 &&
  p3BlogSignedPreview.json?._draft_preview === true &&
  p3BlogEmDashBlocked.status === 400 &&
  p3BlogNoCoverBlocked.status === 400 &&
  p3BlogCoverExceptionPublish.status === 200,
  `draft=${emDashDraftRes.status} emBlk=${emDashPublishBlocked.status} prevCreate=${p3PreviewCreate.status} unauth=${p3UnauthDraft.status} sigPrev=${p3SignedPreviewRes.status} revoke=${p3RevokeRes.status}->${p3RevokedPreviewRes.status} selfBlk=${p3SelfApproveBlocked.status} missCov=${p3MissingCoverBlocked.status} excPub=${p3CoverExceptionPublish.status} verBy=${p3PublishedDetail.json?.verified_by} edBlogDir=${p3EditorDirectPubBlocked.status} edUnsub=${p3BlogUnsubmittedSelfPubBlocked.status} blogSubmit=${p3BlogSubmitRes.status} blogSelfBlk=${p3BlogSelfApproveBlocked.status} blogPrev=${p3BlogSignedPreview.status} blogEm=${p3BlogEmDashBlocked.status} blogNoCov=${p3BlogNoCoverBlocked.status} blogExc=${p3BlogCoverExceptionPublish.status}`,
);

// 47. Phase 3 Gate 2: Job Clone, Tracks, Dry-Run Bulk Import/Export, Scheduled Blog/Alert Publish, Auto-Expire & Deadline Reminders
const gate2CloneRes = await api(`/api/v1/admin/alerts/${p3AlertId}/clone`, {
  method: "POST",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({ title: "Nigeria Customs Service Cloned Recruitment 2026" }),
});
const gate2CloneId = Number(gate2CloneRes.json?.alert?.id || 0);

const gate2TrackUpdate = await api(`/api/v1/admin/alerts/${gate2CloneId}/`, {
  method: "PATCH",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({
    application_tracks: [
      { label: "Graduate Portal", url: "https://customs.gov.ng/graduate-track", method: "portal" },
    ],
  }),
});

const gate2ImportDry = await api("/api/v1/admin/alerts/import", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({
    dry_run: true,
    items: [
      {
        title: "Smoke Imported Draft Vacancy 2026",
        agency_id: 1,
        source_url: "https://customs.gov.ng/smoke-import-1",
        closing_date: "2099-11-30",
        original_published_date: "2026-12-15",
      },
    ],
  }),
});
const gate2ImportApply = await api("/api/v1/admin/alerts/import", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({
    dry_run: false,
    items: [
      {
        title: "Smoke Imported Draft Vacancy 2026",
        agency_id: 1,
        source_url: "https://customs.gov.ng/smoke-import-1",
        closing_date: "2099-11-30",
        original_published_date: "2026-12-15",
      },
    ],
  }),
});

const gate2ExportEditorBlk = await handleApiRequest(
  new Request(`${ORIGIN}/api/v1/admin/alerts/export?format=csv`, {
    headers: { cookie: editorCookies },
  }),
);
const gate2ExportRes = await handleApiRequest(
  new Request(`${ORIGIN}/api/v1/admin/alerts/export?format=csv`, {
    headers: { cookie: phaseBCookies },
  }),
);
const gate2ExportCsv = gate2ExportRes ? await gate2ExportRes.text() : "";

const gate2ImportBadReject = await api("/api/v1/admin/alerts/import", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({
    dry_run: false,
    items: [
      {
        title: "Smoke Imported Draft Vacancy 2026",
        agency_id: 1,
        source_url: "https://customs.gov.ng/smoke-import-1",
        closing_date: "2099-11-30",
      },
      {
        title: "Bad Apply URL Draft 2026",
        agency_id: 1,
        source_url: "https://customs.gov.ng/smoke-import-bad-apply",
        apply_url: "javascript:alert(1)",
        closing_date: "2099-11-30",
      },
    ],
  }),
});

const gate2SchedBlogDraftRes = await api("/api/v1/admin/blog", {
  method: "POST",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({
    title: "Phase 3 Gate 2 Scheduled Guide",
    slug: "phase3-gate2-scheduled-guide",
    excerpt: "Scheduled blog excerpt",
    content: "## Schedule Body\n\nReady for scheduled publication.",
    is_published: false,
  }),
});
const gate2SchedBlogId = Number(gate2SchedBlogDraftRes.json?.id || 0);
const gate2OwnerBlogDraftRes = await api("/api/v1/admin/blog", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({
    title: "Phase 3 Gate 2 Solo Owner Scheduled Guide",
    slug: "phase3-gate2-solo-owner-scheduled-guide",
    excerpt: "Owner draft excerpt",
    content: "## Owner Body\n\nSolo owner scheduling check.",
    is_published: false,
  }),
});
const gate2OwnerBlogId = Number(gate2OwnerBlogDraftRes.json?.id || 0);
const futureScheduleIso = new Date(Date.now() + 3600_000).toISOString();

const gate2SchedAlertSelfBlk = await api(`/api/v1/admin/alerts/${gate2CloneId}/schedule`, {
  method: "POST",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({ scheduled_publish_at: futureScheduleIso }),
});
const gate2SchedAlertOk = await api(`/api/v1/admin/alerts/${gate2CloneId}/schedule`, {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ scheduled_publish_at: futureScheduleIso }),
});
const gate2SchedBlogSelfBlk = await api(`/api/v1/admin/blog/${gate2SchedBlogId}/schedule`, {
  method: "POST",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({ scheduled_publish_at: futureScheduleIso }),
});
const gate2SchedBlogOk = await api(`/api/v1/admin/blog/${gate2SchedBlogId}/schedule`, {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ scheduled_publish_at: futureScheduleIso }),
});
const gate2OwnerSelfSchedBlogOk = await api(`/api/v1/admin/blog/${gate2OwnerBlogId}/schedule`, {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ scheduled_publish_at: futureScheduleIso }),
});

await db.execute({
  sql: "UPDATE blog_posts SET scheduled_publish_at = '2020-01-01T00:00:00.000Z' WHERE id IN (?, ?)",
  args: [gate2SchedBlogId, gate2OwnerBlogId],
});
const gate2BlogWorkerEnq = await api("/api/v1/admin/ops/jobs", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ job_type: "blog_scheduled_publish" }),
});
const gate2ExpireEnq = await api("/api/v1/admin/ops/jobs", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ job_type: "job_auto_expire" }),
});
const gate2ReminderEnq = await api("/api/v1/admin/ops/jobs", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ job_type: "job_deadline_reminders" }),
});
const gate2WorkerRun = await api("/api/v1/admin/ops/worker/run", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ max_jobs: 10, include_due_schedules: false }),
});
const gate2BlogAfterWorker = await db.execute({
  sql: "SELECT is_published, workflow_status FROM blog_posts WHERE id = ?",
  args: [gate2SchedBlogId],
});
const gate2OwnerBlogAfterWorker = await db.execute({
  sql: "SELECT is_published, workflow_status FROM blog_posts WHERE id = ?",
  args: [gate2OwnerBlogId],
});

check(
  "Phase 3 Gate 2: Job clone, tracks, dry-run bulk import/export, scheduled blog/job publish, auto-expire, and deadline reminders",
  gate2CloneRes.status === 201 &&
  gate2CloneRes.json?.alert?.cloned_from_alert_id === p3AlertId &&
  gate2CloneRes.json?.alert?.status === "PENDING" &&
  gate2TrackUpdate.status === 200 &&
  gate2ImportDry.status === 200 &&
  gate2ImportDry.json?.dry_run === true &&
  gate2ImportApply.status === 201 &&
  (gate2ImportApply.json?.imported_count ?? 0) === 1 &&
  gate2ImportBadReject.status === 400 &&
  (gate2ImportBadReject.json?.invalid_count ?? 0) === 2 &&
  gate2ExportEditorBlk?.status === 403 &&
  gate2ExportRes?.status === 200 &&
  gate2ExportCsv.includes("Smoke Imported Draft Vacancy 2026") &&
  gate2SchedAlertSelfBlk.status === 403 &&
  gate2SchedAlertOk.status === 200 &&
  gate2SchedBlogSelfBlk.status === 403 &&
  gate2SchedBlogOk.status === 200 &&
  gate2OwnerSelfSchedBlogOk.status === 200 &&
  gate2BlogWorkerEnq.status === 201 &&
  gate2ExpireEnq.status === 201 &&
  gate2ReminderEnq.status === 201 &&
  gate2WorkerRun.status === 200 &&
  Number((gate2BlogAfterWorker.rows[0] as { is_published?: unknown })?.is_published) === 1 &&
  Number((gate2OwnerBlogAfterWorker.rows[0] as { is_published?: unknown })?.is_published) === 1,
  `clone=${gate2CloneRes.status} track=${gate2TrackUpdate.status} impDry=${gate2ImportDry.status} impApply=${gate2ImportApply.status} impBad=${gate2ImportBadReject.status} expEd=${gate2ExportEditorBlk?.status} exp=${gate2ExportRes?.status} alertSchedSelf=${gate2SchedAlertSelfBlk.status} alertSchedOk=${gate2SchedAlertOk.status} blogSchedSelf=${gate2SchedBlogSelfBlk.status} blogSchedOk=${gate2SchedBlogOk.status} ownerBlogSched=${gate2OwnerSelfSchedBlogOk.status} blogPubAfter=${(gate2BlogAfterWorker.rows[0] as { is_published?: unknown })?.is_published} ownerPubAfter=${(gate2OwnerBlogAfterWorker.rows[0] as { is_published?: unknown })?.is_published} worker=${gate2WorkerRun.status}`,
);

// 48. Phase 3 Gate 3: Notification Queue (Resend paused/opt-out), Telegram Queue (cover gate/RBAC/no auto-send) & Social Drafts (FB/LI/X rules + RBAC)
const g3NotifQueueRes = await api("/api/v1/admin/notifications/queue", { headers: { cookie: phaseBCookies } });
const g3NotifDrainEdBlk = await api("/api/v1/admin/notifications/queue/drain", {
  method: "POST",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({}),
});
const g3NotifDrainOk = await api("/api/v1/admin/notifications/queue/drain", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({}),
});

// Upload a valid 1x1 PNG media asset + test cover-live gate on Telegram Queue & Social Drafts
const g3CoverUpload = await api("/api/v1/admin/media", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({
    kind: "job-cover",
    owner_key: `gate3-smoke-${p3AlertId}`,
    data_url: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  }),
});
// First confirm p3AlertId (which used D3 cover exception / has no cover_image_url) is blocked by Telegram cover-live gate
const g3TgNoCoverBlk = await api("/api/v1/admin/telegram-queue", {
  method: "POST",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({ alert_id: p3AlertId }),
});
// Dead static cover URL must also block Telegram draft
await db.execute({
  sql: "UPDATE alerts SET cover_image_url = '/jobs/dead-static-cover-smoke.svg' WHERE id = ?",
  args: [p3AlertId],
});
const g3TgDeadStaticBlk = await api("/api/v1/admin/telegram-queue", {
  method: "POST",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({ alert_id: p3AlertId }),
});
// External cover URL (SSRF vector) must also be rejected
await db.execute({
  sql: "UPDATE alerts SET cover_image_url = 'https://evil.example.com/ssrf.png' WHERE id = ?",
  args: [p3AlertId],
});
const g3TgExternalBlk = await api("/api/v1/admin/telegram-queue", {
  method: "POST",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({ alert_id: p3AlertId }),
});
const g3CoverUrl = String(g3CoverUpload.json?.asset?.url || "");
if (g3CoverUrl) {
  await db.execute({
    sql: "UPDATE alerts SET cover_image_url = ?, trust_score = 95, is_verified = 1, verified_at = COALESCE(verified_at, ?) WHERE id = ?",
    args: [g3CoverUrl, new Date().toISOString(), p3AlertId],
  });
}
const g3TgDraftOk = await api("/api/v1/admin/telegram-queue", {
  method: "POST",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({ alert_id: p3AlertId }),
});
const g3TgId = Number(g3TgDraftOk.json?.item?.id || 0);
const g3TgEdApproveBlk = await api(`/api/v1/admin/telegram-queue/${g3TgId}/approve`, {
  method: "POST",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({}),
});
const g3TgAdminApproveOk = await api(`/api/v1/admin/telegram-queue/${g3TgId}/approve`, {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({}),
});
const g3TgMissingSecretFail = await api(`/api/v1/admin/telegram-queue/${g3TgId}/send`, {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({}),
});

// Social Drafts: editor generates FB/LI/X, X clickable domain blocked, editor cannot approve, admin approves & records posted URL
const g3SocialGenOk = await api("/api/v1/admin/social-drafts/generate", {
  method: "POST",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({ alert_id: p3AlertId }),
});
const g3SocialDrafts: Array<Record<string, unknown>> = g3SocialGenOk.json?.drafts || [];
const g3XDraft = g3SocialDrafts.find((d) => d.platform === "x");
const g3XId = Number(g3XDraft?.id || 0);
const g3XDomainBlk = await api(`/api/v1/admin/social-drafts/${g3XId}`, {
  method: "PATCH",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({ copy_text: "Apply on https://www.recruitmentalert.com.ng now" }),
});
const g3SocialEdApproveBlk = await api(`/api/v1/admin/social-drafts/${g3XId}/approve`, {
  method: "POST",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({}),
});
const g3SocialAdminApproveOk = await api(`/api/v1/admin/social-drafts/${g3XId}/approve`, {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({}),
});
const g3SocialPostedOk = await api(`/api/v1/admin/social-drafts/${g3XId}/mark-posted`, {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ posted_url: "https://x.com/recruitalert/status/20261221" }),
});

check(
  "Phase 3 Gate 3: Notification queue (paused without Resend), Telegram queue (cover gate/RBAC/no-token 503), and Social drafts (FB/LI/X rules & RBAC)",
  g3NotifQueueRes.status === 200 &&
  g3NotifQueueRes.json?.posture?.resend_configured === false &&
  g3NotifDrainEdBlk.status === 403 &&
  g3NotifDrainOk.status === 200 &&
  g3NotifDrainOk.json?.sent === 0 &&
  g3TgNoCoverBlk.status === 400 &&
  g3TgNoCoverBlk.json?.code === "COVER_NOT_LIVE" &&
  g3TgDeadStaticBlk.status === 400 &&
  g3TgDeadStaticBlk.json?.code === "COVER_NOT_LIVE" &&
  g3TgExternalBlk.status === 400 &&
  g3TgExternalBlk.json?.code === "COVER_NOT_LIVE" &&
  g3TgDraftOk.status === 201 &&
  g3TgEdApproveBlk.status === 403 &&
  g3TgAdminApproveOk.status === 200 &&
  g3TgMissingSecretFail.status === 503 &&
  g3SocialGenOk.status === 201 &&
  g3SocialDrafts.length === 3 &&
  g3XDomainBlk.status === 400 &&
  g3SocialEdApproveBlk.status === 403 &&
  g3SocialAdminApproveOk.status === 200 &&
  g3SocialPostedOk.status === 200 &&
  g3SocialPostedOk.json?.draft?.status === "posted",
  `nq=${g3NotifQueueRes.status} drainEd=${g3NotifDrainEdBlk.status} drainOk=${g3NotifDrainOk.status}:sent=${g3NotifDrainOk.json?.sent} tgNoCov=${g3TgNoCoverBlk.status} tgDraft=${g3TgDraftOk.status} tgEdApp=${g3TgEdApproveBlk.status} tgAdmApp=${g3TgAdminApproveOk.status} tgSend=${g3TgMissingSecretFail.status} socGen=${g3SocialGenOk.status} xDom=${g3XDomainBlk.status} socEdApp=${g3SocialEdApproveBlk.status} socAdmApp=${g3SocialAdminApproveOk.status} socPost=${g3SocialPostedOk.status}`,
);

// 49. Phase 4 Gate 1: Privacy-safe search term tracking (incl. spaced phone block & path query strip), CEO scorecard/revenue RBAC, admin-only IP-redacted/secret-free backup export, snapshot & restore dry-run
const p4PageWithQuery = await api("/api/v1/analytics/collect", {
  method: "POST",
  headers: { "content-type": "application/json", "user-agent": "Mozilla/5.0" },
  body: JSON.stringify({
    event: "page_view",
    path: "/jobs?token=smoke_secret_123#frag",
    visitor_id: "smoke-visitor-1234",
    session_id: "smoke-session-1234",
  }),
});
const p4SearchGood = await api("/api/v1/analytics/collect", {
  method: "POST",
  headers: { "content-type": "application/json", "user-agent": "Mozilla/5.0" },
  body: JSON.stringify({
    event: "job_search",
    path: "/jobs?q=customs",
    visitor_id: "smoke-visitor-1234",
    session_id: "smoke-session-1234",
    search_term: "Customs Service",
  }),
});
const p4SearchPii = await api("/api/v1/analytics/collect", {
  method: "POST",
  headers: { "content-type": "application/json", "user-agent": "Mozilla/5.0" },
  body: JSON.stringify({
    event: "job_search",
    path: "/jobs",
    visitor_id: "smoke-visitor-1234",
    session_id: "smoke-session-1234",
    search_term: "private@email.test",
  }),
});
const p4SearchSpacedPhone = await api("/api/v1/analytics/collect", {
  method: "POST",
  headers: { "content-type": "application/json", "user-agent": "Mozilla/5.0" },
  body: JSON.stringify({
    event: "job_search",
    path: "/jobs",
    visitor_id: "smoke-visitor-1234",
    session_id: "smoke-session-1234",
    search_term: "0803 123 4567",
  }),
});
const p4StoredPathsRes = await db.execute("SELECT path, search_term FROM analytics_events WHERE visitor_hash IS NOT NULL");
const p4HasQueryInPath = p4StoredPathsRes.rows.some((r: any) => String(r.path || "").includes("?") || String(r.path || "").includes("smoke_secret_123"));
const p4HasPhoneTerm = p4StoredPathsRes.rows.some((r: any) => String(r.search_term || "").includes("0803"));

const p4AnalyticsRes = await api("/api/v1/admin/analytics?range=7d", { headers: { cookie: phaseBCookies } });
const p4ScorecardEdBlk = await api("/api/v1/admin/scorecard", { headers: { cookie: editorCookies } });
const p4RevReadEdBlk = await api("/api/v1/admin/scorecard/revenue", { headers: { cookie: editorCookies } });
const p4RevEditorBlk = await api("/api/v1/admin/scorecard/revenue", {
  method: "POST",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({ period_date: "2026-12-21", source_label: "Blocked", amount_ngn: 5000 }),
});
const p4RevCreateOk = await api("/api/v1/admin/scorecard/revenue", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ period_date: "2026-12-21", source_label: "AdSense Smoke", amount_ngn: 12500 }),
});
const p4ScorecardRes = await api("/api/v1/admin/scorecard", { headers: { cookie: phaseBCookies } });
const p4RevReadOk = await api("/api/v1/admin/scorecard/revenue", { headers: { cookie: phaseBCookies } });
const p4RevDelOk = await api(`/api/v1/admin/scorecard/revenue/${p4RevCreateOk.json?.entry?.id}`, {
  method: "DELETE",
  headers: { cookie: phaseBCookies },
});

await db.execute({
  sql: "INSERT INTO audit_logs (action, details, actor, ip_address) VALUES ('SMOKE_IP_MARKER', 'client 198.51.100.77', 'smoke', '198.51.100.77')",
  args: [],
});
const p4BackupEdBlk = await api("/api/v1/admin/backups", { headers: { cookie: editorCookies } });
const p4BackupExportEdBlk = await api("/api/v1/admin/backups/export", { headers: { cookie: editorCookies } });
const p4BackupExportRes = await api("/api/v1/admin/backups/export", { headers: { cookie: phaseBCookies } });
const p4BackupExportText = p4BackupExportRes.text || JSON.stringify(p4BackupExportRes.json || {});
const p4BackupSnapOk = await api("/api/v1/admin/backups/snapshot", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({}),
});
const p4DryRunOk = await api("/api/v1/admin/backups/dry-run", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ snapshot_id: p4BackupSnapOk.json?.snapshot?.id }),
});

check(
  "Phase 4 Gate 1: Analytics search terms (no PII/spaced phone/IP, path query stripped), CEO scorecard & revenue read/write admin-only, admin-only IP-redacted/secret-free backup export, snapshot & restore dry-run",
  p4PageWithQuery.status === 200 &&
  p4SearchGood.status === 200 &&
  p4SearchPii.status === 200 &&
  p4SearchSpacedPhone.status === 200 &&
  !p4HasQueryInPath &&
  !p4HasPhoneTerm &&
  p4AnalyticsRes.status === 200 &&
  Array.isArray(p4AnalyticsRes.json?.search_terms) &&
  p4AnalyticsRes.json.search_terms.some((r: any) => r.term === "customs service") &&
  !p4AnalyticsRes.json.search_terms.some((r: any) => String(r.term).includes("@")) &&
  p4ScorecardEdBlk.status === 403 &&
  p4RevReadEdBlk.status === 403 &&
  p4RevEditorBlk.status === 403 &&
  p4RevCreateOk.status === 201 &&
  p4ScorecardRes.status === 200 &&
  p4RevReadOk.status === 200 &&
  Number(p4ScorecardRes.json?.revenue?.total_ngn || 0) >= 12500 &&
  p4RevDelOk.status === 200 &&
  p4BackupEdBlk.status === 403 &&
  p4BackupExportEdBlk.status === 403 &&
  p4BackupExportRes.status === 200 &&
  Array.isArray(p4BackupExportRes.json?.redacted_columns) &&
  p4BackupExportRes.json.redacted_columns.includes("audit_logs.ip_address") &&
  !p4BackupExportText.includes("198.51.100.77") &&
  !p4BackupExportText.includes("pbkdf2_sha256") &&
  !(p4BackupExportRes.json?.tables && "auth_user" in p4BackupExportRes.json.tables) &&
  !(p4BackupExportRes.json?.tables && "staff_mfa" in p4BackupExportRes.json.tables) &&
  p4BackupSnapOk.status === 201 &&
  p4DryRunOk.status === 200 &&
  p4DryRunOk.json?.ok === true,
  `qStrip=${!p4HasQueryInPath} noPhone=${!p4HasPhoneTerm} scEd=${p4ScorecardEdBlk.status} revReadEd=${p4RevReadEdBlk.status} revOk=${p4RevCreateOk.status} sc=${p4ScorecardRes.status} bExp=${p4BackupExportRes.status} ipRedacted=${!p4BackupExportText.includes("198.51.100.77")} dry=${p4DryRunOk.status}:${p4DryRunOk.json?.ok}`,
);

// 50. Phase 4 Gate 2: Dynamic SEO config, robots.txt/llms.txt validation & serving, read-only public sitemap vs explicit regenerate, verification code live wiring, cover templates & flat-editorial cover generation -> Media Library
const {
  handleRobotsTxtRequest,
  handleLlmsTxtRequest,
} = await import(pathToFileURL(join(process.cwd(), "server/seo-cover-service.ts")).href);
const { handleSitemapRequest: handleGate2SitemapRequest } = await import(
  pathToFileURL(join(process.cwd(), "server/sitemap.ts")).href
);

const g2SeoGetEdOk = await api("/api/v1/admin/seo", { headers: { cookie: editorCookies } });
const g2SeoPatchEdBlk = await api("/api/v1/admin/seo", {
  method: "PATCH",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({ sitemap_include_blog: false }),
});
const g2SeoBadRobotsBlk = await api("/api/v1/admin/seo", {
  method: "PATCH",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ robots_txt: "User-agent: *\nAllow: /\n" }),
});
const g2SeoBypassAllowApiBlk = await api("/api/v1/admin/seo", {
  method: "PATCH",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({
    robots_txt: "User-agent: *\nDisallow: /api/\nDisallow: /admin/\nDisallow: /dashboard/\nAllow: /api\n",
  }),
});
const g2SeoUpdatedRobots =
  "User-agent: *\nDisallow: /api/\nDisallow: /admin/\nDisallow: /dashboard/\nAllow: /\nSitemap: https://www.recruitmentalert.com.ng/sitemap.xml\n";
const g2SeoUpdatedLlms =
  "# RecruitmentAlert\n\n> Dynamic smoke llms.txt guidance for Nigerian verified jobs.\n";
const g2SeoPatchOk = await api("/api/v1/admin/seo", {
  method: "PATCH",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({
    robots_txt: g2SeoUpdatedRobots,
    llms_txt: g2SeoUpdatedLlms,
    sitemap_excluded_paths: ["/privacy"],
    google_verification_code: "SmokeGoogleToken_123456",
    bing_verification_code: "SmokeBingToken_654321",
  }),
});
const g2SiteConfigAfterVerif = await api("/api/v1/site-config");
const g2RobotsResp = await handleRobotsTxtRequest(db);
const g2RobotsText = await g2RobotsResp.text();
const g2LlmsResp = await handleLlmsTxtRequest(db);
const g2LlmsText = await g2LlmsResp.text();

// Public sitemap crawl MUST NOT overwrite last_sitemap_generated_at
const g2SeoBeforePublicSitemap = await api("/api/v1/admin/seo", { headers: { cookie: editorCookies } });
const g2GenAtBeforePublic = g2SeoBeforePublicSitemap.json?.config?.last_sitemap_generated_at ?? null;
const g2PublicSitemapResp = await handleGate2SitemapRequest();
const g2PublicSitemapXml = await g2PublicSitemapResp.text();
const g2SeoAfterPublicSitemap = await api("/api/v1/admin/seo", { headers: { cookie: editorCookies } });
const g2GenAtAfterPublic = g2SeoAfterPublicSitemap.json?.config?.last_sitemap_generated_at ?? null;

const g2SitemapRegen = await api("/api/v1/admin/seo/sitemap/regenerate", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({}),
});

const g2TplListRes = await api("/api/v1/admin/covers/templates", { headers: { cookie: editorCookies } });
const g2TplCreateEdBlk = await api("/api/v1/admin/covers/templates", {
  method: "POST",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({
    template_key: "ed-blocked-tpl",
    name: "Blocked",
    target_kind: "job-cover",
    prompt_template: "Clean flat editorial illustration of office desk, no text.",
  }),
});
const g2TplCreateOk = await api("/api/v1/admin/covers/templates", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({
    template_key: "smoke-preset-cover",
    name: "Smoke Federal Preset",
    target_kind: "job-cover",
    prompt_template: "Clean flat editorial illustration of Nigerian professionals reviewing docs, emerald accent, no text.",
  }),
});
const g2GenLogoBlk = await api("/api/v1/admin/covers/generate", {
  method: "POST",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({
    template_key: "smoke-preset-cover",
    target_kind: "logo",
    employer_name: "NCS",
    year: 2027,
  }),
});
const g2GenOk = await api("/api/v1/admin/covers/generate", {
  method: "POST",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({
    template_key: "smoke-preset-cover",
    target_kind: "job-cover",
    employer_name: "Kaduna SUBEB",
    year: 2027,
  }),
});
const g2FirstVariantDataUrl = String(g2GenOk.json?.variants?.[0]?.data_url || "");
const g2SaveLogoBlk = await api("/api/v1/admin/covers/save", {
  method: "POST",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({
    target_kind: "logo",
    owner_key: "kaduna-subeb",
    alt_text: "Not allowed as logo",
    data_url: g2FirstVariantDataUrl,
  }),
});
const g2SaveOk = await api("/api/v1/admin/covers/save", {
  method: "POST",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({
    target_kind: "job-cover",
    owner_key: "smoke-generated-cover-99",
    template_key: "smoke-preset-cover",
    alt_text: "Kaduna SUBEB Recruitment 2027 editorial illustration",
    data_url: g2FirstVariantDataUrl,
  }),
});
const g2SavedMediaPath = String(g2SaveOk.json?.url || "");
const g2SavedMediaPublic = g2SavedMediaPath
  ? await handleApiRequest(new Request(`${ORIGIN}${g2SavedMediaPath}`))
  : null;
const g2TplDelOk = await api(`/api/v1/admin/covers/templates/${g2TplCreateOk.json?.template?.id}`, {
  method: "DELETE",
  headers: { cookie: phaseBCookies },
});

check(
  "Phase 4 Gate 2: Dynamic SEO, robots.txt/llms.txt guards & serving, read-only public sitemap vs explicit regenerate, verification code wiring, cover templates & flat-editorial cover generation -> Media Library",
  g2SeoGetEdOk.status === 200 &&
  g2SeoPatchEdBlk.status === 403 &&
  g2SeoBadRobotsBlk.status === 400 &&
  g2SeoBypassAllowApiBlk.status === 400 &&
  g2SeoPatchOk.status === 200 &&
  g2SiteConfigAfterVerif.json?.seo_verification?.google === "SmokeGoogleToken_123456" &&
  g2SiteConfigAfterVerif.json?.seo_verification?.bing === "SmokeBingToken_654321" &&
  g2RobotsText.includes("Disallow: /admin/") &&
  g2LlmsText.includes("Dynamic smoke llms.txt") &&
  g2PublicSitemapResp.status === 200 &&
  g2PublicSitemapXml.includes("<urlset") &&
  g2GenAtBeforePublic === g2GenAtAfterPublic &&
  g2SitemapRegen.status === 200 &&
  Boolean(g2SitemapRegen.json?.generated_at) &&
  Number(g2SitemapRegen.json?.url_count || 0) > 5 &&
  (g2TplListRes.json?.templates?.length ?? 0) >= 6 &&
  g2TplCreateEdBlk.status === 403 &&
  g2TplCreateOk.status === 201 &&
  g2GenLogoBlk.status === 400 &&
  g2GenLogoBlk.json?.code === "GENERATED_COVER_NOT_LOGO" &&
  g2GenOk.status === 200 &&
  g2GenOk.json?.generation_mode === "editorial_vector_preset" &&
  (g2GenOk.json?.variants?.length ?? 0) === 3 &&
  g2SaveLogoBlk.status === 400 &&
  g2SaveOk.status === 201 &&
  g2SavedMediaPublic?.status === 200 &&
  g2TplDelOk.status === 200,
  `seoEd=${g2SeoPatchEdBlk.status} badRob=${g2SeoBadRobotsBlk.status} allowApi=${g2SeoBypassAllowApiBlk.status} seoOk=${g2SeoPatchOk.status} verifG=${g2SiteConfigAfterVerif.json?.seo_verification?.google} pubSmpRo=${g2GenAtBeforePublic === g2GenAtAfterPublic} reg=${g2SitemapRegen.status}:${g2SitemapRegen.json?.url_count} tplEd=${g2TplCreateEdBlk.status} tplOk=${g2TplCreateOk.status} genLogo=${g2GenLogoBlk.status} genOk=${g2GenOk.status}:${g2GenOk.json?.generation_mode} saveOk=${g2SaveOk.status} pub=${g2SavedMediaPublic?.status}`,
);

// 51. Phase 4 Gate 2A: Admin-only Institutions CRUD, duplicate detect/merge, quality report, non-thin publish guard, CSV/JSON export & Taxonomies CRUD
const g2aEdInstReadOk = await api("/api/v1/admin/institutions/quality-report", { headers: { cookie: editorCookies } });
const g2aEdInstWriteBlk = await api("/api/v1/admin/institutions", {
  method: "POST",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({
    name: "Editor Blocked College",
    category: "college-of-education",
    source_url: "https://ncce.gov.ng",
  }),
});
const g2aEdInstPatchBlk = await api(`/api/v1/admin/institutions/${adminInstSearch.json?.results?.[0]?.id || 1}`, {
  method: "PATCH",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({ review_status: "pending" }),
});
const g2aEdTaxReadOk = await api("/api/v1/admin/taxonomies", { headers: { cookie: editorCookies } });
const g2aEdTaxWriteBlk = await api("/api/v1/admin/taxonomies", {
  method: "POST",
  headers: { cookie: editorCookies, "content-type": "application/json" },
  body: JSON.stringify({ taxonomy_type: "blog_tag", name: "Blocked Tag" }),
});

// Thin institution create with is_published=true must fail closed with 400
const g2aThinCreateBlk = await api("/api/v1/admin/institutions", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({
    name: "Smoke Thin State Polytechnic",
    category: "polytechnic-monotechnic",
    state: "Ogun",
    source_url: "https://nbte.gov.ng/polys",
    review_status: "approved",
    is_published: true,
  }),
});

// Create two duplicate Tier A universities, merge, verify batch-publish non-thin, export CSV/JSON, and clean up
const g2aKeeperCreate = await api("/api/v1/admin/institutions", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({
    name: "Smoke Federal University Gusau",
    category: "university",
    state: "Zamfara",
    official_website: "https://fugusau.edu.ng",
    source_url: "https://nuc.edu.ng/federal-universities",
    review_status: "approved",
  }),
});
const g2aKeeperId = Number(g2aKeeperCreate.json?.institution?.id || 0);
const g2aDupCreate = await api("/api/v1/admin/institutions", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({
    name: "Smoke Federal University, Gusau",
    abbreviation: "FUGUS",
    category: "university",
    state: "Zamfara",
    lga: "Gusau",
    source_url: "https://fugusau.edu.ng/about",
    review_status: "pending",
  }),
});
const g2aDupId = Number(g2aDupCreate.json?.institution?.id || 0);
const g2aDupList = await api("/api/v1/admin/institutions/duplicates", { headers: { cookie: phaseBCookies } });
const g2aHasGusauDup = (g2aDupList.json?.groups || []).some(
  (g: { items: Array<{ id: number }> }) =>
    g.items.some((i) => i.id === g2aKeeperId) && g.items.some((i) => i.id === g2aDupId),
);
const g2aMergeOk = await api("/api/v1/admin/institutions/merge", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ keeper_id: g2aKeeperId, duplicate_ids: [g2aDupId] }),
});
const g2aBatchPublish = await api("/api/v1/admin/institutions/batch-publish-tier-a", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ ids: [g2aKeeperId] }),
});
const g2aExportCsv = await handleApiRequest(
  new Request(`${ORIGIN}/api/v1/admin/institutions/export?format=csv&search=Smoke%20Federal%20University%20Gusau`, {
    method: "GET",
    headers: { cookie: phaseBCookies },
  }),
);
const g2aExportCsvText = await g2aExportCsv.text();
const g2aExportJson = await api("/api/v1/admin/institutions/export?format=json&search=Smoke%20Federal%20University%20Gusau", {
  headers: { cookie: phaseBCookies },
});
const g2aKeeperDeleteOk = await api(`/api/v1/admin/institutions/${g2aKeeperId}`, {
  method: "DELETE",
  headers: { cookie: phaseBCookies },
});

// Taxonomies CRUD + public endpoint
const g2aTaxBadLga = await api("/api/v1/admin/taxonomies", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ taxonomy_type: "lga", name: "Invalid Parent LGA", parent_slug: "missing-state" }),
});
const g2aTaxCreateOk = await api("/api/v1/admin/taxonomies", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({
    taxonomy_type: "blog_tag",
    name: "Smoke Federal Civil Service",
    seo_title: "Federal Civil Service Tag",
  }),
});
const g2aTaxId = Number(g2aTaxCreateOk.json?.taxonomy?.id || 0);
const g2aPublicTax = await api("/api/v1/taxonomies?type=blog_tag");
const g2aTaxPatchOk = await api(`/api/v1/admin/taxonomies/${g2aTaxId}`, {
  method: "PATCH",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ is_active: false }),
});
const g2aTaxDelOk = await api(`/api/v1/admin/taxonomies/${g2aTaxId}`, {
  method: "DELETE",
  headers: { cookie: phaseBCookies },
});

check(
  "Phase 4 Gate 2A: Admin-only Institutions CRUD, thin-publish block, duplicate merge, quality report, CSV/JSON export & Taxonomies CRUD",
  g2aEdInstReadOk.status === 200 &&
  g2aEdInstWriteBlk.status === 403 &&
  g2aEdInstPatchBlk.status === 403 &&
  g2aEdTaxReadOk.status === 200 &&
  g2aEdTaxWriteBlk.status === 403 &&
  g2aThinCreateBlk.status === 400 &&
  g2aThinCreateBlk.json?.code === "THIN_INSTITUTION_CANNOT_PUBLISH" &&
  g2aKeeperCreate.status === 201 &&
  g2aDupCreate.status === 201 &&
  g2aHasGusauDup &&
  g2aMergeOk.status === 200 &&
  g2aMergeOk.json?.keeper?.abbreviation === "FUGUS" &&
  g2aMergeOk.json?.keeper?.lga === "Gusau" &&
  g2aBatchPublish.status === 200 &&
  Number(g2aBatchPublish.json?.published_count || 0) === 1 &&
  g2aExportCsv.status === 200 &&
  g2aExportCsvText.includes("Smoke Federal University Gusau") &&
  g2aExportJson.status === 200 &&
  Number(g2aExportJson.json?.count || 0) === 1 &&
  g2aKeeperDeleteOk.status === 200 &&
  g2aTaxBadLga.status === 400 &&
  g2aTaxCreateOk.status === 201 &&
  g2aPublicTax.status === 200 &&
  (g2aPublicTax.json?.results || []).some((t: { id: number }) => t.id === g2aTaxId) &&
  g2aTaxPatchOk.status === 200 &&
  g2aTaxDelOk.status === 200,
  `edRead=${g2aEdInstReadOk.status}/${g2aEdTaxReadOk.status} edBlk=${g2aEdInstWriteBlk.status}/${g2aEdInstPatchBlk.status}/${g2aEdTaxWriteBlk.status} thin=${g2aThinCreateBlk.status}:${g2aThinCreateBlk.json?.code} dup=${g2aHasGusauDup} merge=${g2aMergeOk.status}:${g2aMergeOk.json?.keeper?.abbreviation}:${g2aMergeOk.json?.keeper?.lga} batch=${g2aBatchPublish.status}:${g2aBatchPublish.json?.published_count} csv=${g2aExportCsv.status}:${g2aExportCsvText.includes("Smoke Federal University Gusau")} json=${g2aExportJson.status}:${g2aExportJson.json?.count} del=${g2aKeeperDeleteOk.status} pubTax=${g2aPublicTax.status}:${(g2aPublicTax.json?.results || []).some((t: { id: number }) => t.id === g2aTaxId)} tax=${g2aTaxBadLga.status}/${g2aTaxCreateOk.status}/${g2aTaxPatchOk.status}/${g2aTaxDelOk.status}`,
);

// 52. Phase 4 Gate 3: Scoped Draft-Only API Keys, Outbound Signed Webhooks, OpenAPI, Notification Templates & User/Keyword Operations
const g3NoStepUpCookies = p3OwnerStepUpCookies
  .split("; ")
  .filter((c) => !c.startsWith("ra_admin_stepup="))
  .join("; ");
const g3StepUpReauth = await api("/api/v1/admin/auth/reauth", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({ code: generateTotpCode(g5Secret, Date.now() + 120_000) }),
});
const g3StepUpCookies = g3StepUpReauth.status === 200
  ? mergeCookies(phaseBCookies, extractCookies(g3StepUpReauth.headers))
  : p3OwnerStepUpCookies;
const g3EdKeyBlk = await api("/api/v1/admin/api-keys", { headers: { cookie: editorCookies } });
const g3EdKwExpBlk = await api("/api/v1/admin/users/keywords/export", { headers: { cookie: editorCookies } });
const g3KeyNoStepUpBlk = await api("/api/v1/admin/api-keys", {
  method: "POST",
  headers: { cookie: g3NoStepUpCookies, "content-type": "application/json" },
  body: JSON.stringify({ name: "No StepUp Key", scopes: ["jobs:write"] }),
});
const g3BadScopeBlk = await api("/api/v1/admin/api-keys", {
  method: "POST",
  headers: { cookie: g3StepUpCookies, "content-type": "application/json" },
  body: JSON.stringify({ name: "Bad Key", scopes: ["alerts:publish"] }),
});
const g3KeyCreateOk = await api("/api/v1/admin/api-keys", {
  method: "POST",
  headers: { cookie: g3StepUpCookies, "content-type": "application/json" },
  body: JSON.stringify({ name: "Smoke Draft Bot", scopes: ["jobs:write", "settings:read"] }),
});
const g3PlainKey = String(g3KeyCreateOk.json?.plaintext_key || "");
const g3KeyId = Number(g3KeyCreateOk.json?.key?.id || 0);
const g3AutoSettingsOk = await api("/api/v1/automation/settings", {
  headers: { authorization: `Bearer ${g3PlainKey}` },
});
const g3AutoPublishBlk = await api("/api/v1/automation/jobs", {
  method: "POST",
  headers: { authorization: `Bearer ${g3PlainKey}`, "content-type": "application/json" },
  body: JSON.stringify({
    agency_id: 1,
    title: "Customs Recruitment 2027",
    status: "APPROVED",
    source_url: "https://customs.gov.ng/vacancies",
  }),
});
const g3AutoDraftOk = await api("/api/v1/automation/jobs", {
  method: "POST",
  headers: { authorization: `Bearer ${g3PlainKey}`, "content-type": "application/json" },
  body: JSON.stringify({
    agency_id: 1,
    title: "Smoke Automation Draft 2027",
    source_url: "https://customs.gov.ng/vacancies",
  }),
});
const g3RevokeOk = await api(`/api/v1/admin/api-keys/${g3KeyId}/revoke`, {
  method: "POST",
  headers: { cookie: g3StepUpCookies, "content-type": "application/json" },
  body: JSON.stringify({}),
});
const g3RevokedBlocked = await api("/api/v1/automation/settings", {
  headers: { authorization: `Bearer ${g3PlainKey}` },
});

const g3HookNoStepUpBlk = await api("/api/v1/admin/webhooks", {
  method: "POST",
  headers: { cookie: g3NoStepUpCookies, "content-type": "application/json" },
  body: JSON.stringify({ name: "No StepUp Hook", target_url: "https://hooks.example.org/ra", events: ["job.published"] }),
});
const g3SsrfHookBlk = await api("/api/v1/admin/webhooks", {
  method: "POST",
  headers: { cookie: g3StepUpCookies, "content-type": "application/json" },
  body: JSON.stringify({ name: "Unsafe Hook", target_url: "https://[::ffff:127.0.0.1]/x", events: ["job.published"] }),
});
const g3HookOk = await api("/api/v1/admin/webhooks", {
  method: "POST",
  headers: { cookie: g3StepUpCookies, "content-type": "application/json" },
  body: JSON.stringify({ name: "Smoke Hook", target_url: "https://93.184.216.34/ra", events: ["job.published"] }), // public IP literal: sandbox DNS may resolve names to reserved 198.18/15
});
const g3HookDelOk = await api(`/api/v1/admin/webhooks/${g3HookOk.json?.webhook?.id}`, {
  method: "DELETE",
  headers: { cookie: g3StepUpCookies },
});

const g3StaffNdpaBlk = await api("/api/v1/admin/users/web/1/detail", { headers: { cookie: g3StepUpCookies } });
const ndpaTestEmail = "ndpa-smoke-user@example.ng";
await db.execute({
  sql: `INSERT OR IGNORE INTO auth_user (username, email, password, first_name, last_name, is_active, is_staff, is_superuser)
        VALUES ('ndpasmoke', ?, 'pbkdf2$hash', 'NDPA', 'Smoke', 1, 0, 0)`,
  args: [ndpaTestEmail],
});
const ndpaSmokeUserRes = await db.execute("SELECT id FROM auth_user WHERE username = 'ndpasmoke' LIMIT 1");
const ndpaSmokeUid = Number((ndpaSmokeUserRes.rows[0] as { id: number }).id);
const g3NdpaExport = await api(`/api/v1/admin/users/web/${ndpaSmokeUid}/export`, { headers: { cookie: g3StepUpCookies } });
const g3NdpaAuditRes = await db.execute(
  "SELECT details FROM audit_logs WHERE action = 'ADMIN_USER_NDPA_EXPORTED' ORDER BY id DESC LIMIT 1",
);
const g3NdpaAuditRow = g3NdpaAuditRes.rows[0] as { details?: string } | undefined;

const g3OpenApi = await api("/api/v1/admin/openapi.json", { headers: { cookie: g3StepUpCookies } });
const g3TplList = await api("/api/v1/admin/notifications/templates", { headers: { cookie: editorCookies } });
const g3TplDrySend = await api("/api/v1/admin/notifications/templates/test-send", {
  method: "POST",
  headers: { cookie: g3StepUpCookies, "content-type": "application/json" },
  body: JSON.stringify({ template_key: "job_published_email", dry_run: true }),
});
const g3KwCsv = await handleApiRequest(
  new Request(`${ORIGIN}/api/v1/admin/users/keywords/export`, {
    method: "GET",
    headers: { cookie: g3StepUpCookies },
  }),
);

check(
  "Phase 4 Gate 3: Draft-only API keys, SSRF-guarded webhooks, step-up auth, NDPA staff guard & PII-free audit, OpenAPI, Notification templates & keyword export",
  g3EdKeyBlk.status === 403 &&
  g3EdKwExpBlk.status === 403 &&
  g3KeyNoStepUpBlk.status === 403 &&
  g3KeyNoStepUpBlk.json?.code === "STEP_UP_REQUIRED" &&
  g3BadScopeBlk.status === 400 &&
  g3KeyCreateOk.status === 201 &&
  g3PlainKey.startsWith("ra_live_") &&
  g3AutoSettingsOk.status === 200 &&
  g3AutoPublishBlk.status === 403 &&
  g3AutoDraftOk.status === 201 &&
  g3AutoDraftOk.json?.draft_only === true &&
  g3RevokeOk.status === 200 &&
  g3RevokedBlocked.status === 401 &&
  g3HookNoStepUpBlk.status === 403 &&
  g3HookNoStepUpBlk.json?.code === "STEP_UP_REQUIRED" &&
  g3SsrfHookBlk.status === 400 &&
  g3HookOk.status === 201 &&
  g3HookDelOk.status === 200 &&
  g3StaffNdpaBlk.status === 403 &&
  g3NdpaExport.status === 200 &&
  !String(g3NdpaAuditRow?.details || "").includes(ndpaTestEmail) &&
  g3OpenApi.status === 200 &&
  g3OpenApi.json?.openapi === "3.1.0" &&
  g3TplList.status === 200 &&
  (g3TplList.json?.templates?.length ?? 0) >= 6 &&
  g3TplDrySend.status === 200 &&
  g3TplDrySend.json?.mode === "dry_run" &&
  g3KwCsv.status === 200,
  `edBlk=${g3EdKeyBlk.status}/${g3EdKwExpBlk.status} stepUp=${g3KeyNoStepUpBlk.status}/${g3HookNoStepUpBlk.status} scope=${g3BadScopeBlk.status} auto=${g3AutoSettingsOk.status}/${g3AutoPublishBlk.status}/${g3AutoDraftOk.status} rev=${g3RevokeOk.status}->${g3RevokedBlocked.status} hook=${g3SsrfHookBlk.status}/${g3HookOk.status}/${g3HookDelOk.status} ndpa=${g3StaffNdpaBlk.status}/${g3NdpaExport.status} piiLeak=${String(g3NdpaAuditRow?.details || "").includes(ndpaTestEmail)} oa=${g3OpenApi.status} tpl=${g3TplList.status}/${g3TplDrySend.status} kw=${g3KwCsv.status}`,
);

// 53. Phase 5 Gate 1: Schema reconciliation (web_users.email_alerts_enabled + push_subscriptions), GET Cron tick & unauth /auth/refresh fast fail
const g51CronGetBlk = await api("/api/v1/internal/cron/tick", {
  method: "GET",
  headers: { authorization: "Bearer wrong-secret" },
});
const g51CronGetOk = await api("/api/v1/internal/cron/tick?max_jobs=3", {
  method: "GET",
  headers: { authorization: `Bearer ${process.env.CRON_SECRET}` },
});
const g51RegRes = await api("/api/v1/auth/register", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    email: "push-smoke-user@example.ng",
    password: "StrongPushPassword123!",
    first_name: "Push",
    last_name: "Smoke",
  }),
});
const g51WebCookies = extractCookies(g51RegRes.headers);
const g51PushUnauth = await api("/api/v1/push/subscribe", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    endpoint: "https://fcm.googleapis.com/fcm/send/smoke-test-endpoint-53",
    keys: { p256dh: "smoke-p256dh-key", auth: "smoke-auth-secret" },
  }),
});
const g51PushSubRes = await api("/api/v1/push/subscribe", {
  method: "POST",
  headers: { cookie: g51WebCookies, "content-type": "application/json" },
  body: JSON.stringify({
    endpoint: "https://fcm.googleapis.com/fcm/send/smoke-test-endpoint-53",
    keys: { p256dh: "smoke-p256dh-key", auth: "smoke-auth-secret" },
  }),
});
const g51PrefsPatch = await api("/api/v1/auth/me", {
  method: "PATCH",
  headers: { cookie: g51WebCookies, "content-type": "application/json" },
  body: JSON.stringify({ email_alerts_enabled: false }),
});
const g51RefreshUnauth = await api("/api/v1/admin/auth/refresh", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: "{}",
});

check(
  "Phase 5 Gate 1: GET Cron tick enforces CRON_SECRET (401/200), push subscribe + email_alerts_enabled work cleanly, and unauth refresh returns 401",
  g51CronGetBlk.status === 401 &&
  g51CronGetOk.status === 200 &&
  g51RegRes.status === 201 &&
  g51PushUnauth.status === 401 &&
  g51PushSubRes.status === 200 &&
  g51PrefsPatch.status === 200 &&
  g51RefreshUnauth.status === 401,
  `cronGet=${g51CronGetBlk.status}/${g51CronGetOk.status} reg=${g51RegRes.status} push=${g51PushUnauth.status}/${g51PushSubRes.status}:${g51PushSubRes.json?.detail || g51PushSubRes.json?.error || g51PushSubRes.text} prefs=${g51PrefsPatch.status} refreshUnauth=${g51RefreshUnauth.status}`,
);

// 54. Phase 5 Gate 2 cleanup: duplicate agency slug returns 409, admin users reflects real email_alerts_enabled=false, and offline.html is CSP-safe
const g52DupAgencyRes = await api("/api/v1/admin/agencies", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({
    name: "Nigeria Customs Duplicate Test",
    acronym: "NCDUP",
    slug: "ncs",
    category: "SECURITY",
  }),
});
const g52AgenciesListRes = await api("/api/v1/admin/agencies", {
  headers: { cookie: phaseBCookies },
});
const g52AdminUsersRes = await api("/api/v1/admin/users?search=push-smoke-user@example.ng", {
  headers: { cookie: phaseBCookies },
});
const g52MatchedUser = (g52AdminUsersRes.json?.results || []).find(
  (u: any) => u.email === "push-smoke-user@example.ng",
);
check(
  "Phase 5 Gate 2: Duplicate agency slug returns 409, admin agencies succeeds cleanly, and admin users reflects email_alerts_enabled=false",
  g52DupAgencyRes.status === 409 &&
  g52AgenciesListRes.status === 200 &&
  g52AdminUsersRes.status === 200 &&
  g52MatchedUser?.email_alerts_enabled === false,
  `dupAgency=${g52DupAgencyRes.status} agList=${g52AgenciesListRes.status} users=${g52AdminUsersRes.status} emailAlerts=${String(g52MatchedUser?.email_alerts_enabled)}`,
);

// 55. Phase 5 Gate 3: content_manager blog draft-only RBAC separation + Institutions cache header
const cmCreateBlogDraft = await api("/api/v1/admin/blog/", {
  method: "POST",
  headers: { cookie: cmCookies, "content-type": "application/json" },
  body: JSON.stringify({
    slug: "gate3-cm-draft-only",
    title: "Gate 3 Content Manager Draft",
    excerpt: "Draft excerpt for testing content manager separation",
    content: "## Overview\n\nContent manager draft body.",
    category: "Guides",
    is_published: false,
  }),
});
const cmBlogPubCreateBlk = await api("/api/v1/admin/blog/", {
  method: "POST",
  headers: { cookie: cmCookies, "content-type": "application/json" },
  body: JSON.stringify({
    slug: "gate3-cm-pub-create-blk",
    title: "Blocked Publish",
    excerpt: "Should fail",
    content: "## Overview\n\nBlocked.",
    category: "Guides",
    is_published: true,
  }),
});
const cmDraftId = cmCreateBlogDraft.json?.id;
const cmBlogPatchLiveBlk = await api(`/api/v1/admin/blog/${createdBlogId}/`, {
  method: "PATCH",
  headers: { cookie: cmCookies, "content-type": "application/json" },
  body: JSON.stringify({ title: "Unauthorized Live Blog Edit" }),
});
const cmBlogScheduleBlk = await api(`/api/v1/admin/blog/${cmDraftId}/schedule/`, {
  method: "POST",
  headers: { cookie: cmCookies, "content-type": "application/json" },
  body: JSON.stringify({ scheduled_publish_at: new Date(Date.now() + 86400_000).toISOString() }),
});
const cmBlogScheduleSelfDraftPubBlk = await api(`/api/v1/admin/blog/${cmDraftId}/`, {
  method: "PATCH",
  headers: { cookie: cmCookies, "content-type": "application/json" },
  body: JSON.stringify({ is_published: true }),
});
const g53InstCacheRes = await api("/api/v1/institutions?page=1&page_size=2");
const g53InstCC = g53InstCacheRes.headers.get("cache-control") || "";
check(
  "Phase 5 Gate 3: content_manager is blocked from publishing/scheduling/live-editing blogs and /api/v1/institutions sets public Cache-Control",
  cmCreateBlogDraft.status === 201 &&
  cmBlogPubCreateBlk.status === 403 &&
  cmBlogPatchLiveBlk.status === 403 &&
  cmBlogScheduleBlk.status === 403 &&
  cmBlogScheduleSelfDraftPubBlk.status === 403 &&
  g53InstCacheRes.status === 200 &&
  g53InstCC.includes("s-maxage=300"),
  `draft=${cmCreateBlogDraft.status} createPub=${cmBlogPubCreateBlk.status} editLive=${cmBlogPatchLiveBlk.status} sched=${cmBlogScheduleBlk.status} pubSelf=${cmBlogScheduleSelfDraftPubBlk.status} instCC=${g53InstCC}`,
);

// 56. Phase 5 Gate 4: Super-admin Staff MFA Reset + DB-first Job SEO overrides + SSR site-config payload
const g54AdminSalt = crypto.randomBytes(16).toString("base64");
const g54AdminHash = crypto.pbkdf2Sync("Gate4AdminPass#2026!", g54AdminSalt, 600000, 32, "sha256").toString("base64");
const g54AdminInsert = await db.execute({
  sql: "INSERT INTO auth_user (username, email, password, is_active, is_staff, is_superuser) VALUES ('gate4_admin_staff', 'gate4admin@local.test', ?, 1, 1, 0)",
  args: [`pbkdf2_sha256$600000$${g54AdminSalt}$${g54AdminHash}`],
});
const g54AdminUserId = Number(g54AdminInsert.lastInsertRowid);
await api(`/api/v1/admin/staff/${g54AdminUserId}/role/`, {
  method: "PATCH",
  headers: { cookie: g3StepUpCookies, "content-type": "application/json" },
  body: JSON.stringify({ role: "administrator" }),
});
const g54AdminLogin1 = await api(
  "/api/v1/admin/auth/login",
  jsonInit("POST", { email: "gate4admin@local.test", password: "Gate4AdminPass#2026!" }),
);
let g54AdminCookies = extractCookies(g54AdminLogin1.headers);
const g54MfaSetup = await api("/api/v1/admin/auth/mfa/setup/", {
  method: "POST",
  headers: { cookie: g54AdminCookies, "content-type": "application/json" },
  body: JSON.stringify({ password: "Gate4AdminPass#2026!" }),
});
const g54Secret = g54MfaSetup.json?.secret || "";
const g54MfaEnable = await api("/api/v1/admin/auth/mfa/enable/", {
  method: "POST",
  headers: { cookie: g54AdminCookies, "content-type": "application/json" },
  body: JSON.stringify({ password: "Gate4AdminPass#2026!", code: generateTotpCode(g54Secret, Date.now()) }),
});
g54AdminCookies = mergeCookies(g54AdminCookies, extractCookies(g54MfaEnable.headers));
const g54AdminLoginChallenge = await api(
  "/api/v1/admin/auth/login",
  jsonInit("POST", { email: "gate4admin@local.test", password: "Gate4AdminPass#2026!" }),
);
const g54AdminVerify = await api(
  "/api/v1/admin/auth/mfa/verify/",
  jsonInit("POST", {
    mfa_challenge: g54AdminLoginChallenge.json?.mfa_challenge,
    code: generateTotpCode(g54Secret, Date.now() + 30_000),
  }),
);
const g54ActiveAdminSession = extractCookies(g54AdminVerify.headers);
const g54AdminResetBlockedByRole = await api(`/api/v1/admin/staff/${editorUserId}/mfa/reset`, {
  method: "POST",
  headers: { cookie: g54ActiveAdminSession, "content-type": "application/json" },
});
const g54SelfResetBlocked = await api(`/api/v1/admin/staff/${superMe.json?.id}/mfa/reset`, {
  method: "POST",
  headers: { cookie: g3StepUpCookies, "content-type": "application/json" },
});
const g54NoStepUpBlocked = await api(`/api/v1/admin/staff/${g54AdminUserId}/mfa/reset`, {
  method: "POST",
  headers: { cookie: g3NoStepUpCookies, "content-type": "application/json" },
});
const g54ResetOk = await api(`/api/v1/admin/staff/${g54AdminUserId}/mfa/reset`, {
  method: "POST",
  headers: { cookie: g3StepUpCookies, "content-type": "application/json" },
});
const g54OldSessionRevoked = await api("/api/v1/admin/auth/me/", {
  headers: { cookie: g54ActiveAdminSession },
});
const g54ReloginAfterReset = await api(
  "/api/v1/admin/auth/login",
  jsonInit("POST", { email: "gate4admin@local.test", password: "Gate4AdminPass#2026!" }),
);
const g54AuditRes = await api("/api/v1/admin/audit-logs?action=STAFF_MFA_RESET&page=1&page_size=5", {
  headers: { cookie: phaseBCookies },
});
const g54AuditHasSecret = JSON.stringify(g54AuditRes.json || {}).includes(g54Secret);

const g54SeoAlertCreate = await api("/api/v1/admin/alerts/", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({
    ...baseJob,
    title: "Gate 4 SEO Override Job 2026",
    source_url: "https://recruitment.customs.gov.ng/gate4-seo-test",
    status: "APPROVED",
    seo_title: "Customs Gate 4 Custom SEO Title | RecruitmentAlert",
    seo_description: "Verified DB-first custom SEO description for Customs Gate 4 recruitment.",
  }),
});
const g54SeoEmDashBlk = await api("/api/v1/admin/alerts/", {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({
    ...baseJob,
    title: "Gate 4 SEO Em Dash Check",
    source_url: "https://recruitment.customs.gov.ng/gate4-seo-emdash",
    status: "PENDING",
    seo_title: "Invalid — Em Dash Title",
  }),
});
const g54SeoAlertId = Number(g54SeoAlertCreate.json?.alert?.id || 0);
const g54PublicJobRes = await api(`/api/v1/jobs/${g54SeoAlertId}`);
const g54SeoPatchRes = await api(`/api/v1/admin/alerts/${g54SeoAlertId}/`, {
  method: "PATCH",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
  body: JSON.stringify({
    seo_title: "Customs Gate 4 Updated SEO Title | RecruitmentAlert",
  }),
});
const g54PublicJobAfterPatch = await api(`/api/v1/jobs/${g54SeoAlertId}`);
const g54SiteConfigRes = await api("/api/v1/site-config");

check(
  "Phase 5 Gate 4: super_admin MFA reset enforces RBAC/step-up/session-revocation & DB-first job SEO overrides persist safely",
  g54MfaSetup.status === 200 &&
  g54MfaEnable.status === 200 &&
  g54AdminLoginChallenge.json?.mfa_required === true &&
  g54AdminVerify.status === 200 &&
  g54AdminResetBlockedByRole.status === 403 &&
  g54SelfResetBlocked.status === 400 &&
  g54SelfResetBlocked.json?.code === "SELF_ACTION_FORBIDDEN" &&
  g54NoStepUpBlocked.status === 403 &&
  g54NoStepUpBlocked.json?.code === "STEP_UP_REQUIRED" &&
  g54ResetOk.status === 200 &&
  g54ResetOk.json?.mfa_enabled === false &&
  g54OldSessionRevoked.status === 401 &&
  g54ReloginAfterReset.status === 200 &&
  !g54ReloginAfterReset.json?.mfa_required &&
  (g54AuditRes.json?.results || []).length >= 1 &&
  !g54AuditHasSecret &&
  g54SeoAlertCreate.status === 201 &&
  g54SeoAlertId > 0 &&
  g54SeoEmDashBlk.status === 400 &&
  g54PublicJobRes.status === 200 &&
  g54PublicJobRes.json?.seo_title === "Customs Gate 4 Custom SEO Title | RecruitmentAlert" &&
  g54PublicJobRes.json?.seo_description === "Verified DB-first custom SEO description for Customs Gate 4 recruitment." &&
  g54SeoPatchRes.status === 200 &&
  g54PublicJobAfterPatch.status === 200 &&
  g54PublicJobAfterPatch.json?.seo_title === "Customs Gate 4 Updated SEO Title | RecruitmentAlert" &&
  g54SiteConfigRes.status === 200 &&
  Boolean(g54SiteConfigRes.json?.site_chrome),
  `mfa=${g54MfaEnable.status} verify=${g54AdminVerify.status} roleBlk=${g54AdminResetBlockedByRole.status} self=${g54SelfResetBlocked.status} stepBlk=${g54NoStepUpBlocked.status} reset=${g54ResetOk.status} oldSess=${g54OldSessionRevoked.status} relogin=${g54ReloginAfterReset.status}/${g54ReloginAfterReset.json?.mfa_required} seoCreate=${g54SeoAlertCreate.status}:${g54SeoAlertId} emBlk=${g54SeoEmDashBlk.status} pub=${g54PublicJobRes.status}/${g54PublicJobRes.json?.seo_title} patch=${g54SeoPatchRes.status}/${g54PublicJobAfterPatch.json?.seo_title}`,
);

// 57. Phase 5 Gate 5: Active portal monitoring + SSRF-safe report-only link checker & scheduled tasks
const g55SsrfPortalIns = await db.execute({
  sql: "INSERT INTO portals (name, url, agency_id, is_active, status) VALUES ('Gate5 SSRF Portal', 'https://127.0.0.1/ssrf-portal', 1, 1, 'unknown')",
  args: [],
});
const g55SsrfPortalId = Number(g55SsrfPortalIns.lastInsertRowid);
const g55SsrfAlertIns = await db.execute({
  sql: "INSERT INTO alerts (title, source_url, agency_id, status, is_verified, trust_score) VALUES ('Gate5 Report-Only SSRF Alert', 'https://169.254.169.254/latest/meta-data', 1, 'APPROVED', 1, 95)",
  args: [],
});
const g55SsrfAlertId = Number(g55SsrfAlertIns.lastInsertRowid);

const g55CmPortalBatchBlk = await api("/api/v1/admin/portals/trigger-check-all", {
  method: "POST",
  headers: { cookie: cmCookies, "content-type": "application/json" },
  body: "{}",
});
const g55CmLinkBatchBlk = await api("/api/v1/admin/link-checks/run", {
  method: "POST",
  headers: { cookie: cmCookies, "content-type": "application/json" },
  body: "{}",
});
const g55PortalCheckRes = await api(`/api/v1/admin/portals/${g55SsrfPortalId}/trigger-check`, {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
});
const g55PortalHistRes = await api(`/api/v1/admin/portals/${g55SsrfPortalId}/history`, {
  headers: { cookie: phaseBCookies },
});
const g55AlertLinkRes = await api(`/api/v1/admin/alerts/${g55SsrfAlertId}/check-links`, {
  method: "POST",
  headers: { cookie: phaseBCookies, "content-type": "application/json" },
});
const g55AlertRowAfter = (
  await db.execute({
    sql: "SELECT status, is_verified FROM alerts WHERE id = ?",
    args: [g55SsrfAlertId],
  })
).rows[0];
const g55LinkReportRes = await api("/api/v1/admin/link-checks?status=broken", {
  headers: { cookie: cmCookies },
});
const g55SchedulesRes = await api("/api/v1/admin/ops/schedules", {
  headers: { cookie: phaseBCookies },
});
const g55SchedKeys = new Set(
  ((g55SchedulesRes.json?.schedules || []) as Array<{ taskKey?: string }>).map((s) => String(s.taskKey || "")),
);

await db.execute({ sql: "DELETE FROM portals WHERE id = ?", args: [g55SsrfPortalId] }).catch(() => {});
await db.execute({ sql: "DELETE FROM alerts WHERE id = ?", args: [g55SsrfAlertId] }).catch(() => {});

check(
  "Phase 5 Gate 5: portal health + SSRF-safe report-only link checks enforce RBAC, record snapshots, keep alerts APPROVED, and seed monitoring schedules",
  g55CmPortalBatchBlk.status === 403 &&
  g55CmLinkBatchBlk.status === 403 &&
  g55PortalCheckRes.status === 200 &&
  g55PortalCheckRes.json?.status === "maintenance" &&
  g55PortalHistRes.status === 200 &&
  Array.isArray(g55PortalHistRes.json) &&
  g55PortalHistRes.json.length >= 1 &&
  g55AlertLinkRes.status === 200 &&
  g55AlertLinkRes.json?.rows?.[0]?.status === "blocked_ssrf" &&
  String(g55AlertRowAfter?.status) === "APPROVED" &&
  Number(g55AlertRowAfter?.is_verified) === 1 &&
  g55LinkReportRes.status === 200 &&
  Number(g55LinkReportRes.json?.summary?.blocked_ssrf || 0) >= 2 &&
  g55SchedulesRes.status === 200 &&
  g55SchedKeys.has("portal-health-monitor") &&
  g55SchedKeys.has("official-link-check-sweep"),
  `cmBlk=${g55CmPortalBatchBlk.status}/${g55CmLinkBatchBlk.status} portalChk=${g55PortalCheckRes.status}:${g55PortalCheckRes.json?.status} hist=${g55PortalHistRes.status} alertLink=${g55AlertLinkRes.status}:${g55AlertLinkRes.json?.rows?.[0]?.status} alertStatus=${g55AlertRowAfter?.status} rep=${g55LinkReportRes.status}:ssrf=${g55LinkReportRes.json?.summary?.blocked_ssrf} sched=${g55SchedKeys.has("portal-health-monitor")}/${g55SchedKeys.has("official-link-check-sweep")}`,
);

// Site audit contract & security fixes
const inactiveAgencyRes = await api(
  "/api/v1/admin/agencies",
  {
    method: "POST",
    headers: { cookie: phaseBCookies, "content-type": "application/json" },
    body: JSON.stringify({
      name: "Inactive Smoke Agency",
      acronym: "ISA",
      slug: "inactive-smoke-agency",
      is_active: false,
    }),
  },
);
const inactiveAgencyId = Number(inactiveAgencyRes.json?.id || 0);
const inactiveAgencyRow = (
  await db.execute({ sql: "SELECT is_active FROM agencies WHERE id = ?", args: [inactiveAgencyId] })
).rows[0];

const auditDelUserReg = await api("/api/auth/register/", jsonInit("POST", {
  name: "Audit Delete User",
  email: "auditdel@local.test",
  password: "AuditDeletePass123",
}));
const auditDelUserId = Number(auditDelUserReg.json?.user?.id || 0);
await db.execute({
  sql: "UPDATE web_users SET auth_provider = 'google' WHERE user_id = ?",
  args: [auditDelUserId],
});
const adminUsersGoogle = await api(
  "/api/v1/admin/users/?search=auditdel@local.test",
  { headers: { cookie: phaseBCookies } },
);
const googleRow = (adminUsersGoogle.json?.results || []).find((u: any) => Number(u.raw_id) === auditDelUserId);
const delMeRes = await api("/api/auth/me/", {
  method: "DELETE",
  headers: { authorization: `Bearer ${auditDelUserReg.json?.access || ""}` },
});
const delMeSetCookies =
  typeof delMeRes.headers.getSetCookie === "function"
    ? delMeRes.headers.getSetCookie().join("; ")
    : delMeRes.headers.get("set-cookie") || "";
const remainingSessionsRow = (
  await db.execute({
    sql: "SELECT COUNT(*) AS cnt FROM auth_sessions WHERE user_id = ?",
    args: [auditDelUserId],
  })
).rows[0];

const beforeSitemapXml = await (await handleSitemapRequest()).text();
const tarabaBefore = beforeSitemapXml.includes("/jobs-by-state/taraba");
const tarabaIns = await db.execute({
  sql: `INSERT INTO alerts (
          title, agency_id, status, trust_score, is_verified, source_url, location_state, location, closing_date
        ) VALUES ('Unverified Taraba Notice', 1, 'APPROVED', 40, 0, '', 'Taraba', 'Jalingo, Taraba', '2099-12-31')`,
  args: [],
});
const tarabaUnverifiedAlertId = Number(tarabaIns.lastInsertRowid || 0);
const sitemapXmlResult = await (await handleSitemapRequest()).text();

if (inactiveAgencyId > 0) {
  await db.execute({ sql: "DELETE FROM agencies WHERE id = ?", args: [inactiveAgencyId] }).catch(() => {});
}
if (tarabaUnverifiedAlertId > 0) {
  await db.execute({ sql: "DELETE FROM alerts WHERE id = ?", args: [tarabaUnverifiedAlertId] }).catch(() => {});
}

check(
  "Site audit fixes: inactive agency creation persists 0, Google provider exposed in admin users, DELETE /api/auth/me clears sessions + cookies, and sitemap skips unverified state hubs",
  inactiveAgencyRes.status === 201 &&
  inactiveAgencyRes.json?.isActive === false &&
  Number(inactiveAgencyRow?.is_active) === 0 &&
  auditDelUserReg.status === 201 &&
  adminUsersGoogle.status === 200 &&
  googleRow?.auth_provider === "google" &&
  googleRow?.platform === "Google" &&
  delMeRes.status === 200 &&
  Number(remainingSessionsRow?.cnt || 0) === 0 &&
  delMeSetCookies.includes("Max-Age=0") &&
  !tarabaBefore &&
  !sitemapXmlResult.includes("/jobs-by-state/taraba"),
  `agency=${inactiveAgencyRes.status}:${inactiveAgencyRow?.is_active} reg=${auditDelUserReg.status}:${auditDelUserId} admUsers=${adminUsersGoogle.status}:cnt=${adminUsersGoogle.json?.count} google=${googleRow?.auth_provider}/${googleRow?.platform} del=${delMeRes.status}:sess=${remainingSessionsRow?.cnt} taraba=${tarabaBefore}->${sitemapXmlResult.includes("/jobs-by-state/taraba")}`,
);

db.close();
staticServer.close();
try {
  const { client: serverClient } = await import(pathToFileURL(join(process.cwd(), "db/index.ts")).href);
  serverClient?.close?.();
} catch { /* best-effort */ }
await Promise.all([
  rm(DB_PATH, { force: true }).catch(() => {}),
  rm(`${DB_PATH}-wal`, { force: true }).catch(() => {}),
  rm(`${DB_PATH}-shm`, { force: true }).catch(() => {}),
]);
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} smoke checks passed`);
process.exit(failed.length ? 1 : 0);
