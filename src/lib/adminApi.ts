/**
 * RecruitmentAlert Admin API Client Module
 * Communicates with /api/v1/admin/* endpoints using HttpOnly session cookies
 * (`credentials: "include"`). Access/refresh JWTs are never persisted to localStorage.
 */

const DEFAULT_BACKEND_URL = "";
const BASE_HOST = (typeof import.meta !== "undefined" && import.meta.env?.VITE_API_BASE_URL) || DEFAULT_BACKEND_URL;
const ADMIN_API_BASE = `${BASE_HOST ? BASE_HOST.replace(/\/$/, "") : ""}/api/v1/admin`;

// ─── Interfaces ────────────────────────────────────────────────────────────────

export interface AdminUser {
  id: number;
  username: string;
  email: string;
  first_name?: string;
  last_name?: string;
  is_staff?: boolean;
  is_superuser: boolean;
  role?: "super_admin" | "administrator" | "editor" | "content_manager" | "read_only";
  role_label?: string;
  permissions?: string[];
  mfa_enabled?: boolean;
}

export interface AdminStaffRecord {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  is_active: boolean;
  is_superuser: boolean;
  role: "super_admin" | "administrator" | "editor" | "content_manager" | "read_only";
  role_label: string;
  mfa_enabled: boolean;
  last_login: string | null;
  date_joined: string | null;
  role_updated_at: string | null;
}

export type AdminLoginResponse =
  | {
      mfa_required: true;
      mfa_challenge: string;
      detail: string;
    }
  | {
      mfa_required?: false;
      // Optional: preferred delivery is HttpOnly cookies only, with no
      // tokens in JSON. Refresh is never returned to callers.
      access?: string;
      user: AdminUser;
      session_id?: string;
    };

export interface AdminMfaStatus {
  enabled: boolean;
  recovery_codes_remaining: number;
  enabled_at: string | null;
  updated_at: string | null;
}

export interface AdminMfaSetupResponse {
  secret: string;
  otpauth_uri: string;
  issuer: string;
  account: string;
  detail: string;
}

export interface AdminSessionRecord {
  id: string;
  family_id: string;
  ip_address: string | null;
  user_agent: string | null;
  created_at: string;
  last_used_at: string | null;
  expires_at: string;
  is_current: boolean;
}

export interface AdminUserRecord {
  id: string;
  raw_id: number;
  user_type: "WEB" | "TELEGRAM" | "KEYWORD_SUBSCRIBER";
  auth_provider?: string;
  platform?: string;
  email: string | null;
  display_name: string;
  username?: string;
  telegram_id?: number | null;
  query_text?: string;
  is_staff?: boolean;
  is_superuser?: boolean;
  is_active: boolean;
  state?: string;
  email_alerts_enabled?: boolean;
  date_joined: string | null;
  last_login: string | null;
}

export interface AdminStaffInvitationRecord {
  id: number;
  email: string;
  role: "administrator" | "editor" | "content_manager" | "read_only";
  roleLabel: string;
  status: "pending" | "accepted" | "revoked" | "expired";
  invitedById: number;
  invitedByUsername: string;
  note: string;
  expiresAt: string;
  acceptedUserId: number | null;
  acceptedAt: string | null;
  revokedByUsername: string | null;
  revokedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminStepUpStatus {
  active: boolean;
  mfa_enabled: boolean;
  method: "mfa_totp" | "mfa_recovery" | "password" | null;
  expires_at: string | null;
}

export interface AdminInvitePreview {
  valid: true;
  emailMasked: string;
  role: "administrator" | "editor" | "content_manager" | "read_only";
  roleLabel: string;
  expiresAt: string;
  invitedByUsername: string;
  note: string;
  existingAccount: boolean;
}

export function isStepUpRequiredError(
  err: unknown,
): { required: true; mfaEnabled: boolean; message: string } | { required: false } {
  if (!err || typeof err !== "object") return { required: false };
  const record = err as { status?: number; message?: string; data?: { code?: string; mfa_enabled?: boolean; error?: string; detail?: string } };
  if (record.status === 403 && record.data?.code === "STEP_UP_REQUIRED") {
    return {
      required: true,
      mfaEnabled: Boolean(record.data.mfa_enabled),
      message: String(record.data.error || record.data.detail || record.message || "Recent re-authentication required."),
    };
  }
  return { required: false };
}

export interface AdminBlogPostRecord {
  id: number;
  title: string;
  slug: string;
  excerpt: string;
  meta_description?: string;
  content: string;
  category: string;
  author: string;
  read_time: string;
  published_date?: string;
  cover_image?: string | null;
  cover_data_url?: string;
  is_published: boolean;
  workflow_status?: string;
  scheduled_publish_at?: string | null;
  created_by?: string | null;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  created_at: string;
  updated_at?: string;
  create_redirect?: boolean;
  redirect_created?: { id: number; sourcePath: string; targetPath: string; statusCode: number } | null;
}

export interface VisitorStats {
  active_online_visitors: number;
  visitors_today: number;
  page_views_today: number;
  all_time_visitors: number;
  bot_hits_today?: number;
  human_hits_today?: number;
  has_data?: boolean;
  is_demo_mode?: boolean;
}

export interface AdminUserStats {
  total_web_users: number;
  active_web_users: number;
  new_web_users_today: number;
  total_telegram_subscribers: number;
  active_telegram_subscribers: number;
  total_keyword_subscribers: number;
  active_keyword_subscriptions: number;
  visitor_stats?: VisitorStats;
}

export interface AdminAlert {
  id: number;
  title: string;
  agency: { name: string; acronym: string } | null;
  portal: { name: string; url: string } | null;
  agency_name: string;
  agency_acronym: string;
  portal_name: string;
  portal_url: string;
  deadline: string;
  location_state: string;
  location: string;
  description: string;
  closing_date: string | null;
  positions: string;
  requirements: string;
  source_url: string;
  content_excerpt: string;
  trust_score: number;
  trust_score_overridden_by: string | null;
  trust_score_overridden_at: string | null;
  ai_classification: "REAL" | "FAKE" | "UNCERTAIN";
  ai_confidence: number;
  ai_red_flags: string[];
  status: "PENDING" | "APPROVED" | "REJECTED" | "HELD" | "SUPERSEDED";
  event_type: string;

  is_verified: boolean;
  verified_by: string | null;
  verified_by_id?: number | null;
  verified_at: string | null;
  workflow_status?: string;
  scheduled_publish_at?: string | null;
  cloned_from_alert_id?: number | null;
  application_tracks?: Array<{ label: string; url: string; steps?: string; method?: string }>;
  created_by?: string | null;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  published_by?: string | null;
  evidence_notes?: string;
  evidence_snapshot?: string;
  exception_reason?: string;
  trust_breakdown?: AdminTrustScoreBreakdown;
  admin_notes: string;
  cover_image?: string | null;
  apply_url?: string | null;
  original_published_date?: string | null;
  last_checked_at?: string | null;
  positions_summary?: string | null;
  seo_title?: string | null;
  seo_description?: string | null;
  intro?: string | null;
  agency_id?: number | null;
  report_count: number;
  created_at: string;
  recruitment_event: {
    event_id: string;
    fingerprint: string;
    event_type: string;
  } | null;
}

export interface AdminAlertStats {
  pending_count: number;
  approved_today: number;
  rejected_today: number;
  approved_total?: number;
  rejected_total?: number;
  held_count?: number;
  superseded_count?: number;
  avg_review_time_minutes: number;
  oldest_pending_age_hours: number;
}

export interface AdminRecentAlert {
  id: number;
  title: string;
  status: AdminAlert["status"];
  created_at: string;
  agency_name: string;
  agency: { name: string; acronym: string };
}

export interface AdminContentAudit {
  checked_at: string;
  published: number;
  approved_total?: number;
  open_verified?: number;
  closed?: number;
  approved_not_public?: Array<{ id: number; ref: string; title: string; public_status: string }>;
  issues: Array<{ ref: string; risk: string; issue: string }>;
  note: string;
}

export interface AdminDashboardBootstrap {
  user: AdminUser;
  user_stats: AdminUserStats | null;
  alert_stats: AdminAlertStats | null;
  agency_count: number | null;
  recent_alerts: AdminRecentAlert[];
  content_audit: AdminContentAudit | null;
  errors: Record<string, string>;
}

export interface AdminDomainVerification {
  id: number;
  agency_id: number;
  agency_name: string;
  agency_acronym: string;
  agency_slug: string;
  domain: string;
  status: "pending" | "approved" | "rejected" | "revoked";
  submitted_by: string;
  submitted_at: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  evidence_url: string | null;
  evidence_notes: string | null;
  reason: string | null;
  updated_at: string;
}

export interface AdminInstitutionRecord {
  id: number;
  name: string;
  abbreviation?: string | null;
  slug: string;
  category: string;
  category_order: number;
  ownership?: string | null;
  state?: string | null;
  lga?: string | null;
  city?: string | null;
  official_website?: string | null;
  recruitment_url?: string | null;
  recruitment_status?: string | null;
  source_url: string;
  source_name?: string | null;
  last_checked_at?: string | null;
  agency_slug?: string | null;
  logo_url?: string | null;
  accreditation_notes?: string | null;
  review_status: "approved" | "pending" | "rejected";
  quality_score: number;
  is_published?: boolean;
  publish_eligible?: boolean;
  publish_blockers?: string[];
  institution_type?: string | null;
  publishing_tier: "A" | "B" | "C";
  created_at?: string;
  updated_at?: string;
}

export interface AdminInstitutionsResponse {
  results: AdminInstitutionRecord[];
  count: number;
  total: number;
  published_count?: number;
  page: number;
  page_size: number;
  total_pages: number;
  counts: Record<string, number>;
  tier_counts: { A: number; B: number; C: number };
  status_counts: Record<string, number>;
  states: string[];
}

export interface AdminAgency {
  id: number;
  name: string;
  acronym: string;
  slug: string;
  official_domains: string[];
  logo_url: string;
  logo_needs_dark_chip?: boolean;
  logo_is_wide?: boolean;
  category: string;
  is_active: boolean;
  description: string;
  vetted_score: number;
  avg_confidence_score: number;
  false_positives: number;
  scam_domains_blocked: number;
  subscriber_count: number;
  total_alerts_sent: number;
  portal_count: number;
  portal_url?: string;
  portal_id?: number | null;
  alert_count: number;
  created_at: string;
  updated_at: string;
}

export interface AdminStatusHub {
  id: number;
  agency_id: number | null;
  agency_name: string;
  agency_acronym: string;
  agency_slug: string;
  checked_date: string;
  checked_label: string;
  headline: string;
  summary: string;
  last_exercise: string;
  official_portal_label: string;
  official_portal_url: string;
  how_to_check: string;
  warning: string;
  next_step: string;
  applications_open: boolean;
  fee_answer: string;
  status_heading: string;
  candidate_hub: boolean;
  candidate_alert_heading: string;
  candidate_alert_text: string;
  portal_safety_text: string;
  closing_safety_text: string;
  seo_title: string;
  seo_description: string;
  guide_links: Array<{ slug: string; label: string }>;
  key_dates: Array<{ label: string; value: string; note?: string }>;
  fees: Array<{ label: string; value: string }>;
  official_links: Array<{ label: string; url: string; note: string }>;
  steps: string[];
  cover_image: string;
  cover_alt: string;
  faqs: Array<{ question: string; answer: string }>;
  related_slugs: string[];
  is_active: boolean;
  updated_by: string;
  created_at: string;
  updated_at: string;
}

export interface AdminSnapshot {
  id: number;
  portal: number;
  content_hash: string;
  status_code: number | null;
  response_time_ms: number | null;
  scrape_method_used: string;
  has_change: boolean;
  triggered_alert: boolean;
  created_at: string;
  timestamp: string;
}

export interface AdminLinkCheckRecord {
  id: number;
  entity_type: "alert" | "portal" | "agency_hub";
  entity_id: number;
  entity_title?: string | null;
  entity_ref?: string | null;
  agency_acronym?: string | null;
  target_url: string;
  check_kind: "official_link" | "portal_health";
  status: string;
  http_status: number | null;
  final_url: string | null;
  redirect_count: number;
  response_time_ms: number;
  error_message: string | null;
  checked_by: string;
  checked_at: string;
}

export interface AdminLinkCheckReport {
  summary: {
    total: number;
    ok: number;
    broken: number;
    blocked_ssrf: number;
  };
  results: AdminLinkCheckRecord[];
}

export interface AdminPortal {
  id: number;
  agency: number;
  agency_name: string;
  agency_acronym: string;
  name: string;
  url: string;
  scrape_method: string;
  check_interval_minutes: number;
  poll_interval: number;
  priority: string;
  is_active: boolean;
  health_status: string;
  status: string;
  location_state: string;
  last_checked_at: string | null;
  last_successful_check_at: string | null;
  last_change_detected_at: string | null;
  consecutive_failures: number;
  uptime_percentage: string | null;
  confidence: number;
  response_time_ms: number | null;
  tags: string[];
  country: string;
  notes: string;
  created_at: string;
  updated_at: string;
  recent_snapshots?: AdminSnapshot[];
}

export interface AdminSystemHealth {
  system_status: {
    agencies_online: number;
    agencies_offline: number;
    agencies_maintenance: number;
    total_agencies: number;
    total_checks_today: number;
    successful_checks_today: number;
    failed_checks_today: number;
    success_rate_today: number | null;
    agencies_unknown?: number;
    total_portals?: number;
    last_audit_at?: string | null;
    changes_detected_today: number;
    system_operational: boolean | null;
    visitor_stats?: VisitorStats;
  };
  portals_breakdown: Array<{
    id: number;
    name: string;
    agency_acronym: string;
    url: string;
    consecutive_failures: number;
    last_checked_at: string | null;
    last_successful_check_at: string | null;
    health_status: string;
    status: string;
    needs_attention: boolean;
    down_duration_seconds?: number;
    failing_over_24h?: boolean;
  }>;
  recent_failed_snapshots: Array<{
    id: number;
    portal_id: number | null;
    portal_name: string;
    agency_acronym: string;
    status_code: number | null;
    response_time_ms: number | null;
    error_detail: string;
    timestamp: string;
  }>;
  daily_trend_7_days: Array<{
    date: string;
    total_checks: number;
    successful_checks: number;
    failed_checks: number;
    success_rate: number;
  }>;
}

// ─── Session & Token Management (HttpOnly cookies primary, memory fallback) ────

let memoryAdminAccessToken: string | null = null;
let memoryAdminUser: AdminUser | null = null;

function clearLegacyAdminLocalStorageTokens() {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem("recruitmentalert_admin_access_token");
    localStorage.removeItem("recruitmentalert_admin_refresh_token");
    localStorage.removeItem("govalert_admin_access_token");
    localStorage.removeItem("govalert_admin_refresh_token");
    // Legacy persisted admin profile is deleted, never read back: the
    // profile now lives in memory + tab-scoped sessionStorage only.
    localStorage.removeItem("recruitmentalert_admin_user");
    localStorage.removeItem("govalert_admin_user");
  } catch {
    // ignore storage errors
  }
}

// Purge any legacy persisted admin tokens/profile as soon as this module
// loads in the browser. They are deliberately NOT migrated or replayed:
// admin renewal is HttpOnly-cookie only, so a pre-cookie legacy session
// simply signs in once more.
clearLegacyAdminLocalStorageTokens();

export const getAdminAccessToken = (): string | null => memoryAdminAccessToken;

/**
 * @deprecated Admin refresh tokens are never held by JS. Kept for call-site
 * compatibility; purges legacy storage and always returns null.
 */
export const getAdminRefreshToken = (): string | null => {
  clearLegacyAdminLocalStorageTokens();
  return null;
};

