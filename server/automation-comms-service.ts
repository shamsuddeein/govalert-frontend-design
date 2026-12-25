import crypto from "node:crypto";
import { lookup as nodeDnsLookup } from "node:dns/promises";
import type { Client, InValue } from "@libsql/client";
import { decryptSecret, encryptSecret } from "./auth-security";
import {
  csvEscapeFormulaSafe,
  hasDisallowedHtmlOrEmDash,
  isPrivateOrReservedIpAddress,
  isSafePublicHttpsUrl,
} from "./institutions-taxonomies-service";
import { SITE_ORIGIN } from "./seo-cover-service";

export class AutomationCommsError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status = 400, code = "AUTOMATION_ERROR") {
    super(message);
    this.name = "AutomationCommsError";
    this.status = status;
    this.code = code;
  }
}

export const ALLOWED_AUTOMATION_SCOPES = [
  "jobs:write",
  "blog:write",
  "media:upload",
  "settings:read",
  "institutions:read",
  "taxonomies:read",
  "analytics:read",
] as const;

export type AutomationScope = (typeof ALLOWED_AUTOMATION_SCOPES)[number];

export const FORBIDDEN_HIGH_PRIVILEGE_SCOPES = new Set([
  "alerts:publish",
  "alerts:approve",
  "blog:publish",
  "domains:approve",
  "roles:manage",
  "staff:invite",
  "staff:promote",
  "users:delete",
  "secrets:read",
  "*",
]);

export const VALID_WEBHOOK_EVENTS = [
  "job.published",
  "job.expired",
  "blog.published",
  "agency.status_changed",
] as const;

export type WebhookEventType = (typeof VALID_WEBHOOK_EVENTS)[number];

export const TEMPLATE_CHANNELS = [
  "in_app",
  "email",
  "push",
  "telegram",
  "whatsapp",
] as const;

export type NotificationTemplateChannel = (typeof TEMPLATE_CHANNELS)[number];

export interface AdminApiKeyRecord {
  id: number;
  key_prefix: string;
  name: string;
  scopes: AutomationScope[];
  allowed_ips: string[];
  rate_limit_per_min: number;
  created_by: string;
  revoked_at: string | null;
  revoked_by: string | null;
  expires_at: string | null;
  last_used_at: string | null;
  last_used_ip: string | null;
  created_at: string;
  is_active: boolean;
}

export interface OutboundWebhookRecord {
  id: number;
  name: string;
  target_url: string;
  events: WebhookEventType[];
  secret_prefix: string;
  is_active: boolean;
  created_by: string;
  updated_by: string;
  last_triggered_at: string | null;
  last_status: string | null;
  created_at: string;
  updated_at: string;
}

export interface WebhookDeliveryRecord {
  id: number;
  webhook_id: number;
  webhook_name?: string;
  target_url?: string;
  event_type: WebhookEventType;
  idempotency_key: string;
  payload_json: string;
  signature_header: string;
  status: "queued" | "delivered" | "failed" | "dead_letter";
  attempts: number;
  max_attempts: number;
  response_status: number | null;
  response_body: string | null;
  last_error: string | null;
  next_retry_at: string | null;
  delivered_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface NotificationTemplateRecord {
  id: number;
  template_key: string;
  channel: NotificationTemplateChannel;
  name: string;
  subject_template: string;
  body_template: string;
  is_active: boolean;
  updated_by: string;
  created_at: string;
  updated_at: string;
}

export const DEFAULT_NOTIFICATION_TEMPLATES: ReadonlyArray<{
  template_key: string;
  channel: NotificationTemplateChannel;
  name: string;
  subject_template: string;
  body_template: string;
}> = [
  {
    template_key: "job_published_email",
    channel: "email",
    name: "New Verified Job Email",
    subject_template: "{{job_title}} - Verified Nigerian Recruitment Alert",
    body_template:
      "{{agency_name}} has opened {{job_title}}. Verified closing date: {{closing_date}}. Review requirements and the official application link at {{job_url}}. Government recruitment in Nigeria is free.",
  },
  {
    template_key: "job_published_in_app",
    channel: "in_app",
    name: "In-App Job Match Notification",
    subject_template: "{{job_title}}",
    body_template:
      "{{agency_name}} recruitment verified. Closing date: {{closing_date}}. View official details at {{job_url}}.",
  },
  {
    template_key: "job_published_push",
    channel: "push",
    name: "Web Push Alert",
    subject_template: "{{agency_name}} Recruitment Open",
    body_template:
      "{{job_title}} closes on {{closing_date}}. Check full steps on RecruitmentAlert.",
  },
  {
    template_key: "job_published_telegram",
    channel: "telegram",
    name: "Approved @RecruitmentAlertch Telegram Post",
    subject_template: "{{job_title}}",
    body_template:
      "{{job_title}}\nAgency: {{agency_name}}\nClosing Date: {{closing_date}}\n\nRead full requirements and apply via the official portal guide:\n{{job_url}}",
  },
  {
    template_key: "job_deadline_reminder_email",
    channel: "email",
    name: "Saved Job Closing Reminder Email",
    subject_template: "Reminder: {{job_title}} closes on {{closing_date}}",
    body_template:
      "Your saved listing {{job_title}} ({{agency_name}}) closes on {{closing_date}}. Review the official submission steps before closing at {{job_url}}.",
  },
  {
    template_key: "job_published_whatsapp_draft",
    channel: "whatsapp",
    name: "WhatsApp Broadcast Draft (Human Copy Only)",
    subject_template: "{{job_title}}",
    body_template:
      "*{{job_title}}*\nEmployer: {{agency_name}}\nClosing Date: {{closing_date}}\nFull details & official link: {{job_url}}",
  },
];

// ─── Schema & Defaults Bootstrap ─────────────────────────────────────────────

export async function ensureAutomationCommsSchema(
  dbClient: Pick<Client, "execute"> & { batch?: Client["batch"] },
): Promise<void> {
  await dbClient.execute(`CREATE TABLE IF NOT EXISTS admin_api_keys (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    key_prefix TEXT NOT NULL,
    key_hash TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    scopes_json TEXT NOT NULL DEFAULT '[]',
    allowed_ips_json TEXT NOT NULL DEFAULT '[]',
    rate_limit_per_min INTEGER NOT NULL DEFAULT 60,
    created_by TEXT NOT NULL,
    revoked_at TEXT,
    revoked_by TEXT,
    expires_at TEXT,
    last_used_at TEXT,
    last_used_ip TEXT,
    created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
    updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
  )`);
  await dbClient.execute(
    "CREATE INDEX IF NOT EXISTS idx_admin_api_keys_prefix ON admin_api_keys(key_prefix, revoked_at)",
  );

  await dbClient.execute(`CREATE TABLE IF NOT EXISTS outbound_webhooks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    target_url TEXT NOT NULL,
    events_json TEXT NOT NULL DEFAULT '[]',
    secret_encrypted TEXT NOT NULL,
    secret_prefix TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_by TEXT NOT NULL,
    updated_by TEXT NOT NULL,
    last_triggered_at TEXT,
    last_status TEXT,
    created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
    updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
  )`);
  await dbClient.execute(
    "CREATE INDEX IF NOT EXISTS idx_outbound_webhooks_active ON outbound_webhooks(is_active, id)",
  );

  await dbClient.execute(`CREATE TABLE IF NOT EXISTS webhook_deliveries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    webhook_id INTEGER NOT NULL REFERENCES outbound_webhooks(id) ON DELETE CASCADE,
    event_type TEXT NOT NULL CHECK (
      event_type IN ('job.published', 'job.expired', 'blog.published', 'agency.status_changed')
    ),
    idempotency_key TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    signature_header TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'delivered', 'failed', 'dead_letter')),
    attempts INTEGER NOT NULL DEFAULT 0,
    max_attempts INTEGER NOT NULL DEFAULT 5,
    response_status INTEGER,
    response_body TEXT,
    last_error TEXT,
    next_retry_at TEXT,
    delivered_at TEXT,
    created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
    updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
  )`);
  await dbClient.execute(
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_webhook_deliveries_idem ON webhook_deliveries(webhook_id, idempotency_key)",
  );
  await dbClient.execute(
    "CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_status ON webhook_deliveries(status, next_retry_at, id DESC)",
  );

  await dbClient.execute(`CREATE TABLE IF NOT EXISTS notification_templates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    template_key TEXT NOT NULL UNIQUE,
    channel TEXT NOT NULL CHECK (channel IN ('in_app', 'email', 'push', 'telegram', 'whatsapp')),
    name TEXT NOT NULL,
    subject_template TEXT NOT NULL DEFAULT '',
    body_template TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    updated_by TEXT NOT NULL DEFAULT 'System',
    created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
    updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
  )`);
  await dbClient.execute(
    "CREATE INDEX IF NOT EXISTS idx_notification_templates_channel ON notification_templates(channel, is_active, template_key)",
  );

  await dbClient.execute(`CREATE TABLE IF NOT EXISTS rate_limits (
    bucket_key TEXT PRIMARY KEY,
    count INTEGER NOT NULL DEFAULT 0,
    reset_at INTEGER NOT NULL
  )`).catch(() => {});

  for (const tpl of DEFAULT_NOTIFICATION_TEMPLATES) {
    await dbClient.execute({
      sql: `INSERT INTO notification_templates (
              template_key, channel, name, subject_template, body_template, is_active, updated_by
            ) VALUES (?, ?, ?, ?, ?, 1, 'System')
            ON CONFLICT(template_key) DO NOTHING`,
      args: [tpl.template_key, tpl.channel, tpl.name, tpl.subject_template, tpl.body_template],
    });
  }
}

function parseJsonArray<T extends string>(raw: unknown): T[] {
  if (Array.isArray(raw)) return raw.map(String) as T[];
  if (typeof raw !== "string" || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed.map(String) as T[]) : [];
  } catch {
    return [];
  }
}

