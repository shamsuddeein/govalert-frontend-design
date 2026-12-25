import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from "vitest";
import { createClient } from "@libsql/client";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { rm } from "node:fs/promises";
import crypto from "node:crypto";

const DB_PATH = join(tmpdir(), `api-perf-behavior-${process.pid}-${Date.now()}.db`);
const DB_URL = `file:${DB_PATH.replace(/\\/g, "/")}`;
const ORIGIN = "https://www.recruitmentalert.com.ng";
const TEST_JWT_SECRET = "perf-behavior-test-jwt-secret-min-32-chars-1234";
const TEST_CRON_SECRET = "perf-behavior-cron-secret-min-16-chars";

const PNG_1X1_B64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const PNG_1X1_DATA_URL = `data:image/png;base64,${PNG_1X1_B64}`;

type ApiMod = typeof import("./api");
type CacheMod = typeof import("./read-cache");
type SeoMod = typeof import("./seo-cover-service");
type CacheTagsMod = typeof import("./cache-tags");
type DbMod = typeof import("../db/index");

let handleApiRequest!: ApiMod["handleApiRequest"];
let clearAllReadCaches!: CacheMod["clearAllReadCaches"];
let getReadCacheStats!: CacheMod["getReadCacheStats"];
let invalidateSeoConfigCache!: SeoMod["invalidateSeoConfigCache"];
let setCacheTagPurgeForTests!: CacheTagsMod["setCacheTagPurgeForTests"];
let dbClient!: DbMod["client"];

function signAccessJwt(opts: {
  userId: number;
  email: string;
  username: string;
  isStaff?: boolean;
  isSuperuser?: boolean;
  ver?: number;
  aud: "public" | "admin";
  fam: string;
}): string {
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    userId: opts.userId,
    email: opts.email,
    username: opts.username,
    isStaff: opts.aud === "admin" && Boolean(opts.isStaff),
    isSuperuser: opts.aud === "admin" && Boolean(opts.isSuperuser),
    ver: opts.ver ?? 0,
    aud: opts.aud,
    fam: opts.fam,
    jti: crypto.randomBytes(8).toString("hex"),
    iat: now,
    exp: now + 3600,
    type: "access",
  };
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto
    .createHmac("sha256", TEST_JWT_SECRET)
    .update(`${header}.${body}`)
    .digest("base64url");
  return `${header}.${body}.${sig}`;
}

async function apiReq(path: string, init: RequestInit = {}) {
  const res = await handleApiRequest(new Request(`${ORIGIN}${path}`, init));
  if (!res) return { status: 404, json: null as any, headers: new Headers() };
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, json, headers: res.headers };
}

async function insertActiveSession(userId: number, familyId: string, opts?: { revoked?: boolean; expired?: boolean }) {
  const now = new Date().toISOString();
  const expiresAt = opts?.expired
    ? new Date(Date.now() - 60_000).toISOString()
    : new Date(Date.now() + 86_400_000).toISOString();
  await dbClient.execute({
    sql: `INSERT INTO auth_sessions (user_id, family_id, token_hash, user_agent, ip_address, expires_at, revoked_at, created_at, last_used_at)
          VALUES (?, ?, ?, 'vitest', '127.0.0.1', ?, ?, ?, ?)`,
    args: [
      userId,
      familyId,
      crypto.randomBytes(16).toString("hex"),
      expiresAt,
      opts?.revoked ? now : null,
      now,
      now,
    ],
  });
}