export const setAdminTokens = (access: string, _refresh?: string) => {
  memoryAdminAccessToken = access || null;
  // Never persist admin tokens in localStorage; backend sets HttpOnly cookies.
  clearLegacyAdminLocalStorageTokens();
};

export const setAdminUser = (user: AdminUser) => {
  memoryAdminUser = user;
  if (typeof window !== "undefined") {
    try {
      sessionStorage.setItem("recruitmentalert_admin_user", JSON.stringify(user));
      localStorage.removeItem("recruitmentalert_admin_user");
      localStorage.removeItem("govalert_admin_user");
    } catch {
      // ignore storage errors
    }
  }
};

export const getAdminUser = (): AdminUser | null => {
  clearLegacyAdminLocalStorageTokens();
  if (memoryAdminUser) return memoryAdminUser;
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem("recruitmentalert_admin_user");
    if (!raw) return null;
    memoryAdminUser = JSON.parse(raw);
    return memoryAdminUser;
  } catch {
    return null;
  }
};

export const clearAdminTokens = () => {
  memoryAdminAccessToken = null;
  memoryAdminUser = null;
  clearLegacyAdminLocalStorageTokens();
  if (typeof window !== "undefined") {
    try {
      sessionStorage.removeItem("recruitmentalert_admin_user");
      localStorage.removeItem("recruitmentalert_admin_user");
      localStorage.removeItem("govalert_admin_user");
    } catch {
      // ignore storage errors
    }
  }
};

export const isAdminAuthenticated = (): boolean => Boolean(memoryAdminAccessToken || getAdminUser());

// Shared in-flight refresh promise so concurrent admin 401s coalesce cleanly
let adminRefreshPromise: Promise<boolean> | null = null;
const ADMIN_FETCH_TIMEOUT_MS = 15_000;

// Layout sidebar poll + dashboard both need alert stats. Dedupe in-flight
// requests and reuse the result briefly so one page load pays one call.
let alertStatsCache: { value: AdminAlertStats; expiresAt: number } | null = null;
let alertStatsInFlight: Promise<AdminAlertStats> | null = null;
const ALERT_STATS_CLIENT_CACHE_MS = 15_000;
export function clearAdminAlertStatsCache(): void {
  alertStatsCache = null;
  alertStatsInFlight = null;
}