function hashApiKey(rawKey: string): string {
  return crypto.createHash("sha256").update(rawKey, "utf8").digest("hex");
}

function mapApiKeyRow(raw: Record<string, unknown>): AdminApiKeyRecord {
  const revokedAt = raw.revoked_at ? String(raw.revoked_at) : null;
  const expiresAt = raw.expires_at ? String(raw.expires_at) : null;
  const isExpired = Boolean(expiresAt && Date.parse(expiresAt) <= Date.now());
  return {
    id: Number(raw.id),
    key_prefix: String(raw.key_prefix || ""),
    name: String(raw.name || ""),
    scopes: parseJsonArray<AutomationScope>(raw.scopes_json),
    allowed_ips: parseJsonArray<string>(raw.allowed_ips_json),
    rate_limit_per_min: Number(raw.rate_limit_per_min ?? 60),
    created_by: String(raw.created_by || ""),
    revoked_at: revokedAt,
    revoked_by: raw.revoked_by ? String(raw.revoked_by) : null,
    expires_at: expiresAt,
    last_used_at: raw.last_used_at ? String(raw.last_used_at) : null,
    last_used_ip: raw.last_used_ip ? String(raw.last_used_ip) : null,
    created_at: String(raw.created_at || ""),
    is_active: !revokedAt && !isExpired,
  };
}

// ─── Scoped Draft-Only API Keys (§5.8 + Owner Decision #8) ──────────────────

export async function listAdminApiKeys(
  dbClient: Pick<Client, "execute">,
): Promise<AdminApiKeyRecord[]> {
  await ensureAutomationCommsSchema(dbClient);
  const res = await dbClient.execute("SELECT * FROM admin_api_keys ORDER BY id DESC LIMIT 100");
  return (res.rows as Array<Record<string, unknown>>).map(mapApiKeyRow);
}

export async function createAdminApiKey(
  dbClient: Pick<Client, "execute">,
  input: Record<string, unknown>,
  actor: string,
): Promise<{ keyRecord: AdminApiKeyRecord; plaintextKey: string }> {
  await ensureAutomationCommsSchema(dbClient);

  const name = String(input.name || "").replace(/\s+/g, " ").trim();
  if (name.length < 3 || name.length > 80 || hasDisallowedHtmlOrEmDash(name)) {
    throw new AutomationCommsError(
      "API key name must be 3–80 characters without HTML or em dashes.",
      400,
      "INVALID_KEY_NAME",
    );
  }

  const rawScopes = Array.isArray(input.scopes) ? input.scopes.map((s) => String(s).trim()) : [];
  const scopes: AutomationScope[] = [];
  for (const s of rawScopes) {
    if (!s) continue;
    if (FORBIDDEN_HIGH_PRIVILEGE_SCOPES.has(s)) {
      throw new AutomationCommsError(
        `Scope '${s}' is forbidden for automation API keys (Owner Decision #8: draft-only, human approval mandatory).`,
        400,
        "FORBIDDEN_API_SCOPE",
      );
    }
    if (!(ALLOWED_AUTOMATION_SCOPES as readonly string[]).includes(s)) {
      throw new AutomationCommsError(
        `Unsupported automation scope '${s}'. Allowed: ${ALLOWED_AUTOMATION_SCOPES.join(", ")}.`,
        400,
        "INVALID_API_SCOPE",
      );
    }
    if (!scopes.includes(s as AutomationScope)) scopes.push(s as AutomationScope);
  }
  if (scopes.length === 0) {
    throw new AutomationCommsError("At least one valid scope is required.", 400, "MISSING_SCOPES");
  }

  const allowedIps = Array.isArray(input.allowed_ips)
    ? input.allowed_ips
        .map((ip) => String(ip || "").trim().toLowerCase())
        .filter((ip) => /^[0-9a-f:.]{3,45}$/.test(ip))
        .slice(0, 20)
    : [];

  const rateLimit = Math.max(
    5,
    Math.min(600, Math.trunc(Number(input.rate_limit_per_min ?? 60) || 60)),
  );

  let expiresAt: string | null = null;
  if (input.expires_in_days !== undefined && input.expires_in_days !== null && input.expires_in_days !== "") {
    const days = Number(input.expires_in_days);
    if (!Number.isInteger(days) || days < 1 || days > 365) {
      throw new AutomationCommsError("expires_in_days must be between 1 and 365.", 400, "INVALID_EXPIRY");
    }
    expiresAt = new Date(Date.now() + Math.trunc(days) * 86400 * 1000).toISOString();
  }

  const plaintextKey = `ra_live_${crypto.randomBytes(24).toString("hex")}`;
  const keyPrefix = plaintextKey.slice(0, 16);
  const keyHash = hashApiKey(plaintextKey);

  const ins = await dbClient.execute({
    sql: `INSERT INTO admin_api_keys (
            key_prefix, key_hash, name, scopes_json, allowed_ips_json,
            rate_limit_per_min, created_by, expires_at, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
          RETURNING *`,
    args: [
      keyPrefix,
      keyHash,
      name,
      JSON.stringify(scopes),
      JSON.stringify(allowedIps),
      rateLimit,
      actor,
      expiresAt,
    ],
  });

  return {
    keyRecord: mapApiKeyRow(ins.rows[0] as Record<string, unknown>),
    plaintextKey,
  };
}