describe("API speed optimization runtime behavior & security guarantees", () => {
  beforeAll(async () => {
    await Promise.all([
      rm(DB_PATH, { force: true }).catch(() => {}),
      rm(`${DB_PATH}-wal`, { force: true }).catch(() => {}),
      rm(`${DB_PATH}-shm`, { force: true }).catch(() => {}),
    ]);

    const seed = createClient({ url: DB_URL });
    await seed.executeMultiple(`
      CREATE TABLE agencies (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, acronym TEXT NOT NULL, official_domains TEXT, logo_url TEXT, category TEXT NOT NULL DEFAULT 'OTHER', is_active INTEGER NOT NULL DEFAULT 1, description TEXT, subscriber_count INTEGER NOT NULL DEFAULT 0, total_alerts_sent INTEGER NOT NULL DEFAULT 0, created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP, slug TEXT NOT NULL UNIQUE, avg_confidence_score INTEGER NOT NULL DEFAULT 90, false_positives INTEGER NOT NULL DEFAULT 0, scam_domains_blocked INTEGER NOT NULL DEFAULT 0, vetted_score INTEGER NOT NULL DEFAULT 100);
      CREATE TABLE portals (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, url TEXT NOT NULL, scrape_method TEXT NOT NULL DEFAULT 'REQUESTS', check_interval_minutes INTEGER NOT NULL DEFAULT 30, is_active INTEGER NOT NULL DEFAULT 1, status TEXT NOT NULL DEFAULT 'unknown', last_checked_at TEXT, last_successful_check_at TEXT, last_change_detected_at TEXT, consecutive_failures INTEGER NOT NULL DEFAULT 0, uptime_percentage REAL NOT NULL DEFAULT 0, notes TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP, agency_id INTEGER, confidence INTEGER, country TEXT DEFAULT 'NG', health_status TEXT DEFAULT 'UNKNOWN', poll_interval INTEGER, priority TEXT NOT NULL DEFAULT 'MEDIUM', response_time_ms INTEGER NOT NULL DEFAULT 0, tags TEXT, location_state TEXT DEFAULT 'Federal');
      CREATE TABLE alerts (id INTEGER PRIMARY KEY AUTOINCREMENT, event_type TEXT NOT NULL DEFAULT 'RECRUITMENT_OPEN', title TEXT NOT NULL, positions TEXT, deadline TEXT, location_state TEXT, location TEXT, description TEXT, closing_date TEXT, requirements TEXT, source_url TEXT NOT NULL, content_excerpt TEXT, trust_score INTEGER NOT NULL DEFAULT 50, ai_classification TEXT NOT NULL DEFAULT 'UNCERTAIN', ai_confidence REAL NOT NULL DEFAULT 0, ai_red_flags TEXT, status TEXT NOT NULL DEFAULT 'APPROVED', is_verified INTEGER NOT NULL DEFAULT 1, verified_at TEXT, admin_notes TEXT, recipients_count INTEGER NOT NULL DEFAULT 0, sent_at TEXT, report_count INTEGER NOT NULL DEFAULT 0, created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP, agency_id INTEGER, portal_id INTEGER, verified_by_id INTEGER, recruitment_event_id INTEGER, trust_score_overridden_at TEXT, trust_score_overridden_by_id INTEGER, decision_source TEXT DEFAULT 'AI_ASSISTED', trust_category TEXT, apply_url TEXT, original_published_date TEXT, last_checked_at TEXT, positions_summary TEXT, application_tracks_json TEXT, intro TEXT, cover_image_url TEXT);
      CREATE TABLE blog_posts (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, slug TEXT NOT NULL UNIQUE, excerpt TEXT, category TEXT DEFAULT 'Verification Guide', author TEXT DEFAULT 'Editorial', read_time TEXT DEFAULT '4 min read', is_published INTEGER NOT NULL DEFAULT 1, created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP, body TEXT, meta_description TEXT, published_date TEXT, reading_time INTEGER DEFAULT 4, content TEXT);
      CREATE TABLE institutions (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, abbreviation TEXT, slug TEXT NOT NULL UNIQUE, category TEXT NOT NULL, category_order INTEGER NOT NULL, ownership TEXT, institution_type TEXT, state TEXT, lga TEXT, city TEXT, official_website TEXT, recruitment_url TEXT, recruitment_status TEXT NOT NULL DEFAULT 'unknown', source_url TEXT NOT NULL, source_name TEXT, last_checked_at TEXT, agency_slug TEXT, logo_url TEXT, review_status TEXT NOT NULL DEFAULT 'approved', quality_score INTEGER NOT NULL DEFAULT 85, accreditation_notes TEXT, is_published INTEGER NOT NULL DEFAULT 1, created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP);
      CREATE TABLE auth_user (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL UNIQUE, email TEXT NOT NULL UNIQUE, password TEXT NOT NULL, is_active INTEGER NOT NULL DEFAULT 1, is_staff INTEGER NOT NULL DEFAULT 0, is_superuser INTEGER NOT NULL DEFAULT 0, first_name TEXT DEFAULT '', last_name TEXT DEFAULT '', last_login TEXT, date_joined TEXT DEFAULT CURRENT_TIMESTAMP);
      CREATE TABLE web_users (id INTEGER PRIMARY KEY AUTOINCREMENT, phone TEXT DEFAULT '', categories_of_interest TEXT DEFAULT '[]', created_at TEXT, updated_at TEXT, user_id INTEGER, auth_provider TEXT DEFAULT 'email', google_sub TEXT DEFAULT '');
      CREATE TABLE keyword_subscriptions (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL, query_text TEXT NOT NULL, is_active INTEGER NOT NULL DEFAULT 1, created_at TEXT DEFAULT CURRENT_TIMESTAMP, last_matched_at TEXT);
      CREATE TABLE audit_logs (id INTEGER PRIMARY KEY AUTOINCREMENT, action TEXT NOT NULL, details TEXT, actor TEXT DEFAULT 'System', ip_address TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
    `);

    await seed.execute({
      sql: "INSERT INTO agencies (id, name, acronym, slug, official_domains, category) VALUES (1, 'Central Bank of Nigeria', 'CBN', 'cbn', '[\"cbn.gov.ng\"]', 'Finance'), (2, 'INEC Nigeria', 'INEC', 'inec', '[\"inecnigeria.org\"]', 'Electoral')",
      args: [],
    });
    await seed.execute(
      "INSERT INTO portals (id, name, url, agency_id, is_active, status) VALUES (1, 'CBN Careers', 'https://www.cbn.gov.ng/careers', 1, 1, 'online')",
    );
    const { applySqlMigrations } = await import("./schema-migrations");
    await applySqlMigrations(seed);

    await seed.execute(
      `INSERT INTO alerts (id, title, source_url, trust_score, status, is_verified, verified_at, agency_id, portal_id, event_type, closing_date, original_published_date, description)
       VALUES (1, 'CBN Graduate Program 2027', 'https://www.cbn.gov.ng/careers/grad', 95, 'APPROVED', 1, '2026-12-01T00:00:00Z', 1, 1, 'RECRUITMENT_OPEN', '2027-06-01', '2026-12-01', 'Verified public job.'),
              (2, 'CBN Pending Internal Draft', 'https://www.cbn.gov.ng/careers/draft', 90, 'PENDING', 0, NULL, 1, 1, 'RECRUITMENT_OPEN', '2027-07-01', '2026-12-10', 'Draft only.')`,
    );
    await seed.execute(
      `INSERT INTO blog_posts (id, title, slug, excerpt, content, is_published, workflow_status)
       VALUES (1, 'Published Verification Guide', 'published-guide', 'Summary text', 'Full body content here', 1, 'published'),
              (2, 'Draft Unpublished Guide', 'draft-guide', 'Draft summary', 'Secret draft body', 0, 'draft')`,
    );
    await seed.execute(
      `INSERT INTO institutions (id, name, abbreviation, slug, category, category_order, state, official_website, source_url, review_status, is_published)
       VALUES (1, 'University of Lagos', 'UNILAG', 'unilag', 'Federal Universities', 1, 'Lagos', 'https://unilag.edu.ng', 'https://nuc.edu.ng', 'approved', 1)`,
    );
    await seed.execute(
      `INSERT INTO auth_user (id, username, email, password, is_active, is_staff, is_superuser, first_name, last_name)
       VALUES (1, 'super', 'super@test.local', 'hash', 1, 1, 1, 'Super', 'User'),
              (2, 'editor', 'editor@test.local', 'hash', 1, 1, 0, 'Ed', 'User'),
              (3, 'nostaffrole', 'nostaffrole@test.local', 'hash', 1, 1, 0, 'ReadOnly', 'Staff'),
              (4, 'webuser', 'web@test.local', 'hash', 1, 0, 0, 'Web', 'Member'),
              (5, 'inactiveuser', 'inactive@test.local', 'hash', 0, 0, 0, 'Off', 'Member')`,
    );
    await seed.execute(
      "INSERT INTO staff_roles (user_id, role, assigned_by) VALUES (2, 'editor', 1)",
    );
    await seed.execute(
      `INSERT INTO agency_status_hubs (agency_id, agency_slug, checked_date, checked_label, headline, summary, related_slugs_json, is_active)
       VALUES (1, 'cbn', '2026-12-25', 'Checked today', 'CBN Hub Live', 'Official CBN status', '["inec"]', 1),
              (2, 'inec', '2026-12-25', 'Checked today', 'INEC Hub Live', 'Official INEC status', '["cbn"]', 1)`,
    );
    await seed.execute(
      `INSERT INTO cms_pages (page_key, page_type, route_path, nav_label, headline, content_json, is_active)
       VALUES ('about', 'static', '/about', 'About', 'Custom DB About Headline', '{}', 1),
              ('site_chrome', 'chrome', '/', 'Chrome', 'Chrome', '{"announcement":{"enabled":true,"text":"DB Banner Live","href":"/jobs"}}', 1)`,
    );
    await seed.close();

    vi.stubEnv("TURSO_DATABASE_URL", DB_URL);
    vi.stubEnv("JWT_SECRET", TEST_JWT_SECRET);
    vi.stubEnv("CRON_SECRET", TEST_CRON_SECRET);
    vi.resetModules();

    const dbMod = await import("../db/index");
    const apiMod = await import("./api");
    const cacheMod = await import("./read-cache");
    const seoMod = await import("./seo-cover-service");
    const cacheTagsMod = await import("./cache-tags");
    dbClient = dbMod.client;
    handleApiRequest = apiMod.handleApiRequest;
    clearAllReadCaches = cacheMod.clearAllReadCaches;
    getReadCacheStats = cacheMod.getReadCacheStats;
    invalidateSeoConfigCache = seoMod.invalidateSeoConfigCache;
    setCacheTagPurgeForTests = cacheTagsMod.setCacheTagPurgeForTests;
    await dbClient.execute("PRAGMA busy_timeout = 10000").catch(() => {});
    // Warm up one-time cold-start schema/migration checks sequentially before tests start
    const contentSysMod = await import("./content-system");
    await contentSysMod.ensureContentMigrated();
    await apiReq("/api/v1/jobs");
    // Disable heavy background backup snapshot task in cron unit test to avoid SQLite file lock noise
    await dbClient.execute("UPDATE scheduled_tasks SET enabled = 0 WHERE task_key = 'backup_snapshot_record'").catch(() => {});
  }, 30_000);

  afterAll(async () => {
    vi.unstubAllEnvs();
    try {
      dbClient?.close?.();
    } catch {
      // ignore
    }
    await Promise.all([
      rm(DB_PATH, { force: true }).catch(() => {}),
      rm(`${DB_PATH}-wal`, { force: true }).catch(() => {}),
      rm(`${DB_PATH}-shm`, { force: true }).catch(() => {}),
    ]);
  });

  beforeEach(() => {
    vi.restoreAllMocks();
    clearAllReadCaches();
    invalidateSeoConfigCache?.(dbClient);
    setCacheTagPurgeForTests?.(null);
  });

  it("invalidates broad public read caches on successful GET /api/v1/internal/cron/tick", async () => {
    const preJobs = await apiReq("/api/v1/jobs");
    const preBlog = await apiReq("/api/v1/blog");
    expect(preJobs.status).toBe(200);
    expect(preJobs.json.count).toBe(1);
    expect(preBlog.json.count).toBe(1);

    // Simulate scheduled DB mutations happening directly without admin API call
    await dbClient.execute("UPDATE alerts SET status = 'APPROVED', is_verified = 1, verified_at = '2026-12-25T00:00:00Z' WHERE id = 2");
    await dbClient.execute("UPDATE blog_posts SET is_published = 1, workflow_status = 'published' WHERE id = 2");
    try {
      // While cached, reads still reflect pre-cron state
      const cachedJobs = await apiReq("/api/v1/jobs");
      expect(cachedJobs.json.count).toBe(1);

      // Unauthorized GET cron tick must return 401 WITHOUT invalidating cache
      const unauthCron = await apiReq("/api/v1/internal/cron/tick", { method: "GET" });
      expect(unauthCron.status).toBe(401);
      expect((await apiReq("/api/v1/jobs")).json.count).toBe(1);

      // Daily Vercel cron uses GET
      const cronRes = await apiReq("/api/v1/internal/cron/tick?max_jobs=1", {
        method: "GET",
        headers: { authorization: `Bearer ${TEST_CRON_SECRET}` },
      });
      expect(cronRes.status).toBe(200);

      // Immediately after GET cron tick, caches must reflect newly published rows
      const postJobs = await apiReq("/api/v1/jobs");
      const postBlog = await apiReq("/api/v1/blog");
      expect(postJobs.json.count).toBe(2);
      expect(postBlog.json.count).toBe(2);

      // Authorized cron partial failure (500 inside batch) STILL invalidates in finally
      const origExec = dbClient.execute.bind(dbClient);
      vi.spyOn(dbClient, "execute").mockImplementation((async (stmt: any) => {
        const sql = typeof stmt === "string" ? stmt : String(stmt?.sql || "");
        if (sql.includes("FROM scheduled_tasks")) {
          throw new Error("Simulated worker partial failure");
        }
        return origExec(stmt);
      }) as any);
      await dbClient.execute("UPDATE alerts SET status = 'PENDING', is_verified = 0, verified_at = NULL WHERE id = 2");
      expect((await apiReq("/api/v1/jobs")).json.count).toBe(2); // still cached

      const failedCron = await apiReq("/api/v1/internal/cron/tick?max_jobs=1", {
        method: "GET",
        headers: { authorization: `Bearer ${TEST_CRON_SECRET}` },
      });
      expect(failedCron.status).toBe(500);
      vi.restoreAllMocks();
      expect((await apiReq("/api/v1/jobs")).json.count).toBe(1);
    } finally {
      vi.restoreAllMocks();
      await dbClient.execute("UPDATE alerts SET status = 'PENDING', is_verified = 0, verified_at = NULL WHERE id = 2");
      await dbClient.execute("UPDATE blog_posts SET is_published = 0, workflow_status = 'draft' WHERE id = 2");
    }
  });

  it("never caches transient Turso/DB errors on CMS or Agency endpoints and recovers cleanly on retry", async () => {
    const origExecute = dbClient.execute.bind(dbClient);
    let failCms = true;
    let failAgencyHub = true;

    vi.spyOn(dbClient, "execute").mockImplementation((async (stmt: any) => {
      const sql = typeof stmt === "string" ? stmt : String(stmt?.sql || "");
      if (failCms && sql.includes("FROM cms_pages")) {
        throw new Error("Simulated Turso CMS timeout");
      }
      if (failAgencyHub && sql.includes("FROM agency_status_hubs")) {
        throw new Error("Simulated Turso AgencyHub timeout");
      }
      return origExecute(stmt);
    }) as any);

    // Degraded responses on transient errors must succeed via fallback without caching OR CDN caching
    const cmsErr = await apiReq("/api/v1/cms/about");
    const cmsListErr = await apiReq("/api/v1/cms");
    const siteCfgErr = await apiReq("/api/v1/site-config");
    const agencyErr = await apiReq("/api/v1/agencies/cbn");
    for (const resp of [cmsErr, cmsListErr, siteCfgErr, agencyErr]) {
      expect(resp.status).toBe(200);
      expect(resp.headers.get("cache-control")).toBe("private, no-store");
      expect(resp.headers.get("cdn-cache-control")).toBe("no-store");
      expect(resp.headers.get("vercel-cdn-cache-control")).toBe("no-store");
    }
    expect(cmsErr.json.headline).not.toBe("Custom DB About Headline");
    expect(agencyErr.json.status_hub).toBeNull();

    // Recover DB and retry IMMEDIATELY (must not be poisoned in origin OR edge!)
    failCms = false;
    failAgencyHub = false;

    const cmsOk = await apiReq("/api/v1/cms/about");
    const cmsListOk = await apiReq("/api/v1/cms");
    const siteCfgOk = await apiReq("/api/v1/site-config");
    const agencyOk = await apiReq("/api/v1/agencies/cbn");
    expect(cmsOk.json.headline).toBe("Custom DB About Headline");
    expect(cmsListOk.headers.get("cdn-cache-control")).toContain("s-maxage=900");
    expect(cmsOk.headers.get("cdn-cache-control")).toContain("s-maxage=900");
    expect(siteCfgOk.json.site_chrome?.announcement?.text).toBe("DB Banner Live");
    expect(siteCfgOk.headers.get("cdn-cache-control")).toContain("s-maxage=900");
    expect(agencyOk.json.status_hub?.headline).toBe("CBN Hub Live");
    expect(agencyOk.json.related_status_links?.map((l: any) => l.slug)).toContain("inec");
    expect(agencyOk.headers.get("cdn-cache-control")).toContain("s-maxage=900");
  });

  it("normalizes /api/v1/taxonomies cache keys, prevents collisions, and refuses caching empty/junk filters", async () => {
    await dbClient.execute(
      `INSERT OR IGNORE INTO taxonomies (taxonomy_type, name, slug, parent_slug, is_active, sort_order)
       VALUES ('state', 'Lagos', 'lagos', NULL, 1, 1),
              ('lga', 'Ikeja', 'ikeja', 'lagos', 1, 1)`,
    );

    const beforeCount = getReadCacheStats().entryCount;

    // Unsafe parent_slug with ':' bypasses cache and returns empty + no-store CDN headers
    const unsafeRes = await apiReq("/api/v1/taxonomies?type=STATE&parent_slug=lagos:bad");
    expect(unsafeRes.status).toBe(200);
    expect(unsafeRes.json.count).toBe(0);
    expect(unsafeRes.headers.get("cache-control")).toBe("private, no-store");
    expect(unsafeRes.headers.get("cdn-cache-control")).toBe("no-store");
    expect(unsafeRes.headers.get("vercel-cdn-cache-control")).toBe("no-store");
    expect(getReadCacheStats().entryCount).toBe(beforeCount);

    // Valid slug returning empty rows must not consume cache entries OR get edge cached
    const emptyValid = await apiReq("/api/v1/taxonomies?type=lga&parent_slug=nonexistent-state");
    expect(emptyValid.status).toBe(200);
    expect(emptyValid.json.count).toBe(0);
    expect(emptyValid.headers.get("cache-control")).toBe("private, no-store");
    expect(emptyValid.headers.get("cdn-cache-control")).toBe("no-store");
    expect(emptyValid.headers.get("vercel-cdn-cache-control")).toBe("no-store");
    expect(getReadCacheStats().entryCount).toBe(beforeCount);

    // Valid non-empty uppercase type normalizes cleanly, caches 1 slot, and emits public CDN headers
    const validRes = await apiReq("/api/v1/taxonomies?type=LGA&parent_slug=LAGOS");
    expect(validRes.status).toBe(200);
    expect(validRes.json.count).toBeGreaterThanOrEqual(1);
    expect(validRes.headers.get("cdn-cache-control")).toContain("s-maxage=900");
    expect(getReadCacheStats().entryCount).toBe(beforeCount + 1);
  });

  it("invalidates institutions cache on admin media write and avoids web_users creation on 404 saved-job", async () => {
    const adminFam = "admin-media-fam";
    await insertActiveSession(1, adminFam);
    const adminJwt = signAccessJwt({
      userId: 1,
      email: "super@test.local",
      username: "super",
      isStaff: true,
      isSuperuser: true,
      aud: "admin",
      fam: adminFam,
    });

    const inst1 = await apiReq("/api/v1/institutions?page=1&page_size=50");
    expect(inst1.status).toBe(200);
    expect(inst1.json.total).toBe(1);

    await dbClient.execute(
      `INSERT INTO institutions (id, name, abbreviation, slug, category, category_order, state, official_website, source_url, review_status, is_published)
       VALUES (2, 'Ahmadu Bello University', 'ABU', 'abu', 'Federal Universities', 1, 'Kaduna', 'https://abu.edu.ng', 'https://nuc.edu.ng', 'approved', 1)`,
    );
    // Cache hit before media mutation
    expect((await apiReq("/api/v1/institutions?page=1&page_size=50")).json.total).toBe(1);

    // Upload media asset via admin media API -> must clear "institutions:" cache too
    const mediaUpload = await apiReq("/api/v1/admin/media", {
      method: "POST",
      headers: {
        authorization: `Bearer ${adminJwt}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        kind: "logo",
        owner_key: "abu-logo-test",
        data_url: PNG_1X1_DATA_URL,
      }),
    });
    expect(mediaUpload.status).toBe(201);

    const inst2 = await apiReq("/api/v1/institutions?page=1&page_size=50");
    expect(inst2.json.total).toBe(2);

    // Saved-job 404 check: user 4 has no web_users row yet
    const webFam = "web-saved-fam";
    await insertActiveSession(4, webFam);
    const webJwt = signAccessJwt({
      userId: 4,
      email: "web@test.local",
      username: "webuser",
      aud: "public",
      fam: webFam,
    });

    const preWebCount = await dbClient.execute({
      sql: "SELECT COUNT(*) AS c FROM web_users WHERE user_id = 4",
      args: [],
    });
    expect(Number(preWebCount.rows[0].c)).toBe(0);

    const saveMissing = await apiReq("/api/v1/me/saved-jobs", {
      method: "POST",
      headers: {
        authorization: `Bearer ${webJwt}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ ref: "9999-GA" }),
    });
    expect(saveMissing.status).toBe(404);

    // Must still have ZERO web_users rows for user 4 after 404
    const after404Count = await dbClient.execute({
      sql: "SELECT COUNT(*) AS c FROM web_users WHERE user_id = 4",
      args: [],
    });
    expect(Number(after404Count.rows[0].c)).toBe(0);

    // Valid save creates web_users row cleanly and returns 201
    const saveValid = await apiReq("/api/v1/me/saved-jobs", {
      method: "POST",
      headers: {
        authorization: `Bearer ${webJwt}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ ref: "0001-GA" }),
    });
    expect(saveValid.status).toBe(201);
    const afterValidCount = await dbClient.execute({
      sql: "SELECT COUNT(*) AS c FROM web_users WHERE user_id = 4",
      args: [],
    });
    expect(Number(afterValidCount.rows[0].c)).toBe(1);
  });

  it("preserves full auth EXISTS/staff_roles semantics (inactive, token_version, revoked, expired, audience, role defaults)", async () => {
    // 1. Active web user succeeds
    await insertActiveSession(4, "auth-ok-fam");
    const webToken = signAccessJwt({ userId: 4, email: "web@test.local", username: "webuser", aud: "public", fam: "auth-ok-fam" });
    expect((await apiReq("/api/v1/auth/me", { headers: { authorization: `Bearer ${webToken}` } })).status).toBe(200);

    // 2. Inactive user fails closed
    await insertActiveSession(5, "auth-inact-fam");
    const inactToken = signAccessJwt({ userId: 5, email: "inactive@test.local", username: "inactiveuser", aud: "public", fam: "auth-inact-fam" });
    expect((await apiReq("/api/v1/auth/me", { headers: { authorization: `Bearer ${inactToken}` } })).status).toBe(401);

    // 3. Token version mismatch fails closed
    const badVerToken = signAccessJwt({ userId: 4, email: "web@test.local", username: "webuser", ver: 99, aud: "public", fam: "auth-ok-fam" });
    expect((await apiReq("/api/v1/auth/me", { headers: { authorization: `Bearer ${badVerToken}` } })).status).toBe(401);

    // 4. Revoked session fails closed
    await insertActiveSession(4, "auth-rev-fam", { revoked: true });
    const revToken = signAccessJwt({ userId: 4, email: "web@test.local", username: "webuser", aud: "public", fam: "auth-rev-fam" });
    expect((await apiReq("/api/v1/auth/me", { headers: { authorization: `Bearer ${revToken}` } })).status).toBe(401);

    // 5. Expired session fails closed
    await insertActiveSession(4, "auth-exp-fam", { expired: true });
    const expToken = signAccessJwt({ userId: 4, email: "web@test.local", username: "webuser", aud: "public", fam: "auth-exp-fam" });
    expect((await apiReq("/api/v1/auth/me", { headers: { authorization: `Bearer ${expToken}` } })).status).toBe(401);

    // 6. Wrong family_id fails closed
    const wrongFamToken = signAccessJwt({ userId: 4, email: "web@test.local", username: "webuser", aud: "public", fam: "nonexistent-fam" });
    expect((await apiReq("/api/v1/auth/me", { headers: { authorization: `Bearer ${wrongFamToken}` } })).status).toBe(401);

    // 7. Staff user rejected on public token audience; web user rejected on admin token audience
    await insertActiveSession(2, "staff-pub-fam");
    const staffAsPublic = signAccessJwt({ userId: 2, email: "editor@test.local", username: "editor", isStaff: true, aud: "public", fam: "staff-pub-fam" });
    expect((await apiReq("/api/v1/auth/me", { headers: { authorization: `Bearer ${staffAsPublic}` } })).status).toBe(401);

    const webAsAdmin = signAccessJwt({ userId: 4, email: "web@test.local", username: "webuser", isStaff: false, aud: "admin", fam: "auth-ok-fam" });
    expect((await apiReq("/api/v1/admin/auth/me", { headers: { authorization: `Bearer ${webAsAdmin}` } })).status).toBe(401);

    // 8. Role resolution parity: explicit 'editor', superuser -> 'super_admin', staff w/o row -> 'read_only'
    await insertActiveSession(1, "role-super-fam");
    await insertActiveSession(3, "role-ro-fam");
    const editorJwt = signAccessJwt({ userId: 2, email: "editor@test.local", username: "editor", isStaff: true, aud: "admin", fam: "staff-pub-fam" });
    const superJwt = signAccessJwt({ userId: 1, email: "super@test.local", username: "super", isStaff: true, isSuperuser: true, aud: "admin", fam: "role-super-fam" });
    const roJwt = signAccessJwt({ userId: 3, email: "nostaffrole@test.local", username: "nostaffrole", isStaff: true, isSuperuser: false, aud: "admin", fam: "role-ro-fam" });

    const edMe = await apiReq("/api/v1/admin/auth/me", { headers: { authorization: `Bearer ${editorJwt}` } });
    const supMe = await apiReq("/api/v1/admin/auth/me", { headers: { authorization: `Bearer ${superJwt}` } });
    const roMe = await apiReq("/api/v1/admin/auth/me", { headers: { authorization: `Bearer ${roJwt}` } });
    expect(edMe.status).toBe(200);
    expect(edMe.json.role).toBe("editor");
    expect(supMe.status).toBe(200);
    expect(supMe.json.role).toBe("super_admin");
    expect(roMe.status).toBe(200);
    expect(roMe.json.role).toBe("read_only");
  });

  it("bypasses cache for previews, avoids caching draft 404s, and varies anonymous site-config on Cookie/Authorization", async () => {
    await insertActiveSession(2, "prev-ed-fam");
    const editorJwt = signAccessJwt({ userId: 2, email: "editor@test.local", username: "editor", isStaff: true, aud: "admin", fam: "prev-ed-fam" });

    // Unauthenticated draft requests return 404 without poisoning cache
    expect((await apiReq("/api/v1/jobs/0002-GA")).status).toBe(404);
    expect((await apiReq("/api/v1/blog/draft-guide")).status).toBe(404);

    // Staff preview succeeds with no-store/private headers
    const jobPrev = await apiReq("/api/v1/jobs/0002-GA?preview=1", {
      headers: { authorization: `Bearer ${editorJwt}` },
    });
    const blogPrev = await apiReq("/api/v1/blog/draft-guide?preview=1", {
      headers: { authorization: `Bearer ${editorJwt}` },
    });
    expect(jobPrev.status).toBe(200);
    expect(jobPrev.json._draft_preview).toBe(true);
    expect(jobPrev.headers.get("cache-control")).toContain("no-store");
    expect(blogPrev.status).toBe(200);
    expect(blogPrev.json._draft_preview).toBe(true);
    expect(blogPrev.headers.get("cache-control")).toContain("no-store");

    // Public endpoints STILL return 404 after staff previews
    expect((await apiReq("/api/v1/jobs/0002-GA")).status).toBe(404);
    expect((await apiReq("/api/v1/blog/draft-guide")).status).toBe(404);

    // Site-config Vary header and staff private separation
    const anonCfg = await apiReq("/api/v1/site-config");
    const varyHeader = (anonCfg.headers.get("vary") || "").toLowerCase();
    expect(varyHeader).toContain("cookie");
    expect(varyHeader).toContain("authorization");
    expect(varyHeader).toContain("origin");
    expect("ops.media_library_beta" in (anonCfg.json.flags || {})).toBe(false);

    const staffCfg = await apiReq("/api/v1/site-config", {
      headers: { authorization: `Bearer ${editorJwt}` },
    });
    expect(staffCfg.headers.get("cache-control")).toContain("no-store");
    expect("ops.media_library_beta" in (staffCfg.json.flags || {})).toBe(true);
  });

  it("returns private/no-store CDN headers and skips cache on transient seo_config failure, then recovers custom verification codes", async () => {
    await dbClient.execute({
      sql: `INSERT OR REPLACE INTO seo_config (id, robots_txt, llms_txt, google_verification_code, bing_verification_code, updated_by)
            VALUES (1, 'User-agent: *\nAllow: /', '# RecruitmentAlert', ?, ?, 'Super')`,
      args: ["CustomGoogleTestCode123", "CustomBingTestCode456"],
    });
    clearAllReadCaches();
    invalidateSeoConfigCache(dbClient);

    const origExec = dbClient.execute.bind(dbClient);
    const spy = vi.spyOn(dbClient, "execute").mockImplementation((stmt: any, ...rest: any[]) => {
      const sql = typeof stmt === "string" ? stmt : String(stmt?.sql || "");
      if (sql.includes("FROM seo_config")) {
        return Promise.reject(new Error("Simulated transient Turso timeout on seo_config"));
      }
      return origExec(stmt, ...rest);
    });

    const degraded = await apiReq("/api/v1/site-config");
    expect(degraded.status).toBe(200);
    expect(degraded.headers.get("cache-control")).toBe("private, no-store");
    expect(degraded.headers.get("cdn-cache-control")).toBe("no-store");
    expect(degraded.headers.get("vercel-cdn-cache-control")).toBe("no-store");
    expect(degraded.json?.seo_verification?.google).not.toBe("CustomGoogleTestCode123");

    spy.mockRestore();

    const recoverySpy = vi.spyOn(dbClient, "execute");
    const recovered = await apiReq("/api/v1/site-config");
    expect(recovered.status).toBe(200);
    expect(recovered.json?.seo_verification?.google).toBe("CustomGoogleTestCode123");
    expect(recovered.json?.seo_verification?.bing).toBe("CustomBingTestCode456");
    expect(recovered.headers.get("cdn-cache-control") || "").toContain("s-maxage=900");
    // Proves degraded response did not enter site-config:public cache (recovery queried DB)
    expect(recoverySpy).toHaveBeenCalled();

    const callsAfterRecovery = recoverySpy.mock.calls.length;
    const warmHit = await apiReq("/api/v1/site-config");
    expect(warmHit.status).toBe(200);
    expect(warmHit.json?.seo_verification?.google).toBe("CustomGoogleTestCode123");
    // Proves healthy response DID enter site-config:public cache
    expect(recoverySpy.mock.calls.length).toBe(callsAfterRecovery);
    recoverySpy.mockRestore();
  });

  it("keeps missing seo_config table healthy/cacheable and sets explicit no-store headers on CMS and agency 404s", async () => {
    clearAllReadCaches();
    invalidateSeoConfigCache(dbClient);

    const origExec = dbClient.execute.bind(dbClient);
    const spy = vi.spyOn(dbClient, "execute").mockImplementation((stmt: any, ...rest: any[]) => {
      const sql = typeof stmt === "string" ? stmt : String(stmt?.sql || "");
      if (sql.includes("FROM seo_config")) {
        return Promise.reject(new Error("no such table: seo_config"));
      }
      return origExec(stmt, ...rest);
    });

    const missingTableRes = await apiReq("/api/v1/site-config");
    expect(missingTableRes.status).toBe(200);
    expect(missingTableRes.headers.get("cdn-cache-control") || "").toContain("s-maxage=900");
    spy.mockRestore();

    const agency404 = await apiReq("/api/v1/agencies/does-not-exist-agency");
    expect(agency404.status).toBe(404);
    expect(agency404.headers.get("cache-control")).toBe("private, no-store");
    expect(agency404.headers.get("cdn-cache-control")).toBe("no-store");
    expect(agency404.headers.get("vercel-cdn-cache-control")).toBe("no-store");

    const cms404 = await apiReq("/api/v1/cms/does_not_exist_cms");
    expect(cms404.status).toBe(404);
    expect(cms404.headers.get("cache-control")).toBe("private, no-store");
    expect(cms404.headers.get("cdn-cache-control")).toBe("no-store");
    expect(cms404.headers.get("vercel-cdn-cache-control")).toBe("no-store");
  });
  it("tags only public cacheable responses and purges CDN tags on admin/cron mutations", async () => {
    const purgeCalls: Array<{ tags: string[]; mode: string }> = [];
    setCacheTagPurgeForTests(async (tags, mode) => {
      purgeCalls.push({ tags: [...tags], mode });
    });

    try {
      const jobs = await apiReq("/api/v1/jobs");
      expect(jobs.status).toBe(200);
      expect(jobs.headers.get("vercel-cache-tag")).toContain("jobs-list");

      const agency = await apiReq("/api/v1/agencies/cbn");
      expect(agency.status).toBe(200);
      expect(agency.headers.get("vercel-cache-tag")).toContain("agency-cbn");

      const anonCfg = await apiReq("/api/v1/site-config");
      expect(anonCfg.status).toBe(200);
      expect(anonCfg.headers.get("vercel-cache-tag")).toContain("site-config");

      await insertActiveSession(1, "cache-tag-admin-fam");
      const adminJwt = signAccessJwt({
        userId: 1,
        email: "super@test.local",
        username: "super",
        isStaff: true,
        isSuperuser: true,
        aud: "admin",
        fam: "cache-tag-admin-fam",
      });
      const staffCfg = await apiReq("/api/v1/site-config", {
        headers: { authorization: `Bearer ${adminJwt}` },
      });
      expect(staffCfg.headers.get("cache-control")).toContain("no-store");
      expect(staffCfg.headers.has("vercel-cache-tag")).toBe(false);

      for (const path of [
        "/api/v1/agencies/does-not-exist-agency",
        "/api/v1/cms/does_not_exist_cms",
        "/api/v1/taxonomies?type=lga&parent_slug=lagos:bad",
        "/api/v1/jobs/0002-GA?preview=1",
      ]) {
        const res = await apiReq(path);
        expect(res.headers.has("vercel-cache-tag")).toBe(false);
      }

      // Unauthorized admin mutation and cron tick never purge.
      const unauthMedia = await apiReq("/api/v1/admin/media", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind: "logo", owner_key: "unauth-cache-tag", data_url: PNG_1X1_DATA_URL }),
      });
      expect(unauthMedia.status).toBeGreaterThanOrEqual(400);
      expect((await apiReq("/api/v1/internal/cron/tick")).status).toBe(401);
      expect(purgeCalls).toHaveLength(0);

      // Successful admin media mutation: one batched invalidate call.
      const mediaUpload = await apiReq("/api/v1/admin/media", {
        method: "POST",
        headers: {
          authorization: `Bearer ${adminJwt}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          kind: "logo",
          owner_key: "cache-tag-media-test",
          data_url: PNG_1X1_DATA_URL,
        }),
      });
      expect(mediaUpload.status).toBe(201);
      expect(purgeCalls).toHaveLength(1);
      expect(purgeCalls[0].mode).toBe("invalidate");
      expect(purgeCalls[0].tags).toEqual(
        expect.arrayContaining(["media", "jobs-list", "agencies-list", "blog-list", "institutions"]),
      );

      // Purge failure is best-effort and must not fail the saved mutation.
      setCacheTagPurgeForTests(async () => {
        throw new Error("simulated Vercel purge outage");
      });
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      const mediaUploadDuringPurgeOutage = await apiReq("/api/v1/admin/media", {
        method: "POST",
        headers: {
          authorization: `Bearer ${adminJwt}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          kind: "logo",
          owner_key: "cache-tag-media-outage-test",
          data_url: PNG_1X1_DATA_URL,
        }),
      });
      expect(mediaUploadDuringPurgeOutage.status).toBe(201);
      expect(warn).toHaveBeenCalled();
      warn.mockRestore();

      // DELETE content mutation uses foreground hard-delete purge.
      purgeCalls.length = 0;
      setCacheTagPurgeForTests(async (tags, mode) => {
        purgeCalls.push({ tags: [...tags], mode });
      });
      await dbClient.execute(
        `INSERT INTO blog_posts (id, title, slug, excerpt, content, is_published, workflow_status)
         VALUES (99, 'Cache Tag Delete Guide', 'cache-tag-delete-guide', 'Summary', 'Body', 1, 'published')`,
      );
      const deleted = await apiReq("/api/v1/admin/blog/99", {
        method: "DELETE",
        headers: { authorization: `Bearer ${adminJwt}` },
      });
      expect(deleted.status).toBeGreaterThanOrEqual(200);
      expect(deleted.status).toBeLessThan(300);
      // Split purge: entity tags hard-deleted (slug extracted from the
      // delete response), broad dependencies background-invalidated.
      expect(purgeCalls).toHaveLength(2);
      const blogDeleteCall = purgeCalls.find((call) => call.mode === "delete");
      const blogInvalidateCall = purgeCalls.find((call) => call.mode === "invalidate");
      expect(blogDeleteCall?.tags).toEqual([
        "blog-cache-tag-delete-guide",
        "page-blog-cache-tag-delete-guide",
      ]);
      expect(blogInvalidateCall?.tags).toEqual(
        expect.arrayContaining(["blog-list", "page-blog", "page-home", "sitemap"]),
      );
      expect(blogDeleteCall?.tags).not.toContain("blog-list");

      // Authorized cron tick: purge only via explicit content signal.
      // Whatever single job runs here, it must never purge all public
      // tags, never hard-delete broad tags, and never leak the signal.
      purgeCalls.length = 0;
      const cronRes = await apiReq("/api/v1/internal/cron/tick?max_jobs=1", {
        method: "GET",
        headers: { authorization: `Bearer ${TEST_CRON_SECRET}` },
      });
      expect(cronRes.status).toBe(200);
      expect(cronRes.headers.has("x-internal-cache-purge-plan")).toBe(false);
      for (const call of purgeCalls) {
        expect(call.tags).not.toEqual(
          expect.arrayContaining(["site-config", "taxonomies", "institutions", "cms"]),
        );
        if (call.mode === "delete") {
          expect(call.tags).not.toContain("jobs-list");
          expect(call.tags).not.toContain("blog-list");
          expect(call.tags).not.toContain("sitemap");
        }
      }

      // Worker run with a real auto-expire: entity hard-delete +
      // broad invalidate, signal header stripped from the response.
      await dbClient.execute(
        `INSERT INTO alerts (id, title, source_url, trust_score, status, is_verified, verified_at, agency_id, portal_id, event_type, closing_date, original_published_date, description)
         VALUES (98, 'Expired Cache Tag Job', 'https://www.cbn.gov.ng/careers/expired', 95, 'APPROVED', 1, '2026-12-01T00:00:00Z', 1, 1, 'RECRUITMENT_OPEN', '2020-01-01', '2019-12-01', 'Expired.')`,
      );
      const enqueue = await apiReq("/api/v1/admin/ops/jobs", {
        method: "POST",
        headers: {
          authorization: `Bearer ${adminJwt}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          job_type: "job_auto_expire",
          priority: 1,
          idempotency_key: "cache-tag-expire-test",
        }),
      });
      expect(enqueue.status).toBeLessThan(300);
      purgeCalls.length = 0;
      const workerRes = await apiReq("/api/v1/admin/ops/worker/run", {
        method: "POST",
        headers: {
          authorization: `Bearer ${adminJwt}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ max_jobs: 25, include_due_schedules: false }),
      });
      expect(workerRes.status).toBe(200);
      expect(workerRes.headers.has("x-internal-cache-purge-plan")).toBe(false);
      const workerDelete = purgeCalls.find((call) => call.mode === "delete");
      const workerInvalidate = purgeCalls.find((call) => call.mode === "invalidate");
      expect(workerDelete?.tags).toEqual(
        expect.arrayContaining(["job-0098-ga", "page-job-0098-ga"]),
      );
      expect(workerDelete?.tags).not.toContain("jobs-list");
      expect(workerDelete?.tags).not.toContain("sitemap");
      expect(workerInvalidate?.tags).toContain("jobs-list");
    } finally {
      setCacheTagPurgeForTests(null);
    }
  });

});
