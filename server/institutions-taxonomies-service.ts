import type { Client, InValue } from "@libsql/client";
import {
  INSTITUTION_CATEGORIES,
  dedupeKey,
  institutionSlug,
  institutionStateQueryVariants,
  normalizeInstitutionState,
  normalizeInstitutionStates,
  normalizeStateKey,
  publishingTier,
  type PublishingTier,
} from "../src/lib/institutions";
import { NIGERIAN_STATES, stateSlug } from "../src/lib/stateHubs";

export class InstitutionTaxonomyError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status = 400, code = "GATE2A_ERROR") {
    super(message);
    this.name = "InstitutionTaxonomyError";
    this.status = status;
    this.code = code;
  }
}

export const TAXONOMY_TYPES = [
  "job_category",
  "agency_category",
  "state",
  "lga",
  "qualification",
  "job_type",
  "blog_category",
  "blog_tag",
] as const;

export type TaxonomyType = (typeof TAXONOMY_TYPES)[number];

export const TAXONOMY_TYPE_LABELS: Record<TaxonomyType, string> = {
  job_category: "Job Categories",
  agency_category: "Agency Categories",
  state: "Nigerian States",
  lga: "Local Government Areas (LGAs)",
  qualification: "Qualification Levels",
  job_type: "Job Types",
  blog_category: "Blog Categories",
  blog_tag: "Blog Tags",
};

export interface InstitutionRecord {
  id: number;
  name: string;
  abbreviation: string | null;
  slug: string;
  category: string;
  category_order: number;
  ownership: string | null;
  institution_type: string | null;
  state: string | null;
  lga: string | null;
  city: string | null;
  official_website: string | null;
  recruitment_url: string | null;
  recruitment_status: string;
  source_url: string;
  source_name: string | null;
  last_checked_at: string | null;
  agency_slug: string | null;
  logo_url: string | null;
  accreditation_notes: string | null;
  review_status: "approved" | "pending" | "rejected";
  quality_score: number;
  is_published: boolean;
  publishing_tier: PublishingTier;
  publish_eligible: boolean;
  publish_blockers: string[];
  created_at: string | null;
  updated_at: string | null;
}

export interface TaxonomyRecord {
  id: number;
  taxonomy_type: TaxonomyType;
  slug: string;
  name: string;
  parent_slug: string | null;
  description: string;
  seo_title: string;
  seo_description: string;
  hub_intro: string;
  icon_name: string;
  sort_order: number;
  is_active: boolean;
  metadata_json: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
}

export interface DuplicateGroup {
  group_key: string;
  reason: string;
  recommended_keeper_id: number;
  items: InstitutionRecord[];
}

export interface InstitutionQualityReport {
  generated_at: string;
  summary: {
    total: number;
    approved: number;
    pending: number;
    rejected: number;
    published: number;
    tier_counts: { A: number; B: number; C: number };
    missing_official_website: number;
    missing_state: number;
    missing_lga: number;
    missing_ownership: number;
    missing_logo: number;
    missing_agency_link: number;
    thin_approved_count: number;
    publish_ready_tier_a_count: number;
    duplicate_groups_count: number;
  };
  samples: {
    missing_website: InstitutionRecord[];
    missing_state: InstitutionRecord[];
    missing_lga: InstitutionRecord[];
    missing_logo: InstitutionRecord[];
    thin_approved: InstitutionRecord[];
    publish_ready_tier_a: InstitutionRecord[];
  };
}

// ─── Seed Defaults (Preserves live filters/hubs cleanly) ────────────────────

export interface TaxonomySeedEntry {
  taxonomy_type: TaxonomyType;
  slug: string;
  name: string;
  parent_slug?: string | null;
  description?: string;
  sort_order: number;
}

