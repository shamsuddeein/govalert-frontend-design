import { createClient } from "@libsql/client";
import { describe, expect, it } from "vitest";
import { applySqlMigrations, reconcileAdditiveSchemaColumns } from "./schema-migrations";
import {
  NotificationSocialError,
  approveSocialDraft,
  approveTelegramQueueItem,
  buildJobPageUrl,
  createOrUpdateSocialDraft,
  createTelegramQueueDraft,
  drainNotificationQueue,
  generateSocialDrafts,
  listNotificationQueueAndStats,
  markSocialDraftPosted,
  queueAlertNotifications,
  retryNotificationDelivery,
  sendTelegramQueueItem,
  updateTelegramQueueDraft,
  validateSocialDraftCopy,
  verifyAlertCoverLive,
} from "./notifications-social";

async function setupDb() {
  const db = createClient({ url: ":memory:" });
  await applySqlMigrations(db);
  await reconcileAdditiveSchemaColumns(db);
  return db;
}

describe("Phase 3 Gate 3: Notifications Queue, Telegram Queue & Social Drafts", () => {
  it("applies 0016 migration idempotently on fresh and legacy web_users/email_deliveries tables", async () => {
    const legacyDb = createClient({ url: ":memory:" });
    try {
      await legacyDb.execute("CREATE TABLE agencies (id INTEGER PRIMARY KEY, name TEXT, acronym TEXT, slug TEXT, official_domains TEXT, is_active INTEGER DEFAULT 1)");
      await legacyDb.execute("CREATE TABLE alerts (id INTEGER PRIMARY KEY, title TEXT, status TEXT DEFAULT 'PENDING', agency_id INTEGER, source_url TEXT)");
      await legacyDb.execute("CREATE TABLE auth_user (id INTEGER PRIMARY KEY, username TEXT, email TEXT, password TEXT, is_active INTEGER DEFAULT 1)");
      await legacyDb.execute("CREATE TABLE web_users (id INTEGER PRIMARY KEY, user_id INTEGER, phone TEXT, categories_of_interest TEXT DEFAULT '[]', email_alerts_enabled INTEGER DEFAULT 1)");
      await legacyDb.execute("INSERT INTO web_users (id, user_id, phone, email_alerts_enabled) VALUES (1, 10, '080', 0)");
      await legacyDb.execute("CREATE TABLE email_deliveries (id INTEGER PRIMARY KEY, alert_id INTEGER, email TEXT, keyword TEXT, status TEXT DEFAULT 'queued', detail TEXT, error_detail TEXT, attempts INTEGER DEFAULT 0, sent_at TEXT, created_at TEXT, updated_at TEXT)");
      await legacyDb.execute("INSERT INTO email_deliveries (id, alert_id, email, keyword, status) VALUES (1, 1, 'legacy@test.ng', 'ncs', 'queued')");

      await reconcileAdditiveSchemaColumns(legacyDb);
      await reconcileAdditiveSchemaColumns(legacyDb);

      const wuRow = (await legacyDb.execute("SELECT phone, email_alerts_enabled, in_app_alerts_enabled, preferred_agencies_json, preferred_states_json FROM web_users WHERE id = 1")).rows[0];
      expect(wuRow.phone).toBe("080");
      expect(Number(wuRow.email_alerts_enabled)).toBe(0);
      expect(Number(wuRow.in_app_alerts_enabled)).toBe(1);
      expect(wuRow.preferred_agencies_json).toBe("[]");
      expect(wuRow.preferred_states_json).toBe("[]");

      const edRow = (await legacyDb.execute("SELECT email, max_attempts, match_reasons_json FROM email_deliveries WHERE id = 1")).rows[0];
      expect(edRow.email).toBe("legacy@test.ng");
      expect(Number(edRow.max_attempts)).toBe(5);
      expect(edRow.match_reasons_json).toBe("[]");
    } finally {
      legacyDb.close();
    }

    const freshDb = await setupDb();
    try {
      await applySqlMigrations(freshDb);
      const tables = await freshDb.execute("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('notification_deliveries','telegram_queue','social_drafts')");
      expect(tables.rows.length).toBe(3);
    } finally {
      freshDb.close();
    }
  });

  it("matches keyword, saved, agency, and state subscribers while enforcing opt-out, dedupe receipts, and Resend pause", async () => {
    const db = await setupDb();
    try {
      await db.execute({
        sql: `INSERT INTO agencies (id, name, acronym, slug, official_domains, category)
              VALUES (1, 'Nigeria Customs Service', 'NCS', 'ncs', '["customs.gov.ng"]', 'Security')`,
        args: [],
      });
      await db.execute({
        sql: `INSERT INTO alerts (id, title, event_type, agency_id, source_url, closing_date, location_state, status, workflow_status, is_verified, trust_score, verified_at)
              VALUES (1, 'NCS Recruitment 2026', 'RECRUITMENT_OPEN', 1, 'https://customs.gov.ng/apply', '2099-12-31', 'Kaduna', 'APPROVED', 'published', 1, 95, '2026-12-20T00:00:00Z')`,
        args: [],
      });
      await db.execute({
        sql: `INSERT INTO auth_user (id, username, email, password, is_active, is_staff, is_superuser) VALUES
              (10, 'saved_user', 'saved@test.ng', 'h', 1, 0, 0),
              (11, 'agency_user', 'agency@test.ng', 'h', 1, 0, 0),
              (12, 'state_optout', 'stateopt@test.ng', 'h', 1, 0, 0),
              (13, 'all_optout', 'allopt@test.ng', 'h', 1, 0, 0)`,
        args: [],
      });
      await db.execute({
        sql: `INSERT INTO web_users (id, user_id, email_alerts_enabled, in_app_alerts_enabled, preferred_agencies_json, preferred_states_json) VALUES
              (1, 10, 1, 1, '[]', '[]'),
              (2, 11, 1, 1, '["ncs"]', '[]'),
              (3, 12, 0, 1, '[]', '["Kaduna"]'),
              (4, 13, 0, 0, '["ncs"]', '["Kaduna"]')`,
        args: [],
      });
      await db.execute("INSERT INTO web_users_saved_jobs (webuser_id, alert_id) VALUES (1, 1)");
      await db.execute("INSERT INTO keyword_subscriptions (email, query_text, is_active) VALUES ('kw@test.ng', 'customs', 1), ('stateopt@test.ng', 'customs', 1)");

      const alertInput = {
        id: 1,
        title: "NCS Recruitment 2026",
        deadline: "2099-12-31",
        closingDate: "2099-12-31",
        locationState: "Kaduna",
        agencyId: 1,
        agencyName: "Nigeria Customs Service",
        agencyAcronym: "NCS",
        agencySlug: "ncs",
        agencyCategory: "Security",
      };

      // Dispatch without RESEND_API_KEY: must pause email deliveries, never fake sent
      const first = await queueAlertNotifications(db, alertInput, {
        resendApiKey: "",
        emailDigestEnabled: true,
        actor: "owner",
      });
      expect(first.dashboard_created).toBe(3); // users 10, 11, 12 (user 13 opted out)
      expect(first.in_app_opted_out).toBe(1);
      expect(first.email_sent).toBe(0);
      expect(first.email_paused).toBe(3); // saved@test.ng, agency@test.ng, kw@test.ng
      expect(first.email_opted_out).toBe(2); // stateopt@test.ng + allopt@test.ng
      expect(first.email_configured).toBe(false);

      // Dedupe on repeat dispatch
      const second = await queueAlertNotifications(db, alertInput, {
        resendApiKey: "",
        emailDigestEnabled: true,
        actor: "owner",
      });
      expect(second.dashboard_created).toBe(0);
      expect(second.in_app_deduped).toBe(4);
      expect(second.email_paused).toBe(0);

      const notifCount = Number((await db.execute("SELECT COUNT(*) AS c FROM web_notifications")).rows[0].c);
      expect(notifCount).toBe(3);

      // Verify stateopt and allopt NEVER received queued email_deliveries rows
      const optRows = await db.execute("SELECT status FROM notification_deliveries WHERE email IN ('stateopt@test.ng', 'allopt@test.ng') AND channel = 'email'");
      expect(optRows.rows.every((r) => r.status === "skipped_opt_out")).toBe(true);
    } finally {
      db.close();
    }
  });

  it("handles exponential backoff, dead-letter after max_attempts, and manual retry recovery cleanly", async () => {
    const db = await setupDb();
    try {
      await db.execute("INSERT INTO agencies (id, name, acronym, slug) VALUES (1, 'NCS', 'NCS', 'ncs')");
      await db.execute("INSERT INTO alerts (id, title, agency_id, source_url, status) VALUES (1, 'NCS Retry Test 2026', 1, 'https://customs.gov.ng/1', 'APPROVED')");
      await db.execute("INSERT INTO keyword_subscriptions (email, query_text, is_active) VALUES ('sub@test.ng', 'customs', 1)");

      const t0 = new Date("2026-12-21T10:00:00Z");
      await queueAlertNotifications(
        db,
        { id: 1, title: "NCS Retry Test 2026", agencyId: 1, agencyName: "Nigeria Customs Service", agencyAcronym: "NCS" },
        { resendApiKey: "", now: t0, drainImmediately: false },
      );
      await db.execute("UPDATE notification_deliveries SET max_attempts = 2 WHERE email = 'sub@test.ng'");

      // Attempt 1 fails -> status='failed', attempts=1, next_retry_at=+60s
      const d1 = await drainNotificationQueue(db, {
        resendApiKey: "re_test_123",
        now: t0,
        sendEmailFn: async () => ({ sent: false, configured: true, detail: "Resend 429 rate limited" }),
      });
      expect(d1.attempted).toBe(1);
      expect(d1.failed).toBe(1);
      const row1 = (await db.execute("SELECT id, status, attempts, next_retry_at FROM notification_deliveries WHERE email = 'sub@test.ng'")).rows[0];
      expect(row1.status).toBe("failed");
      expect(Number(row1.attempts)).toBe(1);
      expect(String(row1.next_retry_at)).toBe("2026-12-21T10:01:00.000Z");

      // Drain 30s later -> skipped cleanly due to backoff
      const dEarly = await drainNotificationQueue(db, {
        resendApiKey: "re_test_123",
        now: new Date("2026-12-21T10:00:30Z"),
        sendEmailFn: async () => ({ sent: true, configured: true, detail: "sent", id: "should-not-run" }),
      });
      expect(dEarly.attempted).toBe(0);

      // Drain at +61s -> Attempt 2 fails -> hits max_attempts=2 -> dead_letter
      const d2 = await drainNotificationQueue(db, {
        resendApiKey: "re_test_123",
        now: new Date("2026-12-21T10:01:01Z"),
        sendEmailFn: async () => ({ sent: false, configured: true, detail: "Resend 500 error" }),
      });
      expect(d2.deadLettered).toBe(1);
      const rowDead = (await db.execute("SELECT id, status, attempts, dead_lettered_at FROM notification_deliveries WHERE email = 'sub@test.ng'")).rows[0];
      expect(rowDead.status).toBe("dead_letter");
      expect(Number(rowDead.attempts)).toBe(2);
      expect(rowDead.dead_lettered_at).not.toBeNull();

      // Manual admin retry resets dead_letter -> queued, then drain delivers cleanly
      await retryNotificationDelivery(db, Number(rowDead.id), "owner");
      const d3 = await drainNotificationQueue(db, {
        resendApiKey: "re_test_123",
        now: new Date("2026-12-21T10:02:00Z"),
        sendEmailFn: async () => ({ sent: true, configured: true, detail: "sent", id: "msg_resend_ok" }),
      });
      expect(d3.sent).toBe(1);

      const q = await listNotificationQueueAndStats(db, { status: "sent", channel: "email" });
      expect(q.stats.sent).toBe(1);
      expect(q.deliveries[0].provider_message_id).toBe("msg_resend_ok");
    } finally {
      db.close();
    }
  });

  it("re-checks keyword_subscriptions.is_active before sending and skips unsubscribed emails", async () => {
    const db = await setupDb();
    try {
      await db.execute("INSERT INTO agencies (id, name, acronym, slug) VALUES (1, 'NCS', 'NCS', 'ncs')");
      await db.execute("INSERT INTO alerts (id, title, agency_id, source_url, status) VALUES (1, 'NCS Unsub Check 2026', 1, 'https://customs.gov.ng/u', 'APPROVED')");
      await db.execute("INSERT INTO keyword_subscriptions (email, query_text, is_active) VALUES ('unsub@test.ng', 'customs', 1)");

      // Queue while Resend key missing (status = paused)
      const qRes = await queueAlertNotifications(
        db,
        { id: 1, title: "NCS Unsub Check 2026", agencyId: 1, agencyName: "Nigeria Customs Service", agencyAcronym: "NCS" },
        { resendApiKey: "", drainImmediately: false },
      );
      expect(qRes.email_paused).toBe(1);

      // User unsubscribes via keyword_subscriptions BEFORE drain runs
      await db.execute("UPDATE keyword_subscriptions SET is_active = 0 WHERE email = 'unsub@test.ng'");

      let sendCalled = false;
      const drainRes = await drainNotificationQueue(db, {
        resendApiKey: "re_test_123",
        sendEmailFn: async () => {
          sendCalled = true;
          return { sent: true, configured: true, detail: "sent", id: "should-not-send" };
        },
      });
      expect(sendCalled).toBe(false);
      expect(drainRes.sent).toBe(0);
      expect(drainRes.attempted).toBe(0);

      const row = (
        await db.execute("SELECT status, detail FROM notification_deliveries WHERE email = 'unsub@test.ng' AND channel = 'email'")
      ).rows[0];
      expect(row.status).toBe("skipped_opt_out");
      expect(String(row.detail)).toContain("unsubscribed");
    } finally {
      db.close();
    }
  });

  it("enforces Telegram cover-live gate, job-page link, no auto-send, idempotent send, and retry", async () => {
    const db = await setupDb();
    try {
      await db.execute("INSERT INTO agencies (id, name, acronym, slug) VALUES (1, 'Nigeria Customs Service', 'NCS', 'ncs')");
      await db.execute(`
        INSERT INTO alerts (id, title, agency_id, source_url, cover_image_url, status, is_verified, trust_score, verified_at)
        VALUES
        (1, 'NCS No Cover Alert 2026', 1, 'https://customs.gov.ng/1', NULL, 'APPROVED', 1, 95, '2026-12-20T00:00:00Z'),
        (2, 'NCS Live Cover Alert 2026', 1, 'https://customs.gov.ng/2', '/api/v1/media/job-cover/ncs-live', 'APPROVED', 1, 95, '2026-12-20T00:00:00Z')
      `);
      await db.execute(`
        INSERT INTO media_assets (kind, owner_key, mime_type, byte_size, sha256, data_base64, deleted_at)
        VALUES ('job-cover', 'ncs-live', 'image/png', 120, 'abc', 'aGVsbG8=', '2026-12-20T00:00:00Z')
      `);

      // Missing cover blocks Telegram draft
      await expect(
        createTelegramQueueDraft(db, { alertId: 1, actor: "ed", actorId: 2 }),
      ).rejects.toMatchObject({ code: "COVER_NOT_LIVE" });

      // Quarantined cover blocks Telegram draft
      await expect(
        createTelegramQueueDraft(db, { alertId: 2, actor: "ed", actorId: 2 }),
      ).rejects.toMatchObject({ code: "COVER_NOT_LIVE" });

      // Restore live cover
      await db.execute("UPDATE media_assets SET deleted_at = NULL WHERE owner_key = 'ncs-live'");

      // Wrong channel forbidden
      await expect(
        createTelegramQueueDraft(db, { alertId: 2, channelHandle: "@OtherChannel", actor: "ed", actorId: 2 }),
      ).rejects.toMatchObject({ code: "CHANNEL_FORBIDDEN" });

      const draftRes = await createTelegramQueueDraft(db, { alertId: 2, actor: "ed", actorId: 2 });
      expect(draftRes.created).toBe(true);
      expect(draftRes.item.status).toBe("draft");
      const queueId = Number(draftRes.item.id);

      // Sending unapproved draft is forbidden (no auto-send)
      await expect(
        sendTelegramQueueItem(db, queueId, "owner", {
          sendFn: async () => ({ ok: true, messageId: 111 }),
        }),
      ).rejects.toMatchObject({ code: "APPROVAL_REQUIRED" });

      // Reject external URL injection or em dash on edit
      const jobUrl = buildJobPageUrl(2, "NCS Live Cover Alert 2026");
      await expect(
        updateTelegramQueueDraft(db, queueId, `Apply at https://customs.gov.ng/apply and ${jobUrl}`, "ed"),
      ).rejects.toMatchObject({ code: "EXTERNAL_LINK_FORBIDDEN" });
      await expect(
        updateTelegramQueueDraft(db, queueId, `NCS \u2014 open now ${jobUrl}`, "ed"),
      ).rejects.toMatchObject({ code: "EM_DASH_FORBIDDEN" });

      // Quarantine cover AFTER draft -> approve must still block!
      await db.execute("UPDATE media_assets SET deleted_at = '2026-12-21T00:00:00Z' WHERE owner_key = 'ncs-live'");
      await expect(approveTelegramQueueItem(db, queueId, "owner", 1)).rejects.toMatchObject({
        code: "COVER_NOT_LIVE",
      });
      await db.execute("UPDATE media_assets SET deleted_at = NULL WHERE owner_key = 'ncs-live'");

      // Approve cleanly
      const approved = await approveTelegramQueueItem(db, queueId, "owner", 1);
      expect(approved.status).toBe("approved");

      // Missing Telegram secrets fails closed (never fakes sent)
      await expect(
        sendTelegramQueueItem(db, queueId, "owner", { botToken: "", channelId: "" }),
      ).rejects.toMatchObject({ code: "TELEGRAM_NOT_CONFIGURED" });

      // Transient send failure -> failed + backoff, then retry succeeds, then repeat is idempotent
      const failSend = await sendTelegramQueueItem(db, queueId, "owner", {
        sendFn: async () => ({ ok: false, error: "Telegram 502 gateway" }),
      });
      expect(failSend.sent).toBe(false);
      expect(failSend.item.status).toBe("failed");
      expect(Number(failSend.item.attempts)).toBe(1);

      let sendCount = 0;
      const okSend = await sendTelegramQueueItem(db, queueId, "owner", {
        sendFn: async () => {
          sendCount += 1;
          return { ok: true, messageId: 777 };
        },
      });
      expect(okSend.sent).toBe(true);
      expect(okSend.item.status).toBe("sent");
      expect(Number(okSend.item.telegram_message_id)).toBe(777);

      const idempotentRepeat = await sendTelegramQueueItem(db, queueId, "owner", {
        sendFn: async () => {
          sendCount += 1;
          return { ok: true, messageId: 888 };
        },
      });
      expect(idempotentRepeat.alreadySent).toBe(true);
      expect(sendCount).toBe(1);

      // Dead static cover path, path traversal, and dead remote URL must block Telegram
      await db.execute(`
        INSERT INTO alerts (id, title, agency_id, source_url, cover_image_url, status, is_verified, trust_score, verified_at)
        VALUES
        (3, 'NCS Dead Static Cover 2026', 1, 'https://customs.gov.ng/3', '/jobs/nonexistent-dead-cover.svg', 'APPROVED', 1, 95, '2026-12-20T00:00:00Z'),
        (4, 'NCS Traversal Cover 2026', 1, 'https://customs.gov.ng/4', '/jobs/../../package.json', 'APPROVED', 1, 95, '2026-12-20T00:00:00Z'),
        (5, 'NCS Live Static Cover 2026', 1, 'https://customs.gov.ng/5', '/jobs/0032-GA-v3.svg', 'APPROVED', 1, 95, '2026-12-20T00:00:00Z'),
        (6, 'NCS Dead Remote Cover 2026', 1, 'https://customs.gov.ng/6', 'https://cdn.example.com/missing-cover.png', 'APPROVED', 1, 95, '2026-12-20T00:00:00Z')
      `);
      await expect(createTelegramQueueDraft(db, { alertId: 3, actor: "ed", actorId: 2 })).rejects.toMatchObject({
        code: "COVER_NOT_LIVE",
      });
      await expect(createTelegramQueueDraft(db, { alertId: 4, actor: "ed", actorId: 2 })).rejects.toMatchObject({
        code: "COVER_NOT_LIVE",
      });
      // External cover URLs (public or private/SSRF) must be rejected outright without outbound fetch
      const extCoverCheck = await verifyAlertCoverLive(db, 6);
      expect(extCoverCheck.ok).toBe(false);
      if (!extCoverCheck.ok) expect(extCoverCheck.code).toBe("COVER_NOT_LIVE");

      await db.execute(
        "INSERT INTO alerts (id, title, agency_id, source_url, cover_image_url, status, is_verified, trust_score, verified_at) VALUES (7, 'NCS SSRF Cover', 1, 'https://customs.gov.ng/7', 'http://169.254.169.254/latest/meta-data', 'APPROVED', 1, 95, '2026-12-20T00:00:00Z')",
      );
      const ssrfCoverCheck = await verifyAlertCoverLive(db, 7);
      expect(ssrfCoverCheck.ok).toBe(false);
      if (!ssrfCoverCheck.ok) expect(ssrfCoverCheck.code).toBe("COVER_NOT_LIVE");

      // Protocol-relative URL must also be rejected
      await db.execute(
        "INSERT INTO alerts (id, title, agency_id, source_url, cover_image_url, status, is_verified, trust_score, verified_at) VALUES (8, 'NCS Proto Rel Cover', 1, 'https://customs.gov.ng/8', '//evil.example/cover.png', 'APPROVED', 1, 95, '2026-12-20T00:00:00Z')",
      );
      const protoRelCheck = await verifyAlertCoverLive(db, 8);
      expect(protoRelCheck.ok).toBe(false);

      // Existing live file in public/jobs/0032-GA-v3.svg passes cover-live gate
      const liveStaticCheck = await verifyAlertCoverLive(db, 5);
      expect(liveStaticCheck.ok).toBe(true);
    } finally {
      db.close();
    }
  });

  it("enforces verified fields, X no-clickable-domain, no em dash, approval, and posted URL recording for Social Drafts", async () => {
    const db = await setupDb();
    try {
      await db.execute("INSERT INTO agencies (id, name, acronym, slug) VALUES (1, 'Nigeria Customs Service', 'NCS', 'ncs')");
      await db.execute(`
        INSERT INTO alerts (id, title, agency_id, source_url, closing_date, positions, status, is_verified, trust_score, verified_at)
        VALUES
        (1, 'Unverified Draft 2026', 1, 'https://customs.gov.ng/1', '2099-12-31', 'Inspector', 'APPROVED', 0, 75, NULL),
        (2, 'NCS Recruitment 2026', 1, 'https://customs.gov.ng/2', '2099-12-31', 'Inspector, Assistant', 'APPROVED', 1, 95, '2026-12-20T00:00:00Z')
      `);

      // Unverified / low-trust alert rejected
      await expect(
        generateSocialDrafts(db, { alertId: 1, actor: "ed", actorId: 2, verifiedThreshold: 90 }),
      ).rejects.toMatchObject({ code: "ALERT_NOT_VERIFIED" });

      // Generate FB, LinkedIn, X drafts from verified alert
      const gen = await generateSocialDrafts(db, {
        alertId: 2,
        actor: "ed",
        actorId: 2,
        verifiedThreshold: 90,
      });
      expect(gen.drafts.length).toBe(3);

      const xDraft = gen.drafts.find((d) => d.platform === "x")!;
      expect(String(xDraft.copy_text).length).toBeLessThanOrEqual(280);
      expect(String(xDraft.copy_text)).not.toContain("\u2014");
      expect(String(xDraft.copy_text)).not.toMatch(/https?:\/\/|recruitmentalert\.com\.ng|\.gov\.ng/i);

      // Validator blocks clickable domains & URLs on X and em dashes on all platforms
      expect(validateSocialDraftCopy("x", "NCS recruitment open on recruitmentalert.com.ng right now").ok).toBe(false);
      expect(validateSocialDraftCopy("x", "Apply via https://customs.gov.ng today").ok).toBe(false);
      expect(validateSocialDraftCopy("x", "NCS recruitment \u2014 closes 2099-12-31").ok).toBe(false);

      await expect(
        createOrUpdateSocialDraft(db, {
          draftId: Number(xDraft.id),
          alertId: 2,
          platform: "x",
          copyText: "Check https://www.recruitmentalert.com.ng for NCS 2026 details",
          actor: "ed",
          actorId: 2,
        }),
      ).rejects.toBeInstanceOf(NotificationSocialError);

      // Cannot record posted URL prior to approval
      await expect(
        markSocialDraftPosted(db, Number(xDraft.id), "https://x.com/recruitalert/status/1", "owner"),
      ).rejects.toMatchObject({ code: "APPROVAL_REQUIRED" });

      const approved = await approveSocialDraft(db, Number(xDraft.id), { actor: "owner", actorId: 1 });
      expect(approved.status).toBe("approved");

      // Wrong host rejected
      await expect(
        markSocialDraftPosted(db, Number(xDraft.id), "https://evil.example/post/1", "owner"),
      ).rejects.toMatchObject({ code: "INVALID_POSTED_URL" });

      const posted = await markSocialDraftPosted(db, Number(xDraft.id), "https://x.com/recruitalert/status/12345", "owner");
      expect(posted.status).toBe("posted");
      expect(posted.posted_url).toBe("https://x.com/recruitalert/status/12345");
    } finally {
      db.close();
    }
  });

  it("blocks stale, closed/expired/unapproved-alert, and legacy email_deliveries rows during drainNotificationQueue", async () => {
    const db = await setupDb();
    try {
      const now = new Date("2026-12-22T12:00:00Z"); // 2026-12-22 in Africa/Lagos
      await db.execute("INSERT INTO agencies (id, name, acronym, slug) VALUES (1, 'Nigeria Customs Service', 'NCS', 'ncs')");
      await db.execute(`
        INSERT INTO alerts (id, title, agency_id, source_url, closing_date, status, workflow_status, is_verified, trust_score, verified_at)
        VALUES
        (1, 'Closed Alert 2026', 1, 'https://customs.gov.ng/1', '2099-12-31', 'CLOSED', 'published', 1, 95, '2026-12-10T00:00:00Z'),
        (2, 'Past Deadline Alert 2026', 1, 'https://customs.gov.ng/2', '2026-12-21', 'APPROVED', 'published', 1, 95, '2026-12-10T00:00:00Z'),
        (3, 'Archived Alert 2026', 1, 'https://customs.gov.ng/3', '2099-12-31', 'APPROVED', 'archived', 1, 95, '2026-12-10T00:00:00Z'),
        (4, 'Still Open Alert 2026', 1, 'https://customs.gov.ng/4', '2026-12-31', 'APPROVED', 'published', 1, 95, '2026-12-22T00:00:00Z')
      `);

      // Legacy table row from pre-Phase-3 pipeline — drainNotificationQueue must ignore it completely
      await db.execute(`
        INSERT INTO email_deliveries (id, alert_id, email, keyword, status, created_at)
        VALUES (100, 4, 'legacy-blast@test.ng', 'customs', 'queued', '2026-01-01T00:00:00Z')
      `);

      await db.execute(`
        INSERT INTO keyword_subscriptions (email, query_text, is_active)
        VALUES
        ('closed@test.ng', 'customs', 1),
        ('pastdue@test.ng', 'customs', 1),
        ('archived@test.ng', 'customs', 1),
        ('oldqueue@test.ng', 'customs', 1),
        ('stale@test.ng', 'customs', 1),
        ('fresh@test.ng', 'customs', 1)
      `);

      // Backlog rows in notification_deliveries:
      // 1) queued for CLOSED alert
      // 2) paused for past-closing-date alert
      // 3) failed for archived workflow alert
      // 4) queued >7 days ago for open alert
      // 5) reminder queued >24h ago for open alert
      // 6) fresh reminder queued 2h ago for open alert (ONLY row allowed to send)
      await db.execute(`
        INSERT INTO notification_deliveries (id, alert_id, channel, recipient_key, email, match_reasons_json, status, attempts, max_attempts, created_at)
        VALUES
        (1, 1, 'email', 'email:closed@test.ng', 'closed@test.ng', '["keyword:customs"]', 'queued', 0, 5, '2026-12-22T10:00:00Z'),
        (2, 2, 'email', 'email:pastdue@test.ng', 'pastdue@test.ng', '["keyword:customs"]', 'paused', 0, 5, '2026-12-22T10:00:00Z'),
        (3, 3, 'email', 'email:archived@test.ng', 'archived@test.ng', '["keyword:customs"]', 'failed', 1, 5, '2026-12-22T10:00:00Z'),
        (4, 4, 'email', 'email:oldqueue@test.ng', 'oldqueue@test.ng', '["keyword:customs"]', 'queued', 0, 5, '2026-12-10T10:00:00Z'),
        (5, 4, 'email', 'reminder:3:4:stale@test.ng', 'stale@test.ng', '["keyword:customs","deadline_reminder_3d"]', 'queued', 0, 5, '2026-12-20T10:00:00Z'),
        (6, 4, 'email', 'reminder:3:4:fresh@test.ng', 'fresh@test.ng', '["keyword:customs","deadline_reminder_3d"]', 'queued', 0, 5, '2026-12-22T10:00:00Z')
      `);

      const deliveredTo: string[] = [];
      const res = await drainNotificationQueue(db, {
        resendApiKey: "re_test_key",
        emailDigestEnabled: true,
        now,
        sendEmailFn: async (to) => {
          deliveredTo.push(to);
          return { sent: true, configured: true, detail: "sent", id: `msg_${to}` };
        },
      });

      expect(res.staleSkipped).toBe(5);
      expect(res.attempted).toBe(1);
      expect(res.sent).toBe(1);
      expect(deliveredTo).toEqual(["fresh@test.ng"]);

      const statuses = await db.execute(
        "SELECT id, status, detail FROM notification_deliveries WHERE id IN (1,2,3,4,5,6) ORDER BY id ASC",
      );
      expect(statuses.rows.map((r) => [Number(r.id), String(r.status)])).toEqual([
        [1, "skipped_opt_out"],
        [2, "skipped_opt_out"],
        [3, "skipped_opt_out"],
        [4, "skipped_opt_out"],
        [5, "skipped_opt_out"],
        [6, "sent"],
      ]);

      // Legacy table row remains untouched (never drained/blasted)
      const legacyRow = (await db.execute("SELECT status FROM email_deliveries WHERE id = 100")).rows[0];
      expect(legacyRow.status).toBe("queued");
    } finally {
      db.close();
    }
  });
});
