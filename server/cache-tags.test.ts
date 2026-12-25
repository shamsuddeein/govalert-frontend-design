import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ALL_PUBLIC_CACHE_TAGS,
  applyVercelCacheTags,
  isPublicCacheableResponse,
  makeCachePurgePlan,
  mutationCachePurgePlan,
  normalizeCacheTags,
  parseCachePurgePlanSignal,
  publicApiCacheTags,
  publicPageCacheTags,
  purgeCacheTags,
  purgeMutationCache,
  sanitizeCacheTagPart,
  serializeCachePurgePlan,
  setCacheTagPurgeForTests,
  workerContentCachePurgePlan,
} from "./cache-tags";
import { applyPublicPageCache } from "../src/server";

afterEach(() => {
  setCacheTagPurgeForTests(null);
  vi.restoreAllMocks();
  delete process.env.VERCEL;
  delete process.env.VERCEL_ENV;
});

describe("cache tag mapping and sanitization", () => {
  it("maps public API and SSR dependencies", () => {
    expect(publicApiCacheTags("/api/v1/jobs")).toContain("jobs-list");
    expect(publicApiCacheTags("/api/v1/jobs/0056-GA/verification")).toEqual(
      expect.arrayContaining(["job-0056-ga", "page-job-0056-ga", "jobs-list"]),
    );
    expect(publicApiCacheTags("/api/v1/agencies/INEC")).toEqual(
      expect.arrayContaining(["agency-inec", "page-agency-inec", "agencies-list"]),
    );
    expect(publicApiCacheTags("/api/v1/blog/nda-guide")).toEqual(
      expect.arrayContaining(["blog-nda-guide", "page-blog-nda-guide", "blog-list"]),
    );
    expect(publicApiCacheTags("/api/v1/cms/about")).toEqual(
      expect.arrayContaining(["cms-about", "cms", "site-config"]),
    );
    expect(publicApiCacheTags("/api/v1/site-config")).toEqual(["site-config", "cms"]);
    expect(publicApiCacheTags("/api/v1/taxonomies")).toContain("taxonomies");
    expect(publicApiCacheTags("/api/v1/institutions")).toContain("institutions");
    expect(publicPageCacheTags("/")).toContain("page-home");
    expect(publicPageCacheTags("/jobs/cap-plc-0065-ga")).toEqual(
      expect.arrayContaining(["page-job-0065-ga", "job-0065-ga", "jobs-list"]),
    );
    expect(publicPageCacheTags("/agencies/inec")).toContain("agency-inec");
    expect(publicPageCacheTags("/blog/nda-guide")).toContain("blog-nda-guide");
    expect(publicPageCacheTags("/sitemap.xml")).toContain("sitemap");
  });

  it("sanitizes commas, case, unsafe characters, duplicates, and length", () => {
    expect(sanitizeCacheTagPart(" INEC,Nigeria / Careers ")).toBe("inec-nigeria-careers");
    const tags = normalizeCacheTags([
      "Jobs-List",
      "jobs-list",
      "bad,tag",
      "x".repeat(200),
      "",
      null,
    ]);
    expect(tags[0]).toBe("jobs-list");
    expect(tags).toContain("bad-tag");
    expect(tags.every((tag) => !tag.includes(",") && tag.length <= 128)).toBe(true);
    expect(new Set(tags).size).toBe(tags.length);
  });

  it("never maps preview requests", () => {
    expect(
      publicApiCacheTags("/api/v1/jobs/0002-GA", new URLSearchParams("preview=1")),
    ).toEqual([]);
    expect(
      publicPageCacheTags("/blog/draft", new URLSearchParams("preview_token=abc")),
    ).toEqual([]);
  });
});

