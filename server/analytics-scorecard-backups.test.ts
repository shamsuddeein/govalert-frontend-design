import { describe, expect, it } from "vitest";
import { createClient } from "@libsql/client";
import { applySqlMigrations, reconcileAdditiveSchemaColumns } from "./schema-migrations";
import {
  BACKUP_EXPORT_TABLES,
  EXCLUDED_BACKUP_TABLES,
  buildRedactedBackupExport,
  createRevenueEntry,
  deleteRevenueEntry,
  dryRunBackupRestore,
  getAdminAnalyticsReport,
  getCeoScorecard,
  listBackupSnapshots,
  recordBackupSnapshot,
  recordFirstPartyAnalyticsEvent,
  sanitizeAnalyticsSearchTerm,
} from "./analytics-scorecard-backups";
import { enqueueBackgroundJob, runWorkerBatch } from "./background-jobs";

async function createMigratedMemoryDb() {
  const client = createClient({ url: ":memory:" });
  await applySqlMigrations(client);
  await reconcileAdditiveSchemaColumns(client);
  return client;
}

describe("Phase 4 Gate 1 — Analytics, CEO Scorecard & Admin Backups", () => {
  it("sanitizes search terms strictly (including spaced/formatted phone numbers), strips path queries, and aggregates analytics without storing raw IPs", async () => {
    expect(sanitizeAnalyticsSearchTerm("  NNPC  Graduate  ")).toBe("nnpc graduate");
    expect(sanitizeAnalyticsSearchTerm("user@example.com")).toBeNull();
    expect(sanitizeAnalyticsSearchTerm("08031234567")).toBeNull();
    expect(sanitizeAnalyticsSearchTerm("0803 123 4567")).toBeNull();
    expect(sanitizeAnalyticsSearchTerm("+234 803 123 4567")).toBeNull();
    expect(sanitizeAnalyticsSearchTerm("0803-123-4567")).toBeNull();
    expect(sanitizeAnalyticsSearchTerm("call (080) 3123 4567")).toBeNull();
    expect(sanitizeAnalyticsSearchTerm("GL07 2026 customs")).toBe("gl07 2026 customs");
    expect(sanitizeAnalyticsSearchTerm("https://evil.example.com/phish")).toBeNull();
    expect(sanitizeAnalyticsSearchTerm("eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.abc.def")).toBeNull();
    expect(sanitizeAnalyticsSearchTerm("<script>alert(1)</script>")).toBeNull();
    expect(sanitizeAnalyticsSearchTerm("a")).toBeNull();

    const db = await createMigratedMemoryDb();
    try {
      await recordFirstPartyAnalyticsEvent(db, {
        event: "page_view",
        path: "/jobs?token=secret123&email=user@test.ng#frag",
        visitor_id: "visitor-alpha-1234",
        session_id: "session-alpha-1234",
      });
      await expect(
        recordFirstPartyAnalyticsEvent(db, {
          event: "page_view",
          path: "/forgot-password?token=abc",
          visitor_id: "visitor-alpha-1234",
          session_id: "session-alpha-1234",
        }),
      ).rejects.toThrow(/Invalid event/);
      await recordFirstPartyAnalyticsEvent(db, {
        event: "job_search",
        path: "/search?q=customs",
        visitor_id: "visitor-alpha-1234",
        session_id: "session-alpha-1234",
        search_term: "Customs Service",
      });
      await recordFirstPartyAnalyticsEvent(db, {
        event: "job_search",
        path: "/jobs",
        visitor_id: "visitor-beta-5678",
        session_id: "session-beta-5678",
        search_term: "0803 123 4567",
      });
      await recordFirstPartyAnalyticsEvent(db, {
        event: "job_search",
        path: "/jobs",
        visitor_id: "visitor-beta-5678",
        session_id: "session-beta-5678",
        search_term: "customs service",
      });
      await recordFirstPartyAnalyticsEvent(db, {
        event: "job_search",
        path: "/search",
        visitor_id: "visitor-beta-5678",
        session_id: "session-beta-5678",
        search_term: "leaky@email.com",
      });

      const storedPaths = await db.execute("SELECT path FROM analytics_events");
      for (const r of storedPaths.rows) {
        const p = String((r as Record<string, unknown>).path || "");
        expect(p).not.toContain("?");
        expect(p).not.toContain("#");
        expect(p).not.toContain("secret123");
      }

      const colsRes = await db.execute("PRAGMA table_info(analytics_events)");
      const colNames = colsRes.rows.map((r) => String((r as Record<string, unknown>).name || ""));
      expect(colNames).not.toContain("ip");
      expect(colNames).not.toContain("ip_address");
      expect(colNames).toContain("search_term");

      const report = await getAdminAnalyticsReport(db, "7d");
      expect(Number(report.totals.searches)).toBe(4);
      expect(report.privacy_mode).toBe("aggregate_only_no_ip");
      expect(report.pages.some((p) => String(p.path) === "/jobs")).toBe(true);
      expect(report.search_terms).toEqual([
        { term: "customs service", searches: 2, sessions: 2 },
      ]);
      expect(JSON.stringify(report)).not.toContain("visitor-alpha-1234");
      expect(JSON.stringify(report)).not.toContain("0803");
      expect(JSON.stringify(report)).not.toContain("leaky@email.com");
    } finally {
      db.close();
    }
  });

  it("computes CEO scorecard week-over-week deltas and validates manual revenue CRUD", async () => {
    const db = await createMigratedMemoryDb();
    try {
      await db.execute({
        sql: `INSERT INTO agencies (name, acronym, slug) VALUES ('Nigeria Customs Service', 'NCS', 'ncs')`,
        args: [],
      });
      const agencyId = Number((await db.execute("SELECT id FROM agencies WHERE slug = 'ncs'")).rows[0].id);

      await db.execute({
        sql: `INSERT INTO alerts (title, source_url, status, event_type, closing_date, agency_id, created_at, trust_score, is_verified, verified_at)
              VALUES ('NCS Open 2027', 'https://customs.gov.ng/1', 'APPROVED', 'RECRUITMENT_OPEN', '2099-01-10', ?, datetime('now', '-2 days'), 97, 1, datetime('now', '-2 days')),
                     ('NCS Closed 2025', 'https://customs.gov.ng/2', 'APPROVED', 'RECRUITMENT_CLOSED', '2025-01-10', ?, datetime('now', '-10 days'), 97, 1, datetime('now', '-10 days')),
                     ('NCS Unconfirmed', 'https://customs.gov.ng/3', 'APPROVED', 'RECRUITMENT_OPEN', '2099-01-10', ?, datetime('now', '-1 days'), 70, 0, NULL)`,
        args: [agencyId, agencyId, agencyId],
      });

      await db.execute({
        sql: `INSERT INTO analytics_events (event, path, session_hash, visitor_hash, created_at)
              VALUES ('apply_click', '/jobs/a', 's1', 'v1', datetime('now', '-1 days')),
                     ('apply_click', '/jobs/b', 's2', 'v2', datetime('now', '-1 days')),
                     ('apply_click', '/jobs/a', 's3', 'v3', datetime('now', '-9 days')),
                     ('telegram_click', '/', 's1', 'v1', datetime('now', '-1 days'))`,
        args: [],
      });

      const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());
      const prevWeekDate = new Date(Date.now() - 9 * 86_400_000).toISOString().slice(0, 10);

      await createRevenueEntry(db, {
        periodDate: today,
        sourceLabel: "Google AdSense",
        amountNgn: 150000,
        notes: "Week 1 payout",
        actor: "owner",
        actorId: 1,
      });
      const oldEntry = await createRevenueEntry(db, {
        periodDate: prevWeekDate,
        sourceLabel: "Approved Newsletter Banner",
        amountNgn: 50000,
        notes: "Prev week",
        actor: "owner",
        actorId: 1,
      });

      await expect(
        createRevenueEntry(db, {
          periodDate: "bad-date",
          sourceLabel: "Test",
          amountNgn: 100,
          actor: "owner",
        }),
      ).rejects.toThrow(/YYYY-MM-DD/);

      await expect(
        createRevenueEntry(db, {
          periodDate: today,
          sourceLabel: "Negative",
          amountNgn: -50,
          actor: "owner",
        }),
      ).rejects.toThrow(/between 0/);

      const scorecard = await getCeoScorecard(db);
      expect(scorecard.listings.open).toBe(1);
      expect(scorecard.listings.closed).toBe(1);
      expect(scorecard.listings.unconfirmed).toBe(1);
      expect(scorecard.clicks.apply_clicks_weekly.current).toBe(2);
      expect(scorecard.clicks.apply_clicks_weekly.previous).toBe(1);
      expect(scorecard.clicks.apply_clicks_weekly.delta).toBe(1);
      expect(scorecard.clicks.apply_clicks_weekly.pct_change).toBe(100);
      expect(scorecard.telegram.clicks_weekly.current).toBe(1);
      expect(scorecard.revenue.weekly.current).toBe(150000);
      expect(scorecard.revenue.weekly.previous).toBe(50000);
      expect(scorecard.revenue.weekly.delta).toBe(100000);
      expect(scorecard.revenue.total_ngn).toBe(200000);

      await deleteRevenueEntry(db, oldEntry.id);
      const afterDelete = await getCeoScorecard(db);
      expect(afterDelete.revenue.total_ngn).toBe(150000);
    } finally {
      db.close();
    }
  });

  it("excludes all secrets/auth/PII tables from backup export, records scheduled snapshots, and passes dry-run restore", async () => {
    const db = await createMigratedMemoryDb();
    try {
      await db.execute({
        sql: `INSERT INTO auth_user (username, email, password, is_active, is_staff, is_superuser)
              VALUES ('super_owner', 'owner@example.com', 'pbkdf2_sha256$600000$SALT$SECRETHASH', 1, 1, 1)`,
        args: [],
      });
      await db.execute({
        sql: `INSERT INTO app_settings (setting_key, category, value_type, value_json, updated_by)
              VALUES ('site.brand_note', 'site', 'string', '"ShouldNotLeakAdminSettingsRaw"', 'owner')`,
        args: [],
      });
      await db.execute({
        sql: `INSERT INTO agencies (name, acronym, slug) VALUES ('Nigeria Customs Service', 'NCS', 'ncs')`,
        args: [],
      });
      await db.execute({
        sql: `INSERT INTO audit_logs (action, details, actor, ip_address)
              VALUES ('BACKUP_IP_CHECK', 'login from 198.51.100.42 succeeded for staff_invitee@example.com', 'super_owner', '198.51.100.42')`,
        args: [],
      });

      const exported = await buildRedactedBackupExport(db);
      const rawJson = JSON.stringify(exported);

      for (const secretTable of EXCLUDED_BACKUP_TABLES) {
        expect(Object.prototype.hasOwnProperty.call(exported.tables, secretTable)).toBe(false);
      }
      expect(BACKUP_EXPORT_TABLES).toContain("agencies");
      expect(BACKUP_EXPORT_TABLES).toContain("taxonomies");
      expect(BACKUP_EXPORT_TABLES).toContain("notification_templates");
      expect(exported.redacted_columns).toContain("audit_logs.ip_address");
      expect((exported.tables.audit_logs?.[0] as Record<string, unknown>)?.ip_address).toBeUndefined();
      expect(rawJson).not.toContain("198.51.100.42");
      expect(rawJson).not.toContain("staff_invitee@example.com");
      expect(rawJson).toContain("[REDACTED_EMAIL]");
      expect(rawJson).not.toContain("pbkdf2_sha256");
      expect(rawJson).not.toContain("SECRETHASH");
      expect(rawJson).not.toContain("ShouldNotLeakAdminSettingsRaw");

      const snap = await recordBackupSnapshot(db, {
        triggerMode: "manual",
        actor: "super_owner",
      });
      expect(snap.total_rows).toBeGreaterThanOrEqual(1);
      expect(snap.sha256).toMatch(/^[0-9a-f]{64}$/);

      const dryRunOk = await dryRunBackupRestore(db, {
        snapshotId: snap.id,
        backupPayload: exported as unknown as Record<string, unknown>,
      });
      expect(dryRunOk.ok).toBe(true);
      expect(dryRunOk.checksum_matched).toBe(true);
      expect(dryRunOk.restored_tables).toBeGreaterThan(0);

      const snapshotsAfterVerify = await listBackupSnapshots(db, 10);
      expect(snapshotsAfterVerify[0].status).toBe("verified");
      expect(snapshotsAfterVerify[0].last_dry_run_ok).toBe(true);

      // Tampered checksum or forbidden table fails dry-run fail-closed
      const tampered = { ...exported, sha256: "0".repeat(64) };
      const dryRunBad = await dryRunBackupRestore(db, {
        backupPayload: tampered as unknown as Record<string, unknown>,
      });
      expect(dryRunBad.ok).toBe(false);
      expect(dryRunBad.checksum_matched).toBe(false);

      await expect(
        dryRunBackupRestore(db, {
          backupPayload: {
            ...exported,
            tables: { ...exported.tables, auth_user: [{ username: "x" }] },
          },
        }),
      ).rejects.toThrow(/forbidden table "auth_user"/i);

      // Verify durable background job handler `backup_snapshot_record`
      await enqueueBackgroundJob(db, {
        jobType: "backup_snapshot_record",
        idempotencyKey: "backup-smoke-test-1",
        triggeredBy: "test-runner",
      });
      const workerResult = await runWorkerBatch(db, {
        actor: "test-worker",
        handlers: {
          backup_snapshot_record: async () =>
            (await recordBackupSnapshot(db, {
              triggerMode: "scheduled",
              actor: "ScheduledSnapshotWorker",
            })) as unknown as Record<string, unknown>,
        },
      });
      expect(workerResult.succeeded).toBe(1);
    } finally {
      db.close();
    }
  });
});
