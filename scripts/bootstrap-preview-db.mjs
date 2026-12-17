/**
 * Bootstraps an isolated non-production Preview Turso/SQLite database
 * with all SQL migrations and disposable preview test accounts.
 *
 * Safety guard: refuses to run unless PREVIEW_DB_URL explicitly includes
 * "preview" or starts with "file:" so it can never target Production.
 *
 * Usage (PowerShell):
 *   $env:PREVIEW_DB_URL = "libsql://govalert-preview-<org>.turso.io"
 *   $env:PREVIEW_DB_TOKEN = "<your-actual-govalert-preview-token>"
 *   $env:PREVIEW_ADMIN_PASS = "<a-strong-12+-char-test-password>"
 *   node scripts/bootstrap-preview-db.mjs
 */
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
import { createClient } from "@libsql/client";

const url = String(process.env.PREVIEW_DB_URL || "").trim();
const authToken = String(process.env.PREVIEW_DB_TOKEN || "").trim();
const adminPass = String(process.env.PREVIEW_ADMIN_PASS || "").trim();

if (!url || url.includes("<")) {
  console.error("ERROR: Set PREVIEW_DB_URL to your actual govalert-preview libsql:// URL.");
  process.exit(1);
}
if (!url.startsWith("file:") && !url.toLowerCase().includes("preview")) {
  console.error("SAFETY BLOCK: PREVIEW_DB_URL must contain 'preview' (refusing to touch a non-preview database).");
  process.exit(1);
}
if (!url.startsWith("file:") && (!authToken || authToken.includes("<"))) {
  console.error("ERROR: Set PREVIEW_DB_TOKEN to your actual govalert-preview Turso token (replace the placeholder).");
  process.exit(1);
}
if (!adminPass || adminPass.includes("<") || adminPass.length < 12) {
  console.error("ERROR: Set PREVIEW_ADMIN_PASS to a real test password (minimum 12 characters with upper, lower, and digit).");
  process.exit(1);
}

const client = url.startsWith("file:") ? createClient({ url }) : createClient({ url, authToken });

function hashDjangoPbkdf2(password) {
  const salt = crypto.randomBytes(16).toString("base64").replace(/\+/g, ".").replace(/=/g, "");
  const hash = crypto.pbkdf2Sync(password, salt, 600000, 32, "sha256").toString("base64");
  return `pbkdf2_sha256$600000$${salt}$${hash}`;
}

const migrationsDir = path.join(process.cwd(), "db", "migrations");
const migrationFiles = fs.readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort();

for (const file of migrationFiles) {
  const sqlText = fs.readFileSync(path.join(migrationsDir, file), "utf8");
  await client.executeMultiple(sqlText);
  console.log(`Applied migration: ${file}`);
}

await client.execute({
  sql: `INSERT INTO auth_user (username, email, password, is_active, is_staff, is_superuser)
        VALUES (?, ?, ?, 1, 1, 1)
        ON CONFLICT(email) DO UPDATE SET password = excluded.password, is_active = 1, is_staff = 1, is_superuser = 1`,
  args: ["preview_owner", "preview-owner@recruitmentalert.test", hashDjangoPbkdf2(adminPass)],
});

await client.execute({
  sql: `INSERT INTO auth_user (username, email, password, is_active, is_staff, is_superuser)
        VALUES (?, ?, ?, 1, 1, 0)
        ON CONFLICT(email) DO UPDATE SET password = excluded.password, is_active = 1, is_staff = 1, is_superuser = 0`,
  args: ["preview_staff", "preview-staff@recruitmentalert.test", hashDjangoPbkdf2(adminPass)],
});

await client.execute({
  sql: `INSERT OR IGNORE INTO agencies (name, acronym, slug, official_domains, category, vetted_score)
        VALUES (?, ?, ?, ?, ?, 95)`,
  args: [
    "Nigeria Customs Service",
    "NCS",
    "ncs",
    JSON.stringify(["customs.gov.ng"]),
    "Security and Law Enforcement",
  ],
});

const tablesRes = await client.execute("SELECT COUNT(*) AS c FROM sqlite_master WHERE type='table'");
console.log(`Preview DB bootstrapped successfully (${tablesRes.rows[0].c} tables).`);
console.log("Accounts ready: preview-owner@recruitmentalert.test (super_admin) & preview-staff@recruitmentalert.test (editor)");
client.close();
