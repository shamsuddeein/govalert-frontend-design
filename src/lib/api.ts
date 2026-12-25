// RecruitmentAlert API Client Module

import { sanitizeJobTitle } from "./utils";
import { cleanVisibleCopy, cleanVisibleValue } from "./cleanCopy";
import type { AgencyStatusUpdate } from "./agencyStatusTypes";

const DEFAULT_BACKEND_URL = "";
const BASE_HOST = (typeof import.meta !== "undefined" && import.meta.env?.VITE_API_BASE_URL) || DEFAULT_BACKEND_URL;
const CLEAN_BASE = BASE_HOST ? BASE_HOST.replace(/\/$/, "") : "";
const API_BASE = `${CLEAN_BASE}/api/v1`;
const AUTH_BASE = `${CLEAN_BASE}/api/auth`;

// ─── Interfaces ────────────────────────────────────────────────────────────────

export interface ApiAgency {
  id: number;
  name: string;
  acronym: string;
  slug: string;
  description: string;
  category: string;
  portal_url: string;
  jobs_available: number;
  recruitment_history?: Array<{ date: string; event_description: string }>;
  official_domains?: string[];
  logo_url?: string;
  logo_needs_dark_chip?: boolean;
  logo_is_wide?: boolean;
  status_hub?: AgencyStatusUpdate | null;
  status_hub_disabled?: boolean;
  related_status_links?: Array<{ slug: string; label: string }>;
}

export interface ApiJob {
  ref: string;
  title: string;
  agency_name: string;
  agency_acronym: string;
  agency_slug: string;
  agency_official_url?: string | null;
  agency_logo_url?: string;
  agency_logo_needs_dark_chip?: boolean;
  agency_logo_is_wide?: boolean;
  deadline: string;
  status: "verified" | "likely" | "updating" | "closed" | "new_opening" | "unknown";
  positions: string;
  published_at: string;
  category: string;
  location_state: string;
  location?: string;
  closing_date?: string | null;
  is_verified?: boolean;
  verified_at?: string | null;
  updated_at?: string | null;
  official_url: string;
  source_url?: string;
  description?: string;
  intro?: string | null;
  cover_image?: string | null;
  apply_url?: string | null;
  original_published_date?: string | null;
  last_checked_at?: string | null;
  positions_summary?: string | null;
  seo_title?: string | null;
  seo_description?: string | null;
  application_tracks?: Array<{ label: string; url: string; steps?: string; method?: string }>;
  registration_paused?: boolean;
  requirements?: string[];
  related_jobs?: Array<{
    ref: string;
    title: string;
    agency_name: string;
    agency_acronym: string;
    deadline: string;
    status: string;
  }>;
}
export type ApiJobDetail = ApiJob;

export interface JobListCounts { total: number; open: number; closed: number; verified: number; likely: number; closing_soon: number; new_opening: number }
export interface JobListFacets { categories: Record<string, number>; locations: Record<string, number>; agencies: Record<string, number> }
export interface JobListResponse { results: ApiJob[]; count: number; counts?: JobListCounts; facets?: JobListFacets }

export interface ApiKeywordWatcher {
  id: number;
  keyword: string;
  is_active: boolean;
  created_at: string | null;
}

export interface ApiJobVerification {
  ref: string;
  title: string;
  agency_name: string;
  agency_acronym: string;
  source_url: string;
  is_verified: boolean | null;
  verification_status?: string | null;
  deadline?: string | null;
  closing_date?: string | null;
  verified_at?: string | null;
  published_at?: string | null;
  original_published_date?: string | null;
  last_checked_at?: string | null;
}

export interface ApiAuthTokens {
  // Access token only. The refresh token is an HttpOnly cookie and is
  // never present in JSON or held by JS.
  access: string;
}

export interface ApiUserProfile {
  email: string;
  first_name: string;
  last_name: string;
  phone: string;
  categories_of_interest: string[];
  auth_provider?: string;
}

// ─── Safe URL helper ───────────────────────────────────────────────────────────

export function safeExternalUrl(raw?: string | null): string | null {
  const s = String(raw || "").trim();
  if (!s) return null;
  try {
    const u = new URL(s);
    if (u.protocol === "https:" || u.protocol === "http:") return u.toString();
  } catch {
    // invalid URL
  }
  return null;
}

// ─── Auth helpers ──────────────────────────────────────────────────────────────
//
// Token storage (audit finding: public tokens in localStorage):
// - Refresh token: HttpOnly cookie only. The server returns access-token
//   JSON only; JS never receives, stores, or sends a refresh token.
//   refreshToken()/logout() POST an empty body with
//   `credentials: "include"` so the cookie does the work.
// - Access token: memory + sessionStorage (tab-scoped, survives reload in
//   the same tab, gone when the tab closes). Never localStorage.
// - Legacy localStorage tokens: access is migrated once to sessionStorage,
//   refresh is deleted without being replayed, so existing users keep
//   their session for this tab without tokens staying persisted.
// - A non-sensitive localStorage hint ("ra_has_session") only records that a
//   session may exist, so a fresh tab can attempt one cookie refresh
//   instead of every anonymous visit doing so. It carries no credential.

