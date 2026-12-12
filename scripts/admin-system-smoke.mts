// Local smoke tests for the RecruitmentAlert Admin System.
// Runs the real API handler against a throwaway file database.
// Production Turso is never touched.
import { createClient } from "@libsql/client";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname } from "node:path";
import crypto from "node:crypto";

const DB_PATH = "/tmp/admin-system-smoke.db";
const ORIGIN = "http://127.0.0.1:8977";
const PUBLIC_DIR = join(process.cwd(), "public");

process.env.TURSO_DATABASE_URL = `file:${DB_PATH}`;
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
const seed = createClient({ url: `file:${DB_PATH}` });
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
          VALUES (?, ?, 'Officer', '28 December 2026', 'Old unstructured description text.', '2026-12-28', 'Degree', 'https://recruitment.customs.gov.ng/apply', 95, 'APPROVED', 1, 1, 1)`,
    args: [id, `Existing Alert ${id}`],
  });
}
seed.close();

const { handleApiRequest } = await import(join(process.cwd(), "server/api.ts"));

async function api(path: string, init: RequestInit = {}) {
  const res = await handleApiRequest(new Request(`${ORIGIN}${path}`, init));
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

const db = createClient({ url: `file:${DB_PATH}` });
const count = async (sql: string) => Number((await db.execute(sql)).rows[0].c);
const logoCount = await count("SELECT COUNT(*) AS c FROM media_assets WHERE kind='logo'");
const jobCoverCount = await count("SELECT COUNT(*) AS c FROM media_assets WHERE kind='job-cover'");
const blogCoverCount = await count("SELECT COUNT(*) AS c FROM media_assets WHERE kind='blog-cover'");
const blogCount = await count("SELECT COUNT(*) AS c FROM blog_posts");
check("migration stored agency logos in DB", logoCount >= 50, `${logoCount} logos`);
check("migration stored job covers in DB", jobCoverCount === 7, `${jobCoverCount} job covers`);
check("migration stored blog covers in DB", blogCoverCount === 9, `${blogCoverCount} blog covers`);
check("migration seeded static blog articles in DB (prod DB rows preserved)", blogCount === 7, `${blogCount} articles seeded from static list`);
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
const png1x1 = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=";
const created = await api("/api/v1/admin/alerts/", jsonInit("POST", { ...baseJob, source_url: "https://recruitment.customs.gov.ng/apply", cover_data_url: png1x1 }, token));
check("create job on registered domain accepted", created.status === 200 || created.status === 201, `status ${created.status}`);
const newId = created.json?.alert?.id;
check("cover upload stored + URL returned", String(created.json?.alert?.cover_image || "").includes("/api/v1/media/job-cover/"), created.json?.alert?.cover_image || "none");

// 7. Publish with Telegram dry-run (no channel spam).
const publish = await api(`/api/v1/admin/alerts/${newId}/publish/`, jsonInit("POST", { broadcast: true, dry_run: true }, token));
check("publish succeeds", publish.status === 200, `status ${publish.status}: ${publish.json?.detail || publish.json?.error || ""}`);
check("telegram dry-run, no send", publish.json?.telegram?.dryRun === true && publish.json?.telegram?.sent === false, publish.json?.telegram?.detail || "");
check("publish URL is our job page", String(publish.json?.url || "").includes("/jobs/"), publish.json?.url || "");

// 8. Published job appears in public list + detail with cover + trust label.
const list2 = await api("/api/v1/jobs/");
const found = (list2.json?.results || []).find((j: any) => j.title === baseJob.title);
check("published job in public list", Boolean(found), found ? `ref ${found.ref}, status ${found.status}` : "not found");
check("trust 95 labelled verified", found?.status === "verified" || found?.is_verified === true, `status=${found?.status} is_verified=${found?.is_verified}`);
const detail = await api(`/api/v1/jobs/${found?.ref}/`);
check("job detail has DB cover + structured description",
  String(detail.json?.cover_image || "").includes("/api/v1/media/") && String(detail.json?.description || "").includes("## Who can apply"),
  `cover=${detail.json?.cover_image}`);

// 9. Trust 70 = Likely official, not Verified.
const likely = await api("/api/v1/admin/alerts/", jsonInit("POST", { ...baseJob, title: "Likely Official Test Recruitment 2026", trust_score: 70, status: "APPROVED", source_url: "https://recruitment.customs.gov.ng/apply2" }, token));
const list3 = await api("/api/v1/jobs/");
const likelyFound = (list3.json?.results || []).find((j: any) => j.title.includes("Likely Official Test"));
check("trust 70 not labelled verified", Boolean(likelyFound) && likelyFound.is_verified !== true && likelyFound.status !== "verified",
  `status=${likelyFound?.status} is_verified=${likelyFound?.is_verified}`);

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

db.close();
staticServer.close();
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} smoke checks passed`);
process.exit(failed.length ? 1 : 0);
