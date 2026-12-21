import { createClient } from "@libsql/client";
import { describe, expect, it } from "vitest";
import { applySqlMigrations, reconcileAdditiveSchemaColumns } from "./schema-migrations";
import {
  checkIndependentReviewerGate,
  computeTrustScoreBreakdown,
  detectEmDashFields,
  evaluateAlertPublishChecklist,
  evaluateBlogPublishChecklist,
  hasLeadingSourceSection,
  issuePreviewToken,
  listPreviewTokens,
  redactPreviewToken,
  revokePreviewToken,
  verifyPreviewToken,
} from "./workflow-gates";
import { redactPreviewTokenFromLog } from "../src/lib/ssr-data";

describe("Phase 3 Gate 1: Verification Evidence, Reviewer Separation & Signed Previews", () => {
  it("computes deterministic trust-score breakdown and verified eligibility", () => {
    const full = computeTrustScoreBreakdown({
      sourceUrl: "https://recruitment.customs.gov.ng/2026",
      domainMatched: true,
      originalPublishedDate: "2026-12-10",
      closingDate: "2027-02-01",
      coverImageUrl: "/api/v1/media/job-cover/0039-GA",
      description: "Full structured description explaining positions, eligibility, and application portal steps clearly.",
      storedTrustScore: 95,
      verifiedThreshold: 90,
    });
    expect(full.computedScore).toBe(100);
    expect(full.effectiveScore).toBe(95);
    expect(full.verifiedEligible).toBe(true);
    expect(full.items.every((i) => i.passed)).toBe(true);

    const low = computeTrustScoreBreakdown({
      sourceUrl: "https://example.com/notice",
      domainMatched: false,
      originalPublishedDate: "",
      closingDate: null,
      coverImageUrl: null,
      description: "Short text",
      storedTrustScore: 70,
      verifiedThreshold: 90,
    });
    expect(low.computedScore).toBe(25);
    expect(low.verifiedEligible).toBe(false);
  });

  it("blocks em dashes, leading Source headings, expired open jobs, and non-Super-Admin cover exceptions", async () => {
    const db = createClient({ url: ":memory:" });
    await applySqlMigrations(db);

    await db.execute({
      sql: `INSERT INTO agencies (id, name, acronym, slug, official_domains, category, vetted_score)
            VALUES (1, 'Nigeria Customs Service', 'NCS', 'ncs', ?, 'Security', 95)`,
      args: [JSON.stringify(["customs.gov.ng"])],
    });
    await db.execute({
      sql: `INSERT INTO alerts (id, agency_id, title, status, source_url, closing_date, original_published_date, deadline, trust_score)
            VALUES (10, 1, 'Nigeria Customs Service Recruitment 2027', 'APPROVED', 'https://customs.gov.ng/n1', '2027-06-30', '2026-12-20', '30 June 2027', 95)`,
      args: [],
    });

    // Em dash + leading Source heading + expired date + missing required cover
    const badChecklist = await evaluateAlertPublishChecklist(db, {
      alert: {
        id: 11,
        agencyId: 1,
        title: "Nigeria Customs Service Recruitment \u2014 2027",
        intro: "Official Source: https://customs.gov.ng/n2",
        description: "Candidate guidelines for application.",
        sourceUrl: "https://customs.gov.ng/n2",
        originalPublishedDate: "2026-12-10",
        closingDate: "2020-01-01",
        eventType: "RECRUITMENT_OPEN",
        trustScore: 95,
      },
      domainMatched: true,
      requireCoverForPublish: true,
      verifiedThreshold: 90,
      actorRole: "administrator",
      coverExceptionRequested: true,
      exceptionReason: "Attempting exception as administrator",
    });

    expect(badChecklist.canPublish).toBe(false);
    expect(badChecklist.emDashFields).toContain("title");
    expect(badChecklist.coverMissingWithExceptionAllowed).toBe(false);
    expect(badChecklist.blockers.some((b) => /em dashes/i.test(b))).toBe(true);
    expect(badChecklist.blockers.some((b) => /leading|beginning/i.test(b) || /Source heading/i.test(b))).toBe(true);
    expect(badChecklist.blockers.some((b) => /in the past/i.test(b))).toBe(true);
    expect(badChecklist.blockers.some((b) => /cover image/i.test(b))).toBe(true);

    // Super Admin with valid cover exception reason >= 10 chars, valid future date, clean text, plus duplicate detection
    const dupAndSuperOverride = await evaluateAlertPublishChecklist(db, {
      alert: {
        id: 12,
        agencyId: 1,
        title: "Nigeria Customs Service Recruitment 2027",
        intro: "NCS is inviting applications from qualified Nigerians.",
        description: "Follow the steps below carefully and never pay anyone.",
        sourceUrl: "https://customs.gov.ng/n3",
        applyUrl: "https://customs.gov.ng/apply",
        originalPublishedDate: "2026-12-20",
        closingDate: "2027-06-30",
        eventType: "RECRUITMENT_OPEN",
        trustScore: 95,
      },
      domainMatched: true,
      requireCoverForPublish: true,
      verifiedThreshold: 90,
      actorRole: "super_admin",
      coverExceptionRequested: true,
      exceptionReason: "Urgent gazette publication before artwork upload completed.",
    });

    expect(dupAndSuperOverride.canPublish).toBe(true);
    expect(dupAndSuperOverride.coverMissingWithExceptionAllowed).toBe(true);
    expect(dupAndSuperOverride.duplicates.map((d) => d.id)).toContain(10);

    expect(detectEmDashFields({ a: "ok", b: "bad \u2014 text" })).toEqual(["b"]);
    expect(hasLeadingSourceSection("Source: https://customs.gov.ng", "Body")).toBe(true);
    expect(hasLeadingSourceSection("Overview paragraph", "Steps below.\nOfficial Source: link")).toBe(false);

    db.close();
  });

  it("enforces D1 independent reviewer separation correctly across solo-owner and strict modes", () => {
    // Non-admin self-approval is always forbidden
    const editorSelf = checkIndependentReviewerGate({
      entityType: "alert",
      createdById: 42,
      actingUserId: 42,
      actingRole: "editor",
      requireIndependentReviewer: false,
    });
    expect(editorSelf.allowed).toBe(false);
    expect(editorSelf.code).toBe("INDEPENDENT_REVIEWER_REQUIRED");

    // Solo Super Admin allowed when strict setting is disabled
    const superSoloDefault = checkIndependentReviewerGate({
      entityType: "alert",
      createdById: 1,
      actingUserId: 1,
      actingRole: "super_admin",
      requireIndependentReviewer: false,
    });
    expect(superSoloDefault.allowed).toBe(true);
    expect(superSoloDefault.soloOwnerPublish).toBe(true);

    // Author == reviewer denied even for Super Admin when strict two-person setting is enabled
    const superStrictBlocked = checkIndependentReviewerGate({
      entityType: "blog_post",
      createdById: 1,
      actingUserId: 1,
      actingRole: "super_admin",
      requireIndependentReviewer: true,
    });
    expect(superStrictBlocked.allowed).toBe(false);
    expect(superStrictBlocked.code).toBe("INDEPENDENT_REVIEWER_REQUIRED");

    // Different reviewer passes even under strict two-person mode
    const differentReviewer = checkIndependentReviewerGate({
      entityType: "blog_post",
      createdById: 1,
      actingUserId: 2,
      actingRole: "administrator",
      requireIndependentReviewer: true,
    });
    expect(differentReviewer.allowed).toBe(true);
    expect(differentReviewer.soloOwnerPublish).toBe(false);
  });

  it("issues, verifies, tracks views, rejects tampering/mismatch, and revokes D4 signed preview tokens", async () => {
    const db = createClient({ url: ":memory:" });
    await applySqlMigrations(db);

    const issued = await issuePreviewToken(db, {
      entityType: "alert",
      entityId: 39,
      actorId: 1,
      actorName: "owner",
      ttlHours: 24,
    });
    expect(issued.id).toBeGreaterThan(0);
    expect(issued.token).toContain(".");

    const ok = await verifyPreviewToken(db, issued.token, "alert", 39);
    expect(ok.valid).toBe(true);

    // Wrong entity_id or entity_type rejected
    expect((await verifyPreviewToken(db, issued.token, "alert", 40)).valid).toBe(false);
    expect((await verifyPreviewToken(db, issued.token, "blog_post", 39)).valid).toBe(false);

    // Tampered token rejected
    expect((await verifyPreviewToken(db, `${issued.token}tamper`, "alert", 39)).valid).toBe(false);

    const listed = await listPreviewTokens(db, "alert", 39);
    expect(listed.length).toBe(1);
    expect(listed[0].accessCount).toBe(1);
    expect(listed[0].isActive).toBe(true);

    await revokePreviewToken(db, issued.id);
    const afterRevoke = await verifyPreviewToken(db, issued.token, "alert", 39);
    expect(afterRevoke.valid).toBe(false);
    expect(afterRevoke.reason).toBe("revoked");

    db.close();
  });

  it("upgrades legacy pre-0014 alerts and blog_posts tables idempotently without losing or overwriting rows", async () => {
    const db = createClient({ url: ":memory:" });
    await db.executeMultiple(`
      CREATE TABLE alerts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        source_url TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'PENDING',
        agency_id INTEGER,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE blog_posts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        slug TEXT NOT NULL UNIQUE,
        is_published INTEGER NOT NULL DEFAULT 0,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );
      INSERT INTO alerts (id, title, source_url, status) VALUES
        (1, 'Approved Alert', 'https://customs.gov.ng/1', 'APPROVED'),
        (2, 'Pending Alert', 'https://customs.gov.ng/2', 'PENDING'),
        (3, 'Rejected Alert', 'https://customs.gov.ng/3', 'REJECTED');
      INSERT INTO blog_posts (id, title, slug, is_published) VALUES
        (1, 'Published Post', 'pub-post', 1),
        (2, 'Draft Post', 'draft-post', 0);
    `);

    const first = await reconcileAdditiveSchemaColumns(db);
    expect(first.addedColumns).toContain("alerts.workflow_status");
    expect(first.addedColumns).toContain("blog_posts.workflow_status");

    const alertRows = (await db.execute("SELECT id, workflow_status FROM alerts ORDER BY id ASC")).rows;
    expect(alertRows.map((r) => r.workflow_status)).toEqual(["published", "draft", "archived"]);

    const blogRows = (await db.execute("SELECT id, workflow_status FROM blog_posts ORDER BY id ASC")).rows;
    expect(blogRows.map((r) => r.workflow_status)).toEqual(["published", "draft"]);

    // Subsequent edit preserved across full migration application & repeat runs
    await db.execute("UPDATE alerts SET workflow_status = 'in_review' WHERE id = 2");
    const second = await applySqlMigrations(db);
    expect(second.reconciliation.addedColumns).not.toContain("alerts.workflow_status");
    expect(second.reconciliation.addedColumns).not.toContain("blog_posts.workflow_status");
    const third = await applySqlMigrations(db);
    expect(third.reconciliation.addedColumns.length).toBe(0);
    const afterThird = (await db.execute("SELECT workflow_status FROM alerts WHERE id = 2")).rows[0];
    expect(afterThird.workflow_status).toBe("in_review");

    db.close();
  });

  it("enforces blog em-dash + cover gates and redacts preview_token from logs", () => {
    const emFail = evaluateBlogPublishChecklist({
      title: "NNPC Alert \u2014 Update",
      excerpt: "Clean summary",
      content: "Body copy \u2014 more text",
      requireCoverForPublish: true,
      actorRole: "administrator",
      coverExceptionRequested: true,
      exceptionReason: "Administrator trying exception",
    });
    expect(emFail.canPublish).toBe(false);
    expect(emFail.emDashFields).toEqual(["title", "content"]);
    expect(emFail.coverMissingWithExceptionAllowed).toBe(false);
    expect(emFail.blockers.some((b) => /cover image/i.test(b))).toBe(true);

    const superOverrideOk = evaluateBlogPublishChecklist({
      title: "Clean Article Title",
      excerpt: "Clean summary",
      content: "Clean Markdown body content.",
      requireCoverForPublish: true,
      actorRole: "super_admin",
      coverExceptionRequested: true,
      exceptionReason: "Emergency editorial note before artwork is uploaded.",
    });
    expect(superOverrideOk.canPublish).toBe(true);

    const rawSecret = "eyJ2IjoxfQ.abcdef123456_sig";
    const redactedServer = redactPreviewToken(
      new Error(`SSR failed on /api/v1/jobs/0039-GA?preview_token=${rawSecret}&foo=bar`),
    );
    expect(redactedServer).toContain("preview_token=[REDACTED]");
    expect(redactedServer).not.toContain(rawSecret);

    const redactedEncoded = redactPreviewTokenFromLog(
      `/jobs/0039-GA%3Fpreview_token%3D${rawSecret}`,
    );
    expect(redactedEncoded).toContain("[REDACTED]");
    expect(redactedEncoded).not.toContain(rawSecret);

    const redactedJson = redactPreviewToken({ preview_token: rawSecret, id: 12 });
    expect(redactedJson).toContain('"preview_token":"[REDACTED]"');
    expect(redactedJson).not.toContain(rawSecret);
  });
});
