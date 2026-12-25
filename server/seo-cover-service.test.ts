import zlib from "node:zlib";
import { describe, expect, it } from "vitest";
import { createClient, type Client } from "@libsql/client";
import { applySqlMigrations, reconcileAdditiveSchemaColumns } from "./schema-migrations";
import { TursoMediaStorageAdapter, validateMediaUpload } from "./media-storage";
import {
  DEFAULT_COVER_TEMPLATES,
  DEFAULT_LLMS_TXT,
  DEFAULT_ROBOTS_TXT,
  createCoverTemplate,
  deleteCoverTemplate,
  generateCoverVariants,
  getPublicSeoVerification,
  getSeoConfig,
  getSeoConfigReadOnly,
  handleIndexNowKeyRequest,
  handleLlmsTxtRequest,
  handleRobotsTxtRequest,
  isPrivateSitemapPath,
  listCoverTemplates,
  recordSitemapGenerationStats,
  saveGeneratedCoverToMedia,
  submitIndexNowUrls,
  updateCoverTemplate,
  updateSeoConfig,
  validateCoverCopyInput,
  validateLlmsTxt,
  validateRobotsTxt,
} from "./seo-cover-service";

async function createMigratedMemoryDb() {
  const client = createClient({ url: ":memory:" });
  await applySqlMigrations(client);
  await reconcileAdditiveSchemaColumns(client);
  return client;
}

