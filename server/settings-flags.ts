import type { Client, InStatement, ResultSet, Transaction } from "@libsql/client";
import type { AdminRole } from "./rbac";
import { validateJwtSecret } from "./auth-security";
import { reconcileAdditiveSchemaColumns } from "./schema-migrations";

export type SettingCategory = "site" | "editorial" | "notifications" | "seo" | "operations";
export type SettingValueType = "boolean" | "integer" | "string" | "enum" | "json_string_array";
export type SettingPrimitiveValue = boolean | number | string | string[];
export type FeatureFlagRolloutMode = "off" | "staff_only" | "all";

export const VALID_ROLLOUT_MODES: readonly FeatureFlagRolloutMode[] = [
  "off",
  "staff_only",
  "all",
] as const;

export interface SettingDefinition<T extends SettingPrimitiveValue = SettingPrimitiveValue> {
  key: string;
  label: string;
  category: SettingCategory;
  description: string;
  valueType: SettingValueType;
  defaultValue: T;
  publicReadable: boolean;
  requiresSuperAdmin?: boolean;
  min?: number;
  max?: number;
  maxLength?: number;
  maxItems?: number;
  allowedValues?: readonly string[];
  validate?: (value: T) => { ok: true } | { ok: false; error: string };
}

export interface FeatureFlagDefinition {
  key: string;
  label: string;
  description: string;
  defaultEnabled: boolean;
  defaultRolloutMode: FeatureFlagRolloutMode;
  publicReadable: boolean;
  requiresSuperAdmin?: boolean;
}

export interface SettingRecord {
  key: string;
  label: string;
  category: SettingCategory;
  description: string;
  valueType: SettingValueType;
  value: SettingPrimitiveValue;
  defaultValue: SettingPrimitiveValue;
  isDefault: boolean;
  publicReadable: boolean;
  requiresSuperAdmin: boolean;
  constraints: {
    min?: number;
    max?: number;
    maxLength?: number;
    maxItems?: number;
    allowedValues?: readonly string[];
  };
  version: number;
  updatedBy: string | null;
  updateReason: string | null;
  updatedAt: string | null;
}

export interface SettingVersionRecord {
  id: number;
  settingKey: string;
  version: number;
  valueType: SettingValueType;
  value: SettingPrimitiveValue;
  previousValue: SettingPrimitiveValue | null;
  changedBy: string;
  reason: string;
  createdAt: string;
}

export interface FeatureFlagRecord {
  key: string;
  label: string;
  description: string;
  enabled: boolean;
  rolloutMode: FeatureFlagRolloutMode;
  defaultEnabled: boolean;
  defaultRolloutMode: FeatureFlagRolloutMode;
  isDefault: boolean;
  publicReadable: boolean;
  requiresSuperAdmin: boolean;
  version: number;
  updatedBy: string | null;
  updateReason: string | null;
  updatedAt: string | null;
}

export interface FeatureFlagVersionRecord {
  id: number;
  flagKey: string;
  version: number;
  enabled: boolean;
  rolloutMode: FeatureFlagRolloutMode;
  previousEnabled: boolean | null;
  previousRolloutMode: FeatureFlagRolloutMode | null;
  changedBy: string;
  reason: string;
  createdAt: string;
}

export interface IntegrationStatusItem {
  id: string;
  name: string;
  provider: string;
  configured: boolean;
  status: "configured" | "not_configured" | "warning";
  detail: string;
  envVarsChecked: readonly string[];
  lastSuccessfulCheckAt: string | null;
  secretsStoredInDatabase: false;
}

export class SettingValidationError extends Error {
  public readonly status: number;
  public readonly code: string;
  constructor(message: string, code = "SETTING_VALIDATION_FAILED", status = 400) {
    super(message);
    this.name = "SettingValidationError";
    this.code = code;
    this.status = status;
  }
}

export class SettingPermissionError extends Error {
  public readonly status = 403;
  public readonly code = "SUPER_ADMIN_REQUIRED";
  constructor(message: string) {
    super(message);
    this.name = "SettingPermissionError";
  }
}

export class SettingVersionConflictError extends Error {
  public readonly status = 409;
  public readonly code = "VERSION_CONFLICT";
  public readonly currentVersion: number;
  constructor(message: string, currentVersion: number) {
    super(message);
    this.name = "SettingVersionConflictError";
    this.currentVersion = currentVersion;
  }
}

type Queryable = Pick<Client, "execute"> | Pick<Transaction, "execute">;
type DbLike = Pick<Client, "execute" | "transaction">;

function nowIso(): string {
  return new Date().toISOString();
}

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) return true;
  }
  return false;
}

function isSafeInternalPath(raw: string): { ok: true } | { ok: false; error: string } {
  if (raw === "") return { ok: true };
  if (!raw.startsWith("/")) {
    return { ok: false, error: "Link must be an internal path starting with '/'." };
  }
  if (raw.startsWith("//") || raw.includes("\\") || raw.includes("..")) {
    return { ok: false, error: "External, protocol-relative, backslash, and traversal paths are forbidden." };
  }
  if (/^\/[a-z][a-z0-9+.-]*:/i.test(raw)) {
    return { ok: false, error: "URI schemes are forbidden in internal paths." };
  }
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return { ok: false, error: "Path contains malformed percent-encoding." };
  }
  if (decoded.startsWith("//") || decoded.includes("\\") || decoded.includes("..") || hasControlChars(decoded)) {
    return { ok: false, error: "Decoded path contains forbidden characters or traversal sequences." };
  }
  return { ok: true };
}

// ─── Multi-Layer Secret Rejection Guard ──────────────────────────────────────

const FORBIDDEN_SECRET_KEY_RE =
  /(secret|token|password|passwd|api[_-]?key|private[_-]?key|credential|auth[_-]?key|encryption|signing|vapid|resend|turso|jwt|mfa|cookie|webhook|dsn|connection[_-]?string)/i;

const SECRET_VALUE_PATTERNS: ReadonlyArray<{ label: string; re: RegExp }> = [
  { label: "JWT token", re: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/ },
  { label: "Resend API key", re: /\bre_[A-Za-z0-9_]{16,}\b/ },
  { label: "GitHub token", re: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/ },
  { label: "AWS access key", re: /\bAKIA[0-9A-Z]{16}\b/ },
  { label: "Google API key", re: /\bAIza[0-9A-Za-z_-]{20,}\b/ },
  { label: "Provider secret key", re: /\b(?:sk_live|sk_test|rk_live|sk-proj|sk)-[A-Za-z0-9_-]{16,}\b/i },
  { label: "Telegram bot token", re: /\b\d{8,12}:[A-Za-z0-9_-]{30,}\b/ },
  { label: "Private key PEM block", re: /-----BEGIN\s+[A-Z0-9\s]*PRIVATE KEY-----/i },
  { label: "Database connection string", re: /\b(?:libsql|postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis):\/\/[^\s]+/i },
  { label: "Environment variable assignment", re: /\b(?:JWT_SECRET|MFA_ENCRYPTION_KEY|TURSO_AUTH_TOKEN|TURSO_DATABASE_URL|RESEND_API_KEY|TELEGRAM_BOT_TOKEN|TELEGRAM_SECRET_TOKEN|VAPID_PRIVATE_KEY|GITHUB_TOKEN|AWS_SECRET_ACCESS_KEY)\s*=/i },
  { label: "Bearer authorization credential", re: /\bBearer\s+[A-Za-z0-9._~+/=-]{20,}\b/i },
];

