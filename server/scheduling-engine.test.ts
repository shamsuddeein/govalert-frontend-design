import { createClient, type Client } from "@libsql/client";
import { describe, expect, it } from "vitest";
import { applySqlMigrations, reconcileAdditiveSchemaColumns } from "./schema-migrations";
import {
  buildAlertsExportCsv,
  normalizeApplicationTracks,
  parseCsvRecords,
  parseReminderWindows,
  runAutoExpireAlerts,
  runDeadlineReminders,
  runScheduledBlogPublishes,
  runScheduledJobPublishes,
  validateBulkJobDraftRow,
} from "./scheduling-engine";

async function setupDb(): Promise<Client> {
  const client = createClient({ url: ":memory:" });
  await applySqlMigrations(client);
  return client;
}

describe("Phase 3 Gate 2 Scheduling, Expiry, Reminders & Bulk Ops", () => {
  it("applies 0015 migration cleanly on legacy DBs and enforces unique reminder receipts", async () => {
    const db = await setupDb();
    try {
      // Default call is the cold-start fast path (marker already written by
      // applySqlMigrations): no DDL, empty result. Forced reconcile still
      // reports the ensured indexes, and both indexes exist in the DB.
      const fast = await reconcileAdditiveSchemaColumns(db);
      expect(fast).toEqual({ addedColumns: [], ensuredIndexes: [] });
      const second = await reconcileAdditiveSchemaColumns(db, { force: true });
      expect(second.ensuredIndexes).toContain("idx_reminder_receipts_unique");
      expect(second.ensuredIndexes).toContain("idx_alerts_scheduled_publish");
      const idx = await db.execute(
        "SELECT name FROM sqlite_master WHERE type = 'index' AND name IN ('idx_reminder_receipts_unique', 'idx_alerts_scheduled_publish')",
      );
      expect(idx.rows.length).toBe(2);

      const cols = await db.execute("PRAGMA table_info(alerts)");
      const colNames = (cols.rows as Array<Record<string, unknown>>).map((r) => String(r.name || ""));
      expect(colNames).toContain("application_tracks_json");
      expect(colNames).toContain("cloned_from_alert_id");
    } finally {
      db.close();
    }
  });

  it("publishes due scheduled jobs only when checklist & reviewer gates pass, without Telegram side effects", async () => {
    const db = await setupDb();
    try {
      await db.execute({
        sql: `INSERT INTO auth_user (id, username, email, password, is_active, is_staff, is_superuser)
              VALUES (1, 'owner', 'owner@test.ng', 'hash', 1, 1, 1),
                     (2, 'staff_ed', 'ed@test.ng', 'hash', 1, 1, 0)`,
        args: [],
      });
      await db.execute({
        sql: `INSERT INTO staff_roles (user_id, role) VALUES (2, 'editor')`,
        args: [],
      });
      await db.execute({
        sql: `INSERT INTO agencies (id, name, acronym, slug, official_domains)
              VALUES (1, 'Nigeria Customs Service', 'NCS', 'ncs', '["customs.gov.ng"]')`,
        args: [],
      });
      await db.execute({
        sql: `INSERT INTO media_assets (kind, owner_key, mime_type, data_base64, byte_size, sha256)
              VALUES ('job-cover', '0001-GA', 'image/png', 'AAAA', 4, 'abc')`,
        args: [],
      });

      const pastIso = new Date(Date.now() - 60_000).toISOString();
      // Alert 1: valid scheduled job approved by super_admin (owner=1) on editor(2)'s draft
      await db.execute({
        sql: `INSERT INTO alerts (
                id, title, event_type, agency_id, source_url, closing_date, original_published_date,
                description, cover_image_url, trust_score, status, workflow_status,
                created_by_id, created_by, reviewed_by_id, reviewed_by, scheduled_publish_at
              ) VALUES (
                1, 'NCS Scheduled Notice 2026', 'RECRUITMENT_OPEN', 1, 'https://customs.gov.ng/apply',
                '2099-12-31', '2026-12-10', 'Complete recruitment notice body with clear steps for applicants across Nigeria.',
                '/api/v1/media/job-cover/0001-GA', 95, 'PENDING', 'scheduled',
                2, 'staff_ed', 1, 'owner', ?
              )`,
        args: [pastIso],
      });
      // Alert 2: due scheduled job where editor self-approved (must be blocked and moved back to in_review)
      await db.execute({
        sql: `INSERT INTO alerts (
                id, title, event_type, agency_id, source_url, closing_date, original_published_date,
                description, cover_image_url, trust_score, status, workflow_status,
                created_by_id, created_by, reviewed_by_id, reviewed_by, scheduled_publish_at
              ) VALUES (
                2, 'NCS Blocked Self Schedule', 'RECRUITMENT_OPEN', 1, 'https://customs.gov.ng/apply-2',
                '2099-12-31', '2026-12-10', 'Complete recruitment notice body with clear steps.',
                '/api/v1/media/job-cover/0001-GA', 95, 'PENDING', 'scheduled',
                2, 'staff_ed', 2, 'staff_ed', ?
              )`,
        args: [pastIso],
      });

      await db.execute({
        sql: `INSERT INTO alerts (
                id, title, event_type, agency_id, source_url, closing_date, original_published_date,
                description, cover_image_url, trust_score, status, workflow_status,
                created_by_id, created_by, reviewed_by_id, reviewed_by, scheduled_publish_at
              ) VALUES (
                3, 'NCS Low-Trust Scheduled Notice', 'RECRUITMENT_OPEN', 1, 'https://customs.gov.ng/apply-3',
                '2099-12-31', '2026-12-10', 'Complete recruitment notice body with clear steps.',
                '/api/v1/media/job-cover/0001-GA', 75, 'PENDING', 'scheduled',
                2, 'staff_ed', 1, 'owner', ?
              )`,
        args: [pastIso],
      });

      const res = await runScheduledJobPublishes(db, {
        requireCoverForPublish: true,
        verifiedThreshold: 90,
      });
      expect(res.checked).toBe(3);
      expect(res.published).toBe(2);
      expect(res.blocked).toBe(1);
      expect(res.publishedIds).toEqual([1, 3]);
      expect(res.blockedIds).toEqual([2]);

      const rows = await db.execute(
        "SELECT id, status, workflow_status, is_verified, verified_by_id, verified_at FROM alerts ORDER BY id ASC",
      );
      expect(rows.rows[0].status).toBe("APPROVED");
      expect(rows.rows[0].workflow_status).toBe("published");
      expect(Number(rows.rows[0].is_verified)).toBe(1);
      expect(Number(rows.rows[0].verified_by_id)).toBe(1);
      expect(rows.rows[1].status).toBe("HELD");
      expect(rows.rows[1].workflow_status).toBe("in_review");
      // Low-trust scheduled job publishes APPROVED without Verified badge
      expect(rows.rows[2].status).toBe("APPROVED");
      expect(rows.rows[2].workflow_status).toBe("published");
      expect(Number(rows.rows[2].is_verified)).toBe(0);
      expect(rows.rows[2].verified_by_id).toBeNull();
      expect(rows.rows[2].verified_at).toBeNull();
    } finally {
      db.close();
    }
  });

  it("publishes due scheduled blog posts cleanly while blocking self-scheduled editor posts", async () => {
    const db = await setupDb();
    try {
      await db.execute({
        sql: `INSERT INTO auth_user (id, username, email, password, is_active, is_staff, is_superuser)
              VALUES (1, 'owner', 'owner@test.ng', 'hash', 1, 1, 1),
                     (2, 'staff_ed', 'ed@test.ng', 'hash', 1, 1, 0)`,
        args: [],
      });
      await db.execute({
        sql: `INSERT INTO staff_roles (user_id, role) VALUES (2, 'editor')`,
        args: [],
      });
      const pastIso = new Date(Date.now() - 60_000).toISOString();
      await db.execute({
        sql: `INSERT INTO blog_posts (
                id, title, slug, excerpt, content, category, is_published, workflow_status,
                cover_image_url, created_by_id, created_by, reviewed_by_id, reviewed_by, scheduled_publish_at
              ) VALUES
              (1, 'Valid Scheduled Guide', 'valid-scheduled-guide', 'Clean excerpt', 'Clean article content body.', 'Guides', 0, 'scheduled', '/api/v1/media/blog-cover/x', 2, 'staff_ed', 1, 'owner', ?),
              (2, 'Blocked Self Guide', 'blocked-self-guide', 'Clean excerpt', 'Clean content body.', 'Guides', 0, 'scheduled', '/api/v1/media/blog-cover/x', 2, 'staff_ed', 2, 'staff_ed', ?),
              (3, 'Solo Owner Guide', 'solo-owner-guide', 'Clean excerpt', 'Clean content body.', 'Guides', 0, 'scheduled', '/api/v1/media/blog-cover/x', 1, 'owner', 1, 'owner', ?)`,
        args: [pastIso, pastIso, pastIso],
      });

      const res = await runScheduledBlogPublishes(db, {
        requireCoverForPublish: true,
        requireIndependentReviewer: false,
      });
      expect(res.publishedIds).toEqual([1, 3]);
      expect(res.blockedIds).toEqual([2]);

      const rows = await db.execute("SELECT id, is_published, workflow_status FROM blog_posts ORDER BY id ASC");
      expect(Number(rows.rows[0].is_published)).toBe(1);
      expect(rows.rows[0].workflow_status).toBe("published");
      expect(Number(rows.rows[1].is_published)).toBe(0);
      expect(rows.rows[1].workflow_status).toBe("in_review");
      expect(Number(rows.rows[2].is_published)).toBe(1);
      expect(rows.rows[2].workflow_status).toBe("published");
    } finally {
      db.close();
    }
  });

  it("auto-expires past-deadline approved alerts idempotently in Africa/Lagos time", async () => {
    const db = await setupDb();
    try {
      await db.execute({
        sql: `INSERT INTO alerts (id, title, event_type, source_url, closing_date, status, workflow_status)
              VALUES
              (10, 'Expired Notice', 'RECRUITMENT_OPEN', 'https://customs.gov.ng/a', '2020-01-01', 'APPROVED', 'published'),
              (11, 'Open Future Notice', 'RECRUITMENT_OPEN', 'https://customs.gov.ng/b', '2099-12-31', 'APPROVED', 'published')`,
        args: [],
      });

      const first = await runAutoExpireAlerts(db);
      expect(first.expiredCount).toBe(1);
      expect(first.expiredIds).toEqual([10]);

      const row10 = (await db.execute("SELECT event_type, workflow_status FROM alerts WHERE id = 10")).rows[0];
      expect(row10.event_type).toBe("RECRUITMENT_CLOSED");
      expect(row10.workflow_status).toBe("expired");

      const second = await runAutoExpireAlerts(db);
      expect(second.expiredCount).toBe(0);
    } finally {
      db.close();
    }
  });

  it("dispatches 6/3/1 deadline reminders without duplicates across repeated sweeps", async () => {
    const db = await setupDb();
    try {
      const now = new Date("2026-12-21T10:00:00Z"); // Lagos today = 2026-12-21
      await db.execute({
        sql: `INSERT INTO agencies (id, name, acronym, slug, official_domains)
              VALUES (1, 'Nigeria Customs Service', 'NCS', 'ncs', '["customs.gov.ng"]')`,
        args: [],
      });
      await db.execute({
        sql: `INSERT INTO auth_user (id, username, email, password, is_active, is_staff, is_superuser)
              VALUES (50, 'candidate1', 'candidate@test.ng', 'hash', 1, 0, 0)`,
        args: [],
      });
      await db.execute({
        sql: `INSERT INTO web_users (id, user_id, email_alerts_enabled) VALUES (1, 50, 1)`,
        args: [],
      });
      await db.execute({
        sql: `INSERT INTO alerts (id, title, agency_id, event_type, source_url, closing_date, status, workflow_status)
              VALUES (21, 'NCS Closes in 3 Days', 1, 'RECRUITMENT_OPEN', 'https://customs.gov.ng/3d', '2026-12-24', 'APPROVED', 'published')`,
        args: [],
      });
      await db.execute({
        sql: `INSERT INTO web_users_saved_jobs (webuser_id, alert_id) VALUES (1, 21)`,
        args: [],
      });
      await db.execute({
        sql: `INSERT INTO keyword_subscriptions (email, query_text, is_active) VALUES ('candidate@test.ng', 'customs', 1)`,
        args: [],
      });

      const first = await runDeadlineReminders(db, {
        now,
        windows: parseReminderWindows("6,3,1"),
        emailDigestEnabled: true,
      });
      expect(first.checkedAlerts).toBe(1);
      expect(first.inAppSent).toBe(1);
      expect(first.emailsQueued).toBe(1);
      expect(first.duplicatesSkipped).toBe(0);

      // Re-run immediately: DB unique index prevents double delivery
      const second = await runDeadlineReminders(db, {
        now,
        windows: [6, 3, 1],
        emailDigestEnabled: true,
      });
      expect(second.inAppSent).toBe(0);
      expect(second.emailsQueued).toBe(0);
      expect(second.duplicatesSkipped).toBe(2);

      const notifCount = Number((await db.execute("SELECT COUNT(*) AS c FROM web_notifications")).rows[0].c);
      const emailCount = Number((await db.execute("SELECT COUNT(*) AS c FROM email_deliveries")).rows[0].c);
      const ndCount = Number((await db.execute("SELECT COUNT(*) AS c FROM notification_deliveries WHERE status = 'queued'")).rows[0].c);
      expect(notifCount).toBe(1);
      expect(emailCount).toBe(1);
      expect(ndCount).toBe(1);

      const { drainNotificationQueue } = await import("./notifications-social");
      let deliveredEmailTo = "";
      const drain = await drainNotificationQueue(db, {
        resendApiKey: "test-key",
        emailDigestEnabled: true,
        sendEmailFn: async (to) => {
          deliveredEmailTo = to;
          return { sent: true, configured: true, detail: "sent", id: "msg_reminder_1" };
        },
        now,
      });
      expect(drain.sent).toBe(1);
      expect(deliveredEmailTo).toBe("candidate@test.ng");
    } finally {
      db.close();
    }
  });

  it("delivers deadline reminders to saved-job users without keyword subscriptions while respecting email_alerts_enabled = 0", async () => {
    const db = await setupDb();
    try {
      const now = new Date("2026-12-21T08:00:00Z");
      await db.execute({
        sql: `INSERT INTO agencies (id, name, acronym, slug, official_domains) VALUES (1, 'Nigeria Customs Service', 'NCS', 'ncs', '["customs.gov.ng"]')`,
        args: [],
      });
      await db.execute({
        sql: `INSERT INTO auth_user (id, username, email, password, is_active, is_staff, is_superuser) VALUES
              (51, 'savedonly', 'savedonly@test.ng', 'x', 1, 0, 0),
              (52, 'optedout', 'optedout@test.ng', 'x', 1, 0, 0)`,
        args: [],
      });
      await db.execute({
        sql: `INSERT INTO web_users (id, user_id, email_alerts_enabled) VALUES (10, 51, 1), (11, 52, 0)`,
        args: [],
      });
      await db.execute({
        sql: `INSERT INTO alerts (id, title, agency_id, event_type, source_url, closing_date, status, workflow_status)
              VALUES (22, 'NCS Saved Only Reminder 2026', 1, 'RECRUITMENT_OPEN', 'https://customs.gov.ng/3d', '2026-12-24', 'APPROVED', 'published')`,
        args: [],
      });
      await db.execute({
        sql: `INSERT INTO web_users_saved_jobs (webuser_id, alert_id) VALUES (10, 22), (11, 22)`,
        args: [],
      });

      const sweep = await runDeadlineReminders(db, {
        now,
        windows: [3],
        emailDigestEnabled: true,
      });
      expect(sweep.inAppSent).toBe(2);
      expect(sweep.emailsQueued).toBe(1);

      const ndRow = (
        await db.execute("SELECT user_id, email, match_reasons_json, status FROM notification_deliveries WHERE alert_id = 22")
      ).rows[0];
      expect(Number(ndRow.user_id)).toBe(51);
      expect(ndRow.email).toBe("savedonly@test.ng");
      expect(JSON.parse(String(ndRow.match_reasons_json))).toContain("saved");
      expect(ndRow.status).toBe("queued");

      const { drainNotificationQueue } = await import("./notifications-social");
      const sentTo: string[] = [];
      const drain = await drainNotificationQueue(db, {
        resendApiKey: "test-key",
        emailDigestEnabled: true,
        now,
        sendEmailFn: async (to) => {
          sentTo.push(to);
          return { sent: true, configured: true, detail: "sent", id: "msg_saved_1" };
        },
      });
      expect(drain.sent).toBe(1);
      expect(sentTo).toEqual(["savedonly@test.ng"]);
    } finally {
      db.close();
    }
  });

  it("validates application tracks, bulk CSV drafts, and CSV formula sanitization", () => {
    expect(
      normalizeApplicationTracks([
        { label: "Teaching Staff", url: "https://unizik.edu.ng/teaching", method: "portal" },
      ]).ok,
    ).toBe(true);
    expect(
      normalizeApplicationTracks([{ label: "Bad Link", url: "javascript:alert(1)" }]).ok,
    ).toBe(false);

    const parsed = parseCsvRecords(
      'title,agency_id,source_url,apply_url,closing_date\n"Valid Job Title",1,"https://customs.gov.ng/1","https://customs.gov.ng/apply","2027-02-01"\n"Bad — Em Dash",1,"https://customs.gov.ng/2","javascript:alert(1)","bad-date"',
    );
    expect(parsed.length).toBe(2);
    const v0 = validateBulkJobDraftRow(parsed[0], 0, ["customs.gov.ng"]);
    const v1 = validateBulkJobDraftRow(parsed[1], 1, ["customs.gov.ng"]);
    expect(v0.valid).toBe(true);
    expect(v1.valid).toBe(false);
    expect(v1.errors.some((e) => e.includes("apply_url"))).toBe(true);

    // SSRF / non-HTTPS URLs must be rejected on bulk draft validation
    const badHttp = validateBulkJobDraftRow(
      {
        title: "NCS Test 2026",
        agency_id: 1,
        source_url: "http://customs.gov.ng/1",
        apply_url: "https://customs.gov.ng/apply",
      },
      2,
      ["customs.gov.ng"],
    );
    expect(badHttp.valid).toBe(false);

    const badLoopback = validateBulkJobDraftRow(
      {
        title: "NCS SSRF Test 2026",
        agency_id: 1,
        source_url: "https://127.0.0.1/internal",
        apply_url: "https://169.254.169.254/latest/meta-data",
      },
      3,
      ["customs.gov.ng"],
    );
    expect(badLoopback.valid).toBe(false);
    expect(badLoopback.errors.length).toBeGreaterThanOrEqual(2);

    const csv = buildAlertsExportCsv([{ id: 7, title: "=CMD|' /C calc'!A0", status: "PENDING" }]);
    expect(csv).toContain("'=CMD");
  });

  it("rolls back notification_reminder_receipts cleanly if inserting the notification fails mid-transaction", async () => {
    const db = await setupDb();
    try {
      const now = new Date("2026-12-21T10:00:00Z");
      await db.execute({
        sql: `INSERT INTO agencies (id, name, acronym, slug, official_domains)
              VALUES (1, 'Nigeria Customs Service', 'NCS', 'ncs', '["customs.gov.ng"]')`,
        args: [],
      });
      await db.execute({
        sql: `INSERT INTO auth_user (id, username, email, password, is_active, is_staff, is_superuser)
              VALUES (50, 'candidate1', 'candidate@test.ng', 'hash', 1, 0, 0)`,
        args: [],
      });
      await db.execute({
        sql: `INSERT INTO web_users (id, user_id, email_alerts_enabled) VALUES (1, 50, 1)`,
        args: [],
      });
      await db.execute({
        sql: `INSERT INTO alerts (id, title, agency_id, event_type, source_url, closing_date, status, workflow_status)
              VALUES (21, 'NCS Atomic Reminder', 1, 'RECRUITMENT_OPEN', 'https://customs.gov.ng/3d', '2026-12-24', 'APPROVED', 'published')`,
        args: [],
      });
      await db.execute({
        sql: `INSERT INTO web_users_saved_jobs (webuser_id, alert_id) VALUES (1, 21)`,
        args: [],
      });

      await db.execute(`
        CREATE TRIGGER fail_web_notif_insert BEFORE INSERT ON web_notifications
        BEGIN
          SELECT RAISE(ABORT, 'simulated notification failure');
        END;
      `);

      await expect(
        runDeadlineReminders(db, {
          now,
          windows: [3],
          emailDigestEnabled: false,
        }),
      ).rejects.toThrow(/simulated notification failure/);

      const receiptsAfterFail = Number(
        (await db.execute("SELECT COUNT(*) AS c FROM notification_reminder_receipts")).rows[0].c,
      );
      expect(receiptsAfterFail).toBe(0);

      await db.execute("DROP TRIGGER fail_web_notif_insert");
      const retryRes = await runDeadlineReminders(db, {
        now,
        windows: [3],
        emailDigestEnabled: false,
      });
      expect(retryRes.inAppSent).toBe(1);
    } finally {
      db.close();
    }
  });
});
