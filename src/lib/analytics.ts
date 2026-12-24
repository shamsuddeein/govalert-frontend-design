import { track } from "@vercel/analytics";
export type AnalyticsEvent = "page_view"| "apply_click"|"signup_complete"|"alert_created"|"telegram_click"|"institution_search"|"institution_filter"|"job_view"|"job_search";

// Analytics must never run on admin/auth pages, and must never carry query
// strings: reset/unsubscribe/Google tokens arrive in URLs, and a page_view
// with the full location would leak them to GA / Vercel / first-party logs.
const BLOCKED_PREFIXES = [
  "/admin",
  "/dashboard",
  "/sign-in",
  "/login",
  "/register",
  "/forgot-password",
  "/unsubscribe",
  "/api",
];

export function isAnalyticsBlockedPath(pathname: string): boolean {
  let path = pathname || "/";
  try {
    path = new URL(path, "https://recruitmentalert.invalid").pathname;
  } catch {
    path = path.split(/[?#]/)[0] || "/";
  }
  if (path.length > 1) path = path.replace(/\/$/, "");
  return BLOCKED_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

const SENSITIVE_QUERY_KEY = /(^|[_-])(token|code|secret|password|credential|authorization|session|otp|reset|unsubscribe|api[_-]?key)($|[_-])/i;
const JWT_LIKE = /^[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}$/;
// Hex/HMAC tokens, UUIDs, and long unhyphenated base64-ish tokens. Hyphenated
// word slugs (job/blog URLs) must not match, so hyphens are only allowed in
// the UUID shape.
const LONG_TOKEN_SEGMENT =
  /^(?:[A-Fa-f0-9]{32,}|[A-Fa-f0-9]{8}-[A-Fa-f0-9]{4}-[A-Fa-f0-9]{4}-[A-Fa-f0-9]{4}-[A-Fa-f0-9]{12}|(?=[A-Za-z0-9_]*\d)[A-Za-z0-9_]{32,})$/;

/** Path only: query/hash stripped, token-like path segments redacted. */
export function scrubAnalyticsPath(raw: string): string {
  let path = String(raw || "/");
  try {
    path = new URL(path, "https://recruitmentalert.invalid").pathname;
  } catch {
    path = path.split(/[?#]/)[0] || "/";
  }
  const segments = path.split("/").map((segment) => {
    let decoded = segment;
    try {
      decoded = decodeURIComponent(segment);
    } catch {
      // keep raw segment
    }
    return JWT_LIKE.test(decoded) || LONG_TOKEN_SEGMENT.test(decoded) ? "[redacted]" : segment;
  });
  return segments.join("/") || "/";
}

/** Origin + scrubbed path only. Returns "" for unparseable input. */
export function scrubAnalyticsUrl(raw: string): string {
  try {
    const url = new URL(raw);
    return `${url.origin}${scrubAnalyticsPath(url.pathname)}`;
  } catch {
    return "";
  }
}

export function hasSensitiveQuery(raw: string): boolean {
  try {
    const url = new URL(raw, "https://recruitmentalert.invalid");
    for (const key of url.searchParams.keys()) {
      if (SENSITIVE_QUERY_KEY.test(key)) return true;
    }
  } catch {
    return /[?&][^=]*(token|secret|password|credential)/i.test(raw);
  }
  return false;
}

const BLOCKED = /(email|name|phone|password|token|keyword|query|search_term|secret|credential|authorization|session|otp|reset|unsubscribe|api[_-]?key)/i;
const PATH_KEYS = /(^|_)(path|url|referrer|location)$/i;
const EMAIL_LIKE = /[^\s@]+@[^\s@]+\.[^\s@]+/;

export function sanitizeAnalyticsProps(props: Record<string, unknown> = {}) {
  const out: Record<string, string|number|boolean> = {};
  for (const [k,v] of Object.entries(props)) {
    if (BLOCKED.test(k)) continue;
    if (typeof v === "string") {
      if (PATH_KEYS.test(k)) {
        out[k] = /^https?:\/\//i.test(v) ? scrubAnalyticsUrl(v) : scrubAnalyticsPath(v);
      } else if (JWT_LIKE.test(v) || EMAIL_LIKE.test(v) || /[?&][^=]*(token|secret|password)=/i.test(v)) {
        continue;
      } else {
        out[k]=v.slice(0,120);
      }
    }
    else if (typeof v === "number" || typeof v === "boolean") out[k]=v;
  }
  return out;
}
export function gaMeasurementId() {
  const env:any = typeof import.meta!=="undefined" ? import.meta.env : {};
  const id = env?.VITE_GA_MEASUREMENT_ID || env?.NEXT_PUBLIC_GA_MEASUREMENT_ID || "";
  return /^G-[A-Z0-9]+$/i.test(id) ? id : "";
}
// LinkedIn Insight Tag event conversions (Campaign Manager, Lead category,
// event-specific, no value). IDs are public conversion identifiers, not
// credentials. No user data is sent with either event.
export const LINKEDIN_CONVERSION_IDS = {
  telegramClick: 33306978,
  applyClick: 33306986,
} as const;

type LinkedInWindow = Window & {
  lintrk?: ((...args: unknown[]) => void) & { q?: unknown[][] };
};

/**
 * Fire a LinkedIn event conversion, queue-safely.
 *
 * The base Insight Tag loads behind an idle/interaction gate in
 * Analytics.tsx, so a fast click can happen before insight.min.js exists.
 * In that case create the exact queue stub from LinkedIn's snippet
 * (lintrk pushing [action, payload] onto lintrk.q); Analytics.tsx only
 * creates the stub when lintrk is missing, so an existing queue created
 * here is preserved and replayed once the tag loads. If the real tag is
 * already loaded, lintrk is called directly.
 *
 * Never throws, never blocks or delays navigation. Blocked admin/auth
 * paths and preview/token-like URLs send nothing, matching the base tag.
 */
export function trackLinkedInConversion(
  conversionId: number,
  target?: LinkedInWindow,
) {
  const w =
    target ??
    (typeof window === "undefined"
      ? undefined
      : (window as LinkedInWindow));
  if (!w) return;
  try {
    const pathname = w.location?.pathname || "/";
    const search = w.location?.search || "";
    if (isAnalyticsBlockedPath(pathname)) return;
    if (
      hasSensitiveQuery(search) ||
      /(?:^|[?&])preview(?:_token)?=/i.test(search)
    ) {
      return;
    }
    if (typeof w.lintrk !== "function") {
      const stub = ((...args: unknown[]) => {
        stub.q.push(args);
      }) as ((...args: unknown[]) => void) & { q: unknown[][] };
      stub.q = [];
      w.lintrk = stub;
    }
    w.lintrk("track", { conversion_id: conversionId });
  } catch {}
}

export function trackEvent(event: AnalyticsEvent, props: Record<string, unknown> = {}) {
  if (typeof window === "undefined") return;
  if (isAnalyticsBlockedPath(location.pathname)) return;
  const clean = sanitizeAnalyticsProps(props);
  try { track(event, clean); } catch {}
  collectFirstParty(event, clean);
  const w:any = window;
  try { if (typeof w.gtag === "function") w.gtag("event", event, clean); } catch {}
}

function anonId(storage: Storage, key: string) {
  try { let v=storage.getItem(key); if(!v){v=crypto.randomUUID();storage.setItem(key,v);} return v; } catch { return ""; }
}

function safeUtm(value: string | null): string {
  return value && /^[A-Za-z0-9._-]{1,64}$/.test(value) ? value : "";
}

export function sanitizeClientSearchTerm(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().replace(/\s+/g, " ");
  if (trimmed.length < 2) return null;
  if (
    /@/.test(trimmed) ||
    /https?:\/\//i.test(trimmed) ||
    /(?:\+?\d[\s().-]*){7,}/.test(trimmed) ||
    trimmed.replace(/[^0-9]/g, "").length >= 9 ||
    /\beyJ[A-Za-z0-9_-]{8,}\b/.test(trimmed) ||
    /\b[0-9a-f]{24,}\b/i.test(trimmed) ||
    /[<>]/.test(trimmed)
  ) {
    return null;
  }
  const clean = trimmed
    .replace(/[^a-zA-Z0-9 ._\-&/()+]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()
    .slice(0, 80);
  return clean.length >= 2 ? clean : null;
}

const RECENT_SEARCH_TERMS = new Map<string, number>();

export function trackSearchTerm(
  rawQuery: string,
  event: "job_search" | "institution_search" = "job_search",
  category?: string,
) {
  if (typeof window === "undefined") return;
  if (isAnalyticsBlockedPath(location.pathname)) return;
  const cleanTerm = sanitizeClientSearchTerm(rawQuery);
  if (!cleanTerm) return;
  const dedupeKey = `${event}:${cleanTerm}`;
  const now = Date.now();
  if (now - (RECENT_SEARCH_TERMS.get(dedupeKey) || 0) < 30_000) return;
  RECENT_SEARCH_TERMS.set(dedupeKey, now);
  collectFirstParty(event, category ? { category } : {}, cleanTerm);
}

export function collectFirstParty(
  event: AnalyticsEvent,
  props: Record<string, unknown> = {},
  safeSearchTerm?: string,
) {
  if (typeof window==="undefined" || isAnalyticsBlockedPath(location.pathname)) return;
  const clean=sanitizeAnalyticsProps(props); const q=new URLSearchParams(location.search);
  const scrubbedSearch =
    (event === "job_search" || event === "institution_search") && safeSearchTerm
      ? sanitizeClientSearchTerm(safeSearchTerm) || undefined
      : undefined;
  const payload={event,path:scrubAnalyticsPath(location.pathname),visitor_id:anonId(localStorage,"ra_visitor"),session_id:anonId(sessionStorage,"ra_session"),referrer:scrubAnalyticsUrl(document.referrer),utm_source:safeUtm(q.get("utm_source")),utm_medium:safeUtm(q.get("utm_medium")),utm_campaign:safeUtm(q.get("utm_campaign")),job_slug:clean.job_slug||"",category:clean.category||"",...(scrubbedSearch?{search_term:scrubbedSearch}:{})};
  try { fetch("/api/v1/analytics/collect",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(payload),keepalive:true}).catch(()=>{}); } catch {}
}