export function isForbiddenSecretKey(key: string): boolean {
  return FORBIDDEN_SECRET_KEY_RE.test(String(key || ""));
}

/**
 * Checks whether a string contains credential/secret-like material.
 * Never returns the offending value in the error message so secrets are never echoed or logged.
 */
export function detectSecretInText(text: string): string | null {
  const raw = String(text || "");
  if (!raw) return null;
  for (const pat of SECRET_VALUE_PATTERNS) {
    if (pat.re.test(raw)) return pat.label;
  }
  return null;
}

export function assertNoSecretInSettingInput(key: string, value: unknown): void {
  if (isForbiddenSecretKey(key)) {
    throw new SettingValidationError(
      "Secret or credential keys cannot be stored in application settings. Manage secrets via environment variables.",
      "SECRET_KEY_FORBIDDEN",
      400,
    );
  }
  const inspectString = (s: string) => {
    const match = detectSecretInText(s);
    if (match) {
      throw new SettingValidationError(
        `Setting value appears to contain a secret (${match}). Production secrets must stay in environment variables, never in the database.`,
        "SECRET_VALUE_FORBIDDEN",
        400,
      );
    }
  };
  if (typeof value === "string") {
    inspectString(value);
  } else if (Array.isArray(value)) {
    for (const item of value) {
      if (typeof item === "string") inspectString(item);
    }
  }
}

// ─── Closed Typed Operational Settings Registry ──────────────────────────────

export const SETTINGS_REGISTRY: readonly SettingDefinition[] = [
  {
    key: "site.announcement_banner_enabled",
    label: "Site Announcement Banner",
    category: "site",
    description: "Display a non-intrusive public announcement bar across RecruitmentAlert pages.",
    valueType: "boolean",
    defaultValue: false,
    publicReadable: true,
  },
  {
    key: "site.announcement_banner_text",
    label: "Announcement Banner Text",
    category: "site",
    description: "Plain-text message shown inside the public announcement bar (no HTML allowed).",
    valueType: "string",
    defaultValue: "",
    publicReadable: true,
    maxLength: 220,
    validate: (v) => {
      if (typeof v !== "string") return { ok: false, error: "Must be a string." };
      if (/[<>]/.test(v)) return { ok: false, error: "HTML tags are not permitted in banner text." };
      return { ok: true };
    },
  },
  {
    key: "site.announcement_banner_href",
    label: "Announcement Banner Internal Link",
    category: "site",
    description: "Optional internal RecruitmentAlert route linked from the announcement bar (e.g. /jobs or /verification).",
    valueType: "string",
    defaultValue: "",
    publicReadable: true,
    maxLength: 180,
    validate: (v) => isSafeInternalPath(String(v)),
  },
  {
    key: "site.closing_soon_window_days",
    label: "Closing-Soon Window (Days)",
    category: "site",
    description: "Number of days before closing_date a recruitment listing appears in the homepage Closing Soon strip.",
    valueType: "integer",
    defaultValue: 14,
    publicReadable: true,
    min: 1,
    max: 30,
  },
  {
    key: "site.jobs_per_page",
    label: "Default Jobs Page Size",
    category: "site",
    description: "Default number of job listings displayed per page on the public Jobs directory.",
    valueType: "integer",
    defaultValue: 20,
    publicReadable: true,
    min: 6,
    max: 50,
  },
  {
    key: "editorial.default_trust_threshold_verified",
    label: "Verified Badge Trust Score Floor",
    category: "editorial",
    description: "Minimum trust score required for an approved job to display the Verified badge (80–100; Super Admin only).",
    valueType: "integer",
    defaultValue: 90,
    publicReadable: false,
    requiresSuperAdmin: true,
    min: 80,
    max: 100,
  },
  {
    key: "editorial.require_cover_for_publish",
    label: "Require Cover Image Before Publish",
    category: "editorial",
    description: "Require every recruitment notice to have a verified cover image before editorial publication (Super Admin only).",
    valueType: "boolean",
    defaultValue: false,
    publicReadable: false,
    requiresSuperAdmin: true,
  },
  {
    key: "editorial.require_independent_reviewer",
    label: "Require Independent Reviewer (Strict Two-Person Rule)",
    category: "editorial",
    description: "When enabled, authors (including Super Admin and Administrator) cannot approve or publish their own alert/blog submissions.",
    valueType: "boolean",
    defaultValue: false,
    publicReadable: false,
    requiresSuperAdmin: true,
  },
  {
    key: "editorial.auto_expire_closed_alerts",
    label: "Auto-Expire Past-Deadline Alerts",
    category: "editorial",
    description: "Automatically transition open approved alerts whose closing_date has passed in Africa/Lagos time to closed/expired during scheduled sweeps.",
    valueType: "boolean",
    defaultValue: true,
    publicReadable: false,
  },
  {
    key: "notifications.reminder_windows_days",
    label: "Deadline Reminder Windows (Days)",
    category: "notifications",
    description: "Comma-separated day offsets before closing_date to send deduplicated subscriber reminders (e.g. 6,3,1).",
    valueType: "string",
    defaultValue: "6,3,1",
    publicReadable: false,
    maxLength: 32,
    validate: (v) => {
      const parts = String(v)
        .split(",")
        .map((p) => p.trim())
        .filter(Boolean);
      if (parts.length === 0 || parts.length > 6) {
        return { ok: false, error: "Provide 1 to 6 comma-separated day integers." };
      }
      const seen = new Set<number>();
      for (const p of parts) {
        if (!/^\d{1,2}$/.test(p)) {
          return { ok: false, error: `Invalid reminder day "${p}". Use whole numbers 1–30.` };
        }
        const n = Number(p);
        if (n < 1 || n > 30 || seen.has(n)) {
          return { ok: false, error: `Reminder day "${p}" must be unique and between 1 and 30.` };
        }
        seen.add(n);
      }
      return { ok: true };
    },
  },
  {
    key: "notifications.email_digest_enabled",
    label: "Resend Job Alert Emails Enabled",
    category: "notifications",
    description: "Operational switch controlling outgoing Resend subscriber notifications (requires RESEND_API_KEY in env).",
    valueType: "boolean",
    defaultValue: true,
    publicReadable: false,
  },
  {
    key: "notifications.telegram_default_dry_run",
    label: "Default Telegram Broadcast to Dry-Run",
    category: "notifications",
    description: "Pre-select Dry-Run preview in Admin before broadcasting to @RecruitmentAlertch. Human confirmation is always required.",
    valueType: "boolean",
    defaultValue: true,
    publicReadable: false,
  },
  {
    key: "seo.default_robots_index",
    label: "Allow Search Engine Indexation",
    category: "seo",
    description: "Operational preference for public page indexation. Does not alter CSP or security headers (Super Admin only).",
    valueType: "boolean",
    defaultValue: true,
    publicReadable: true,
    requiresSuperAdmin: true,
  },
  {
    key: "operations.maintenance_notice_mode",
    label: "Public Maintenance Notice Mode",
    category: "operations",
    description: "Non-destructive operational notice mode for public pages. Never disables Admin authentication or access.",
    valueType: "enum",
    defaultValue: "off",
    publicReadable: true,
    requiresSuperAdmin: true,
    allowedValues: ["off", "banner", "read_only_notice"] as const,
  },
];

const SETTINGS_BY_KEY = new Map<string, SettingDefinition>(
  SETTINGS_REGISTRY.map((d) => [d.key, d]),
);

// ─── Closed Safe Feature Flags Registry ──────────────────────────────────────