function makeSlug(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const DEFAULT_SECTOR_CATEGORIES = [
  "Security and Law Enforcement",
  "Civil Service",
  "Finance and Revenue",
  "Energy and Resources",
  "Health",
  "Education",
  "Transport and Infrastructure",
  "Technology & Telecoms",
  "Environment & Agriculture",
  "Statistics & Data",
  "Judiciary & Legal",
  "Private Sector",
  "International & Development",
  "Other",
] as const;

const DEFAULT_LGAS_BY_STATE: Array<{ state: string; lgas: string[] }> = [
  { state: "FCT", lgas: ["Abuja Municipal (AMAC)", "Bwari", "Gwagwalada", "Kuje", "Kwali", "Abaji"] },
  { state: "Lagos", lgas: ["Ikeja", "Eti-Osa", "Lagos Island", "Lagos Mainland", "Surulere", "Alimosho", "Ikorodu", "Badagry", "Epe"] },
  { state: "Kaduna", lgas: ["Kaduna North", "Kaduna South", "Chikun", "Igabi", "Zaria", "Sabon Gari", "Kafanchan (Jema'a)"] },
  { state: "Kano", lgas: ["Kano Municipal", "Fagge", "Nassarawa", "Tarauni", "Gwale", "Dala", "Ungogo"] },
  { state: "Rivers", lgas: ["Port Harcourt", "Obio-Akpor", "Eleme", "Ikwerre", "Oyigbo"] },
  { state: "Oyo", lgas: ["Ibadan North", "Ibadan South-West", "Ogbomosho North", "Oyo East", "Akinyele"] },
  { state: "Enugu", lgas: ["Enugu North", "Enugu South", "Enugu East", "Nsukka", "Udi"] },
  { state: "Anambra", lgas: ["Awka South", "Awka North", "Onitsha North", "Nnewi North", "Idemili North"] },
  { state: "Ogun", lgas: ["Abeokuta South", "Abeokuta North", "Ado-Odo/Ota", "Sagamu", "Ijebu-Ode"] },
  { state: "Adamawa", lgas: ["Yola North", "Yola South", "Mubi North", "Numan", "Girei"] },
];

const DEFAULT_QUALIFICATIONS = [
  "SSCE / WAEC / NECO",
  "ND / OND",
  "NCE",
  "HND",
  "B.Sc / B.A / B.Eng",
  "MBBS / BNSc / B.Pharm",
  "PGD",
  "M.Sc / M.A / MBA",
  "Ph.D",
  "Trade Test / Artisans",
] as const;

const DEFAULT_JOB_TYPES = [
  "Full-Time",
  "Permanent & Pensionable",
  "Contract",
  "Internship / SIWES",
  "NYSC / Graduate Trainee",
  "Part-Time / Locum",
  "Fellowship",
] as const;

const DEFAULT_BLOG_CATEGORIES = [
  { slug: "recruitment", name: "Recruitment Updates" },
  { slug: "scam-prevention", name: "Scam Prevention" },
  { slug: "verification-guide", name: "Verification Guide" },
  { slug: "application-guides", name: "Application Guides" },
  { slug: "agency-status-updates", name: "Agency Status Updates" },
  { slug: "tech", name: "Portal & Tech Guides" },
] as const;

const DEFAULT_BLOG_TAGS = [
  "NYSC",
  "Federal Civil Service",
  "Teaching & SUBEB",
  "Healthcare & Nursing",
  "Paramilitary",
  "CV & Documents",
  "Scam Alert",
  "JAMB & Admissions",
  "Scholarship",
] as const;

export const DEFAULT_TAXONOMY_SEEDS: readonly TaxonomySeedEntry[] = [
  ...DEFAULT_SECTOR_CATEGORIES.map((name, idx) => ({
    taxonomy_type: "job_category" as const,
    slug: makeSlug(name),
    name,
    description: `Nigerian recruitment listings and career notices in ${name}.`,
    sort_order: (idx + 1) * 10,
  })),
  ...DEFAULT_SECTOR_CATEGORIES.map((name, idx) => ({
    taxonomy_type: "agency_category" as const,
    slug: makeSlug(name),
    name,
    description: `Official public agencies and employers in ${name}.`,
    sort_order: (idx + 1) * 10,
  })),
  ...NIGERIAN_STATES.map((name, idx) => ({
    taxonomy_type: "state" as const,
    slug: stateSlug(name),
    name,
    description: `Verified recruitment and government agency updates in ${name === "FCT" ? "FCT Abuja" : `${name} State`}.`,
    sort_order: (idx + 1) * 10,
  })),
  ...DEFAULT_LGAS_BY_STATE.flatMap((group) => {
    const pSlug = stateSlug(group.state);
    return group.lgas.map((lgaName, idx) => ({
      taxonomy_type: "lga" as const,
      slug: `${pSlug}-${makeSlug(lgaName)}`,
      name: lgaName,
      parent_slug: pSlug,
      description: `${lgaName} Local Government Area in ${group.state === "FCT" ? "FCT Abuja" : `${group.state} State`}.`,
      sort_order: (idx + 1) * 10,
    }));
  }),
  ...DEFAULT_QUALIFICATIONS.map((name, idx) => ({
    taxonomy_type: "qualification" as const,
    slug: makeSlug(name),
    name,
    sort_order: (idx + 1) * 10,
  })),
  ...DEFAULT_JOB_TYPES.map((name, idx) => ({
    taxonomy_type: "job_type" as const,
    slug: makeSlug(name),
    name,
    sort_order: (idx + 1) * 10,
  })),
  ...DEFAULT_BLOG_CATEGORIES.map((c, idx) => ({
    taxonomy_type: "blog_category" as const,
    slug: c.slug,
    name: c.name,
    sort_order: (idx + 1) * 10,
  })),
  ...DEFAULT_BLOG_TAGS.map((name, idx) => ({
    taxonomy_type: "blog_tag" as const,
    slug: makeSlug(name),
    name,
    sort_order: (idx + 1) * 10,
  })),
];

// ─── Safety Helpers ──────────────────────────────────────────────────────────

function isPrivateOrReservedIpv4Numbers(a: number, b: number, c: number, d: number): boolean {
  if ([a, b, c, d].some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a >= 224) return true;
  return false;
}

export function isPrivateOrReservedIpAddress(rawIp: string): boolean {
  const ip = String(rawIp || "").trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (!ip) return true;

  // Handle IPv4 dotted quad (also rejects octal/hex/leading-zero ambiguity)
  if (/^\d+\.\d+\.\d+\.\d+$/.test(ip)) {
    const parts = ip.split(".");
    if (parts.some((p) => p.length > 1 && p.startsWith("0"))) return true;
    const [a, b, c, d] = parts.map(Number);
    return isPrivateOrReservedIpv4Numbers(a, b, c, d);
  }

  // Handle IPv4-mapped IPv6 addresses (dotted ::ffff:127.0.0.1 or hex ::ffff:7f00:1)
  const v4MappedDotted = ip.match(/^(?:0{1,4}:)*ffff:(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4MappedDotted) {
    return isPrivateOrReservedIpv4Numbers(
      Number(v4MappedDotted[1]),
      Number(v4MappedDotted[2]),
      Number(v4MappedDotted[3]),
      Number(v4MappedDotted[4]),
    );
  }
  const v4MappedHex = ip.match(/^(?:::)?(?:0{1,4}:)*ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (v4MappedHex) {
    const hi = parseInt(v4MappedHex[1], 16);
    const lo = parseInt(v4MappedHex[2], 16);
    return isPrivateOrReservedIpv4Numbers((hi >> 8) & 0xff, hi & 0xff, (lo >> 8) & 0xff, lo & 0xff);
  }

  // Loopback, unspecified, link-local (fe80::/10), unique local (fc00::/7), multicast (ff00::/8)
  if (ip === "::" || ip === "::1" || ip === "0:0:0:0:0:0:0:1" || ip === "0:0:0:0:0:0:0:0") {
    return true;
  }
  if (/^::ffff:/i.test(ip)) return true;
  if (/^(fe[89ab][0-9a-f]|f[cd][0-9a-f]{2}|ff[0-9a-f]{2}):/i.test(ip)) return true;

  return false;
}

export function isPrivateOrReservedHost(hostname: string): boolean {
  const h = hostname.trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (!h) return true;
  if (
    h === "localhost" ||
    h.endsWith(".localhost") ||
    h.endsWith(".local") ||
    h.endsWith(".internal") ||
    h.endsWith(".home") ||
    h.endsWith(".lan")
  ) {
    return true;
  }
  if (isPrivateOrReservedIpAddress(h)) return true;
  // Block single-label hosts and integer/hex IP encodings (e.g., 2130706433, 0x7f000001)
  if (!h.includes(":") && (/^(0x[0-9a-f]+|0[0-7]*\d+|\d+)$/i.test(h) || !h.includes("."))) {
    return true;
  }
  return false;
}

export function isSafePublicHttpsUrl(raw: unknown): boolean {
  const s = String(raw || "").trim();
  if (!s) return false;
  try {
    const u = new URL(s);
    return (
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      !isPrivateOrReservedHost(u.hostname)
    );
  } catch {
    return false;
  }
}

export function isSafeInstitutionImageRef(raw: unknown): boolean {
  const s = String(raw || "").trim();
  if (!s) return true;
  if (s.includes("..") || /[<>"'\s]/.test(s)) return false;
  if (s.startsWith("/api/v1/media/") || s.startsWith("/agencies/")) {
    return true;
  }
  return isSafePublicHttpsUrl(s);
}

function escapeLike(val: string): string {
  return val.replace(/[\\%_]/g, (m) => `\\${m}`);
}

export function csvEscapeFormulaSafe(raw: unknown): string {
  let str = String(raw ?? "").replace(/\r?\n/g, " ");
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function hasDisallowedHtmlOrEmDash(text: string): boolean {
  return text.includes("—") || /<script/i.test(text) || /javascript:/i.test(text);
}

// ─── Quality & Thin-Page Guardrails ──────────────────────────────────────────

export function computeInstitutionQualityScore(row: {
  source_url?: string | null;
  official_website?: string | null;
  state?: string | null;
  city?: string | null;
  lga?: string | null;
  abbreviation?: string | null;
  ownership?: string | null;
  accreditation_notes?: string | null;
}): number {
  let score = row.source_url ? 40 : 0;
  if (row.official_website) score += 25;
  if (normalizeInstitutionState(row.state)) score += 15;
  if (row.city || row.lga) score += 10;
  if (row.abbreviation || row.ownership || row.accreditation_notes) score += 10;
  return Math.min(100, score);
}

export function evaluateInstitutionPublishEligibility(row: {
  name?: string | null;
  category: string;
  state?: string | null;
  official_website?: string | null;
  source_url?: string | null;
  agency_slug?: string | null;
  review_status?: string | null;
  quality_score?: number | null;
  city?: string | null;
  lga?: string | null;
  abbreviation?: string | null;
  ownership?: string | null;
  accreditation_notes?: string | null;
}): { eligible: boolean; tier: PublishingTier; blockers: string[] } {
  const tier = publishingTier({
    name: String(row.name || ""),
    category: row.category,
    state: row.state ?? null,
    official_website: row.official_website ?? null,
    source_url: String(row.source_url || ""),
    agency_slug: row.agency_slug ?? null,
  });
  const score =
    typeof row.quality_score === "number" && row.quality_score > 0
      ? row.quality_score
      : computeInstitutionQualityScore(row);

  const blockers: string[] = [];
  if (String(row.review_status || "pending") !== "approved") {
    blockers.push("review_status must be approved before publishing");
  }
  if (!row.source_url || !isSafePublicHttpsUrl(row.source_url)) {
    blockers.push("verified official HTTPS source_url is required");
  }
  if (!row.official_website || !isSafePublicHttpsUrl(row.official_website)) {
    blockers.push("official HTTPS website is required (no thin stubs without official site)");
  }
  const hasGeo = Boolean(normalizeInstitutionState(row.state));
  if (row.category !== "federal-mda" && row.category !== "research-specialist" && !hasGeo) {
    blockers.push("canonical state is required before publishing non-federal institutions");
  }
  if (tier !== "A") {
    blockers.push(`publishing tier must be Tier A (currently Tier ${tier})`);
  }
  if (score < 65) {
    blockers.push(`quality score must be >= 65 (currently ${score})`);
  }

  return {
    eligible: blockers.length === 0,
    tier,
    blockers,
  };
}

export function mapInstitutionRow(raw: Record<string, unknown>): InstitutionRecord {
  const score = Number(raw.quality_score || 0);
  const elig = evaluateInstitutionPublishEligibility({
    name: raw.name ? String(raw.name) : "",
    category: String(raw.category || "other"),
    state: raw.state ? String(raw.state) : null,
    official_website: raw.official_website ? String(raw.official_website) : null,
    source_url: raw.source_url ? String(raw.source_url) : "",
    agency_slug: raw.agency_slug ? String(raw.agency_slug) : null,
    review_status: raw.review_status ? String(raw.review_status) : "pending",
    quality_score: score,
    city: raw.city ? String(raw.city) : null,
    lga: raw.lga ? String(raw.lga) : null,
    abbreviation: raw.abbreviation ? String(raw.abbreviation) : null,
    ownership: raw.ownership ? String(raw.ownership) : null,
    accreditation_notes: raw.accreditation_notes ? String(raw.accreditation_notes) : null,
  });

  const rev = String(raw.review_status || "pending").toLowerCase();
  const reviewStatus: "approved" | "pending" | "rejected" =
    rev === "approved" || rev === "rejected" ? rev : "pending";

  return {
    id: Number(raw.id),
    name: String(raw.name || ""),
    abbreviation: raw.abbreviation ? String(raw.abbreviation) : null,
    slug: String(raw.slug || ""),
    category: String(raw.category || "other"),
    category_order: Number(raw.category_order || 9),
    ownership: raw.ownership ? String(raw.ownership) : null,
    institution_type: raw.institution_type ? String(raw.institution_type) : null,
    state: raw.state ? String(raw.state) : null,
    lga: raw.lga ? String(raw.lga) : null,
    city: raw.city ? String(raw.city) : null,
    official_website: raw.official_website ? String(raw.official_website) : null,
    recruitment_url: raw.recruitment_url ? String(raw.recruitment_url) : null,
    recruitment_status: String(raw.recruitment_status || "unknown"),
    source_url: String(raw.source_url || ""),
    source_name: raw.source_name ? String(raw.source_name) : null,
    last_checked_at: raw.last_checked_at ? String(raw.last_checked_at) : null,
    agency_slug: raw.agency_slug ? String(raw.agency_slug) : null,
    logo_url: raw.logo_url ? String(raw.logo_url) : null,
    accreditation_notes: raw.accreditation_notes ? String(raw.accreditation_notes) : null,
    review_status: reviewStatus,
    quality_score: score,
    is_published: Number(raw.is_published ?? 0) === 1,
    publishing_tier: elig.tier,
    publish_eligible: elig.eligible,
    publish_blockers: elig.blockers,
    created_at: raw.created_at ? String(raw.created_at) : null,
    updated_at: raw.updated_at ? String(raw.updated_at) : null,
  };
}

// ─── Schema & Seeding Helpers ────────────────────────────────────────────────

export async function ensureGate2aSchema(
  dbClient: Pick<Client, "execute">,
): Promise<void> {
  const colRes = await dbClient.execute("PRAGMA table_info(institutions)").catch(() => ({ rows: [] }));
  if (colRes.rows.length > 0) {
    const cols = new Set((colRes.rows as Array<{ name?: unknown }>).map((r) => String(r.name || "")));
    if (!cols.has("accreditation_notes")) {
      await dbClient.execute("ALTER TABLE institutions ADD COLUMN accreditation_notes TEXT").catch(() => {});
    }
    if (!cols.has("is_published")) {
      await dbClient
        .execute("ALTER TABLE institutions ADD COLUMN is_published INTEGER NOT NULL DEFAULT 0")
        .catch(() => {});
    }
    await dbClient
      .execute("CREATE INDEX IF NOT EXISTS idx_institutions_published ON institutions(is_published, review_status)")
      .catch(() => {});
  }

  await dbClient.execute(`CREATE TABLE IF NOT EXISTS taxonomies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    taxonomy_type TEXT NOT NULL CHECK (
      taxonomy_type IN (
        'job_category',
        'agency_category',
        'state',
        'lga',
        'qualification',
        'job_type',
        'blog_category',
        'blog_tag'
      )
    ),
    slug TEXT NOT NULL,
    name TEXT NOT NULL,
    parent_slug TEXT,
    description TEXT NOT NULL DEFAULT '',
    seo_title TEXT NOT NULL DEFAULT '',
    seo_description TEXT NOT NULL DEFAULT '',
    hub_intro TEXT NOT NULL DEFAULT '',
    icon_name TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 100,
    is_active INTEGER NOT NULL DEFAULT 1,
    metadata_json TEXT NOT NULL DEFAULT '{}',
    updated_by TEXT NOT NULL DEFAULT 'System',
    created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
    updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
  )`);
  await dbClient.execute(
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_taxonomies_type_slug ON taxonomies(taxonomy_type, slug)",
  );
  await dbClient.execute(
    "CREATE INDEX IF NOT EXISTS idx_taxonomies_type_active_order ON taxonomies(taxonomy_type, is_active, sort_order, name)",
  );
}

const seededTaxonomiesClients = new WeakSet<object>();

export async function ensureTaxonomiesSeeded(
  dbClient: Pick<Client, "execute"> & { batch?: Client["batch"] },
): Promise<number> {
  await ensureGate2aSchema(dbClient);
  if (seededTaxonomiesClients.has(dbClient)) return 0;

  const countRes = await dbClient.execute("SELECT COUNT(*) AS c FROM taxonomies");
  const existingCount = Number((countRes.rows[0] as Record<string, unknown> | undefined)?.c || 0);
  // Idempotent marker: if Admin intentionally emptied or edited, only insert missing seeds
  // on initial seed (or via explicit seed pass) without overwriting edited rows.
  if (existingCount > 0) {
    seededTaxonomiesClients.add(dbClient);
    return 0;
  }

  let inserted = 0;
  const statements = DEFAULT_TAXONOMY_SEEDS.map((entry) => ({
    sql: `INSERT INTO taxonomies (
            taxonomy_type, slug, name, parent_slug, description, sort_order, is_active, updated_by
          ) VALUES (?, ?, ?, ?, ?, ?, 1, 'System')
          ON CONFLICT(taxonomy_type, slug) DO NOTHING`,
    args: [
      entry.taxonomy_type,
      entry.slug,
      entry.name,
      entry.parent_slug ?? null,
      entry.description ?? "",
      entry.sort_order,
    ] as InValue[],
  }));

  if (typeof dbClient.batch === "function") {
    await dbClient.batch(statements);
    inserted = statements.length;
  } else {
    for (const stmt of statements) {
      await dbClient.execute(stmt);
      inserted++;
    }
  }
  seededTaxonomiesClients.add(dbClient);
  return inserted;
}

// ─── Institutions Admin CRUD, Merge, Quality & Export ───────────────────────

async function resolveUniqueInstitutionSlug(
  dbClient: Pick<Client, "execute">,
  baseSlugInput: string,
  excludeId?: number,
): Promise<string> {
  const cleanBase = makeSlug(baseSlugInput);
  if (cleanBase.length < 2) {
    throw new InstitutionTaxonomyError(
      "Institution slug must contain at least 2 alphanumeric characters.",
      400,
      "INVALID_SLUG",
    );
  }
  let candidate = cleanBase;
  let suffix = 2;
  while (true) {
    const res = await dbClient.execute({
      sql: excludeId
        ? "SELECT id FROM institutions WHERE slug = ? AND id != ? LIMIT 1"
        : "SELECT id FROM institutions WHERE slug = ? LIMIT 1",
      args: excludeId ? [candidate, excludeId] : [candidate],
    });
    if (res.rows.length === 0) return candidate;
    candidate = `${cleanBase}-${suffix++}`;
  }
}

function normalizeOptionalUrl(
  raw: unknown,
  fieldName: string,
  allowMediaRelative = false,
): string | null {
  if (raw === null || raw === undefined) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;
  const ok = allowMediaRelative
    ? isSafeInstitutionImageRef(trimmed)
    : isSafePublicHttpsUrl(trimmed);
  if (!ok) {
    throw new InstitutionTaxonomyError(
      `${fieldName} must be a valid public HTTPS URL${allowMediaRelative ? " or safe relative media path" : ""}.`,
      400,
      "INVALID_URL",
    );
  }
  return trimmed;
}

export async function createInstitution(
  dbClient: Pick<Client, "execute">,
  input: Record<string, unknown>,
  actor: string,
): Promise<InstitutionRecord> {
  await ensureGate2aSchema(dbClient);

  const name = String(input.name || "").replace(/\s+/g, " ").trim();
  if (name.length < 2 || name.length > 220 || hasDisallowedHtmlOrEmDash(name)) {
    throw new InstitutionTaxonomyError(
      "Institution name is required (2–220 chars, no HTML or em dashes).",
      400,
      "INVALID_NAME",
    );
  }

  const categoryKey = String(input.category || "").trim();
  const cat = INSTITUTION_CATEGORIES.find((c) => c.key === categoryKey);
  if (!cat) {
    throw new InstitutionTaxonomyError(
      `Unknown institution category '${categoryKey}'.`,
      400,
      "INVALID_CATEGORY",
    );
  }

  const rawState = input.state !== undefined ? String(input.state || "").trim() : "";
  const state = rawState ? normalizeInstitutionState(rawState) : null;
  if (categoryKey === "state-mda" && !state) {
    throw new InstitutionTaxonomyError(
      "State is required for state-mda institutions.",
      400,
      "MISSING_STATE",
    );
  }

  const sourceUrl = String(input.source_url || "").trim();
  if (!isSafePublicHttpsUrl(sourceUrl)) {
    throw new InstitutionTaxonomyError(
      "Verified official HTTPS source_url is required.",
      400,
      "INVALID_SOURCE_URL",
    );
  }

  const officialWebsite = normalizeOptionalUrl(input.official_website, "official_website");
  const recruitmentUrl = normalizeOptionalUrl(input.recruitment_url, "recruitment_url");
  const logoUrl = normalizeOptionalUrl(input.logo_url, "logo_url", true);

  const abbreviation = String(input.abbreviation || "").trim().slice(0, 40) || null;
  const ownership = String(input.ownership || "").trim().slice(0, 60) || null;
  const institutionType = String(input.institution_type || "").trim().slice(0, 80) || null;
  const lga = String(input.lga || "").trim().slice(0, 80) || null;
  const city = String(input.city || "").trim().slice(0, 80) || null;
  const sourceName = String(input.source_name || "").trim().slice(0, 120) || null;
  const lastCheckedAt = String(input.last_checked_at || new Date().toISOString().slice(0, 10)).trim();
  const agencySlug = String(input.agency_slug || "").trim().slice(0, 100) || null;
  const accreditationNotes = String(input.accreditation_notes || "").trim().slice(0, 1000) || null;

  if (accreditationNotes && hasDisallowedHtmlOrEmDash(accreditationNotes)) {
    throw new InstitutionTaxonomyError(
      "accreditation_notes cannot contain script tags or em dashes.",
      400,
      "INVALID_NOTES",
    );
  }

  const rawReviewStatus = String(input.review_status || "pending").toLowerCase().trim();
  if (!["approved", "pending", "rejected"].includes(rawReviewStatus)) {
    throw new InstitutionTaxonomyError(
      "review_status must be approved, pending, or rejected.",
      400,
      "INVALID_REVIEW_STATUS",
    );
  }
  const reviewStatus = rawReviewStatus as "approved" | "pending" | "rejected";
  const requestedPublish = input.is_published === true || Number(input.is_published) === 1;

  const qualityScore = computeInstitutionQualityScore({
    source_url: sourceUrl,
    official_website: officialWebsite,
    state,
    city,
    lga,
    abbreviation,
    ownership,
    accreditation_notes: accreditationNotes,
  });

  if (requestedPublish) {
    const elig = evaluateInstitutionPublishEligibility({
      name,
      category: categoryKey,
      state,
      official_website: officialWebsite,
      source_url: sourceUrl,
      agency_slug: agencySlug,
      review_status: reviewStatus,
      quality_score: qualityScore,
    });
    if (!elig.eligible) {
      throw new InstitutionTaxonomyError(
        `Cannot publish thin institution page: ${elig.blockers.join("; ")}.`,
        400,
        "THIN_INSTITUTION_CANNOT_PUBLISH",
      );
    }
  }

  const desiredSlug = String(input.slug || "").trim() || institutionSlug(name, state);
  const slug = await resolveUniqueInstitutionSlug(dbClient, desiredSlug);

  const ins = await dbClient.execute({
    sql: `INSERT INTO institutions (
            name, abbreviation, slug, category, category_order, ownership, institution_type,
            state, lga, city, official_website, recruitment_url, recruitment_status,
            source_url, source_name, last_checked_at, agency_slug, logo_url,
            accreditation_notes, review_status, quality_score, is_published, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'unknown', ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
          RETURNING *`,
    args: [
      name,
      abbreviation,
      slug,
      cat.key,
      cat.order,
      ownership,
      institutionType,
      state,
      lga,
      city,
      officialWebsite,
      recruitmentUrl,
      sourceUrl,
      sourceName,
      lastCheckedAt,
      agencySlug,
      logoUrl,
      accreditationNotes,
      reviewStatus,
      qualityScore,
      requestedPublish ? 1 : 0,
    ],
  });
  void actor;
  return mapInstitutionRow(ins.rows[0] as Record<string, unknown>);
}

export async function updateInstitution(
  dbClient: Pick<Client, "execute">,
  id: number,
  patch: Record<string, unknown>,
  actor: string,
): Promise<{ before: InstitutionRecord; after: InstitutionRecord }> {
  await ensureGate2aSchema(dbClient);
  const existingRes = await dbClient.execute({
    sql: "SELECT * FROM institutions WHERE id = ? LIMIT 1",
    args: [id],
  });
  if (existingRes.rows.length === 0) {
    throw new InstitutionTaxonomyError("Institution not found.", 404, "NOT_FOUND");
  }
  const before = mapInstitutionRow(existingRes.rows[0] as Record<string, unknown>);

  const nextName =
    patch.name !== undefined
      ? String(patch.name || "").replace(/\s+/g, " ").trim()
      : before.name;
  if (nextName.length < 2 || nextName.length > 220 || hasDisallowedHtmlOrEmDash(nextName)) {
    throw new InstitutionTaxonomyError(
      "Institution name must be 2–220 characters without HTML or em dashes.",
      400,
      "INVALID_NAME",
    );
  }

  const nextCategoryKey =
    patch.category !== undefined ? String(patch.category || "").trim() : before.category;
  const cat = INSTITUTION_CATEGORIES.find((c) => c.key === nextCategoryKey);
  if (!cat) {
    throw new InstitutionTaxonomyError(
      `Unknown institution category '${nextCategoryKey}'.`,
      400,
      "INVALID_CATEGORY",
    );
  }

  const nextSlug =
    patch.slug !== undefined
      ? await resolveUniqueInstitutionSlug(dbClient, String(patch.slug || ""), id)
      : before.slug;

  const nextState =
    patch.state !== undefined
      ? (String(patch.state || "").trim() ? normalizeInstitutionState(String(patch.state)) : null)
      : before.state;
  if (nextCategoryKey === "state-mda" && !nextState) {
    throw new InstitutionTaxonomyError(
      "state is required for state-mda institutions.",
      400,
      "MISSING_STATE",
    );
  }

  const nextSourceUrl =
    patch.source_url !== undefined ? String(patch.source_url || "").trim() : before.source_url;
  if (!isSafePublicHttpsUrl(nextSourceUrl)) {
    throw new InstitutionTaxonomyError(
      "source_url must be a valid public HTTPS URL.",
      400,
      "INVALID_SOURCE_URL",
    );
  }

  const nextOfficialWebsite =
    patch.official_website !== undefined
      ? normalizeOptionalUrl(patch.official_website, "official_website")
      : before.official_website;
  const nextRecruitmentUrl =
    patch.recruitment_url !== undefined
      ? normalizeOptionalUrl(patch.recruitment_url, "recruitment_url")
      : before.recruitment_url;
  const nextLogoUrl =
    patch.logo_url !== undefined
      ? normalizeOptionalUrl(patch.logo_url, "logo_url", true)
      : before.logo_url;

  const nextAbbr =
    patch.abbreviation !== undefined
      ? String(patch.abbreviation || "").trim().slice(0, 40) || null
      : before.abbreviation;
  const nextOwnership =
    patch.ownership !== undefined
      ? String(patch.ownership || "").trim().slice(0, 60) || null
      : before.ownership;
  const nextType =
    patch.institution_type !== undefined
      ? String(patch.institution_type || "").trim().slice(0, 80) || null
      : before.institution_type;
  const nextLga =
    patch.lga !== undefined
      ? String(patch.lga || "").trim().slice(0, 80) || null
      : before.lga;
  const nextCity =
    patch.city !== undefined
      ? String(patch.city || "").trim().slice(0, 80) || null
      : before.city;
  const nextAgencySlug =
    patch.agency_slug !== undefined
      ? String(patch.agency_slug || "").trim().slice(0, 100) || null
      : before.agency_slug;
  const nextNotes =
    patch.accreditation_notes !== undefined
      ? String(patch.accreditation_notes || "").trim().slice(0, 1000) || null
      : before.accreditation_notes;
  if (nextNotes && hasDisallowedHtmlOrEmDash(nextNotes)) {
    throw new InstitutionTaxonomyError(
      "accreditation_notes cannot contain script tags or em dashes.",
      400,
      "INVALID_NOTES",
    );
  }

  let nextReviewStatus = before.review_status;
  if (patch.review_status !== undefined) {
    const st = String(patch.review_status || "").toLowerCase().trim();
    if (st !== "approved" && st !== "pending" && st !== "rejected") {
      throw new InstitutionTaxonomyError(
        "review_status must be approved, pending, or rejected.",
        400,
        "INVALID_REVIEW_STATUS",
      );
    }
    nextReviewStatus = st;
  }

  const nextQuality = computeInstitutionQualityScore({
    source_url: nextSourceUrl,
    official_website: nextOfficialWebsite,
    state: nextState,
    city: nextCity,
    lga: nextLga,
    abbreviation: nextAbbr,
    ownership: nextOwnership,
    accreditation_notes: nextNotes,
  });

  const explicitPublishProvided = patch.is_published !== undefined;
  let nextPublished =
    explicitPublishProvided
      ? patch.is_published === true || Number(patch.is_published) === 1
      : before.is_published;

  const elig = evaluateInstitutionPublishEligibility({
    name: nextName,
    category: cat.key,
    state: nextState,
    official_website: nextOfficialWebsite,
    source_url: nextSourceUrl,
    agency_slug: nextAgencySlug,
    review_status: nextReviewStatus,
    quality_score: nextQuality,
  });

  if (nextPublished && !elig.eligible) {
    if (explicitPublishProvided && (patch.is_published === true || Number(patch.is_published) === 1)) {
      throw new InstitutionTaxonomyError(
        `Cannot publish thin institution page: ${elig.blockers.join("; ")}.`,
        400,
        "THIN_INSTITUTION_CANNOT_PUBLISH",
      );
    }
    // Fail safe if an approved/published institution was edited below publish bar
    nextPublished = false;
  }

  const upd = await dbClient.execute({
    sql: `UPDATE institutions
          SET name = ?,
              abbreviation = ?,
              slug = ?,
              category = ?,
              category_order = ?,
              ownership = ?,
              institution_type = ?,
              state = ?,
              lga = ?,
              city = ?,
              official_website = ?,
              recruitment_url = ?,
              source_url = ?,
              agency_slug = ?,
              logo_url = ?,
              accreditation_notes = ?,
              review_status = ?,
              quality_score = ?,
              is_published = ?,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
          RETURNING *`,
    args: [
      nextName,
      nextAbbr,
      nextSlug,
      cat.key,
      cat.order,
      nextOwnership,
      nextType,
      nextState,
      nextLga,
      nextCity,
      nextOfficialWebsite,
      nextRecruitmentUrl,
      nextSourceUrl,
      nextAgencySlug,
      nextLogoUrl,
      nextNotes,
      nextReviewStatus,
      nextQuality,
      nextPublished ? 1 : 0,
      id,
    ],
  });
  void actor;
  return {
    before,
    after: mapInstitutionRow(upd.rows[0] as Record<string, unknown>),
  };
}

export async function deleteInstitution(
  dbClient: Pick<Client, "execute">,
  id: number,
): Promise<InstitutionRecord> {
  await ensureGate2aSchema(dbClient);
  const existingRes = await dbClient.execute({
    sql: "SELECT * FROM institutions WHERE id = ? LIMIT 1",
    args: [id],
  });
  if (existingRes.rows.length === 0) {
    throw new InstitutionTaxonomyError("Institution not found.", 404, "NOT_FOUND");
  }
  const before = mapInstitutionRow(existingRes.rows[0] as Record<string, unknown>);
  await dbClient.execute({ sql: "DELETE FROM institutions WHERE id = ?", args: [id] });
  return before;
}

function rankKeeper(r: InstitutionRecord): number {
  return (
    (r.is_published ? 10_000 : 0) +
    (r.review_status === "approved" ? 4_000 : r.review_status === "pending" ? 1_000 : 0) +
    (r.agency_slug ? 2_000 : 0) +
    (r.publishing_tier === "A" ? 500 : r.publishing_tier === "B" ? 200 : 0) +
    r.quality_score * 3
  );
}

export async function detectInstitutionDuplicates(
  dbClient: Pick<Client, "execute">,
): Promise<DuplicateGroup[]> {
  await ensureGate2aSchema(dbClient);
  const res = await dbClient.execute("SELECT * FROM institutions ORDER BY id ASC");
  const allRows = (res.rows as Array<Record<string, unknown>>).map(mapInstitutionRow);

  const byStrictKey = new Map<string, InstitutionRecord[]>();
  for (const row of allRows) {
    const key = dedupeKey({
      name: row.name,
      category: row.category,
      state: row.state,
      source_url: row.source_url,
    });
    byStrictKey.set(key, [...(byStrictKey.get(key) || []), row]);
  }

  const assignedIds = new Set<number>();
  const groups: DuplicateGroup[] = [];

  for (const [key, items] of byStrictKey.entries()) {
    if (items.length < 2) continue;
    const sorted = [...items].sort((a, b) => rankKeeper(b) - rankKeeper(a) || a.id - b.id);
    for (const item of sorted) assignedIds.add(item.id);
    groups.push({
      group_key: `strict:${key}`,
      reason: "Matching normalized name, category, and state",
      recommended_keeper_id: sorted[0].id,
      items: sorted,
    });
  }

  // Secondary check: identical normalized name + normalized state across categories OR identical website URL + state
  const byNameState = new Map<string, InstitutionRecord[]>();
  for (const row of allRows) {
    if (assignedIds.has(row.id)) continue;
    const normName = row.name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    const stateK = normalizeStateKey(row.state);
    const nsKey = `${normName}|${stateK}`;
    byNameState.set(nsKey, [...(byNameState.get(nsKey) || []), row]);
  }

  for (const [nsKey, items] of byNameState.entries()) {
    if (items.length < 2) continue;
    const sorted = [...items].sort((a, b) => rankKeeper(b) - rankKeeper(a) || a.id - b.id);
    for (const item of sorted) assignedIds.add(item.id);
    groups.push({
      group_key: `name_state:${nsKey}`,
      reason: "Matching institution name and state across categories",
      recommended_keeper_id: sorted[0].id,
      items: sorted,
    });
  }

  const bySiteState = new Map<string, InstitutionRecord[]>();
  for (const row of allRows) {
    if (assignedIds.has(row.id) || !row.official_website) continue;
    const normUrl = row.official_website
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .replace(/^www\./, "")
      .replace(/\/+$/, "");
    const stateK = normalizeStateKey(row.state);
    if (!normUrl || !normUrl.includes(".")) continue;
    const uKey = `${normUrl}|${stateK}`;
    bySiteState.set(uKey, [...(bySiteState.get(uKey) || []), row]);
  }

  for (const [uKey, items] of bySiteState.entries()) {
    if (items.length < 2) continue;
    const sorted = [...items].sort((a, b) => rankKeeper(b) - rankKeeper(a) || a.id - b.id);
    groups.push({
      group_key: `website:${uKey}`,
      reason: "Duplicate official website URL in the same state",
      recommended_keeper_id: sorted[0].id,
      items: sorted,
    });
  }

  return groups;
}

export async function mergeInstitutions(
  dbClient: Pick<Client, "execute"> & { transaction?: Client["transaction"] },
  options: {
    keeperId: number;
    duplicateIds: number[];
    actor: string;
  },
): Promise<{
  keeper: InstitutionRecord;
  merged_ids: number[];
  before_keeper: InstitutionRecord;
  before_duplicates: InstitutionRecord[];
}> {
  await ensureGate2aSchema(dbClient);
  const keeperId = Math.trunc(Number(options.keeperId));
  const duplicateIds = Array.from(
    new Set(
      (options.duplicateIds || [])
        .map((n) => Math.trunc(Number(n)))
        .filter((n) => Number.isInteger(n) && n > 0),
    ),
  );

  if (!Number.isInteger(keeperId) || keeperId <= 0) {
    throw new InstitutionTaxonomyError("Valid keeper_id is required.", 400, "INVALID_KEEPER_ID");
  }
  if (duplicateIds.length === 0) {
    throw new InstitutionTaxonomyError(
      "At least one duplicate_id is required to merge.",
      400,
      "MISSING_DUPLICATE_IDS",
    );
  }
  if (duplicateIds.includes(keeperId)) {
    throw new InstitutionTaxonomyError(
      "keeper_id cannot also be present in duplicate_ids.",
      400,
      "SELF_MERGE_FORBIDDEN",
    );
  }

  const runMerge = async (
    exec: Pick<Client, "execute">["execute"],
  ) => {
    const allIds = [keeperId, ...duplicateIds];
    const placeholders = allIds.map(() => "?").join(", ");
    const res = await exec({
      sql: `SELECT * FROM institutions WHERE id IN (${placeholders})`,
      args: allIds,
    });
    const byId = new Map<number, InstitutionRecord>();
    for (const row of res.rows as Array<Record<string, unknown>>) {
      const mapped = mapInstitutionRow(row);
      byId.set(mapped.id, mapped);
    }

    const keeper = byId.get(keeperId);
    if (!keeper) {
      throw new InstitutionTaxonomyError(`Keeper institution #${keeperId} not found.`, 404, "NOT_FOUND");
    }
    const duplicates: InstitutionRecord[] = [];
    for (const dupId of duplicateIds) {
      const dup = byId.get(dupId);
      if (!dup) {
        throw new InstitutionTaxonomyError(`Duplicate institution #${dupId} not found.`, 404, "NOT_FOUND");
      }
      duplicates.push(dup);
    }

    const pickBest = <T extends string | null>(current: T, extractor: (d: InstitutionRecord) => T): T => {
      if (current && String(current).trim()) return current;
      for (const dup of duplicates) {
        const val = extractor(dup);
        if (val && String(val).trim()) return val;
      }
      return current;
    };

    const mergedAbbr = pickBest(keeper.abbreviation, (d) => d.abbreviation);
    const mergedOwnership = pickBest(keeper.ownership, (d) => d.ownership);
    const mergedType = pickBest(keeper.institution_type, (d) => d.institution_type);
    const mergedState = pickBest(keeper.state, (d) => d.state);
    const mergedLga = pickBest(keeper.lga, (d) => d.lga);
    const mergedCity = pickBest(keeper.city, (d) => d.city);
    const mergedOfficialSite = pickBest(keeper.official_website, (d) => d.official_website);
    const mergedRecruitUrl = pickBest(keeper.recruitment_url, (d) => d.recruitment_url);
    const mergedSourceName = pickBest(keeper.source_name, (d) => d.source_name);
    const mergedAgencySlug = pickBest(keeper.agency_slug, (d) => d.agency_slug);
    const mergedLogoUrl = pickBest(keeper.logo_url, (d) => d.logo_url);
    const mergedNotes = pickBest(keeper.accreditation_notes, (d) => d.accreditation_notes);
    const mergedReviewStatus =
      keeper.review_status === "approved" || duplicates.some((d) => d.review_status === "approved")
        ? "approved"
        : keeper.review_status;

    const nextQuality = computeInstitutionQualityScore({
      source_url: keeper.source_url,
      official_website: mergedOfficialSite,
      state: mergedState,
      city: mergedCity,
      lga: mergedLga,
      abbreviation: mergedAbbr,
      ownership: mergedOwnership,
      accreditation_notes: mergedNotes,
    });

    const dupPlaceholders = duplicateIds.map(() => "?").join(", ");
    await exec({
      sql: `DELETE FROM institutions WHERE id IN (${dupPlaceholders})`,
      args: duplicateIds,
    });

    const upd = await exec({
      sql: `UPDATE institutions
            SET abbreviation = ?,
                ownership = ?,
                institution_type = ?,
                state = ?,
                lga = ?,
                city = ?,
                official_website = ?,
                recruitment_url = ?,
                source_name = ?,
                agency_slug = ?,
                logo_url = ?,
                accreditation_notes = ?,
                review_status = ?,
                quality_score = ?,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
            RETURNING *`,
      args: [
        mergedAbbr,
        mergedOwnership,
        mergedType,
        mergedState,
        mergedLga,
        mergedCity,
        mergedOfficialSite,
        mergedRecruitUrl,
        mergedSourceName,
        mergedAgencySlug,
        mergedLogoUrl,
        mergedNotes,
        mergedReviewStatus,
        nextQuality,
        keeperId,
      ],
    });
    void options.actor;
    return {
      keeper: mapInstitutionRow(upd.rows[0] as Record<string, unknown>),
      merged_ids: duplicateIds,
      before_keeper: keeper,
      before_duplicates: duplicates,
    };
  };

  if (typeof dbClient.transaction === "function") {
    const tx = await dbClient.transaction("write");
    try {
      const result = await runMerge((stmt) => tx.execute(stmt));
      await tx.commit();
      return result;
    } catch (err) {
      await tx.rollback().catch(() => {});
      throw err;
    }
  }
  return runMerge((stmt) => dbClient.execute(stmt));
}

export async function batchPublishEligibleTierA(
  dbClient: Pick<Client, "execute">,
  options?: { ids?: number[]; dryRun?: boolean },
): Promise<{
  published_count: number;
  skipped_thin_count: number;
  published_ids: number[];
  skipped: Array<{ id: number; name: string; blockers: string[] }>;
}> {
  await ensureGate2aSchema(dbClient);
  const specificIds = Array.isArray(options?.ids)
    ? options!.ids.map((n) => Math.trunc(Number(n))).filter((n) => n > 0)
    : [];

  const res =
    specificIds.length > 0
      ? await dbClient.execute({
          sql: `SELECT * FROM institutions WHERE id IN (${specificIds.map(() => "?").join(", ")})`,
          args: specificIds,
        })
      : await dbClient.execute(
          "SELECT * FROM institutions WHERE review_status = 'approved' AND COALESCE(is_published, 0) = 0",
        );

  const candidates = (res.rows as Array<Record<string, unknown>>).map(mapInstitutionRow);
  const publishIds: number[] = [];
  const skipped: Array<{ id: number; name: string; blockers: string[] }> = [];

  for (const row of candidates) {
    if (row.is_published) continue;
    if (row.publish_eligible) {
      publishIds.push(row.id);
    } else {
      skipped.push({
        id: row.id,
        name: row.name,
        blockers: row.publish_blockers,
      });
    }
  }

  if (!options?.dryRun && publishIds.length > 0) {
    const placeholders = publishIds.map(() => "?").join(", ");
    await dbClient.execute({
      sql: `UPDATE institutions SET is_published = 1, updated_at = CURRENT_TIMESTAMP WHERE id IN (${placeholders})`,
      args: publishIds,
    });
  }

  return {
    published_count: publishIds.length,
    skipped_thin_count: skipped.length,
    published_ids: publishIds,
    skipped: skipped.slice(0, 50),
  };
}

export async function getInstitutionDataQualityReport(
  dbClient: Pick<Client, "execute">,
): Promise<InstitutionQualityReport> {
  await ensureGate2aSchema(dbClient);
  const [rowsRes, duplicates] = await Promise.all([
    dbClient.execute("SELECT * FROM institutions ORDER BY quality_score ASC, id ASC"),
    detectInstitutionDuplicates(dbClient),
  ]);
  const allRows = (rowsRes.rows as Array<Record<string, unknown>>).map(mapInstitutionRow);

  const missingWebsite: InstitutionRecord[] = [];
  const missingState: InstitutionRecord[] = [];
  const missingLga: InstitutionRecord[] = [];
  const missingLogo: InstitutionRecord[] = [];
  const thinApproved: InstitutionRecord[] = [];
  const publishReadyTierA: InstitutionRecord[] = [];

  let approved = 0;
  let pending = 0;
  let rejected = 0;
  let published = 0;
  let missingOwnership = 0;
  let missingAgencyLink = 0;
  const tierCounts = { A: 0, B: 0, C: 0 };

  for (const row of allRows) {
    if (row.review_status === "approved") approved++;
    else if (row.review_status === "rejected") rejected++;
    else pending++;

    if (row.is_published) published++;
    tierCounts[row.publishing_tier]++;

    if (!row.official_website) missingWebsite.push(row);
    if (!normalizeInstitutionState(row.state) && row.category !== "federal-mda" && row.category !== "research-specialist") {
      missingState.push(row);
    }
    if (!row.lga) missingLga.push(row);
    if (!row.ownership) missingOwnership++;
    if (!row.logo_url) missingLogo.push(row);
    if (!row.agency_slug) missingAgencyLink++;

    if (row.review_status === "approved" && !row.publish_eligible) {
      thinApproved.push(row);
    }
    if (row.publish_eligible && !row.is_published) {
      publishReadyTierA.push(row);
    }
  }

  return {
    generated_at: new Date().toISOString(),
    summary: {
      total: allRows.length,
      approved,
      pending,
      rejected,
      published,
      tier_counts: tierCounts,
      missing_official_website: missingWebsite.length,
      missing_state: missingState.length,
      missing_lga: missingLga.length,
      missing_ownership: missingOwnership,
      missing_logo: missingLogo.length,
      missing_agency_link: missingAgencyLink,
      thin_approved_count: thinApproved.length,
      publish_ready_tier_a_count: publishReadyTierA.length,
      duplicate_groups_count: duplicates.length,
    },
    samples: {
      missing_website: missingWebsite.slice(0, 20),
      missing_state: missingState.slice(0, 20),
      missing_lga: missingLga.slice(0, 20),
      missing_logo: missingLogo.slice(0, 20),
      thin_approved: thinApproved.slice(0, 20),
      publish_ready_tier_a: publishReadyTierA.slice(0, 20),
    },
  };
}

export async function exportInstitutions(
  dbClient: Pick<Client, "execute">,
  filter: {
    search?: string;
    category?: string;
    state?: string;
    review_status?: string;
    tier?: string;
  },
  format: "csv" | "json",
): Promise<{ contentType: string; filename: string; body: string; count: number }> {
  await ensureGate2aSchema(dbClient);
  const clauses: string[] = [];
  const args: InValue[] = [];

  const rev = String(filter.review_status || "").toLowerCase().trim();
  if (rev === "approved" || rev === "pending" || rev === "rejected") {
    clauses.push("review_status = ?");
    args.push(rev);
  }
  if (filter.category) {
    clauses.push("category = ?");
    args.push(filter.category);
  }
  if (filter.state) {
    const variants = institutionStateQueryVariants(filter.state);
    if (variants.length > 0) {
      clauses.push(`LOWER(TRIM(COALESCE(state, ''))) IN (${variants.map(() => "?").join(", ")})`);
      args.push(...variants);
    }
  }
  if (filter.search) {
    const pattern = `%${escapeLike(filter.search.trim().toLowerCase())}%`;
    clauses.push(
      "(LOWER(name) LIKE ? ESCAPE '\\' OR LOWER(COALESCE(abbreviation, '')) LIKE ? ESCAPE '\\' OR LOWER(COALESCE(city, '')) LIKE ? ESCAPE '\\' OR LOWER(COALESCE(state, '')) LIKE ? ESCAPE '\\' OR LOWER(slug) LIKE ? ESCAPE '\\' OR LOWER(COALESCE(agency_slug, '')) LIKE ? ESCAPE '\\' OR LOWER(COALESCE(official_website, '')) LIKE ? ESCAPE '\\' OR LOWER(COALESCE(lga, '')) LIKE ? ESCAPE '\\')",
    );
    args.push(pattern, pattern, pattern, pattern, pattern, pattern, pattern, pattern);
  }

  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
  const res = await dbClient.execute({
    sql: `SELECT * FROM institutions ${whereSql} ORDER BY category_order ASC, name ASC LIMIT 5000`,
    args,
  });
  let rows = (res.rows as Array<Record<string, unknown>>).map(mapInstitutionRow);
  const tierFilter = String(filter.tier || "").toUpperCase().trim();
  if (tierFilter === "A" || tierFilter === "B" || tierFilter === "C") {
    rows = rows.filter((r) => r.publishing_tier === tierFilter);
  }

  const dateTag = new Date().toISOString().slice(0, 10);
  if (format === "json") {
    const payload = {
      exported_at: new Date().toISOString(),
      count: rows.length,
      results: rows,
    };
    return {
      contentType: "application/json; charset=utf-8",
      filename: `recruitmentalert-institutions-${dateTag}.json`,
      body: JSON.stringify(payload, null, 2),
      count: rows.length,
    };
  }

  const header = [
    "id",
    "name",
    "abbreviation",
    "slug",
    "category",
    "ownership",
    "institution_type",
    "state",
    "lga",
    "city",
    "official_website",
    "recruitment_url",
    "source_url",
    "agency_slug",
    "review_status",
    "publishing_tier",
    "quality_score",
    "is_published",
  ];
  const lines = [
    header.join(","),
    ...rows.map((r) =>
      [
        r.id,
        r.name,
        r.abbreviation ?? "",
        r.slug,
        r.category,
        r.ownership ?? "",
        r.institution_type ?? "",
        r.state ?? "",
        r.lga ?? "",
        r.city ?? "",
        r.official_website ?? "",
        r.recruitment_url ?? "",
        r.source_url,
        r.agency_slug ?? "",
        r.review_status,
        r.publishing_tier,
        r.quality_score,
        r.is_published ? "1" : "0",
      ]
        .map(csvEscapeFormulaSafe)
        .join(","),
    ),
  ];

  return {
    contentType: "text/csv; charset=utf-8",
    filename: `recruitmentalert-institutions-${dateTag}.csv`,
    body: `${lines.join("\n")}\n`,
    count: rows.length,
  };
}

// ─── Unified Taxonomies Service & Read-Only Public Cache ─────────────────────

const TAXONOMY_CACHE_TTL_MS = 5 * 60 * 1000;
const taxonomyReadCache = new WeakMap<
  Pick<Client, "execute">,
  { rows: TaxonomyRecord[]; expiresAt: number }
>();

export function invalidateTaxonomyCache(dbClient?: Pick<Client, "execute">): void {
  if (dbClient) taxonomyReadCache.delete(dbClient);
}

function mapTaxonomyRow(raw: Record<string, unknown>): TaxonomyRecord {
  return {
    id: Number(raw.id),
    taxonomy_type: String(raw.taxonomy_type || "job_category") as TaxonomyType,
    slug: String(raw.slug || ""),
    name: String(raw.name || ""),
    parent_slug: raw.parent_slug ? String(raw.parent_slug) : null,
    description: String(raw.description || ""),
    seo_title: String(raw.seo_title || ""),
    seo_description: String(raw.seo_description || ""),
    hub_intro: String(raw.hub_intro || ""),
    icon_name: String(raw.icon_name || ""),
    sort_order: Number(raw.sort_order ?? 100),
    is_active: Number(raw.is_active ?? 1) === 1,
    metadata_json: String(raw.metadata_json || "{}"),
    updated_by: String(raw.updated_by || "System"),
    created_at: String(raw.created_at || ""),
    updated_at: String(raw.updated_at || ""),
  };
}

function defaultTaxonomyRecords(): TaxonomyRecord[] {
  return DEFAULT_TAXONOMY_SEEDS.map((s, idx) => ({
    id: idx + 1,
    taxonomy_type: s.taxonomy_type,
    slug: s.slug,
    name: s.name,
    parent_slug: s.parent_slug ?? null,
    description: s.description ?? "",
    seo_title: "",
    seo_description: "",
    hub_intro: "",
    icon_name: "",
    sort_order: s.sort_order,
    is_active: true,
    metadata_json: "{}",
    updated_by: "System",
    created_at: "",
    updated_at: "",
  }));
}

/**
 * Pure read-only public taxonomy lookup (ZERO DDL / writes, 5m per-client WeakMap cache).
 * Preserves live UX automatically by falling back cleanly to curated defaults if DB is unseeded.
 */
export async function getPublicTaxonomiesReadOnly(
  dbClient: Pick<Client, "execute">,
  filter?: { type?: string | null; parentSlug?: string | null },
): Promise<TaxonomyRecord[]> {
  const now = Date.now();
  const cachedTax = taxonomyReadCache.get(dbClient);
  let rows = cachedTax && cachedTax.expiresAt > now ? cachedTax.rows : null;

  if (!rows) {
    try {
      const res = await dbClient.execute(
        "SELECT * FROM taxonomies WHERE is_active = 1 ORDER BY taxonomy_type ASC, sort_order ASC, name ASC",
      );
      rows =
        res.rows.length > 0
          ? (res.rows as Array<Record<string, unknown>>).map(mapTaxonomyRow)
          : defaultTaxonomyRecords();
      taxonomyReadCache.set(dbClient, { rows, expiresAt: now + TAXONOMY_CACHE_TTL_MS });
    } catch {
      rows = defaultTaxonomyRecords();
    }
  }

  let filtered = rows;
  const rawType = String(filter?.type || "").trim().toLowerCase();
  if (rawType && (TAXONOMY_TYPES as readonly string[]).includes(rawType)) {
    filtered = filtered.filter((r) => r.taxonomy_type === rawType);
  }
  const rawParent = String(filter?.parentSlug || "").trim().toLowerCase();
  if (rawParent) {
    filtered = filtered.filter((r) => String(r.parent_slug || "").toLowerCase() === rawParent);
  }
  return filtered;
}

export async function listAdminTaxonomies(
  dbClient: Pick<Client, "execute"> & { batch?: Client["batch"] },
  filter?: {
    type?: string | null;
    parentSlug?: string | null;
    search?: string | null;
    active?: "all" | "active" | "inactive";
    page?: number | null;
    pageSize?: number | null;
  },
): Promise<{
  results: TaxonomyRecord[];
  counts_by_type: Record<string, number>;
  count: number;
  page: number;
  page_size: number;
  total_pages: number;
}> {
  await ensureTaxonomiesSeeded(dbClient);

  const allRes = await dbClient.execute(
    "SELECT * FROM taxonomies ORDER BY taxonomy_type ASC, sort_order ASC, name ASC",
  );
  const allRows = (allRes.rows as Array<Record<string, unknown>>).map(mapTaxonomyRow);
  const counts_by_type: Record<string, number> = {};
  for (const t of TAXONOMY_TYPES) counts_by_type[t] = 0;
  for (const r of allRows) {
    counts_by_type[r.taxonomy_type] = (counts_by_type[r.taxonomy_type] || 0) + 1;
  }

  let filtered = allRows;
  const rawType = String(filter?.type || "").trim().toLowerCase();
  if (rawType) {
    if (!(TAXONOMY_TYPES as readonly string[]).includes(rawType)) {
      throw new InstitutionTaxonomyError(`Unknown taxonomy type '${rawType}'.`, 400, "INVALID_TAXONOMY_TYPE");
    }
    filtered = filtered.filter((r) => r.taxonomy_type === rawType);
  }
  const parentSlug = String(filter?.parentSlug || "").trim().toLowerCase();
  if (parentSlug) {
    filtered = filtered.filter((r) => String(r.parent_slug || "").toLowerCase() === parentSlug);
  }
  const activeFilter = filter?.active || "all";
  if (activeFilter === "active") filtered = filtered.filter((r) => r.is_active);
  else if (activeFilter === "inactive") filtered = filtered.filter((r) => !r.is_active);

  const search = String(filter?.search || "").trim().toLowerCase();
  if (search) {
    filtered = filtered.filter(
      (r) =>
        r.name.toLowerCase().includes(search) ||
        r.slug.toLowerCase().includes(search) ||
        r.description.toLowerCase().includes(search),
    );
  }

  const count = filtered.length;
  const requestedSize = Number(filter?.pageSize);
  const pageSize = Number.isFinite(requestedSize) && requestedSize > 0
    ? Math.min(200, Math.max(1, Math.floor(requestedSize)))
    : Math.max(1, count);
  const totalPages = Math.max(1, Math.ceil(count / pageSize));
  const requestedPage = Number(filter?.page);
  const page = Math.min(totalPages, Math.max(1, Math.floor(requestedPage) || 1));
  const results = filtered.slice((page - 1) * pageSize, page * pageSize);
  return { results, counts_by_type, count, page, page_size: pageSize, total_pages: totalPages };
}

async function assertValidTaxonomyParent(
  dbClient: Pick<Client, "execute">,
  taxonomyType: TaxonomyType,
  parentSlug: string | null,
): Promise<void> {
  if (taxonomyType !== "lga") return;
  if (!parentSlug) {
    throw new InstitutionTaxonomyError(
      "LGA entries require parent_slug matching a valid Nigerian state slug (e.g. kaduna, lagos, fct).",
      400,
      "MISSING_PARENT_STATE",
    );
  }
  const stateExists = await dbClient.execute({
    sql: "SELECT 1 FROM taxonomies WHERE taxonomy_type = 'state' AND slug = ? LIMIT 1",
    args: [parentSlug],
  });
  const knownDefault = NIGERIAN_STATES.some((s) => stateSlug(s) === parentSlug);
  if (stateExists.rows.length === 0 && !knownDefault) {
    throw new InstitutionTaxonomyError(
      `Unknown parent state slug '${parentSlug}' for LGA.`,
      400,
      "INVALID_PARENT_STATE",
    );
  }
}

export async function createTaxonomy(
  dbClient: Pick<Client, "execute"> & { batch?: Client["batch"] },
  input: Record<string, unknown>,
  actor: string,
): Promise<TaxonomyRecord> {
  await ensureTaxonomiesSeeded(dbClient);

  const rawType = String(input.taxonomy_type || "").trim().toLowerCase();
  if (!(TAXONOMY_TYPES as readonly string[]).includes(rawType)) {
    throw new InstitutionTaxonomyError(
      `taxonomy_type must be one of: ${TAXONOMY_TYPES.join(", ")}.`,
      400,
      "INVALID_TAXONOMY_TYPE",
    );
  }
  const taxonomyType = rawType as TaxonomyType;

  const name = String(input.name || "").replace(/\s+/g, " ").trim();
  if (name.length < 2 || name.length > 120 || hasDisallowedHtmlOrEmDash(name)) {
    throw new InstitutionTaxonomyError(
      "Taxonomy name must be 2–120 characters without HTML or em dashes.",
      400,
      "INVALID_NAME",
    );
  }

  const parentSlug = input.parent_slug
    ? makeSlug(String(input.parent_slug)).slice(0, 80) || null
    : null;
  await assertValidTaxonomyParent(dbClient, taxonomyType, parentSlug);

  const baseSlug =
    String(input.slug || "").trim()
      ? makeSlug(String(input.slug))
      : taxonomyType === "lga" && parentSlug
        ? `${parentSlug}-${makeSlug(name)}`
        : makeSlug(name);

  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(baseSlug) || baseSlug.length > 100) {
    throw new InstitutionTaxonomyError(
      "Slug must contain lowercase alphanumeric words separated by hyphens.",
      400,
      "INVALID_SLUG",
    );
  }

  const dupCheck = await dbClient.execute({
    sql: "SELECT id FROM taxonomies WHERE taxonomy_type = ? AND slug = ? LIMIT 1",
    args: [taxonomyType, baseSlug],
  });
  if (dupCheck.rows.length > 0) {
    throw new InstitutionTaxonomyError(
      `A ${taxonomyType} taxonomy with slug '${baseSlug}' already exists.`,
      409,
      "DUPLICATE_TAXONOMY_SLUG",
    );
  }

  const description = String(input.description || "").replace(/\s+/g, " ").trim().slice(0, 500);
  const seoTitle = String(input.seo_title || "").replace(/\s+/g, " ").trim().slice(0, 160);
  const seoDescription = String(input.seo_description || "").replace(/\s+/g, " ").trim().slice(0, 320);
  const hubIntro = String(input.hub_intro || "").trim().slice(0, 1000);
  const iconName = String(input.icon_name || "").trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40);

  for (const field of [description, seoTitle, seoDescription, hubIntro]) {
    if (hasDisallowedHtmlOrEmDash(field)) {
      throw new InstitutionTaxonomyError(
        "Taxonomy copy and SEO fields cannot contain script tags or em dashes.",
        400,
        "DISALLOWED_COPY",
      );
    }
  }

  const sortOrder = Math.max(0, Math.min(9999, Math.trunc(Number(input.sort_order ?? 100) || 100)));
  const isActive = input.is_active === false || Number(input.is_active) === 0 ? 0 : 1;

  const ins = await dbClient.execute({
    sql: `INSERT INTO taxonomies (
            taxonomy_type, slug, name, parent_slug, description, seo_title, seo_description,
            hub_intro, icon_name, sort_order, is_active, updated_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
          RETURNING *`,
    args: [
      taxonomyType,
      baseSlug,
      name,
      parentSlug,
      description,
      seoTitle,
      seoDescription,
      hubIntro,
      iconName,
      sortOrder,
      isActive,
      actor,
    ],
  });
  invalidateTaxonomyCache(dbClient);
  return mapTaxonomyRow(ins.rows[0] as Record<string, unknown>);
}

/**
 * Bulk LGA import from an authoritative dataset supplied by admin.
 * Nigeria has 774 LGAs; the bundled seed is a partial starter set, so the
 * full list must come from a verified source, never invented in code.
 * Items: [{ state: "Kaduna" | "kaduna", lga: "Chikun" }]. Existing slugs
 * are skipped, unknown states and invalid names are reported per item.
 */
export async function importLgaTaxonomies(
  dbClient: Pick<Client, "execute"> & { batch?: Client["batch"] },
  items: unknown,
  actor: string,
): Promise<{ created: number; skipped_existing: number; errors: string[]; total_lgas: number }> {
  await ensureTaxonomiesSeeded(dbClient);
  if (!Array.isArray(items) || items.length === 0 || items.length > 1000) {
    throw new InstitutionTaxonomyError(
      "items must be an array of 1 to 1000 {state, lga} entries.",
      400,
      "INVALID_LGA_IMPORT",
    );
  }
  const stateBySlug = new Map(NIGERIAN_STATES.map((name) => [stateSlug(name), name]));
  const stateByName = new Map(NIGERIAN_STATES.map((name) => [name.toLowerCase(), name]));
  let created = 0;
  let skipped = 0;
  const errors: string[] = [];
  for (const raw of items) {
    const item = (raw ?? {}) as Record<string, unknown>;
    const rawState = String(item.state || "").trim();
    const stateName = stateBySlug.get(makeSlug(rawState)) || stateByName.get(rawState.toLowerCase());
    const lgaName = String(item.lga || item.name || "").replace(/\s+/g, " ").trim();
    if (!stateName) {
      errors.push(`Unknown state: ${rawState || "(blank)"}`);
      continue;
    }
    if (lgaName.length < 2 || lgaName.length > 120 || hasDisallowedHtmlOrEmDash(lgaName)) {
      errors.push(`Invalid LGA name for ${stateName}: ${lgaName || "(blank)"}`);
      continue;
    }
    const parentSlug = stateSlug(stateName);
    const slug = `${parentSlug}-${makeSlug(lgaName)}`;
    const ins = await dbClient.execute({
      sql: `INSERT INTO taxonomies (
              taxonomy_type, slug, name, parent_slug, description, seo_title, seo_description,
              hub_intro, icon_name, sort_order, is_active, updated_by, created_at, updated_at
            ) VALUES ('lga', ?, ?, ?, ?, '', '', '', '', 100, 1, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
            ON CONFLICT(taxonomy_type, slug) DO NOTHING
            RETURNING id`,
      args: [
        slug,
        lgaName,
        parentSlug,
        `${lgaName} Local Government Area in ${stateName === "FCT" ? "FCT Abuja" : `${stateName} State`}.`,
        actor,
      ],
    }).catch(async () => {
      // Older schema without the unique index: fall back to check-then-insert.
      const dup = await dbClient.execute({
        sql: "SELECT id FROM taxonomies WHERE taxonomy_type = 'lga' AND slug = ? LIMIT 1",
        args: [slug],
      });
      if (dup.rows.length > 0) return { rows: [] as unknown[] };
      return dbClient.execute({
        sql: `INSERT INTO taxonomies (
                taxonomy_type, slug, name, parent_slug, description, seo_title, seo_description,
                hub_intro, icon_name, sort_order, is_active, updated_by, created_at, updated_at
              ) VALUES ('lga', ?, ?, ?, ?, '', '', '', '', 100, 1, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
              RETURNING id`,
        args: [
          slug,
          lgaName,
          parentSlug,
          `${lgaName} Local Government Area in ${stateName === "FCT" ? "FCT Abuja" : `${stateName} State`}.`,
          actor,
        ],
      });
    });
    if (ins.rows.length > 0) created++;
    else skipped++;
  }
  invalidateTaxonomyCache(dbClient);
  const totalRes = await dbClient.execute(
    "SELECT COUNT(*) AS c FROM taxonomies WHERE taxonomy_type = 'lga'",
  );
  return {
    created,
    skipped_existing: skipped,
    errors: errors.slice(0, 50),
    total_lgas: Number((totalRes.rows[0] as Record<string, unknown>)?.c ?? 0),
  };
}

export async function updateTaxonomy(
  dbClient: Pick<Client, "execute"> & { batch?: Client["batch"] },
  id: number,
  patch: Record<string, unknown>,
  actor: string,
): Promise<{ before: TaxonomyRecord; after: TaxonomyRecord }> {
  await ensureTaxonomiesSeeded(dbClient);
  const existingRes = await dbClient.execute({
    sql: "SELECT * FROM taxonomies WHERE id = ? LIMIT 1",
    args: [id],
  });
  if (existingRes.rows.length === 0) {
    throw new InstitutionTaxonomyError("Taxonomy entry not found.", 404, "NOT_FOUND");
  }
  const before = mapTaxonomyRow(existingRes.rows[0] as Record<string, unknown>);

  const nextName =
    patch.name !== undefined
      ? String(patch.name || "").replace(/\s+/g, " ").trim()
      : before.name;
  if (nextName.length < 2 || nextName.length > 120 || hasDisallowedHtmlOrEmDash(nextName)) {
    throw new InstitutionTaxonomyError(
      "Taxonomy name must be 2–120 characters without HTML or em dashes.",
      400,
      "INVALID_NAME",
    );
  }

  const nextParentSlug =
    patch.parent_slug !== undefined
      ? (String(patch.parent_slug || "").trim() ? makeSlug(String(patch.parent_slug)) : null)
      : before.parent_slug;
  await assertValidTaxonomyParent(dbClient, before.taxonomy_type, nextParentSlug);

  const nextSlug =
    patch.slug !== undefined ? makeSlug(String(patch.slug || "")) : before.slug;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(nextSlug) || nextSlug.length > 100) {
    throw new InstitutionTaxonomyError("Invalid taxonomy slug.", 400, "INVALID_SLUG");
  }
  if (nextSlug !== before.slug) {
    const dupCheck = await dbClient.execute({
      sql: "SELECT id FROM taxonomies WHERE taxonomy_type = ? AND slug = ? AND id != ? LIMIT 1",
      args: [before.taxonomy_type, nextSlug, id],
    });
    if (dupCheck.rows.length > 0) {
      throw new InstitutionTaxonomyError(
        `A ${before.taxonomy_type} taxonomy with slug '${nextSlug}' already exists.`,
        409,
        "DUPLICATE_TAXONOMY_SLUG",
      );
    }
  }

  const nextDescription =
    patch.description !== undefined
      ? String(patch.description || "").replace(/\s+/g, " ").trim().slice(0, 500)
      : before.description;
  const nextSeoTitle =
    patch.seo_title !== undefined
      ? String(patch.seo_title || "").replace(/\s+/g, " ").trim().slice(0, 160)
      : before.seo_title;
  const nextSeoDesc =
    patch.seo_description !== undefined
      ? String(patch.seo_description || "").replace(/\s+/g, " ").trim().slice(0, 320)
      : before.seo_description;
  const nextHubIntro =
    patch.hub_intro !== undefined
      ? String(patch.hub_intro || "").trim().slice(0, 1000)
      : before.hub_intro;
  const nextIcon =
    patch.icon_name !== undefined
      ? String(patch.icon_name || "").trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40)
      : before.icon_name;

  for (const field of [nextDescription, nextSeoTitle, nextSeoDesc, nextHubIntro]) {
    if (hasDisallowedHtmlOrEmDash(field)) {
      throw new InstitutionTaxonomyError(
        "Taxonomy copy and SEO fields cannot contain script tags or em dashes.",
        400,
        "DISALLOWED_COPY",
      );
    }
  }

  const nextOrder =
    patch.sort_order !== undefined
      ? Math.max(0, Math.min(9999, Math.trunc(Number(patch.sort_order) || 100)))
      : before.sort_order;
  const nextActive =
    patch.is_active !== undefined
      ? patch.is_active === true || Number(patch.is_active) === 1
      : before.is_active;

  const upd = await dbClient.execute({
    sql: `UPDATE taxonomies
          SET slug = ?,
              name = ?,
              parent_slug = ?,
              description = ?,
              seo_title = ?,
              seo_description = ?,
              hub_intro = ?,
              icon_name = ?,
              sort_order = ?,
              is_active = ?,
              updated_by = ?,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
          RETURNING *`,
    args: [
      nextSlug,
      nextName,
      nextParentSlug,
      nextDescription,
      nextSeoTitle,
      nextSeoDesc,
      nextHubIntro,
      nextIcon,
      nextOrder,
      nextActive ? 1 : 0,
      actor,
      id,
    ],
  });
  invalidateTaxonomyCache(dbClient);
  return {
    before,
    after: mapTaxonomyRow(upd.rows[0] as Record<string, unknown>),
  };
}

export async function deleteTaxonomy(
  dbClient: Pick<Client, "execute"> & { batch?: Client["batch"] },
  id: number,
): Promise<TaxonomyRecord> {
  await ensureTaxonomiesSeeded(dbClient);
  const existingRes = await dbClient.execute({
    sql: "SELECT * FROM taxonomies WHERE id = ? LIMIT 1",
    args: [id],
  });
  if (existingRes.rows.length === 0) {
    throw new InstitutionTaxonomyError("Taxonomy entry not found.", 404, "NOT_FOUND");
  }
  const before = mapTaxonomyRow(existingRes.rows[0] as Record<string, unknown>);
  await dbClient.execute({ sql: "DELETE FROM taxonomies WHERE id = ?", args: [id] });
  invalidateTaxonomyCache(dbClient);
  return before;
}

export { normalizeInstitutionStates };