export async function revokeAdminApiKey(
  dbClient: Pick<Client, "execute">,
  id: number,
  actor: string,
): Promise<AdminApiKeyRecord> {
  await ensureAutomationCommsSchema(dbClient);
  const upd = await dbClient.execute({
    sql: `UPDATE admin_api_keys
          SET revoked_at = COALESCE(revoked_at, CURRENT_TIMESTAMP),
              revoked_by = COALESCE(revoked_by, ?),
              updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
          RETURNING *`,
    args: [actor, id],
  });
  if (upd.rows.length === 0) {
    throw new AutomationCommsError("API key not found.", 404, "NOT_FOUND");
  }
  return mapApiKeyRow(upd.rows[0] as Record<string, unknown>);
}

export async function authenticateAutomationApiKey(
  dbClient: Pick<Client, "execute">,
  opts: {
    authorizationHeader?: string | null;
    xApiKeyHeader?: string | null;
    requiredScope: AutomationScope;
    clientIp: string;
  },
): Promise<{ id: number; name: string; key_prefix: string; scopes: AutomationScope[] }> {
  await ensureAutomationCommsSchema(dbClient);
  const auth = String(opts.authorizationHeader || "").trim();
  const bearerMatch = auth.match(/^Bearer\s+(.+)$/i);
  const rawToken = (bearerMatch?.[1] || String(opts.xApiKeyHeader || "")).trim();
  if (!rawToken.startsWith("ra_live_") || rawToken.length < 30) {
    throw new AutomationCommsError("Valid automation API key required.", 401, "INVALID_API_KEY");
  }

  const keyHash = hashApiKey(rawToken);
  const res = await dbClient.execute({
    sql: "SELECT * FROM admin_api_keys WHERE key_hash = ? LIMIT 1",
    args: [keyHash],
  });
  if (res.rows.length === 0) {
    throw new AutomationCommsError("API key not recognized.", 401, "INVALID_API_KEY");
  }
  const key = mapApiKeyRow(res.rows[0] as Record<string, unknown>);
  if (key.revoked_at) {
    throw new AutomationCommsError("API key has been revoked.", 401, "API_KEY_REVOKED");
  }
  if (!key.is_active) {
    throw new AutomationCommsError("API key has expired.", 401, "API_KEY_EXPIRED");
  }

  if (key.allowed_ips.length > 0 && !key.allowed_ips.includes(opts.clientIp)) {
    throw new AutomationCommsError(
      "Client IP address is not in this API key's allowlist.",
      403,
      "IP_NOT_ALLOWED",
    );
  }

  if (!key.scopes.includes(opts.requiredScope)) {
    throw new AutomationCommsError(
      `API key lacks required scope '${opts.requiredScope}'.`,
      403,
      "INSUFFICIENT_SCOPE",
    );
  }

  // Atomic sliding 60-second DB-backed rate limit per API key (matches rate_limits schema)
  const nowMs = Date.now();
  const nextResetMs = nowMs + 60_000;
  const bucketKey = `api_key:${key.id}`;
  const rlRes = await dbClient.execute({
    sql: `INSERT INTO rate_limits (bucket_key, count, reset_at)
          VALUES (?, 1, ?)
          ON CONFLICT(bucket_key) DO UPDATE SET
            count = CASE WHEN reset_at <= ? THEN 1 ELSE count + 1 END,
            reset_at = CASE WHEN reset_at <= ? THEN ? ELSE reset_at END
          RETURNING count`,
    args: [bucketKey, nextResetMs, nowMs, nowMs, nextResetMs],
  });
  const count = Number((rlRes.rows[0] as { count?: unknown } | undefined)?.count || 1);
  if (count > key.rate_limit_per_min) {
    throw new AutomationCommsError(
      `API key rate limit exceeded (${key.rate_limit_per_min}/min).`,
      429,
      "RATE_LIMITED",
    );
  }

  await dbClient.execute({
    sql: "UPDATE admin_api_keys SET last_used_at = CURRENT_TIMESTAMP, last_used_ip = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
    args: [opts.clientIp.slice(0, 64), key.id],
  });

  return {
    id: key.id,
    name: key.name,
    key_prefix: key.key_prefix,
    scopes: key.scopes,
  };
}

// ─── Signed Outbound Webhooks (§5.8) ─────────────────────────────────────────

function mapWebhookRow(raw: Record<string, unknown>): OutboundWebhookRecord {
  return {
    id: Number(raw.id),
    name: String(raw.name || ""),
    target_url: String(raw.target_url || ""),
    events: parseJsonArray<WebhookEventType>(raw.events_json),
    secret_prefix: String(raw.secret_prefix || ""),
    is_active: Number(raw.is_active ?? 1) === 1,
    created_by: String(raw.created_by || ""),
    updated_by: String(raw.updated_by || ""),
    last_triggered_at: raw.last_triggered_at ? String(raw.last_triggered_at) : null,
    last_status: raw.last_status ? String(raw.last_status) : null,
    created_at: String(raw.created_at || ""),
    updated_at: String(raw.updated_at || ""),
  };
}

function mapDeliveryRow(raw: Record<string, unknown>): WebhookDeliveryRecord {
  return {
    id: Number(raw.id),
    webhook_id: Number(raw.webhook_id),
    webhook_name: raw.webhook_name ? String(raw.webhook_name) : undefined,
    target_url: raw.target_url ? String(raw.target_url) : undefined,
    event_type: String(raw.event_type) as WebhookEventType,
    idempotency_key: String(raw.idempotency_key || ""),
    payload_json: String(raw.payload_json || "{}"),
    signature_header: String(raw.signature_header || ""),
    status: String(raw.status || "queued") as WebhookDeliveryRecord["status"],
    attempts: Number(raw.attempts || 0),
    max_attempts: Number(raw.max_attempts || 5),
    response_status: raw.response_status !== null && raw.response_status !== undefined ? Number(raw.response_status) : null,
    response_body: raw.response_body ? String(raw.response_body) : null,
    last_error: raw.last_error ? String(raw.last_error) : null,
    next_retry_at: raw.next_retry_at ? String(raw.next_retry_at) : null,
    delivered_at: raw.delivered_at ? String(raw.delivered_at) : null,
    created_at: String(raw.created_at || ""),
    updated_at: String(raw.updated_at || ""),
  };
}