export const FEATURE_FLAGS_REGISTRY: readonly FeatureFlagDefinition[] = [
  {
    key: "ui.closing_soon_strip",
    label: "Homepage Closing-Soon Strip",
    description: "Show the Closing Soon recruitment deadlines strip on the public homepage.",
    defaultEnabled: true,
    defaultRolloutMode: "all",
    publicReadable: true,
  },
  {
    key: "ui.institution_directory_filters",
    label: "Enhanced Institution Directory Filters",
    description: "Show state, tier, and proprietorship filters on the public Institutions directory.",
    defaultEnabled: true,
    defaultRolloutMode: "all",
    publicReadable: true,
  },
  {
    key: "public.job_alerts_email_signup",
    label: "Public Email Job Alerts CTA",
    description: "Display the email job-alert subscription prompt on public recruitment pages.",
    defaultEnabled: true,
    defaultRolloutMode: "all",
    publicReadable: true,
  },
  {
    key: "ops.media_library_beta",
    label: "Admin Media Library Controls",
    description: "Expose Media Library quarantine, restore, and reconciliation controls to authorized staff.",
    defaultEnabled: true,
    defaultRolloutMode: "staff_only",
    publicReadable: false,
  },
  {
    key: "ops.social_drafts_preview",
    label: "Social Media Drafts Preview Queue",
    description: "Enable drafts-only social post preview workflows in Admin (human approval required; never auto-publishes).",
    defaultEnabled: false,
    defaultRolloutMode: "off",
    publicReadable: false,
  },
  {
    key: "ops.telegram_dry_run_default",
    label: "Telegram Dry-Run Preview Guard",
    description: "Default Admin Telegram broadcast modal to dry-run mode before live @RecruitmentAlertch confirmation.",
    defaultEnabled: true,
    defaultRolloutMode: "staff_only",
    publicReadable: false,
    requiresSuperAdmin: true,
  },
];

const FLAGS_BY_KEY = new Map<string, FeatureFlagDefinition>(
  FEATURE_FLAGS_REGISTRY.map((d) => [d.key, d]),
);

export function getSettingDefinition(key: string): SettingDefinition | undefined {
  return SETTINGS_BY_KEY.get(String(key || "").trim());
}

export function getFeatureFlagDefinition(key: string): FeatureFlagDefinition | undefined {
  return FLAGS_BY_KEY.get(String(key || "").trim());
}

/**
 * Strictly validates and normalizes a setting value against its registry schema
 * and secret-leak guards.
 */
export function validateSettingValue(
  def: SettingDefinition,
  rawValue: unknown,
): { ok: true; value: SettingPrimitiveValue; canonicalJson: string } | { ok: false; code: string; error: string } {
  try {
    assertNoSecretInSettingInput(def.key, rawValue);
  } catch (err: unknown) {
    if (err instanceof SettingValidationError) {
      return { ok: false, code: err.code, error: err.message };
    }
    throw err;
  }

  let normalized: SettingPrimitiveValue;

  if (def.valueType === "boolean") {
    if (typeof rawValue !== "boolean") {
      return { ok: false, code: "INVALID_TYPE", error: `Setting '${def.key}' requires a boolean value.` };
    }
    normalized = rawValue;
  } else if (def.valueType === "integer") {
    if (typeof rawValue !== "number" || !Number.isInteger(rawValue)) {
      return { ok: false, code: "INVALID_TYPE", error: `Setting '${def.key}' requires an integer value.` };
    }
    if (def.min !== undefined && rawValue < def.min) {
      return { ok: false, code: "OUT_OF_RANGE", error: `Setting '${def.key}' must be at least ${def.min}.` };
    }
    if (def.max !== undefined && rawValue > def.max) {
      return { ok: false, code: "OUT_OF_RANGE", error: `Setting '${def.key}' must be at most ${def.max}.` };
    }
    normalized = rawValue;
  } else if (def.valueType === "string") {
    if (typeof rawValue !== "string") {
      return { ok: false, code: "INVALID_TYPE", error: `Setting '${def.key}' requires a string value.` };
    }
    const trimmed = rawValue.trim();
    if (hasControlChars(trimmed)) {
      return { ok: false, code: "INVALID_CHARS", error: `Setting '${def.key}' cannot contain control characters.` };
    }
    if (def.maxLength !== undefined && trimmed.length > def.maxLength) {
      return {
        ok: false,
        code: "TOO_LONG",
        error: `Setting '${def.key}' exceeds maximum length of ${def.maxLength} characters.`,
      };
    }
    normalized = trimmed;
  } else if (def.valueType === "enum") {
    if (typeof rawValue !== "string") {
      return { ok: false, code: "INVALID_TYPE", error: `Setting '${def.key}' requires an enum string value.` };
    }
    const trimmed = rawValue.trim();
    if (!def.allowedValues || !def.allowedValues.includes(trimmed)) {
      return {
        ok: false,
        code: "INVALID_ENUM",
        error: `Setting '${def.key}' must be one of: ${(def.allowedValues || []).join(", ")}.`,
      };
    }
    normalized = trimmed;
  } else {
    if (!Array.isArray(rawValue) || !rawValue.every((item) => typeof item === "string")) {
      return { ok: false, code: "INVALID_TYPE", error: `Setting '${def.key}' requires an array of strings.` };
    }
    if (def.maxItems !== undefined && rawValue.length > def.maxItems) {
      return {
        ok: false,
        code: "TOO_MANY_ITEMS",
        error: `Setting '${def.key}' allows at most ${def.maxItems} items.`,
      };
    }
    const cleaned = rawValue.map((s) => s.trim()).filter(Boolean);
    for (const s of cleaned) {
      if (hasControlChars(s)) {
        return { ok: false, code: "INVALID_CHARS", error: `Setting '${def.key}' items cannot contain control characters.` };
      }
      if (def.maxLength !== undefined && s.length > def.maxLength) {
        return {
          ok: false,
          code: "TOO_LONG",
          error: `Setting '${def.key}' item exceeds maximum length of ${def.maxLength} characters.`,
        };
      }
    }
    normalized = cleaned;
  }

  if (def.validate) {
    const custom = def.validate(normalized);
    if (!custom.ok) {
      return { ok: false, code: "CUSTOM_VALIDATION_FAILED", error: custom.error };
    }
  }

  return { ok: true, value: normalized, canonicalJson: JSON.stringify(normalized) };
}

export function validateFeatureFlagState(input: {
  enabled?: unknown;
  rolloutMode?: unknown;
}): { ok: true; enabled: boolean; rolloutMode: FeatureFlagRolloutMode } | { ok: false; error: string } {
  const hasEnabled = input.enabled !== undefined;
  const hasMode = input.rolloutMode !== undefined;
  if (!hasEnabled && !hasMode) {
    return { ok: false, error: "Provide 'enabled' and/or 'rollout_mode'." };
  }

  let mode: FeatureFlagRolloutMode | undefined;
  if (hasMode) {
    if (typeof input.rolloutMode !== "string" || !(VALID_ROLLOUT_MODES as readonly string[]).includes(input.rolloutMode)) {
      return { ok: false, error: `rollout_mode must be one of: ${VALID_ROLLOUT_MODES.join(", ")}.` };
    }
    mode = input.rolloutMode as FeatureFlagRolloutMode;
  }

  let enabled: boolean;
  if (hasEnabled) {
    if (typeof input.enabled !== "boolean") {
      return { ok: false, error: "'enabled' must be a boolean." };
    }
    enabled = input.enabled;
  } else {
    enabled = mode !== "off";
  }

  if (!mode) {
    mode = enabled ? "all" : "off";
  }

  if (!enabled && mode !== "off") {
    return { ok: false, error: "Disabled feature flags must use rollout_mode 'off'." };
  }
  if (enabled && mode === "off") {
    return { ok: false, error: "Enabled feature flags must use rollout_mode 'staff_only' or 'all'." };
  }

  return { ok: true, enabled, rolloutMode: mode };
}

