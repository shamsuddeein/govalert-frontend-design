import crypto from "node:crypto";
import zlib from "node:zlib";
import type { Client, InValue } from "@libsql/client";
import type { MediaAssetSummary, MediaStoredAsset, TursoMediaStorageAdapter } from "./media-storage";
import { buildMediaUrl, validateMediaUpload } from "./media-storage";

export const SITE_ORIGIN = "https://www.recruitmentalert.com.ng";
export const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow";

export const DEFAULT_ROBOTS_TXT = `User-agent: *
Allow: /api/v1/media/
Allow: /
Disallow: /api/
Disallow: /admin/
Disallow: /dashboard/

# ChatGPT search discovery (OpenAI)
User-agent: OAI-SearchBot
Allow: /api/v1/media/
Allow: /
Disallow: /api/
Disallow: /admin/
Disallow: /dashboard/

# User-initiated ChatGPT browsing
User-agent: ChatGPT-User
Allow: /api/v1/media/
Allow: /
Disallow: /api/
Disallow: /admin/
Disallow: /dashboard/

# Bing / Copilot discovery
User-agent: Bingbot
Allow: /api/v1/media/
Allow: /
Disallow: /api/
Disallow: /admin/
Disallow: /dashboard/

Sitemap: https://www.recruitmentalert.com.ng/sitemap.xml
`;

export const DEFAULT_LLMS_TXT = `# RecruitmentAlert

> RecruitmentAlert is a Nigerian job-alert website. It is not a government site. It posts real jobs with the employer's own link and closing date.

Use the job pages for current vacancies, requirements, how to apply, and closing dates. Closed jobs stay labelled Closed. Government recruitment in Nigeria is free; never pay anyone for a government job form.

## Main pages
- [Current jobs](https://www.recruitmentalert.com.ng/jobs): open Nigerian recruitments with closing dates
- [Agencies](https://www.recruitmentalert.com.ng/agencies): Nigerian employers and agencies, hiring status and official portals
- [Verification](https://www.recruitmentalert.com.ng/verification): how to check a recruitment is real and avoid scams
- [Guides](https://www.recruitmentalert.com.ng/blog): plain guides for Nigerian job seekers
- [FAQ](https://www.recruitmentalert.com.ng/faq): common questions
- [Sitemap](https://www.recruitmentalert.com.ng/sitemap.xml): every indexable page
`;

export const DEFAULT_SITEMAP_PRIORITIES = {
  home: "1.0",
  jobs: "0.9",
  agencies: "0.8",
  blog: "0.85",
  state_hubs: "0.8",
  static: "0.6",
} as const;

export const DEFAULT_SITEMAP_CHANGEFREQS = {
  home: "daily",
  jobs: "daily",
  agencies: "weekly",
  blog: "weekly",
  state_hubs: "daily",
  static: "monthly",
} as const;

export const VALID_CHANGEFREQS = new Set([
  "always",
  "hourly",
  "daily",
  "weekly",
  "monthly",
  "yearly",
  "never",
]);

export const PRIVATE_SITEMAP_PREFIXES = [
  "/admin",
  "/api",
  "/dashboard",
  "/sign-in",
  "/login",
  "/register",
  "/forgot-password",
  "/unsubscribe",
];

export const DEFAULT_COVER_TEMPLATES = [
  {
    template_key: "federal-agency-civic",
    name: "Federal Civic & Secretariat",
    target_kind: "job-cover" as const,
    style_preset: "clean-flat-editorial",
    prompt_template:
      "Clean flat editorial illustration of Nigerian professionals reviewing official recruitment documents inside a bright modern secretariat lobby, soft light-grey background, emerald green (#0a5c38) accents, generous whitespace, no text, no logos, no coats of arms, no flags.",
    title_template: "{{agency_name}} Recruitment {{year}}",
    accent_color: "#0a5c38",
    bg_color: "#f8f9fa",
  },
  {
    template_key: "university-academic-campus",
    name: "University & Academic Staff",
    target_kind: "job-cover" as const,
    style_preset: "clean-flat-editorial",
    prompt_template:
      "Clean flat editorial illustration of Nigerian lecturers and researchers walking across a bright sunlit university courtyard with books and laptops, soft white background, emerald green accent (#0a5c38), generous whitespace, no text, no crests, no flags.",
    title_template: "{{agency_name}} Recruitment {{year}}",
    accent_color: "#0a5c38",
    bg_color: "#f8f9fa",
  },
  {
    template_key: "teaching-classroom-education",
    name: "Teaching & School Board",
    target_kind: "job-cover" as const,
    style_preset: "clean-flat-editorial",
    prompt_template:
      "Clean flat editorial illustration of a Nigerian school teacher guiding pupils in a bright uncluttered classroom, white and soft grey tones with emerald green (#0a5c38) accent, no text, no seals, no logos.",
    title_template: "{{agency_name}} Recruitment {{year}}",
    accent_color: "#0f7a4a",
    bg_color: "#f5f7f6",
  },
  {
    template_key: "healthcare-clinical-team",
    name: "Teaching Hospital & Healthcare",
    target_kind: "job-cover" as const,
    style_preset: "clean-flat-editorial",
    prompt_template:
      "Clean flat editorial illustration of Nigerian doctors, nurses, and laboratory specialists consulting cleanly in a bright clinic corridor, crisp white background, emerald green (#0a5c38) accent, no text, no emblems, no logos.",
    title_template: "{{agency_name}} Recruitment {{year}}",
    accent_color: "#0e6b8a",
    bg_color: "#f7f9fa",
  },
  {
    template_key: "paramilitary-public-safety",
    name: "Public Safety & Border Service",
    target_kind: "job-cover" as const,
    style_preset: "clean-flat-editorial",
    prompt_template:
      "Clean flat editorial illustration of Nigerian uniformed civil service officers conducting orderly screening and documentation at a bright modern checkpoint, soft neutral backdrop, emerald green (#0a5c38) accent, no text, no official crests, no flags.",
    title_template: "{{agency_name}} Recruitment {{year}}",
    accent_color: "#0a5c38",
    bg_color: "#f8f9fa",
  },
  {
    template_key: "blog-editorial-guide",
    name: "Candidate Guide & Portal Safety",
    target_kind: "blog-cover" as const,
    style_preset: "clean-flat-editorial",
    prompt_template:
      "Clean flat editorial illustration of Nigerian job seekers checking verified career information together on a tablet and notebook, bright airy white background, emerald green (#0a5c38) accent, generous negative space, no text, no brand logos.",
    title_template: "{{headline}}",
    accent_color: "#0a5c38",
    bg_color: "#f8f9fa",
  },
] as const;

export class SeoCoverError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 400, code = "BAD_REQUEST") {
    super(message);
    this.name = "SeoCoverError";
    this.status = status;
    this.code = code;
  }
}

export interface SeoConfigRecord {
  robots_txt: string;
  llms_txt: string;
  sitemap_include_jobs: boolean;
  sitemap_include_agencies: boolean;
  sitemap_include_blog: boolean;
  sitemap_include_state_hubs: boolean;
  sitemap_excluded_paths: string[];
  sitemap_priorities: Record<keyof typeof DEFAULT_SITEMAP_PRIORITIES, string>;
  sitemap_changefreqs: Record<keyof typeof DEFAULT_SITEMAP_CHANGEFREQS, string>;
  last_sitemap_generated_at: string | null;
  last_sitemap_url_count: number;
  indexnow_enabled: boolean;
  indexnow_host: string;
  indexnow_key_configured: boolean;
  bing_env_configured: boolean;
  indexnow_endpoint: string;
  indexnow_last_submitted_at: string | null;
  indexnow_last_status: string | null;
  indexnow_last_url_count: number;
  google_verification_code: string;
  bing_verification_code: string;
  updated_by: string;
  updated_at: string;
}

export interface CoverTemplateRecord {
  id: number;
  template_key: string;
  name: string;
  target_kind: "job-cover" | "blog-cover" | "both";
  style_preset: string;
  prompt_template: string;
  title_template: string;
  accent_color: string;
  bg_color: string;
  is_active: boolean;
  updated_by: string;
  created_at: string;
  updated_at: string;
}

export function isPrivateSitemapPath(path: string): boolean {
  const clean = path.trim().toLowerCase();
  return PRIVATE_SITEMAP_PREFIXES.some(
    (prefix) => clean === prefix || clean.startsWith(`${prefix}/`),
  );
}

export function hasDisallowedControlChars(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 32 && code !== 9 && code !== 10) return true;
  }
  return false;
}

const PRIVATE_ROBOTS_PROBES = [
  "/api",
  "/api/",
  "/api/v1",
  "/api/v1/jobs",
  "/api/v1/admin/seo",
  "/admin",
  "/admin/",
  "/admin/login",
  "/dashboard",
  "/dashboard/",
  "/auth",
  "/auth/login",
  "/sign-in",
  "/login",
  "/register",
  "/forgot-password",
  "/unsubscribe",
];

function stripRobotsComment(line: string): string {
  const hashIdx = line.indexOf("#");
  return (hashIdx >= 0 ? line.slice(0, hashIdx) : line).trim();
}

function normalizeRobotsPattern(rawPattern: string): string {
  let decoded = rawPattern.trim();
  for (let i = 0; i < 3; i++) {
    try {
      const next = decodeURIComponent(decoded);
      if (next === decoded) break;
      decoded = next;
    } catch {
      break;
    }
  }
  return decoded.replace(/\/{2,}/g, "/").toLowerCase();
}

function isMediaAllowException(normPattern: string): boolean {
  if (!normPattern.startsWith("/api/v1/media/")) return false;
  if (normPattern.includes("*") || normPattern.includes("?") || normPattern.includes("..")) {
    return false;
  }
  return true;
}

