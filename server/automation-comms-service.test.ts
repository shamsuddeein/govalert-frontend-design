import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { createClient } from "@libsql/client";
import { applySqlMigrations, reconcileAdditiveSchemaColumns } from "./schema-migrations";
import {
  DEFAULT_NOTIFICATION_TEMPLATES,
  authenticateAutomationApiKey,
  buildOpenApiSpecJson,
  createAdminApiKey,
  createOutboundWebhook,
  dispatchOutboundWebhookEvent,
  exportKeywordSubscriptionsCsv,
  getAdminUserDetail,
  listNotificationTemplates,
  listWebhookDeliveries,
  retryWebhookDelivery,
  revokeAdminApiKey,
  signWebhookPayload,
  testSendNotificationTemplate,
  toggleKeywordSubscriptionAdmin,
  updateNotificationTemplate,
} from "./automation-comms-service";

async function createMigratedDb() {
  const client = createClient({ url: ":memory:" });
  await applySqlMigrations(client);
  await reconcileAdditiveSchemaColumns(client);
  return client;
}

describe("Phase 4 Gate 3 — Automation API Keys, Signed Webhooks, Notification Templates & User Ops", () => {
  it("enforces draft-only API key scopes, hashes keys at rest, checks IP/rate limits, and blocks revoked keys", async () => {
    const db = await createMigratedDb();
    try {
      // High-privilege scopes strictly rejected per Owner Decision #8
      await expect(
        createAdminApiKey(
          db,
          { name: "Unsafe Auto Publisher", scopes: ["alerts:publish"] },
          "super_owner",
        ),
      ).rejects.toThrow(/FORBIDDEN_API_SCOPE|draft-only/i);

      const { keyRecord, plaintextKey } = await createAdminApiKey(
        db,
        {
          name: "Scraper Draft Key",
          scopes: ["jobs:write", "settings:read"],
          allowed_ips: ["198.51.100.10", "2001:DB8::1"],
          rate_limit_per_min: 5,
        },
        "super_owner",
      );
      expect(plaintextKey.startsWith("ra_live_")).toBe(true);
      expect(keyRecord.is_active).toBe(true);

      // Plaintext key must never be persisted raw in SQLite
      const rawRows = await db.execute({
        sql: "SELECT key_hash, key_prefix FROM admin_api_keys WHERE id = ?",
        args: [keyRecord.id],
      });
      expect(String(rawRows.rows[0].key_hash)).not.toBe(plaintextKey);
      expect(String(rawRows.rows[0].key_hash).length).toBe(64);

      // Wrong IP -> 403 IP_NOT_ALLOWED
      await expect(
        authenticateAutomationApiKey(db, {
          authorizationHeader: `Bearer ${plaintextKey}`,
          requiredScope: "jobs:write",
          clientIp: "203.0.113.99",
        }),
      ).rejects.toThrow(/allowlist/i);

      // Case-insensitive IPv6 allowlist match
      const ipv6Auth = await authenticateAutomationApiKey(db, {
        authorizationHeader: `Bearer ${plaintextKey}`,
        requiredScope: "settings:read",
        clientIp: "2001:db8::1",
      });
      expect(ipv6Auth.id).toBe(keyRecord.id);

      // Unpermitted scope -> 403 INSUFFICIENT_SCOPE
      await expect(
        authenticateAutomationApiKey(db, {
          authorizationHeader: `Bearer ${plaintextKey}`,
          requiredScope: "media:upload",
          clientIp: "198.51.100.10",
        }),
      ).rejects.toThrow(/lacks required scope/i);

      // Valid IP + scope succeeds 4 more times (total 5/min including ipv6Auth) then hits rate limit
      for (let i = 0; i < 4; i++) {
        const auth = await authenticateAutomationApiKey(db, {
          authorizationHeader: `Bearer ${plaintextKey}`,
          requiredScope: "jobs:write",
          clientIp: "198.51.100.10",
        });
        expect(auth.id).toBe(keyRecord.id);
      }
      await expect(
        authenticateAutomationApiKey(db, {
          authorizationHeader: `Bearer ${plaintextKey}`,
          requiredScope: "jobs:write",
          clientIp: "198.51.100.10",
        }),
      ).rejects.toThrow(/rate limit exceeded/i);

      // Revocation immediately locks key out
      await revokeAdminApiKey(db, keyRecord.id, "super_owner");
      await expect(
        authenticateAutomationApiKey(db, {
          authorizationHeader: `Bearer ${plaintextKey}`,
          requiredScope: "settings:read",
          clientIp: "198.51.100.10",
        }),
      ).rejects.toThrow(/revoked/i);
    } finally {
      db.close();
    }
  });

  it("stores API key expiry from expires_in_days and rejects expired keys", async () => {
    const db = await createMigratedDb();
    try {
      const { keyRecord, plaintextKey } = await createAdminApiKey(
        db,
        { name: "Expiring Read Key", scopes: ["settings:read"], expires_in_days: 90 },
        "super_owner",
      );
      expect(keyRecord.expires_at).toBeTruthy();
      const days = (Date.parse(keyRecord.expires_at as string) - Date.now()) / 86400000;
      expect(days).toBeGreaterThan(89);
      expect(days).toBeLessThanOrEqual(90);
      expect(keyRecord.is_active).toBe(true);

      await expect(
        createAdminApiKey(db, { name: "Bad Expiry Key", scopes: ["settings:read"], expires_in_days: 400 }, "super_owner"),
      ).rejects.toThrow(/expires_in_days/i);

      // Force expiry in the past: auth must refuse and record reads inactive.
      await db.execute({
        sql: "UPDATE admin_api_keys SET expires_at = ? WHERE id = ?",
        args: [new Date(Date.now() - 1000).toISOString(), keyRecord.id],
      });
      await expect(
        authenticateAutomationApiKey(db, {
          authorizationHeader: `Bearer ${plaintextKey}`,
          requiredScope: "settings:read",
          clientIp: "198.51.100.10",
        }),
      ).rejects.toThrow(/expired/i);
    } finally {
      db.close();
    }
  });

  it("validates HTTPS webhook targets, signs HMAC-SHA256 payloads, deduplicates & retries failed deliveries", async () => {
    const db = await createMigratedDb();
    const encSecret = "unit-test-webhook-encryption-secret-32chars!";
    try {
      await expect(
        createOutboundWebhook(
          db,
          {
            name: "SSRF Internal Target",
            target_url: "http://127.0.0.1:9000/hook",
            events: ["job.published"],
          },
          "super_owner",
          encSecret,
        ),
      ).rejects.toThrow(/UNSAFE_WEBHOOK_URL|public HTTPS URL/i);

      // Rejects IPv4-mapped IPv6, integer host, and DNS resolving to private IP
      for (const badUrl of [
        "https://[::ffff:127.0.0.1]/hook",
        "https://[::ffff:7f00:1]/hook",
        "https://2130706433/hook",
        "https://0177.0.0.1/hook",
      ]) {
        await expect(
          createOutboundWebhook(
            db,
            { name: "Encoded SSRF", target_url: badUrl, events: ["job.published"] },
            "super_owner",
            encSecret,
          ),
        ).rejects.toThrow(/UNSAFE_WEBHOOK_URL|public HTTPS URL/i);
      }

      const privateDnsLookup = async () => [{ address: "169.254.169.254", family: 4 }];
      await expect(
        createOutboundWebhook(
          db,
          {
            name: "DNS Rebind Hook",
            target_url: "https://rebind.partner.example.com/hook",
            events: ["job.published"],
          },
          "super_owner",
          encSecret,
          privateDnsLookup,
        ),
      ).rejects.toThrow(/private or reserved IP/i);

      const publicDnsLookup = async () => [{ address: "93.184.216.34", family: 4 }];
      const { webhook, plaintextSecret } = await createOutboundWebhook(
        db,
        {
          name: "Partner Indexer Hook",
          target_url: "https://hooks.partner.example.com/events",
          events: ["job.published", "blog.published"],
        },
        "super_owner",
        encSecret,
        publicDnsLookup,
      );
      expect(plaintextSecret.startsWith("whsec_")).toBe(true);

      // Redirect responses (302) must NOT be followed automatically and must fail closed
      let seenRedirectOption = "";
      const redirectAttempt = await dispatchOutboundWebhookEvent(db, {
        eventType: "job.published",
        idempotencyKey: "job.published:redir-check",
        payload: { id: 999 },
        encryptionSecret: encSecret,
        lookupImpl: publicDnsLookup,
        fetchImpl: (async (_u, init) => {
          seenRedirectOption = String(init?.redirect || "");
          return new Response(null, {
            status: 302,
            headers: { location: "http://169.254.169.254/latest/meta-data/" },
          });
        }) as typeof fetch,
      });
      expect(seenRedirectOption).toBe("manual");
      expect(redirectAttempt.failed).toBe(1);
      const redirDeliveries = await listWebhookDeliveries(db);
      expect(redirDeliveries[0].last_error).toContain("Redirect blocked (HTTP 302)");

      // First dispatch fails with HTTP 500 -> recorded as 'failed' with backoff
      let capturedSig = "";
      let capturedBody = "";
      const firstDispatch = await dispatchOutboundWebhookEvent(db, {
        eventType: "job.published",
        idempotencyKey: "job.published:101:v1",
        payload: { id: 101, ref: "0101-GA", title: "Customs 2027" },
        encryptionSecret: encSecret,
        lookupImpl: publicDnsLookup,
        fetchImpl: (async (_u, init) => {
          const hdrs = init?.headers as Record<string, string>;
          capturedSig = hdrs["X-RecruitmentAlert-Signature"] || "";
          capturedBody = String(init?.body || "");
          return new Response("upstream busy", { status: 500 });
        }) as typeof fetch,
      });
      expect(firstDispatch.dispatched).toBe(1);
      expect(firstDispatch.failed).toBe(1);

      // Verify HMAC-SHA256 signature matches exact payload & secret
      const tsMatch = capturedSig.match(/^t=(\d+),v1=([a-f0-9]{64})$/);
      expect(tsMatch).not.toBeNull();
      const expectedSig = signWebhookPayload(plaintextSecret, Number(tsMatch![1]), capturedBody);
      expect(
        crypto.timingSafeEqual(Buffer.from(capturedSig), Buffer.from(expectedSig)),
      ).toBe(true);

      // Duplicate idempotency key does NOT create second delivery
      const secondDispatch = await dispatchOutboundWebhookEvent(db, {
        eventType: "job.published",
        idempotencyKey: "job.published:101:v1",
        payload: { id: 101 },
        encryptionSecret: encSecret,
        lookupImpl: publicDnsLookup,
      });
      expect(secondDispatch.dispatched).toBe(0);

      // Manual retry delivers cleanly
      const deliveries = await listWebhookDeliveries(db);
      expect(deliveries.length).toBe(2);
      const retryTarget = deliveries.find((d) => d.idempotency_key === "job.published:101:v1")!;
      expect(retryTarget.status).toBe("failed");

      const retried = await retryWebhookDelivery(
        db,
        retryTarget.id,
        encSecret,
        (async () => new Response("ok", { status: 200 })) as typeof fetch,
        publicDnsLookup,
      );
      expect(retried.status).toBe("delivered");
      expect(retried.attempts).toBe(2);
      expect(retried.response_status).toBe(200);

      // DNS rebinding at delivery time (if a host later resolves to private IP) fails closed before fetch
      let fetchCalledOnRebind = false;
      const rebindDelivery = await retryWebhookDelivery(
        db,
        deliveries.find((d) => d.idempotency_key === "job.published:redir-check")!.id,
        encSecret,
        (async () => {
          fetchCalledOnRebind = true;
          return new Response("should not happen", { status: 200 });
        }) as typeof fetch,
        privateDnsLookup,
      );
      expect(fetchCalledOnRebind).toBe(false);
      expect(rebindDelivery.status).toBe("failed");
      expect(rebindDelivery.last_error).toContain("private or reserved IP");

      // OpenAPI spec contains draft-only security documentation
      const openapi = buildOpenApiSpecJson();
      expect(openapi.openapi).toBe("3.1.0");
      expect(openapi.paths["/api/v1/automation/jobs"]).toBeDefined();
    } finally {
      db.close();
    }
  });

  it("seeds & updates notification templates safely, enforces Telegram & em-dash rules, and manages user NDPA / keyword watcher operations", async () => {
    const db = await createMigratedDb();
    try {
      const templates = await listNotificationTemplates(db);
      expect(templates.length).toBe(DEFAULT_NOTIFICATION_TEMPLATES.length);

      // Rejects em dashes and Telegram bot mention
      await expect(
        updateNotificationTemplate(
          db,
          "job_published_telegram",
          { body_template: "Check {{job_url}} via our bot — apply now" },
          "super_owner",
        ),
      ).rejects.toThrow(/DISALLOWED_TEMPLATE_CONTENT|TELEGRAM_BOT_MENTION_FORBIDDEN|em dash/i);

      await expect(
        updateNotificationTemplate(
          db,
          "job_published_telegram",
          { body_template: "Message from our Telegram bot {{job_url}}" },
          "super_owner",
        ),
      ).rejects.toThrow(/must not mention the bot/i);

      // Valid edit + dry-run test-send & mocked live test-send
      const { after } = await updateNotificationTemplate(
        db,
        "job_published_email",
        {
          subject_template: "Verified: {{job_title}}",
          body_template: "{{agency_name}} closes {{closing_date}}. Details: {{job_url}}",
        },
        "super_owner",
      );
      expect(after.subject_template).toBe("Verified: {{job_title}}");

      const dryPreview = await testSendNotificationTemplate(db, {
        templateKey: "job_published_email",
        dryRun: true,
        sampleVars: { job_title: "FCSC Recruitment 2027" },
      });
      expect(dryPreview.mode).toBe("dry_run");
      expect(dryPreview.subject).toBe("Verified: FCSC Recruitment 2027");

      // Dry-run preview must render unsaved editor drafts, not saved text.
      const draftPreview = await testSendNotificationTemplate(db, {
        templateKey: "job_published_email",
        dryRun: true,
        overrideSubjectTemplate: "Draft: {{job_title}}",
        overrideBodyTemplate: "Unsaved draft body for {{job_title}} at {{agency_name}}.",
        sampleVars: { job_title: "FCSC Recruitment 2027", agency_name: "FCSC" },
      });
      expect(draftPreview.subject).toBe("Draft: FCSC Recruitment 2027");
      expect(draftPreview.body).toContain("Unsaved draft body for FCSC Recruitment 2027 at FCSC.");
      // Saved template unchanged by preview.
      const savedAgain = await testSendNotificationTemplate(db, {
        templateKey: "job_published_email",
        dryRun: true,
        sampleVars: { job_title: "FCSC Recruitment 2027" },
      });
      expect(savedAgain.subject).toBe("Verified: FCSC Recruitment 2027");

      // Create staff account (must be blocked by web-user NDPA detail) + regular web user
      await db.execute({
        sql: `INSERT INTO auth_user (username, email, password, first_name, last_name, is_active, is_staff, is_superuser)
              VALUES ('staff_admin', 'staff@recruitmentalert.com.ng', 'pbkdf2$staff_secret', 'Admin', 'Staff', 1, 1, 0),
                     ('candidate1', 'candidate@example.ng', 'pbkdf2$hashed_secret', 'Amina', 'Bello', 1, 0, 0)`,
      });
      const staffRes = await db.execute("SELECT id FROM auth_user WHERE username = 'staff_admin' LIMIT 1");
      await expect(getAdminUserDetail(db, Number(staffRes.rows[0].id))).rejects.toThrow(
        /Staff and superuser accounts cannot be inspected or exported/i,
      );
      const uRes = await db.execute("SELECT id FROM auth_user WHERE username = 'candidate1' LIMIT 1");
      const uid = Number(uRes.rows[0].id);

      await db.execute({
        sql: "INSERT INTO keyword_subscriptions (email, query_text, is_active) VALUES ('candidate@example.ng', '=SUM(1,1) Customs', 1)",
      });
      const kwRes = await db.execute("SELECT id FROM keyword_subscriptions LIMIT 1");
      const kwId = Number(kwRes.rows[0].id);

      const detail = await getAdminUserDetail(db, uid);
      expect(detail.account.email).toBe("candidate@example.ng");
      expect(JSON.stringify(detail)).not.toContain("pbkdf2$hashed_secret");
      expect(detail.keyword_subscriptions.length).toBe(1);

      const csv = await exportKeywordSubscriptionsCsv(db);
      expect(csv.count).toBe(1);
      expect(csv.body).toContain("\"'=SUM(1,1) Customs\"");

      const toggled = await toggleKeywordSubscriptionAdmin(db, kwId, false);
      expect(toggled.is_active).toBe(false);
    } finally {
      db.close();
    }
  });
});