export function signWebhookPayload(secret: string, timestampUnix: number, bodyJson: string): string {
  const mac = crypto.createHmac("sha256", secret).update(`${timestampUnix}.${bodyJson}`, "utf8").digest("hex");
  return `t=${timestampUnix},v1=${mac}`;
}

export async function listOutboundWebhooks(
  dbClient: Pick<Client, "execute">,
): Promise<OutboundWebhookRecord[]> {
  await ensureAutomationCommsSchema(dbClient);
  const res = await dbClient.execute("SELECT * FROM outbound_webhooks ORDER BY id DESC LIMIT 100");
  return (res.rows as Array<Record<string, unknown>>).map(mapWebhookRow);
}

export type WebhookDnsLookup = (
  hostname: string,
  options: { all: true; verbatim: true },
) => Promise<Array<{ address: string; family: number }>>;

export async function assertWebhookTargetSafe(
  targetUrl: string,
  opts?: {
    lookupImpl?: WebhookDnsLookup;
    strictOnLookupError?: boolean;
  },
): Promise<void> {
  if (!isSafePublicHttpsUrl(targetUrl)) {
    throw new AutomationCommsError(
      "target_url must be a valid public HTTPS URL (localhost and private/internal IPs are blocked).",
      400,
      "UNSAFE_WEBHOOK_URL",
    );
  }
  const hostname = new URL(targetUrl).hostname.trim().toLowerCase().replace(/^\[|\]$/g, "");
  const lookupFn = opts?.lookupImpl ?? (nodeDnsLookup as unknown as WebhookDnsLookup);
  try {
    const records = await lookupFn(hostname, { all: true, verbatim: true });
    if (!Array.isArray(records) || records.length === 0) {
      if (opts?.strictOnLookupError) {
        throw new AutomationCommsError(
          "Webhook hostname did not resolve to any public IP address.",
          400,
          "UNSAFE_WEBHOOK_URL",
        );
      }
      return;
    }
    for (const rec of records) {
      if (isPrivateOrReservedIpAddress(rec.address)) {
        throw new AutomationCommsError(
          `Webhook target '${hostname}' resolves to a private or reserved IP address and is blocked.`,
          400,
          "UNSAFE_WEBHOOK_URL",
        );
      }
    }
  } catch (err: unknown) {
    if (err instanceof AutomationCommsError) throw err;
    if (opts?.strictOnLookupError) {
      throw new AutomationCommsError(
        "Webhook hostname DNS resolution failed (fail-closed SSRF protection).",
        400,
        "UNSAFE_WEBHOOK_URL",
      );
    }
  }
}