function robotsPatternMatchesProbe(normPattern: string, probe: string): boolean {
  if (!normPattern.startsWith("/")) return true;
  if (normPattern === "/" || normPattern === "/$") return false;
  const endAnchored = normPattern.endsWith("$");
  const core = endAnchored ? normPattern.slice(0, -1) : normPattern;
  const regexBody = core
    .replace(/[.+?^{}()|[\]\\]/g, "\\$&")
    .replace(/\*/g, ".*");
  const re = new RegExp(`^${regexBody}${endAnchored ? "$" : ""}`);
  return re.test(probe);
}

function groupDisallowsPrefix(disallows: string[], prefixWithSlash: string): boolean {
  const baseNoSlash = prefixWithSlash.replace(/\/$/, "");
  return disallows.some((raw) => {
    const norm = normalizeRobotsPattern(raw);
    if (norm === "/") return true;
    return norm === prefixWithSlash || norm === baseNoSlash;
  });
}

export function validateRobotsTxt(raw: unknown): string {
  if (typeof raw !== "string") {
    throw new SeoCoverError("robots.txt must be text.", 400, "INVALID_ROBOTS_TXT");
  }
  const text = raw.replace(/\r\n/g, "\n").trim();
  if (text.length < 20 || text.length > 16384) {
    throw new SeoCoverError(
      "robots.txt must be between 20 and 16,384 characters.",
      400,
      "INVALID_ROBOTS_TXT",
    );
  }
  if (hasDisallowedControlChars(text) || /<script/i.test(text)) {
    throw new SeoCoverError(
      "robots.txt contains disallowed control characters or HTML.",
      400,
      "INVALID_ROBOTS_TXT",
    );
  }

  const directiveLines = text
    .split("\n")
    .map(stripRobotsComment)
    .filter(Boolean);

  type RobotsGroup = {
    agents: string[];
    allows: string[];
    disallows: string[];
  };
  const groups: RobotsGroup[] = [];
  let currentGroup: RobotsGroup | null = null;
  let sawRuleInCurrentGroup = false;

  for (const line of directiveLines) {
    const colonIdx = line.indexOf(":");
    if (colonIdx <= 0) continue;
    const key = line.slice(0, colonIdx).trim().toLowerCase();
    const val = line.slice(colonIdx + 1).trim();

    if (key === "user-agent") {
      if (!val || /\s/.test(val)) {
        throw new SeoCoverError(
          "Every User-agent directive must specify a single valid crawler token.",
          400,
          "INVALID_ROBOTS_TXT",
        );
      }
      if (!currentGroup || sawRuleInCurrentGroup) {
        currentGroup = { agents: [val.toLowerCase()], allows: [], disallows: [] };
        groups.push(currentGroup);
        sawRuleInCurrentGroup = false;
      } else {
        currentGroup.agents.push(val.toLowerCase());
      }
    } else if (key === "allow") {
      if (!currentGroup) {
        throw new SeoCoverError(
          "robots.txt Allow directive must follow a User-agent directive.",
          400,
          "INVALID_ROBOTS_TXT",
        );
      }
      sawRuleInCurrentGroup = true;
      currentGroup.allows.push(val);
    } else if (key === "disallow") {
      if (!currentGroup) {
        throw new SeoCoverError(
          "robots.txt Disallow directive must follow a User-agent directive.",
          400,
          "INVALID_ROBOTS_TXT",
        );
      }
      sawRuleInCurrentGroup = true;
      if (val) currentGroup.disallows.push(val);
    }
  }

  const hasWildcardAgent = groups.some((g) => g.agents.includes("*"));
  if (groups.length === 0 || !hasWildcardAgent) {
    throw new SeoCoverError(
      "robots.txt must include a User-agent: * section.",
      400,
      "INVALID_ROBOTS_TXT",
    );
  }

  for (const group of groups) {
    if (
      !groupDisallowsPrefix(group.disallows, "/api/") ||
      !groupDisallowsPrefix(group.disallows, "/admin/") ||
      !groupDisallowsPrefix(group.disallows, "/dashboard/")
    ) {
      throw new SeoCoverError(
        `Every User-agent group (${group.agents.join(", ")}) must disallow /api/, /admin/, and /dashboard/.`,
        400,
        "ROBOTS_PRIVATE_PATHS_REQUIRED",
      );
    }

    for (const allowRaw of group.allows) {
      const norm = normalizeRobotsPattern(allowRaw);
      if (isMediaAllowException(norm)) continue;
      if (
        norm.includes("..") ||
        PRIVATE_ROBOTS_PROBES.some((probe) => robotsPatternMatchesProbe(norm, probe))
      ) {
        throw new SeoCoverError(
          `Unsafe robots.txt Allow directive '${allowRaw}': private API, admin, dashboard, and auth paths cannot be allowed.`,
          400,
          "ROBOTS_UNSAFE_ALLOW",
        );
      }
    }
  }
  return `${text}\n`;
}

export function validateLlmsTxt(raw: unknown): string {
  if (typeof raw !== "string") {
    throw new SeoCoverError("llms.txt must be text.", 400, "INVALID_LLMS_TXT");
  }
  const text = raw.replace(/\r\n/g, "\n").trim();
  if (text.length < 20 || text.length > 16384) {
    throw new SeoCoverError(
      "llms.txt must be between 20 and 16,384 characters.",
      400,
      "INVALID_LLMS_TXT",
    );
  }
  if (
    hasDisallowedControlChars(text) ||
    /<script/i.test(text) ||
    /javascript:/i.test(text) ||
    /\bon\w+=/i.test(text)
  ) {
    throw new SeoCoverError(
      "llms.txt contains disallowed script or HTML event content.",
      400,
      "INVALID_LLMS_TXT",
    );
  }
  return `${text}\n`;
}

function sanitizePriority(raw: unknown, fallback: string): string {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0 || n > 1) return fallback;
  return n.toFixed(2).replace(/0$/, "");
}