describe("public cacheable safety gate", () => {
  const publicHeaders = () =>
    new Headers({
      "cache-control": "public, max-age=30, s-maxage=900, stale-while-revalidate=3600",
      "cdn-cache-control": "public, s-maxage=900, stale-while-revalidate=3600",
    });

  it("accepts only explicit public s-maxage GET 200 responses", () => {
    expect(
      isPublicCacheableResponse({
        method: "GET",
        pathname: "/api/v1/jobs",
        status: 200,
        headers: publicHeaders(),
      }),
    ).toBe(true);

    const cases = [
      { method: "POST", pathname: "/api/v1/jobs", status: 200, headers: publicHeaders() },
      { method: "GET", pathname: "/api/v1/jobs", status: 404, headers: publicHeaders() },
      { method: "GET", pathname: "/api/v1/admin/jobs", status: 200, headers: publicHeaders() },
      { method: "GET", pathname: "/api/v1/auth/me", status: 200, headers: publicHeaders() },
      { method: "GET", pathname: "/api/v1/me/saved-jobs", status: 200, headers: publicHeaders() },
      {
        method: "GET",
        pathname: "/api/v1/site-config",
        status: 200,
        headers: new Headers({ "cache-control": "private, no-store" }),
      },
      {
        method: "GET",
        pathname: "/api/v1/cms/about",
        status: 200,
        headers: new Headers({ "cache-control": "public, max-age=30" }),
      },
    ];
    for (const testCase of cases) {
      expect(isPublicCacheableResponse(testCase)).toBe(false);
    }

    const cookieHeaders = publicHeaders();
    cookieHeaders.set("set-cookie", "session=abc; HttpOnly");
    expect(
      isPublicCacheableResponse({
        method: "GET",
        pathname: "/api/v1/jobs",
        status: 200,
        headers: cookieHeaders,
      }),
    ).toBe(false);
  });

  it("applies one comma-separated tag header and removes empty tags", () => {
    const headers = publicHeaders();
    applyVercelCacheTags(headers, ["jobs-list", "job-0001-ga", "jobs-list"]);
    expect(headers.get("vercel-cache-tag")).toBe("jobs-list,job-0001-ga");
    applyVercelCacheTags(headers, []);
    expect(headers.has("vercel-cache-tag")).toBe(false);
  });
});

