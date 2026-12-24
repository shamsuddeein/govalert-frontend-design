import { describe, expect, it, vi } from "vitest";
import { createClient } from "@libsql/client";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { rm } from "node:fs/promises";
import {
  AGENCY_STATUS_UPDATE_ENTRIES,
  getAgencyStatusUpdate,
  getRelatedAgencyStatusLinks,
} from "../src/lib/agencyStatusUpdates";
import { validateAndSanitizeAgency } from "../src/lib/api";
import { applySqlMigrations } from "./schema-migrations";
import {
  ContentVersionError,
  ensureContentVersioningSchema,
  recordContentVersion,
  restoreContentVersion,
  snapshotAgencyStatusHubRecord,
} from "./content-versions";
import { TursoMediaStorageAdapter } from "./media-storage";

async function setupIsolatedStatusHubsModule(tag: string) {
  const dbPath = join(tmpdir(), `status-hubs-${tag}-${process.pid}-${Date.now()}.db`);
  const dbUrl = `file:${dbPath}`;
  vi.stubEnv("TURSO_DATABASE_URL", dbUrl);
  vi.stubEnv("TURSO_AUTH_TOKEN", "");
  vi.resetModules();

  const dbMod = await import("../db/index");
  await applySqlMigrations(dbMod.client);
  const contentMod = await import("./content-system");
  const sitemapMod = await import("./sitemap");

  return {
    dbPath,
    dbUrl,
    dbClient: dbMod.client,
    contentMod,
    sitemapMod,
    async cleanup() {
      dbMod.client.close();
      vi.unstubAllEnvs();
      await Promise.all([
        rm(dbPath, { force: true }).catch(() => {}),
        rm(`${dbPath}-wal`, { force: true }).catch(() => {}),
        rm(`${dbPath}-shm`, { force: true }).catch(() => {}),
      ]);
    },
  };
}

const REQUIRED_BACKFILL_SLUGS = [
  "inec",
  "efcc",
  "npf",
  "army",
  "ncs",
  "frsc",
  "adsphcda",
  "nysc",
  "jamb",
  "cdcfib",
  "unizik",
  "mouau",
  "ogunteach",
  "asceta",
  "fuek",
  "kaduna-subeb",
];