function parseExcludedPaths(raw: unknown): string[] {
  const arr = Array.isArray(raw)
    ? raw
    : typeof raw === "string" && raw.trim()
      ? (() => {
          try {
            return JSON.parse(raw);
          } catch {
            return raw.split(/[\n,]+/);
          }
        })()
      : [];
  const out = new Set<string>();
  for (const item of arr) {
    const clean = String(item || "").trim();
    if (!clean.startsWith("/") || clean.startsWith("//") || /[\s?#]/.test(clean)) continue;
    const normalized = clean.length > 1 ? clean.replace(/\/$/, "") : clean;
    out.add(normalized);
  }
  return Array.from(out).slice(0, 200);
}

export async function ensureSeoTablesAndDefaults(
  dbClient: Pick<Client, "execute">,
): Promise<void> {
  await dbClient.execute(`CREATE TABLE IF NOT EXISTS seo_config (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    robots_txt TEXT NOT NULL,
    llms_txt TEXT NOT NULL,
    sitemap_include_jobs INTEGER NOT NULL DEFAULT 1,
    sitemap_include_agencies INTEGER NOT NULL DEFAULT 1,
    sitemap_include_blog INTEGER NOT NULL DEFAULT 1,
    sitemap_include_state_hubs INTEGER NOT NULL DEFAULT 1,
    sitemap_excluded_paths_json TEXT NOT NULL DEFAULT '[]',
    sitemap_priorities_json TEXT NOT NULL DEFAULT '{"home":"1.0","jobs":"0.9","agencies":"0.8","blog":"0.85","state_hubs":"0.8","static":"0.6"}',
    sitemap_changefreqs_json TEXT NOT NULL DEFAULT '{"home":"daily","jobs":"daily","agencies":"weekly","blog":"weekly","state_hubs":"daily","static":"monthly"}',
    last_sitemap_generated_at TEXT,
    last_sitemap_url_count INTEGER NOT NULL DEFAULT 0,
    indexnow_enabled INTEGER NOT NULL DEFAULT 0,
    indexnow_host TEXT NOT NULL DEFAULT 'www.recruitmentalert.com.ng',
    indexnow_last_submitted_at TEXT,
    indexnow_last_status TEXT,
    indexnow_last_url_count INTEGER NOT NULL DEFAULT 0,
    google_verification_code TEXT NOT NULL DEFAULT 'kR7UcDpncxOJecVqCmw0GrzlmRq77nWrG8Nd_UsTjjk',
    bing_verification_code TEXT NOT NULL DEFAULT '',
    updated_by TEXT NOT NULL DEFAULT 'System',
    updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
  )`);

  await dbClient.execute({
    sql: `INSERT INTO seo_config (
            id, robots_txt, llms_txt, sitemap_priorities_json, sitemap_changefreqs_json, updated_by
          ) VALUES (1, ?, ?, ?, ?, 'System')
          ON CONFLICT(id) DO NOTHING`,
    args: [
      DEFAULT_ROBOTS_TXT,
      DEFAULT_LLMS_TXT,
      JSON.stringify(DEFAULT_SITEMAP_PRIORITIES),
      JSON.stringify(DEFAULT_SITEMAP_CHANGEFREQS),
    ],
  });

  await dbClient.execute(`CREATE TABLE IF NOT EXISTS cover_prompt_templates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    template_key TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    target_kind TEXT NOT NULL CHECK (target_kind IN ('job-cover', 'blog-cover', 'both')),
    style_preset TEXT NOT NULL DEFAULT 'clean-flat-editorial',
    prompt_template TEXT NOT NULL,
    title_template TEXT NOT NULL DEFAULT '{{agency_name}} Recruitment {{year}}',
    accent_color TEXT NOT NULL DEFAULT '#0a5c38',
    bg_color TEXT NOT NULL DEFAULT '#f8f9fa',
    is_active INTEGER NOT NULL DEFAULT 1,
    updated_by TEXT NOT NULL DEFAULT 'System',
    created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
    updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
  )`);

  for (const tpl of DEFAULT_COVER_TEMPLATES) {
    await dbClient.execute({
      sql: `INSERT INTO cover_prompt_templates (
              template_key, name, target_kind, style_preset, prompt_template, title_template, accent_color, bg_color, is_active, updated_by
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 'System')
            ON CONFLICT(template_key) DO NOTHING`,
      args: [
        tpl.template_key,
        tpl.name,
        tpl.target_kind,
        tpl.style_preset,
        tpl.prompt_template,
        tpl.title_template,
        tpl.accent_color,
        tpl.bg_color,
      ],
    });
  }
}

function mapSeoRow(r: Record<string, unknown> | undefined): SeoConfigRecord {
  const row = r || {};
  const parseJsonObj = (raw: unknown, fallback: Record<string, string>) => {
    try {
      const parsed = typeof raw === "string" && raw ? JSON.parse(raw) : fallback;
      return { ...fallback, ...(parsed && typeof parsed === "object" ? parsed : {}) };
    } catch {
      return { ...fallback };
    }
  };
  return {
    robots_txt: String(row.robots_txt || DEFAULT_ROBOTS_TXT),
    llms_txt: String(row.llms_txt || DEFAULT_LLMS_TXT),
    sitemap_include_jobs: Number(row.sitemap_include_jobs ?? 1) === 1,
    sitemap_include_agencies: Number(row.sitemap_include_agencies ?? 1) === 1,
    sitemap_include_blog: Number(row.sitemap_include_blog ?? 1) === 1,
    sitemap_include_state_hubs: Number(row.sitemap_include_state_hubs ?? 1) === 1,
    sitemap_excluded_paths: parseExcludedPaths(row.sitemap_excluded_paths_json),
    sitemap_priorities: parseJsonObj(row.sitemap_priorities_json, DEFAULT_SITEMAP_PRIORITIES),
    sitemap_changefreqs: parseJsonObj(row.sitemap_changefreqs_json, DEFAULT_SITEMAP_CHANGEFREQS),
    last_sitemap_generated_at: row.last_sitemap_generated_at
      ? String(row.last_sitemap_generated_at)
      : null,
    last_sitemap_url_count: Number(row.last_sitemap_url_count || 0),
    indexnow_enabled: Number(row.indexnow_enabled ?? 0) === 1,
    indexnow_host: String(row.indexnow_host || "www.recruitmentalert.com.ng"),
    indexnow_key_configured: /^[A-Za-z0-9-]{8,128}$/.test(String(process.env.INDEXNOW_KEY || "").trim()),
    bing_env_configured: Boolean(String(process.env.VITE_BING_SITE_VERIFICATION || "").trim()),
    indexnow_endpoint: INDEXNOW_ENDPOINT,
    indexnow_last_submitted_at: row.indexnow_last_submitted_at
      ? String(row.indexnow_last_submitted_at)
      : null,
    indexnow_last_status: row.indexnow_last_status ? String(row.indexnow_last_status) : null,
    indexnow_last_url_count: Number(row.indexnow_last_url_count || 0),
    google_verification_code: String(
      row.google_verification_code ?? "kR7UcDpncxOJecVqCmw0GrzlmRq77nWrG8Nd_UsTjjk",
    ),
    bing_verification_code: String(row.bing_verification_code ?? ""),
    updated_by: String(row.updated_by || "System"),
    updated_at: String(row.updated_at || ""),
  };
}

const DEFAULT_GOOGLE_VERIFICATION_CODE = "kR7UcDpncxOJecVqCmw0GrzlmRq77nWrG8Nd_UsTjjk";

const SEO_CACHE_TTL_MS = 5 * 60 * 1000;
const seoConfigReadCache = new WeakMap<
  Pick<Client, "execute">,
  { config: SeoConfigRecord; expiresAt: number }
>();

export function invalidateSeoConfigCache(dbClient?: Pick<Client, "execute">): void {
  if (dbClient) {
    seoConfigReadCache.delete(dbClient);
  }
}

function getDefaultSeoConfigRecord(): SeoConfigRecord {
  return {
    robots_txt: DEFAULT_ROBOTS_TXT,
    llms_txt: DEFAULT_LLMS_TXT,
    sitemap_include_jobs: true,
    sitemap_include_agencies: true,
    sitemap_include_blog: true,
    sitemap_include_state_hubs: true,
    sitemap_excluded_paths: [],
    sitemap_priorities: { ...DEFAULT_SITEMAP_PRIORITIES },
    sitemap_changefreqs: { ...DEFAULT_SITEMAP_CHANGEFREQS },
    last_sitemap_generated_at: null,
    last_sitemap_url_count: 0,
    indexnow_enabled: false,
    indexnow_host: "www.recruitmentalert.com.ng",
    indexnow_key_configured: /^[A-Za-z0-9-]{8,128}$/.test(String(process.env.INDEXNOW_KEY || "").trim()),
    bing_env_configured: Boolean(String(process.env.VITE_BING_SITE_VERIFICATION || "").trim()),
    indexnow_endpoint: INDEXNOW_ENDPOINT,
    indexnow_last_submitted_at: null,
    indexnow_last_status: null,
    indexnow_last_url_count: 0,
    google_verification_code: DEFAULT_GOOGLE_VERIFICATION_CODE,
    bing_verification_code: "",
    updated_by: "System",
    updated_at: "",
  };
}

/**
 * Pure read-only SEO config lookup for public crawls (/robots.txt, /llms.txt,
 * /sitemap.xml, /<key>.txt, SSR <head>, /api/v1/site-config).
 * Never runs DDL or INSERT/UPDATE writes on public requests and caches for 5m per client.
 */
export async function getSeoConfigReadOnly(
  dbClient: Pick<Client, "execute">,
  options?: { bypassCache?: boolean; throwOnTransient?: boolean },
): Promise<SeoConfigRecord> {
  const now = Date.now();
  if (!options?.bypassCache) {
    const cached = seoConfigReadCache.get(dbClient);
    if (cached && cached.expiresAt > now) {
      return cached.config;
    }
  }
  try {
    const res = await dbClient.execute("SELECT * FROM seo_config WHERE id = 1 LIMIT 1");
    const cfg =
      res.rows.length > 0
        ? mapSeoRow(res.rows[0] as Record<string, unknown>)
        : getDefaultSeoConfigRecord();
    seoConfigReadCache.set(dbClient, { config: cfg, expiresAt: now + SEO_CACHE_TTL_MS });
    return cfg;
  } catch (err: any) {
    const message = String(err?.message || err || "");
    if (options?.throwOnTransient && !/no such table/i.test(message)) {
      throw err;
    }
    return getDefaultSeoConfigRecord();
  }
}

export async function getPublicSeoVerification(
  dbClient: Pick<Client, "execute">,
  options?: { bypassCache?: boolean; throwOnTransient?: boolean },
): Promise<{ google: string; bing: string }> {
  const cfg = options?.throwOnTransient
    ? await getSeoConfigReadOnly(dbClient, options)
    : await getSeoConfigReadOnly(dbClient, options).catch(() => getDefaultSeoConfigRecord());
  const envBing = String(process.env.VITE_BING_SITE_VERIFICATION || "").trim();
  return {
    google: cfg.google_verification_code,
    bing: cfg.bing_verification_code || envBing,
  };
}

export async function getSeoConfig(dbClient: Pick<Client, "execute">): Promise<SeoConfigRecord> {
  await ensureSeoTablesAndDefaults(dbClient);
  const res = await dbClient.execute("SELECT * FROM seo_config WHERE id = 1 LIMIT 1");
  const cfg = mapSeoRow(res.rows[0] as Record<string, unknown> | undefined);
  seoConfigReadCache.set(dbClient, { config: cfg, expiresAt: Date.now() + SEO_CACHE_TTL_MS });
  return cfg;
}

export async function updateSeoConfig(
  dbClient: Pick<Client, "execute">,
  patch: Record<string, unknown>,
  actor: string,
): Promise<{ before: SeoConfigRecord; after: SeoConfigRecord }> {
  const before = await getSeoConfig(dbClient);

  const robotsTxt =
    patch.robots_txt !== undefined ? validateRobotsTxt(patch.robots_txt) : before.robots_txt;
  const llmsTxt =
    patch.llms_txt !== undefined ? validateLlmsTxt(patch.llms_txt) : before.llms_txt;

  const includeJobs =
    patch.sitemap_include_jobs !== undefined
      ? Boolean(patch.sitemap_include_jobs)
      : before.sitemap_include_jobs;
  const includeAgencies =
    patch.sitemap_include_agencies !== undefined
      ? Boolean(patch.sitemap_include_agencies)
      : before.sitemap_include_agencies;
  const includeBlog =
    patch.sitemap_include_blog !== undefined
      ? Boolean(patch.sitemap_include_blog)
      : before.sitemap_include_blog;
  const includeStateHubs =
    patch.sitemap_include_state_hubs !== undefined
      ? Boolean(patch.sitemap_include_state_hubs)
      : before.sitemap_include_state_hubs;

  const excludedPaths =
    patch.sitemap_excluded_paths !== undefined
      ? parseExcludedPaths(patch.sitemap_excluded_paths)
      : before.sitemap_excluded_paths;

  const rawPriorities =
    patch.sitemap_priorities && typeof patch.sitemap_priorities === "object"
      ? (patch.sitemap_priorities as Record<string, unknown>)
      : {};
  const priorities = {
    home: sanitizePriority(rawPriorities.home, before.sitemap_priorities.home),
    jobs: sanitizePriority(rawPriorities.jobs, before.sitemap_priorities.jobs),
    agencies: sanitizePriority(rawPriorities.agencies, before.sitemap_priorities.agencies),
    blog: sanitizePriority(rawPriorities.blog, before.sitemap_priorities.blog),
    state_hubs: sanitizePriority(rawPriorities.state_hubs, before.sitemap_priorities.state_hubs),
    static: sanitizePriority(rawPriorities.static, before.sitemap_priorities.static),
  };

  const rawFreqs =
    patch.sitemap_changefreqs && typeof patch.sitemap_changefreqs === "object"
      ? (patch.sitemap_changefreqs as Record<string, unknown>)
      : {};
  const pickFreq = (k: keyof typeof DEFAULT_SITEMAP_CHANGEFREQS) => {
    const candidate = String(rawFreqs[k] || "").trim().toLowerCase();
    return VALID_CHANGEFREQS.has(candidate) ? candidate : before.sitemap_changefreqs[k];
  };
  const changefreqs = {
    home: pickFreq("home"),
    jobs: pickFreq("jobs"),
    agencies: pickFreq("agencies"),
    blog: pickFreq("blog"),
    state_hubs: pickFreq("state_hubs"),
    static: pickFreq("static"),
  };

  const indexnowEnabled =
    patch.indexnow_enabled !== undefined
      ? Boolean(patch.indexnow_enabled)
      : before.indexnow_enabled;
  const indexnowHost =
    patch.indexnow_host !== undefined
      ? String(patch.indexnow_host || "")
          .trim()
          .toLowerCase()
      : before.indexnow_host;
  if (!/^(www\.)?recruitmentalert\.com\.ng$/.test(indexnowHost)) {
    throw new SeoCoverError(
      "IndexNow host must be www.recruitmentalert.com.ng or recruitmentalert.com.ng.",
      400,
      "INVALID_INDEXNOW_HOST",
    );
  }

  const googleVerification =
    patch.google_verification_code !== undefined
      ? String(patch.google_verification_code || "").trim()
      : before.google_verification_code;
  if (googleVerification && !/^[A-Za-z0-9_-]{8,128}$/.test(googleVerification)) {
    throw new SeoCoverError(
      "Google site verification token must be 8 to 128 alphanumeric/-/_ characters.",
      400,
      "INVALID_VERIFICATION_CODE",
    );
  }

  const bingVerification =
    patch.bing_verification_code !== undefined
      ? String(patch.bing_verification_code || "").trim()
      : before.bing_verification_code;
  if (bingVerification && !/^[A-Za-z0-9_-]{8,128}$/.test(bingVerification)) {
    throw new SeoCoverError(
      "Bing msvalidate verification token must be 8 to 128 alphanumeric/-/_ characters.",
      400,
      "INVALID_VERIFICATION_CODE",
    );
  }

  const stamp = new Date().toISOString();
  await dbClient.execute({
    sql: `UPDATE seo_config
          SET robots_txt = ?,
              llms_txt = ?,
              sitemap_include_jobs = ?,
              sitemap_include_agencies = ?,
              sitemap_include_blog = ?,
              sitemap_include_state_hubs = ?,
              sitemap_excluded_paths_json = ?,
              sitemap_priorities_json = ?,
              sitemap_changefreqs_json = ?,
              indexnow_enabled = ?,
              indexnow_host = ?,
              google_verification_code = ?,
              bing_verification_code = ?,
              updated_by = ?,
              updated_at = ?
          WHERE id = 1`,
    args: [
      robotsTxt,
      llmsTxt,
      includeJobs ? 1 : 0,
      includeAgencies ? 1 : 0,
      includeBlog ? 1 : 0,
      includeStateHubs ? 1 : 0,
      JSON.stringify(excludedPaths),
      JSON.stringify(priorities),
      JSON.stringify(changefreqs),
      indexnowEnabled ? 1 : 0,
      indexnowHost,
      googleVerification,
      bingVerification,
      actor,
      stamp,
    ],
  });

  invalidateSeoConfigCache(dbClient);
  const after = await getSeoConfig(dbClient);
  return { before, after };
}

export async function recordSitemapGenerationStats(
  dbClient: Pick<Client, "execute">,
  urlCount: number,
): Promise<{ generated_at: string; url_count: number }> {
  const generatedAt = new Date().toISOString();
  await ensureSeoTablesAndDefaults(dbClient);
  await dbClient.execute({
    sql: `UPDATE seo_config
          SET last_sitemap_generated_at = ?, last_sitemap_url_count = ?
          WHERE id = 1`,
    args: [generatedAt, Math.max(0, Math.trunc(urlCount))],
  });
  invalidateSeoConfigCache(dbClient);
  return { generated_at: generatedAt, url_count: Math.max(0, Math.trunc(urlCount)) };
}

export async function handleRobotsTxtRequest(
  dbClient: Pick<Client, "execute">,
): Promise<Response> {
  const cfg = await getSeoConfigReadOnly(dbClient).catch(() => null);
  const body = cfg?.robots_txt || DEFAULT_ROBOTS_TXT;
  return new Response(body, {
    status: 200,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=300, stale-while-revalidate=3600",
    },
  });
}

export async function handleLlmsTxtRequest(
  dbClient: Pick<Client, "execute">,
): Promise<Response> {
  const cfg = await getSeoConfigReadOnly(dbClient).catch(() => null);
  const body = cfg?.llms_txt || DEFAULT_LLMS_TXT;
  return new Response(body, {
    status: 200,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=300, stale-while-revalidate=3600",
    },
  });
}