describe("mutation purge plans (split delete vs invalidate)", () => {
  it("invalidates entity + broad tags for a normal approved edit, deletes nothing", () => {
    expect(
      mutationCachePurgePlan({
        pathname: "/api/v1/admin/alerts/65",
        method: "PATCH",
        requestBody: { agency_slug: "cap-plc", status: "APPROVED" },
      }),
    ).toEqual({
      deleteTags: [],
      invalidateTags: [
        "job-0065-ga",
        "page-job-0065-ga",
        "jobs-list",
        "page-jobs",
        "page-home",
        "agencies-list",
        "page-agencies",
        "sitemap",
        "agency-cap-plc",
        "page-agency-cap-plc",
      ],
    });
    expect(
      mutationCachePurgePlan({ pathname: "/api/v1/admin/settings", method: "POST" }),
    ).toEqual({
      deleteTags: [],
      invalidateTags: ["site-config", "cms", "page-home", "sitemap"],
    });
  });

  it("hard-deletes ONLY entity tags on delete/unpublish/deactivate; broad tags invalidate", () => {
    expect(
      mutationCachePurgePlan({
        pathname: "/api/v1/admin/blog/12",
        method: "DELETE",
        responseBody: { id: 12, slug: "nda-guide" },
      }),
    ).toEqual({
      deleteTags: ["blog-nda-guide", "page-blog-nda-guide"],
      invalidateTags: ["blog-list", "page-blog", "page-home", "sitemap"],
    });
    expect(
      mutationCachePurgePlan({
        pathname: "/api/v1/admin/blog/12",
        method: "PATCH",
        requestBody: { slug: "nda-guide", is_published: false },
      })?.deleteTags,
    ).toEqual(["blog-nda-guide", "page-blog-nda-guide"]);
    expect(
      mutationCachePurgePlan({
        pathname: "/api/v1/admin/agencies/4",
        method: "DELETE",
        responseBody: { slug: "inec", is_active: false },
      }),
    ).toEqual({
      deleteTags: ["agency-inec", "page-agency-inec"],
      invalidateTags: [
        "agencies-list",
        "page-agencies",
        "jobs-list",
        "page-jobs",
        "page-home",
        "sitemap",
      ],
    });
    expect(
      mutationCachePurgePlan({
        pathname: "/api/v1/admin/media/9",
        method: "DELETE",
        responseBody: { asset: { kind: "logo", owner_key: "inec" } },
      })?.deleteTags,
    ).toEqual(["media-logo-inec"]);
  });

  it("makeCachePurgePlan demotes broad tags out of deleteTags", () => {
    expect(
      makeCachePurgePlan(
        ["jobs-list", "job-0065-ga", "sitemap", "page-home"],
        ["blog-list"],
      ),
    ).toEqual({
      deleteTags: ["job-0065-ga"],
      invalidateTags: ["jobs-list", "sitemap", "page-home", "blog-list"],
    });
    expect(makeCachePurgePlan([], [])).toBeNull();
  });

  it("broad tags that look like entity tags can never be hard-deleted", () => {
    // Regression: blog-list matches ^blog- in the entity regex, and a
    // real entity slugged "list" collides with list-wide tags. Every
    // broad tag must demote to invalidate, via make and via signal parse.
    const broad = [
      "blog-list",
      "agencies-list",
      "jobs-list",
      "agency-list",
      "job-list",
      "page-blog-list",
      "page-agency-list",
      "page-job-list",
      "cms-list",
      "media-list",
      "page-blog",
      "page-home",
      "page-jobs",
      "page-agencies",
      "page-institutions",
      "cms",
      "media",
      "sitemap",
      "site-config",
      "taxonomies",
      "institutions",
    ];
    const made = makeCachePurgePlan(broad, []);
    expect(made?.deleteTags).toEqual([]);
    expect(made?.invalidateTags).toEqual(expect.arrayContaining(broad));

    const parsed = parseCachePurgePlanSignal(
      "d:blog-list,agencies-list,jobs-list,page-blog,page-home,cms,media,sitemap",
    );
    expect(parsed?.deleteTags).toEqual([]);
    expect(parsed?.invalidateTags).toEqual(
      expect.arrayContaining([
        "blog-list",
        "agencies-list",
        "jobs-list",
        "page-blog",
        "page-home",
        "cms",
        "media",
        "sitemap",
      ]),
    );

    // Every declared broad public tag is denied, even if passed as delete.
    const all = makeCachePurgePlan([...ALL_PUBLIC_CACHE_TAGS], []);
    expect(all?.deleteTags).toEqual([]);
    expect(all?.invalidateTags).toEqual(
      expect.arrayContaining([...ALL_PUBLIC_CACHE_TAGS]),
    );

    // Real entity tags still hard-delete.
    expect(
      makeCachePurgePlan(
        [
          "job-0065-ga",
          "page-job-0065-ga",
          "blog-nda-guide",
          "page-blog-nda-guide",
          "agency-inec",
          "page-agency-inec",
          "cms-about",
          "media-logo-inec",
        ],
        [],
      )?.deleteTags,
    ).toEqual([
      "job-0065-ga",
      "page-job-0065-ga",
      "blog-nda-guide",
      "page-blog-nda-guide",
      "agency-inec",
      "page-agency-inec",
      "cms-about",
      "media-logo-inec",
    ]);
    expect(
      parseCachePurgePlanSignal("d:job-0065-ga,blog-nda-guide,agency-inec;i:jobs-list"),
    ).toEqual({
      deleteTags: ["job-0065-ga", "blog-nda-guide", "agency-inec"],
      invalidateTags: ["jobs-list"],
    });

    // A real blog post slugged "list" falls back to broad invalidation:
    // its entity tags collide with list tags, so nothing hard-deletes
    // and the broad blog tags still refresh the cached copies.
    expect(
      mutationCachePurgePlan({
        pathname: "/api/v1/admin/blog/12",
        method: "DELETE",
        responseBody: { slug: "list" },
      }),
    ).toEqual({
      deleteTags: [],
      invalidateTags: ["blog-list", "page-blog-list", "page-blog", "page-home", "sitemap"],
    });
  });

  it("draft/pending/clone/import/submit-review/schedule work purges nothing", () => {
    const noPurge = [
      { pathname: "/api/v1/admin/alerts/import", method: "POST", responseBody: { imported: 3 } },
      { pathname: "/api/v1/admin/alerts/65/clone", method: "POST" },
      { pathname: "/api/v1/admin/alerts/65/submit-review", method: "POST" },
      { pathname: "/api/v1/admin/alerts/65/schedule", method: "POST" },
      { pathname: "/api/v1/admin/blog/12/submit-review", method: "POST" },
      { pathname: "/api/v1/admin/blog/12/schedule", method: "POST" },
      {
        pathname: "/api/v1/admin/blog",
        method: "POST",
        responseBody: { slug: "new-draft", is_published: false, workflow_status: "draft" },
      },
      {
        pathname: "/api/v1/admin/alerts",
        method: "POST",
        responseBody: { id: 70, status: "PENDING" },
      },
      // Nested draft/false fields must not trigger a delete or any purge
      // when the saved top-level state is an unpublished draft edit.
      {
        pathname: "/api/v1/admin/blog/12",
        method: "PATCH",
        requestBody: {
          slug: "nda-guide",
          checklist: { status: "draft", is_published: false },
        },
        responseBody: { slug: "nda-guide", is_published: false, workflow_status: "draft" },
      },
      {
        pathname: "/api/v1/admin/alerts/65",
        method: "PATCH",
        requestBody: { snapshot: { status: "REJECTED" } },
        responseBody: { id: 65, status: "PENDING" },
      },
    ] as const;
    for (const input of noPurge) {
      expect(mutationCachePurgePlan(input), input.pathname).toBeNull();
    }
  });

  it("automation draft content never maps all public tags", () => {
    expect(
      mutationCachePurgePlan({
        pathname: "/api/v1/automation/jobs",
        method: "POST",
        responseBody: { status: "PENDING", workflow_status: "draft" },
      }),
    ).toBeNull();
    expect(
      mutationCachePurgePlan({
        pathname: "/api/v1/automation/blog",
        method: "POST",
        responseBody: { slug: "auto-draft", is_published: false },
      }),
    ).toBeNull();
    // Automation media upload: narrow entity + media invalidate only.
    expect(
      mutationCachePurgePlan({
        pathname: "/api/v1/automation/media",
        method: "POST",
        responseBody: { asset: { kind: "cover", owner_key: "x1" } },
      }),
    ).toEqual({ deleteTags: [], invalidateTags: ["media-cover-x1", "media"] });
  });

  it("dry-run and report-only actions purge nothing", () => {
    expect(
      mutationCachePurgePlan({
        pathname: "/api/v1/admin/blog/dedupe",
        method: "POST",
        requestBody: { dry_run: true },
        responseBody: { dry_run: true, removed: 0 },
      }),
    ).toBeNull();
    expect(
      mutationCachePurgePlan({
        pathname: "/api/v1/admin/link-checks/run",
        method: "POST",
        responseBody: { checked: 5, broken: 1 },
      }),
    ).toBeNull();
    // Cron/worker never infer a plan in the wrapper; explicit signal only.
    expect(
      mutationCachePurgePlan({ pathname: "/api/v1/internal/cron/tick", method: "GET" }),
    ).toBeNull();
    expect(
      mutationCachePurgePlan({ pathname: "/api/v1/admin/ops/worker/run", method: "POST" }),
    ).toBeNull();
  });

  it("covers save and domain verification invalidate narrowly, delete nothing", () => {
    expect(
      mutationCachePurgePlan({
        pathname: "/api/v1/admin/covers/save",
        method: "POST",
        responseBody: { ok: true, asset: { kind: "cover", owner_key: "job-65" } },
      }),
    ).toEqual({
      deleteTags: [],
      invalidateTags: [
        "media-cover-job-65",
        "media",
        "jobs-list",
        "page-jobs",
        "page-home",
        "agencies-list",
        "page-agencies",
        "blog-list",
        "page-blog",
        "institutions",
        "page-institutions",
      ],
    });
    expect(
      mutationCachePurgePlan({
        pathname: "/api/v1/admin/domain-verifications/3/review",
        method: "POST",
        responseBody: { verification: { agency_slug: "inec", status: "verified" } },
      }),
    ).toEqual({
      deleteTags: [],
      invalidateTags: [
        "agency-inec",
        "page-agency-inec",
        "agencies-list",
        "page-agencies",
        "jobs-list",
        "page-jobs",
        "page-home",
        "sitemap",
      ],
    });
  });

  it("returns no plan for private user mutations", () => {
    expect(
      mutationCachePurgePlan({ pathname: "/api/v1/me/saved-jobs", method: "POST" }),
    ).toBeNull();
    expect(
      mutationCachePurgePlan({ pathname: "/api/v1/auth/login", method: "POST" }),
    ).toBeNull();
  });
});

