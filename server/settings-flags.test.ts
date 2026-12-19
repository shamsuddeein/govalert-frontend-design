import { describe, it, expect } from "vitest";
import { createClient } from "@libsql/client";
import { applySqlMigrations } from "./schema-migrations";
import {
  SettingPermissionError,
  SettingValidationError,
  SettingVersionConflictError,
  SettingsFlagsStore,
  detectSecretInText,
  evaluateFeatureFlag,
  isForbiddenSecretKey,
} from "./settings-flags";

async function createMigratedDb() {
  const client = createClient({ url: ":memory:" });
  await applySqlMigrations(client);
  return client;
}

describe("Settings & Feature Flags engine + Secret Guards (Gate 3)", () => {
  it("validates typed settings strictly and rejects XSS, open redirects, and out-of-range numbers", async () => {
    const db = await createMigratedDb();
    const store = new SettingsFlagsStore(db);

    await expect(
      store.updateSetting({
        key: "site.closing_soon_window_days",
        value: 99,
        actor: "admin",
        actorRole: "super_admin",
      }),
    ).rejects.toThrow(/at most 30/i);

    await expect(
      store.updateSetting({
        key: "site.closing_soon_window_days",
        value: "14",
        actor: "admin",
        actorRole: "super_admin",
      }),
    ).rejects.toThrow(/requires an integer/i);

    await expect(
      store.updateSetting({
        key: "site.announcement_banner_text",
        value: "<script>alert(1)</script>",
        actor: "admin",
        actorRole: "super_admin",
      }),
    ).rejects.toThrow(/HTML tags are not permitted/i);

    await expect(
      store.updateSetting({
        key: "site.announcement_banner_href",
        value: "https://evil.example/phish",
        actor: "admin",
        actorRole: "super_admin",
      }),
    ).rejects.toThrow(/internal path/i);

    await expect(
      store.updateSetting({
        key: "site.announcement_banner_href",
        value: "//evil.example/phish",
        actor: "admin",
        actorRole: "super_admin",
      }),
    ).rejects.toThrow(/forbidden/i);

    await expect(
      store.updateSetting({
        key: "operations.maintenance_notice_mode",
        value: "shut_down_admin",
        actor: "admin",
        actorRole: "super_admin",
      }),
    ).rejects.toThrow(/must be one of/i);

    db.close();
  });

  it("blocks secret keys and credential-like values without echoing secrets", async () => {
    expect(isForbiddenSecretKey("JWT_SECRET")).toBe(true);
    expect(isForbiddenSecretKey("MFA_ENCRYPTION_KEY")).toBe(true);
    expect(isForbiddenSecretKey("TURSO_AUTH_TOKEN")).toBe(true);
    expect(isForbiddenSecretKey("RESEND_API_KEY")).toBe(true);
    expect(isForbiddenSecretKey("TELEGRAM_BOT_TOKEN")).toBe(true);

    const sampleResend = "re_test_AbCdEfGhIjKlMnOpQrStUvWx";
    const sampleLibsql = "libsql://prod-db.turso.io?authToken=xyz123";
    expect(detectSecretInText(sampleResend)).toBe("Resend API key");
    expect(detectSecretInText(sampleLibsql)).toBe("Database connection string");

    const db = await createMigratedDb();
    const store = new SettingsFlagsStore(db);

    await expect(
      store.updateSetting({
        key: "JWT_SECRET",
        value: "anything",
        actor: "owner",
        actorRole: "super_admin",
      }),
    ).rejects.toMatchObject({ code: "SECRET_KEY_FORBIDDEN" });

    let caught: unknown = null;
    try {
      await store.updateSetting({
        key: "site.announcement_banner_text",
        value: `Check ${sampleResend}`,
        actor: "owner",
        actorRole: "super_admin",
      });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(SettingValidationError);
    expect((caught as SettingValidationError).code).toBe("SECRET_VALUE_FORBIDDEN");
    // Ensure the raw secret value is never echoed back in the error message
    expect((caught as Error).message).not.toContain(sampleResend);

    db.close();
  });

  it("enforces Super Admin separation, optimistic locking, immutable version history, and re-validated rollbacks", async () => {
    const db = await createMigratedDb();
    const store = new SettingsFlagsStore(db);

    // Administrator cannot mutate Super Admin settings or flags
    await expect(
      store.updateSetting({
        key: "editorial.default_trust_threshold_verified",
        value: 85,
        actor: "staff_admin",
        actorRole: "administrator",
      }),
    ).rejects.toBeInstanceOf(SettingPermissionError);

    await expect(
      store.updateFeatureFlag({
        key: "ops.telegram_dry_run_default",
        enabled: false,
        rolloutMode: "off",
        actor: "staff_admin",
        actorRole: "administrator",
      }),
    ).rejects.toBeInstanceOf(SettingPermissionError);

    // Super Admin updates -> v1 -> v2
    const v1 = await store.updateSetting({
      key: "site.closing_soon_window_days",
      value: 10,
      actor: "owner",
      actorRole: "super_admin",
      reason: "Tighten closing strip to 10 days",
    });
    expect(v1.setting.version).toBe(1);
    expect(v1.setting.value).toBe(10);

    const v2 = await store.updateSetting({
      key: "site.closing_soon_window_days",
      value: 5,
      actor: "owner",
      actorRole: "super_admin",
      reason: "Highlight urgent 5-day deadlines",
      expectedVersion: 1,
    });
    expect(v2.setting.version).toBe(2);
    expect(v2.previousValue).toBe(10);

    // Stale expectedVersion triggers 409 conflict
    await expect(
      store.updateSetting({
        key: "site.closing_soon_window_days",
        value: 20,
        actor: "other_admin",
        actorRole: "super_admin",
        expectedVersion: 1,
      }),
    ).rejects.toBeInstanceOf(SettingVersionConflictError);

    // SQLite triggers protect version history against UPDATE / DELETE
    await expect(
      db.execute("UPDATE app_setting_versions SET value_json = '999' WHERE version = 1"),
    ).rejects.toThrow(/SETTING_VERSION_HISTORY_IMMUTABLE/);
    await expect(
      db.execute("DELETE FROM app_setting_versions WHERE version = 1"),
    ).rejects.toThrow(/SETTING_VERSION_HISTORY_IMMUTABLE/);

    // Rollback creates v3 without deleting or mutating v1/v2
    const rb = await store.rollbackSetting({
      key: "site.closing_soon_window_days",
      targetVersion: 1,
      actor: "owner",
      actorRole: "super_admin",
      expectedVersion: 2,
    });
    expect(rb.setting.version).toBe(3);
    expect(rb.setting.value).toBe(10);

    const history = await store.getSettingHistory("site.closing_soon_window_days");
    expect(history.map((h) => h.version)).toEqual([3, 2, 1]);
    expect(history[0].value).toBe(10);
    expect(history[0].previousValue).toBe(5);

    db.close();
  });

  it("evaluates feature flags by rollout_mode, enforces history immutability, and filters public config safely", async () => {
    const db = await createMigratedDb();
    const store = new SettingsFlagsStore(db);

    const u1 = await store.updateFeatureFlag({
      key: "ui.closing_soon_strip",
      enabled: true,
      rolloutMode: "staff_only",
      actor: "admin1",
      actorRole: "administrator",
      reason: "Staff preview only",
    });
    expect(u1.flag.version).toBe(1);
    expect(evaluateFeatureFlag(u1.flag, { isStaff: false })).toBe(false);
    expect(evaluateFeatureFlag(u1.flag, { isStaff: true })).toBe(true);

    // Public site-config excludes internal settings and evaluates staff_only flags false for anon
    const anonCfg = await store.getPublicSiteConfig({ isStaff: false });
    expect(anonCfg.settings["editorial.default_trust_threshold_verified"]).toBeUndefined();
    expect(anonCfg.settings["notifications.email_digest_enabled"]).toBeUndefined();
    expect(anonCfg.flags["ui.closing_soon_strip"]).toBe(false);
    expect(anonCfg.flags["ops.media_library_beta"]).toBeUndefined();

    const staffCfg = await store.getPublicSiteConfig({ isStaff: true });
    expect(staffCfg.flags["ui.closing_soon_strip"]).toBe(true);
    expect(staffCfg.flags["ops.media_library_beta"]).toBe(true);

    // Flag history triggers block UPDATE/DELETE
    await expect(
      db.execute("UPDATE feature_flag_versions SET rollout_mode = 'all' WHERE version = 1"),
    ).rejects.toThrow(/FLAG_VERSION_HISTORY_IMMUTABLE/);
    await expect(
      db.execute("DELETE FROM feature_flag_versions WHERE version = 1"),
    ).rejects.toThrow(/FLAG_VERSION_HISTORY_IMMUTABLE/);

    // Flag rollback works and increments version
    await store.updateFeatureFlag({
      key: "ui.closing_soon_strip",
      enabled: false,
      rolloutMode: "off",
      actor: "admin1",
      actorRole: "administrator",
    });
    const rbFlag = await store.rollbackFeatureFlag({
      key: "ui.closing_soon_strip",
      targetVersion: 1,
      actor: "admin1",
      actorRole: "administrator",
    });
    expect(rbFlag.flag.version).toBe(3);
    expect(rbFlag.flag.enabled).toBe(true);
    expect(rbFlag.flag.rolloutMode).toBe("staff_only");

    db.close();
  });

  it("reports read-only integration posture without ever leaking secret values", async () => {
    const db = await createMigratedDb();
    const store = new SettingsFlagsStore(db);

    const fakeJwt = "super-secret-jwt-value-99887766554433221100";
    const fakeResend = "re_live_secret_token_do_not_expose_12345";
    const fakeTg = "1234567890:AAF_secret_telegram_bot_token_value";

    const items = await store.getIntegrationStatus({
      TURSO_DATABASE_URL: "libsql://example-db.turso.io",
      TURSO_AUTH_TOKEN: "eyJhbGciOiJFZERTQSJ9.supersecret.signature",
      JWT_SECRET: fakeJwt,
      MFA_ENCRYPTION_KEY: "abcdef0123456789abcdef0123456789",
      RESEND_API_KEY: fakeResend,
      TELEGRAM_BOT_TOKEN: fakeTg,
      TELEGRAM_CHANNEL_ID: "@RecruitmentAlertch",
    });

    const serialized = JSON.stringify(items);
    expect(items.length).toBeGreaterThanOrEqual(7);
    expect(serialized).not.toContain(fakeJwt);
    expect(serialized).not.toContain(fakeResend);
    expect(serialized).not.toContain(fakeTg);
    expect(serialized).not.toContain("eyJhbGciOiJFZERTQSJ9");
    expect(items.every((i) => i.secretsStoredInDatabase === false)).toBe(true);

    db.close();
  });
});