/**
 * Serves the IndexNow verification file `/<INDEXNOW_KEY>.txt` ONLY when:
 * 1) `process.env.INDEXNOW_KEY` is configured (8..128 safe chars),
 * 2) `seo_config.indexnow_enabled` is true, and
 * 3) requested path matches `/<INDEXNOW_KEY>.txt` in timing-safe comparison.
 */
export async function handleIndexNowKeyRequest(
  pathname: string,
  dbClient: Pick<Client, "execute">,
): Promise<Response | null> {
  const envKey = String(process.env.INDEXNOW_KEY || "").trim();
  if (!/^[A-Za-z0-9-]{8,128}$/.test(envKey)) return null;
  const match = pathname.match(/^\/([A-Za-z0-9-]{8,128})\.txt$/);
  if (!match) return null;

  const candidateBuf = Buffer.from(match[1], "utf8");
  const expectedBuf = Buffer.from(envKey, "utf8");
  if (candidateBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(candidateBuf, expectedBuf)) return null;

  const cfg = await getSeoConfigReadOnly(dbClient).catch(() => null);
  if (!cfg?.indexnow_enabled) return null;

  return new Response(envKey, {
    status: 200,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=300",
    },
  });
}

export async function submitIndexNowUrls(
  dbClient: Pick<Client, "execute">,
  options: {
    urls: unknown;
    fetchImpl?: typeof fetch;
  },
): Promise<{
  ok: boolean;
  submitted_count: number;
  status_code: number;
  status_label: string;
  urls: string[];
}> {
  const cfg = await getSeoConfig(dbClient);
  const envKey = String(process.env.INDEXNOW_KEY || "").trim();
  if (!cfg.indexnow_enabled) {
    throw new SeoCoverError(
      "IndexNow is disabled in SEO settings. Enable it first before submitting URLs.",
      400,
      "INDEXNOW_DISABLED",
    );
  }
  if (!/^[A-Za-z0-9-]{8,128}$/.test(envKey)) {
    throw new SeoCoverError(
      "INDEXNOW_KEY environment variable is not configured.",
      503,
      "INDEXNOW_KEY_MISSING",
    );
  }
  const rawList = Array.isArray(options.urls) ? options.urls : [];
  const validUrls: string[] = [];
  for (const item of rawList) {
    const raw = String(item || "").trim();
    if (!raw) continue;
    let parsed: URL;
    try {
      parsed = raw.startsWith("/") ? new URL(raw, SITE_ORIGIN) : new URL(raw);
    } catch {
      throw new SeoCoverError(`Invalid IndexNow URL: ${raw}`, 400, "INVALID_URL");
    }
    if (
      parsed.origin !== SITE_ORIGIN &&
      parsed.origin !== "https://recruitmentalert.com.ng"
    ) {
      throw new SeoCoverError(
        `IndexNow URLs must belong to ${SITE_ORIGIN}.`,
        400,
        "EXTERNAL_URL_FORBIDDEN",
      );
    }
    if (isPrivateSitemapPath(parsed.pathname)) {
      throw new SeoCoverError(
        `Private path cannot be submitted to IndexNow: ${parsed.pathname}`,
        400,
        "PRIVATE_URL_FORBIDDEN",
      );
    }
    validUrls.push(`${SITE_ORIGIN}${parsed.pathname}${parsed.search}`);
  }

  const deduped = Array.from(new Set(validUrls)).slice(0, 100);
  if (deduped.length === 0) {
    throw new SeoCoverError("Provide at least one valid public URL to submit.", 400, "NO_URLS");
  }

  const fetcher = options.fetchImpl ?? fetch;
  const payload = {
    host: cfg.indexnow_host,
    key: envKey,
    keyLocation: `${SITE_ORIGIN}/${envKey}.txt`,
    urlList: deduped,
  };

  let statusCode = 0;
  let statusLabel = "failed";
  try {
    const res = await fetcher(INDEXNOW_ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify(payload),
    });
    statusCode = res.status;
    statusLabel = res.ok ? `HTTP ${res.status} OK` : `HTTP ${res.status}`;
  } catch (err: unknown) {
    statusCode = 502;
    statusLabel = err instanceof Error ? err.message.slice(0, 120) : "network_error";
  }

  const submittedAt = new Date().toISOString();
  await dbClient.execute({
    sql: `UPDATE seo_config
          SET indexnow_last_submitted_at = ?,
              indexnow_last_status = ?,
              indexnow_last_url_count = ?
          WHERE id = 1`,
    args: [submittedAt, statusLabel, deduped.length],
  });
  invalidateSeoConfigCache(dbClient);

  if (statusCode < 200 || statusCode >= 300) {
    throw new SeoCoverError(
      `IndexNow submission failed (${statusLabel}).`,
      502,
      "INDEXNOW_UPSTREAM_FAILED",
    );
  }

  return {
    ok: true,
    submitted_count: deduped.length,
    status_code: statusCode,
    status_label: statusLabel,
    urls: deduped,
  };
}