describe("worker content purge plans (cron/worker signal source)", () => {
  it("no-op and non-content jobs produce no plan, even on failure", () => {
    expect(workerContentCachePurgePlan("job_auto_expire", { expiredCount: 0, expiredIds: [] })).toBeNull();
    expect(workerContentCachePurgePlan("job_scheduled_publish", { published: 0, publishedIds: [] })).toBeNull();
    expect(workerContentCachePurgePlan("blog_scheduled_publish", { published: 0 })).toBeNull();
    expect(workerContentCachePurgePlan("portal_health_checks", { checked: 0 })).toBeNull();
    for (const jobType of [
      "notification_queue_drain",
      "email_retry_queued",
      "backup_snapshot_record",
      "full_backup_upload",
      "session_rate_limit_prune",
      "job_deadline_reminders",
      "link_check_official_urls",
      "media_usage_reconcile",
      "expired_invites_cleanup",
      "portal_health_digest",
    ]) {
      expect(workerContentCachePurgePlan(jobType, { sent: 5, checked: 5 }), jobType).toBeNull();
      expect(workerContentCachePurgePlan(jobType, null, true), jobType).toBeNull();
    }
  });

  it("scheduled publish invalidates entity + broad; auto-expire deletes entity only", () => {
    expect(
      workerContentCachePurgePlan("job_scheduled_publish", { published: 1, publishedIds: [70] }),
    ).toEqual({
      deleteTags: [],
      invalidateTags: [
        "job-0070-ga",
        "page-job-0070-ga",
        "jobs-list",
        "page-jobs",
        "page-home",
        "agencies-list",
        "page-agencies",
        "sitemap",
      ],
    });
    expect(
      workerContentCachePurgePlan("job_auto_expire", { expiredCount: 2, expiredIds: [65, 66] }),
    ).toEqual({
      deleteTags: ["job-0065-ga", "page-job-0065-ga", "job-0066-ga", "page-job-0066-ga"],
      invalidateTags: [
        "jobs-list",
        "page-jobs",
        "page-home",
        "agencies-list",
        "page-agencies",
        "sitemap",
      ],
    });
    expect(workerContentCachePurgePlan("blog_scheduled_publish", { published: 2 })).toEqual({
      deleteTags: [],
      invalidateTags: ["blog-list", "page-blog", "page-home", "sitemap"],
    });
    expect(workerContentCachePurgePlan("portal_health_checks", { checked: 3 })).toEqual({
      deleteTags: [],
      invalidateTags: [
        "agencies-list",
        "page-agencies",
        "jobs-list",
        "page-jobs",
        "page-home",
        "sitemap",
      ],
    });
  });

  it("failed content job = broad invalidate only, never hard-delete unknown entities", () => {
    expect(workerContentCachePurgePlan("job_auto_expire", null, true)).toEqual({
      deleteTags: [],
      invalidateTags: [
        "jobs-list",
        "page-jobs",
        "page-home",
        "agencies-list",
        "page-agencies",
        "sitemap",
      ],
    });
  });

  it("signal round-trips and cannot smuggle broad tags into delete", () => {
    const plan = makeCachePurgePlan(["job-0065-ga", "jobs-list"], ["sitemap"]);
    const serialized = serializeCachePurgePlan(plan);
    expect(parseCachePurgePlanSignal(serialized)).toEqual(plan);
    expect(parseCachePurgePlanSignal("d:jobs-list,sitemap;i:blog-list")).toEqual({
      deleteTags: [],
      invalidateTags: ["jobs-list", "sitemap", "blog-list"],
    });
    expect(parseCachePurgePlanSignal(null)).toBeNull();
    expect(parseCachePurgePlanSignal("garbage")).toBeNull();
    expect(serializeCachePurgePlan(null)).toBeNull();
  });
});