const ACCESS_SESSION_KEY = "recruitmentalert_access_token";
const SESSION_HINT_KEY = "ra_has_session";
const LEGACY_LOCAL_KEYS = [
  "recruitmentalert_access_token",
  "recruitmentalert_refresh_token",
  "govalert_access_token",
  "govalert_refresh_token",
] as const;

let memoryAccessToken: string | null = null;

function browserStorage(kind: "localStorage" | "sessionStorage"): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window[kind];
  } catch {
    return null;
  }
}

function purgeLegacyLocalTokens(migrate: boolean): void {
  const local = browserStorage("localStorage");
  if (!local) return;
  try {
    if (migrate) {
      const legacyAccess =
        local.getItem("recruitmentalert_access_token") || local.getItem("govalert_access_token");
      const legacyRefresh =
        local.getItem("recruitmentalert_refresh_token") || local.getItem("govalert_refresh_token");
      if (legacyAccess && !memoryAccessToken) {
        memoryAccessToken = legacyAccess;
        browserStorage("sessionStorage")?.setItem(ACCESS_SESSION_KEY, legacyAccess);
      }
      // Legacy refresh tokens are purged below, never migrated or replayed:
      // renewal is cookie-only now. The hint still lets a fresh tab try one
      // cookie refresh.
      if (legacyAccess || legacyRefresh) local.setItem(SESSION_HINT_KEY, "1");
    }
    for (const key of LEGACY_LOCAL_KEYS) local.removeItem(key);
  } catch {
    // storage unavailable
  }
}

// Clean up persisted tokens from older builds as soon as this module loads
// in the browser, even if no auth call happens on this page.
purgeLegacyLocalTokens(true);

export const getAuthToken = (): string | null => {
  purgeLegacyLocalTokens(true);
  if (memoryAccessToken) return memoryAccessToken;
  try {
    memoryAccessToken = browserStorage("sessionStorage")?.getItem(ACCESS_SESSION_KEY) || null;
  } catch {
    memoryAccessToken = null;
  }
  return memoryAccessToken;
};

/**
 * @deprecated Refresh tokens are HttpOnly-cookie only and never held by JS.
 * Kept for call-site compatibility; purges legacy storage, returns null.
 */
export const getRefreshToken = (): string | null => {
  purgeLegacyLocalTokens(true);
  return null;
};

export const getAuthHeaders = (): Record<string, string> => {
  const token = getAuthToken();
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  return headers;
};

function setAccessToken(access: string): void {
  memoryAccessToken = access || null;
  try {
    const session = browserStorage("sessionStorage");
    if (access) session?.setItem(ACCESS_SESSION_KEY, access);
    else session?.removeItem(ACCESS_SESSION_KEY);
    if (access) browserStorage("localStorage")?.setItem(SESSION_HINT_KEY, "1");
  } catch {
    // storage unavailable; memory copy still works for this page
  }
  purgeLegacyLocalTokens(false);
}

export const setAuthTokens = (tokens: ApiAuthTokens) => {
  // Access token only. Any refresh field in a legacy response is ignored:
  // renewal is via the HttpOnly cookie.
  setAccessToken(tokens.access);
};

export const clearAuthTokens = () => {
  memoryAccessToken = null;
  try {
    browserStorage("sessionStorage")?.removeItem(ACCESS_SESSION_KEY);
    browserStorage("localStorage")?.removeItem(SESSION_HINT_KEY);
  } catch {
    // storage unavailable
  }
  purgeLegacyLocalTokens(false);
};

export const isAuthenticated = (): boolean => Boolean(getAuthToken());

export const hasSessionHint = (): boolean => {
  try {
    return browserStorage("localStorage")?.getItem(SESSION_HINT_KEY) === "1";
  } catch {
    return false;
  }
};

// Shared in-flight refresh promise so concurrent 401 requests coalesce
// into a single refresh call and all retry cleanly. Refresh tokens rotate
// and reuse revokes the session family, so parallel refresh calls are not
// just wasteful, they can sign the user out. Every refresh path must go
// through this coalescer, including restoreSession.
let refreshPromise: Promise<string | null> | null = null;

function refreshAccessTokenCoalesced(): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = api.refreshToken().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

/**
 * Restore a session in a fresh tab: if no access token is held but a prior
 * login left the session hint, try one cookie refresh. Returns the access
 * token or null.
 */
export async function restoreSession(): Promise<string | null> {
  const existing = getAuthToken();
  if (existing) return existing;
  if (!hasSessionHint()) return null;
  return refreshAccessTokenCoalesced();
}