describe("Phase 4 Gate 2 — Dynamic SEO, Robots/llms, IndexNow & Cover Generation", () => {
  it("validates robots.txt & llms.txt strictly and serves dynamic updates from DB", async () => {
    expect(validateRobotsTxt(DEFAULT_ROBOTS_TXT)).toContain("Disallow: /admin/");
    expect(() => validateRobotsTxt("User-agent: *\nAllow: /\n")).toThrow(/ROBOTS_PRIVATE_PATHS_REQUIRED|disallow \/api\//i);
    expect(() =>
      validateRobotsTxt("User-agent: *\nDisallow: /api/\nDisallow: /admin/\nDisallow: /dashboard/\nAllow: /admin/login"),
    ).toThrow(/Unsafe robots\.txt Allow directive|cannot be allowed/i);

    // P1-1 regression checks: Allow bypasses, wildcards, encoding, auth routes, comments, and multi-block agents
    const bypassCases = [
      "User-agent: *\nDisallow: /api/\nDisallow: /admin/\nDisallow: /dashboard/\nAllow: /api",
      "User-agent: *\nDisallow: /api/\nDisallow: /admin/\nDisallow: /dashboard/\nAllow: /api/",
      "User-agent: *\nDisallow: /api/\nDisallow: /admin/\nDisallow: /dashboard/\nAllow: /api*",
      "User-agent: *\nDisallow: /api/\nDisallow: /admin/\nDisallow: /dashboard/\nAllow: /api/v1",
      "User-agent: *\nDisallow: /api/\nDisallow: /admin/\nDisallow: /dashboard/\nAllow: /*",
      "User-agent: *\nDisallow: /api/\nDisallow: /admin/\nDisallow: /dashboard/\nAllow: /a*",
      "User-agent: *\nDisallow: /api/\nDisallow: /admin/\nDisallow: /dashboard/\nAllow: /sign-in",
      "User-agent: *\nDisallow: /api/\nDisallow: /admin/\nDisallow: /dashboard/\nAllow: /register",
      "User-agent: *\nDisallow: /api/\nDisallow: /admin/\nDisallow: /dashboard/\nAllow: /forgot-password",
      "User-agent: *\nDisallow: /api/\nDisallow: /admin/\nDisallow: /dashboard/\nAllow: /unsubscribe",
      "User-agent: *\nDisallow: /api/\nDisallow: /admin/\nDisallow: /dashboard/\nAllow: /%61dmin/",
      "User-agent: *\nDisallow: /api/\nDisallow: /admin/\nDisallow: /dashboard/\nAllow: /api/v1/media/../../admin/",
      "User-agent: *\nDisallow: /api/\n# Disallow: /admin/\nDisallow: /dashboard/",
      "User-agent: *\nDisallow: /api/\nDisallow: /admin/\nDisallow: /dashboard/\n\nUser-agent: Googlebot\nAllow: /",
      "User-agent: Googlebot\nDisallow: /api/\nDisallow: /admin/\nDisallow: /dashboard/\nAllow: /",
    ];
    for (const badRobots of bypassCases) {
      expect(() => validateRobotsTxt(badRobots)).toThrow(
        /Unsafe robots\.txt Allow directive|must disallow \/api\/|must include a User-agent/i,
      );
    }

    expect(validateLlmsTxt(DEFAULT_LLMS_TXT)).toContain("RecruitmentAlert");
    expect(() => validateLlmsTxt("# Test\n<script>alert(1)</script>")).toThrow(/disallowed/i);

    expect(isPrivateSitemapPath("/admin/alerts")).toBe(true);
    expect(isPrivateSitemapPath("/api/v1/jobs")).toBe(true);
    expect(isPrivateSitemapPath("/jobs/customs-2026")).toBe(false);

    const db = await createMigratedMemoryDb();
    try {
      const customRobots =
        "User-agent: *\nDisallow: /api/\nDisallow: /admin/\nDisallow: /dashboard/\nAllow: /\nSitemap: https://www.recruitmentalert.com.ng/sitemap.xml";
      const customLlms = "# RecruitmentAlert\n\n> Updated live from Admin SEO without deploy.";

      const { after } = await updateSeoConfig(
        db,
        {
          robots_txt: customRobots,
          llms_txt: customLlms,
          sitemap_include_jobs: true,
          sitemap_include_blog: false,
          sitemap_excluded_paths: ["/privacy", "/terms"],
        },
        "super_owner",
      );
      expect(after.sitemap_include_blog).toBe(false);
      expect(after.sitemap_excluded_paths).toEqual(["/privacy", "/terms"]);

      const rResp = await handleRobotsTxtRequest(db);
      expect(rResp.status).toBe(200);
      expect(await rResp.text()).toContain("Allow: /");

      const lResp = await handleLlmsTxtRequest(db);
      expect(lResp.status).toBe(200);
      expect(await lResp.text()).toContain("Updated live from Admin SEO");
    } finally {
      db.close();
    }
  });

  it("protects INDEXNOW_KEY in env, enforces same-site public URLs, and submits IndexNow cleanly", async () => {
    const db = await createMigratedMemoryDb();
    const prevKey = process.env.INDEXNOW_KEY;
    try {
      process.env.INDEXNOW_KEY = "ra-test-indexnow-key-1234";
      const cfgBefore = await getSeoConfig(db);
      expect(cfgBefore.indexnow_key_configured).toBe(true);
      expect(JSON.stringify(cfgBefore)).not.toContain("ra-test-indexnow-key-1234");

      // Disabled -> key endpoint returns null and submit fails cleanly
      expect(await handleIndexNowKeyRequest("/ra-test-indexnow-key-1234.txt", db)).toBeNull();
      await expect(
        submitIndexNowUrls(db, { urls: ["/jobs"] }),
      ).rejects.toThrow(/disabled/i);

      await updateSeoConfig(db, { indexnow_enabled: true }, "super_owner");

      // Mismatched path -> null; timing-safe exact key -> 200 text/plain
      expect(await handleIndexNowKeyRequest("/wrong-key-99999999.txt", db)).toBeNull();
      const keyResp = await handleIndexNowKeyRequest("/ra-test-indexnow-key-1234.txt", db);
      expect(keyResp?.status).toBe(200);
      expect(await keyResp?.text()).toBe("ra-test-indexnow-key-1234");

      // Rejects external domains & private routes
      await expect(
        submitIndexNowUrls(db, { urls: ["https://evil.example.com/"] }),
      ).rejects.toThrow(/EXTERNAL_URL_FORBIDDEN|must belong/i);
      await expect(
        submitIndexNowUrls(db, { urls: ["/admin/alerts"] }),
      ).rejects.toThrow(/PRIVATE_URL_FORBIDDEN|Private path/i);

      let capturedBody = "";
      const result = await submitIndexNowUrls(db, {
        urls: ["/", "/jobs", "https://www.recruitmentalert.com.ng/agencies"],
        fetchImpl: (async (_url, init) => {
          capturedBody = String(init?.body || "");
          return new Response(null, { status: 202 });
        }) as typeof fetch,
      });
      expect(result.ok).toBe(true);
      expect(result.submitted_count).toBe(3);
      expect(result.status_code).toBe(202);
      expect(capturedBody).toContain("https://www.recruitmentalert.com.ng/jobs");
      expect(capturedBody).toContain("ra-test-indexnow-key-1234");

      const cfgAfter = await getSeoConfig(db);
      expect(cfgAfter.indexnow_last_status).toBe("HTTP 202 OK");
      expect(cfgAfter.indexnow_last_url_count).toBe(3);
    } finally {
      if (prevKey === undefined) delete process.env.INDEXNOW_KEY;
      else process.env.INDEXNOW_KEY = prevKey;
      db.close();
    }
  });

  it("manages cover prompt templates, validates copy, generates valid PNG variants, and refuses saving as agency logo", async () => {
    const db = await createMigratedMemoryDb();
    const mediaStorage = new TursoMediaStorageAdapter(db);
    try {
      const defaults = await listCoverTemplates(db);
      expect(defaults.length).toBeGreaterThanOrEqual(DEFAULT_COVER_TEMPLATES.length);

      const created = await createCoverTemplate(
        db,
        {
          template_key: "state-civil-service",
          name: "State Civil Service Commission",
          target_kind: "job-cover",
          prompt_template:
            "Clean flat editorial illustration of civil servants at a bright desk, soft white ground, emerald accent, no text, no logos.",
          title_template: "{{agency_name}} Recruitment {{year}}",
          accent_color: "#0a5c38",
          bg_color: "#f8f9fa",
        },
        "super_owner",
      );
      expect(created.template_key).toBe("state-civil-service");

      const { after: updated } = await updateCoverTemplate(
        db,
        created.id,
        { name: "State Civil Service Commission v2" },
        "super_owner",
      );
      expect(updated.name).toBe("State Civil Service Commission v2");

      // Word & logo-safety validations
      expect(() =>
        validateCoverCopyInput({ targetKind: "logo", employerName: "NCS", year: 2026 }),
      ).toThrow(/GENERATED_COVER_NOT_LOGO|agency logos/i);
      expect(() =>
        validateCoverCopyInput({
          targetKind: "job-cover",
          employerName: "CBN — Recruitment",
          year: 2026,
        }),
      ).toThrow(/em dashes/i);
      expect(() =>
        validateCoverCopyInput({
          targetKind: "job-cover",
          employerName: "CBN",
          headlineText: "CBN with official logo and coat of arms",
          year: 2026,
        }),
      ).toThrow(/official logos|crests/i);

      const generated = await generateCoverVariants(db, {
        templateKey: "state-civil-service",
        targetKind: "job-cover",
        employerName: "Kaduna SUBEB",
        year: 2027,
      });
      expect(generated.validated_title).toBe("Kaduna SUBEB Recruitment 2027");
      expect(generated.generation_mode).toBe("editorial_vector_preset");
      expect(generated.variants.length).toBe(3);

      // Verify genuine multi-color anti-aliased vector illustration output (not 3 flat rectangles)
      const firstPngBuf = Buffer.from(generated.variants[0].data_url.split(",")[1], "base64");
      let offset = 8;
      const idatChunks: Buffer[] = [];
      while (offset < firstPngBuf.length) {
        const len = firstPngBuf.readUInt32BE(offset);
        const type = firstPngBuf.subarray(offset + 4, offset + 8).toString("ascii");
        const chunkData = firstPngBuf.subarray(offset + 8, offset + 8 + len);
        if (type === "IDAT") idatChunks.push(chunkData);
        offset += 12 + len;
      }
      const rawPixels = zlib.inflateSync(Buffer.concat(idatChunks));
      const uniqueColors = new Set<string>();
      const stride = 1 + 1200 * 3;
      for (let y = 0; y < 675; y += 5) {
        for (let x = 0; x < 1200; x += 5) {
          const p = y * stride + 1 + x * 3;
          uniqueColors.add(`${rawPixels[p]},${rawPixels[p + 1]},${rawPixels[p + 2]}`);
        }
      }
      expect(uniqueColors.size).toBeGreaterThan(15);

      for (const variant of generated.variants) {
        const check = validateMediaUpload(variant.data_url, "job-cover");
        expect(check.ok).toBe(true);
        if (check.ok) {
          expect(check.mimeType).toBe("image/png");
          expect(check.width).toBe(1200);
          expect(check.height).toBe(675);
        }
      }

      // AI mode fails closed when GEMINI_API_KEY is unset and uses external API when configured
      const prevGeminiKey = process.env.GEMINI_API_KEY;
      try {
        delete process.env.GEMINI_API_KEY;
        await expect(
          generateCoverVariants(db, {
            templateKey: "state-civil-service",
            targetKind: "job-cover",
            employerName: "Kaduna SUBEB",
            year: 2027,
            mode: "ai",
          }),
        ).rejects.toThrow(/GEMINI_API_KEY is not configured/i);

        process.env.GEMINI_API_KEY = "test-gemini-key-only";
        const aiResult = await generateCoverVariants(db, {
          templateKey: "state-civil-service",
          targetKind: "job-cover",
          employerName: "Kaduna SUBEB",
          year: 2027,
          mode: "ai",
          fetchImpl: (async () =>
            new Response(
              JSON.stringify({
                predictions: [
                  {
                    bytesBase64Encoded: firstPngBuf.toString("base64"),
                    mimeType: "image/png",
                  },
                ],
              }),
              { status: 200, headers: { "content-type": "application/json" } },
            )) as typeof fetch,
        });
        expect(aiResult.generation_mode).toBe("gemini_ai_image");
        expect(aiResult.ai_provider_configured).toBe(true);
        expect(aiResult.variants.length).toBe(3);
      } finally {
        if (prevGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
        else process.env.GEMINI_API_KEY = prevGeminiKey;
      }

      // Refuse saving generated cover as 'logo'
      await expect(
        saveGeneratedCoverToMedia(db, mediaStorage, {
          targetKind: "logo",
          ownerKey: "kaduna-subeb",
          altText: "Kaduna SUBEB editorial illustration",
          dataUrl: generated.variants[0].data_url,
          actor: "editor_user",
        }),
      ).rejects.toThrow(/GENERATED_COVER_NOT_LOGO|agency logos/i);

      // Save cleanly as job-cover -> versioned /api/v1/media/job-cover URL
      const saved = await saveGeneratedCoverToMedia(db, mediaStorage, {
        targetKind: "job-cover",
        ownerKey: "0099-GA",
        templateKey: generated.template_key,
        altText: generated.variants[0].alt_text,
        dataUrl: generated.variants[0].data_url,
        actor: "editor_user",
      });
      expect(saved.asset.kind).toBe("job-cover");
      expect(saved.asset.ownerKey).toBe("0099-GA");
      expect(saved.asset.verificationStatus).toBe("unverified");
      expect(saved.url).toMatch(/^\/api\/v1\/media\/job-cover\/0099-GA\?v=/);

      // Deleting template works
      await deleteCoverTemplate(db, created.id);
    } finally {
      db.close();
    }
  });

  it("keeps public SEO crawl handlers read-only (zero writes/DDL) and reflects updated verification codes immediately", async () => {
    const db = await createMigratedMemoryDb();
    try {
      const executedSql: string[] = [];
      const spiedDb: Pick<Client, "execute"> = {
        execute: async (stmt: Parameters<Client["execute"]>[0]) => {
          const sqlText = typeof stmt === "string" ? stmt : (stmt as { sql: string }).sql;
          executedSql.push(sqlText.trim().toUpperCase());
          return db.execute(stmt as Parameters<Client["execute"]>[0]);
        },
      };

      // Warm + read across public endpoints on spiedDb -> ZERO INSERT/UPDATE/CREATE/ALTER
      await handleRobotsTxtRequest(spiedDb);
      await handleLlmsTxtRequest(spiedDb);
      await getSeoConfigReadOnly(spiedDb);
      const initialVerif = await getPublicSeoVerification(spiedDb);
      expect(initialVerif.google).toBe("kR7UcDpncxOJecVqCmw0GrzlmRq77nWrG8Nd_UsTjjk");

      const writeStatements = executedSql.filter((sql) =>
        /^(CREATE|INSERT|UPDATE|DELETE|ALTER|REPLACE)\b/.test(sql),
      );
      expect(writeStatements).toEqual([]);
      // Second call uses in-memory cache (still only 1 SELECT total)
      const selectsBeforeSecond = executedSql.filter((s) => s.startsWith("SELECT")).length;
      expect(selectsBeforeSecond).toBe(1);

      // Updating verification codes via Admin invalidates cache immediately
      await updateSeoConfig(
        spiedDb,
        {
          google_verification_code: "LiveUpdatedGoogleVerify999",
          bing_verification_code: "LiveBingMsValidate888",
        },
        "super_owner",
      );
      const updatedVerif = await getPublicSeoVerification(spiedDb);
      expect(updatedVerif.google).toBe("LiveUpdatedGoogleVerify999");
      expect(updatedVerif.bing).toBe("LiveBingMsValidate888");

      // Sitemap stats helper explicitly writes and invalidates cache
      const stats = await recordSitemapGenerationStats(spiedDb, 142);
      expect(stats.url_count).toBe(142);
      const freshCfg = await getSeoConfigReadOnly(spiedDb);
      expect(freshCfg.last_sitemap_url_count).toBe(142);
    } finally {
      db.close();
    }
  });
});