// ─── Cover Generation Templates & Variant Generator (§6.3) ───────────────────

function mapTemplateRow(r: Record<string, unknown>): CoverTemplateRecord {
  return {
    id: Number(r.id),
    template_key: String(r.template_key),
    name: String(r.name),
    target_kind: String(r.target_kind) as "job-cover" | "blog-cover" | "both",
    style_preset: String(r.style_preset || "clean-flat-editorial"),
    prompt_template: String(r.prompt_template),
    title_template: String(r.title_template || "{{agency_name}} Recruitment {{year}}"),
    accent_color: String(r.accent_color || "#0a5c38"),
    bg_color: String(r.bg_color || "#f8f9fa"),
    is_active: Number(r.is_active ?? 1) === 1,
    updated_by: String(r.updated_by || "System"),
    created_at: String(r.created_at || ""),
    updated_at: String(r.updated_at || ""),
  };
}

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const BANNED_COVER_WORDS_RE = /\b(official\s+logo|coat\s+of\s+arms|crest|watermark|nigeria\s+flag)\b/i;

export async function listCoverTemplates(
  dbClient: Pick<Client, "execute">,
): Promise<CoverTemplateRecord[]> {
  await ensureSeoTablesAndDefaults(dbClient);
  const res = await dbClient.execute(
    "SELECT * FROM cover_prompt_templates ORDER BY id ASC",
  );
  return (res.rows as Array<Record<string, unknown>>).map(mapTemplateRow);
}

export async function createCoverTemplate(
  dbClient: Pick<Client, "execute">,
  input: Record<string, unknown>,
  actor: string,
): Promise<CoverTemplateRecord> {
  await ensureSeoTablesAndDefaults(dbClient);
  const templateKey = String(input.template_key || "")
    .trim()
    .toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]{2,60}$/.test(templateKey)) {
    throw new SeoCoverError(
      "template_key must be lowercase letters, numbers, and hyphens (3–61 chars).",
      400,
      "INVALID_TEMPLATE_KEY",
    );
  }
  const name = String(input.name || "").replace(/\s+/g, " ").trim();
  if (name.length < 3 || name.length > 80 || name.includes("—")) {
    throw new SeoCoverError(
      "Template name must be 3–80 chars without em dashes.",
      400,
      "INVALID_TEMPLATE_NAME",
    );
  }
  const targetKind = String(input.target_kind || "job-cover");
  if (!["job-cover", "blog-cover", "both"].includes(targetKind)) {
    throw new SeoCoverError("target_kind must be job-cover, blog-cover, or both.", 400);
  }
  const promptTemplate = String(input.prompt_template || "").replace(/\s+/g, " ").trim();
  if (promptTemplate.length < 20 || promptTemplate.length > 1000) {
    throw new SeoCoverError(
      "prompt_template must be 20–1000 characters.",
      400,
      "INVALID_PROMPT_TEMPLATE",
    );
  }
  const titleTemplate = String(input.title_template || "{{agency_name}} Recruitment {{year}}")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
  if (titleTemplate.includes("—")) {
    throw new SeoCoverError("title_template cannot contain em dashes.", 400, "EM_DASH_FORBIDDEN");
  }
  const accentColor = String(input.accent_color || "#0a5c38").trim();
  const bgColor = String(input.bg_color || "#f8f9fa").trim();
  if (!HEX_COLOR_RE.test(accentColor) || !HEX_COLOR_RE.test(bgColor)) {
    throw new SeoCoverError("Colors must be 6-digit hex codes like #0a5c38.", 400, "INVALID_COLOR");
  }
  const now = new Date().toISOString();
  const ins = await dbClient.execute({
    sql: `INSERT INTO cover_prompt_templates (
            template_key, name, target_kind, style_preset, prompt_template, title_template,
            accent_color, bg_color, is_active, updated_by, created_at, updated_at
          ) VALUES (?, ?, ?, 'clean-flat-editorial', ?, ?, ?, ?, ?, ?, ?, ?)
          RETURNING *`,
    args: [
      templateKey,
      name,
      targetKind,
      promptTemplate,
      titleTemplate,
      accentColor,
      bgColor,
      input.is_active === false ? 0 : 1,
      actor,
      now,
      now,
    ] as InValue[],
  });
  return mapTemplateRow(ins.rows[0] as Record<string, unknown>);
}

export async function updateCoverTemplate(
  dbClient: Pick<Client, "execute">,
  id: number,
  patch: Record<string, unknown>,
  actor: string,
): Promise<{ before: CoverTemplateRecord; after: CoverTemplateRecord }> {
  await ensureSeoTablesAndDefaults(dbClient);
  const existingRes = await dbClient.execute({
    sql: "SELECT * FROM cover_prompt_templates WHERE id = ? LIMIT 1",
    args: [id],
  });
  if (existingRes.rows.length === 0) {
    throw new SeoCoverError("Cover template not found.", 404, "NOT_FOUND");
  }
  const before = mapTemplateRow(existingRes.rows[0] as Record<string, unknown>);
  const name =
    patch.name !== undefined ? String(patch.name).replace(/\s+/g, " ").trim() : before.name;
  if (name.length < 3 || name.length > 80 || name.includes("—")) {
    throw new SeoCoverError("Template name must be 3–80 chars without em dashes.", 400);
  }
  const promptTemplate =
    patch.prompt_template !== undefined
      ? String(patch.prompt_template).replace(/\s+/g, " ").trim()
      : before.prompt_template;
  if (promptTemplate.length < 20 || promptTemplate.length > 1000) {
    throw new SeoCoverError("prompt_template must be 20–1000 characters.", 400);
  }
  const titleTemplate =
    patch.title_template !== undefined
      ? String(patch.title_template).replace(/\s+/g, " ").trim()
      : before.title_template;
  if (!titleTemplate || titleTemplate.includes("—")) {
    throw new SeoCoverError("title_template cannot be empty or contain em dashes.", 400);
  }
  const accentColor =
    patch.accent_color !== undefined ? String(patch.accent_color).trim() : before.accent_color;
  const bgColor = patch.bg_color !== undefined ? String(patch.bg_color).trim() : before.bg_color;
  if (!HEX_COLOR_RE.test(accentColor) || !HEX_COLOR_RE.test(bgColor)) {
    throw new SeoCoverError("Colors must be 6-digit hex codes.", 400);
  }
  const isActive = patch.is_active !== undefined ? Boolean(patch.is_active) : before.is_active;

  const upd = await dbClient.execute({
    sql: `UPDATE cover_prompt_templates
          SET name = ?, prompt_template = ?, title_template = ?, accent_color = ?, bg_color = ?, is_active = ?, updated_by = ?, updated_at = ?
          WHERE id = ?
          RETURNING *`,
    args: [
      name,
      promptTemplate,
      titleTemplate,
      accentColor,
      bgColor,
      isActive ? 1 : 0,
      actor,
      new Date().toISOString(),
      id,
    ],
  });
  return { before, after: mapTemplateRow(upd.rows[0] as Record<string, unknown>) };
}

export async function deleteCoverTemplate(
  dbClient: Pick<Client, "execute">,
  id: number,
): Promise<CoverTemplateRecord> {
  await ensureSeoTablesAndDefaults(dbClient);
  const existingRes = await dbClient.execute({
    sql: "SELECT * FROM cover_prompt_templates WHERE id = ? LIMIT 1",
    args: [id],
  });
  if (existingRes.rows.length === 0) {
    throw new SeoCoverError("Cover template not found.", 404, "NOT_FOUND");
  }
  const before = mapTemplateRow(existingRes.rows[0] as Record<string, unknown>);
  await dbClient.execute({
    sql: "DELETE FROM cover_prompt_templates WHERE id = ?",
    args: [id],
  });
  return before;
}

