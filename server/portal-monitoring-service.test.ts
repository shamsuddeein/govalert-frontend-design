import { createClient } from "@libsql/client";
import { describe, expect, it } from "vitest";
import { applySqlMigrations } from "./schema-migrations";
import {
  checkAlertOfficialLinksById,
  checkPortalHealthById,
  listLinkCheckReport,
  runAlertLinkCheckBatch,
  runPortalHealthBatch,
  safeProbePublicUrl,
  type ProbeDnsLookup,
} from "./portal-monitoring-service";

const publicLookup: ProbeDnsLookup = async () => [{ address: "104.26.10.228", family: 4 }];
const privateLookup: ProbeDnsLookup = async () => [{ address: "10.0.0.15", family: 4 }];
const metadataLookup: ProbeDnsLookup = async () => [{ address: "169.254.169.254", family: 4 }];

async function createMigratedDb() {
  const db = createClient({ url: ":memory:" });
  await applySqlMigrations(db);
  return db;
}

describe("Gate 5 Active Portal Monitoring & Report-Only Link Checker", () => {
  it("blocks http://, localhost, private IPs, metadata IPs, DNS rebinds, and unsafe manual redirects", async () => {
    let fetchCalls = 0;
    const countingFetch = (async () => {
      fetchCalls += 1;
      return new Response("ok", { status: 200 });
    }) as typeof fetch;

    const rHttp = await safeProbePublicUrl("http://careers.customs.gov.ng/", {
      fetchImpl: countingFetch,
      lookupImpl: publicLookup,
    });
    expect(rHttp.status).toBe("blocked_ssrf");

    const rLocal = await safeProbePublicUrl("https://127.0.0.1/secret", {
      fetchImpl: countingFetch,
      lookupImpl: publicLookup,
    });
    expect(rLocal.status).toBe("blocked_ssrf");

    const rDnsPrivate = await safeProbePublicUrl("https://internal.customs.gov.ng/", {
      fetchImpl: countingFetch,
      lookupImpl: privateLookup,
    });
    expect(rDnsPrivate.status).toBe("blocked_ssrf");

    const rDnsMeta = await safeProbePublicUrl("https://meta.customs.gov.ng/", {
      fetchImpl: countingFetch,
      lookupImpl: metadataLookup,
    });
    expect(rDnsMeta.status).toBe("blocked_ssrf");

    expect(fetchCalls).toBe(0);

    const hopTargets: string[] = [];
    const redirectFetch = (async (input: RequestInfo | URL) => {
      hopTargets.push(String(input));
      return new Response(null, {
        status: 302,
        headers: { location: "http://169.254.169.254/latest/meta-data" },
      });
    }) as typeof fetch;

    const rRedirectSsrf = await safeProbePublicUrl("https://portal.customs.gov.ng/start", {
      fetchImpl: redirectFetch,
      lookupImpl: publicLookup,
    });
    expect(rRedirectSsrf.status).toBe("blocked_ssrf");
    expect(hopTargets).toEqual(["https://portal.customs.gov.ng/start"]);
  });

  it("monitors portal health safely, computes uptime & change hashes, and avoids storing raw HTML", async () => {
    const db = await createMigratedDb();
    try {
      const agRes = await db.execute(
        "INSERT INTO agencies (name, acronym, slug, category, is_active) VALUES ('Nigeria Customs Service', 'NCS', 'ncs-test', 'SECURITY', 1)",
      );
      const agencyId = Number(agRes.lastInsertRowid);
      const pRes = await db.execute({
        sql: "INSERT INTO portals (name, url, agency_id, is_active, status) VALUES ('NCS Careers', 'https://recruitment.customs.gov.ng', ?, 1, 'unknown')",
        args: [agencyId],
      });
      const portalId = Number(pRes.lastInsertRowid);

      let bodyVersion = "Portal Open v1";
      const okFetch = (async () => new Response(bodyVersion, { status: 200 })) as typeof fetch;

      const first = await checkPortalHealthById(db, portalId, {
        checkedBy: "tester",
        fetchImpl: okFetch,
        lookupImpl: publicLookup,
      });
      expect(first).not.toBeNull();
      expect(first!.portalStatus).toBe("online");
      expect(first!.healthStatus).toBe("HEALTHY");
      expect(first!.hasChange).toBe(false);
      expect(first!.uptimePercentage).toBe(100);

      bodyVersion = "Portal Updated v2";
      const second = await checkPortalHealthById(db, portalId, {
        checkedBy: "tester",
        fetchImpl: okFetch,
        lookupImpl: publicLookup,
      });
      expect(second!.hasChange).toBe(true);

      const failFetch = (async () => new Response("Unavailable", { status: 503 })) as typeof fetch;
      const third = await checkPortalHealthById(db, portalId, {
        checkedBy: "tester",
        fetchImpl: failFetch,
        lookupImpl: publicLookup,
      });
      expect(third!.portalStatus).toBe("maintenance");
      expect(third!.consecutiveFailures).toBe(1);

      const downFetch = (async () => new Response("Not Found", { status: 404 })) as typeof fetch;
      const fourth = await checkPortalHealthById(db, portalId, {
        checkedBy: "tester",
        fetchImpl: downFetch,
        lookupImpl: publicLookup,
      });
      expect(fourth!.portalStatus).toBe("offline");
      expect(fourth!.healthStatus).toBe("DOWN");
      expect(fourth!.consecutiveFailures).toBe(2);

      const snapRows = await db.execute({
        sql: "SELECT raw_content, status_code, has_change FROM snapshots WHERE portal_id = ? ORDER BY id ASC",
        args: [portalId],
      });
      expect(snapRows.rows).toHaveLength(4);
      expect(snapRows.rows.every((r) => r.raw_content === null || r.raw_content === '')).toBe(true);
      expect(Number(snapRows.rows[1].has_change)).toBe(1);

      const batch = await runPortalHealthBatch(db, {
        limit: 5,
        fetchImpl: okFetch,
        lookupImpl: publicLookup,
      });
      expect(batch.checked).toBe(1);
      expect(batch.online).toBe(1);
    } finally {
      db.close();
    }
  });

  it("runs official link checks strictly report-only without altering alerts.status or verification", async () => {
    const db = await createMigratedDb();
    try {
      const agRes = await db.execute(
        "INSERT INTO agencies (name, acronym, slug, category, is_active) VALUES ('Federal Civil Service', 'FCSC', 'fcsc-test', 'CIVIL_SERVICE', 1)",
      );
      const agencyId = Number(agRes.lastInsertRowid);
      const a1 = await db.execute({
        sql: "INSERT INTO alerts (title, source_url, apply_url, agency_id, status, is_verified, trust_score) VALUES ('FCSC Ok Role', 'https://fedcivilservice.gov.ng/ok', 'https://fedcivilservice.gov.ng/apply', ?, 'APPROVED', 1, 95)",
        args: [agencyId],
      });
      const a2 = await db.execute({
        sql: "INSERT INTO alerts (title, source_url, agency_id, status, is_verified, trust_score) VALUES ('FCSC Broken Role', 'https://fedcivilservice.gov.ng/gone', ?, 'APPROVED', 1, 95)",
        args: [agencyId],
      });

      const mockFetch = (async (input: RequestInfo | URL) => {
        const u = String(input);
        if (u.endsWith("/gone")) return new Response("Missing", { status: 404 });
        return new Response("Live", { status: 200 });
      }) as typeof fetch;

      const single = await checkAlertOfficialLinksById(db, Number(a1.lastInsertRowid), {
        checkedBy: "editor",
        fetchImpl: mockFetch,
        lookupImpl: publicLookup,
      });
      expect(single?.checked).toBe(2);

      const batch = await runAlertLinkCheckBatch(db, {
        limit: 10,
        checkedBy: "scheduler",
        fetchImpl: mockFetch,
        lookupImpl: publicLookup,
      });
      expect(batch.alerts_scanned).toBe(2);
      expect(batch.ok).toBe(2);
      expect(batch.broken).toBe(1);

      const brokenAlert = (
        await db.execute({
          sql: "SELECT status, is_verified FROM alerts WHERE id = ?",
          args: [Number(a2.lastInsertRowid)],
        })
      ).rows[0];
      expect(String(brokenAlert.status)).toBe("APPROVED");
      expect(Number(brokenAlert.is_verified)).toBe(1);

      const brokenReport = await listLinkCheckReport(db, { status: "broken", limit: 20 });
      expect(brokenReport.summary.total).toBe(3);
      expect(brokenReport.summary.ok).toBe(2);
      expect(brokenReport.summary.broken).toBe(1);
      expect(brokenReport.results).toHaveLength(1);
      expect(brokenReport.results[0].http_status).toBe(404);
      expect(brokenReport.results[0].entity_ref).toBe(`${String(Number(a2.lastInsertRowid)).padStart(4, "0")}-GA`);
    } finally {
      db.close();
    }
  });
});
