import { describe, expect, it, vi } from "vitest";
import { createClient } from "@libsql/client";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { rm } from "node:fs/promises";
import {
  AGENCY_PROFILE_ENTRIES,
  getAgencyProfileDescription,
} from "../src/lib/agencyProfiles";
import { agencyLogoIsWide, agencyLogoNeedsDarkChip } from "../src/lib/agencyLogos";
import {
  validateAndSanitizeAgency,
  validateAndSanitizeJob,
} from "../src/lib/api";
import { applySqlMigrations } from "./schema-migrations";
import {
  ensureContentVersioningSchema,
  recordContentVersion,
  restoreContentVersion,
  snapshotAgencyRecord,
} from "./content-versions";
import { TursoMediaStorageAdapter } from "./media-storage";

async function setupIsolatedContentModule(tag: string) {
  const dbPath = join(tmpdir(), `agency-backfill-${tag}-${process.pid}-${Date.now()}.db`);
  const dbUrl = `file:${dbPath}`;
  vi.stubEnv("TURSO_DATABASE_URL", dbUrl);
  vi.stubEnv("TURSO_AUTH_TOKEN", "");
  vi.resetModules();

  const dbMod = await import("../db/index");
  await applySqlMigrations(dbMod.client);
  const contentMod = await import("./content-system");

  return {
    dbPath,
    dbUrl,
    dbClient: dbMod.client,
    contentMod,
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

describe("Phase 2 Gate 2: Agency Profiles & Logo Appearance Hints Backfill", () => {
  it("exports all curated agency profiles and backfills every key idempotently without overwriting custom Admin copy", async () => {
    const entries = Object.entries(AGENCY_PROFILE_ENTRIES);
    const profileCount = entries.length;
    expect(profileCount).toBeGreaterThan(0);

    const iso = await setupIsolatedContentModule("all-profiles");
    const client = createClient({ url: ":memory:" });
    await applySqlMigrations(client);

    // Seed one agency row per canonical key using varied empty/templated descriptions
    const templates = [
      "",
      "Official Nigerian government institution.",
      "Official portal and recruitment status for this institution.",
      "Nigerian federal agency.",
    ];

    let idx = 0;
    for (const [key] of entries) {
      idx++;
      const acronym = key.toUpperCase().slice(0, 16);
      const boilerplate =
        idx % 5 === 0
          ? `Official portal and recruitment status for ${acronym}`
          : templates[idx % templates.length];

      // Mix empty logo_url and migrated library URL on dark-chip keys
      const logoUrl =
        key === "nscdc"
          ? "/api/v1/media/logo/nscdc"
          : key === "fmoe"
            ? "/api/v1/media/logo/fmoe?v=2"
            : "";

      await client.execute({
        sql: `INSERT INTO agencies (name, acronym, slug, official_domains, category, description, logo_url)
              VALUES (?, ?, ?, '[]', 'Public Sector', ?, ?)`,
        args: [`Agency ${key}`, acronym, key, boilerplate, logoUrl],
      });
    }

    // Also add custom NSCDC mirror (non-library upload exemption) + any wide-logo slugs not already in AGENCY_PROFILE_ENTRIES
    await client.execute({
      sql: `INSERT INTO agencies (name, acronym, slug, official_domains, category, description, logo_url)
            VALUES ('Custom NSCDC Mirror', 'NSCDC', 'nscdc-custom', '[]', 'Security', ?, '/api/v1/media/logo/custom-nscdc-hash')`,
      args: ["Custom hand-edited agency mandate written in Admin for testing."],
    });
    let extraCustomRows = 1;

    const extraWideAgencies = [
      { slug: "wfp", acronym: "WFP", name: "World Food Programme", desc: "Custom WFP agency profile description for testing." },
      { slug: "aun", acronym: "AUN", name: "American University of Nigeria", desc: "Custom AUN agency profile description for testing." },
    ];
    for (const extra of extraWideAgencies) {
      if (!Object.prototype.hasOwnProperty.call(AGENCY_PROFILE_ENTRIES, extra.slug)) {
        await client.execute({
          sql: `INSERT INTO agencies (name, acronym, slug, official_domains, category, description, logo_url)
                VALUES (?, ?, ?, '[]', 'Partner', ?, '')`,
          args: [extra.name, extra.acronym, extra.slug, extra.desc],
        });
        extraCustomRows++;
      }
    }

    const expectedRowsInspected = profileCount + extraCustomRows;
    const allSeededPairs = [
      ...entries.map(([key]) => ({ acronym: key.toUpperCase().slice(0, 16), slug: key })),
      { acronym: "NSCDC", slug: "nscdc-custom" },
      ...extraWideAgencies
        .filter((e) => !Object.prototype.hasOwnProperty.call(AGENCY_PROFILE_ENTRIES, e.slug))
        .map((e) => ({ acronym: e.acronym, slug: e.slug })),
    ];
    const expectedDarkChipCount = allSeededPairs.filter(
      (r) => r.slug !== "nscdc-custom" && (agencyLogoNeedsDarkChip(r.acronym) || agencyLogoNeedsDarkChip(r.slug)),
    ).length;
    const expectedWideCount = allSeededPairs.filter(
      (r) => agencyLogoIsWide(r.acronym) || agencyLogoIsWide(r.slug),
    ).length;

    const first = await iso.contentMod.runAgencyProfilesAndHintsBackfill(client);
    expect(first.rowsInspected).toBe(expectedRowsInspected);
    expect(first.descriptionsUpdated).toBe(profileCount);
    expect(first.darkChipUpdated).toBe(expectedDarkChipCount);
    expect(first.wideUpdated).toBe(expectedWideCount);

    // Every single entry in AGENCY_PROFILE_ENTRIES must now match DB description verbatim
    for (const [key, expectedDesc] of entries) {
      const rowRes = await client.execute({
        sql: "SELECT description FROM agencies WHERE slug = ? LIMIT 1",
        args: [key],
      });
      expect(rowRes.rows[0]?.description).toBe(expectedDesc.trim());
      expect(
        iso.contentMod.resolveBackfillAgencyProfileDescription({ slug: key }),
      ).toBe(expectedDesc.trim());
    }

    // Custom Admin description + custom non-library dark-chip exemption preserved
    const customRowRes = await client.execute({
      sql: "SELECT description, logo_needs_dark_chip, logo_is_wide FROM agencies WHERE slug = 'nscdc-custom' LIMIT 1",
      args: [],
    });
    expect(customRowRes.rows[0]?.description).toBe(
      "Custom hand-edited agency mandate written in Admin for testing.",
    );
    expect(Number(customRowRes.rows[0]?.logo_needs_dark_chip)).toBe(0);
    expect(Number(customRowRes.rows[0]?.logo_is_wide)).toBe(1);

    // Verify hints persisted on dark-chip and wide-logo slugs
    for (const darkSlug of ["nscdc", "fmoe", "nuc", "aun"]) {
      const r = await client.execute({
        sql: "SELECT logo_needs_dark_chip, logo_is_wide FROM agencies WHERE slug = ? LIMIT 1",
        args: [darkSlug],
      });
      expect(Number(r.rows[0]?.logo_needs_dark_chip)).toBe(1);
      expect(Number(r.rows[0]?.logo_is_wide)).toBe(agencyLogoIsWide(darkSlug) ? 1 : 0);
    }
    for (const wideSlug of ["wfp", "fpe", "aun", "kaduna-subeb", "fcsc", "inec"]) {
      const r = await client.execute({
        sql: "SELECT logo_needs_dark_chip, logo_is_wide FROM agencies WHERE slug = ? LIMIT 1",
        args: [wideSlug],
      });
      expect(Number(r.rows[0]?.logo_needs_dark_chip)).toBe(agencyLogoNeedsDarkChip(wideSlug) ? 1 : 0);
      expect(Number(r.rows[0]?.logo_is_wide)).toBe(1);
    }

    // Second pass must make zero writes
    const second = await iso.contentMod.runAgencyProfilesAndHintsBackfill(client);
    expect(second).toEqual({
      descriptionsUpdated: 0,
      darkChipUpdated: 0,
      wideUpdated: 0,
      rowsInspected: expectedRowsInspected,
    });

    client.close();
    await iso.cleanup();
  }, 25000);

  it("ensureContentMigrated backfills v3 marker once and respects subsequent Admin overrides on dark/wide hints", async () => {
    const iso = await setupIsolatedContentModule("v3-marker");
    try {
      await iso.dbClient.execute({
        sql: `INSERT INTO agencies (name, acronym, slug, official_domains, category, description, logo_url)
              VALUES ('Nigeria Security and Civil Defence Corps', 'NSCDC', 'nscdc', '[]', 'Security', '', ''),
                     ('Federal Polytechnic Ede', 'FPE', 'fpe', '[]', 'Education', 'Official Nigerian government institution.', '')`,
        args: [],
      });

      const mig1 = await iso.contentMod.ensureContentMigrated();
      expect(mig1.migrated).toBe(true);

      const markerRes = await iso.dbClient.execute({
        sql: "SELECT name FROM content_migrations WHERE name = ? LIMIT 1",
        args: [iso.contentMod.BACKFILL_V3_AGENCY_MARKER],
      });
      expect(markerRes.rows.length).toBe(1);

      const nscdc1 = (
        await iso.dbClient.execute(
          "SELECT description, logo_needs_dark_chip, logo_is_wide FROM agencies WHERE slug = 'nscdc'",
        )
      ).rows[0];
      expect(String(nscdc1?.description)).toBe(AGENCY_PROFILE_ENTRIES.nscdc);
      expect(Number(nscdc1?.logo_needs_dark_chip)).toBe(1);
      expect(Number(nscdc1?.logo_is_wide)).toBe(1);

      const fpe1 = (
        await iso.dbClient.execute(
          "SELECT description, logo_needs_dark_chip, logo_is_wide FROM agencies WHERE slug = 'fpe'",
        )
      ).rows[0];
      expect(String(fpe1?.description)).toBe(AGENCY_PROFILE_ENTRIES.fpe);
      expect(Number(fpe1?.logo_needs_dark_chip)).toBe(0);
      expect(Number(fpe1?.logo_is_wide)).toBe(1);

      // Admin manually clears dark_chip on NSCDC after switching to a dark-ink custom upload
      await iso.dbClient.execute(
        "UPDATE agencies SET logo_needs_dark_chip = 0, description = 'Admin edited copy' WHERE slug = 'nscdc'",
      );

      // Simulate restart with new module import on same DB
      iso.dbClient.close();
      vi.resetModules();
      vi.stubEnv("TURSO_DATABASE_URL", iso.dbUrl);
      vi.stubEnv("TURSO_AUTH_TOKEN", "");
      const dbMod2 = await import("../db/index");
      const contentMod2 = await import("./content-system");
      const mig2 = await contentMod2.ensureContentMigrated();
      expect(mig2.migrated).toBe(false);

      const nscdc2 = (
        await dbMod2.client.execute(
          "SELECT description, logo_needs_dark_chip FROM agencies WHERE slug = 'nscdc'",
        )
      ).rows[0];
      expect(Number(nscdc2?.logo_needs_dark_chip)).toBe(0);
      expect(String(nscdc2?.description)).toBe("Admin edited copy");
      dbMod2.client.close();
    } finally {
      await iso.cleanup();
    }
  }, 25000);

  it("snapshots and restores logo_needs_dark_chip & logo_is_wide in content versions and preserves client sanitizer fields", async () => {
    const client = createClient({ url: ":memory:" });
    await applySqlMigrations(client);
    await ensureContentVersioningSchema(client);
    const mediaStorage = new TursoMediaStorageAdapter(client);
    await mediaStorage.ensureSchema();

    const png1x1 =
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
    const logoAsset = await mediaStorage.put({
      kind: "logo",
      ownerKey: "nscdc-test",
      mimeType: "image/png",
      dataBase64: png1x1,
      uploadedBy: "owner",
    });

    await client.execute({
      sql: `INSERT INTO agencies (id, name, acronym, slug, official_domains, logo_url, logo_needs_dark_chip, logo_is_wide, category, vetted_score, description)
            VALUES (1, 'NSCDC Test', 'NSCDC', 'nscdc-test', '[]', ?, 1, 1, 'Security', 90, 'Curated profile copy')`,
      args: [logoAsset.url],
    });
    const v1Row = (await client.execute("SELECT * FROM agencies WHERE id = 1")).rows[0] as Record<
      string,
      unknown
    >;
    const snap1 = snapshotAgencyRecord(v1Row);
    expect(snap1.logo_needs_dark_chip).toBe(true);
    expect(snap1.logo_is_wide).toBe(true);
    await recordContentVersion(client, {
      entityType: "agency",
      entityId: 1,
      action: "CREATED",
      actor: "owner",
      afterSnapshot: snap1,
    });

    await client.execute(
      "UPDATE agencies SET logo_needs_dark_chip = 0, logo_is_wide = 0 WHERE id = 1",
    );

    const restoreRes = await restoreContentVersion(client, {
      entityType: "agency",
      entityId: 1,
      targetVersion: 1,
      actor: "owner",
      reason: "Restore logo hints",
      mediaStorage,
      requireCoverForPublish: false,
      verifiedTrustThreshold: 70,
    });
    expect(restoreRes.afterSnapshot.logo_needs_dark_chip).toBe(true);
    expect(restoreRes.afterSnapshot.logo_is_wide).toBe(true);

    const restoredRow = (await client.execute("SELECT logo_needs_dark_chip, logo_is_wide FROM agencies WHERE id = 1")).rows[0];
    expect(Number(restoredRow?.logo_needs_dark_chip)).toBe(1);
    expect(Number(restoredRow?.logo_is_wide)).toBe(1);

    // Fallback description helper still works when DB row lacks curated profile
    expect(
      getAgencyProfileDescription({
        slug: "unlisted-agency",
        acronym: "UA",
        name: "Unlisted Agency",
        category: "Civil Service",
        description: "",
      }),
    ).toContain("Unlisted Agency");

    // Client API sanitizers pass through appearance hints cleanly without breaking omitted values
    const sanitizedAgency = validateAndSanitizeAgency({
      id: 1,
      name: "NSCDC",
      acronym: "NSCDC",
      slug: "nscdc",
      description: "Test",
      category: "Security",
      portal_url: "",
      jobs_available: 0,
      logo_url: "",
      logo_needs_dark_chip: true,
      logo_is_wide: false,
    });
    expect(sanitizedAgency?.logo_needs_dark_chip).toBe(true);
    expect(sanitizedAgency?.logo_is_wide).toBe(false);

    const sanitizedJob = validateAndSanitizeJob({
      ref: "JOB-0001",
      title: "Test Job",
      agency_name: "FPE",
      agency_acronym: "FPE",
      agency_slug: "fpe",
      agency_logo_needs_dark_chip: false,
      agency_logo_is_wide: true,
    });
    expect(sanitizedJob?.agency_logo_needs_dark_chip).toBe(false);
    expect(sanitizedJob?.agency_logo_is_wide).toBe(true);

    client.close();
  });
});
