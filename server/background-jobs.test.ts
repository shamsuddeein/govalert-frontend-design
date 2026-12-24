import { createClient } from "@libsql/client";
import { describe, expect, it } from "vitest";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { rm } from "node:fs/promises";
import { Worker } from "node:worker_threads";
import { applySqlMigrations } from "./schema-migrations";
import {
  BackgroundJobError,
  DEFAULT_SCHEDULED_TASKS,
  SUPPORTED_JOB_TYPES,
  cancelBackgroundJob,
  claimNextDueJob,
  completeBackgroundJob,
  computeBackoffSeconds,
  enqueueBackgroundJob,
  enqueueDueScheduledTasks,
  ensureScheduledTasksSeeded,
  failBackgroundJob,
  getBackgroundJobStats,
  retryBackgroundJob,
  runWorkerBatch,
  updateScheduledTask,
  verifyCronAuthorization,
} from "./background-jobs";

async function createMigratedDb() {
  const client = createClient({ url: ":memory:" });
  await applySqlMigrations(client);
  return client;
}

describe("Gate 7 Durable Background Jobs & Schedules", () => {
  it("never includes autonomous external Telegram or social publishing job types by policy", () => {
    expect(SUPPORTED_JOB_TYPES).not.toContain("telegram_broadcast");
    expect(SUPPORTED_JOB_TYPES).not.toContain("social_autopublish");
    expect(DEFAULT_SCHEDULED_TASKS.every((t) => SUPPORTED_JOB_TYPES.includes(t.jobType))).toBe(true);
  });

  it("enqueues idempotently without duplicate rows on identical idempotency keys", async () => {
    const db = await createMigratedDb();
    try {
      const first = await enqueueBackgroundJob(db, {
        jobType: "portal_health_digest",
        idempotencyKey: "digest:2026-12-19",
        payload: { scope: "daily" },
        triggeredBy: "owner",
      });
      const second = await enqueueBackgroundJob(db, {
        jobType: "portal_health_digest",
        idempotencyKey: "digest:2026-12-19",
        payload: { scope: "daily-retry" },
        triggeredBy: "owner",
      });

      expect(first.deduplicated).toBe(false);
      expect(second.deduplicated).toBe(true);
      expect(second.job.id).toBe(first.job.id);

      const countRes = await db.execute("SELECT COUNT(*) AS c FROM background_jobs");
      expect(Number(countRes.rows[0].c)).toBe(1);
    } finally {
      db.close();
    }
  });

  it("prevents concurrent double-execution across independent DB connections", async () => {
    const dbFile = join(tmpdir(), `bg-jobs-race-${process.pid}-${Date.now()}.db`);
    const fileUrl = `file:${dbFile.replace(/\\/g, "/")}`;
    const connA = createClient({ url: fileUrl });

    try {
      await connA.execute("PRAGMA journal_mode = WAL");
      await connA.execute("PRAGMA busy_timeout = 5000");
      await applySqlMigrations(connA);

      const t0 = new Date();
      const { job } = await enqueueBackgroundJob(connA, {
        jobType: "expired_invites_cleanup",
        idempotencyKey: "race-single-job",
        triggeredBy: "race-test",
        now: t0,
      });

      const workerClaimPromise = new Promise<{ id: number; lockedBy: string } | null>(
        (resolve, reject) => {
          const workerCode = `
            const { workerData, parentPort } = require("node:worker_threads");
            import("@libsql/client").then(async ({ createClient }) => {
              const client = createClient({ url: workerData.fileUrl });
              try {
                await client.execute("PRAGMA busy_timeout = 5000");
                const nowIso = new Date().toISOString();
                const leaseExpiresIso = new Date(Date.now() + 120000).toISOString();
                const tx = await client.transaction("write");
                try {
                  const cand = await tx.execute({
                    sql: "SELECT id FROM background_jobs WHERE status = 'queued' AND run_after <= ? ORDER BY priority ASC, id ASC LIMIT 1",
                    args: [nowIso],
                  });
                  if (cand.rows.length === 0) {
                    await tx.commit();
                    parentPort.postMessage(null);
                    return;
                  }
                  const upd = await tx.execute({
                    sql: "UPDATE background_jobs SET status = 'running', attempts = attempts + 1, locked_by = 'worker-beta', locked_at = ?, lease_expires_at = ?, started_at = COALESCE(started_at, ?), updated_at = ? WHERE id = ? AND status = 'queued' RETURNING id, locked_by",
                    args: [nowIso, leaseExpiresIso, nowIso, nowIso, Number(cand.rows[0].id)],
                  });
                  await tx.commit();
                  parentPort.postMessage(upd.rows.length > 0 ? { id: Number(upd.rows[0].id), lockedBy: String(upd.rows[0].locked_by) } : null);
                } catch (err) {
                  await tx.rollback().catch(() => {});
                  throw err;
                }
              } finally {
                client.close();
              }
            }).catch((err) => parentPort.postMessage({ error: err instanceof Error ? err.message : String(err) }));
          `;
          const w = new Worker(workerCode, { eval: true, workerData: { fileUrl } });
          w.once("message", (msg) => {
            if (msg && typeof msg === "object" && "error" in msg) {
              reject(new Error(String(msg.error)));
            } else {
              resolve(msg as { id: number; lockedBy: string } | null);
            }
          });
          w.once("error", reject);
        },
      );

      const [claimA, claimB] = await Promise.all([
        claimNextDueJob(connA, "worker-alpha"),
        workerClaimPromise,
      ]);

      const winners = [
        claimA ? { id: claimA.id, lockedBy: claimA.lockedBy } : null,
        claimB,
      ].filter((c): c is { id: number; lockedBy: string } => c !== null);

      expect(winners.length).toBe(1);
      expect(winners[0].id).toBe(job.id);
      expect(["worker-alpha", "worker-beta"]).toContain(winners[0].lockedBy);
    } finally {
      connA.close();
      await Promise.all([
        rm(dbFile, { force: true }).catch(() => {}),
        rm(`${dbFile}-wal`, { force: true }).catch(() => {}),
        rm(`${dbFile}-shm`, { force: true }).catch(() => {}),
      ]);
    }
  });

  it("reclaims expired leases and fences stale workers against overwriting results", async () => {
    const db = await createMigratedDb();
    try {
      const t0 = new Date("2026-12-19T12:00:00.000Z");
      await enqueueBackgroundJob(db, {
        jobType: "session_rate_limit_prune",
        maxAttempts: 3,
        now: t0,
      });

      const claim1 = await claimNextDueJob(db, "worker-stale", { leaseSeconds: 30, now: t0 });
      expect(claim1?.attempts).toBe(1);
      expect(claim1?.lockedBy).toBe("worker-stale");

      // Advance clock past lease expiry (31s later) -> worker-fresh steals expired lease
      const tExpired = new Date("2026-12-19T12:00:31.000Z");
      const claim2 = await claimNextDueJob(db, "worker-fresh", {
        leaseSeconds: 60,
        now: tExpired,
      });
      expect(claim2?.id).toBe(claim1?.id);
      expect(claim2?.attempts).toBe(2);
      expect(claim2?.lockedBy).toBe("worker-fresh");

      // Stale worker finishing late MUST be fenced out
      const staleComplete = await completeBackgroundJob(db, {
        jobId: claim1!.id,
        workerId: "worker-stale",
        result: { bogus: true },
        now: tExpired,
      });
      expect(staleComplete.updated).toBe(false);

      // Fresh worker finishes cleanly
      const freshComplete = await completeBackgroundJob(db, {
        jobId: claim2!.id,
        workerId: "worker-fresh",
        result: { pruned: 4 },
        now: tExpired,
      });
      expect(freshComplete.updated).toBe(true);
      expect(freshComplete.job?.status).toBe("succeeded");
      expect(freshComplete.job?.result).toEqual({ pruned: 4 });
    } finally {
      db.close();
    }
  });

  it("retries failed jobs with backoff until max_attempts -> dead_letter, supports retry and cancel", async () => {
    const db = await createMigratedDb();
    try {
      expect(computeBackoffSeconds(1)).toBe(30);
      expect(computeBackoffSeconds(2)).toBe(60);
      expect(computeBackoffSeconds(10)).toBe(3600);

      const t0 = new Date("2026-12-19T10:00:00.000Z");
      const { job } = await enqueueBackgroundJob(db, {
        jobType: "media_usage_reconcile",
        maxAttempts: 2,
        now: t0,
      });

      // Attempt 1 fails -> queued with +30s backoff
      const c1 = await claimNextDueJob(db, "w1", { now: t0 });
      const f1 = await failBackgroundJob(db, {
        jobId: c1!.id,
        workerId: "w1",
        error: "transient db timeout",
        now: t0,
      });
      expect(f1.requeued).toBe(true);
      expect(f1.deadLettered).toBe(false);
      expect(f1.job?.status).toBe("queued");
      expect(f1.job?.runAfter).toBe("2026-12-19T10:00:30.000Z");

      // Not due yet at +10s
      expect(await claimNextDueJob(db, "w1", { now: new Date("2026-12-19T10:00:10.000Z") })).toBeNull();

      // Due at +35s -> Attempt 2 fails -> dead_letter
      const t2 = new Date("2026-12-19T10:00:35.000Z");
      const c2 = await claimNextDueJob(db, "w2", { now: t2 });
      const f2 = await failBackgroundJob(db, {
        jobId: c2!.id,
        workerId: "w2",
        error: "permanent failure",
        now: t2,
      });
      expect(f2.requeued).toBe(false);
      expect(f2.deadLettered).toBe(true);
      expect(f2.job?.status).toBe("dead_letter");

      // Manual retry resets attempts to 0 and status to queued
      const retried = await retryBackgroundJob(db, job.id, "owner", new Date("2026-12-19T10:01:00.000Z"));
      expect(retried.after.status).toBe("queued");
      expect(retried.after.attempts).toBe(0);

      // Run batch succeeds cleanly
      const batch = await runWorkerBatch(db, {
        maxJobs: 5,
        handlers: {
          media_usage_reconcile: async () => ({ reconciled: true }),
        },
      });
      expect(batch.processed).toBe(1);
      expect(batch.succeeded).toBe(1);

      // Retrying/cancelling a succeeded job fails closed with 409
      await expect(cancelBackgroundJob(db, job.id, "owner")).rejects.toBeInstanceOf(
        BackgroundJobError,
      );

      // Enqueue and cancel a queued job
      const q = await enqueueBackgroundJob(db, { jobType: "portal_health_digest" });
      const cancelled = await cancelBackgroundJob(db, q.job.id, "owner");
      expect(cancelled.after.status).toBe("cancelled");

      const stats = await getBackgroundJobStats(db);
      expect(stats.succeeded).toBe(1);
      expect(stats.cancelled).toBe(1);
    } finally {
      db.close();
    }
  });

  it("enqueues each due scheduled task at most once per window slot even under concurrent ticks", async () => {
    const db = await createMigratedDb();
    try {
      const tSeed = new Date("2026-12-19T00:00:00.000Z");
      await ensureScheduledTasksSeeded(db, tSeed);
      await updateScheduledTask(db, "media-usage-reconcile", {
        enabled: false,
        actor: "owner",
        now: tSeed,
      });

      // Jump ahead 2 hours: enabled tasks (15m, 60m) are due; 6h & 24h & paused disabled task are skipped
      const tDue = new Date("2026-12-19T02:00:00.000Z");
      const [tick1, tick2] = await Promise.all([
        enqueueDueScheduledTasks(db, { now: tDue }),
        enqueueDueScheduledTasks(db, { now: tDue }),
      ]);

      const expectedDueKeys = DEFAULT_SCHEDULED_TASKS.filter(
        (t) =>
          t.enabled &&
          t.taskKey !== "media-usage-reconcile" &&
          (t.intervalMinutes <= 120 ||
            t.taskKey === "daily-backup-snapshot" ||
            t.taskKey === "daily-full-encrypted-backup"),
      ).map((t) => t.taskKey);

      const totalNew = tick1.enqueued.length + tick2.enqueued.length;
      expect(totalNew).toBe(expectedDueKeys.length);
      const jobKeys = [...tick1.enqueued, ...tick2.enqueued].map((j) => j.scheduledTaskKey);
      expect(jobKeys.sort()).toEqual([...expectedDueKeys].sort());
      expect(jobKeys).not.toContain("media-usage-reconcile");
    } finally {
      db.close();
    }
  });

  it("fails closed on missing, malformed, or mismatched CRON_SECRET headers", () => {
    expect(verifyCronAuthorization("Bearer some-token", undefined).ok).toBe(false);
    expect(verifyCronAuthorization("Bearer short", "short").ok).toBe(false);
    expect(verifyCronAuthorization(null, "0123456789abcdef0123456789abcdef").ok).toBe(false);
    expect(
      verifyCronAuthorization("Bearer wrong-token", "0123456789abcdef0123456789abcdef").ok,
    ).toBe(false);
    expect(
      verifyCronAuthorization(
        "Bearer 0123456789abcdef0123456789abcdef",
        "0123456789abcdef0123456789abcdef",
      ).ok,
    ).toBe(true);
  });
});