describe("Phase 2 Gate 3: Agency & Candidate Status Hubs DB Backfill, Versioning & Fallbacks", () => {
  it("backfills every checked status hub idempotently without overwriting existing Admin edits", async () => {
    const entries = Object.entries(AGENCY_STATUS_UPDATE_ENTRIES);
    const expectedCount = entries.length;
    expect(expectedCount).toBeGreaterThanOrEqual(REQUIRED_BACKFILL_SLUGS.length);
    for (const slug of REQUIRED_BACKFILL_SLUGS) {
      expect(AGENCY_STATUS_UPDATE_ENTRIES[slug]).toBeTruthy();
    }

    const iso = await setupIsolatedStatusHubsModule("idempotent");
    try {
      const client = iso.dbClient;

      // Seed matching agencies for a subset and verify agency_id links cleanly without failing for unseeded slugs
      await client.execute({
        sql: `INSERT INTO agencies (name, acronym, slug, official_domains, category, description)
              VALUES ('Nigeria Police Force', 'NPF', 'npf', '[]', 'Security', 'NPF desc'),
                     ('Joint Admissions and Matriculation Board', 'JAMB', 'jamb', '[]', 'Education', 'JAMB desc')`,
        args: [],
      });

      // Pre-seed a custom Admin-edited EFCC hub BEFORE backfill runs -> must NEVER be overwritten
      await client.execute({
        sql: `INSERT INTO agency_status_hubs (
                agency_slug, checked_date, checked_label, headline, summary,
                official_portal_url, seo_title, seo_description, updated_by
              ) VALUES (
                'efcc', '2026-12-30', 'Checked 30 Dec 2026',
                'Admin Edited EFCC Headline',
                'Custom Admin summary preserved over code.',
                'https://efcc.gov.ng',
                'Custom Admin SEO Title',
                'Custom Admin SEO Desc',
                'owner'
              )`,
        args: [],
      });

      const first = await iso.contentMod.runStatusHubsBackfill(client);
      expect(first.hubsTotal).toBe(expectedCount);
      expect(first.hubsInserted).toBe(expectedCount - 1);
      // Kaduna SUBEB + NASIMS (cutover stage 2 seed, 24 Dec 2026).
      expect(first.agenciesSeeded).toBe(2);
      const nasimsAgency = (
        await client.execute("SELECT name, acronym, official_domains, description FROM agencies WHERE slug = 'nasims'")
      ).rows[0];
      expect(nasimsAgency?.acronym).toBe("NASIMS");
      expect(String(nasimsAgency?.official_domains)).toContain("nsipa.gov.ng");
      expect(String(nasimsAgency?.description)).toContain("NSIPA is the parent agency");

      const subebAgency = (
        await client.execute("SELECT name, acronym, official_domains, description FROM agencies WHERE slug = 'kaduna-subeb'")
      ).rows[0];
      expect(subebAgency?.name).toBe("Kaduna State Universal Basic Education Board");
      expect(String(subebAgency?.official_domains)).toContain("portal.subeb.kdsg.gov.ng");

      const subebHub = (
        await client.execute("SELECT headline, summary, seo_title, official_portal_url, faqs_json, guide_links_json FROM agency_status_hubs WHERE agency_slug = 'kaduna-subeb'")
      ).rows[0];
      expect(String(subebHub?.headline)).toContain("open now");
      expect(String(subebHub?.headline)).toContain("3 Jan 2027");
      expect(String(subebHub?.summary)).toContain("40 years of age or below");
      expect(String(subebHub?.official_portal_url)).toBe("https://portal.subeb.kdsg.gov.ng");
      expect(String(subebHub?.seo_title)).toContain("Kaduna SUBEB");
      expect(String(subebHub?.faqs_json)).toContain("40 years of age or below");
      expect(String(subebHub?.guide_links_json)).toContain("kaduna-subeb-recruitment-2026-opens-21-december");

      const efccRow = (
        await client.execute(
          "SELECT headline, checked_date, seo_title, updated_by FROM agency_status_hubs WHERE agency_slug = 'efcc'",
        )
      ).rows[0];
      expect(efccRow?.headline).toBe("Admin Edited EFCC Headline");
      expect(efccRow?.checked_date).toBe("2026-12-30");
      expect(efccRow?.seo_title).toBe("Custom Admin SEO Title");
      expect(efccRow?.updated_by).toBe("owner");

      for (const [slug, expectedHub] of entries) {
        if (slug === "efcc") continue;
        const row = (
          await client.execute({
            sql: "SELECT * FROM agency_status_hubs WHERE agency_slug = ? LIMIT 1",
            args: [slug],
          })
        ).rows[0];
        expect(row).toBeTruthy();
        expect(row?.headline).toBe(expectedHub.headline);
        expect(row?.checked_date).toBe(expectedHub.checkedDate);
        expect(Number(row?.applications_open)).toBe(expectedHub.applicationsOpen ? 1 : 0);
        expect(Number(row?.candidate_hub)).toBe(expectedHub.candidateHub ? 1 : 0);
        const parsedFaqs = JSON.parse(String(row?.faqs_json || "[]"));
        expect(parsedFaqs.length).toBe(expectedHub.faqs.length);
      }

      const npfRow = (
        await client.execute("SELECT agency_id FROM agency_status_hubs WHERE agency_slug = 'npf'")
      ).rows[0];
      expect(Number(npfRow?.agency_id)).toBeGreaterThan(0);

      // Add EFCC agency later -> second pass links agency_id without re-inserting or overwriting custom headline
      await client.execute(
        "INSERT INTO agencies (name, acronym, slug, official_domains, category, description) VALUES ('EFCC', 'EFCC', 'efcc', '[]', 'Security', 'EFCC desc')",
      );
      const second = await iso.contentMod.runStatusHubsBackfill(client);
      expect(second.hubsInserted).toBe(0);
      expect(second.agenciesLinked).toBe(1);

      const third = await iso.contentMod.runStatusHubsBackfill(client);
      expect(third).toEqual({
        hubsInserted: 0,
        agenciesSeeded: 0,
        agenciesLinked: 0,
        hubsTotal: expectedCount,
      });
    } finally {
      await iso.cleanup();
    }
  }, 25000);

  it("ensureContentMigrated records v4 marker once, seeds kaduna-subeb agency+portal+hub, preserves Admin edits across restarts, and feeds sitemap lastmod while keeping URLs unchanged", async () => {
    const iso = await setupIsolatedStatusHubsModule("v4-marker-sitemap");
    try {
      await iso.dbClient.execute({
        sql: `INSERT INTO agencies (name, acronym, slug, official_domains, category, description, is_active, updated_at)
              VALUES ('Independent National Electoral Commission', 'INEC', 'inec', '[]', 'Governance', 'INEC desc', 1, '2026-07-01T00:00:00Z')`,
        args: [],
      });

      const mig1 = await iso.contentMod.ensureContentMigrated();
      expect(mig1.migrated).toBe(true);

      const markerRes = await iso.dbClient.execute({
        sql: "SELECT name FROM content_migrations WHERE name = ? LIMIT 1",
        args: [iso.contentMod.BACKFILL_V4_STATUS_HUBS_MARKER],
      });
      expect(markerRes.rows.length).toBe(1);

      const subebPortal = (
        await iso.dbClient.execute(
          `SELECT p.url FROM portals p JOIN agencies a ON a.id = p.agency_id WHERE a.slug = 'kaduna-subeb' LIMIT 1`,
        )
      ).rows[0];
      expect(subebPortal?.url).toBe("https://portal.subeb.kdsg.gov.ng");

      // Update INEC & Kaduna SUBEB directly in DB (simulating Admin edits) -> sitemap must reflect them and backfill must not overwrite
      await iso.dbClient.execute({
        sql: "UPDATE agency_status_hubs SET checked_date = '2026-12-29', headline = 'Admin Updated INEC Headline', updated_by = 'editor1' WHERE agency_slug = 'inec'",
        args: [],
      });
      await iso.dbClient.execute({
        sql: "UPDATE agency_status_hubs SET checked_date = '2026-12-28', headline = 'Admin Updated Kaduna SUBEB Headline', applications_open = 1, updated_by = 'editor1' WHERE agency_slug = 'kaduna-subeb'",
        args: [],
      });

      const xmlRes = await iso.sitemapMod.handleSitemapRequest();
      expect(xmlRes.status).toBe(200);
      const xml = await xmlRes.text();
      expect(xml).toContain("<loc>https://www.recruitmentalert.com.ng/agencies/inec</loc>\n    <lastmod>2026-12-29</lastmod>");
      expect(xml).toContain("<loc>https://www.recruitmentalert.com.ng/agencies/kaduna-subeb</loc>\n    <lastmod>2026-12-28</lastmod>");

      // Simulate restart on same DB & explicit repeat runStatusHubsBackfill -> Admin edits preserved
      await iso.contentMod.runStatusHubsBackfill(iso.dbClient);
      iso.dbClient.close();
      vi.resetModules();
      vi.stubEnv("TURSO_DATABASE_URL", iso.dbUrl);
      vi.stubEnv("TURSO_AUTH_TOKEN", "");
      const dbMod2 = await import("../db/index");
      const contentMod2 = await import("./content-system");
      const mig2 = await contentMod2.ensureContentMigrated();
      expect(mig2.migrated).toBe(false);

      const inecAfter = (
        await dbMod2.client.execute(
          "SELECT headline, checked_date FROM agency_status_hubs WHERE agency_slug = 'inec'",
        )
      ).rows[0];
      expect(inecAfter?.headline).toBe("Admin Updated INEC Headline");
      expect(inecAfter?.checked_date).toBe("2026-12-29");

      const subebAfter = (
        await dbMod2.client.execute(
          "SELECT headline, applications_open FROM agency_status_hubs WHERE agency_slug = 'kaduna-subeb'",
        )
      ).rows[0];
      expect(subebAfter?.headline).toBe("Admin Updated Kaduna SUBEB Headline");
      expect(Number(subebAfter?.applications_open)).toBe(1);
      dbMod2.client.close();
    } finally {
      await iso.cleanup();
    }
  }, 25000);

  it("snapshots & restores agency_status_hub versions cleanly and preserves code fallback when DB has no hub", async () => {
    const client = createClient({ url: ":memory:" });
    await applySqlMigrations(client);
    await ensureContentVersioningSchema(client);
    const mediaStorage = new TursoMediaStorageAdapter(client);
    await mediaStorage.ensureSchema();

    await client.execute({
      sql: `INSERT INTO agency_status_hubs (
              id, agency_slug, checked_date, checked_label, headline, summary,
              official_portal_label, official_portal_url, seo_title, seo_description,
              faqs_json, guide_links_json, related_slugs_json, is_active
            ) VALUES (
              1, 'efcc', '2026-12-15', 'Checked 15 Dec 2026',
              'V1 EFCC Headline', 'V1 Summary',
              'recruitment.efcc.gov.ng', 'https://recruitment.efcc.gov.ng',
              'V1 SEO Title', 'V1 SEO Desc',
              '[{"question":"Q1","answer":"A1"}]',
              '[{"slug":"documents-to-prepare-before-government-recruitment","label":"Docs"}]',
              '["icpc","ndlea"]',
              1
            )`,
      args: [],
    });

    const v1Row = (await client.execute("SELECT * FROM agency_status_hubs WHERE id = 1")).rows[0] as Record<
      string,
      unknown
    >;
    const snap1 = snapshotAgencyStatusHubRecord(v1Row);
    expect(snap1.faqs).toEqual([{ question: "Q1", answer: "A1" }]);
    expect(snap1.related_slugs).toEqual(["icpc", "ndlea"]);

    await recordContentVersion(client, {
      entityType: "agency_status_hub",
      entityId: 1,
      action: "CREATED",
      actor: "owner",
      afterSnapshot: snap1,
    });

    await client.execute({
      sql: `UPDATE agency_status_hubs
            SET headline = 'V2 Edited Headline', checked_date = '2026-12-22', seo_title = 'V2 SEO', is_active = 0
            WHERE id = 1`,
      args: [],
    });

    const restored = await restoreContentVersion(client, {
      entityType: "agency_status_hub",
      entityId: 1,
      targetVersion: 1,
      actor: "owner",
      reason: "Revert status hub headline and SEO",
      mediaStorage,
      requireCoverForPublish: false,
      verifiedTrustThreshold: 90,
    });
    expect(restored.afterSnapshot.headline).toBe("V1 EFCC Headline");
    expect(restored.afterSnapshot.seo_title).toBe("V1 SEO Title");
    expect(restored.afterSnapshot.is_active).toBe(true);
    expect(restored.restoredStatus).toBe("ACTIVE");

    // Corrupt snapshot validation fails closed
    await client.execute({
      sql: `INSERT INTO agency_status_hubs (id, agency_slug, checked_date, checked_label, headline, summary)
            VALUES (2, 'bad-hub', '2026-12-15', 'Checked', 'OK', 'OK')`,
      args: [],
    });
    await recordContentVersion(client, {
      entityType: "agency_status_hub",
      entityId: 2,
      action: "CREATED",
      actor: "owner",
      afterSnapshot: {
        id: 2,
        agency_slug: "bad-hub",
        checked_date: "not-a-date",
        checked_label: "Checked",
        headline: "OK",
        summary: "OK",
      },
    });
    await expect(
      restoreContentVersion(client, {
        entityType: "agency_status_hub",
        entityId: 2,
        targetVersion: 1,
        actor: "owner",
        mediaStorage,
        requireCoverForPublish: false,
        verifiedTrustThreshold: 90,
      }),
    ).rejects.toBeInstanceOf(ContentVersionError);

    // Client fallback verification: when DB returns status_hub: null & status_hub_disabled: false, code fallback applies
    const sanitizedFallback = validateAndSanitizeAgency({
      id: 10,
      name: "EFCC",
      acronym: "EFCC",
      slug: "efcc",
      description: "Desc",
      category: "Security",
      portal_url: "",
      jobs_available: 0,
      status_hub: null,
      status_hub_disabled: false,
    });
    expect(sanitizedFallback?.status_hub).toBeNull();
    expect(sanitizedFallback?.status_hub_disabled).toBe(false);
    expect(getAgencyStatusUpdate(sanitizedFallback?.slug)?.headline).toBeTruthy();
    expect(getRelatedAgencyStatusLinks(sanitizedFallback?.slug).length).toBeGreaterThan(0);

    client.close();
  });
});