export function validateCoverCopyInput(input: {
  targetKind?: unknown;
  employerName?: unknown;
  headlineText?: unknown;
  year?: unknown;
}) {
  const targetKind = String(input.targetKind || "job-cover");
  if (targetKind === "logo") {
    throw new SeoCoverError(
      "Generated covers must never be saved or treated as official agency logos.",
      400,
      "GENERATED_COVER_NOT_LOGO",
    );
  }
  if (targetKind !== "job-cover" && targetKind !== "blog-cover") {
    throw new SeoCoverError("target_kind must be job-cover or blog-cover.", 400);
  }

  const employerName = String(input.employerName || "").replace(/\s+/g, " ").trim();
  const yearNum = Number(input.year || new Date().getUTCFullYear());
  if (!Number.isInteger(yearNum) || yearNum < 2024 || yearNum > 2035) {
    throw new SeoCoverError("Year must be an integer between 2024 and 2035.", 400, "INVALID_YEAR");
  }
  const rawHeadline = String(input.headlineText || "").replace(/\s+/g, " ").trim();
  const headlineText =
    rawHeadline || (employerName ? `${employerName} Recruitment ${yearNum}` : "");

  if (targetKind === "job-cover" && employerName.length < 2) {
    throw new SeoCoverError(
      "Employer name is required for job cover generation.",
      400,
      "MISSING_EMPLOYER_NAME",
    );
  }
  if (headlineText.length < 4 || headlineText.length > 90) {
    throw new SeoCoverError(
      "Cover text must be 4 to 90 characters without deadline or salary stuffing.",
      400,
      "INVALID_COVER_TEXT",
    );
  }
  if (headlineText.includes("—") || employerName.includes("—")) {
    throw new SeoCoverError("Cover text must not contain em dashes.", 400, "EM_DASH_FORBIDDEN");
  }
  if (
    BANNED_COVER_WORDS_RE.test(headlineText) ||
    BANNED_COVER_WORDS_RE.test(employerName) ||
    /https?:\/\//i.test(headlineText)
  ) {
    throw new SeoCoverError(
      "Cover text cannot request official logos, crests, watermarks, flags, or URLs.",
      400,
      "DISALLOWED_COVER_WORDS",
    );
  }

  return {
    targetKind: targetKind as "job-cover" | "blog-cover",
    employerName,
    headlineText,
    year: yearNum,
  };
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = HEX_COLOR_RE.test(hex) ? hex.slice(1) : "0a5c38";
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function pngCrc32(buf: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(pngCrc32(crcInput), 0);
  return Buffer.concat([lenBuf, crcInput, crcBuf]);
}

type RgbColor = [number, number, number];

function mixColor(base: RgbColor, fg: RgbColor, alpha: number): RgbColor {
  const a = Math.max(0, Math.min(1, alpha));
  return [
    Math.round(base[0] * (1 - a) + fg[0] * a),
    Math.round(base[1] * (1 - a) + fg[1] * a),
    Math.round(base[2] * (1 - a) + fg[2] * a),
  ];
}

class EditorialVectorCanvas {
  readonly width: number;
  readonly height: number;
  readonly buf: Buffer;
  readonly stride: number;

  constructor(width: number, height: number, bgColor: RgbColor) {
    this.width = width;
    this.height = height;
    this.stride = 1 + width * 3;
    this.buf = Buffer.alloc(this.stride * height);
    for (let y = 0; y < height; y++) {
      const rowOff = y * this.stride;
      this.buf[rowOff] = 0;
      for (let x = 0; x < width; x++) {
        const px = rowOff + 1 + x * 3;
        this.buf[px] = bgColor[0];
        this.buf[px + 1] = bgColor[1];
        this.buf[px + 2] = bgColor[2];
      }
    }
  }

  private blendPixel(x: number, y: number, color: RgbColor, alpha: number): void {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height || alpha <= 0.004) return;
    const px = y * this.stride + 1 + x * 3;
    if (alpha >= 0.996) {
      this.buf[px] = color[0];
      this.buf[px + 1] = color[1];
      this.buf[px + 2] = color[2];
      return;
    }
    const a = alpha;
    const inv = 1 - a;
    this.buf[px] = Math.round(this.buf[px] * inv + color[0] * a);
    this.buf[px + 1] = Math.round(this.buf[px + 1] * inv + color[1] * a);
    this.buf[px + 2] = Math.round(this.buf[px + 2] * inv + color[2] * a);
  }

  fillRoundedRect(
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    color: RgbColor,
    opacity = 1,
  ): void {
    const rad = Math.max(0, Math.min(r, w / 2, h / 2));
    const cx = x + w / 2;
    const cy = y + h / 2;
    const bx = w / 2 - rad;
    const by = h / 2 - rad;
    const x0 = Math.max(0, Math.floor(x - 2));
    const x1 = Math.min(this.width - 1, Math.ceil(x + w + 2));
    const y0 = Math.max(0, Math.floor(y - 2));
    const y1 = Math.min(this.height - 1, Math.ceil(y + h + 2));
    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const dx = Math.abs(px + 0.5 - cx) - bx;
        const dy = Math.abs(py + 0.5 - cy) - by;
        const dist = Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - rad;
        if (dist < 1) {
          const cov = Math.max(0, Math.min(1, 0.7 - dist));
          this.blendPixel(px, py, color, cov * opacity);
        }
      }
    }
  }

  fillEllipse(cx: number, cy: number, rx: number, ry: number, color: RgbColor, opacity = 1): void {
    if (rx <= 0 || ry <= 0) return;
    const x0 = Math.max(0, Math.floor(cx - rx - 2));
    const x1 = Math.min(this.width - 1, Math.ceil(cx + rx + 2));
    const y0 = Math.max(0, Math.floor(cy - ry - 2));
    const y1 = Math.min(this.height - 1, Math.ceil(cy + ry + 2));
    const minR = Math.min(rx, ry);
    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const nx = (px + 0.5 - cx) / rx;
        const ny = (py + 0.5 - cy) / ry;
        const dist = (Math.hypot(nx, ny) - 1) * minR;
        if (dist < 1) {
          const cov = Math.max(0, Math.min(1, 0.7 - dist));
          this.blendPixel(px, py, color, cov * opacity);
        }
      }
    }
  }

  fillPolygon(points: Array<[number, number]>, color: RgbColor, opacity = 1): void {
    if (points.length < 3) return;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [px, py] of points) {
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }
    const x0 = Math.max(0, Math.floor(minX - 1));
    const x1 = Math.min(this.width - 1, Math.ceil(maxX + 1));
    const y0 = Math.max(0, Math.floor(minY - 1));
    const y1 = Math.min(this.height - 1, Math.ceil(maxY + 1));
    const subOffsets = [0.25, 0.75];
    const pointInPoly = (sx: number, sy: number) => {
      let inside = false;
      for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const xi = points[i][0];
        const yi = points[i][1];
        const xj = points[j][0];
        const yj = points[j][1];
        const intersect =
          yi > sy !== yj > sy && sx < ((xj - xi) * (sy - yi)) / (yj - yi || 1e-6) + xi;
        if (intersect) inside = !inside;
      }
      return inside;
    };
    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        let hits = 0;
        for (const ox of subOffsets) {
          for (const oy of subOffsets) {
            if (pointInPoly(px + ox, py + oy)) hits++;
          }
        }
        if (hits > 0) {
          this.blendPixel(px, py, color, (hits / 4) * opacity);
        }
      }
    }
  }

  strokeLine(x1: number, y1: number, x2: number, y2: number, thickness: number, color: RgbColor, opacity = 1): void {
    const r = thickness / 2;
    const minX = Math.max(0, Math.floor(Math.min(x1, x2) - r - 2));
    const maxX = Math.min(this.width - 1, Math.ceil(Math.max(x1, x2) + r + 2));
    const minY = Math.max(0, Math.floor(Math.min(y1, y2) - r - 2));
    const maxY = Math.min(this.height - 1, Math.ceil(Math.max(y1, y2) + r + 2));
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy || 1;
    for (let py = minY; py <= maxY; py++) {
      for (let px = minX; px <= maxX; px++) {
        const t = Math.max(0, Math.min(1, ((px + 0.5 - x1) * dx + (py + 0.5 - y1) * dy) / lenSq));
        const dist = Math.hypot(px + 0.5 - (x1 + t * dx), py + 0.5 - (y1 + t * dy)) - r;
        if (dist < 1) {
          const cov = Math.max(0, Math.min(1, 0.7 - dist));
          this.blendPixel(px, py, color, cov * opacity);
        }
      }
    }
  }

  drawArchWindow(x: number, y: number, w: number, h: number, color: RgbColor, frameColor: RgbColor): void {
    const r = w / 2;
    this.fillEllipse(x + r, y + r, r, r, color, 0.92);
    this.fillRoundedRect(x, y + r, w, h - r, 2, color, 0.92);
    this.strokeLine(x + w / 2, y + 6, x + w / 2, y + h, 1.8, frameColor, 0.35);
    this.strokeLine(x + 2, y + h * 0.56, x + w - 2, y + h * 0.56, 1.8, frameColor, 0.35);
  }

  drawPerson(opts: {
    cx: number;
    feetY: number;
    scale: number;
    coatColor: RgbColor;
    skinColor: RgbColor;
    hairColor: RgbColor;
    pantsColor: RgbColor;
    holdingFolderColor?: RgbColor;
    hijabOrCap?: boolean;
  }): void {
    const { cx, feetY, scale, coatColor, skinColor, hairColor, pantsColor, holdingFolderColor, hijabOrCap } = opts;
    const s = scale;
    // Legs / trousers
    this.fillRoundedRect(cx - 11 * s, feetY - 62 * s, 9 * s, 60 * s, 3 * s, pantsColor);
    this.fillRoundedRect(cx + 2 * s, feetY - 62 * s, 9 * s, 60 * s, 3 * s, pantsColor);
    // Shoes
    this.fillRoundedRect(cx - 14 * s, feetY - 7 * s, 13 * s, 7 * s, 3 * s, [30, 41, 59]);
    this.fillRoundedRect(cx + 1 * s, feetY - 7 * s, 14 * s, 7 * s, 3 * s, [30, 41, 59]);
    // Torso / Blazer
    this.fillRoundedRect(cx - 18 * s, feetY - 112 * s, 36 * s, 54 * s, 10 * s, coatColor);
    // White collar V
    this.fillPolygon(
      [
        [cx - 6 * s, feetY - 112 * s],
        [cx + 6 * s, feetY - 112 * s],
        [cx, feetY - 94 * s],
      ],
      [250, 250, 252],
    );
    // Head + Hair/Headwear
    const headY = feetY - 130 * s;
    if (hijabOrCap) {
      this.fillEllipse(cx, headY - 1 * s, 14.5 * s, 15.5 * s, mixColor(coatColor, [255, 255, 255], 0.2));
    } else {
      this.fillEllipse(cx, headY - 3 * s, 13 * s, 13.5 * s, hairColor);
    }
    this.fillEllipse(cx, headY + 1 * s, 10.5 * s, 12 * s, skinColor);
    // Arm & optional folder/dossier
    if (holdingFolderColor) {
      this.fillRoundedRect(cx + 9 * s, feetY - 96 * s, 19 * s, 23 * s, 3 * s, holdingFolderColor);
      this.strokeLine(cx + 6 * s, feetY - 104 * s, cx + 16 * s, feetY - 82 * s, 6 * s, coatColor);
    } else {
      this.strokeLine(cx - 16 * s, feetY - 105 * s, cx - 22 * s, feetY - 74 * s, 6.5 * s, coatColor);
      this.strokeLine(cx + 16 * s, feetY - 105 * s, cx + 22 * s, feetY - 74 * s, 6.5 * s, coatColor);
    }
  }
}

