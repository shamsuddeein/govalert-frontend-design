// Duplicate blog slugs -> canonical slug. Tiny shared map: safe for the
// client bundle. The full permanent-redirect table stays server-only
// in permanent-redirects.ts so phones never download it.
export const BLOG_SLUG_REDIRECTS: Record<string, string> = {
  "spot-fake-nnpc-recruitment-warning-signs": "how-to-spot-a-fake-nnpc-recruitment",
  "official-gov-ng-recruitment-portals-2026-list": "official-gov-ng-recruitment-portals-the-verified-list-for-2026",
};
