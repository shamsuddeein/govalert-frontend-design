import { describe, it, expect, beforeEach, vi } from "vitest";
import { createClient } from "@libsql/client";
import { readFileSync } from "node:fs";
import { applySqlMigrations } from "./schema-migrations";
import {
  clearAllReadCaches,
  getCachedOrLoad,
  getReadCacheStats,
  invalidateReadCache,
} from "./read-cache";
import { RedirectManager } from "./redirects";
import { SettingsFlagsStore } from "./settings-flags";
import { TursoMediaStorageAdapter } from "./media-storage";

const PNG_1X1_B64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

describe("Public read-cache helper & single-flight optimizations", () => {
  beforeEach(() => {
    clearAllReadCaches();
    vi.useRealTimers();
  });

  it("caches resolved values within TTL and reloads after expiration", async () => {
    vi.useFakeTimers();
    let calls = 0;
    const loader = async () => {
      calls += 1;
      return { seq: calls };
    };

    const first = await getCachedOrLoad("jobs:test", 1_000, loader);
    const second = await getCachedOrLoad("jobs:test", 1_000, loader);
    expect(first).toEqual({ seq: 1 });
    expect(second).toEqual({ seq: 1 });
    expect(calls).toBe(1);

    await vi.advanceTimersByTimeAsync(1_200);
    const third = await getCachedOrLoad("jobs:test", 1_000, loader);
    expect(third).toEqual({ seq: 2 });
    expect(calls).toBe(2);
  });

  it("deduplicates concurrent in-flight requests into a single loader call", async () => {
    let calls = 0;
    let release!: () => void;
    const gate = new Promise<void>((r) => {
      release = r;
    });

    const loader = async () => {
      calls += 1;
      await gate;
      return { ok: true, count: calls };
    };

    const p1 = getCachedOrLoad("agencies:list", 30_000, loader);
    const p2 = getCachedOrLoad("agencies:list", 30_000, loader);
    const p3 = getCachedOrLoad("agencies:list", 30_000, loader);

    expect(getReadCacheStats().inFlightCount).toBe(1);
    release();
    const results = await Promise.all([p1, p2, p3]);
    expect(calls).toBe(1);
    expect(results).toEqual([
      { ok: true, count: 1 },
      { ok: true, count: 1 },
      { ok: true, count: 1 },
    ]);
    expect(getReadCacheStats().inFlightCount).toBe(0);
  });

  it("invalidates only matching prefixes and blocks stale in-flight writes after invalidation", async () => {
    await getCachedOrLoad("agencies:list", 30_000, async () => ["cbn"]);

    let releaseFirst!: (val: string[]) => void;
    const firstLoad = getCachedOrLoad(
      "jobs:approved",
      30_000,
      () =>
        new Promise<string[]>((resolve) => {
          releaseFirst = resolve;
        }),
    );

    // Mutate/invalidate while firstLoad is still pending DB read
    invalidateReadCache("jobs:");
    await expect(getCachedOrLoad("agencies:list", 30_000, async () => ["changed"])).resolves.toEqual(["cbn"]);

    // Subsequent reader after invalidation must get a fresh loader instead of stale in-flight result
    let secondCalls = 0;
    const freshLoad = await getCachedOrLoad("jobs:approved", 30_000, async () => {
      secondCalls += 1;
      return ["fresh-job"];
    });
    expect(freshLoad).toEqual(["fresh-job"]);
    expect(secondCalls).toBe(1);

    // Finish the delayed stale flight; it must NOT overwrite "fresh-job" in cache
    releaseFirst(["stale-job"]);
    await firstLoad;
    const afterStale = await getCachedOrLoad("jobs:approved", 30_000, async () => ["should-not-run"]);
    expect(afterStale).toEqual(["fresh-job"]);
  });

  it("coalesces concurrent RedirectManager.getActiveRulesReadOnly calls and clears on invalidateCache", async () => {
    const db = createClient({ url: ":memory:" });
    await applySqlMigrations(db);
    let execCount = 0;
    const trackedDb = {
      execute: (stmt: any) => {
        execCount += 1;
        return db.execute(stmt);
      },
      batch: db.batch.bind(db),
      transaction: db.transaction.bind(db),
    };

    const manager = new RedirectManager(trackedDb as any);
    const results = await Promise.all([
      manager.getActiveRulesReadOnly(),
      manager.getActiveRulesReadOnly(),
      manager.getActiveRulesReadOnly(),
      manager.getActiveRulesReadOnly(),
    ]);
    expect(results[0].length).toBeGreaterThan(20);
    // Single-flight ensures only 1 set of DB reads (tableCheck + Promise.all([marker, rows])) across 4 callers
    const afterColdBatch = execCount;
    expect(afterColdBatch).toBeLessThanOrEqual(3);

    // Cached repeat hits zero DB queries
    await manager.getActiveRulesReadOnly();
    expect(execCount).toBe(afterColdBatch);

    // Invalidating resets cache cleanly
    manager.invalidateCache();
    await manager.getActiveRulesReadOnly();
    expect(execCount).toBeGreaterThan(afterColdBatch);
  });

  it("caches anonymous site-config without leaking staff flags and invalidates on write", async () => {
    const db = createClient({ url: ":memory:" });
    await applySqlMigrations(db);
    let execCount = 0;
    const trackedDb = {
      execute: (stmt: any) => {
        execCount += 1;
        return db.execute(stmt);
      },
      batch: db.batch.bind(db),
      transaction: db.transaction.bind(db),
    };

    const store = new SettingsFlagsStore(trackedDb as any);
    const staffFirst = await store.getPublicSiteConfig({ isStaff: true });
    expect("ops.media_library_beta" in staffFirst.flags).toBe(true);

    const execBeforeAnon = execCount;
    const anon1 = await store.getPublicSiteConfig({ isStaff: false });
    expect("ops.media_library_beta" in anon1.flags).toBe(false);
    expect("ui.closing_soon_strip" in anon1.flags).toBe(true);
    const execAfterFirstAnon = execCount;
    expect(execAfterFirstAnon).toBeGreaterThan(execBeforeAnon);

    // Second anonymous call must hit cache (0 DB executes)
    const anon2 = await store.getPublicSiteConfig({ isStaff: false });
    expect(anon2).toEqual(anon1);
    expect(execCount).toBe(execAfterFirstAnon);

    // Updating a public setting must invalidate cached anonymous site-config immediately
    await store.updateSetting({
      key: "site.announcement_banner_text",
      value: "New verified deadline notice",
      actor: "admin@test",
      actorRole: "super_admin",
      reason: "Cache invalidation verification",
    });
    const anon3 = await store.getPublicSiteConfig({ isStaff: false });
    expect(anon3.settings["site.announcement_banner_text"]).toBe("New verified deadline notice");
  });

  it("loads lightweight metadata in TursoMediaStorageAdapter.getMeta and respects quarantine", async () => {
    const db = createClient({ url: ":memory:" });
    await applySqlMigrations(db);
    const adapter = new TursoMediaStorageAdapter(db);

    const stored = await adapter.put({
      kind: "logo",
      ownerKey: "cache-test-logo",
      mimeType: "image/png",
      dataBase64: PNG_1X1_B64,
      uploadedBy: "tester",
    });
    await adapter.reconcileUsages();

    const meta = await adapter.getMeta("logo", "cache-test-logo", { includeQuarantined: false });
    expect(meta).not.toBeNull();
    expect(meta?.mimeType).toBe("image/png");
    expect(meta?.updatedAt).toBe(stored.updatedAt);
    expect(meta?.sha256).toBe(stored.sha256);

    const qRes = await adapter.quarantineById(stored.id, "tester", "Test quarantine visibility");
    expect(qRes.ok).toBe(true);

    expect(await adapter.getMeta("logo", "cache-test-logo", { includeQuarantined: false })).toBeNull();
    expect(await adapter.getMeta("logo", "cache-test-logo", { includeQuarantined: true })).not.toBeNull();
  });

  it("skips caching when shouldCache returns false (e.g. 404 misses or non-approved rows)", async () => {
    let calls = 0;
    const missResult = await getCachedOrLoad(
      "jobs:row:missing",
      30_000,
      async () => {
        calls += 1;
        return null;
      },
      { shouldCache: (v) => v !== null },
    );
    expect(missResult).toBeNull();

    // Second call must hit loader again because null was skipped
    await getCachedOrLoad(
      "jobs:row:missing",
      30_000,
      async () => {
        calls += 1;
        return { status: "PENDING" };
      },
      { shouldCache: (v) => v !== null && v.status === "APPROVED" },
    );
    expect(calls).toBe(2);

    // Third call returning APPROVED IS cached
    const approved = await getCachedOrLoad(
      "jobs:row:missing",
      30_000,
      async () => {
        calls += 1;
        return { status: "APPROVED" };
      },
      { shouldCache: (v) => v !== null && v.status === "APPROVED" },
    );
    expect(approved).toEqual({ status: "APPROVED" });

    const cachedHit = await getCachedOrLoad(
      "jobs:row:missing",
      30_000,
      async () => {
        calls += 1;
        return { status: "SHOULD_NOT_RUN" };
      },
      { shouldCache: (v) => v !== null && v.status === "APPROVED" },
    );
    expect(cachedHit).toEqual({ status: "APPROVED" });
    expect(calls).toBe(3);
  });

  it("uses single-JOIN auth lookup and caches public API routes without caching previews", () => {
    const apiSrc = readFileSync(new URL("./api.ts", import.meta.url), "utf8");
    expect(apiSrc).toContain("AND EXISTS (");
    expect(apiSrc).toContain("FROM staff_roles sr WHERE sr.user_id = u.id ORDER BY sr.updated_at DESC LIMIT 1");
    expect(apiSrc).toContain("`jobs:row:${id}`");
    expect(apiSrc).toContain("`agencies:detail:${lower}:${today}`");
    expect(apiSrc).toContain("`blog:post:${slug}`");
    expect(apiSrc).toContain('getCachedOrLoad("cms:all-rows"');
    expect(apiSrc).toContain('getCachedOrLoad("institutions:approved-dataset"');
    expect(apiSrc).toContain('invalidateReadCache("taxonomies:"');
  });
});