export function evaluateFeatureFlag(
  flag: Pick<FeatureFlagRecord, "enabled" | "rolloutMode">,
  context: { isStaff: boolean },
): boolean {
  if (!flag.enabled || flag.rolloutMode === "off") return false;
  if (flag.rolloutMode === "staff_only") return Boolean(context.isStaff);
  return flag.rolloutMode === "all";
}

function safeParseValueJson(def: SettingDefinition, rawJson: string): SettingPrimitiveValue {
  try {
    const parsed: unknown = JSON.parse(rawJson);
    const checked = validateSettingValue(def, parsed);
    return checked.ok ? checked.value : def.defaultValue;
  } catch {
    return def.defaultValue;
  }
}

function normalizeReason(reason: unknown): string {
  const s = String(reason ?? "").trim();
  if (hasControlChars(s)) {
    throw new SettingValidationError("Change reason cannot contain control characters.", "INVALID_REASON", 400);
  }
  if (s.length > 300) {
    throw new SettingValidationError("Change reason must be 300 characters or fewer.", "REASON_TOO_LONG", 400);
  }
  const secretHit = detectSecretInText(s);
  if (secretHit) {
    throw new SettingValidationError(
      `Change reason appears to contain a secret (${secretHit}). Never paste credentials into operational notes.`,
      "SECRET_VALUE_FORBIDDEN",
      400,
    );
  }
  return s;
}

// ─── Transactional Settings & Feature Flags Store ────────────────────────────

export class SettingsFlagsStore {
  private readonly dbClient: DbLike;
  private schemaReadyPromise: Promise<void> | null = null;
  private publicSiteConfigCache: {
    value: { settings: Record<string, SettingPrimitiveValue>; flags: Record<string, boolean> };
    expiresAt: number;
  } | null = null;
  private publicSiteConfigInFlight: Promise<{
    settings: Record<string, SettingPrimitiveValue>;
    flags: Record<string, boolean>;
  }> | null = null;
  private publicConfigEpoch = 0;
  private static readonly PUBLIC_CONFIG_TTL_MS = 30_000;

  constructor(dbClient: DbLike) {
    this.dbClient = dbClient;
  }

  public invalidatePublicSiteConfigCache(): void {
    this.publicConfigEpoch += 1;
    this.publicSiteConfigCache = null;
    this.publicSiteConfigInFlight = null;
  }

  public async ensureSchema(): Promise<void> {
    if (!this.schemaReadyPromise) {
      this.schemaReadyPromise = reconcileAdditiveSchemaColumns(this.dbClient as Pick<Client, "execute">)
        .then(() => undefined)
        .catch((err) => {
          this.schemaReadyPromise = null;
          throw err;
        });
    }
    return this.schemaReadyPromise;
  }

  private mapSettingRow(
    def: SettingDefinition,
    row?: Record<string, unknown>,
  ): SettingRecord {
    const value = row && typeof row.value_json === "string"
      ? safeParseValueJson(def, row.value_json)
      : def.defaultValue;
    return {
      key: def.key,
      label: def.label,
      category: def.category,
      description: def.description,
      valueType: def.valueType,
      value,
      defaultValue: def.defaultValue,
      isDefault: !row,
      publicReadable: def.publicReadable,
      requiresSuperAdmin: Boolean(def.requiresSuperAdmin),
      constraints: {
        ...(def.min !== undefined ? { min: def.min } : {}),
        ...(def.max !== undefined ? { max: def.max } : {}),
        ...(def.maxLength !== undefined ? { maxLength: def.maxLength } : {}),
        ...(def.maxItems !== undefined ? { maxItems: def.maxItems } : {}),
        ...(def.allowedValues !== undefined ? { allowedValues: def.allowedValues } : {}),
      },
      version: row ? Number(row.version || 1) : 0,
      updatedBy: row && row.updated_by ? String(row.updated_by) : null,
      updateReason: row && row.update_reason ? String(row.update_reason) : null,
      updatedAt: row && row.updated_at ? String(row.updated_at) : null,
    };
  }

  private mapFlagRow(
    def: FeatureFlagDefinition,
    row?: Record<string, unknown>,
  ): FeatureFlagRecord {
    const enabled = row ? Number(row.enabled) === 1 : def.defaultEnabled;
    const rawMode = row && typeof row.rollout_mode === "string" ? row.rollout_mode : def.defaultRolloutMode;
    const rolloutMode: FeatureFlagRolloutMode = (VALID_ROLLOUT_MODES as readonly string[]).includes(rawMode)
      ? (rawMode as FeatureFlagRolloutMode)
      : def.defaultRolloutMode;

    return {
      key: def.key,
      label: def.label,
      description: def.description,
      enabled: rolloutMode === "off" ? false : enabled,
      rolloutMode: enabled ? (rolloutMode === "off" ? "all" : rolloutMode) : "off",
      defaultEnabled: def.defaultEnabled,
      defaultRolloutMode: def.defaultRolloutMode,
      isDefault: !row,
      publicReadable: def.publicReadable,
      requiresSuperAdmin: Boolean(def.requiresSuperAdmin),
      version: row ? Number(row.version || 1) : 0,
      updatedBy: row && row.updated_by ? String(row.updated_by) : null,
      updateReason: row && row.update_reason ? String(row.update_reason) : null,
      updatedAt: row && row.updated_at ? String(row.updated_at) : null,
    };
  }

  public async listSettings(category?: SettingCategory): Promise<SettingRecord[]> {
    await this.ensureSchema();
    const res = await this.dbClient.execute("SELECT * FROM app_settings");
    const byKey = new Map<string, Record<string, unknown>>();
    for (const r of res.rows as Array<Record<string, unknown>>) {
      if (r.setting_key) byKey.set(String(r.setting_key), r);
    }
    return SETTINGS_REGISTRY
      .filter((def) => !category || def.category === category)
      .map((def) => this.mapSettingRow(def, byKey.get(def.key)));
  }

  public async getSetting(key: string, q: Queryable = this.dbClient): Promise<SettingRecord> {
    if (q === this.dbClient) await this.ensureSchema();
    const def = getSettingDefinition(key);
    if (!def) {
      assertNoSecretInSettingInput(key, null);
      throw new SettingValidationError(`Unknown setting key '${key}'.`, "UNKNOWN_SETTING_KEY", 404);
    }
    const res = await q.execute({
      sql: "SELECT * FROM app_settings WHERE setting_key = ? LIMIT 1",
      args: [def.key],
    });
    return this.mapSettingRow(def, res.rows[0] as Record<string, unknown> | undefined);
  }

  public async getSettingHistory(key: string, limit = 50): Promise<SettingVersionRecord[]> {
    await this.ensureSchema();
    const def = getSettingDefinition(key);
    if (!def) {
      assertNoSecretInSettingInput(key, null);
      throw new SettingValidationError(`Unknown setting key '${key}'.`, "UNKNOWN_SETTING_KEY", 404);
    }
    const safeLimit = Math.max(1, Math.min(200, Math.floor(limit)));
    const res = await this.dbClient.execute({
      sql: "SELECT * FROM app_setting_versions WHERE setting_key = ? ORDER BY version DESC LIMIT ?",
      args: [def.key, safeLimit],
    });
    return (res.rows as Array<Record<string, unknown>>).map((r) => ({
      id: Number(r.id),
      settingKey: String(r.setting_key),
      version: Number(r.version),
      valueType: def.valueType,
      value: safeParseValueJson(def, String(r.value_json || "")),
      previousValue:
        r.previous_value_json !== null && r.previous_value_json !== undefined
          ? safeParseValueJson(def, String(r.previous_value_json))
          : null,
      changedBy: String(r.changed_by || "admin"),
      reason: String(r.reason || ""),
      createdAt: String(r.created_at || ""),
    }));
  }

