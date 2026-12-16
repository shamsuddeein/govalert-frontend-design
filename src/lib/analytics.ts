import { track } from "@vercel/analytics";
export type AnalyticsEvent = "apply_click"|"signup_complete"|"alert_created"|"telegram_click"|"institution_search"|"institution_filter"|"job_view";
const BLOCKED = /(email|name|phone|password|token|keyword|query|search_term)/i;
export function sanitizeAnalyticsProps(props: Record<string, unknown> = {}) {
  const out: Record<string, string|number|boolean> = {};
  for (const [k,v] of Object.entries(props)) {
    if (BLOCKED.test(k)) continue;
    if (typeof v === "string") out[k]=v.slice(0,120);
    else if (typeof v === "number" || typeof v === "boolean") out[k]=v;
  }
  return out;
}
export function gaMeasurementId() {
  const env:any = typeof import.meta!=="undefined" ? import.meta.env : {};
  const id = env?.VITE_GA_MEASUREMENT_ID || env?.NEXT_PUBLIC_GA_MEASUREMENT_ID || "";
  return /^G-[A-Z0-9]+$/i.test(id) ? id : "";
}
export function trackEvent(event: AnalyticsEvent, props: Record<string, unknown> = {}) {
  if (typeof window === "undefined") return;
  const clean = sanitizeAnalyticsProps(props);
  try { track(event, clean); } catch {}
  const w:any = window;
  try { if (typeof w.gtag === "function") w.gtag("event", event, clean); } catch {}
}