async function fetchWithAdminTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number = ADMIN_FETCH_TIMEOUT_MS,
): Promise<Response> {
  if (init.signal || typeof AbortController === "undefined") {
    return fetch(url, init);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

// ─── HTTP Request Helper ───────────────────────────────────────────────────────

async function adminRequest<T>(
  endpoint: string,
  options: RequestInit & { timeoutMs?: number } = {},
  isRetry = false,
  networkRetry = 0
): Promise<T | null> {
  const { timeoutMs, ...requestInit } = options;
  const token = getAdminAccessToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...((options.headers as Record<string, string>) || {}),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  try {
    const url = `${ADMIN_API_BASE}${endpoint}`;
    const res = await fetchWithAdminTimeout(
      url,
      {
        ...requestInit,
        credentials: "include",
        headers,
      },
      timeoutMs,
    );

    // 401 Unauthorized handling: coalesce concurrent refreshes and retry once
    if (res.status === 401 && !isRetry && !endpoint.includes("/auth/login")) {
      if (!adminRefreshPromise) {
        adminRefreshPromise = adminApi.refreshToken().then((refreshed) => Boolean(refreshed)).finally(() => {
          adminRefreshPromise = null;
        });
      }
      const refreshed = await adminRefreshPromise;
      if (refreshed) {
        return adminRequest<T>(endpoint, options, true);
      }
      clearAdminTokens();
      if (typeof window !== "undefined" && !window.location.pathname.includes("/admin/login")) {
        window.location.href = "/admin/login";
      }
      return null;
    }

    if (!res.ok) {
      const errData = await res.json().catch(() => null);
      const message = errData?.error || errData?.detail || `API Request Failed: ${res.status} ${res.statusText}`;
      console.warn(`Admin API Error (${endpoint}):`, message);
      return Promise.reject({ status: res.status, message, data: errData });
    }

    const data = await res.json();
    if (String(options.method || "GET").toUpperCase() !== "GET") {
      clearAdminAlertStatsCache();
    }
    return data;
  } catch (err: unknown) {
    const apiErr = err as { status?: number; message?: string; name?: string } | null;
    if (apiErr?.status) throw err;
    const method = String(options.method || "GET").toUpperCase();
    if (method === "GET" && networkRetry < 1) {
      // Cold serverless/Turso starts can exceed one timeout. GET is idempotent,
      // so retry once on the warm instance instead of showing false zeroes.
      await new Promise((resolve) => setTimeout(resolve, 750));
      return adminRequest<T>(endpoint, options, isRetry, networkRetry + 1);
    }
    console.warn(`Network error calling Admin API endpoint ${endpoint}:`, err);
    throw {
      status: 0,
      message:
        apiErr?.name === "AbortError"
          ? "Request timed out. Please check your connection."
          : apiErr?.message || "Network error. Server may be down.",
    };
  }
}

async function fetchAdminWithRefresh(url: string, init: RequestInit = {}): Promise<Response> {
  const exec = (token: string | null) => {
    const headers: Record<string, string> = {
      ...((init.headers as Record<string, string>) || {}),
    };
    if (token && token !== "cookie-refreshed") {
      headers.Authorization = `Bearer ${token}`;
    }
    return fetch(url, {
      ...init,
      credentials: "include",
      headers,
    });
  };
  let res = await exec(getAdminAccessToken());
  if (res.status === 401) {
    if (!adminRefreshPromise) {
      adminRefreshPromise = adminApi
        .refreshToken()
        .then((refreshed) => Boolean(refreshed))
        .finally(() => {
          adminRefreshPromise = null;
        });
    }
    const ok = await adminRefreshPromise;
    if (ok) {
      res = await exec(getAdminAccessToken());
    }
  }
  return res;
}

// ─── Admin API Object Methods ──────────────────────────────────────────────────

export const adminApi = {
  // Auth
  login: async (username: string, password: string): Promise<AdminLoginResponse> => {
    const res = await fetch(`${ADMIN_API_BASE}/auth/login/`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });

    const data = await res.json().catch(() => null);
    if (!res.ok) {
      if (res.status === 429) {
        throw new Error("Too many login attempts. Please wait a minute before trying again.");
      }
      let errDetail = data?.detail || "Invalid credentials or non-staff user.";
      if (typeof errDetail === "string" && errDetail.toLowerCase().includes("throttled")) {
        errDetail = "Too many login attempts. Please wait a minute before trying again.";
      }
      throw new Error(errDetail);
    }

    if (data?.mfa_required) {
      return data as AdminLoginResponse;
    }

    setAdminTokens(data.access || "");
    setAdminUser(data.user);
    // Never hand a refresh token back to callers.
    const { refresh: _refresh, ...safeData } = data;
    return safeData as AdminLoginResponse;
  },

  verifyMfa: async (
    mfa_challenge: string,
    code: string
  ): Promise<{ access?: string; user: AdminUser; session_id?: string }> => {
    const res = await fetch(`${ADMIN_API_BASE}/auth/mfa/verify/`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mfa_challenge, code }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(data?.detail || "Invalid authentication or recovery code.");
    }
    setAdminTokens(data.access || "");
    setAdminUser(data.user);
    const { refresh: _refresh, ...safeData } = data;
    return safeData;
  },

  refreshToken: async (): Promise<string | null> => {
    const runRefresh = async (): Promise<string | null> => {
      // Cross-tab guard: if a sibling tab rotated HttpOnly cookies within the last 4s,
      // reuse those fresh cookies instead of replaying an already-rotated refresh token.
      if (typeof window !== "undefined") {
        try {
          const lastAt = Number(localStorage.getItem("ra_admin_last_refresh_at") || "0");
          if (lastAt > 0 && Date.now() - lastAt < 4000) {
            return "cookie-refreshed";
          }
        } catch {
          // ignore storage errors
        }
      }
      // Cookie-only refresh: no refresh token is read from storage or sent
      // in the body. Legacy persisted tokens are purged, not replayed.
      clearLegacyAdminLocalStorageTokens();
      try {
        const res = await fetchWithAdminTimeout(`${ADMIN_API_BASE}/auth/refresh/`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        });

        if (!res.ok) return null;
        const data = await res.json().catch(() => null);
        if (data?.access || data?.ok || data?.user) {
          setAdminTokens(data.access || "");
          try {
            localStorage.setItem("ra_admin_last_refresh_at", String(Date.now()));
          } catch {
            // ignore
          }
          // Cookie-only success has no access token in JSON; the sentinel
          // tells callers to retry with cookies, not as a Bearer token.
          return data.access || "cookie-refreshed";
        }
        return null;
      } catch {
        return null;
      }
    };

    // Coordinate concurrent multi-tab refreshes via Web Locks API when available
    if (typeof navigator !== "undefined" && navigator.locks?.request) {
      return navigator.locks.request("ra_admin_refresh_lock", runRefresh);
    }
    return runRefresh();
  },

  getMe: async (): Promise<AdminUser | null> => {
    const me = await adminRequest<AdminUser>("/auth/me/");
    if (me) setAdminUser(me);
    return me;
  },

  logout: async () => {
    const token = getAdminAccessToken();
    try {
      await fetch(`${ADMIN_API_BASE}/auth/logout/`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
    } catch {
      // Proceed with local cleanup even if network fails
    }
    clearAdminTokens();
    if (typeof window !== "undefined") {
      window.location.href = "/admin/login";
    }
  },

  changePassword: async (old_password: string, new_password: string): Promise<{ detail: string }> => {
    const base = BASE_HOST ? BASE_HOST.replace(/\/$/, "") : "";
    const attempt = async (accessToken: string | null) =>
      fetch(`${base}/api/v1/auth/password/change/`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({ old_password, new_password }),
      });

    let res = await attempt(getAdminAccessToken());
    if (res.status === 401) {
      const fresh = await adminApi.refreshToken();
      if (fresh) res = await attempt(fresh === "cookie-refreshed" ? null : fresh);
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw { status: res.status, message: data?.detail || data?.error || "Failed to update password." };
    }
    if (data?.access) {
      setAdminTokens(data.access);
    }
    return data;
  },

  // MFA & Active Session Management
  getMfaStatus: async (): Promise<AdminMfaStatus> => {
    const res = await adminRequest<AdminMfaStatus>("/auth/mfa/status/");
    return res || { enabled: false, recovery_codes_remaining: 0, enabled_at: null, updated_at: null };
  },

  // Setup is a sensitive action: the server requires the current password,
  // and, when MFA is already enabled (authenticator replacement), a valid
  // current authenticator/recovery code as `current_code`.
  setupMfa: async (password: string, currentCode?: string): Promise<AdminMfaSetupResponse> => {
    const res = await adminRequest<AdminMfaSetupResponse>("/auth/mfa/setup/", {
      method: "POST",
      body: JSON.stringify({
        password,
        ...(currentCode?.trim() ? { current_code: currentCode.trim() } : {}),
      }),
    });
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  // Enabling also requires the current password, so a hijacked access token
  // alone cannot activate an attacker's authenticator.
  enableMfa: async (
    code: string,
    password: string
  ): Promise<{ detail: string; enabled: boolean; recovery_codes: string[] }> => {
    const res = await adminRequest<{ detail: string; enabled: boolean; recovery_codes: string[] }>("/auth/mfa/enable/", {
      method: "POST",
      body: JSON.stringify({ code, password }),
    });
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  disableMfa: async (password: string, code: string): Promise<{ detail: string; enabled: boolean }> => {
    const res = await adminRequest<{ detail: string; enabled: boolean }>("/auth/mfa/disable/", {
      method: "POST",
      body: JSON.stringify({ password, code }),
    });
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  regenerateRecoveryCodes: async (
    password: string,
    code: string
  ): Promise<{ detail: string; recovery_codes: string[] }> => {
    const res = await adminRequest<{ detail: string; recovery_codes: string[] }>("/auth/mfa/recovery-codes/", {
      method: "POST",
      body: JSON.stringify({ password, code }),
    });
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  getSessions: async (): Promise<{ results: AdminSessionRecord[]; count: number }> => {
    const res = await adminRequest<{ results: AdminSessionRecord[]; count: number }>("/auth/sessions/");
    return res || { results: [], count: 0 };
  },

  revokeSession: async (sessionId: string): Promise<{ detail: string; revoked_session_id: string }> => {
    const res = await adminRequest<{ detail: string; revoked_session_id: string }>(
      `/auth/sessions/${encodeURIComponent(sessionId)}/revoke/`,
      { method: "POST" }
    );
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  revokeAllSessions: async (): Promise<{ detail: string }> => {
    const res = await adminRequest<{ detail: string }>("/auth/sessions/revoke-all/", { method: "POST" });
    clearAdminTokens();
    return res || { detail: "All admin sessions revoked." };
  },

  getAnalytics: async (range: string): Promise<Record<string, unknown> | null> => {
    return adminRequest<Record<string, unknown>>(`/analytics?range=${encodeURIComponent(range)}`);
  },

  getScorecard: async (): Promise<AdminCeoScorecard | null> => {
    return adminRequest<AdminCeoScorecard>("/scorecard");
  },

  createRevenueEntry: async (payload: {
    period_date: string;
    source_label: string;
    amount_ngn: number;
    notes?: string;
  }): Promise<AdminRevenueEntry | null> => {
    const res = await adminRequest<{ ok: boolean; entry: AdminRevenueEntry }>("/scorecard/revenue", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return res?.entry ?? null;
  },

  deleteRevenueEntry: async (id: number): Promise<boolean> => {
    const res = await adminRequest<{ ok: boolean }>(`/scorecard/revenue/${id}`, {
      method: "DELETE",
    });
    return Boolean(res?.ok);
  },

  getBackups: async (): Promise<AdminBackupsSummary | null> => {
    return adminRequest<AdminBackupsSummary>("/backups");
  },

  recordBackupSnapshot: async (): Promise<AdminBackupSnapshot | null> => {
    const res = await adminRequest<{ ok: boolean; snapshot: AdminBackupSnapshot }>("/backups/snapshot", {
      method: "POST",
      body: JSON.stringify({}),
      // Full export build (13k+ rows, media bytes) exceeds the 15s default.
      timeoutMs: 60_000,
    });
    return res?.snapshot ?? null;
  },

  runBackupDryRun: async (snapshotId?: number): Promise<AdminBackupDryRunResult | null> => {
    try {
      return await adminRequest<AdminBackupDryRunResult>("/backups/dry-run", {
        method: "POST",
        body: JSON.stringify(snapshotId ? { snapshot_id: snapshotId } : {}),
        // Export build + isolated restore of every row; 15s default made
        // the dry-run toast fail while the server was still working.
        timeoutMs: 120_000,
      });
    } catch (err: unknown) {
      const e = err as { status?: number; data?: AdminBackupDryRunResult } | null;
      if (e?.status === 422 && e.data && typeof e.data === "object") {
        return e.data;
      }
      throw err;
    }
  },

  getFullBackupStatus: async (): Promise<AdminFullBackupStatus | null> => {
    const res = await adminRequest<{ full_backup: AdminFullBackupStatus }>(
      "/backups/full/status",
    );
    return res?.full_backup ?? null;
  },

  runFullBackup: async (): Promise<AdminFullBackupResult | null> => {
    return adminRequest<AdminFullBackupResult>("/backups/full/run", {
      method: "POST",
      body: JSON.stringify({}),
      timeoutMs: 120_000,
    });
  },

  downloadBackupExport: async (): Promise<{ filename: string; blob: Blob; sha256: string | null }> => {
    const res = await fetchAdminWithRefresh(`${ADMIN_API_BASE}/backups/export`, {
      method: "GET",
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err?.error || err?.detail || `Backup export failed (${res.status}).`);
    }
    const disp = res.headers.get("Content-Disposition") || "";
    const fnMatch = disp.match(/filename="([^"]+)"/i);
    const filename = fnMatch?.[1] || `recruitmentalert-backup-${new Date().toISOString().slice(0, 10)}.json`;
    const sha256 = res.headers.get("X-Backup-Sha256");
    const blob = await res.blob();
    return { filename, blob, sha256 };
  },

  // Dynamic SEO, Sitemap, Robots/llms, IndexNow & Cover Generation (Phase 4 Gate 2)
  getSeoConfig: async (): Promise<AdminSeoConfig | null> => {
    const res = await adminRequest<{ config: AdminSeoConfig }>("/seo");
    return res?.config ?? null;
  },

  updateSeoConfig: async (payload: Partial<AdminSeoConfig>): Promise<AdminSeoConfig | null> => {
    const res = await adminRequest<{ ok: boolean; config: AdminSeoConfig }>("/seo", {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    return res?.config ?? null;
  },

  regenerateSitemap: async (): Promise<{
    ok: boolean;
    url_count: number;
    generated_at: string | null;
    preview_bytes: number;
  } | null> => {
    return adminRequest("/seo/sitemap/regenerate", {
      method: "POST",
      body: JSON.stringify({}),
    });
  },

  submitIndexNow: async (urls: string[]): Promise<{
    ok: boolean;
    submitted_count: number;
    status_code: number;
    status_label: string;
    urls: string[];
  } | null> => {
    return adminRequest("/seo/indexnow/submit", {
      method: "POST",
      body: JSON.stringify({ urls }),
    });
  },

  getCoverTemplates: async (): Promise<AdminCoverTemplate[]> => {
    const res = await adminRequest<{ templates: AdminCoverTemplate[] }>("/covers/templates");
    return res?.templates ?? [];
  },

  createCoverTemplate: async (payload: {
    template_key: string;
    name: string;
    target_kind: "job-cover" | "blog-cover" | "both";
    prompt_template: string;
    title_template: string;
    accent_color: string;
    bg_color: string;
  }): Promise<AdminCoverTemplate | null> => {
    const res = await adminRequest<{ ok: boolean; template: AdminCoverTemplate }>("/covers/templates", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return res?.template ?? null;
  },

  updateCoverTemplate: async (
    id: number,
    payload: Partial<AdminCoverTemplate>,
  ): Promise<AdminCoverTemplate | null> => {
    const res = await adminRequest<{ ok: boolean; template: AdminCoverTemplate }>(
      `/covers/templates/${id}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      },
    );
    return res?.template ?? null;
  },

  deleteCoverTemplate: async (id: number): Promise<boolean> => {
    const res = await adminRequest<{ ok: boolean }>(`/covers/templates/${id}`, {
      method: "DELETE",
    });
    return Boolean(res?.ok);
  },

  generateCoverVariants: async (payload: {
    template_key?: string;
    target_kind: "job-cover" | "blog-cover";
    employer_name?: string;
    headline_text?: string;
    year?: number;
    mode?: "preset" | "ai";
  }): Promise<AdminCoverGenerateResponse | null> => {
    return adminRequest<AdminCoverGenerateResponse>("/covers/generate", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  saveGeneratedCover: async (payload: {
    target_kind: "job-cover" | "blog-cover";
    owner_key: string;
    template_key?: string;
    alt_text: string;
    data_url: string;
  }): Promise<{ ok: boolean; url: string; asset: AdminMediaAsset } | null> => {
    return adminRequest("/covers/save", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  getContentAudit: async (): Promise<{
    checked_at: string;
    published: number;
    issues: Array<{ ref: string; risk: string; issue: string }>;
    note: string;
  } | null> => {
    return adminRequest("/content-audit/");
  },

  // Alert Queue
  getAlerts: async (params?: {
    status?: string;
    agency?: string;
    ai_classification?: string;
    ordering?: string;
    page?: number;
    page_size?: number;
  }): Promise<{ results: AdminAlert[]; count: number }> => {
    const q = new URLSearchParams();
    if (params?.status) q.set("status", params.status);
    if (params?.agency) q.set("agency", params.agency);
    if (params?.ai_classification) q.set("ai_classification", params.ai_classification);
    if (params?.ordering) q.set("ordering", params.ordering);
    if (params?.page) q.set("page", String(params.page));
    if (params?.page_size) q.set("page_size", String(params.page_size));

    const res = await adminRequest<{ results: AdminAlert[]; count: number }>(`/alerts/?${q.toString()}`);
    return res || { results: [], count: 0 };
  },

  getAlertStats: async (options?: { force?: boolean }): Promise<AdminAlertStats> => {
    if (!options?.force && alertStatsCache && alertStatsCache.expiresAt > Date.now()) {
      return alertStatsCache.value;
    }
    if (!options?.force && alertStatsInFlight) return alertStatsInFlight;
    alertStatsInFlight = (async () => {
      const res = await adminRequest<AdminAlertStats>("/alerts/stats/");
      const value = res || {
        pending_count: 0,
        approved_today: 0,
        rejected_today: 0,
        avg_review_time_minutes: 0,
        oldest_pending_age_hours: 0,
      };
      alertStatsCache = { value, expiresAt: Date.now() + ALERT_STATS_CLIENT_CACHE_MS };
      return value;
    })().finally(() => {
      alertStatsInFlight = null;
    });
    return alertStatsInFlight;
  },

  // One dashboard request: user/alert stats, agency count, recent alerts
  // and content audit, permission-filtered server-side.
  getDashboardBootstrap: async (): Promise<AdminDashboardBootstrap | null> => {
    const res = await adminRequest<AdminDashboardBootstrap>("/bootstrap/");
    if (res?.alert_stats) {
      alertStatsCache = {
        value: res.alert_stats,
        expiresAt: Date.now() + ALERT_STATS_CLIENT_CACHE_MS,
      };
    }
    return res;
  },

  approveAlert: async (
    id: number,
    admin_notes?: string,
    options?: { cover_exception?: boolean; exception_reason?: string },
  ): Promise<{ detail: string; alert?: AdminAlert; checklist?: AdminPublishChecklist }> => {
    return adminRequest(`/alerts/${id}/approve/`, {
      method: "POST",
      body: JSON.stringify({ admin_notes: admin_notes || "", ...(options || {}) }),
    }) as Promise<{ detail: string; alert?: AdminAlert; checklist?: AdminPublishChecklist }>;
  },

  getAlertChecklist: async (
    id: number,
  ): Promise<{ checklist: AdminPublishChecklist; reviewer_gate: AdminReviewerGateResult }> => {
    const res = await adminRequest<{
      checklist: AdminPublishChecklist;
      reviewer_gate: AdminReviewerGateResult;
    }>(`/alerts/${id}/checklist`);
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  submitAlertForReview: async (
    id: number,
    payload?: { evidence_notes?: string; evidence_snapshot?: string },
  ): Promise<{ detail: string; workflow_status: string }> => {
    const res = await adminRequest<{ detail: string; workflow_status: string }>(
      `/alerts/${id}/submit-review`,
      { method: "POST", body: JSON.stringify(payload || {}) },
    );
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  submitBlogForReview: async (id: number): Promise<{ detail: string; workflow_status: string }> => {
    const res = await adminRequest<{ detail: string; workflow_status: string }>(
      `/blog/${id}/submit-review`,
      { method: "POST", body: JSON.stringify({}) },
    );
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  getPreviewTokens: async (
    entityType: "alert" | "blog_post",
    entityId: number,
  ): Promise<{ results: AdminPreviewTokenSummary[]; count: number }> => {
    const res = await adminRequest<{ results: AdminPreviewTokenSummary[]; count: number }>(
      `/preview-tokens?entity_type=${encodeURIComponent(entityType)}&entity_id=${entityId}`,
    );
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  createPreviewToken: async (payload: {
    entity_type: "alert" | "blog_post";
    entity_id: number;
    ttl_hours?: number;
  }): Promise<AdminIssuedPreviewToken> => {
    const res = await adminRequest<AdminIssuedPreviewToken>("/preview-tokens", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  revokePreviewToken: async (tokenId: number): Promise<{ detail: string; revoked: boolean; id: number }> => {
    const res = await adminRequest<{ detail: string; revoked: boolean; id: number }>(
      `/preview-tokens/${tokenId}/revoke`,
      { method: "POST", body: JSON.stringify({}) },
    );
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  rejectAlert: async (id: number, admin_notes: string): Promise<{ detail: string; alert: AdminAlert }> => {
    return adminRequest<{ detail: string; alert: AdminAlert }>(`/alerts/${id}/reject/`, {
      method: "POST",
      body: JSON.stringify({ admin_notes }),
    }) as Promise<{ detail: string; alert: AdminAlert }>;
  },

  holdAlert: async (id: number, admin_notes?: string): Promise<{ detail: string; alert: AdminAlert }> => {
    return adminRequest<{ detail: string; alert: AdminAlert }>(`/alerts/${id}/hold/`, {
      method: "POST",
      body: JSON.stringify({ admin_notes: admin_notes || "" }),
    }) as Promise<{ detail: string; alert: AdminAlert }>;
  },

  getSingleAlert: async (id: number): Promise<AdminAlert> => {
    return adminRequest<AdminAlert>(`/alerts/${id}/`) as Promise<AdminAlert>;
  },

  updateAlert: async (
    id: number,
    data: {
      title?: string;
      positions?: string;
      deadline?: string;
      location_state?: string;
      location?: string;
      description?: string;
      closing_date?: string | null;
      requirements?: string;
      source_url?: string;
      status?: string;
      event_type?: string;
      trust_score?: number;
      admin_notes?: string;
      intro?: string;
      apply_url?: string;
      positions_summary?: string;
      seo_title?: string | null;
      seo_description?: string | null;
      original_published_date?: string | null;
      last_checked_at?: string | null;
      cover_image?: string;
      cover_data_url?: string;
      agency_id?: number | null;
      evidence_notes?: string;
      evidence_snapshot?: string;
      workflow_status?: string;
      cover_exception?: boolean;
      exception_reason?: string;
      application_tracks?: Array<{ label: string; url: string; steps?: string; method?: string }>;
    }
  ): Promise<AdminAlert> => {
    return adminRequest<AdminAlert>(`/alerts/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }) as Promise<AdminAlert>;
  },

  cloneAlert: async (
    id: number,
    title?: string,
  ): Promise<{ detail: string; alert: AdminAlert }> => {
    const res = await adminRequest<{ detail: string; alert: AdminAlert }>(`/alerts/${id}/clone`, {
      method: "POST",
      body: JSON.stringify(title ? { title } : {}),
    });
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  scheduleAlert: async (
    id: number,
    data: {
      scheduled_publish_at?: string;
      cancel?: boolean;
      cover_exception?: boolean;
      exception_reason?: string;
    },
  ): Promise<{
    detail: string;
    workflow_status: string;
    scheduled_publish_at: string | null;
    reviewed_by?: string;
  }> => {
    const res = await adminRequest<{
      detail: string;
      workflow_status: string;
      scheduled_publish_at: string | null;
      reviewed_by?: string;
    }>(`/alerts/${id}/schedule`, {
      method: "POST",
      body: JSON.stringify(data),
    });
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  importAlerts: async (data: {
    dry_run?: boolean;
    format?: "csv" | "json";
    csv?: string;
    items?: Array<Record<string, unknown>>;
  }): Promise<{
    dry_run: boolean;
    total?: number;
    valid_count?: number;
    invalid_count?: number;
    imported_count?: number;
    created_ids?: number[];
    created_refs?: string[];
    rows?: Array<{
      index: number;
      valid: boolean;
      errors: string[];
      warnings: string[];
      normalized: Record<string, unknown>;
    }>;
  }> => {
    const res = await adminRequest<{
      dry_run: boolean;
      total?: number;
      valid_count?: number;
      invalid_count?: number;
      imported_count?: number;
      created_ids?: number[];
      created_refs?: string[];
      rows?: Array<{
        index: number;
        valid: boolean;
        errors: string[];
        warnings: string[];
        normalized: Record<string, unknown>;
      }>;
    }>("/alerts/import", {
      method: "POST",
      body: JSON.stringify(data),
    });
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  exportAlertsCsv: async (status?: string): Promise<string> => {
    const q = new URLSearchParams({ format: "csv" });
    if (status && status !== "ALL") q.set("status", status);
    const res = await fetchAdminWithRefresh(`${ADMIN_API_BASE}/alerts/export?${q.toString()}`, {
      method: "GET",
    });
    if (!res.ok) throw new Error(`Export failed (${res.status}).`);
    return res.text();
  },

  deleteAlert: async (id: number): Promise<{ detail: string; id: number }> => {
    return adminRequest<{ detail: string; id: number }>(`/alerts/${id}/`, {
      method: "DELETE",
    }) as Promise<{ detail: string; id: number }>;
  },

  publishAlert: async (
    id: number,
    data: {
      broadcast?: boolean;
      dry_run?: boolean;
      cover_exception?: boolean;
      exception_reason?: string;
    } = {}
  ): Promise<{
    detail: string;
    dry_run?: boolean;
    would_publish?: boolean;
    ref: string;
    url: string;
    checklist?: AdminPublishChecklist;
    reviewer_gate?: AdminReviewerGateResult;
    telegram: { sent: boolean; dryRun: boolean; messageId: number | null; detail: string };
  }> => {
    return adminRequest(`/alerts/${id}/publish/`, {
      method: "POST",
      body: JSON.stringify(data),
    }) as Promise<{
      detail: string;
      dry_run?: boolean;
      would_publish?: boolean;
      ref: string;
      url: string;
      checklist?: AdminPublishChecklist;
      reviewer_gate?: AdminReviewerGateResult;
      telegram: { sent: boolean; dryRun: boolean; messageId: number | null; detail: string };
    }>;
  },

  sendBroadcast: async (
    text: string,
    subject?: string
  ): Promise<{ status: string; telegram_recipients_count: number; email_recipients_count: number; total_delivered: number }> => {
    const res = await adminRequest<{
      status: string;
      telegram_recipients_count: number;
      email_recipients_count: number;
      total_delivered: number;
    }>("/broadcast/", {
      method: "POST",
      body: JSON.stringify({ text, subject }),
    });
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },



  // Agencies
  getAgencies: async (params?: { category?: string; search?: string }): Promise<AdminAgency[]> => {
    const q = new URLSearchParams();
    if (params?.category) q.set("category", params.category);
    if (params?.search) q.set("search", params.search);
    const res = await adminRequest<AdminAgency[]>(`/agencies/?${q.toString()}`);
    return res || [];
  },

  getAgency: async (id: number): Promise<AdminAgency> => {
    return adminRequest<AdminAgency>(`/agencies/${id}/`) as Promise<AdminAgency>;
  },

  createAgency: async (data: Partial<AdminAgency> & { logo_data_url?: string }): Promise<AdminAgency> => {
    return adminRequest<AdminAgency>("/agencies/", {
      method: "POST",
      body: JSON.stringify(data),
    }) as Promise<AdminAgency>;
  },

  updateAgency: async (id: number, data: Partial<AdminAgency> & { logo_data_url?: string }): Promise<AdminAgency> => {
    return adminRequest<AdminAgency>(`/agencies/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }) as Promise<AdminAgency>;
  },

  deleteAgency: async (id: number): Promise<{ detail: string; is_active: boolean }> => {
    return adminRequest<{ detail: string; is_active: boolean }>(`/agencies/${id}/`, {
      method: "DELETE",
    }) as Promise<{ detail: string; is_active: boolean }>;
  },

  // Agency & Candidate Status Hubs
  getStatusHubs: async (params?: {
    search?: string;
    status?: "all" | "active" | "inactive";
  }): Promise<{ results: AdminStatusHub[]; count: number }> => {
    const q = new URLSearchParams();
    if (params?.search) q.set("search", params.search);
    if (params?.status && params.status !== "all") q.set("status", params.status);
    const suffix = q.toString() ? `?${q.toString()}` : "";
    const res = await adminRequest<{ results: AdminStatusHub[]; count: number }>(`/status-hubs${suffix}`);
    return res || { results: [], count: 0 };
  },

  getStatusHub: async (id: number): Promise<AdminStatusHub> => {
    return adminRequest<AdminStatusHub>(`/status-hubs/${id}`) as Promise<AdminStatusHub>;
  },

  createStatusHub: async (
    data: Partial<AdminStatusHub> & { cover_data_url?: string },
  ): Promise<AdminStatusHub> => {
    return adminRequest<AdminStatusHub>("/status-hubs", {
      method: "POST",
      body: JSON.stringify(data),
    }) as Promise<AdminStatusHub>;
  },

  updateStatusHub: async (
    id: number,
    data: Partial<AdminStatusHub> & { cover_data_url?: string },
  ): Promise<AdminStatusHub> => {
    return adminRequest<AdminStatusHub>(`/status-hubs/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }) as Promise<AdminStatusHub>;
  },

  deactivateStatusHub: async (id: number): Promise<{ detail: string; id: number; is_active: boolean }> => {
    return adminRequest<{ detail: string; id: number; is_active: boolean }>(`/status-hubs/${id}`, {
      method: "DELETE",
    }) as Promise<{ detail: string; id: number; is_active: boolean }>;
  },

  // Independent Domain Verification
  getDomainVerifications: async (params?: {
    status?: string;
    agency_id?: number;
  }): Promise<{
    results: AdminDomainVerification[];
    count: number;
    counts: { pending: number; approved: number; rejected: number; revoked: number };
  }> => {
    const q = new URLSearchParams();
    if (params?.status) q.set("status", params.status);
    if (params?.agency_id) q.set("agency_id", String(params.agency_id));
    const res = await adminRequest<{
      results: AdminDomainVerification[];
      count: number;
      counts: { pending: number; approved: number; rejected: number; revoked: number };
    }>(`/domain-verifications/?${q.toString()}`);
    return res || { results: [], count: 0, counts: { pending: 0, approved: 0, rejected: 0, revoked: 0 } };
  },

  submitAgencyDomain: async (
    agencyId: number,
    data: { domain: string; evidence_url?: string; evidence_notes?: string }
  ): Promise<{ detail: string; verification: { id: number; agency_id: number; domain: string; status: string } }> => {
    const res = await adminRequest<{
      detail: string;
      verification: { id: number; agency_id: number; domain: string; status: string };
    }>(`/agencies/${agencyId}/domains/`, {
      method: "POST",
      body: JSON.stringify(data),
    });
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  reviewDomainVerification: async (
    verificationId: number,
    data: {
      status: "approved" | "rejected" | "revoked";
      reason?: string;
      evidence_url?: string;
      evidence_notes?: string;
    }
  ): Promise<{ detail: string; official_domains: string[] }> => {
    const res = await adminRequest<{ detail: string; official_domains: string[] }>(
      `/domain-verifications/${verificationId}/review/`,
      {
        method: "POST",
        body: JSON.stringify(data),
      }
    );
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  // Portals
  getPortals: async (params?: { agency?: string; health_status?: string }): Promise<AdminPortal[]> => {
    const q = new URLSearchParams();
    if (params?.agency) q.set("agency", params.agency);
    if (params?.health_status) q.set("health_status", params.health_status);
    const res = await adminRequest<AdminPortal[]>(`/portals/?${q.toString()}`, { timeoutMs: 60_000 });
    return res || [];
  },

  getPortal: async (id: number): Promise<AdminPortal> => {
    return adminRequest<AdminPortal>(`/portals/${id}/`) as Promise<AdminPortal>;
  },

  createPortal: async (data: Partial<AdminPortal>): Promise<AdminPortal> => {
    return adminRequest<AdminPortal>("/portals/", {
      method: "POST",
      body: JSON.stringify(data),
    }) as Promise<AdminPortal>;
  },

  updatePortal: async (id: number, data: Partial<AdminPortal>): Promise<AdminPortal> => {
    return adminRequest<AdminPortal>(`/portals/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }) as Promise<AdminPortal>;
  },

  deletePortal: async (id: number): Promise<{ detail: string; is_active: boolean }> => {
    return adminRequest<{ detail: string; is_active: boolean }>(`/portals/${id}/`, {
      method: "DELETE",
    }) as Promise<{ detail: string; is_active: boolean }>;
  },

  triggerPortalCheck: async (id: number): Promise<{ detail: string; has_change: boolean; snapshot: AdminSnapshot | null }> => {
    return adminRequest<{ detail: string; has_change: boolean; snapshot: AdminSnapshot | null }>(
      `/portals/${id}/trigger-check/`,
      { method: "POST", timeoutMs: 60_000 }
    ) as Promise<{ detail: string; has_change: boolean; snapshot: AdminSnapshot | null }>;
  },

  getPortalHistory: async (id: number): Promise<AdminSnapshot[]> => {
    const res = await adminRequest<AdminSnapshot[]>(`/portals/${id}/history/`);
    return res || [];
  },

  triggerCheckAllPortals: async (): Promise<{ detail: string; total_active_portals: number; triggered_count: number }> => {
    return adminRequest<{ detail: string; total_active_portals: number; triggered_count: number }>(
      "/portals/trigger-check-all/",
      { method: "POST", timeoutMs: 120_000 }
    ) as Promise<{ detail: string; total_active_portals: number; triggered_count: number }>;
  },

  triggerAllPortalChecks: async (): Promise<{ detail: string; total_active_portals: number; triggered_count: number }> => {
    return adminRequest<{ detail: string; total_active_portals: number; triggered_count: number }>(
      "/portals/trigger-check-all/",
      { method: "POST" }
    ) as Promise<{ detail: string; total_active_portals: number; triggered_count: number }>;
  },

  getLinkChecks: async (params?: { status?: string; entity_type?: string; limit?: number }): Promise<AdminLinkCheckReport> => {
    const q = new URLSearchParams();
    if (params?.status) q.set("status", params.status);
    if (params?.entity_type) q.set("entity_type", params.entity_type);
    if (params?.limit) q.set("limit", String(params.limit));
    const res = await adminRequest<AdminLinkCheckReport>(`/link-checks/?${q.toString()}`, { timeoutMs: 60_000 });
    return res || { summary: { total: 0, ok: 0, broken: 0, blocked_ssrf: 0 }, results: [] };
  },

  runLinkChecksBatch: async (limit = 20): Promise<{ detail: string; alerts_scanned: number; urls_checked: number; ok: number; broken: number; blocked_ssrf: number }> => {
    const res = await adminRequest<{ detail: string; alerts_scanned: number; urls_checked: number; ok: number; broken: number; blocked_ssrf: number }>(
      "/link-checks/run/",
      { method: "POST", body: JSON.stringify({ limit }), timeoutMs: 120_000 }
    );
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  checkAlertLinks: async (alertId: number): Promise<{ checked: number; rows: Array<{ target_url: string; status: string; http_status: number | null; error_message: string | null }> }> => {
    const res = await adminRequest<{ checked: number; rows: Array<{ target_url: string; status: string; http_status: number | null; error_message: string | null }> }>(
      `/alerts/${alertId}/check-links/`,
      { method: "POST" }
    );
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  // User Management
  getUsers: async (params?: {
    search?: string;
    user_type?: string;
    status?: string;
    page?: number;
    page_size?: number;
  }): Promise<{ results: AdminUserRecord[]; count: number }> => {
    const q = new URLSearchParams();
    if (params?.search) q.set("search", params.search);
    if (params?.user_type) q.set("user_type", params.user_type);
    if (params?.status) q.set("status", params.status);
    if (params?.page) q.set("page", String(params.page));
    if (params?.page_size) q.set("page_size", String(params.page_size));
    const res = await adminRequest<{ results: AdminUserRecord[]; count: number }>(`/users/?${q.toString()}`);
    return res || { results: [], count: 0 };
  },

  getUserStats: async (): Promise<AdminUserStats> => {
    const res = await adminRequest<AdminUserStats>("/users/stats/");
    return res || {
      total_web_users: 0,
      active_web_users: 0,
      new_web_users_today: 0,
      total_telegram_subscribers: 0,
      active_telegram_subscribers: 0,
      total_keyword_subscribers: 0,
      active_keyword_subscriptions: 0,
    };
  },

  toggleUserActive: async (user_type: string, id: number): Promise<{ status: string; is_active: boolean }> => {
    return adminRequest<{ status: string; is_active: boolean }>(
      `/users/${user_type.toLowerCase()}/${id}/toggle-active/`,
      { method: "PATCH" }
    ) as Promise<{ status: string; is_active: boolean }>;
  },
  deleteUser: async (id: number, userType?: string): Promise<{ ok: boolean; id: number }> => {
    const q = userType ? `?user_type=${encodeURIComponent(userType)}` : "";
    return adminRequest<{ ok: boolean; id: number }>(
      `/users/${id}${q}`,
      { method: "DELETE" }
    ) as Promise<{ ok: boolean; id: number }>;
  },

  // Staff Roles, Invitations, Promotion & Step-Up Re-Auth
  getStaff: async (): Promise<{
    results: AdminStaffRecord[];
    count: number;
    available_roles: Array<{ key: string; label: string }>;
    invitable_roles?: Array<{ key: string; label: string }>;
  }> => {
    const res = await adminRequest<{
      results: AdminStaffRecord[];
      count: number;
      available_roles: Array<{ key: string; label: string }>;
      invitable_roles?: Array<{ key: string; label: string }>;
    }>("/staff/");
    return res || { results: [], count: 0, available_roles: [], invitable_roles: [] };
  },

  updateStaffRole: async (
    userId: number,
    role: string
  ): Promise<{ detail: string; user_id: number; role: string; role_label: string }> => {
    const res = await adminRequest<{ detail: string; user_id: number; role: string; role_label: string }>(
      `/staff/${userId}/role/`,
      { method: "PATCH", body: JSON.stringify({ role }) }
    );
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  resetStaffMfa: async (
    userId: number
  ): Promise<{ detail: string; user_id: number; mfa_enabled: boolean }> => {
    const res = await adminRequest<{ detail: string; user_id: number; mfa_enabled: boolean }>(
      `/staff/${userId}/mfa/reset`,
      { method: "POST" }
    );
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  getStepUpStatus: async (): Promise<AdminStepUpStatus> => {
    const res = await adminRequest<AdminStepUpStatus>("/auth/step-up-status");
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  stepUpReauth: async (payload: {
    password?: string;
    code?: string;
  }): Promise<{
    ok: boolean;
    method: "mfa_totp" | "mfa_recovery" | "password";
    mfa_enabled: boolean;
    expires_in_seconds: number;
    expires_at: string;
  }> => {
    const res = await adminRequest<{
      ok: boolean;
      method: "mfa_totp" | "mfa_recovery" | "password";
      mfa_enabled: boolean;
      expires_in_seconds: number;
      expires_at: string;
    }>("/auth/reauth", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  getStaffInvitations: async (params: { status?: string; search?: string } = {}): Promise<{
    results: AdminStaffInvitationRecord[];
    count: number;
    invitable_roles: Array<{ key: string; label: string }>;
  }> => {
    const qs = new URLSearchParams();
    if (params.status && params.status !== "all") qs.set("status", params.status);
    if (params.search?.trim()) qs.set("search", params.search.trim());
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    const res = await adminRequest<{
      results: AdminStaffInvitationRecord[];
      count: number;
      invitable_roles: Array<{ key: string; label: string }>;
    }>(`/staff/invitations${suffix}`);
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  createStaffInvitation: async (payload: {
    email: string;
    role: string;
    expires_in_hours?: number;
    note?: string;
  }): Promise<{
    invitation: AdminStaffInvitationRecord;
    invite_token: string;
    invite_path: string;
    detail: string;
  }> => {
    const res = await adminRequest<{
      invitation: AdminStaffInvitationRecord;
      invite_token: string;
      invite_path: string;
      detail: string;
    }>("/staff/invitations", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  revokeStaffInvitation: async (
    invitationId: number,
  ): Promise<{ invitation: AdminStaffInvitationRecord; detail: string }> => {
    const res = await adminRequest<{ invitation: AdminStaffInvitationRecord; detail: string }>(
      `/staff/invitations/${invitationId}/revoke`,
      { method: "POST", body: JSON.stringify({}) },
    );
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  promoteUserToStaff: async (
    userId: number,
    payload: { role: string; reason?: string },
  ): Promise<{
    detail: string;
    user: { userId: number; username: string; email: string; role: string; roleLabel: string };
  }> => {
    const res = await adminRequest<{
      detail: string;
      user: { userId: number; username: string; email: string; role: string; roleLabel: string };
    }>(`/users/${userId}/promote`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  previewStaffInvite: async (token: string): Promise<AdminInvitePreview> => {
    const res = await fetch(`${ADMIN_API_BASE}/auth/invite-preview?token=${encodeURIComponent(token)}`, {
      method: "GET",
      credentials: "include",
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(data?.error || data?.detail || "Invalid or expired invitation link.");
    }
    return data as AdminInvitePreview;
  },

  acceptStaffInvite: async (payload: {
    token: string;
    password: string;
    current_password?: string;
    first_name?: string;
    last_name?: string;
    username?: string;
  }): Promise<{
    ok: boolean;
    detail: string;
    user: { id: number; username: string; email: string; role: string; role_label: string };
  }> => {
    const res = await fetch(`${ADMIN_API_BASE}/auth/invite-accept`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(data?.error || data?.detail || "Could not accept staff invitation.");
    }
    return data;
  },

  // System Health
  getSystemHealth: async (): Promise<AdminSystemHealth> => {
    const res = await adminRequest<AdminSystemHealth>("/system-health/");
    return res || {
      system_status: {
        agencies_online: 0,
        agencies_offline: 0,
        agencies_maintenance: 0,
        total_agencies: 0,
        total_checks_today: 0,
        successful_checks_today: 0,
        failed_checks_today: 0,
        success_rate_today: null,
        changes_detected_today: 0,
        system_operational: null,
      },
      portals_breakdown: [],
      recent_failed_snapshots: [],
      daily_trend_7_days: [],
    };
  },


  // Blog Post Management
  getBlogPosts: async (): Promise<{
    results: AdminBlogPostRecord[];
    count: number;
    canonical_count?: number;
    duplicate_count?: number;
    duplicate_ids?: number[];
    duplicates?: Array<{
      duplicateId: number;
      duplicateSlug: string;
      duplicateTitle: string;
      isPublished: boolean;
      canonicalId: number;
      canonicalSlug: string;
      canonicalTitle: string;
      reason: string;
      redirectPath: string | null;
    }>;
  }> => {
    const res = await adminRequest<{
      results: AdminBlogPostRecord[];
      count: number;
      canonical_count?: number;
      duplicate_count?: number;
      duplicate_ids?: number[];
      duplicates?: Array<{
        duplicateId: number;
        duplicateSlug: string;
        duplicateTitle: string;
        isPublished: boolean;
        canonicalId: number;
        canonicalSlug: string;
        canonicalTitle: string;
        reason: string;
        redirectPath: string | null;
      }>;
    }>("/blog/");
    return res || { results: [], count: 0 };
  },

  getBlogDuplicates: async () => {
    const res = await adminRequest<{
      totalRows: number;
      canonicalCount: number;
      duplicateCount: number;
      duplicateIds: number[];
      duplicates: Array<{
        duplicateId: number;
        duplicateSlug: string;
        duplicateTitle: string;
        isPublished: boolean;
        canonicalId: number;
        canonicalSlug: string;
        canonicalTitle: string;
        reason: string;
        redirectPath: string | null;
      }>;
    }>("/blog/duplicates");
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  dedupeBlogPosts: async (dryRun = true) => {
    const res = await adminRequest<{
      totalRows: number;
      canonicalCount: number;
      duplicateCount: number;
      duplicateIds: number[];
      dryRun: boolean;
      removedIds: number[];
      ensuredRedirects: string[];
      skippedDuplicates?: Array<{
        duplicateId: number;
        duplicateSlug: string;
        canonicalId: number;
        canonicalSlug: string;
        reason: string;
      }>;
    }>("/blog/dedupe", {
      method: "POST",
      body: JSON.stringify({ dry_run: dryRun }),
    });
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  createBlogPost: async (data: {
    title: string;
    slug?: string;
    excerpt?: string;
    meta_description?: string;
    content: string;
    category?: string;
    author?: string;
    read_time?: string;
    published_date?: string;
    cover_image?: string | null;
    cover_data_url?: string;
    is_published?: boolean;
  }): Promise<AdminBlogPostRecord> => {
    const res = await adminRequest<AdminBlogPostRecord>("/blog/", {
      method: "POST",
      body: JSON.stringify(data),
    });
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  updateBlogPost: async (
    id: number,
    data: Partial<AdminBlogPostRecord>
  ): Promise<AdminBlogPostRecord> => {
    const res = await adminRequest<AdminBlogPostRecord>(`/blog/${id}/`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  deleteBlogPost: async (id: number): Promise<void> => {
    await adminRequest(`/blog/${id}/`, { method: "DELETE" });
  },

  scheduleBlogPost: async (
    id: number,
    data: {
      scheduled_publish_at?: string;
      cancel?: boolean;
      cover_exception?: boolean;
      exception_reason?: string;
    },
  ): Promise<{
    detail: string;
    workflow_status: string;
    scheduled_publish_at: string | null;
    reviewed_by?: string;
  }> => {
    const res = await adminRequest<{
      detail: string;
      workflow_status: string;
      scheduled_publish_at: string | null;
      reviewed_by?: string;
    }>(`/blog/${id}/schedule`, {
      method: "POST",
      body: JSON.stringify(data),
    });
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  // Institutions Directory Management
  getInstitutions: async (params?: {
    search?: string;
    category?: string;
    state?: string;
    tier?: string;
    review_status?: string;
    published?: string;
    page?: number;
    page_size?: number;
  }): Promise<AdminInstitutionsResponse> => {
    const q = new URLSearchParams();
    if (params?.search) q.set("search", params.search);
    if (params?.category) q.set("category", params.category);
    if (params?.state) q.set("state", params.state);
    if (params?.tier) q.set("tier", params.tier);
    if (params?.review_status) q.set("review_status", params.review_status);
    if (params?.published) q.set("published", params.published);
    if (params?.page) q.set("page", String(params.page));
    if (params?.page_size) q.set("page_size", String(params.page_size));
    const res = await adminRequest<AdminInstitutionsResponse>(`/institutions/?${q.toString()}`);
    return (
      res || {
        results: [],
        count: 0,
        total: 0,
        page: 1,
        page_size: 50,
        total_pages: 1,
        counts: {},
        tier_counts: { A: 0, B: 0, C: 0 },
        status_counts: { approved: 0, pending: 0, rejected: 0 },
        states: [],
      }
    );
  },

  createInstitution: async (
    data: Partial<{
      name: string;
      abbreviation: string;
      slug: string;
      category: string;
      ownership: string;
      institution_type: string;
      state: string;
      lga: string;
      city: string;
      official_website: string;
      recruitment_url: string;
      source_url: string;
      source_name: string;
      agency_slug: string;
      logo_url: string;
      accreditation_notes: string;
      review_status: "approved" | "pending" | "rejected";
      is_published: boolean;
    }>
  ): Promise<{ ok: boolean; institution: AdminInstitutionRecord }> => {
    const res = await adminRequest<{ ok: boolean; institution: AdminInstitutionRecord }>(
      "/institutions",
      { method: "POST", body: JSON.stringify(data) }
    );
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  updateInstitution: async (
    id: number,
    data: Partial<{
      review_status: "approved" | "pending" | "rejected";
      name: string;
      abbreviation: string;
      slug: string;
      category: string;
      state: string;
      lga: string;
      city: string;
      ownership: string;
      institution_type: string;
      official_website: string;
      recruitment_url: string;
      source_url: string;
      agency_slug: string;
      logo_url: string;
      accreditation_notes: string;
      is_published: boolean;
    }>
  ): Promise<{ ok: boolean; institution: AdminInstitutionRecord | null }> => {
    const res = await adminRequest<{ ok: boolean; institution: AdminInstitutionRecord | null }>(
      `/institutions/${id}/`,
      { method: "PATCH", body: JSON.stringify(data) }
    );
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  deleteInstitution: async (id: number): Promise<boolean> => {
    const res = await adminRequest<{ ok: boolean }>(`/institutions/${id}`, {
      method: "DELETE",
    });
    return Boolean(res?.ok);
  },

  getInstitutionDuplicates: async (): Promise<{
    groups: AdminInstitutionDuplicateGroup[];
    total_groups: number;
  }> => {
    const res = await adminRequest<{
      groups: AdminInstitutionDuplicateGroup[];
      total_groups: number;
    }>("/institutions/duplicates");
    return res || { groups: [], total_groups: 0 };
  },

  mergeInstitutions: async (payload: {
    keeper_id: number;
    duplicate_ids: number[];
  }): Promise<{ ok: boolean; keeper: AdminInstitutionRecord; merged_ids: number[] }> => {
    const res = await adminRequest<{
      ok: boolean;
      keeper: AdminInstitutionRecord;
      merged_ids: number[];
    }>("/institutions/merge", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  getInstitutionQualityReport: async (): Promise<AdminInstitutionQualityReport | null> => {
    return adminRequest<AdminInstitutionQualityReport>("/institutions/quality-report");
  },

  batchPublishTierAInstitutions: async (payload?: {
    ids?: number[];
    dry_run?: boolean;
  }): Promise<{
    ok: boolean;
    dry_run: boolean;
    published_count: number;
    skipped_thin_count: number;
    published_ids: number[];
    skipped: Array<{ id: number; name: string; blockers: string[] }>;
  }> => {
    const res = await adminRequest<{
      ok: boolean;
      dry_run: boolean;
      published_count: number;
      skipped_thin_count: number;
      published_ids: number[];
      skipped: Array<{ id: number; name: string; blockers: string[] }>;
    }>("/institutions/batch-publish-tier-a", {
      method: "POST",
      body: JSON.stringify(payload || {}),
    });
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  downloadInstitutionsExport: async (
    params: {
      search?: string;
      category?: string;
      state?: string;
      tier?: string;
      review_status?: string;
    },
    format: "csv" | "json",
  ): Promise<{ filename: string; blob: Blob }> => {
    const q = new URLSearchParams();
    q.set("format", format);
    if (params.search) q.set("search", params.search);
    if (params.category) q.set("category", params.category);
    if (params.state) q.set("state", params.state);
    if (params.tier) q.set("tier", params.tier);
    if (params.review_status) q.set("review_status", params.review_status);

    const res = await fetchAdminWithRefresh(`${ADMIN_API_BASE}/institutions/export?${q.toString()}`, {
      method: "GET",
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err?.error || err?.detail || `Export failed (${res.status}).`);
    }
    const disp = res.headers.get("Content-Disposition") || "";
    const match = disp.match(/filename="([^"]+)"/i);
    const filename = match?.[1] || `recruitmentalert-institutions.${format}`;
    const blob = await res.blob();
    return { filename, blob };
  },

  getTaxonomies: async (params?: {
    type?: string;
    parent_slug?: string;
    search?: string;
    active?: "all" | "active" | "inactive";
    page?: number;
    page_size?: number;
  }): Promise<{
    results: AdminTaxonomyRecord[];
    counts_by_type: Record<string, number>;
    count: number;
    page: number;
    page_size: number;
    total_pages: number;
    types: string[];
    type_labels: Record<string, string>;
  } | null> => {
    const q = new URLSearchParams();
    if (params?.type) q.set("type", params.type);
    if (params?.parent_slug) q.set("parent_slug", params.parent_slug);
    if (params?.search) q.set("search", params.search);
    if (params?.active) q.set("active", params.active);
    if (params?.page) q.set("page", String(params.page));
    if (params?.page_size) q.set("page_size", String(params.page_size));
    const qs = q.toString();
    return adminRequest(`/taxonomies${qs ? `?${qs}` : ""}`);
  },

  createTaxonomy: async (payload: {
    taxonomy_type: AdminTaxonomyType;
    name: string;
    slug?: string;
    parent_slug?: string | null;
    description?: string;
    seo_title?: string;
    seo_description?: string;
    hub_intro?: string;
    sort_order?: number;
    is_active?: boolean;
  }): Promise<AdminTaxonomyRecord | null> => {
    const res = await adminRequest<{ ok: boolean; taxonomy: AdminTaxonomyRecord }>("/taxonomies", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return res?.taxonomy ?? null;
  },

  importLgas: async (
    items: Array<{ state: string; lga: string }>,
  ): Promise<{ ok: boolean; created: number; skipped_existing: number; errors: string[]; total_lgas: number } | null> => {
    return adminRequest("/taxonomies/import-lgas", {
      method: "POST",
      body: JSON.stringify({ items }),
    });
  },

  updateTaxonomy: async (
    id: number,
    payload: Partial<AdminTaxonomyRecord>,
  ): Promise<AdminTaxonomyRecord | null> => {
    const res = await adminRequest<{ ok: boolean; taxonomy: AdminTaxonomyRecord }>(
      `/taxonomies/${id}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      },
    );
    return res?.taxonomy ?? null;
  },

  deleteTaxonomy: async (id: number): Promise<boolean> => {
    const res = await adminRequest<{ ok: boolean }>(`/taxonomies/${id}`, {
      method: "DELETE",
    });
    return Boolean(res?.ok);
  },

  // Automation API Keys, Signed Webhooks, OpenAPI, Templates & User Operations (Phase 4 Gate 3)
  getApiKeys: async (): Promise<{ keys: AdminApiKeyRecord[]; allowed_scopes: string[] } | null> => {
    return adminRequest("/api-keys");
  },

  createApiKey: async (payload: {
    name: string;
    scopes: string[];
    allowed_ips?: string[];
    rate_limit_per_min?: number;
    expires_in_days?: number;
  }): Promise<{ ok: boolean; key: AdminApiKeyRecord; plaintext_key: string } | null> => {
    return adminRequest("/api-keys", { method: "POST", body: JSON.stringify(payload) });
  },

  revokeApiKey: async (id: number): Promise<AdminApiKeyRecord | null> => {
    const res = await adminRequest<{ ok: boolean; key: AdminApiKeyRecord }>(`/api-keys/${id}/revoke`, {
      method: "POST",
      body: JSON.stringify({}),
    });
    return res?.key ?? null;
  },

  getWebhooks: async (): Promise<{
    webhooks: AdminOutboundWebhookRecord[];
    deliveries: AdminWebhookDeliveryRecord[];
    valid_events: string[];
  } | null> => {
    return adminRequest("/webhooks");
  },

  createWebhook: async (payload: {
    name: string;
    target_url: string;
    events: string[];
  }): Promise<{ ok: boolean; webhook: AdminOutboundWebhookRecord; signing_secret: string } | null> => {
    return adminRequest("/webhooks", { method: "POST", body: JSON.stringify(payload) });
  },

  updateWebhook: async (
    id: number,
    payload: Partial<AdminOutboundWebhookRecord>,
  ): Promise<AdminOutboundWebhookRecord | null> => {
    const res = await adminRequest<{ ok: boolean; webhook: AdminOutboundWebhookRecord }>(
      `/webhooks/${id}`,
      { method: "PATCH", body: JSON.stringify(payload) },
    );
    return res?.webhook ?? null;
  },

  deleteWebhook: async (id: number): Promise<boolean> => {
    const res = await adminRequest<{ ok: boolean }>(`/webhooks/${id}`, { method: "DELETE" });
    return Boolean(res?.ok);
  },

  retryWebhookDelivery: async (deliveryId: number): Promise<AdminWebhookDeliveryRecord | null> => {
    const res = await adminRequest<{ ok: boolean; delivery: AdminWebhookDeliveryRecord }>(
      `/webhooks/deliveries/${deliveryId}/retry`,
      { method: "POST", body: JSON.stringify({}) },
    );
    return res?.delivery ?? null;
  },

  getOpenApiSpec: async (): Promise<Record<string, unknown> | null> => {
    return adminRequest("/openapi.json");
  },

  getNotificationTemplates: async (): Promise<{
    templates: AdminNotificationTemplateRecord[];
    channels: string[];
    resend_configured: boolean;
  } | null> => {
    return adminRequest("/notifications/templates");
  },

  updateNotificationTemplate: async (
    templateKey: string,
    payload: Partial<AdminNotificationTemplateRecord>,
  ): Promise<AdminNotificationTemplateRecord | null> => {
    const res = await adminRequest<{ ok: boolean; template: AdminNotificationTemplateRecord }>(
      `/notifications/templates/${encodeURIComponent(templateKey)}`,
      { method: "PATCH", body: JSON.stringify(payload) },
    );
    return res?.template ?? null;
  },

  testSendNotificationTemplate: async (payload: {
    template_key: string;
    dry_run?: boolean;
    subject_template?: string;
    body_template?: string;
    recipient_email?: string;
    vars?: Record<string, string>;
  }): Promise<{
    ok: boolean;
    mode: "dry_run" | "sent";
    channel: string;
    subject: string;
    body: string;
  } | null> => {
    return adminRequest("/notifications/templates/test-send", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  getAdminUserDetail: async (userId: number): Promise<AdminWebUserDetail | null> => {
    return adminRequest(`/users/web/${userId}/detail`);
  },

  downloadAdminUserNdpaExport: async (userId: number): Promise<{ filename: string; blob: Blob }> => {
    const res = await fetchAdminWithRefresh(`${ADMIN_API_BASE}/users/web/${userId}/export`, {
      method: "GET",
    });
    if (!res.ok) throw new Error(`NDPA export failed (${res.status}).`);
    const blob = await res.blob();
    return { filename: `recruitmentalert-user-${userId}-ndpa-export.json`, blob };
  },

  downloadKeywordWatchersCsv: async (): Promise<{ filename: string; blob: Blob }> => {
    const res = await fetchAdminWithRefresh(`${ADMIN_API_BASE}/users/keywords/export`, {
      method: "GET",
    });
    if (!res.ok) throw new Error(`Keyword export failed (${res.status}).`);
    const blob = await res.blob();
    return {
      filename: `recruitmentalert-keyword-watchers-${new Date().toISOString().slice(0, 10)}.csv`,
      blob,
    };
  },

  toggleKeywordSubscription: async (subId: number, isActive: boolean): Promise<boolean> => {
    const res = await adminRequest<{ ok: boolean }>(`/users/keywords/${subId}/toggle`, {
      method: "PATCH",
      body: JSON.stringify({ is_active: isActive }),
    });
    return Boolean(res?.ok);
  },

  // Import requires an explicit approval decision: either the bundled seed
  // with approve:true, or caller-supplied items with an explicit approve
  // boolean. There is no implicit/default import.
  importInstitutions: async (
    payload: { source: "bundled"; approve: true } | { items: unknown[]; approve: boolean }
  ): Promise<{ imported: number; held: number; disambiguated: number; errors: unknown[] }> => {
    const res = await adminRequest<{ imported: number; held: number; disambiguated: number; errors: unknown[] }>(
      "/institutions/import/",
      { method: "POST", body: JSON.stringify(payload) }
    );
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  // Alert Creation
  createAlert: async (data: {
    agency_id?: number | null;
    portal_id?: number | null;
    event_type: string;
    title: string;
    positions?: string;
    deadline?: string;
    location_state?: string;
    location?: string;
    description?: string;
    closing_date?: string | null;
    requirements?: string;
    source_url?: string;
    content_excerpt?: string;
    trust_score?: number;
    status?: "APPROVED" | "PENDING" | "HELD" | "REJECTED";
    notify_subscribers?: boolean;
    intro?: string;
    apply_url?: string;
    positions_summary?: string;
    seo_title?: string | null;
    seo_description?: string | null;
    original_published_date?: string | null;
    last_checked_at?: string | null;
    cover_image?: string;
    cover_data_url?: string;
    evidence_notes?: string;
    evidence_snapshot?: string;
    workflow_status?: string;
    custom_agency_name?: string;
    custom_agency_acronym?: string;
    custom_category?: string;
  }): Promise<{ detail: string; alert: AdminAlert }> => {
    return adminRequest<{ detail: string; alert: AdminAlert }>("/alerts/", {
      method: "POST",
      body: JSON.stringify(data),
    }) as Promise<{ detail: string; alert: AdminAlert }>;
  },

  // Media Library & Integrity (Gate 2)
  getMedia: async (params?: {
    kind?: "all" | "logo" | "job-cover" | "blog-cover";
    status?: "active" | "quarantined" | "orphans" | "unreconciled" | "all";
    search?: string;
    limit?: number;
    offset?: number;
  }): Promise<{
    results: Array<{
      id: number;
      kind: "logo" | "job-cover" | "blog-cover";
      ownerKey: string;
      url: string;
      mimeType: string;
      byteSize: number;
      sha256: string | null;
      width: number | null;
      height: number | null;
      altText: string | null;
      sourceUrl: string | null;
      verificationStatus: "unverified" | "verified" | "rejected";
      uploadedBy: string | null;
      storageProvider: string;
      objectKey: string | null;
      publicUrl: string | null;
      migratedAt: string | null;
      migrationVerifiedAt: string | null;
      reconciledAt: string | null;
      deletedAt: string | null;
      deletedBy: string | null;
      deleteReason: string | null;
      usageCount: number;
      isQuarantined: boolean;
      isReconciled: boolean;
      isOrphan: boolean;
    }>;
    count: number;
    total: number;
    orphan_count: number;
    quarantined_count: number;
    unreconciled_count: number;
    reconciled: boolean;
  }> => {
    const query = new URLSearchParams();
    if (params?.kind) query.set("kind", params.kind);
    if (params?.status) query.set("status", params.status);
    if (params?.search) query.set("search", params.search);
    if (params?.limit) query.set("limit", String(params.limit));
    if (params?.offset) query.set("offset", String(params.offset));
    const qs = query.toString() ? `?${query.toString()}` : "";
    const res = await adminRequest<{
      results: Array<{
        id: number;
        kind: "logo" | "job-cover" | "blog-cover";
        ownerKey: string;
        url: string;
        mimeType: string;
        byteSize: number;
        sha256: string | null;
        width: number | null;
        height: number | null;
        altText: string | null;
        sourceUrl: string | null;
        verificationStatus: "unverified" | "verified" | "rejected";
        uploadedBy: string | null;
        storageProvider: string;
        objectKey: string | null;
        publicUrl: string | null;
        migratedAt: string | null;
        migrationVerifiedAt: string | null;
        reconciledAt: string | null;
        deletedAt: string | null;
        deletedBy: string | null;
        deleteReason: string | null;
        usageCount: number;
        isQuarantined: boolean;
        isReconciled: boolean;
        isOrphan: boolean;
      }>;
      count: number;
      total: number;
      orphan_count: number;
      quarantined_count: number;
      unreconciled_count: number;
      reconciled: boolean;
    }>(`/media${qs}`);
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  getMediaDuplicates: async () => {
    const res = await adminRequest<{
      activeCount: number;
      canonicalExpectedCount: number;
      duplicateCount: number;
      duplicateIds: number[];
      extraOrphanIds: number[];
      inUseProtectedIds: number[];
      reconciled: boolean;
      candidates: Array<{
        id: number;
        kind: "logo" | "job-cover" | "blog-cover";
        ownerKey: string;
        url: string;
        sha256: string | null;
        usageCount: number;
        canonicalId: number | null;
        canonicalOwnerKey: string | null;
        reason: string;
        canQuarantine: boolean;
      }>;
    }>("/media/duplicates");
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  dedupeMediaAssets: async (params?: { dryRun?: boolean; includeOrphans?: boolean }) => {
    const res = await adminRequest<{
      activeCount: number;
      canonicalExpectedCount: number;
      duplicateCount: number;
      duplicateIds: number[];
      extraOrphanIds: number[];
      dryRun: boolean;
      quarantinedIds: number[];
      skippedIds: number[];
    }>("/media/dedupe", {
      method: "POST",
      body: JSON.stringify({
        dry_run: params?.dryRun ?? true,
        include_orphans: Boolean(params?.includeOrphans),
      }),
    });
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  uploadMedia: async (payload: {
    kind: "logo" | "job-cover" | "blog-cover";
    data_url: string;
    owner_key?: string;
    alt_text?: string;
    source_url?: string;
    verification_status?: "unverified" | "verified" | "rejected";
  }) => {
    const res = await adminRequest<{ asset: Record<string, unknown> }>("/media", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  replaceMedia: async (
    id: number,
    payload: { data_url: string; alt_text?: string; source_url?: string; reason?: string },
  ) => {
    const res = await adminRequest<Record<string, unknown>>(`/media/${id}/replace`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  reconcileMediaUsages: async () => {
    const res = await adminRequest<{
      reconciledAt: string;
      scannedEntities: number;
      recordedUsages: number;
      reconciledAssets: number;
      orphanAssets: number;
      brokenReferences: number;
    }>("/media/reconcile", { method: "POST", body: "{}" });
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  r2Backfill: async (params: { dryRun: boolean; limit: number }): Promise<AdminR2BackfillResult> => {
    const res = await adminRequest<AdminR2BackfillResult>("/media/r2-backfill", {
      method: "POST",
      body: JSON.stringify({ dry_run: params.dryRun, limit: params.limit }),
    });
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  quarantineMedia: async (id: number, reason: string) => {
    const res = await adminRequest<{ detail: string; asset: Record<string, unknown> }>(`/media/${id}`, {
      method: "DELETE",
      body: JSON.stringify({ reason }),
    });
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  restoreMedia: async (id: number): Promise<{ detail: string; asset: AdminMediaAsset }> => {
    const res = await adminRequest<{ detail: string; asset: AdminMediaAsset }>(
      `/media/${id}/restore`,
      { method: "POST", body: "{}" },
    );
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  getMediaDetail: async (id: number): Promise<AdminMediaDetail> => {
    const res = await adminRequest<AdminMediaDetail>(`/media/${id}`);
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  updateMediaMetadata: async (
    id: number,
    payload: {
      alt_text?: string | null;
      source_url?: string | null;
      verification_status?: "unverified" | "verified" | "rejected";
    },
  ): Promise<{ asset: AdminMediaAsset }> => {
    const res = await adminRequest<{ asset: AdminMediaAsset }>(`/media/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  // Operational Settings, Feature Flags & Read-Only Integration Status (Gate 3)
  getSettings: async (category?: "site" | "editorial" | "notifications" | "seo" | "operations"): Promise<{
    results: AdminSettingRecord[];
    count: number;
    categories: string[];
    can_edit: boolean;
    can_edit_super_admin_settings: boolean;
  }> => {
    const qs = category ? `?category=${encodeURIComponent(category)}` : "";
    const res = await adminRequest<{
      results: AdminSettingRecord[];
      count: number;
      categories: string[];
      can_edit: boolean;
      can_edit_super_admin_settings: boolean;
    }>(`/settings${qs}`);
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  updateSetting: async (
    key: string,
    payload: { value: boolean | number | string | string[]; reason?: string; expected_version?: number },
  ): Promise<{ setting: AdminSettingRecord; previous_value: unknown; changed: boolean }> => {
    const res = await adminRequest<{ setting: AdminSettingRecord; previous_value: unknown; changed: boolean }>(
      `/settings/${encodeURIComponent(key)}`,
      { method: "PATCH", body: JSON.stringify(payload) },
    );
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  getSettingHistory: async (key: string, limit = 50): Promise<{ results: AdminSettingVersionRecord[]; count: number }> => {
    const res = await adminRequest<{ results: AdminSettingVersionRecord[]; count: number }>(
      `/settings/${encodeURIComponent(key)}/history?limit=${limit}`,
    );
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  rollbackSetting: async (
    key: string,
    payload: { target_version: number; reason?: string; expected_version?: number },
  ): Promise<{ setting: AdminSettingRecord; rolled_back_from_version: number }> => {
    const res = await adminRequest<{ setting: AdminSettingRecord; rolled_back_from_version: number }>(
      `/settings/${encodeURIComponent(key)}/rollback`,
      { method: "POST", body: JSON.stringify(payload) },
    );
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  getFeatureFlags: async (): Promise<{
    results: AdminFeatureFlagRecord[];
    count: number;
    can_edit: boolean;
    can_edit_super_admin_flags: boolean;
  }> => {
    const res = await adminRequest<{
      results: AdminFeatureFlagRecord[];
      count: number;
      can_edit: boolean;
      can_edit_super_admin_flags: boolean;
    }>("/feature-flags");
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  updateFeatureFlag: async (
    key: string,
    payload: { enabled?: boolean; rollout_mode?: "off" | "staff_only" | "all"; reason?: string; expected_version?: number },
  ): Promise<{ flag: AdminFeatureFlagRecord; changed: boolean }> => {
    const res = await adminRequest<{ flag: AdminFeatureFlagRecord; changed: boolean }>(
      `/feature-flags/${encodeURIComponent(key)}`,
      { method: "PATCH", body: JSON.stringify(payload) },
    );
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  getFeatureFlagHistory: async (
    key: string,
    limit = 50,
  ): Promise<{ results: AdminFeatureFlagVersionRecord[]; count: number }> => {
    const res = await adminRequest<{ results: AdminFeatureFlagVersionRecord[]; count: number }>(
      `/feature-flags/${encodeURIComponent(key)}/history?limit=${limit}`,
    );
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  rollbackFeatureFlag: async (
    key: string,
    payload: { target_version: number; reason?: string; expected_version?: number },
  ): Promise<{ flag: AdminFeatureFlagRecord; rolled_back_from_version: number }> => {
    const res = await adminRequest<{ flag: AdminFeatureFlagRecord; rolled_back_from_version: number }>(
      `/feature-flags/${encodeURIComponent(key)}/rollback`,
      { method: "POST", body: JSON.stringify(payload) },
    );
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  getIntegrationsStatus: async (): Promise<{
    results: AdminIntegrationStatusRecord[];
    count: number;
    note: string;
  }> => {
    const res = await adminRequest<{
      results: AdminIntegrationStatusRecord[];
      count: number;
      note: string;
    }>("/integrations/status");
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  // Redirect Manager (Gate 4)
  getRedirects: async (params?: {
    search?: string;
    status?: "all" | "active" | "inactive";
    type?: "all" | "path" | "blog_slug";
    page?: number;
    page_size?: number;
  }): Promise<{
    results: AdminRedirectRecord[];
    count: number;
    page: number;
    page_size: number;
    total_pages: number;
    total: number;
    active_count: number;
    legacy_count: number;
    can_write: boolean;
    can_delete: boolean;
  }> => {
    const qs = new URLSearchParams();
    if (params?.search) qs.set("search", params.search);
    if (params?.status && params.status !== "all") qs.set("status", params.status);
    if (params?.type && params.type !== "all") qs.set("type", params.type);
    if (params?.page) qs.set("page", String(params.page));
    if (params?.page_size) qs.set("page_size", String(params.page_size));
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    const res = await adminRequest<{
      results: AdminRedirectRecord[];
      count: number;
      page: number;
      page_size: number;
      total_pages: number;
      total: number;
      active_count: number;
      legacy_count: number;
      can_write: boolean;
      can_delete: boolean;
    }>(`/redirects${suffix}`);
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  createRedirect: async (payload: {
    source_path: string;
    target_path: string;
    status_code?: number;
    redirect_type?: "path" | "blog_slug";
    is_active?: boolean;
    notes?: string;
  }): Promise<{ redirect: AdminRedirectRecord }> => {
    const res = await adminRequest<{ redirect: AdminRedirectRecord }>("/redirects", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  updateRedirect: async (
    id: number,
    payload: Partial<{
      source_path: string;
      target_path: string;
      status_code: number;
      redirect_type: "path" | "blog_slug";
      is_active: boolean;
      notes: string;
    }>,
  ): Promise<{ redirect: AdminRedirectRecord; previous: AdminRedirectRecord }> => {
    const res = await adminRequest<{ redirect: AdminRedirectRecord; previous: AdminRedirectRecord }>(
      `/redirects/${id}`,
      { method: "PATCH", body: JSON.stringify(payload) },
    );
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  deleteRedirect: async (id: number): Promise<{ ok: boolean; deleted: AdminRedirectRecord }> => {
    const res = await adminRequest<{ ok: boolean; deleted: AdminRedirectRecord }>(`/redirects/${id}`, {
      method: "DELETE",
    });
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  // Audit Logs, Before/After Diffs, Safe CSV Export & Content Versioning (Gate 6)
  getAuditLogs: async (params: {
    page?: number;
    page_size?: number;
    action?: string;
    actor?: string;
    entity_type?: string;
    entity_id?: string;
    from?: string;
    to?: string;
    search?: string;
    has_diff?: boolean;
  } = {}): Promise<{
    results: AdminAuditLogRecord[];
    count: number;
    page: number;
    page_size: number;
    total_pages: number;
  }> => {
    const qs = new URLSearchParams();
    if (params.page) qs.set("page", String(params.page));
    if (params.page_size) qs.set("page_size", String(params.page_size));
    if (params.action?.trim()) qs.set("action", params.action.trim());
    if (params.actor?.trim()) qs.set("actor", params.actor.trim());
    if (params.entity_type?.trim()) qs.set("entity_type", params.entity_type.trim());
    if (params.entity_id?.trim()) qs.set("entity_id", params.entity_id.trim());
    if (params.from?.trim()) qs.set("from", params.from.trim());
    if (params.to?.trim()) qs.set("to", params.to.trim());
    if (params.search?.trim()) qs.set("search", params.search.trim());
    if (params.has_diff) qs.set("has_diff", "true");
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    const res = await adminRequest<{
      results: AdminAuditLogRecord[];
      count: number;
      page: number;
      page_size: number;
      total_pages: number;
    }>(`/audit-logs${suffix}`);
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  downloadAuditLogsCsv: async (params: {
    action?: string;
    actor?: string;
    entity_type?: string;
    entity_id?: string;
    from?: string;
    to?: string;
    search?: string;
    has_diff?: boolean;
    limit?: number;
  } = {}): Promise<string> => {
    const qs = new URLSearchParams();
    if (params.action?.trim()) qs.set("action", params.action.trim());
    if (params.actor?.trim()) qs.set("actor", params.actor.trim());
    if (params.entity_type?.trim()) qs.set("entity_type", params.entity_type.trim());
    if (params.entity_id?.trim()) qs.set("entity_id", params.entity_id.trim());
    if (params.from?.trim()) qs.set("from", params.from.trim());
    if (params.to?.trim()) qs.set("to", params.to.trim());
    if (params.search?.trim()) qs.set("search", params.search.trim());
    if (params.has_diff) qs.set("has_diff", "true");
    if (params.limit) qs.set("limit", String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    const res = await fetchAdminWithRefresh(`${ADMIN_API_BASE}/audit-logs/export${suffix}`, {
      method: "GET",
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => null);
      throw new Error(errData?.error || errData?.detail || "Could not export audit logs.");
    }
    return await res.text();
  },

  listRecentContentVersions: async (params: {
    entity_type?: "alert" | "blog_post" | "agency" | "agency_status_hub" | "cms_page";
    entity_id?: number;
    actor?: string;
    limit?: number;
  } = {}): Promise<{ results: AdminContentVersionRecord[]; count: number }> => {
    const qs = new URLSearchParams();
    if (params.entity_type) qs.set("entity_type", params.entity_type);
    if (params.entity_id) qs.set("entity_id", String(params.entity_id));
    if (params.actor?.trim()) qs.set("actor", params.actor.trim());
    if (params.limit) qs.set("limit", String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    const res = await adminRequest<{ results: AdminContentVersionRecord[]; count: number }>(
      `/content-versions${suffix}`,
    );
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  getContentVersions: async (
    entityType: "alert" | "blog_post" | "agency" | "agency_status_hub" | "cms_page",
    entityId: number,
  ): Promise<{
    entity_type: "alert" | "blog_post" | "agency" | "agency_status_hub" | "cms_page";
    entity_id: number;
    versions: AdminContentVersionRecord[];
    count: number;
    can_restore: boolean;
  }> => {
    const res = await adminRequest<{
      entity_type: "alert" | "blog_post" | "agency" | "agency_status_hub" | "cms_page";
      entity_id: number;
      versions: AdminContentVersionRecord[];
      count: number;
      can_restore: boolean;
    }>(`/content-versions/${entityType}/${entityId}`);
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  restoreContentVersion: async (
    entityType: "alert" | "blog_post" | "agency" | "agency_status_hub" | "cms_page",
    entityId: number,
    payload: { target_version: number; reason?: string },
  ): Promise<{
    detail: string;
    version: AdminContentVersionRecord;
    previous_version: number;
    restored_status: string;
    requires_review: boolean;
    warnings: string[];
  }> => {
    const res = await adminRequest<{
      detail: string;
      version: AdminContentVersionRecord;
      previous_version: number;
      restored_status: string;
      requires_review: boolean;
      warnings: string[];
    }>(`/content-versions/${entityType}/${entityId}/restore`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  // CMS Pages, FAQ, Homepage, SEO Hubs & Navigation/Footer (Phase 2 Gate 4)
  getCmsPages: async (params?: {
    page_type?: string;
    search?: string;
  }): Promise<{ results: AdminCmsPageRecord[]; count: number }> => {
    const qs = new URLSearchParams();
    if (params?.page_type && params.page_type !== "all") qs.set("page_type", params.page_type);
    if (params?.search?.trim()) qs.set("search", params.search.trim());
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    const res = await adminRequest<{ results: AdminCmsPageRecord[]; count: number }>(
      `/cms-pages${suffix}`,
    );
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  getCmsPage: async (id: number): Promise<AdminCmsPageRecord> => {
    const res = await adminRequest<AdminCmsPageRecord>(`/cms-pages/${id}`);
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  createCmsPage: async (payload: Partial<AdminCmsPageRecord>): Promise<{ detail: string; page: AdminCmsPageRecord }> => {
    const res = await adminRequest<{ detail: string; page: AdminCmsPageRecord }>("/cms-pages", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  updateCmsPage: async (
    id: number,
    payload: Partial<AdminCmsPageRecord> & { reason?: string },
  ): Promise<{ detail: string; page: AdminCmsPageRecord }> => {
    const res = await adminRequest<{ detail: string; page: AdminCmsPageRecord }>(`/cms-pages/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  // Background Operations & Scheduled Tasks Monitor (Gate 7)
  getOpsJobs: async (params?: {
    status?: string;
    jobType?: string;
    limit?: number;
    offset?: number;
  }): Promise<{
    jobs: AdminBackgroundJobRecord[];
    total: number;
    limit: number;
    offset: number;
    stats: AdminBackgroundJobStats;
    supported_job_types: string[];
    scheduler?: AdminSchedulerStatus;
  }> => {
    const qs = new URLSearchParams();
    if (params?.status && params.status !== "all") qs.set("status", params.status);
    if (params?.jobType && params.jobType !== "all") qs.set("job_type", params.jobType);
    if (params?.limit) qs.set("limit", String(params.limit));
    if (params?.offset) qs.set("offset", String(params.offset));
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    const res = await adminRequest<{
      jobs: AdminBackgroundJobRecord[];
      total: number;
      limit: number;
      offset: number;
      stats: AdminBackgroundJobStats;
      supported_job_types: string[];
      scheduler?: AdminSchedulerStatus;
    }>(`/ops/jobs${suffix}`, { timeoutMs: 60_000 });
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  enqueueOpsJob: async (payload: {
    job_type: string;
    idempotency_key?: string;
    priority?: number;
    max_attempts?: number;
    payload?: Record<string, unknown>;
  }): Promise<{ job: AdminBackgroundJobRecord; deduplicated: boolean }> => {
    const res = await adminRequest<{ job: AdminBackgroundJobRecord; deduplicated: boolean }>(
      "/ops/jobs",
      { method: "POST", body: JSON.stringify(payload) },
    );
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  retryOpsJob: async (id: number): Promise<{ job: AdminBackgroundJobRecord }> => {
    const res = await adminRequest<{ job: AdminBackgroundJobRecord }>(`/ops/jobs/${id}/retry`, {
      method: "POST",
    });
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  cancelOpsJob: async (id: number): Promise<{ job: AdminBackgroundJobRecord }> => {
    const res = await adminRequest<{ job: AdminBackgroundJobRecord }>(`/ops/jobs/${id}/cancel`, {
      method: "POST",
    });
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  runOpsWorker: async (payload?: {
    max_jobs?: number;
    include_due_schedules?: boolean;
  }): Promise<AdminWorkerRunResult> => {
    const res = await adminRequest<AdminWorkerRunResult>("/ops/worker/run", {
      method: "POST",
      body: JSON.stringify(payload ?? {}),
    });
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  getOpsSchedules: async (): Promise<{ schedules: AdminScheduledTaskRecord[] }> => {
    const res = await adminRequest<{ schedules: AdminScheduledTaskRecord[] }>("/ops/schedules", { timeoutMs: 60_000 });
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  updateOpsSchedule: async (
    taskKey: string,
    payload: { enabled?: boolean; interval_minutes?: number },
  ): Promise<{ schedule: AdminScheduledTaskRecord }> => {
    const res = await adminRequest<{ schedule: AdminScheduledTaskRecord }>(
      `/ops/schedules/${encodeURIComponent(taskKey)}`,
      { method: "PATCH", body: JSON.stringify(payload) },
    );
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  // Phase 3 Gate 3: Notifications Queue, Telegram Queue & Social Drafts
  getNotificationQueue: async (params?: {
    status?: string;
    channel?: string;
    limit?: number;
    offset?: number;
  }): Promise<{
    stats: AdminNotificationQueueStats;
    deliveries: AdminNotificationDeliveryRecord[];
    count: number;
    limit: number;
    offset: number;
    posture: {
      resend_configured: boolean;
      email_digest_enabled: boolean;
      telegram_configured: boolean;
    };
  }> => {
    const qs = new URLSearchParams();
    if (params?.status && params.status !== "all") qs.set("status", params.status);
    if (params?.channel && params.channel !== "all") qs.set("channel", params.channel);
    if (params?.limit) qs.set("limit", String(params.limit));
    if (params?.offset) qs.set("offset", String(params.offset));
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    const res = await adminRequest<{
      stats: AdminNotificationQueueStats;
      deliveries: AdminNotificationDeliveryRecord[];
      count: number;
      limit: number;
      offset: number;
      posture: {
        resend_configured: boolean;
        email_digest_enabled: boolean;
        telegram_configured: boolean;
      };
    }>(`/notifications/queue${suffix}`);
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  drainNotificationQueue: async (payload?: {
    limit?: number;
    alert_id?: number;
  }): Promise<{
    detail: string;
    emailConfigured: boolean;
    emailDigestEnabled: boolean;
    attempted: number;
    sent: number;
    failed: number;
    deadLettered: number;
    paused: number;
  }> => {
    const res = await adminRequest<{
      detail: string;
      emailConfigured: boolean;
      emailDigestEnabled: boolean;
      attempted: number;
      sent: number;
      failed: number;
      deadLettered: number;
      paused: number;
    }>("/notifications/queue/drain", {
      method: "POST",
      body: JSON.stringify(payload ?? {}),
    });
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  retryNotificationDelivery: async (
    id: number,
  ): Promise<{ detail: string; delivery: AdminNotificationDeliveryRecord }> => {
    const res = await adminRequest<{ detail: string; delivery: AdminNotificationDeliveryRecord }>(
      `/notifications/queue/${id}/retry`,
      { method: "POST" },
    );
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  getTelegramQueue: async (params?: {
    status?: string;
    limit?: number;
    offset?: number;
  }): Promise<{
    stats: AdminTelegramQueueStats;
    items: AdminTelegramQueueRecord[];
    count: number;
    limit: number;
    offset: number;
    telegram_configured: boolean;
  }> => {
    const qs = new URLSearchParams();
    if (params?.status && params.status !== "all") qs.set("status", params.status);
    if (params?.limit) qs.set("limit", String(params.limit));
    if (params?.offset) qs.set("offset", String(params.offset));
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    const res = await adminRequest<{
      stats: AdminTelegramQueueStats;
      items: AdminTelegramQueueRecord[];
      count: number;
      limit: number;
      offset: number;
      telegram_configured: boolean;
    }>(`/telegram-queue${suffix}`);
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  createTelegramDraft: async (payload: {
    alert_id: number;
    message_text?: string;
  }): Promise<{ detail: string; created: boolean; item: AdminTelegramQueueRecord }> => {
    const res = await adminRequest<{ detail: string; created: boolean; item: AdminTelegramQueueRecord }>(
      "/telegram-queue",
      { method: "POST", body: JSON.stringify(payload) },
    );
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  updateTelegramDraft: async (
    id: number,
    payload: { message_text: string },
  ): Promise<{ detail: string; item: AdminTelegramQueueRecord }> => {
    const res = await adminRequest<{ detail: string; item: AdminTelegramQueueRecord }>(
      `/telegram-queue/${id}`,
      { method: "PATCH", body: JSON.stringify(payload) },
    );
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  approveTelegramDraft: async (
    id: number,
  ): Promise<{ detail: string; item: AdminTelegramQueueRecord }> => {
    const res = await adminRequest<{ detail: string; item: AdminTelegramQueueRecord }>(
      `/telegram-queue/${id}/approve`,
      { method: "POST" },
    );
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  sendTelegramQueueItem: async (
    id: number,
  ): Promise<{ detail: string; sent: boolean; already_sent: boolean; item: AdminTelegramQueueRecord }> => {
    const res = await adminRequest<{
      detail: string;
      sent: boolean;
      already_sent: boolean;
      item: AdminTelegramQueueRecord;
    }>(`/telegram-queue/${id}/send`, { method: "POST" });
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  retryTelegramQueueItem: async (
    id: number,
  ): Promise<{ detail: string; sent: boolean; already_sent: boolean; item: AdminTelegramQueueRecord }> => {
    const res = await adminRequest<{
      detail: string;
      sent: boolean;
      already_sent: boolean;
      item: AdminTelegramQueueRecord;
    }>(`/telegram-queue/${id}/retry`, { method: "POST" });
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  cancelTelegramQueueItem: async (
    id: number,
  ): Promise<{ detail: string; item: AdminTelegramQueueRecord }> => {
    const res = await adminRequest<{ detail: string; item: AdminTelegramQueueRecord }>(
      `/telegram-queue/${id}/cancel`,
      { method: "POST" },
    );
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  getSocialDrafts: async (params?: {
    platform?: string;
    status?: string;
    limit?: number;
    offset?: number;
  }): Promise<{
    stats: AdminSocialDraftStats;
    drafts: AdminSocialDraftRecord[];
    count: number;
    limit: number;
    offset: number;
  }> => {
    const qs = new URLSearchParams();
    if (params?.platform && params.platform !== "all") qs.set("platform", params.platform);
    if (params?.status && params.status !== "all") qs.set("status", params.status);
    if (params?.limit) qs.set("limit", String(params.limit));
    if (params?.offset) qs.set("offset", String(params.offset));
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    const res = await adminRequest<{
      stats: AdminSocialDraftStats;
      drafts: AdminSocialDraftRecord[];
      count: number;
      limit: number;
      offset: number;
    }>(`/social-drafts${suffix}`);
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  generateSocialDrafts: async (payload: {
    alert_id: number;
    platforms?: Array<"facebook" | "linkedin" | "x">;
  }): Promise<{ detail: string; drafts: AdminSocialDraftRecord[] }> => {
    const res = await adminRequest<{ detail: string; drafts: AdminSocialDraftRecord[] }>(
      "/social-drafts/generate",
      { method: "POST", body: JSON.stringify(payload) },
    );
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  updateSocialDraft: async (
    id: number,
    payload: { copy_text: string },
  ): Promise<{ detail: string; draft: AdminSocialDraftRecord }> => {
    const res = await adminRequest<{ detail: string; draft: AdminSocialDraftRecord }>(
      `/social-drafts/${id}`,
      { method: "PATCH", body: JSON.stringify(payload) },
    );
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  approveSocialDraft: async (
    id: number,
  ): Promise<{ detail: string; draft: AdminSocialDraftRecord }> => {
    const res = await adminRequest<{ detail: string; draft: AdminSocialDraftRecord }>(
      `/social-drafts/${id}/approve`,
      { method: "POST" },
    );
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  rejectSocialDraft: async (
    id: number,
    payload: { reason: string },
  ): Promise<{ detail: string; draft: AdminSocialDraftRecord }> => {
    const res = await adminRequest<{ detail: string; draft: AdminSocialDraftRecord }>(
      `/social-drafts/${id}/reject`,
      { method: "POST", body: JSON.stringify(payload) },
    );
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },

  markSocialDraftPosted: async (
    id: number,
    payload: { posted_url: string },
  ): Promise<{ detail: string; draft: AdminSocialDraftRecord }> => {
    const res = await adminRequest<{ detail: string; draft: AdminSocialDraftRecord }>(
      `/social-drafts/${id}/mark-posted`,
      { method: "POST", body: JSON.stringify(payload) },
    );
    if (!res) throw { status: 401, message: "Session expired. Please sign in again." };
    return res;
  },
};

export interface AdminRedirectRecord {
  id: number;
  sourcePath: string;
  targetPath: string;
  statusCode: number;
  redirectType: "path" | "blog_slug";
  isActive: boolean;
  isLegacySeed: boolean;
  notes: string;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminAuditDiffEntry {
  before: unknown;
  after: unknown;
}

export interface AdminAuditLogRecord {
  id: number;
  action: string;
  details: string;
  actor: string;
  ip_address: string | null;
  entity_type: string | null;
  entity_id: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  diff: Record<string, AdminAuditDiffEntry> | null;
  has_diff: boolean;
  created_at: string | null;
}

export interface AdminContentVersionRecord {
  id: number;
  entityType: "alert" | "blog_post" | "agency" | "agency_status_hub";
  entityId: number;
  version: number;
  action: string;
  actor: string;
  reason: string;
  snapshot?: Record<string, unknown>;
  changedFields: string[];
  diff: Record<string, AdminAuditDiffEntry>;
  createdAt: string;
}

export interface AdminSettingRecord {
  key: string;
  label: string;
  category: "site" | "editorial" | "notifications" | "seo" | "operations";
  description: string;
  valueType: "boolean" | "integer" | "string" | "enum" | "json_string_array";
  value: boolean | number | string | string[];
  defaultValue: boolean | number | string | string[];
  isDefault: boolean;
  publicReadable: boolean;
  requiresSuperAdmin: boolean;
  constraints: {
    min?: number;
    max?: number;
    maxLength?: number;
    maxItems?: number;
    allowedValues?: string[];
  };
  version: number;
  updatedBy: string | null;
  updateReason: string | null;
  updatedAt: string | null;
}

export interface AdminSettingVersionRecord {
  id: number;
  settingKey: string;
  version: number;
  valueType: "boolean" | "integer" | "string" | "enum" | "json_string_array";
  value: boolean | number | string | string[];
  previousValue: boolean | number | string | string[] | null;
  changedBy: string;
  reason: string;
  createdAt: string;
}

export interface AdminFeatureFlagRecord {
  key: string;
  label: string;
  description: string;
  enabled: boolean;
  rolloutMode: "off" | "staff_only" | "all";
  defaultEnabled: boolean;
  defaultRolloutMode: "off" | "staff_only" | "all";
  isDefault: boolean;
  publicReadable: boolean;
  requiresSuperAdmin: boolean;
  version: number;
  updatedBy: string | null;
  updateReason: string | null;
  updatedAt: string | null;
}

export interface AdminFeatureFlagVersionRecord {
  id: number;
  flagKey: string;
  version: number;
  enabled: boolean;
  rolloutMode: "off" | "staff_only" | "all";
  previousEnabled: boolean | null;
  previousRolloutMode: "off" | "staff_only" | "all" | null;
  changedBy: string;
  reason: string;
  createdAt: string;
}

export interface AdminIntegrationStatusRecord {
  id: string;
  name: string;
  provider: string;
  configured: boolean;
  status: "configured" | "not_configured" | "warning";
  detail: string;
  envVarsChecked: string[];
  lastSuccessfulCheckAt: string | null;
  secretsStoredInDatabase: false;
}

export interface AdminBackgroundJobRecord {
  id: number;
  jobType: string;
  scheduledTaskKey: string | null;
  idempotencyKey: string | null;
  payload: Record<string, unknown>;
  status: "queued" | "running" | "succeeded" | "failed" | "dead_letter" | "cancelled";
  priority: number;
  attempts: number;
  maxAttempts: number;
  runAfter: string;
  lockedBy: string | null;
  lockedAt: string | null;
  leaseExpiresAt: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  result: Record<string, unknown> | null;
  lastError: string | null;
  triggeredBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminBackgroundJobStats {
  total: number;
  queued: number;
  running: number;
  succeeded: number;
  failed: number;
  deadLetter: number;
  cancelled: number;
  staleLeases: number;
}

export interface AdminSchedulerStatus {
  tick_path: string;
  cron_secret_configured: boolean;
  vercel_cron: string;
  external_cron_expected: string;
  last_cron_tick_at: string | null;
  last_external_tick_at: string | null;
  cron_ticks_last_24h: number;
}

export interface AdminScheduledTaskRecord {
  id: number;
  taskKey: string;
  name: string;
  description: string;
  jobType: string;
  intervalMinutes: number;
  enabled: boolean;
  payload: Record<string, unknown>;
  lastRunAt: string | null;
  nextRunAt: string | null;
  lastJobId: number | null;
  lastStatus: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminMediaUsageRecord {
  entityType: string;
  entityId: number;
  usageRole: string;
  createdAt: string;
}

export interface AdminMediaAsset {
  id: number;
  kind: "logo" | "job-cover" | "blog-cover";
  ownerKey: string;
  url: string;
  mimeType: string;
  byteSize: number;
  sha256: string | null;
  width: number | null;
  height: number | null;
  altText: string | null;
  sourceUrl: string | null;
  verificationStatus: "unverified" | "verified" | "rejected";
  uploadedBy: string | null;
  storageProvider: string;
  objectKey: string | null;
  publicUrl: string | null;
  migratedAt: string | null;
  migrationVerifiedAt: string | null;
  reconciledAt: string | null;
  deletedAt: string | null;
  deletedBy: string | null;
  deleteReason: string | null;
  usageCount: number;
  isQuarantined: boolean;
  isReconciled: boolean;
  isOrphan: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface AdminMediaDetail extends AdminMediaAsset {
  usages: AdminMediaUsageRecord[];
}

export interface AdminR2BackfillItem {
  id: number;
  kind: string;
  ownerKey: string;
  mimeType: string;
  byteSize: number;
  sha256: string | null;
  storageProvider: string;
  objectKey: string | null;
  publicUrl: string | null;
  migrationVerifiedAt: string | null;
}

export interface AdminR2BackfillResult {
  dryRun: boolean;
  totalAssets: number;
  verifiedAssets: number;
  pendingAssets: number;
  totalBytes: number;
  storageMode: string;
  deliveryMode: string;
  r2Configured: boolean;
  selected: number;
  items?: AdminR2BackfillItem[];
  migrated?: Array<{ kind: string; ownerKey: string; publicUrl: string | null }>;
  skipped?: Array<{ kind: string; ownerKey: string }>;
  failures?: Array<{ kind: string; ownerKey: string; error: string }>;
}

export interface AdminCmsPageRecord {
  id: number;
  page_key: string;
  page_type: "navigation" | "homepage" | "faq" | "seo_hub" | "page";
  route_path: string;
  nav_label: string;
  eyebrow: string;
  headline: string;
  subtitle: string;
  seo_title: string;
  seo_description: string;
  content: Record<string, unknown>;
  is_active: boolean;
  checked_date: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
}

export interface AdminWorkerRunResult {
  workerId: string;
  dueSchedulesEnqueued: number;
  processed: number;
  succeeded: number;
  requeued: number;
  deadLettered: number;
  jobs: Array<{
    id: number;
    jobType: string;
    status: string;
    attempts: number;
    error: string | null;
  }>;
}

export interface AdminTrustScoreBreakdown {
  storedScore: number;
  computedScore: number;
  effectiveScore: number;
  verifiedThreshold: number;
  verifiedEligible: boolean;
  items: Array<{
    key: string;
    label: string;
    points: number;
    maxPoints: number;
    passed: boolean;
    detail: string;
  }>;
}

export interface AdminPublishChecklist {
  canPublish: boolean;
  blockers: string[];
  warnings: string[];
  items: Array<{
    key: string;
    label: string;
    passed: boolean;
    severity: "blocker" | "warning" | "info";
    detail: string;
  }>;
  emDashFields: string[];
  duplicates: Array<{
    id: number;
    title: string;
    status: string;
    closingDate: string | null;
    deadline: string | null;
  }>;
  trustBreakdown: AdminTrustScoreBreakdown;
  coverMissingWithExceptionAllowed: boolean;
}

export interface AdminReviewerGateResult {
  allowed: boolean;
  code?: "INDEPENDENT_REVIEWER_REQUIRED";
  reason?: string;
  soloOwnerPublish?: boolean;
}

export interface AdminPreviewTokenSummary {
  id: number;
  entityType: "alert" | "blog_post";
  entityId: number;
  createdBy: string;
  expiresAt: string;
  revokedAt: string | null;
  lastAccessedAt: string | null;
  accessCount: number;
  createdAt: string;
  isActive: boolean;
}

export interface AdminIssuedPreviewToken {
  id: number;
  entityType: "alert" | "blog_post";
  entityId: number;
  token: string;
  expiresAt: string;
  ttlHours: number;
  createdBy: string;
  previewPath: string;
  previewUrl: string;
}

export interface AdminNotificationQueueStats {
  total: number;
  queued: number;
  paused: number;
  sent: number;
  failed: number;
  deadLetter: number;
  optedOut: number;
}

export interface AdminNotificationDeliveryRecord {
  id: number;
  alert_id: number;
  alert_title?: string | null;
  user_id: number | null;
  recipient_key: string;
  email: string | null;
  channel: "in_app" | "email";
  match_reasons_json: string;
  status: "queued" | "paused" | "sending" | "sent" | "failed" | "dead_letter" | "skipped_opt_out";
  attempts: number;
  max_attempts: number;
  next_retry_at: string | null;
  last_error: string | null;
  detail: string | null;
  provider_message_id: string | null;
  sent_at: string | null;
  dead_lettered_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminTelegramQueueStats {
  draft: number;
  approved: number;
  sent: number;
  failed: number;
  cancelled: number;
}

export interface AdminTelegramQueueRecord {
  id: number;
  alert_id: number;
  alert_title?: string | null;
  cover_image_url?: string | null;
  idempotency_key: string;
  channel_handle: string;
  message_text: string;
  target_url: string;
  status: "draft" | "approved" | "sending" | "sent" | "failed" | "cancelled";
  attempts: number;
  max_attempts: number;
  next_retry_at: string | null;
  telegram_message_id: number | null;
  last_error: string | null;
  created_by: string | null;
  approved_by: string | null;
  approved_at: string | null;
  sent_by: string | null;
  sent_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminSocialDraftStats {
  draft: number;
  approved: number;
  posted: number;
  rejected: number;
}

export interface AdminSocialDraftRecord {
  id: number;
  alert_id: number;
  alert_title?: string | null;
  agency_name?: string | null;
  platform: "facebook" | "linkedin" | "x";
  copy_text: string;
  target_url: string;
  status: "draft" | "approved" | "posted" | "rejected" | "archived";
  verified_snapshot_json: string;
  created_by: string | null;
  approved_by: string | null;
  approved_at: string | null;
  rejection_reason: string | null;
  posted_url: string | null;
  posted_by: string | null;
  posted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminWeeklyDelta {
  current: number;
  previous: number;
  delta: number;
  pct_change: number;
}

export interface AdminRevenueEntry {
  id: number;
  period_date: string;
  source_label: string;
  amount_ngn: number;
  notes: string;
  created_by: string;
  created_at: string;
}

export interface AdminCeoScorecard {
  generated_at: string;
  windows: {
    current_week: { from: string; to: string };
    previous_week: { from: string; to: string };
  };
  listings: {
    open: number;
    closed: number;
    unconfirmed?: number;
    new_weekly: AdminWeeklyDelta;
  };
  clicks: {
    pageviews_weekly: AdminWeeklyDelta;
    job_views_weekly: AdminWeeklyDelta;
    apply_clicks_weekly: AdminWeeklyDelta;
    searches_weekly: AdminWeeklyDelta;
  };
  telegram: {
    active_subscribers: number;
    clicks_weekly: AdminWeeklyDelta;
    broadcasts_weekly: AdminWeeklyDelta;
  };
  users: {
    total_web_users: number;
    active_keyword_subscriptions: number;
    new_users_weekly: AdminWeeklyDelta;
  };
  revenue: {
    currency: "NGN";
    manual_only: boolean;
    total_ngn: number;
    entry_count: number;
    weekly: AdminWeeklyDelta;
    entries: AdminRevenueEntry[];
  };
}

export interface AdminBackupSnapshot {
  id: number;
  snapshot_key: string;
  trigger_mode: "manual" | "scheduled";
  status: "recorded" | "verified" | "failed";
  format: string;
  table_count: number;
  total_rows: number;
  byte_size: number;
  sha256: string;
  row_counts: Record<string, number>;
  excluded_tables: string[];
  redacted_columns: string[];
  last_dry_run_at: string | null;
  last_dry_run_ok: boolean | null;
  last_dry_run_detail: string | null;
  created_by: string;
  created_at: string;
}

export interface AdminBackupsSummary {
  snapshots: AdminBackupSnapshot[];
  export_tables: string[];
  excluded_tables: string[];
  format: string;
}

export interface AdminFullBackupStatus {
  bucket_configured: boolean;
  bucket_is_private_separate: boolean;
  credentials_configured: boolean;
  encryption_key_configured: boolean;
  ready: boolean;
}

export interface AdminFullBackupResult {
  ok: boolean;
  object_key: string;
  byte_size: number;
  envelope_sha256: string;
  plaintext_sha256: string;
  table_count: number;
  total_rows: number;
  created_at: string;
}

export interface AdminBackupDryRunResult {
  ok: boolean;
  checked_at: string;
  checksum_matched: boolean;
  sha256: string;
  source_quick_check: string;
  restored_tables: number;
  restored_rows: number;
  table_errors: string[];
  detail: string;
}

export interface AdminSeoConfig {
  robots_txt: string;
  llms_txt: string;
  sitemap_include_jobs: boolean;
  sitemap_include_agencies: boolean;
  sitemap_include_blog: boolean;
  sitemap_include_state_hubs: boolean;
  sitemap_excluded_paths: string[];
  sitemap_priorities: {
    home: string;
    jobs: string;
    agencies: string;
    blog: string;
    state_hubs: string;
    static: string;
  };
  sitemap_changefreqs: {
    home: string;
    jobs: string;
    agencies: string;
    blog: string;
    state_hubs: string;
    static: string;
  };
  last_sitemap_generated_at: string | null;
  last_sitemap_url_count: number;
  indexnow_enabled: boolean;
  indexnow_host: string;
  indexnow_key_configured: boolean;
  bing_env_configured?: boolean;
  indexnow_endpoint: string;
  indexnow_last_submitted_at: string | null;
  indexnow_last_status: string | null;
  indexnow_last_url_count: number;
  google_verification_code: string;
  bing_verification_code: string;
  updated_by: string;
  updated_at: string;
}

export interface AdminCoverTemplate {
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

export interface AdminCoverVariant {
  variant_id: string;
  label: string;
  width: number;
  height: number;
  alt_text: string;
  data_url: string;
}

export interface AdminCoverGenerateResponse {
  template_key: string;
  template_name: string;
  target_kind: "job-cover" | "blog-cover";
  validated_title: string;
  resolved_prompt: string;
  generation_mode: "editorial_vector_preset" | "gemini_ai_image";
  ai_provider_configured: boolean;
  variants: AdminCoverVariant[];
}

export interface AdminInstitutionDuplicateGroup {
  group_key: string;
  reason: string;
  recommended_keeper_id: number;
  items: AdminInstitutionRecord[];
}

export interface AdminInstitutionQualityReport {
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
    missing_website: AdminInstitutionRecord[];
    missing_state: AdminInstitutionRecord[];
    missing_lga: AdminInstitutionRecord[];
    missing_logo: AdminInstitutionRecord[];
    thin_approved: AdminInstitutionRecord[];
    publish_ready_tier_a: AdminInstitutionRecord[];
  };
}

export type AdminTaxonomyType =
  | "job_category"
  | "agency_category"
  | "state"
  | "lga"
  | "qualification"
  | "job_type"
  | "blog_category"
  | "blog_tag";

export interface AdminTaxonomyRecord {
  id: number;
  taxonomy_type: AdminTaxonomyType;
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

export interface AdminApiKeyRecord {
  id: number;
  key_prefix: string;
  name: string;
  scopes: string[];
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

export interface AdminOutboundWebhookRecord {
  id: number;
  name: string;
  target_url: string;
  events: string[];
  secret_prefix: string;
  is_active: boolean;
  created_by: string;
  updated_by: string;
  last_triggered_at: string | null;
  last_status: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminWebhookDeliveryRecord {
  id: number;
  webhook_id: number;
  webhook_name?: string;
  target_url?: string;
  event_type: string;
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
}

export interface AdminNotificationTemplateRecord {
  id: number;
  template_key: string;
  channel: "in_app" | "email" | "push" | "telegram" | "whatsapp";
  name: string;
  subject_template: string;
  body_template: string;
  is_active: boolean;
  updated_by: string;
  created_at: string;
  updated_at: string;
}

export interface AdminWebUserDetail {
  account: {
    id: number;
    username: string;
    email: string;
    first_name: string;
    last_name: string;
    is_active: boolean;
    is_staff: boolean;
    is_superuser: boolean;
    last_login: string | null;
    date_joined: string | null;
    auth_provider: string;
    email_alerts_enabled: boolean;
    consent_at: string | null;
    consent_version: string | null;
  };
  saved_jobs: Array<{
    alert_id: number;
    title: string | null;
    status: string | null;
    closing_date: string | null;
    saved_at: string | null;
  }>;
  keyword_subscriptions: Array<{
    id: number;
    query_text: string;
    state: string | null;
    is_active: boolean;
    last_matched_at: string | null;
    created_at: string | null;
  }>;
  notifications_count: number;
}