  public async updateSetting(params: {
    key: string;
    value: unknown;
    actor: string;
    actorRole: AdminRole;
    reason?: string;
    expectedVersion?: number;
  }): Promise<{ setting: SettingRecord; previousValue: SettingPrimitiveValue; changed: boolean }> {
    await this.ensureSchema();
    const cleanKey = String(params.key || "").trim();
    assertNoSecretInSettingInput(cleanKey, params.value);

    const def = getSettingDefinition(cleanKey);
    if (!def) {
      throw new SettingValidationError(`Unknown setting key '${cleanKey}'.`, "UNKNOWN_SETTING_KEY", 400);
    }
    if (def.requiresSuperAdmin && params.actorRole !== "super_admin") {
      throw new SettingPermissionError(
        `Setting '${def.key}' can only be modified by a Super Admin.`,
      );
    }

    const validated = validateSettingValue(def, params.value);
    if (!validated.ok) {
      throw new SettingValidationError(validated.error, validated.code, 400);
    }
    const cleanReason = normalizeReason(params.reason);
    const actor = String(params.actor || "admin").trim() || "admin";
    const now = nowIso();

    const tx = await this.dbClient.transaction("write");
    try {
      const currentRes = await tx.execute({
        sql: "SELECT * FROM app_settings WHERE setting_key = ? LIMIT 1",
        args: [def.key],
      });
      const currentRow = currentRes.rows[0] as Record<string, unknown> | undefined;
      const currentVersion = currentRow ? Number(currentRow.version || 1) : 0;
      const previousJson = currentRow
        ? String(currentRow.value_json)
        : JSON.stringify(def.defaultValue);
      const previousValue = safeParseValueJson(def, previousJson);

      if (
        params.expectedVersion !== undefined &&
        Number.isInteger(params.expectedVersion) &&
        params.expectedVersion !== currentVersion
      ) {
        await tx.rollback();
        throw new SettingVersionConflictError(
          `Setting '${def.key}' was updated by another administrator (expected version ${params.expectedVersion}, current version ${currentVersion}). Reload and retry.`,
          currentVersion,
        );
      }

      if (currentRow && previousJson === validated.canonicalJson) {
        await tx.commit();
        return {
          setting: this.mapSettingRow(def, currentRow),
          previousValue,
          changed: false,
        };
      }

      const nextVersion = currentVersion + 1;
      await tx.execute({
        sql: `INSERT INTO app_settings (
                setting_key, category, value_type, value_json, version,
                updated_by, update_reason, created_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(setting_key) DO UPDATE SET
                value_type = excluded.value_type,
                value_json = excluded.value_json,
                version = excluded.version,
                updated_by = excluded.updated_by,
                update_reason = excluded.update_reason,
                updated_at = excluded.updated_at`,
        args: [
          def.key,
          def.category,
          def.valueType,
          validated.canonicalJson,
          nextVersion,
          actor,
          cleanReason,
          now,
          now,
        ],
      });

      await tx.execute({
        sql: `INSERT INTO app_setting_versions (
                setting_key, version, value_type, value_json, previous_value_json,
                changed_by, reason, created_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          def.key,
          nextVersion,
          def.valueType,
          validated.canonicalJson,
          previousJson,
          actor,
          cleanReason,
          now,
        ],
      });

      const saved = await this.getSetting(def.key, tx);
      await tx.commit();
      this.invalidatePublicSiteConfigCache();
      return { setting: saved, previousValue, changed: true };
    } catch (err) {
      await tx.rollback().catch(() => {});
      throw err;
    }
  }

  public async rollbackSetting(params: {
    key: string;
    targetVersion: number;
    actor: string;
    actorRole: AdminRole;
    reason?: string;
    expectedVersion?: number;
  }): Promise<{ setting: SettingRecord; previousValue: SettingPrimitiveValue; rolledBackFromVersion: number }> {
    await this.ensureSchema();
    const cleanKey = String(params.key || "").trim();
    assertNoSecretInSettingInput(cleanKey, null);
    const def = getSettingDefinition(cleanKey);
    if (!def) {
      throw new SettingValidationError(`Unknown setting key '${cleanKey}'.`, "UNKNOWN_SETTING_KEY", 404);
    }
    if (def.requiresSuperAdmin && params.actorRole !== "super_admin") {
      throw new SettingPermissionError(
        `Setting '${def.key}' can only be rolled back by a Super Admin.`,
      );
    }
    if (!Number.isInteger(params.targetVersion) || params.targetVersion < 1) {
      throw new SettingValidationError("target_version must be a positive integer.", "INVALID_VERSION", 400);
    }

    const cleanReason = normalizeReason(params.reason || `Rollback to version ${params.targetVersion}`);
    const actor = String(params.actor || "admin").trim() || "admin";
    const now = nowIso();

    const tx = await this.dbClient.transaction("write");
    try {
      const targetRes = await tx.execute({
        sql: "SELECT * FROM app_setting_versions WHERE setting_key = ? AND version = ? LIMIT 1",
        args: [def.key, params.targetVersion],
      });
      const targetRow = targetRes.rows[0] as Record<string, unknown> | undefined;
      if (!targetRow) {
        await tx.rollback();
        throw new SettingValidationError(
          `Version ${params.targetVersion} was not found for setting '${def.key}'.`,
          "VERSION_NOT_FOUND",
          404,
        );
      }

      let historicalParsed: unknown;
      try {
        historicalParsed = JSON.parse(String(targetRow.value_json || ""));
      } catch {
        await tx.rollback();
        throw new SettingValidationError("Historical setting payload is corrupt and cannot be restored.", "CORRUPT_HISTORY", 400);
      }

      // Re-validate historical value against CURRENT schema & secret guards before restoring
      const revalidated = validateSettingValue(def, historicalParsed);
      if (!revalidated.ok) {
        await tx.rollback();
        throw new SettingValidationError(
          `Historical version ${params.targetVersion} fails current validation: ${revalidated.error}`,
          revalidated.code,
          400,
        );
      }

      const currentRes = await tx.execute({
        sql: "SELECT * FROM app_settings WHERE setting_key = ? LIMIT 1",
        args: [def.key],
      });
      const currentRow = currentRes.rows[0] as Record<string, unknown> | undefined;
      const currentVersion = currentRow ? Number(currentRow.version || 1) : 0;
      const previousJson = currentRow ? String(currentRow.value_json) : JSON.stringify(def.defaultValue);
      const previousValue = safeParseValueJson(def, previousJson);

      if (
        params.expectedVersion !== undefined &&
        Number.isInteger(params.expectedVersion) &&
        params.expectedVersion !== currentVersion
      ) {
        await tx.rollback();
        throw new SettingVersionConflictError(
          `Setting '${def.key}' changed concurrently (expected version ${params.expectedVersion}, current version ${currentVersion}).`,
          currentVersion,
        );
      }

      const nextVersion = currentVersion + 1;
      await tx.execute({
        sql: `INSERT INTO app_settings (
                setting_key, category, value_type, value_json, version,
                updated_by, update_reason, created_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(setting_key) DO UPDATE SET
                value_type = excluded.value_type,
                value_json = excluded.value_json,
                version = excluded.version,
                updated_by = excluded.updated_by,
                update_reason = excluded.update_reason,
                updated_at = excluded.updated_at`,
        args: [
          def.key,
          def.category,
          def.valueType,
          revalidated.canonicalJson,
          nextVersion,
          actor,
          cleanReason,
          now,
          now,
        ],
      });

      await tx.execute({
        sql: `INSERT INTO app_setting_versions (
                setting_key, version, value_type, value_json, previous_value_json,
                changed_by, reason, created_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          def.key,
          nextVersion,
          def.valueType,
          revalidated.canonicalJson,
          previousJson,
          actor,
          cleanReason,
          now,
        ],
      });

      const saved = await this.getSetting(def.key, tx);
      await tx.commit();
      this.invalidatePublicSiteConfigCache();
      return { setting: saved, previousValue, rolledBackFromVersion: params.targetVersion };
    } catch (err) {
      await tx.rollback().catch(() => {});
      throw err;
    }
  }

  public async listFeatureFlags(): Promise<FeatureFlagRecord[]> {
    await this.ensureSchema();
    const res = await this.dbClient.execute("SELECT * FROM feature_flags");
    const byKey = new Map<string, Record<string, unknown>>();
    for (const r of res.rows as Array<Record<string, unknown>>) {
      if (r.flag_key) byKey.set(String(r.flag_key), r);
    }
    return FEATURE_FLAGS_REGISTRY.map((def) => this.mapFlagRow(def, byKey.get(def.key)));
  }

  public async getFeatureFlag(key: string, q: Queryable = this.dbClient): Promise<FeatureFlagRecord> {
    if (q === this.dbClient) await this.ensureSchema();
    const def = getFeatureFlagDefinition(key);
    if (!def) {
      assertNoSecretInSettingInput(key, null);
      throw new SettingValidationError(`Unknown feature flag '${key}'.`, "UNKNOWN_FLAG_KEY", 404);
    }
    const res = await q.execute({
      sql: "SELECT * FROM feature_flags WHERE flag_key = ? LIMIT 1",
      args: [def.key],
    });
    return this.mapFlagRow(def, res.rows[0] as Record<string, unknown> | undefined);
  }

  public async getFeatureFlagHistory(key: string, limit = 50): Promise<FeatureFlagVersionRecord[]> {
    await this.ensureSchema();
    const def = getFeatureFlagDefinition(key);
    if (!def) {
      assertNoSecretInSettingInput(key, null);
      throw new SettingValidationError(`Unknown feature flag '${key}'.`, "UNKNOWN_FLAG_KEY", 404);
    }
    const safeLimit = Math.max(1, Math.min(200, Math.floor(limit)));
    const res = await this.dbClient.execute({
      sql: "SELECT * FROM feature_flag_versions WHERE flag_key = ? ORDER BY version DESC LIMIT ?",
      args: [def.key, safeLimit],
    });
    return (res.rows as Array<Record<string, unknown>>).map((r) => ({
      id: Number(r.id),
      flagKey: String(r.flag_key),
      version: Number(r.version),
      enabled: Number(r.enabled) === 1,
      rolloutMode: String(r.rollout_mode) as FeatureFlagRolloutMode,
      previousEnabled:
        r.previous_enabled === null || r.previous_enabled === undefined
          ? null
          : Number(r.previous_enabled) === 1,
      previousRolloutMode:
        r.previous_rollout_mode === null || r.previous_rollout_mode === undefined
          ? null
          : (String(r.previous_rollout_mode) as FeatureFlagRolloutMode),
      changedBy: String(r.changed_by || "admin"),
      reason: String(r.reason || ""),
      createdAt: String(r.created_at || ""),
    }));
  }

  public async updateFeatureFlag(params: {
    key: string;
    enabled?: unknown;
    rolloutMode?: unknown;
    actor: string;
    actorRole: AdminRole;
    reason?: string;
    expectedVersion?: number;
  }): Promise<{ flag: FeatureFlagRecord; changed: boolean }> {
    await this.ensureSchema();
    const cleanKey = String(params.key || "").trim();
    assertNoSecretInSettingInput(cleanKey, null);

    const def = getFeatureFlagDefinition(cleanKey);
    if (!def) {
      throw new SettingValidationError(`Unknown feature flag '${cleanKey}'.`, "UNKNOWN_FLAG_KEY", 400);
    }
    if (def.requiresSuperAdmin && params.actorRole !== "super_admin") {
      throw new SettingPermissionError(
        `Feature flag '${def.key}' can only be modified by a Super Admin.`,
      );
    }

    const validated = validateFeatureFlagState({
      enabled: params.enabled,
      rolloutMode: params.rolloutMode,
    });
    if (!validated.ok) {
      throw new SettingValidationError(validated.error, "INVALID_FLAG_STATE", 400);
    }

    const cleanReason = normalizeReason(params.reason);
    const actor = String(params.actor || "admin").trim() || "admin";
    const now = nowIso();

    const tx = await this.dbClient.transaction("write");
    try {
      const currentRes = await tx.execute({
        sql: "SELECT * FROM feature_flags WHERE flag_key = ? LIMIT 1",
        args: [def.key],
      });
      const currentRow = currentRes.rows[0] as Record<string, unknown> | undefined;
      const currentVersion = currentRow ? Number(currentRow.version || 1) : 0;
      const prevEnabled = currentRow ? Number(currentRow.enabled) === 1 : def.defaultEnabled;
      const prevMode: FeatureFlagRolloutMode = currentRow
        ? (String(currentRow.rollout_mode) as FeatureFlagRolloutMode)
        : def.defaultRolloutMode;

      if (
        params.expectedVersion !== undefined &&
        Number.isInteger(params.expectedVersion) &&
        params.expectedVersion !== currentVersion
      ) {
        await tx.rollback();
        throw new SettingVersionConflictError(
          `Feature flag '${def.key}' was updated concurrently (expected version ${params.expectedVersion}, current version ${currentVersion}).`,
          currentVersion,
        );
      }

      if (currentRow && prevEnabled === validated.enabled && prevMode === validated.rolloutMode) {
        await tx.commit();
        return { flag: this.mapFlagRow(def, currentRow), changed: false };
      }

      const nextVersion = currentVersion + 1;
      await tx.execute({
        sql: `INSERT INTO feature_flags (
                flag_key, enabled, rollout_mode, description, version,
                updated_by, update_reason, created_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(flag_key) DO UPDATE SET
                enabled = excluded.enabled,
                rollout_mode = excluded.rollout_mode,
                version = excluded.version,
                updated_by = excluded.updated_by,
                update_reason = excluded.update_reason,
                updated_at = excluded.updated_at`,
        args: [
          def.key,
          validated.enabled ? 1 : 0,
          validated.rolloutMode,
          def.description,
          nextVersion,
          actor,
          cleanReason,
          now,
          now,
        ],
      });

      await tx.execute({
        sql: `INSERT INTO feature_flag_versions (
                flag_key, version, enabled, rollout_mode,
                previous_enabled, previous_rollout_mode, changed_by, reason, created_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          def.key,
          nextVersion,
          validated.enabled ? 1 : 0,
          validated.rolloutMode,
          prevEnabled ? 1 : 0,
          prevMode,
          actor,
          cleanReason,
          now,
        ],
      });

      const saved = await this.getFeatureFlag(def.key, tx);
      await tx.commit();
      this.invalidatePublicSiteConfigCache();
      return { flag: saved, changed: true };
    } catch (err) {
      await tx.rollback().catch(() => {});
      throw err;
    }
  }

  public async rollbackFeatureFlag(params: {
    key: string;
    targetVersion: number;
    actor: string;
    actorRole: AdminRole;
    reason?: string;
    expectedVersion?: number;
  }): Promise<{ flag: FeatureFlagRecord; rolledBackFromVersion: number }> {
    await this.ensureSchema();
    const cleanKey = String(params.key || "").trim();
    assertNoSecretInSettingInput(cleanKey, null);

    const def = getFeatureFlagDefinition(cleanKey);
    if (!def) {
      throw new SettingValidationError(`Unknown feature flag '${cleanKey}'.`, "UNKNOWN_FLAG_KEY", 404);
    }
    if (def.requiresSuperAdmin && params.actorRole !== "super_admin") {
      throw new SettingPermissionError(
        `Feature flag '${def.key}' can only be rolled back by a Super Admin.`,
      );
    }
    if (!Number.isInteger(params.targetVersion) || params.targetVersion < 1) {
      throw new SettingValidationError("target_version must be a positive integer.", "INVALID_VERSION", 400);
    }

    const cleanReason = normalizeReason(params.reason || `Rollback to version ${params.targetVersion}`);
    const actor = String(params.actor || "admin").trim() || "admin";
    const now = nowIso();

    const tx = await this.dbClient.transaction("write");
    try {
      const targetRes = await tx.execute({
        sql: "SELECT * FROM feature_flag_versions WHERE flag_key = ? AND version = ? LIMIT 1",
        args: [def.key, params.targetVersion],
      });
      const targetRow = targetRes.rows[0] as Record<string, unknown> | undefined;
      if (!targetRow) {
        await tx.rollback();
        throw new SettingValidationError(
          `Version ${params.targetVersion} was not found for feature flag '${def.key}'.`,
          "VERSION_NOT_FOUND",
          404,
        );
      }

      const revalidated = validateFeatureFlagState({
        enabled: Number(targetRow.enabled) === 1,
        rolloutMode: String(targetRow.rollout_mode),
      });
      if (!revalidated.ok) {
        await tx.rollback();
        throw new SettingValidationError(
          `Historical flag version ${params.targetVersion} fails current validation: ${revalidated.error}`,
          "INVALID_FLAG_STATE",
          400,
        );
      }

      const currentRes = await tx.execute({
        sql: "SELECT * FROM feature_flags WHERE flag_key = ? LIMIT 1",
        args: [def.key],
      });
      const currentRow = currentRes.rows[0] as Record<string, unknown> | undefined;
      const currentVersion = currentRow ? Number(currentRow.version || 1) : 0;
      const prevEnabled = currentRow ? Number(currentRow.enabled) === 1 : def.defaultEnabled;
      const prevMode: FeatureFlagRolloutMode = currentRow
        ? (String(currentRow.rollout_mode) as FeatureFlagRolloutMode)
        : def.defaultRolloutMode;

      if (
        params.expectedVersion !== undefined &&
        Number.isInteger(params.expectedVersion) &&
        params.expectedVersion !== currentVersion
      ) {
        await tx.rollback();
        throw new SettingVersionConflictError(
          `Feature flag '${def.key}' changed concurrently (expected version ${params.expectedVersion}, current version ${currentVersion}).`,
          currentVersion,
        );
      }

      const nextVersion = currentVersion + 1;
      await tx.execute({
        sql: `INSERT INTO feature_flags (
                flag_key, enabled, rollout_mode, description, version,
                updated_by, update_reason, created_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(flag_key) DO UPDATE SET
                enabled = excluded.enabled,
                rollout_mode = excluded.rollout_mode,
                version = excluded.version,
                updated_by = excluded.updated_by,
                update_reason = excluded.update_reason,
                updated_at = excluded.updated_at`,
        args: [
          def.key,
          revalidated.enabled ? 1 : 0,
          revalidated.rolloutMode,
          def.description,
          nextVersion,
          actor,
          cleanReason,
          now,
          now,
        ],
      });

      await tx.execute({
        sql: `INSERT INTO feature_flag_versions (
                flag_key, version, enabled, rollout_mode,
                previous_enabled, previous_rollout_mode, changed_by, reason, created_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          def.key,
          nextVersion,
          revalidated.enabled ? 1 : 0,
          revalidated.rolloutMode,
          prevEnabled ? 1 : 0,
          prevMode,
          actor,
          cleanReason,
          now,
        ],
      });

      const saved = await this.getFeatureFlag(def.key, tx);
      await tx.commit();
      this.invalidatePublicSiteConfigCache();
      return { flag: saved, rolledBackFromVersion: params.targetVersion };
    } catch (err) {
      await tx.rollback().catch(() => {});
      throw err;
    }
  }

  /**
   * Returns strictly allowlisted public-readable settings and evaluated public feature flags.
   * Never exposes internal operational settings, staff-only flags to anonymous callers,
   * integration status, or secrets.
   */
  public async getPublicSiteConfig(context: { isStaff: boolean }): Promise<{
    settings: Record<string, SettingPrimitiveValue>;
    flags: Record<string, boolean>;
  }> {
    if (!context.isStaff) {
      const now = Date.now();
      if (this.publicSiteConfigCache && this.publicSiteConfigCache.expiresAt > now) {
        return this.publicSiteConfigCache.value;
      }
      if (this.publicSiteConfigInFlight) {
        return this.publicSiteConfigInFlight;
      }

      const startEpoch = this.publicConfigEpoch;
      let loadPromise!: Promise<{
        settings: Record<string, SettingPrimitiveValue>;
        flags: Record<string, boolean>;
      }>;
      loadPromise = (async () => {
        try {
          const [allSettings, allFlags] = await Promise.all([
            this.listSettings(),
            this.listFeatureFlags(),
          ]);

          const settings: Record<string, SettingPrimitiveValue> = {};
          for (const s of allSettings) {
            if (s.publicReadable) {
              settings[s.key] = s.value;
            }
          }

          const flags: Record<string, boolean> = {};
          for (const f of allFlags) {
            if (f.publicReadable) {
              flags[f.key] = evaluateFeatureFlag(f, { isStaff: false });
            }
          }

          const value = { settings, flags };
          if (this.publicConfigEpoch === startEpoch) {
            this.publicSiteConfigCache = {
              value,
              expiresAt: Date.now() + SettingsFlagsStore.PUBLIC_CONFIG_TTL_MS,
            };
          }
          return value;
        } finally {
          if (this.publicSiteConfigInFlight === loadPromise) {
            this.publicSiteConfigInFlight = null;
          }
        }
      })();

      this.publicSiteConfigInFlight = loadPromise;
      return loadPromise;
    }

    const [allSettings, allFlags] = await Promise.all([
      this.listSettings(),
      this.listFeatureFlags(),
    ]);

    const settings: Record<string, SettingPrimitiveValue> = {};
    for (const s of allSettings) {
      if (s.publicReadable) {
        settings[s.key] = s.value;
      }
    }

    const flags: Record<string, boolean> = {};
    for (const f of allFlags) {
      if (f.publicReadable || context.isStaff) {
        flags[f.key] = evaluateFeatureFlag(f, context);
      }
    }

    return { settings, flags };
  }

  /**
   * Read-only configuration posture of external integrations & security environment variables.
   * Strictly boolean / status metadata — NEVER exposes any secret value, prefix, or length.
   */
  public async getIntegrationStatus(
    env: Record<string, string | undefined> = process.env,
  ): Promise<IntegrationStatusItem[]> {
    await this.ensureSchema();

    const safeMaxTimestamp = async (sql: string): Promise<string | null> => {
      try {
        const res: ResultSet = await this.dbClient.execute(sql as InStatement);
        const val = (res.rows[0] as Record<string, unknown> | undefined)?.ts;
        return val ? String(val) : null;
      } catch {
        return null;
      }
    };

    const [lastEmailSentAt, lastPortalSnapshotAt] = await Promise.all([
      safeMaxTimestamp("SELECT MAX(sent_at) AS ts FROM email_deliveries WHERE status = 'sent'"),
      safeMaxTimestamp("SELECT MAX(created_at) AS ts FROM snapshots WHERE status_code = 200"),
    ]);

    const tursoUrlSet = Boolean(String(env.TURSO_DATABASE_URL || "").trim());
    const tursoTokenSet = Boolean(String(env.TURSO_AUTH_TOKEN || "").trim());
    const tursoIsRemote = String(env.TURSO_DATABASE_URL || "").trim().startsWith("libsql://");
    const tursoConfigured = tursoUrlSet && (!tursoIsRemote || tursoTokenSet);

    const jwtCheck = validateJwtSecret(env.JWT_SECRET);
    const mfaKeySet = String(env.MFA_ENCRYPTION_KEY || "").trim().length >= 32;
    const resendSet = Boolean(String(env.RESEND_API_KEY || "").trim());
    const telegramTokenSet = Boolean(String(env.TELEGRAM_BOT_TOKEN || "").trim());
    const telegramChannelSet = Boolean(String(env.TELEGRAM_CHANNEL_ID || "").trim());
    const vapidConfigured =
      Boolean(String(env.VAPID_PUBLIC_KEY || env.VITE_VAPID_PUBLIC_KEY || "").trim()) &&
      Boolean(String(env.VAPID_PRIVATE_KEY || "").trim());
    const googleEnvId = String(env.GOOGLE_CLIENT_ID || "").trim();
    const googleViteId = String(env.VITE_GOOGLE_CLIENT_ID || "").trim();
    const ga4Configured = Boolean(
      String(env.NEXT_PUBLIC_GA_MEASUREMENT_ID || env.VITE_GA_MEASUREMENT_ID || "").trim(),
    );

    return [
      {
        id: "turso_database",
        name: "Primary Database & Media Storage",
        provider: "Turso / libSQL",
        configured: tursoConfigured,
        status: tursoConfigured ? "configured" : "warning",
        detail: tursoConfigured
          ? "Database connection configured via environment variables. MediaStorageAdapter backed by Turso."
          : "Database environment configuration incomplete.",
        envVarsChecked: ["TURSO_DATABASE_URL", "TURSO_AUTH_TOKEN"],
        lastSuccessfulCheckAt: lastPortalSnapshotAt,
        secretsStoredInDatabase: false,
      },
      {
        id: "jwt_auth",
        name: "Session Signing Secret",
        provider: "Environment Secret",
        configured: jwtCheck.ok,
        status: jwtCheck.ok ? "configured" : "warning",
        detail: jwtCheck.ok
          ? "Strong session signing secret present in environment."
          : "Missing or weak JWT_SECRET in environment.",
        envVarsChecked: ["JWT_SECRET"],
        lastSuccessfulCheckAt: null,
        secretsStoredInDatabase: false,
      },
      {
        id: "mfa_encryption",
        name: "Staff MFA Encryption Key",
        provider: "Environment Secret",
        configured: mfaKeySet,
        status: mfaKeySet ? "configured" : "warning",
        detail: mfaKeySet
          ? "Dedicated MFA encryption key (32+ chars) configured independently in environment."
          : "Dedicated MFA_ENCRYPTION_KEY not set or under 32 chars, so MFA secrets are encrypted with a JWT_SECRET-derived key in every environment. Set MFA_ENCRYPTION_KEY (32+ chars) in Vercel Production before enrolling staff MFA; changing it after enrolment makes existing MFA secrets undecryptable.",
        envVarsChecked: ["MFA_ENCRYPTION_KEY"],
        lastSuccessfulCheckAt: null,
        secretsStoredInDatabase: false,
      },
      {
        id: "resend_email",
        name: "Transactional & Job Alert Email",
        provider: "Resend",
        configured: resendSet,
        status: resendSet ? "configured" : "not_configured",
        detail: resendSet
          ? "Resend API key configured in environment."
          : "RESEND_API_KEY is not configured in this environment.",
        envVarsChecked: ["RESEND_API_KEY"],
        lastSuccessfulCheckAt: lastEmailSentAt,
        secretsStoredInDatabase: false,
      },
      {
        id: "telegram_bot",
        name: "Telegram Broadcast (@RecruitmentAlertch)",
        provider: "Telegram Bot API",
        configured: telegramTokenSet && telegramChannelSet,
        status: telegramTokenSet && telegramChannelSet ? "configured" : "not_configured",
        detail:
          telegramTokenSet && telegramChannelSet
            ? "Telegram bot token and channel configured in environment. Human confirmation required for broadcasts."
            : "Telegram bot token or channel ID is not configured in this environment.",
        envVarsChecked: ["TELEGRAM_BOT_TOKEN", "TELEGRAM_CHANNEL_ID"],
        lastSuccessfulCheckAt: null,
        secretsStoredInDatabase: false,
      },
      {
        id: "web_push_vapid",
        name: "Browser Web Push Notifications",
        provider: "VAPID Web Push",
        configured: vapidConfigured,
        status: vapidConfigured ? "configured" : "not_configured",
        detail: vapidConfigured
          ? "VAPID public/private key pair configured in environment."
          : "VAPID keys not configured in this environment.",
        envVarsChecked: ["VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY"],
        lastSuccessfulCheckAt: null,
        secretsStoredInDatabase: false,
      },
      {
        id: "google_signin",
        name: "Public Google Sign-In",
        provider: "Google Identity",
        configured: true,
        status:
          googleEnvId && googleViteId
            ? googleEnvId === googleViteId
              ? "configured"
              : "warning"
            : "warning",
        detail:
          googleEnvId && googleViteId
            ? googleEnvId === googleViteId
              ? "Google OAuth client ID set in environment; server and frontend values match. Redeploy after changing VITE_GOOGLE_CLIENT_ID."
              : "GOOGLE_CLIENT_ID and VITE_GOOGLE_CLIENT_ID differ, so Google sign-in will fail the audience check until they are set to the same value and redeployed."
            : "GOOGLE_CLIENT_ID and VITE_GOOGLE_CLIENT_ID are not both set in this environment, so the built-in fallback client ID in the frontend and backend is active and Continue with Google can still work. Set both to the same value in Vercel Production to make this explicit and rotatable, then redeploy.",
        envVarsChecked: ["GOOGLE_CLIENT_ID", "VITE_GOOGLE_CLIENT_ID"],
        lastSuccessfulCheckAt: null,
        secretsStoredInDatabase: false,
      },
      {
        id: "ga4_analytics",
        name: "Google Analytics 4 (Separate from First-Party)",
        provider: "GA4",
        configured: ga4Configured,
        status: ga4Configured ? "configured" : "not_configured",
        detail: ga4Configured
          ? "GA4 measurement ID configured. Reported separately from first-party database analytics."
          : "GA4 measurement ID not configured in this environment.",
        envVarsChecked: ["NEXT_PUBLIC_GA_MEASUREMENT_ID"],
        lastSuccessfulCheckAt: null,
        secretsStoredInDatabase: false,
      },
    ];
  }
}