async function readBoundedResponseSnippet(res: Response, maxBytes = 4096): Promise<string> {
  if (!res.body) {
    return (await res.text().catch(() => "")).slice(0, 500);
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  try {
    while (received < maxBytes) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      const take = Math.min(value.byteLength, maxBytes - received);
      chunks.push(value.subarray(0, take));
      received += take;
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  const merged = Buffer.concat(chunks.map((c) => Buffer.from(c)));
  return merged.toString("utf8").slice(0, 500);
}

export async function createOutboundWebhook(
  dbClient: Pick<Client, "execute">,
  input: Record<string, unknown>,
  actor: string,
  encryptionSecret: string,
  lookupImpl?: WebhookDnsLookup,
): Promise<{ webhook: OutboundWebhookRecord; plaintextSecret: string }> {
  await ensureAutomationCommsSchema(dbClient);

  const name = String(input.name || "").replace(/\s+/g, " ").trim();
  if (name.length < 3 || name.length > 80 || hasDisallowedHtmlOrEmDash(name)) {
    throw new AutomationCommsError(
      "Webhook name must be 3–80 characters without HTML or em dashes.",
      400,
      "INVALID_WEBHOOK_NAME",
    );
  }

  const targetUrl = String(input.target_url || "").trim();
  await assertWebhookTargetSafe(targetUrl, {
    lookupImpl,
    strictOnLookupError: Boolean(lookupImpl),
  });

  const rawEvents = Array.isArray(input.events) ? input.events.map((e) => String(e).trim()) : [];
  const events: WebhookEventType[] = [];
  for (const ev of rawEvents) {
    if (!ev) continue;
    if (!(VALID_WEBHOOK_EVENTS as readonly string[]).includes(ev)) {
      throw new AutomationCommsError(
        `Unsupported webhook event '${ev}'. Allowed: ${VALID_WEBHOOK_EVENTS.join(", ")}.`,
        400,
        "INVALID_WEBHOOK_EVENT",
      );
    }
    if (!events.includes(ev as WebhookEventType)) events.push(ev as WebhookEventType);
  }
  if (events.length === 0) {
    throw new AutomationCommsError("At least one webhook event must be selected.", 400, "MISSING_EVENTS");
  }

  const plaintextSecret = `whsec_${crypto.randomBytes(24).toString("hex")}`;
  const secretEncrypted = encryptSecret(plaintextSecret, encryptionSecret);
  const secretPrefix = plaintextSecret.slice(0, 12);

  const ins = await dbClient.execute({
    sql: `INSERT INTO outbound_webhooks (
            name, target_url, events_json, secret_encrypted, secret_prefix,
            is_active, created_by, updated_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, 1, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
          RETURNING *`,
    args: [name, targetUrl, JSON.stringify(events), secretEncrypted, secretPrefix, actor, actor],
  });

  return {
    webhook: mapWebhookRow(ins.rows[0] as Record<string, unknown>),
    plaintextSecret,
  };
}

export async function updateOutboundWebhook(
  dbClient: Pick<Client, "execute">,
  id: number,
  patch: Record<string, unknown>,
  actor: string,
  lookupImpl?: WebhookDnsLookup,
): Promise<{ before: OutboundWebhookRecord; after: OutboundWebhookRecord }> {
  await ensureAutomationCommsSchema(dbClient);
  const existingRes = await dbClient.execute({
    sql: "SELECT * FROM outbound_webhooks WHERE id = ? LIMIT 1",
    args: [id],
  });
  if (existingRes.rows.length === 0) {
    throw new AutomationCommsError("Webhook not found.", 404, "NOT_FOUND");
  }
  const before = mapWebhookRow(existingRes.rows[0] as Record<string, unknown>);

  const nextName = patch.name !== undefined ? String(patch.name).trim() : before.name;
  if (nextName.length < 3 || nextName.length > 80 || hasDisallowedHtmlOrEmDash(nextName)) {
    throw new AutomationCommsError("Invalid webhook name.", 400, "INVALID_WEBHOOK_NAME");
  }
  const nextUrl = patch.target_url !== undefined ? String(patch.target_url).trim() : before.target_url;
  await assertWebhookTargetSafe(nextUrl, {
    lookupImpl,
    strictOnLookupError: Boolean(lookupImpl),
  });

  let nextEvents = before.events;
  if (patch.events !== undefined) {
    const raw = Array.isArray(patch.events) ? patch.events.map((e) => String(e).trim()) : [];
    const validated: WebhookEventType[] = [];
    for (const ev of raw) {
      if (!(VALID_WEBHOOK_EVENTS as readonly string[]).includes(ev)) {
        throw new AutomationCommsError(`Invalid webhook event '${ev}'.`, 400, "INVALID_WEBHOOK_EVENT");
      }
      if (!validated.includes(ev as WebhookEventType)) validated.push(ev as WebhookEventType);
    }
    if (validated.length === 0) {
      throw new AutomationCommsError("Webhook must subscribe to at least one event.", 400, "MISSING_EVENTS");
    }
    nextEvents = validated;
  }

  const nextActive =
    patch.is_active !== undefined ? patch.is_active === true || Number(patch.is_active) === 1 : before.is_active;

  const upd = await dbClient.execute({
    sql: `UPDATE outbound_webhooks
          SET name = ?, target_url = ?, events_json = ?, is_active = ?, updated_by = ?, updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
          RETURNING *`,
    args: [nextName, nextUrl, JSON.stringify(nextEvents), nextActive ? 1 : 0, actor, id],
  });
  return {
    before,
    after: mapWebhookRow(upd.rows[0] as Record<string, unknown>),
  };
}

export async function deleteOutboundWebhook(
  dbClient: Pick<Client, "execute">,
  id: number,
): Promise<OutboundWebhookRecord> {
  await ensureAutomationCommsSchema(dbClient);
  const res = await dbClient.execute({
    sql: "SELECT * FROM outbound_webhooks WHERE id = ? LIMIT 1",
    args: [id],
  });
  if (res.rows.length === 0) {
    throw new AutomationCommsError("Webhook not found.", 404, "NOT_FOUND");
  }
  const before = mapWebhookRow(res.rows[0] as Record<string, unknown>);
  await dbClient.execute({ sql: "DELETE FROM outbound_webhooks WHERE id = ?", args: [id] });
  return before;
}

export async function listWebhookDeliveries(
  dbClient: Pick<Client, "execute">,
  limit = 50,
): Promise<WebhookDeliveryRecord[]> {
  await ensureAutomationCommsSchema(dbClient);
  const res = await dbClient.execute({
    sql: `SELECT d.*, w.name AS webhook_name, w.target_url AS target_url
          FROM webhook_deliveries d
          LEFT JOIN outbound_webhooks w ON w.id = d.webhook_id
          ORDER BY d.id DESC
          LIMIT ?`,
    args: [Math.min(200, Math.max(1, limit))],
  });
  return (res.rows as Array<Record<string, unknown>>).map(mapDeliveryRow);
}

async function deliverSingleWebhookRow(
  dbClient: Pick<Client, "execute">,
  deliveryId: number,
  targetUrl: string,
  secretEncrypted: string,
  payloadJson: string,
  eventType: WebhookEventType,
  currentAttempts: number,
  maxAttempts: number,
  encryptionSecret: string,
  fetchImpl: typeof fetch,
  lookupImpl?: WebhookDnsLookup,
  verifyDnsOnDelivery = true,
): Promise<WebhookDeliveryRecord> {
  const plainSecret = decryptSecret(secretEncrypted, encryptionSecret);
  if (!plainSecret) {
    const upd = await dbClient.execute({
      sql: `UPDATE webhook_deliveries
            SET status = 'dead_letter', attempts = ?, last_error = 'Webhook secret could not be decrypted', updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
            RETURNING *`,
      args: [currentAttempts + 1, deliveryId],
    });
    return mapDeliveryRow(upd.rows[0] as Record<string, unknown>);
  }

  const ts = Math.floor(Date.now() / 1000);
  const sig = signWebhookPayload(plainSecret, ts, payloadJson);
  let status = 0;
  let respBody = "";
  let errText: string | null = null;
  let delivered = false;

  try {
    if (verifyDnsOnDelivery || lookupImpl) {
      await assertWebhookTargetSafe(targetUrl, {
        lookupImpl,
        strictOnLookupError: true,
      });
    } else if (!isSafePublicHttpsUrl(targetUrl)) {
      throw new AutomationCommsError("Unsafe webhook target URL.", 400, "UNSAFE_WEBHOOK_URL");
    }

    const res = await fetchImpl(targetUrl, {
      method: "POST",
      redirect: "manual",
      headers: {
        "content-type": "application/json; charset=utf-8",
        "X-RecruitmentAlert-Event": eventType,
        "X-RecruitmentAlert-Signature": sig,
        "User-Agent": "RecruitmentAlert-Webhooks/1.0",
      },
      body: payloadJson,
      signal: AbortSignal.timeout(8000),
    });
    status = res.status;
    if (status >= 300 && status < 400) {
      delivered = false;
      errText = `Redirect blocked (HTTP ${status})`;
      await res.body?.cancel?.().catch(() => {});
    } else {
      respBody = await readBoundedResponseSnippet(res, 4096);
      delivered = res.ok;
      if (!res.ok) errText = `HTTP ${res.status}`;
    }
  } catch (err: unknown) {
    errText = err instanceof Error ? err.message.slice(0, 200) : "network_error";
  }

  const nextAttempts = currentAttempts + 1;
  const nextStatus = delivered
    ? "delivered"
    : nextAttempts >= maxAttempts
      ? "dead_letter"
      : "failed";
  const nextRetry =
    nextStatus === "failed"
      ? new Date(Date.now() + Math.min(3600, 60 * Math.pow(2, nextAttempts)) * 1000).toISOString()
      : null;

  const upd = await dbClient.execute({
    sql: `UPDATE webhook_deliveries
          SET status = ?,
              signature_header = ?,
              attempts = ?,
              response_status = ?,
              response_body = ?,
              last_error = ?,
              next_retry_at = ?,
              delivered_at = CASE WHEN ? = 'delivered' THEN CURRENT_TIMESTAMP ELSE delivered_at END,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
          RETURNING *`,
    args: [
      nextStatus,
      sig,
      nextAttempts,
      status || null,
      respBody || null,
      errText,
      nextRetry,
      nextStatus,
      deliveryId,
    ],
  });

  await dbClient.execute({
    sql: "UPDATE outbound_webhooks SET last_triggered_at = CURRENT_TIMESTAMP, last_status = ? WHERE id = (SELECT webhook_id FROM webhook_deliveries WHERE id = ?)",
    args: [delivered ? `HTTP ${status} OK` : errText || "failed", deliveryId],
  });

  return mapDeliveryRow(upd.rows[0] as Record<string, unknown>);
}

export async function dispatchOutboundWebhookEvent(
  dbClient: Pick<Client, "execute">,
  opts: {
    eventType: WebhookEventType;
    idempotencyKey: string;
    payload: Record<string, unknown>;
    encryptionSecret: string;
    fetchImpl?: typeof fetch;
    lookupImpl?: WebhookDnsLookup;
  },
): Promise<{ dispatched: number; delivered: number; failed: number }> {
  await ensureAutomationCommsSchema(dbClient);
  const hooksRes = await dbClient.execute(
    "SELECT * FROM outbound_webhooks WHERE is_active = 1",
  );
  const matchingHooks = (hooksRes.rows as Array<Record<string, unknown>>).filter((r) =>
    parseJsonArray<WebhookEventType>(r.events_json).includes(opts.eventType),
  );
  if (matchingHooks.length === 0) {
    return { dispatched: 0, delivered: 0, failed: 0 };
  }

  const envelope = JSON.stringify({
    event: opts.eventType,
    timestamp: new Date().toISOString(),
    data: opts.payload,
  });

  let dispatched = 0;
  let delivered = 0;
  let failed = 0;
  const fetcher = opts.fetchImpl ?? fetch;
  const verifyDns = opts.fetchImpl === undefined || Boolean(opts.lookupImpl);

  for (const hook of matchingHooks) {
    const hookId = Number(hook.id);
    const ins = await dbClient.execute({
      sql: `INSERT INTO webhook_deliveries (
              webhook_id, event_type, idempotency_key, payload_json, signature_header, status, created_at, updated_at
            ) VALUES (?, ?, ?, ?, 'pending', 'queued', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
            ON CONFLICT(webhook_id, idempotency_key) DO NOTHING
            RETURNING *`,
      args: [hookId, opts.eventType, opts.idempotencyKey, envelope],
    });
    if (ins.rows.length === 0) continue; // already delivered or queued for this idempotency key
    dispatched++;

    const delivery = mapDeliveryRow(ins.rows[0] as Record<string, unknown>);
    const after = await deliverSingleWebhookRow(
      dbClient,
      delivery.id,
      String(hook.target_url),
      String(hook.secret_encrypted),
      envelope,
      opts.eventType,
      0,
      delivery.max_attempts,
      opts.encryptionSecret,
      fetcher,
      opts.lookupImpl,
      verifyDns,
    );
    if (after.status === "delivered") delivered++;
    else failed++;
  }

  return { dispatched, delivered, failed };
}

export async function retryWebhookDelivery(
  dbClient: Pick<Client, "execute">,
  deliveryId: number,
  encryptionSecret: string,
  fetchImpl?: typeof fetch,
  lookupImpl?: WebhookDnsLookup,
): Promise<WebhookDeliveryRecord> {
  await ensureAutomationCommsSchema(dbClient);
  const res = await dbClient.execute({
    sql: `SELECT d.*, w.target_url, w.secret_encrypted, w.is_active AS hook_active
          FROM webhook_deliveries d
          JOIN outbound_webhooks w ON w.id = d.webhook_id
          WHERE d.id = ? LIMIT 1`,
    args: [deliveryId],
  });
  if (res.rows.length === 0) {
    throw new AutomationCommsError("Webhook delivery record not found.", 404, "NOT_FOUND");
  }
  const row = res.rows[0] as Record<string, unknown>;
  if (Number(row.hook_active ?? 1) !== 1) {
    throw new AutomationCommsError("Parent webhook endpoint is disabled.", 400, "WEBHOOK_DISABLED");
  }
  return deliverSingleWebhookRow(
    dbClient,
    Number(row.id),
    String(row.target_url),
    String(row.secret_encrypted),
    String(row.payload_json),
    String(row.event_type) as WebhookEventType,
    Number(row.attempts || 0),
    Number(row.max_attempts || 5),
    encryptionSecret,
    fetchImpl ?? fetch,
    lookupImpl,
    fetchImpl === undefined || Boolean(lookupImpl),
  );
}

// ─── Notification Templates, Rendering & Controlled Test-Send (§6.9) ────────

function mapTemplateRow(raw: Record<string, unknown>): NotificationTemplateRecord {
  return {
    id: Number(raw.id),
    template_key: String(raw.template_key || ""),
    channel: String(raw.channel || "in_app") as NotificationTemplateChannel,
    name: String(raw.name || ""),
    subject_template: String(raw.subject_template || ""),
    body_template: String(raw.body_template || ""),
    is_active: Number(raw.is_active ?? 1) === 1,
    updated_by: String(raw.updated_by || "System"),
    created_at: String(raw.created_at || ""),
    updated_at: String(raw.updated_at || ""),
  };
}

export async function listNotificationTemplates(
  dbClient: Pick<Client, "execute">,
): Promise<NotificationTemplateRecord[]> {
  await ensureAutomationCommsSchema(dbClient);
  const res = await dbClient.execute(
    "SELECT * FROM notification_templates ORDER BY channel ASC, id ASC",
  );
  return (res.rows as Array<Record<string, unknown>>).map(mapTemplateRow);
}

export function renderNotificationTemplate(
  template: { channel: NotificationTemplateChannel; subject_template: string; body_template: string },
  vars: Partial<Record<"job_title" | "agency_name" | "closing_date" | "job_url", string>>,
): { subject: string; body: string } {
  const safeVars = {
    job_title: String(vars.job_title || "Sample Federal Recruitment 2027").replace(/—/g, "-"),
    agency_name: String(vars.agency_name || "Federal Civil Service Commission").replace(/—/g, "-"),
    closing_date: String(vars.closing_date || "15 February 2027").replace(/—/g, "-"),
    job_url: String(vars.job_url || `${SITE_ORIGIN}/jobs/fcsc-recruitment-2027-0001-ga`),
  };

  const substitute = (input: string) =>
    input
      .replace(/\{\{job_title\}\}/g, safeVars.job_title)
      .replace(/\{\{agency_name\}\}/g, safeVars.agency_name)
      .replace(/\{\{closing_date\}\}/g, safeVars.closing_date)
      .replace(/\{\{job_url\}\}/g, safeVars.job_url);

  const subject = substitute(template.subject_template);
  const body = substitute(template.body_template);

  if (hasDisallowedHtmlOrEmDash(subject) || hasDisallowedHtmlOrEmDash(body)) {
    throw new AutomationCommsError(
      "Rendered notification contains disallowed em dashes or script content.",
      400,
      "DISALLOWED_TEMPLATE_CONTENT",
    );
  }
  if (template.channel === "telegram") {
    if (/\bbot\b/i.test(body)) {
      throw new AutomationCommsError(
        "Telegram notification templates must not mention the bot.",
        400,
        "TELEGRAM_BOT_MENTION_FORBIDDEN",
      );
    }
    if (!body.includes(`${SITE_ORIGIN}/jobs/`)) {
      throw new AutomationCommsError(
        "Telegram notification templates must include {{job_url}} pointing to a RecruitmentAlert job page.",
        400,
        "TELEGRAM_JOB_URL_REQUIRED",
      );
    }
  }

  return { subject, body };
}

export async function updateNotificationTemplate(
  dbClient: Pick<Client, "execute">,
  templateKey: string,
  patch: Record<string, unknown>,
  actor: string,
): Promise<{ before: NotificationTemplateRecord; after: NotificationTemplateRecord }> {
  await ensureAutomationCommsSchema(dbClient);
  const res = await dbClient.execute({
    sql: "SELECT * FROM notification_templates WHERE template_key = ? LIMIT 1",
    args: [templateKey],
  });
  if (res.rows.length === 0) {
    throw new AutomationCommsError("Notification template not found.", 404, "NOT_FOUND");
  }
  const before = mapTemplateRow(res.rows[0] as Record<string, unknown>);

  const nextName = patch.name !== undefined ? String(patch.name).trim() : before.name;
  const nextSubject =
    patch.subject_template !== undefined
      ? String(patch.subject_template).trim()
      : before.subject_template;
  const nextBody =
    patch.body_template !== undefined ? String(patch.body_template).trim() : before.body_template;
  const nextActive =
    patch.is_active !== undefined ? patch.is_active === true || Number(patch.is_active) === 1 : before.is_active;

  if (nextName.length < 3 || nextName.length > 100 || nextBody.length < 10 || nextBody.length > 2000) {
    throw new AutomationCommsError(
      "Template name (3–100 chars) and body (10–2000 chars) are required.",
      400,
      "INVALID_TEMPLATE",
    );
  }
  if (hasDisallowedHtmlOrEmDash(nextName) || hasDisallowedHtmlOrEmDash(nextSubject) || hasDisallowedHtmlOrEmDash(nextBody)) {
    throw new AutomationCommsError(
      "Templates must not contain em dashes or script tags.",
      400,
      "DISALLOWED_TEMPLATE_CONTENT",
    );
  }

  renderNotificationTemplate(
    { channel: before.channel, subject_template: nextSubject, body_template: nextBody },
    {},
  );

  const upd = await dbClient.execute({
    sql: `UPDATE notification_templates
          SET name = ?, subject_template = ?, body_template = ?, is_active = ?, updated_by = ?, updated_at = CURRENT_TIMESTAMP
          WHERE template_key = ?
          RETURNING *`,
    args: [nextName, nextSubject, nextBody, nextActive ? 1 : 0, actor, templateKey],
  });
  return {
    before,
    after: mapTemplateRow(upd.rows[0] as Record<string, unknown>),
  };
}

export async function testSendNotificationTemplate(
  dbClient: Pick<Client, "execute">,
  opts: {
    templateKey: string;
    recipientEmail?: string;
    // Unsaved editor drafts: honoured for dry-run preview only, never sent live.
    overrideSubjectTemplate?: string;
    overrideBodyTemplate?: string;
    sampleVars?: Partial<Record<"job_title" | "agency_name" | "closing_date" | "job_url", string>>;
    dryRun?: boolean;
    sendEmailImpl?: (args: { to: string; subject: string; text: string }) => Promise<{ ok: boolean; id?: string; error?: string }>;
  },
): Promise<{
  ok: boolean;
  mode: "dry_run" | "sent";
  channel: NotificationTemplateChannel;
  subject: string;
  body: string;
  message_id?: string | null;
}> {
  await ensureAutomationCommsSchema(dbClient);
  const res = await dbClient.execute({
    sql: "SELECT * FROM notification_templates WHERE template_key = ? LIMIT 1",
    args: [opts.templateKey],
  });
  if (res.rows.length === 0) {
    throw new AutomationCommsError("Notification template not found.", 404, "NOT_FOUND");
  }
  const tpl = mapTemplateRow(res.rows[0] as Record<string, unknown>);
  const useOverride =
    opts.dryRun !== false &&
    (opts.overrideSubjectTemplate !== undefined || opts.overrideBodyTemplate !== undefined);
  const effectiveTpl = useOverride
    ? {
        ...tpl,
        subject_template:
          opts.overrideSubjectTemplate !== undefined
            ? String(opts.overrideSubjectTemplate).trim()
            : tpl.subject_template,
        body_template:
          opts.overrideBodyTemplate !== undefined
            ? String(opts.overrideBodyTemplate).trim()
            : tpl.body_template,
      }
    : tpl;
  if (useOverride) {
    if (effectiveTpl.body_template.length < 10 || effectiveTpl.body_template.length > 2000) {
      throw new AutomationCommsError(
        "Template body (10-2000 chars) is required for preview.",
        400,
        "INVALID_TEMPLATE",
      );
    }
    if (
      hasDisallowedHtmlOrEmDash(effectiveTpl.subject_template) ||
      hasDisallowedHtmlOrEmDash(effectiveTpl.body_template)
    ) {
      throw new AutomationCommsError(
        "Templates must not contain em dashes or script tags.",
        400,
        "DISALLOWED_TEMPLATE_CONTENT",
      );
    }
  }
  const rendered = renderNotificationTemplate(effectiveTpl, opts.sampleVars || {});

  if (opts.dryRun !== false) {
    return {
      ok: true,
      mode: "dry_run",
      channel: tpl.channel,
      subject: rendered.subject,
      body: rendered.body,
    };
  }

  if (tpl.channel !== "email") {
    throw new AutomationCommsError(
      `Live test-send is restricted to controlled email tests only (channel '${tpl.channel}' supports dry-run preview only).`,
      400,
      "CHANNEL_DRY_RUN_ONLY",
    );
  }
  const email = String(opts.recipientEmail || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new AutomationCommsError("Valid recipient_email is required for live email test-send.", 400, "INVALID_EMAIL");
  }
  if (!opts.sendEmailImpl) {
    throw new AutomationCommsError(
      "Email provider is not configured for live test-send.",
      503,
      "EMAIL_PROVIDER_NOT_CONFIGURED",
    );
  }
  const sent = await opts.sendEmailImpl({
    to: email,
    subject: `[TEST] ${rendered.subject}`,
    text: rendered.body,
  });
  if (!sent.ok) {
    throw new AutomationCommsError(sent.error || "Test email send failed.", 502, "EMAIL_SEND_FAILED");
  }
  return {
    ok: true,
    mode: "sent",
    channel: tpl.channel,
    subject: rendered.subject,
    body: rendered.body,
    message_id: sent.id || null,
  };
}

// ─── Admin User Operations & Keyword Watchers (§6.10 + NDPA) ─────────────────

export async function getAdminUserDetail(
  dbClient: Pick<Client, "execute">,
  userId: number,
) {
  const userRes = await dbClient.execute({
    sql: `SELECT id, username, email, first_name, last_name, is_active, is_staff, is_superuser, last_login, date_joined
          FROM auth_user WHERE id = ? LIMIT 1`,
    args: [userId],
  });
  if (userRes.rows.length === 0) {
    throw new AutomationCommsError("User account not found.", 404, "NOT_FOUND");
  }
  const u = userRes.rows[0] as Record<string, unknown>;
  if (Number(u.is_staff ?? 0) === 1 || Number(u.is_superuser ?? 0) === 1) {
    throw new AutomationCommsError(
      "Staff and superuser accounts cannot be inspected or exported via web-user NDPA endpoints.",
      403,
      "STAFF_ACCOUNT_PROTECTED",
    );
  }
  const email = String(u.email || "");

  const [webUserRes, savedRes, kwRes, notifRes] = await Promise.all([
    dbClient
      .execute({
        sql: "SELECT id, email_alerts_enabled, in_app_alerts_enabled, auth_provider FROM web_users WHERE user_id = ? LIMIT 1",
        args: [userId],
      })
      .catch(() => ({ rows: [] })),
    dbClient
      .execute({
        sql: `SELECT s.alert_id, s.created_at, a.title, a.status, a.closing_date
              FROM web_users_saved_jobs s
              JOIN web_users w ON w.id = s.webuser_id
              LEFT JOIN alerts a ON a.id = s.alert_id
              WHERE w.user_id = ?
              ORDER BY s.created_at DESC LIMIT 50`,
        args: [userId],
      })
      .catch(() => ({ rows: [] })),
    dbClient
      .execute({
        sql: `SELECT id, email, query_text, is_active, last_matched_at, created_at
              FROM keyword_subscriptions WHERE LOWER(email) = LOWER(?) ORDER BY id DESC`,
        args: [email],
      })
      .catch(() => ({ rows: [] })),
    dbClient
      .execute({
        sql: "SELECT COUNT(*) AS c FROM web_notifications WHERE user_id = ?",
        args: [userId],
      })
      .catch(() => ({ rows: [{ c: 0 }] })),
  ]);

  const webProfile = (webUserRes.rows[0] as Record<string, unknown> | undefined) || null;
  return {
    account: {
      id: Number(u.id),
      username: String(u.username || ""),
      email,
      first_name: String(u.first_name || ""),
      last_name: String(u.last_name || ""),
      is_active: Number(u.is_active ?? 1) === 1,
      is_staff: Number(u.is_staff ?? 0) === 1,
      is_superuser: Number(u.is_superuser ?? 0) === 1,
      last_login: u.last_login ? String(u.last_login) : null,
      date_joined: u.date_joined ? String(u.date_joined) : null,
      auth_provider: webProfile?.auth_provider ? String(webProfile.auth_provider) : "email",
      email_alerts_enabled: Number(webProfile?.email_alerts_enabled ?? 1) === 1,
      consent_at: null as string | null,
      consent_version: null as string | null,
    },
    saved_jobs: (savedRes.rows as Array<Record<string, unknown>>).map((r) => ({
      alert_id: Number(r.alert_id),
      title: r.title ? String(r.title) : null,
      status: r.status ? String(r.status) : null,
      closing_date: r.closing_date ? String(r.closing_date) : null,
      saved_at: r.created_at ? String(r.created_at) : null,
    })),
    keyword_subscriptions: (kwRes.rows as Array<Record<string, unknown>>).map((r) => ({
      id: Number(r.id),
      query_text: String(r.query_text || ""),
      state: null as string | null,
      is_active: Number(r.is_active ?? 1) === 1,
      last_matched_at: r.last_matched_at ? String(r.last_matched_at) : null,
      created_at: r.created_at ? String(r.created_at) : null,
    })),
    notifications_count: Number((notifRes.rows[0] as Record<string, unknown> | undefined)?.c || 0),
  };
}

export async function toggleKeywordSubscriptionAdmin(
  dbClient: Pick<Client, "execute">,
  subId: number,
  isActive: boolean,
): Promise<{ id: number; email: string; query_text: string; is_active: boolean }> {
  const upd = await dbClient.execute({
    sql: `UPDATE keyword_subscriptions
          SET is_active = ?
          WHERE id = ?
          RETURNING id, email, query_text, is_active`,
    args: [isActive ? 1 : 0, subId],
  });
  if (upd.rows.length === 0) {
    throw new AutomationCommsError("Keyword subscription not found.", 404, "NOT_FOUND");
  }
  const r = upd.rows[0] as Record<string, unknown>;
  return {
    id: Number(r.id),
    email: String(r.email || ""),
    query_text: String(r.query_text || ""),
    is_active: Number(r.is_active ?? 0) === 1,
  };
}

export async function exportKeywordSubscriptionsCsv(
  dbClient: Pick<Client, "execute">,
): Promise<{ filename: string; body: string; count: number }> {
  const res = await dbClient.execute(
    "SELECT id, email, query_text, is_active, created_at, last_matched_at FROM keyword_subscriptions ORDER BY id DESC LIMIT 10000",
  );
  const rows = res.rows as Array<Record<string, unknown>>;
  const header = ["id", "email", "query_text", "is_active", "created_at", "last_matched_at"];
  const lines = [
    header.join(","),
    ...rows.map((r) =>
      [
        r.id,
        r.email ?? "",
        r.query_text ?? "",
        Number(r.is_active ?? 1) === 1 ? "1" : "0",
        r.created_at ?? "",
        r.last_matched_at ?? "",
      ]
        .map(csvEscapeFormulaSafe)
        .join(","),
    ),
  ];
  return {
    filename: `recruitmentalert-keyword-watchers-${new Date().toISOString().slice(0, 10)}.csv`,
    body: `${lines.join("\n")}\n`,
    count: rows.length,
  };
}

// ─── OpenAPI 3.1 Documentation (§5.8) ────────────────────────────────────────

export function buildOpenApiSpecJson() {
  return {
    openapi: "3.1.0",
    info: {
      title: "RecruitmentAlert Platform & Draft-Only Automation API",
      version: "1.0.0",
      description:
        "Versioned API covering RecruitmentAlert public endpoints and draft-only scoped automation endpoints (Owner Decision #8: automation keys create drafts/uploads only; human staff review and publish remain mandatory).",
    },
    servers: [{ url: SITE_ORIGIN }],
    components: {
      securitySchemes: {
        BearerApiKey: {
          type: "http",
          scheme: "bearer",
          description: "Scoped ra_live_... automation API key created by Super Admin / Administrator.",
        },
        AdminSessionCookie: {
          type: "apiKey",
          in: "cookie",
          name: "ra_admin_access",
        },
      },
    },
    paths: {
      "/api/v1/automation/jobs": {
        post: {
          summary: "Create a PENDING/draft job alert (draft-only; auto-publish forbidden)",
          security: [{ BearerApiKey: [] }],
          responses: {
            "201": { description: "Draft job created in PENDING review queue" },
            "401": { description: "Missing or invalid API key" },
            "403": { description: "Insufficient scope or forbidden publish attempt" },
            "429": { description: "Per-key rate limit exceeded" },
          },
        },
      },
      "/api/v1/automation/blog": {
        post: {
          summary: "Create an unpublished blog draft (draft-only; auto-publish forbidden)",
          security: [{ BearerApiKey: [] }],
          responses: {
            "201": { description: "Draft blog post saved with is_published=false" },
            "403": { description: "Insufficient scope or publish attempt rejected" },
          },
        },
      },
      "/api/v1/automation/media": {
        post: {
          summary: "Upload unverified job-cover or blog-cover image into Media Library",
          security: [{ BearerApiKey: [] }],
          responses: {
            "201": { description: "Cover asset stored in Media Library" },
            "400": { description: "Invalid media payload or logo upload attempted" },
          },
        },
      },
      "/api/v1/automation/settings": {
        get: {
          summary: "Read non-secret settings, feature flags, and active taxonomies",
          security: [{ BearerApiKey: [] }],
          responses: { "200": { description: "Safe configuration and taxonomies JSON" } },
        },
      },
      "/api/v1/taxonomies": {
        get: {
          summary: "Public active taxonomies (job/agency categories, states, LGAs, qualifications, job types, blog categories/tags)",
          responses: { "200": { description: "Public taxonomies list" } },
        },
      },
      "/api/v1/admin/webhooks": {
        get: { summary: "List signed outbound webhooks", security: [{ AdminSessionCookie: [] }], responses: { "200": { description: "Webhooks list" } } },
        post: { summary: "Create HTTPS signed outbound webhook", security: [{ AdminSessionCookie: [] }], responses: { "201": { description: "Webhook created" } } },
      },
    },
  };
}