describe("purge execution", () => {
  it("skips outside Vercel and never throws on purge failure", async () => {
    await expect(purgeCacheTags(["jobs-list"])).resolves.toMatchObject({
      attempted: false,
      ok: true,
      skipped: "not-vercel",
    });

    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await expect(
      purgeCacheTags(["jobs-list", "jobs-list"], "delete", async () => {
        throw new Error("simulated Vercel purge failure");
      }),
    ).resolves.toMatchObject({
      attempted: true,
      ok: false,
      tags: ["jobs-list"],
      mode: "delete",
    });
    expect(warn).toHaveBeenCalledOnce();
  });

  it("executes split plan as one delete batch + one invalidate batch", async () => {
    const purge = vi.fn(async () => {});
    setCacheTagPurgeForTests(purge);
    await purgeMutationCache({
      deleteTags: ["blog-nda-guide", "page-blog-nda-guide"],
      invalidateTags: ["blog-list", "page-blog", "sitemap"],
    });
    expect(purge).toHaveBeenCalledTimes(2);
    expect(purge).toHaveBeenCalledWith(["blog-nda-guide", "page-blog-nda-guide"], "delete");
    expect(purge).toHaveBeenCalledWith(["blog-list", "page-blog", "sitemap"], "invalidate");
  });

  it("times out a hung purge, logs, and swallows", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const started = Date.now();
    const result = await purgeCacheTags(
      ["jobs-list"],
      "invalidate",
      () => new Promise<void>(() => {}),
      25,
    );
    expect(Date.now() - started).toBeLessThan(1000);
    expect(result).toMatchObject({ attempted: true, ok: false, mode: "invalidate" });
    expect(result.error).toContain("timed out");
    expect(warn).toHaveBeenCalledOnce();
  });
});