/**
 * Pure-Node flat-editorial illustration rasterizer (clean architectural, civic, workplace,
 * medical & campus vector scenes rendered with smooth anti-aliased geometry).
 * Never draws placeholder boxes, text, crests, or watermarks.
 */
export function renderFlatEditorialVariantPng(opts: {
  width: number;
  height: number;
  bgColor: string;
  accentColor: string;
  variantIndex: number;
  styleTag?: string;
}): Buffer {
  const { width, height, bgColor, accentColor, variantIndex } = opts;
  const bg = parseHexRgb(bgColor);
  const accent = parseHexRgb(accentColor);
  const softMint = mixColor(bg, accent, 0.14);
  const medMint = mixColor(bg, accent, 0.28);
  const deepSlate: RgbColor = [30, 41, 59];
  const warmSand: RgbColor = [226, 200, 165];
  const slateMuted: RgbColor = [148, 163, 184];
  const whiteCard: RgbColor = [255, 255, 255];
  const skinDark: RgbColor = [110, 67, 45];
  const skinWarm: RgbColor = [148, 95, 65];
  const goldAccent: RgbColor = [217, 155, 38];

  const canvas = new EditorialVectorCanvas(width, height, bg);
  const u = Math.min(width / 900, height / 300);
  const groundY = Math.round(height * 0.85);
  const styleMod = Math.abs(variantIndex) % 3;

  // Soft curved editorial backdrop horizon across right two-thirds
  canvas.fillEllipse(width * 0.54, height * 0.54, width * 0.36, height * 0.42, softMint, 0.85);
  canvas.fillEllipse(width * 0.72, height * 0.42, width * 0.19, height * 0.3, medMint, 0.45);
  // Crisp ground line
  canvas.fillRoundedRect(width * 0.06, groundY, width * 0.88, Math.max(4, Math.round(5 * u)), 3, accent, 0.9);

  if (styleMod === 0) {
    // Scene 1: Civic Secretariat Pillars, Arches & Two Applicants with Official Folder
    const bX = width * 0.18;
    const bW = 240 * u;
    const bH = 175 * u;
    const bY = groundY - bH;
    canvas.fillRoundedRect(bX, bY, bW, bH, 10 * u, whiteCard);
    canvas.fillRoundedRect(bX - 10 * u, bY - 14 * u, bW + 20 * u, 16 * u, 5 * u, accent);
    canvas.fillRoundedRect(bX + 24 * u, bY - 34 * u, bW - 48 * u, 22 * u, 5 * u, medMint);
    // Pillars + Arch windows
    for (let col = 0; col < 3; col++) {
      const wx = bX + (26 + col * 72) * u;
      canvas.drawArchWindow(wx, bY + 34 * u, 42 * u, 86 * u, softMint, accent);
    }
    // Entrance stairs
    canvas.fillRoundedRect(bX + 75 * u, groundY - 24 * u, 90 * u, 24 * u, 3 * u, medMint);
    // Potted editorial leaves left of building
    canvas.fillRoundedRect(bX - 42 * u, groundY - 30 * u, 26 * u, 30 * u, 4 * u, goldAccent);
    canvas.fillEllipse(bX - 29 * u, groundY - 46 * u, 18 * u, 22 * u, accent);

    // Floating checklist dossier card (right side)
    const cX = width * 0.56;
    const cY = height * 0.18;
    canvas.fillRoundedRect(cX, cY, 175 * u, 128 * u, 12 * u, whiteCard);
    canvas.fillRoundedRect(cX + 16 * u, cY + 18 * u, 46 * u, 8 * u, 4 * u, accent);
    for (let row = 0; row < 3; row++) {
      const ry = cY + (44 + row * 26) * u;
      canvas.fillEllipse(cX + 22 * u, ry + 5 * u, 6 * u, 6 * u, accent);
      canvas.fillRoundedRect(cX + 36 * u, ry, 115 * u, 10 * u, 5 * u, slateMuted, 0.45);
    }

    // Two flat-illustrated Nigerian applicants
    canvas.drawPerson({
      cx: width * 0.61,
      feetY: groundY,
      scale: u * 0.96,
      coatColor: accent,
      skinColor: skinDark,
      hairColor: deepSlate,
      pantsColor: deepSlate,
      holdingFolderColor: goldAccent,
    });
    canvas.drawPerson({
      cx: width * 0.72,
      feetY: groundY,
      scale: u * 0.92,
      coatColor: [18, 84, 120],
      skinColor: skinWarm,
      hairColor: deepSlate,
      pantsColor: deepSlate,
      hijabOrCap: true,
    });
  } else if (styleMod === 1) {
    // Scene 2: Modern Desk, Open Laptop Workstation, Book Stack & Verified Badge
    const dX = width * 0.16;
    const dW = 300 * u;
    const deskTopY = groundY - 82 * u;
    // Standing applicant left
    canvas.drawPerson({
      cx: width * 0.24,
      feetY: groundY,
      scale: u * 0.98,
      coatColor: deepSlate,
      skinColor: skinWarm,
      hairColor: [24, 24, 27],
      pantsColor: [51, 65, 85],
      holdingFolderColor: accent,
    });
    // Desk surface & legs
    canvas.fillRoundedRect(dX + 120 * u, deskTopY, dW, 12 * u, 4 * u, accent);
    canvas.fillRoundedRect(dX + 140 * u, deskTopY + 12 * u, 10 * u, 70 * u, 3 * u, deepSlate);
    canvas.fillRoundedRect(dX + dW + 85 * u, deskTopY + 12 * u, 10 * u, 70 * u, 3 * u, deepSlate);
    // Open Laptop
    const lX = dX + 175 * u;
    const lY = deskTopY - 78 * u;
    canvas.fillRoundedRect(lX, lY, 124 * u, 76 * u, 8 * u, deepSlate);
    canvas.fillRoundedRect(lX + 7 * u, lY + 7 * u, 110 * u, 62 * u, 4 * u, whiteCard);
    canvas.fillRoundedRect(lX + 16 * u, lY + 18 * u, 52 * u, 8 * u, 4 * u, accent);
    canvas.fillRoundedRect(lX + 16 * u, lY + 34 * u, 88 * u, 7 * u, 3 * u, slateMuted, 0.5);
    canvas.fillRoundedRect(lX + 16 * u, lY + 47 * u, 72 * u, 7 * u, 3 * u, slateMuted, 0.4);
    // Laptop base
    canvas.fillRoundedRect(lX - 10 * u, deskTopY - 6 * u, 144 * u, 6 * u, 3 * u, slateMuted);
    // Stacked books / folders on desk
    canvas.fillRoundedRect(dX + 325 * u, deskTopY - 16 * u, 66 * u, 16 * u, 3 * u, goldAccent);
    canvas.fillRoundedRect(dX + 332 * u, deskTopY - 30 * u, 54 * u, 14 * u, 3 * u, accent);
    // Verified checkmark circle floating upper right
    const bCx = width * 0.78;
    const bCy = height * 0.3;
    canvas.fillEllipse(bCx, bCy, 32 * u, 32 * u, whiteCard);
    canvas.fillEllipse(bCx, bCy, 25 * u, 25 * u, accent);
    canvas.strokeLine(bCx - 9 * u, bCy + 1 * u, bCx - 2 * u, bCy + 8 * u, 4 * u, whiteCard);
    canvas.strokeLine(bCx - 2 * u, bCy + 8 * u, bCx + 11 * u, bCy - 7 * u, 4 * u, whiteCard);
  } else {
    // Scene 3: Stepped Career Pathway Pillars, Hospital/Campus Motif & Trio
    const heights = [68, 106, 148];
    const startX = width * 0.16;
    for (let i = 0; i < 3; i++) {
      const pX = startX + i * 74 * u;
      const pH = heights[i] * u;
      const color = i === 2 ? accent : i === 1 ? medMint : softMint;
      canvas.fillRoundedRect(pX, groundY - pH, 58 * u, pH, 8 * u, color);
      if (i < 2) {
        canvas.fillRoundedRect(pX + 10 * u, groundY - pH + 14 * u, 38 * u, 6 * u, 3 * u, whiteCard, 0.8);
      }
    }
    // Medical / Academic emblem board center-right
    const eX = width * 0.45;
    const eY = height * 0.2;
    canvas.fillRoundedRect(eX, eY, 150 * u, 130 * u, 12 * u, whiteCard);
    canvas.fillEllipse(eX + 44 * u, eY + 46 * u, 22 * u, 22 * u, softMint);
    // Clean geometric cross motif inside emblem
    canvas.fillRoundedRect(eX + 40 * u, eY + 34 * u, 8 * u, 24 * u, 2 * u, accent);
    canvas.fillRoundedRect(eX + 32 * u, eY + 42 * u, 24 * u, 8 * u, 2 * u, accent);
    canvas.fillRoundedRect(eX + 76 * u, eY + 34 * u, 56 * u, 8 * u, 4 * u, deepSlate);
    canvas.fillRoundedRect(eX + 76 * u, eY + 50 * u, 44 * u, 7 * u, 3 * u, slateMuted, 0.5);
    canvas.fillRoundedRect(eX + 24 * u, eY + 86 * u, 102 * u, 8 * u, 4 * u, warmSand);
    canvas.fillRoundedRect(eX + 24 * u, eY + 102 * u, 76 * u, 8 * u, 4 * u, slateMuted, 0.4);

    // Two staff silhouettes on right
    canvas.drawPerson({
      cx: width * 0.71,
      feetY: groundY,
      scale: u * 0.94,
      coatColor: accent,
      skinColor: skinDark,
      hairColor: deepSlate,
      pantsColor: deepSlate,
      hijabOrCap: true,
    });
    canvas.drawPerson({
      cx: width * 0.81,
      feetY: groundY,
      scale: u * 1.0,
      coatColor: deepSlate,
      skinColor: skinWarm,
      hairColor: [24, 24, 27],
      pantsColor: [51, 65, 85],
      holdingFolderColor: accent,
    });
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB color type
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(canvas.buf, { level: 6 });
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  return Buffer.concat([
    signature,
    makePngChunk("IHDR", ihdr),
    makePngChunk("IDAT", compressed),
    makePngChunk("IEND", Buffer.alloc(0)),
  ]);
}

async function generateGeminiCoverDataUrl(opts: {
  prompt: string;
  aspectRatio: string;
  apiKey: string;
  fetchImpl: typeof fetch;
}): Promise<string> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/imagen-3.0-generate-002:predict?key=${encodeURIComponent(opts.apiKey)}`;
  const res = await opts.fetchImpl(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      instances: [{ prompt: opts.prompt }],
      parameters: {
        sampleCount: 1,
        aspectRatio: opts.aspectRatio,
        personGeneration: "allow_adult",
        outputOptions: { mimeType: "image/png" },
      },
    }),
  });
  if (!res.ok) {
    throw new SeoCoverError(
      `Gemini image provider returned HTTP ${res.status}.`,
      502,
      "AI_PROVIDER_ERROR",
    );
  }
  const payload = (await res.json()) as {
    predictions?: Array<{ bytesBase64Encoded?: string; mimeType?: string }>;
  };
  const b64 = payload?.predictions?.[0]?.bytesBase64Encoded;
  if (!b64 || b64.length < 32) {
    throw new SeoCoverError(
      "Gemini image provider returned no image payload.",
      502,
      "AI_PROVIDER_EMPTY",
    );
  }
  const mime = payload.predictions?.[0]?.mimeType || "image/png";
  return `data:${mime};base64,${b64}`;
}

export async function generateCoverVariants(
  dbClient: Pick<Client, "execute">,
  input: {
    templateKey?: unknown;
    targetKind?: unknown;
    employerName?: unknown;
    headlineText?: unknown;
    year?: unknown;
    mode?: unknown;
    fetchImpl?: typeof fetch;
  },
) {
  const validated = validateCoverCopyInput(input);
  const templates = await listCoverTemplates(dbClient);
  const requestedKey = String(input.templateKey || "").trim();
  const matchedTemplate =
    templates.find((t) => t.template_key === requestedKey) ||
    templates.find((t) => t.target_kind === validated.targetKind || t.target_kind === "both") ||
    templates[0];

  const requestedMode = String(input.mode || "preset").trim().toLowerCase();
  if (requestedMode !== "preset" && requestedMode !== "ai") {
    throw new SeoCoverError("Cover generation mode must be 'preset' or 'ai'.", 400, "INVALID_MODE");
  }

  // Google Discover requires covers >= 1200px wide; 1200x675 (16:9) matches both Discover & OG previews cleanly.
  const width = 1200;
  const height = 675;
  const sceneLabels = [
    "Civic Secretariat & Applicants",
    "Desk Workstation & Dossier",
    "Career Pillars & Sector Scene",
  ];
  const accents = [matchedTemplate.accent_color, "#0f7a4a", "#0e6b8a"];

  const promptResolved = matchedTemplate.prompt_template
    .replace(/\{\{agency_name\}\}/g, validated.employerName || "Employer")
    .replace(/\{\{headline\}\}/g, validated.headlineText)
    .replace(/\{\{year\}\}/g, String(validated.year));

  const geminiApiKey = String(process.env.GEMINI_API_KEY || "").trim();
  const aiProviderConfigured = geminiApiKey.length > 0;

  if (requestedMode === "ai") {
    if (!aiProviderConfigured) {
      throw new SeoCoverError(
        "GEMINI_API_KEY is not configured in the server environment. Use the built-in Editorial Vector Preset mode or configure GEMINI_API_KEY.",
        400,
        "AI_PROVIDER_NOT_CONFIGURED",
      );
    }
    const fetcher = input.fetchImpl ?? fetch;
    const aspectRatio = validated.targetKind === "job-cover" ? "16:9" : "16:9";
    const variations = [
      `${promptResolved} Composition 1: civic facade and applicants on soft light ground.`,
      `${promptResolved} Composition 2: desk laptop workstation and checklist dossier.`,
      `${promptResolved} Composition 3: rising career pillars and sector professionals.`,
    ];
    const dataUrls = await Promise.all(
      variations.map((p) =>
        generateGeminiCoverDataUrl({
          prompt: p,
          aspectRatio,
          apiKey: geminiApiKey,
          fetchImpl: fetcher,
        }),
      ),
    );
    return {
      template_key: matchedTemplate.template_key,
      template_name: matchedTemplate.name,
      target_kind: validated.targetKind,
      validated_title: validated.headlineText,
      resolved_prompt: promptResolved,
      generation_mode: "gemini_ai_image" as const,
      ai_provider_configured: true,
      variants: dataUrls.map((dataUrl, idx) => ({
        variant_id: `${matchedTemplate.template_key}-ai-v${idx + 1}`,
        label: `Gemini AI · ${sceneLabels[idx]}`,
        width,
        height,
        alt_text:
          validated.targetKind === "job-cover"
            ? `${validated.headlineText} recruitment editorial illustration`
            : `${validated.headlineText} guide cover illustration`,
        data_url: dataUrl,
      })),
    };
  }

  const variants = sceneLabels.map((label, idx) => {
    const png = renderFlatEditorialVariantPng({
      width,
      height,
      bgColor: matchedTemplate.bg_color,
      accentColor: accents[idx] || matchedTemplate.accent_color,
      variantIndex: idx,
      styleTag: matchedTemplate.template_key,
    });
    return {
      variant_id: `${matchedTemplate.template_key}-v${idx + 1}`,
      label,
      width,
      height,
      alt_text:
        validated.targetKind === "job-cover"
          ? `${validated.headlineText} recruitment editorial illustration`
          : `${validated.headlineText} guide cover illustration`,
      data_url: `data:image/png;base64,${png.toString("base64")}`,
    };
  });

  return {
    template_key: matchedTemplate.template_key,
    template_name: matchedTemplate.name,
    target_kind: validated.targetKind,
    validated_title: validated.headlineText,
    resolved_prompt: promptResolved,
    generation_mode: "editorial_vector_preset" as const,
    ai_provider_configured: aiProviderConfigured,
    variants,
  };
}

export async function saveGeneratedCoverToMedia(
  _dbClient: Pick<Client, "execute">,
  mediaStorage: Pick<TursoMediaStorageAdapter, "get" | "put" | "replaceAssetById">,
  input: {
    targetKind: unknown;
    ownerKey: unknown;
    templateKey?: unknown;
    altText?: unknown;
    dataUrl?: unknown;
    actor: string;
  },
): Promise<{ asset: MediaAssetSummary | Omit<MediaStoredAsset, "dataBase64">; url: string }> {
  const rawKind = String(input.targetKind || "").trim();
  if (rawKind === "logo") {
    throw new SeoCoverError(
      "Generated covers cannot be saved as agency logos. Upload an authentic official agency logo instead.",
      400,
      "GENERATED_COVER_NOT_LOGO",
    );
  }
  if (rawKind !== "job-cover" && rawKind !== "blog-cover") {
    throw new SeoCoverError("target_kind must be job-cover or blog-cover.", 400);
  }
  const targetKind: "job-cover" | "blog-cover" = rawKind;
  const ownerKey = String(input.ownerKey || "")
    .trim()
    .replace(/[^A-Za-z0-9._-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  if (ownerKey.length < 2) {
    throw new SeoCoverError(
      "owner_key (e.g. job ref 0065-GA or blog slug) must be at least 2 characters.",
      400,
      "INVALID_OWNER_KEY",
    );
  }
  const altText = String(input.altText || "").replace(/\s+/g, " ").trim();
  if (altText.length < 4 || altText.includes("—")) {
    throw new SeoCoverError(
      "Required alt_text must be at least 4 characters without em dashes.",
      400,
      "INVALID_ALT_TEXT",
    );
  }
  const dataUrl = String(input.dataUrl || "").trim();
  if (!dataUrl.startsWith("data:image/")) {
    throw new SeoCoverError("Valid generated cover image data_url is required.", 400);
  }

  const templateKey = String(input.templateKey || "editorial-preset").trim().slice(0, 60);
  const existing = await mediaStorage.get(targetKind, ownerKey);
  if (existing) {
    const replaced = await mediaStorage.replaceAssetById(
      existing.id,
      dataUrl,
      input.actor,
      {
        altText,
        sourceUrl: `generated://template/${templateKey}`,
        reason: `Cover replaced via generator (${templateKey})`,
        quarantineOld: false,
      },
    );
    if (replaced.ok === false) {
      throw new SeoCoverError(
        replaced.error || "Could not replace generated cover asset.",
        replaced.status || 400,
        "COVER_REPLACE_FAILED",
      );
    }
    return {
      asset: replaced.newAsset,
      url: buildMediaUrl(targetKind, replaced.newAsset.ownerKey, replaced.newAsset.updatedAt),
    };
  }

  const validated = validateMediaUpload(dataUrl, targetKind);
  if (!validated.ok) {
    throw new SeoCoverError(validated.error, 400, "INVALID_MEDIA");
  }
  const created = await mediaStorage.put({
    kind: targetKind,
    ownerKey,
    mimeType: validated.mimeType,
    dataBase64: validated.dataBase64,
    altText,
    sourceUrl: `generated://template/${templateKey}`,
    verificationStatus: "unverified",
    uploadedBy: input.actor,
  });
  const { dataBase64: _stripped, ...summary } = created;
  void _stripped;

  return {
    asset: summary,
    url: buildMediaUrl(targetKind, created.ownerKey, created.updatedAt),
  };
}
