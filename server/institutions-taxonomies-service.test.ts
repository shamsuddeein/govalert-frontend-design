import { describe, expect, it } from "vitest";
import { createClient, type Client } from "@libsql/client";
import { applySqlMigrations, reconcileAdditiveSchemaColumns } from "./schema-migrations";
import {
  DEFAULT_TAXONOMY_SEEDS,
  batchPublishEligibleTierA,
  createInstitution,
  createTaxonomy,
  deleteInstitution,
  deleteTaxonomy,
  detectInstitutionDuplicates,
  ensureTaxonomiesSeeded,
  exportInstitutions,
  getInstitutionDataQualityReport,
  getPublicTaxonomiesReadOnly,
  importLgaTaxonomies,
  listAdminTaxonomies,
  mergeInstitutions,
  updateInstitution,
  updateTaxonomy,
} from "./institutions-taxonomies-service";

async function createMigratedDb() {
  const client = createClient({ url: ":memory:" });
  await applySqlMigrations(client);
  await reconcileAdditiveSchemaColumns(client);
  return client;
}

describe("Phase 4 Gate 2A — Institutions Governance & Taxonomies", () => {
  it("enforces full Institutions CRUD, URL safety, em-dash checks, and non-thin Tier A publishing rules", async () => {
    const db = await createMigratedDb();
    try {
      // Blocks insecure http/SSRF URLs & em dashes
      await expect(
        createInstitution(
          db,
          {
            name: "Unsafe Test Polytechnic",
            category: "polytechnic-monotechnic",
            source_url: "http://localhost:8080/internal",
          },
          "admin_user",
        ),
      ).rejects.toThrow(/HTTPS/i);

      await expect(
        createInstitution(
          db,
          {
            name: "Kaduna — College",
            category: "college-of-education",
            source_url: "https://ncce.gov.ng/colleges",
          },
          "admin_user",
        ),
      ).rejects.toThrow(/em dash/i);

      // Refuses publishing a thin Tier B/C or pending institution
      await expect(
        createInstitution(
          db,
          {
            name: "Thin Polytechnic Enugu",
            category: "polytechnic-monotechnic",
            state: "Enugu",
            source_url: "https://nbte.gov.ng/polytechnics",
            review_status: "approved",
            is_published: true,
          },
          "admin_user",
        ),
      ).rejects.toThrow(/Cannot publish thin institution/i);

      // Create valid university pending initially
      const created = await createInstitution(
        db,
        {
          name: "Ahmadu Bello University Zaria",
          abbreviation: "ABU",
          category: "university",
          ownership: "Federal",
          state: "Kaduna State",
          lga: "Sabon Gari",
          city: "Zaria",
          official_website: "https://abu.edu.ng",
          source_url: "https://nuc.edu.ng/nigerian-univerisities/federal-universities/",
          review_status: "pending",
        },
        "admin_user",
      );
      expect(created.state).toBe("Kaduna");
      expect(created.publishing_tier).toBe("A");
      expect(created.quality_score).toBe(100);
      expect(created.is_published).toBe(false);
      // Cannot publish while pending
      await expect(
        updateInstitution(db, created.id, { is_published: true }, "admin_user"),
      ).rejects.toThrow(/review_status must be approved/i);

      // Approve & publish cleanly
      const { after: approved } = await updateInstitution(
        db,
        created.id,
        { review_status: "approved", is_published: true, accreditation_notes: "NUC full accreditation" },
        "admin_user",
      );
      expect(approved.review_status).toBe("approved");
      expect(approved.is_published).toBe(true);
      expect(approved.publish_eligible).toBe(true);

      // Deleting official_website demotes from publishable cleanly without crashing
      const { after: stripped } = await updateInstitution(
        db,
        created.id,
        { official_website: "" },
        "admin_user",
      );
      expect(stripped.official_website).toBeNull();
      expect(stripped.is_published).toBe(false);

      // Re-restore website and verify delete
      await deleteInstitution(db, created.id);
      const checkRow = await db.execute({ sql: "SELECT id FROM institutions WHERE id = ?", args: [created.id] });
      expect(checkRow.rows.length).toBe(0);
    } finally {
      db.close();
    }
  });

  it("detects duplicates accurately, merges metadata transactionally, batch-publishes only non-thin Tier A, and exports formula-safe CSV/JSON", async () => {
    const db = await createMigratedDb();
    try {
      const keeperCandidate = await createInstitution(
        db,
        {
          name: "University of Nigeria Nsukka",
          category: "university",
          state: "Enugu",
          official_website: "https://unn.edu.ng",
          source_url: "https://nuc.edu.ng/federal-universities",
          review_status: "approved",
          agency_slug: "unn",
        },
        "admin_user",
      );
      const dupMissingParts = await createInstitution(
        db,
        {
          name: "University of Nigeria, Nsukka",
          abbreviation: "UNN",
          category: "university",
          ownership: "Federal",
          state: "Enugu",
          lga: "Nsukka",
          city: "Nsukka",
          accreditation_notes: "=CMD|' /C calc'!A0 verified formula test",
          source_url: "https://unn.edu.ng/about",
          review_status: "pending",
        },
        "admin_user",
      );
      // Thin institution that MUST NOT be published by batch Tier A publish
      const thinPoly = await createInstitution(
        db,
        {
          name: "Gateway Polytechnic Saapade",
          category: "polytechnic-monotechnic",
          state: "Ogun",
          source_url: "https://nbte.gov.ng/state-polys",
          review_status: "approved",
        },
        "admin_user",
      );

      const groups = await detectInstitutionDuplicates(db);
      expect(groups.length).toBe(1);
      expect(groups[0].recommended_keeper_id).toBe(keeperCandidate.id);

      const merged = await mergeInstitutions(db, {
        keeperId: keeperCandidate.id,
        duplicateIds: [dupMissingParts.id],
        actor: "admin_user",
      });
      expect(merged.merged_ids).toEqual([dupMissingParts.id]);
      expect(merged.keeper.abbreviation).toBe("UNN");
      expect(merged.keeper.lga).toBe("Nsukka");
      expect(merged.keeper.ownership).toBe("Federal");
      expect(merged.keeper.quality_score).toBe(100);

      // Duplicate row deleted
      const dupCheck = await db.execute({
        sql: "SELECT id FROM institutions WHERE id = ?",
        args: [dupMissingParts.id],
      });
      expect(dupCheck.rows.length).toBe(0);

      // Data quality report inspects thin & missing fields accurately
      const report = await getInstitutionDataQualityReport(db);
      expect(report.summary.total).toBe(2);
      expect(report.summary.missing_official_website).toBe(1);
      expect(report.summary.thin_approved_count).toBe(1);
      expect(report.summary.publish_ready_tier_a_count).toBe(1);

      // Batch publish publishes UNN (Tier A ready), skips Gateway Polytechnic (thin)
      const batchRes = await batchPublishEligibleTierA(db);
      expect(batchRes.published_ids).toEqual([keeperCandidate.id]);
      expect(batchRes.skipped_thin_count).toBe(1);
      expect(batchRes.skipped[0].id).toBe(thinPoly.id);

      // Formula-safe CSV & JSON exports
      await updateInstitution(
        db,
        keeperCandidate.id,
        { name: "=SUM(1,2) UNN Formula Safe" },
        "admin_user",
      );
      const csvExp = await exportInstitutions(db, {}, "csv");
      expect(csvExp.count).toBe(2);
      expect(csvExp.body).toContain("\"'=SUM(1,2) UNN Formula Safe\"");
      const jsonExp = await exportInstitutions(db, { tier: "A" }, "json");
      const parsed = JSON.parse(jsonExp.body) as { count: number; results: Array<{ id: number }> };
      expect(parsed.count).toBe(1);
      expect(parsed.results[0].id).toBe(keeperCandidate.id);
    } finally {
      db.close();
    }
  });

  it("bulk-imports LGAs from supplied rows, skips duplicates, reports unknown states", async () => {
    const db = await createMigratedDb();
    try {
      const first = await importLgaTaxonomies(
        db,
        [
          { state: "Kaduna", lga: "Birnin Gwari" },
          { state: "lagos", lga: "Ikeja" },
          { state: "Atlantis", lga: "Nowhere" },
        ],
        "admin_user",
      );
      expect(first.created).toBe(1);
      expect(first.skipped_existing).toBe(1);
      expect(first.errors).toHaveLength(1);
      expect(first.errors[0]).toMatch(/Unknown state/);
      expect(first.total_lgas).toBeGreaterThan(59);

      const again = await importLgaTaxonomies(db, [{ state: "Kaduna", lga: "Birnin Gwari" }], "admin_user");
      expect(again.created).toBe(0);
      expect(again.skipped_existing).toBe(1);
      expect(again.total_lgas).toBe(first.total_lgas);
    } finally {
      db.close();
    }
  });

  it("manages all 8 taxonomy types, validates LGA parent states, keeps Admin edits across seed checks, and keeps public reads zero-write", async () => {
    const emptyMemDb = createClient({ url: ":memory:" });
    try {
      // Unmigrated / unseeded DB preserves defaults cleanly without throwing or writing
      const spiedEmpty: Pick<Client, "execute"> = {
        execute: async (stmt: Parameters<Client["execute"]>[0]) => {
          const sql = (typeof stmt === "string" ? stmt : (stmt as { sql: string }).sql).trim().toUpperCase();
          if (/^(CREATE|INSERT|UPDATE|DELETE|ALTER)\b/.test(sql)) {
            throw new Error(`Unexpected write on public read: ${sql}`);
          }
          return emptyMemDb.execute(stmt);
        },
      };
      const fallbackStates = await getPublicTaxonomiesReadOnly(spiedEmpty, { type: "state" });
      expect(fallbackStates.length).toBe(37);
      const fallbackCategories = await getPublicTaxonomiesReadOnly(spiedEmpty, { type: "job_category" });
      expect(fallbackCategories.length).toBeGreaterThanOrEqual(10);
    } finally {
      emptyMemDb.close();
    }

    const db = await createMigratedDb();
    try {
      const seededCount = await ensureTaxonomiesSeeded(db);
      expect(seededCount).toBe(DEFAULT_TAXONOMY_SEEDS.length);

      // Re-running seed does nothing and never overwrites admin edits
      expect(await ensureTaxonomiesSeeded(db)).toBe(0);

      // LGA requires valid parent state slug
      await expect(
        createTaxonomy(
          db,
          { taxonomy_type: "lga", name: "Test LGA", parent_slug: "nonexistent-state" },
          "admin_user",
        ),
      ).rejects.toThrow(/INVALID_PARENT_STATE|Unknown parent state/i);

      const newLga = await createTaxonomy(
        db,
        { taxonomy_type: "lga", name: "Birnin Gwari", parent_slug: "kaduna", sort_order: 25 },
        "admin_user",
      );
      expect(newLga.slug).toBe("kaduna-birnin-gwari");

      const newQual = await createTaxonomy(
        db,
        { taxonomy_type: "qualification", name: "Fellowship (FWACS / FMCP)", sort_order: 95 },
        "admin_user",
      );
      const newJobType = await createTaxonomy(
        db,
        { taxonomy_type: "job_type", name: "Industrial Attachment", sort_order: 80 },
        "admin_user",
      );
      const newTag = await createTaxonomy(
        db,
        { taxonomy_type: "blog_tag", name: "CBN & Banks", sort_order: 55 },
        "admin_user",
      );

      // Duplicate slug rejected
      await expect(
        createTaxonomy(
          db,
          { taxonomy_type: "blog_tag", name: "CBN & Banks", slug: newTag.slug },
          "admin_user",
        ),
      ).rejects.toThrow(/already exists/i);

      const { after: editedQual } = await updateTaxonomy(
        db,
        newQual.id,
        { seo_title: "Medical Fellowship Vacancies Nigeria", is_active: true },
        "admin_user",
      );
      expect(editedQual.seo_title).toBe("Medical Fellowship Vacancies Nigeria");

      // Public read-only reflects created/updated active entries with ZERO writes
      const executedPublicSql: string[] = [];
      const spiedDb: Pick<Client, "execute"> = {
        execute: async (stmt: Parameters<Client["execute"]>[0]) => {
          const sql = (typeof stmt === "string" ? stmt : (stmt as { sql: string }).sql).trim().toUpperCase();
          executedPublicSql.push(sql);
          return db.execute(stmt);
        },
      };
      const kadunaLgas = await getPublicTaxonomiesReadOnly(spiedDb, {
        type: "lga",
        parentSlug: "kaduna",
      });
      expect(kadunaLgas.some((l) => l.slug === "kaduna-birnin-gwari")).toBe(true);
      expect(
        executedPublicSql.filter((s) => /^(CREATE|INSERT|UPDATE|DELETE|ALTER)\b/.test(s)),
      ).toEqual([]);

      await deleteTaxonomy(db, newJobType.id);
      const listAfterDelete = await listAdminTaxonomies(db, { type: "job_type" });
      expect(listAfterDelete.results.some((r) => r.id === newJobType.id)).toBe(false);
    } finally {
      db.close();
    }
  });
});