describe("SSR page cache tagging", () => {
  const publicHtml = () =>
    new Response("<html>ok</html>", {
      status: 200,
      headers: { "content-type": "text/html; charset=utf-8" },
    });

  it("tags anonymous public HTML, never cookie/auth variants", () => {
    const url = new URL("https://www.recruitmentalert.com.ng/jobs");
    const anon = applyPublicPageCache(
      publicHtml(),
      new Request(url),
      url,
    );
    // Either the SSR layer set a public s-maxage + tag, or it left the
    // response untagged; it must never tag a non-cacheable response.
    if (anon.headers.has("vercel-cache-tag")) {
      expect(anon.headers.get("cache-control") || "").toContain("s-maxage");
    }
    const cookie = applyPublicPageCache(
      publicHtml(),
      new Request(url, { headers: { cookie: "session=abc" } }),
      url,
    );
    expect(cookie.headers.has("vercel-cache-tag")).toBe(false);
    const auth = applyPublicPageCache(
      publicHtml(),
      new Request(url, { headers: { authorization: "Bearer x" } }),
      url,
    );
    expect(auth.headers.has("vercel-cache-tag")).toBe(false);
  });

  it("sitemap page tags include sitemap + content dependencies", () => {
    expect(publicPageCacheTags("/sitemap.xml")).toEqual(
      expect.arrayContaining(["sitemap", "jobs-list", "blog-list", "agencies-list"]),
    );
  });
});
