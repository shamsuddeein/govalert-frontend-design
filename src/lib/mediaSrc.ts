// Delivery-epoch cache bust for same-origin media URLs.
//
// 23-24 Dec 2026 incident: media delivery briefly redirected
// /api/v1/media/* to media.recruitmentalert.com.ng (R2) with an
// immutable 1-year Cache-Control on the 302 itself. Browsers that
// cached that redirect kept sending image requests to the media
// subdomain even after delivery rolled back to same-origin, so
// logos/covers stayed broken for those users. Appending a delivery
// epoch makes every media URL a fresh cache key that fetches the
// same-origin bytes. Bump the epoch if delivery ever changes again.
const DELIVERY_EPOCH = "20261224";

export function mediaSrc(url?: string | null): string {
  const value = (url || "").trim();
  if (!value.startsWith("/api/v1/media/")) return value;
  if (/[?&]d=/.test(value)) return value;
  return `${value}${value.includes("?") ? "&" : "?"}d=${DELIVERY_EPOCH}`;
}