async function fetchWithAuthRefresh(url: string, options: RequestInit = {}): Promise<Response> {
  const exec = () =>
    fetch(url, {
      ...options,
      credentials: options.credentials ?? "include",
      headers: {
        ...getAuthHeaders(),
        ...((options.headers as Record<string, string>) || {}),
      },
    });

  // A 401 can race a refresh started by another request: the token may
  // already have changed by the time we handle it, in which case retrying
  // with the current token is enough and a second refresh would rotate
  // (and risk revoking) the session again. Only refresh when the token we
  // sent is still the current one.
  let sentToken = getAuthToken();
  let response = await exec();
  for (let attempt = 0; attempt < 3 && response.status === 401; attempt++) {
    if (getAuthToken() && getAuthToken() !== sentToken) {
      sentToken = getAuthToken();
      response = await exec();
      continue;
    }
    const newToken = await refreshAccessTokenCoalesced();
    if (!newToken) {
      if (getAuthToken() && getAuthToken() !== sentToken) {
        sentToken = getAuthToken();
        response = await exec();
        continue;
      }
      clearAuthTokens();
      return response;
    }
    sentToken = newToken;
    response = await exec();
  }
  return response;
}

// ─── Request helper ────────────────────────────────────────────────────────────

async function request<T>(
  endpoint: string,
  options: RequestInit = {},
  baseUrl = API_BASE,
  isRetry = false
): Promise<T | null> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000);

  const token = getAuthToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  try {
    const url = `${baseUrl}${endpoint}`;
    const res = await fetch(url, {
      ...options,
      // Send HttpOnly auth cookies (refresh/session) with every API call.
      credentials: options.credentials ?? "include",
      headers,
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    // 401 Unauthorized handling: coalesce concurrent refreshes and retry once
    if (res.status === 401 && !isRetry && !endpoint.includes("/token/") && !endpoint.includes("/logout/")) {
      // Another request may have refreshed while this one was in flight.
      if (getAuthToken() && getAuthToken() !== token) {
        return request<T>(endpoint, options, baseUrl, true);
      }
      const newToken = await refreshAccessTokenCoalesced();
      if (newToken) {
        return request<T>(endpoint, options, baseUrl, true);
      }
      clearAuthTokens();
      // For GET/public read requests, retry once without the invalid Authorization header
      const isGetMethod = !options.method || options.method.toUpperCase() === "GET";
      if (isGetMethod) {
        try {
          const cleanHeaders = { ...headers };
          delete cleanHeaders["Authorization"];
          const retryRes = await fetch(url, {
            ...options,
            credentials: options.credentials ?? "include",
            headers: cleanHeaders,
          });
          if (retryRes.ok) {
            return await retryRes.json();
          }
        } catch (retryErr) {
          console.warn(`Retry without token failed for ${endpoint}:`, retryErr);
        }
      }
    }

    if (!res.ok) {
      console.warn(`API error (${endpoint}): ${res.status} ${res.statusText}`);
      return null;
    }
    return await res.json();
  } catch (err: any) {
    clearTimeout(timeoutId);
    console.warn(`Network error or timeout calling API endpoint ${endpoint}:`, err);
    return null;
  }
}

// ─── Runtime DTO Sanitizers & Schema Mappers ─────────────────────────────────

export function validateAndSanitizeJob(data: any): ApiJob | null {
  if (!data || typeof data !== "object") {
    return null;
  }

  return {
    ref: String(data.ref || data.id || ""),
    title: cleanVisibleCopy(sanitizeJobTitle(String(data.title || data.name || "Recruitment Notice"))),
    agency_name: cleanVisibleCopy(String(data.agency_name || data.agency || "Agency unavailable")),
    agency_acronym: cleanVisibleCopy(String(data.agency_acronym || data.agency_short || data.agencyShort || "Unknown")),
    agency_slug: String(data.agency_slug || (data.agency_acronym || "").toLowerCase()),
    agency_official_url:
      typeof data.agency_official_url === "string" && data.agency_official_url.trim()
        ? data.agency_official_url.trim()
        : null,
    agency_logo_url: typeof data.agency_logo_url === "string" ? data.agency_logo_url.trim() : "",
    agency_logo_needs_dark_chip:
      typeof data.agency_logo_needs_dark_chip === "boolean" ? data.agency_logo_needs_dark_chip : undefined,
    agency_logo_is_wide:
      typeof data.agency_logo_is_wide === "boolean" ? data.agency_logo_is_wide : undefined,
    deadline: cleanVisibleCopy(String(data.deadline || "Not available")),
    status: (["verified", "likely", "updating", "closed", "new_opening"].includes(data.status)
      ? data.status
      : "unknown") as ApiJob["status"],
    positions: cleanVisibleCopy(String(data.positions || "Not available")),
    published_at: String(data.published_at || data.createdAt || ""),
    category: cleanVisibleCopy(String(data.category || "Not available")),
    location_state: cleanVisibleCopy(String(data.location_state || data.state || "Not available")),
    location: typeof data.location === "string" ? cleanVisibleCopy(data.location.trim()) : "",
    closing_date:
      typeof data.closing_date === "string" && data.closing_date.trim() ? data.closing_date.trim() : null,
    is_verified: typeof data.is_verified === "boolean" ? data.is_verified : undefined,
    verified_at: typeof data.verified_at === "string" && data.verified_at.trim() ? data.verified_at.trim() : null,
    updated_at: typeof data.updated_at === "string" && data.updated_at.trim() ? data.updated_at.trim() : null,
    official_url: typeof data.official_url === "string" ? data.official_url.trim() : typeof data.officialUrl === "string" ? data.officialUrl.trim() : "",
    source_url: String(data.source_url || data.official_url || ""),
    description: data.description ? cleanVisibleCopy(String(data.description)) : undefined,
    intro: typeof data.intro === "string" && data.intro.trim() ? cleanVisibleCopy(data.intro.trim()) : null,
    cover_image: typeof data.cover_image === "string" && data.cover_image.trim() ? data.cover_image.trim() : null,
    apply_url: typeof data.apply_url === "string" && data.apply_url.trim() ? data.apply_url.trim() : null,
    original_published_date: typeof data.original_published_date === "string" && data.original_published_date.trim() ? data.original_published_date.trim() : null,
    last_checked_at: typeof data.last_checked_at === "string" && data.last_checked_at.trim() ? data.last_checked_at.trim() : null,
    positions_summary: typeof data.positions_summary === "string" && data.positions_summary.trim() ? cleanVisibleCopy(data.positions_summary.trim()) : null,
    seo_title: typeof data.seo_title === "string" && data.seo_title.trim() ? cleanVisibleCopy(data.seo_title.trim()) : null,
    seo_description: typeof data.seo_description === "string" && data.seo_description.trim() ? cleanVisibleCopy(data.seo_description.trim()) : null,
    application_tracks: Array.isArray(data.application_tracks) ? cleanVisibleValue(data.application_tracks) : undefined,
    registration_paused: typeof data.registration_paused === "boolean" ? data.registration_paused : undefined,
    requirements: Array.isArray(data.requirements) ? cleanVisibleValue(data.requirements) : [],
    related_jobs: Array.isArray(data.related_jobs) ? cleanVisibleValue(data.related_jobs) : [],
  };
}

export function validateAndSanitizeAgency(data: any): ApiAgency | null {
  if (!data || typeof data !== "object") {
    return null;
  }

  return {
    id: typeof data.id === "number" ? data.id : Number(data.id) || 0,
    name: cleanVisibleCopy(String(data.name || "Agency details unavailable")),
    acronym: String(data.acronym || data.short || "Unknown"),
    slug: String(data.slug || (data.acronym || "").toLowerCase()),
    description: cleanVisibleCopy(String(data.description || "No agency description is available from the source.")),
    category: cleanVisibleCopy(String(data.category || "Not available")),
    portal_url: typeof data.portal_url === "string" ? data.portal_url.trim() : typeof data.portalUrl === "string" ? data.portalUrl.trim() : "",
    jobs_available: typeof data.jobs_available === "number" ? data.jobs_available : 0,
    recruitment_history: Array.isArray(data.recruitment_history) ? cleanVisibleValue(data.recruitment_history) : [],
    official_domains: Array.isArray(data.official_domains)
      ? data.official_domains.map((d: unknown) => String(d).trim()).filter(Boolean)
      : typeof data.official_domains === "string" && data.official_domains.trim()
        ? (() => {
            try {
              const parsed = JSON.parse(data.official_domains);
              return Array.isArray(parsed) ? parsed.map((d: unknown) => String(d).trim()).filter(Boolean) : [];
            } catch {
              return data.official_domains.split(",").map((d: string) => d.trim()).filter(Boolean);
            }
          })()
        : [],
    logo_url: typeof data.logo_url === "string" ? data.logo_url.trim() : "",
    logo_needs_dark_chip:
      typeof data.logo_needs_dark_chip === "boolean" ? data.logo_needs_dark_chip : undefined,
    logo_is_wide:
      typeof data.logo_is_wide === "boolean" ? data.logo_is_wide : undefined,
    status_hub:
      data.status_hub && typeof data.status_hub === "object"
        ? (data.status_hub as AgencyStatusUpdate)
        : null,
    status_hub_disabled: Boolean(data.status_hub_disabled),
    related_status_links: Array.isArray(data.related_status_links)
      ? data.related_status_links
          .filter((r: unknown) => r && typeof r === "object")
          .map((r: { slug?: unknown; label?: unknown }) => ({
            slug: String(r.slug || "").trim(),
            label: String(r.label || "").trim(),
          }))
          .filter((r: { slug: string; label: string }) => Boolean(r.slug && r.label))
      : undefined,
  };
}

export function validateAndSanitizeVerification(data: any, fallbackRef = ""): ApiJobVerification | null {
  if (!data || typeof data !== "object") {
    return null;
  }

  return {
    ref: String(data.ref || fallbackRef || ""),
    title: cleanVisibleCopy(String(data.title || "Recruitment details unavailable")),
    agency_name: cleanVisibleCopy(String(data.agency_name || "Agency unavailable")),
    agency_acronym: String(data.agency_acronym || "Unknown"),
    source_url: String(data.source_url || ""),
    is_verified: typeof data.is_verified === "boolean" ? data.is_verified : null,
    verification_status: typeof data.verification_status === "string" ? data.verification_status : null,
    deadline: typeof data.deadline === "string" && data.deadline.trim() ? data.deadline.trim() : null,
    closing_date: typeof data.closing_date === "string" && data.closing_date.trim() ? data.closing_date.trim() : null,
    verified_at: typeof data.verified_at === "string" && data.verified_at.trim() ? data.verified_at.trim() : null,
    published_at: typeof data.published_at === "string" && data.published_at.trim() ? data.published_at.trim() : null,
    original_published_date:
      typeof data.original_published_date === "string" && data.original_published_date.trim()
        ? data.original_published_date.trim()
        : null,
    last_checked_at:
      typeof data.last_checked_at === "string" && data.last_checked_at.trim()
        ? data.last_checked_at.trim()
        : null,
  };
}

// ─── API Client ────────────────────────────────────────────────────────────────

export const api = {
  // Agencies
  getAgencies: async (params?: {
    page_size?: number;
    page?: number;
  }): Promise<{ results: ApiAgency[]; count: number } | null> => {
    const q = new URLSearchParams();
    q.set("page_size", String(params?.page_size || 100));
    if (params?.page) q.set("page", String(params.page));
    const res = await request<{ results: any[]; count: number }>(`/agencies/?${q.toString()}`);
    if (!res || !Array.isArray(res.results)) {
      return null;
    }
    return {
      results: res.results.map(validateAndSanitizeAgency).filter((agency): agency is ApiAgency => agency !== null),
      count: typeof res.count === "number" ? res.count : res.results.length,
    };
  },

  getAgency: async (slug: string): Promise<ApiAgency | null> => {
    const res = await request<any>(`/agencies/${slug}/`);
    return res ? validateAndSanitizeAgency(res) : null;
  },

  // Jobs
  getJobs: async (params?: {
    search?: string;
    category?: string;
    location?: string;
    status?: string;
    ordering?: string;
    page_size?: number;
    page?: number;
    agency?: string;
    agency_slug?: string;
  }): Promise<JobListResponse | null> => {
    const q = new URLSearchParams();
    q.set("page_size", String(params?.page_size || 20));
    if (params?.page) q.set("page", String(params.page));
    if (params?.search?.trim()) q.set("search", params.search.trim());
    if (params?.category) q.set("category", params.category);
    if (params?.location) q.set("location", params.location);
    if (params?.status) q.set("status", params.status);
    if (params?.ordering) q.set("ordering", params.ordering);
    if (params?.agency) q.set("agency", params.agency);
    if (params?.agency_slug) q.set("agency_slug", params.agency_slug);
    const res = await request<{ results: any[]; count: number; counts?: JobListCounts; facets?: JobListFacets }>(`/jobs/?${q.toString()}`);
    if (!res || !Array.isArray(res.results)) {
      return null;
    }
    return {
      results: res.results.map(validateAndSanitizeJob).filter((job): job is ApiJob => job !== null),
      count: typeof res.count === "number" ? res.count : res.results.length,
      counts: res.counts,
      facets: res.facets,
    };
  },

  // Every page of the jobs list (agency fallback): never silently cap
  // at the first 100 when count says more exist.
  getAllJobs: async (params?: {
    search?: string;
    category?: string;
    location?: string;
    status?: string;
    ordering?: string;
    agency?: string;
    agency_slug?: string;
  }): Promise<JobListResponse | null> => {
    const first = await api.getJobs({ ...params, page: 1, page_size: 100 });
    if (!first) return null;
    const results = [...first.results];
    let page = 2;
    while (results.length < first.count && page <= 100) {
      const next = await api.getJobs({ ...params, page, page_size: 100 });
      if (!next || next.results.length === 0) break;
      results.push(...next.results);
      if (next.results.length < 100) break;
      page += 1;
    }
    return { ...first, results, count: first.count };
  },

  getJob: async (ref: string, opts?: { preview?: boolean; previewToken?: string }): Promise<ApiJob | null> => {
    try {
      const qs = new URLSearchParams();
      if (opts?.previewToken) qs.set("preview_token", opts.previewToken);
      else if (opts?.preview) qs.set("preview", "1");
      const query = qs.toString() ? `?${qs.toString()}` : "";
      const res = await request<any>(`/jobs/${ref}/${query}`);
      if (res) {
        const sanitized = validateAndSanitizeJob(res);
        if (sanitized) return sanitized;
      }
    } catch (e) {
      console.warn(`Direct fetch for job ref ${ref} failed, checking list fallback...`, e);
    }
    if (opts?.preview || opts?.previewToken) return null;
    // Fallback: search active jobs list if direct detail fetch fails
    try {
      const listRes = await api.getJobs({ page_size: 100 });
      if (listRes && Array.isArray(listRes.results)) {
        const match = listRes.results.find(
          (j) => j.ref === ref || j.ref?.toLowerCase() === ref?.toLowerCase()
        );
        if (match) return match;
      }
    } catch (e) {}
    return null;
  },

  getPublicJobs: async (params?: {
    search?: string;
    agency?: string;
    category?: string;
    state?: string;
    status?: string;
    sortBy?: string;
    page?: number;
    pageSize?: number;
  }): Promise<JobListResponse | null> => {
    return api.getJobs({
      search: params?.search,
      category: params?.category,
      location: params?.state,
      status: params?.status,
      ordering: params?.sortBy === "recent" ? undefined : params?.sortBy === "oldest" ? "published_at" : params?.sortBy === "alpha" ? "title" : params?.sortBy === "deadline" ? "deadline" : undefined,
      page: params?.page,
      page_size: params?.pageSize,
      agency: params?.agency,
    });
  },

  getJobDetail: async (ref: string, opts?: { preview?: boolean; previewToken?: string }): Promise<ApiJob | null> => {
    return api.getJob(ref, opts);
  },

  getJobVerification: async (ref: string): Promise<ApiJobVerification | null> => {
    const res = await request<any>(`/jobs/${ref}/verification/`);
    return validateAndSanitizeVerification(res, ref);
  },

  // Saved Jobs
  getSavedJobs: async (): Promise<ApiJob[]> => {
    const res = await request<any[]>("/me/saved-jobs/");
    if (!Array.isArray(res)) return [];
    return res.map(validateAndSanitizeJob).filter((job): job is ApiJob => job !== null);
  },

  saveJob: async (ref: string): Promise<boolean> => {
    const res = await request<{ detail: string }>("/me/saved-jobs/", {
      method: "POST",
      body: JSON.stringify({ ref }),
    });
    return Boolean(res);
  },

  unsaveJob: async (ref: string): Promise<boolean> => {
    const res = await request<{ detail: string }>(`/me/saved-jobs/${ref}/`, {
      method: "DELETE",
    });
    return Boolean(res);
  },

  removeSavedJob: async (ref: string): Promise<boolean> => {
    return api.unsaveJob(ref);
  },

  // Keyword Alerts (Notify Me)
  getMyKeywordWatchers: async (): Promise<ApiKeywordWatcher[]> => {
    const res = await request<any[]>("/me/keyword-watchers/");
    if (!Array.isArray(res)) return [];
    return res
      .map((w) => ({
        id: Number(w?.id),
        keyword: String(w?.keyword || ""),
        is_active: w?.is_active !== false,
        created_at: w?.created_at || null,
      }))
      .filter((w) => w.id > 0 && w.keyword !== "");
  },
  deleteMyKeywordWatcher: async (id: number): Promise<boolean> => {
    const res = await request<{ detail: string }>(`/me/keyword-watchers/${id}/`, {
      method: "DELETE",
    });
    return Boolean(res);
  },


  getBlogPosts: async (): Promise<{ results: any[]; count: number } | null> => {
    const res = await request<any>("/blog/");
    if (!res || !Array.isArray(res.results)) return null;
    return { results: cleanVisibleValue(res.results), count: res.count || res.results.length };
  },

  getBlogPostDetail: async (slug: string, opts?: { preview?: boolean; previewToken?: string }): Promise<any | null> => {
    const qs = new URLSearchParams();
    if (opts?.previewToken) qs.set("preview_token", opts.previewToken);
    else if (opts?.preview) qs.set("preview", "1");
    const query = qs.toString() ? `?${qs.toString()}` : "";
    const post = await request<any>(`/blog/${slug}/${query}`);
    return post ? cleanVisibleValue(post) : post;
  },

  // Auth
  register: async (name: string, email: string, password: string): Promise<{ tokens?: ApiAuthTokens; error?: string }> => {
    try {
      const res = await fetch(`${AUTH_BASE}/register/`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        if (res.status === 429) {
          return { error: "Too many sign-up attempts. Please wait a minute before trying again." };
        }
        const firstErr = typeof data === "object" && data !== null
          ? (data.detail || Object.values(data).flat()[0])
          : null;
        let finalError = (firstErr as string) || "Failed to create account.";
        if (typeof finalError === "string" && finalError.toLowerCase().includes("throttled")) {
          finalError = "Too many sign-up attempts. Please wait a minute before trying again.";
        }
        return { error: finalError };
      }
      if (!data || !data.access) {
        return { error: "Failed to create account. Please try again." };
      }
      setAuthTokens(data);
      // Never hand the refresh token back to callers; it stays in memory /
      // the HttpOnly cookie only.
      return { tokens: { access: data.access } };
    } catch (err: any) {
      return { error: "Network error. Please check your connection." };
    }
  },

  login: async (email: string, password: string): Promise<{ tokens?: ApiAuthTokens; error?: string }> => {
    try {
      const res = await fetch(`${AUTH_BASE}/token/`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        if (res.status === 429) {
          return { error: "Too many sign-in attempts. Please wait a minute before trying again." };
        }
        const errorMsg = data?.detail || (typeof data === "object" && data !== null ? Object.values(data).flat()[0] : null);
        let finalError = (errorMsg as string) || "Invalid email or password.";
        if (typeof finalError === "string" && finalError.toLowerCase().includes("throttled")) {
          finalError = "Too many sign-in attempts. Please wait a minute before trying again.";
        }
        return { error: finalError };
      }
      if (!data || !data.access) {
        return { error: "Invalid response from server. Please try again." };
      }
      setAuthTokens(data);
      return { tokens: { access: data.access } };
    } catch (err: any) {
      return { error: "Network error. Please check your connection." };
    }
  },

  googleAuth: async (idToken: string): Promise<{ tokens?: ApiAuthTokens; user?: any; error?: string }> => {
    const urls = [
      `${AUTH_BASE}/google/`,
      `${AUTH_BASE}/google`,
      `${API_BASE}/auth/google/`,
      `${API_BASE}/auth/google`,
    ];

    let lastError = "";

    for (const url of urls) {
      try {
        const res = await fetch(url, {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            "Accept": "application/json",
          },
          body: JSON.stringify({ id_token: idToken, credential: idToken, token: idToken }),
        });

        const contentType = res.headers.get("content-type") || "";
        if (!contentType.includes("application/json")) {
          const text = await res.text();
          lastError = `Server returned non-JSON (${res.status}): ${text.slice(0, 80)}`;
          continue;
        }

        const data = await res.json().catch(() => null);
        if (!res.ok) {
          const errorMsg = data?.detail || (typeof data === "object" && data !== null ? Object.values(data).flat()[0] : null);
          return { error: (errorMsg as string) || "Google authentication failed." };
        }
        if (!data || !data.access) {
          lastError = "Authentication returned invalid payload.";
          continue;
        }
        setAuthTokens(data);
        return { tokens: { access: data.access }, user: data.user };
      } catch (err: any) {
        lastError = err?.message || "Failed to reach authentication server";
      }
    }

    return { error: lastError || "Google authentication failed. Please try again." };
  },

  refreshToken: async (): Promise<string | null> => {
    // Cookie-only refresh: empty body, credentials included (request()
    // sets credentials: "include"). JS never sends a refresh token.
    purgeLegacyLocalTokens(true);
    const res = await request<{ access: string }>(
      "/token/refresh/",
      { method: "POST", body: JSON.stringify({}) },
      AUTH_BASE
    );
    if (res?.access) {
      setAccessToken(res.access);
      return res.access;
    }
    return null;
  },

  getMe: async (): Promise<ApiUserProfile | null> => {
    return request<ApiUserProfile>("/me/", {}, AUTH_BASE);
  },

  updateMe: async (data: Partial<ApiUserProfile>): Promise<ApiUserProfile | null> => {
    return request<ApiUserProfile>(
      "/me/",
      { method: "PATCH", body: JSON.stringify(data) },
      AUTH_BASE
    );
  },

  changePassword: async (old_password: string, new_password: string): Promise<{ ok: boolean; error?: string }> => {
    try {
      const response = await fetchWithAuthRefresh(`${AUTH_BASE}/password/change/`, {
        method: "POST",
        body: JSON.stringify({ old_password, new_password }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        return { ok: false, error: data?.detail || "Could not update password. Please verify your current password." };
      }
      if (data?.access) {
        setAuthTokens({ access: data.access });
      }
      return { ok: true };
    } catch {
      return { ok: false, error: "Network error while updating password." };
    }
  },

  requestPasswordReset: async (email: string): Promise<{ ok: boolean; detail?: string }> => {
    try {
      const response = await fetch(`${AUTH_BASE}/password-reset/request/`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        return { ok: false, detail: data?.detail || "Could not request password reset." };
      }
      return { ok: Boolean(data?.ok ?? true), detail: data?.detail };
    } catch {
      return { ok: false, detail: "Could not reach the server. Please try again." };
    }
  },

  confirmPasswordReset: async (token: string, new_password: string): Promise<{ ok: boolean; detail?: string }> => {
    try {
      const response = await fetch(`${AUTH_BASE}/password-reset/confirm/`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, new_password }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        return { ok: false, detail: data?.detail || "This reset link is invalid or expired." };
      }
      return { ok: Boolean(data?.ok ?? true), detail: data?.detail };
    } catch {
      return { ok: false, detail: "Could not reach the server. Please try again." };
    }
  },

  submitContact: async (payload: {
    name: string;
    email: string;
    department: string;
    subject: string;
    message: string;
  }): Promise<{ ok: boolean; emailed?: boolean; detail?: string }> => {
    try {
      const response = await fetch(`${API_BASE}/contact`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        return { ok: false, detail: data?.detail || "Could not submit your message right now." };
      }
      return { ok: Boolean(data?.ok ?? true), emailed: Boolean(data?.emailed), detail: data?.detail };
    } catch {
      return { ok: false, detail: "Network error while sending message." };
    }
  },

  exportMyData: async (): Promise<Record<string, unknown> | null> => {
    return request<Record<string, unknown>>("/me/export/", {}, AUTH_BASE);
  },

  deleteMyAccount: async (): Promise<{ ok: boolean; detail?: string }> => {
    try {
      const response = await fetchWithAuthRefresh(`${AUTH_BASE}/me/`, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        return { ok: false, detail: data?.detail || "Could not delete account." };
      }
      clearAuthTokens();
      return { ok: true, detail: data?.detail };
    } catch {
      return { ok: false, detail: "Network error while deleting account." };
    }
  },

  logout: async () => {
    // Always call logout with an empty body and credentials included so
    // the server can revoke the HttpOnly-cookie session.
    await request("/logout/", { method: "POST", body: JSON.stringify({}) }, AUTH_BASE);
    clearAuthTokens();
  },

  // Unsubscribe links land on a confirmation page (GET must not act, so
  // mail scanners/prefetch cannot unsubscribe anyone); only this explicit
  // POST, from a user click, performs the unsubscribe.
  confirmUnsubscribe: async (token: string, email?: string): Promise<{ ok: boolean; detail?: string }> => {
    try {
      const params = new URLSearchParams({ token });
      if (email) params.set("email", email);
      const response = await fetch(`${API_BASE}/keyword-subscriptions/unsubscribe?${params.toString()}`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(email ? { token, email } : { token }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        return { ok: false, detail: data?.detail || "This unsubscribe link is invalid or expired." };
      }
      return { ok: true, detail: data?.detail };
    } catch {
      return { ok: false, detail: "Could not reach the server. Please try again." };
    }
  },

  subscribeKeyword: async (email: string, queryText: string): Promise<{ detail: string; email: string; query_text: string }> => {
    // Wait for any session restore/refresh to settle before deciding the
    // user is a guest. A signed-in user whose access token was still being
    // restored was told to create an account on the first attempt.
    const hadSession = isAuthenticated() || hasSessionHint();
    if (!isAuthenticated()) await restoreSession();
    const response = await fetchWithAuthRefresh(`${API_BASE}/keyword-subscriptions/`, {
      method: "POST",
      body: JSON.stringify({ email, query_text: queryText }),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      if (response.status === 401 && hadSession) {
        throw new Error("Your session has expired. Please sign in again, then add the alert.");
      }
      throw new Error(data?.detail || data?.email?.[0] || data?.query_text?.[0] || "Failed to subscribe.");
    }
    return data;
  },

  fetchVapidKey: async (): Promise<{ public_key: string } | null> => {
    try {
      const response = await fetch(`${API_BASE}/push/vapid-key/`, { credentials: "include" });
      if (!response.ok) return null;
      return await response.json();
    } catch {
      return null;
    }
  },

  subscribePush: async (payload: { endpoint?: string; keys?: Record<string, any> }): Promise<{ ok: boolean; detail?: string } | null> => {
    try {
      const response = await fetchWithAuthRefresh(`${API_BASE}/push/subscribe/`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        return { ok: false, detail: data?.detail || `Push subscribe failed (${response.status})` };
      }
      return { ok: true, ...(data && typeof data === "object" ? data : {}) };
    } catch (e) {
      console.warn("Failed to register Web Push payload:", e);
      return null;
    }
  },

  // In-Dashboard Notifications
  getNotifications: async (params?: { unread?: boolean; page?: number; page_size?: number }): Promise<ApiWebNotificationListResponse | null> => {
    const q = new URLSearchParams();
    if (params?.unread) q.append("unread", "true");
    if (params?.page) q.append("page", String(params.page));
    if (params?.page_size) q.append("page_size", String(params.page_size));
    const query = q.toString() ? `?${q.toString()}` : "";
    return request<ApiWebNotificationListResponse>(`/notifications/${query}`);
  },

  markNotificationRead: async (id: number): Promise<{ detail: string; id: number } | null> =>
    request<{ detail: string; id: number }>(`/notifications/${id}/read/`, { method: "POST" }),

  markAllNotificationsRead: async (): Promise<{ detail: string; updated_count: number } | null> =>
    request<{ detail: string; updated_count: number }>(`/notifications/read-all/`, { method: "POST" }),

  deleteNotification: async (id: number): Promise<{ detail: string; id: number } | null> =>
    request<{ detail: string; id: number }>(`/notifications/${id}/`, { method: "DELETE" }),

  // Polling utility
  pollEndpoint: <T>(
    fetchFn: () => Promise<T | null>,
    callback: (data: T | null) => void,
    intervalMs: number = 60000
  ): (() => void) => {
    let timerId: ReturnType<typeof setInterval> | null = null;

    // Initial fetch
    fetchFn().then(callback);

    timerId = setInterval(() => {
      fetchFn().then(callback);
    }, intervalMs);

    return () => {
      if (timerId !== null) clearInterval(timerId);
    };
  },
};

export interface ApiWebNotification {
  id: number;
  title: string;
  body: string;
  notification_type: "NEW_JOB" | "STATUS_CHANGE" | "DEADLINE_WARNING" | "BROADCAST";
  target_url: string;
  is_read: boolean;
  created_at: string;
}

export interface ApiWebNotificationListResponse {
  count: number;
  unread_count: number;
  page: number;
  page_size: number;
  results: ApiWebNotification[];
}

