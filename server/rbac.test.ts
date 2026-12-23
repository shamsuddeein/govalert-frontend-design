import { describe, it, expect } from "vitest";
import {
  ADMIN_ROLES,
  INVITABLE_STAFF_ROLES,
  getPermissionsForRole,
  hasAdminPermission,
  isInvitableStaffRole,
  resolveAdminRoutePermission,
  resolveEffectiveAdminRole,
} from "./rbac";

describe("admin RBAC roles & permissions", () => {
  it("preserves super_admin for superusers and defaults non-superuser staff to read_only", () => {
    expect(resolveEffectiveAdminRole({ isSuperuser: true })).toBe("super_admin");
    expect(resolveEffectiveAdminRole({ isSuperuser: false })).toBe("read_only");
    expect(resolveEffectiveAdminRole({ isSuperuser: false, storedRole: "read_only" })).toBe("read_only");
    expect(resolveEffectiveAdminRole({ isSuperuser: false, storedRole: "administrator" })).toBe("administrator");
  });

  it("enforces least-privilege separation across all 5 roles", () => {
    expect(ADMIN_ROLES).toEqual(["super_admin", "administrator", "editor", "content_manager", "read_only"]);

    // Super Admin can manage roles & delete users
    expect(hasAdminPermission("super_admin", "roles:manage")).toBe(true);
    expect(hasAdminPermission("super_admin", "users:delete")).toBe(true);

    // Administrator can approve domains & broadcast, but cannot manage staff roles or delete users
    expect(hasAdminPermission("administrator", "domains:approve")).toBe(true);
    expect(hasAdminPermission("administrator", "broadcast:send")).toBe(true);
    expect(hasAdminPermission("administrator", "roles:manage")).toBe(false);
    expect(hasAdminPermission("administrator", "users:delete")).toBe(false);

    // Editor can publish alerts & submit domains, but cannot approve domains, delete, or broadcast
    expect(hasAdminPermission("editor", "alerts:publish")).toBe(true);
    expect(hasAdminPermission("editor", "domains:submit")).toBe(true);
    expect(hasAdminPermission("editor", "domains:approve")).toBe(false);
    expect(hasAdminPermission("editor", "broadcast:send")).toBe(false);
    expect(hasAdminPermission("editor", "alerts:delete")).toBe(false);

    // Content Manager can create/edit drafts, manage blog & institutions, but cannot publish alerts or approve domains
    expect(hasAdminPermission("content_manager", "blog:write")).toBe(true);
    expect(hasAdminPermission("content_manager", "alerts:create")).toBe(true);
    expect(hasAdminPermission("content_manager", "alerts:publish")).toBe(false);
    expect(hasAdminPermission("content_manager", "domains:approve")).toBe(false);
    expect(hasAdminPermission("content_manager", "users:read")).toBe(false);

    // Read-only has zero write permissions beyond own security
    const roPerms = getPermissionsForRole("read_only");
    expect(roPerms.every((p) => p.endsWith(":read") || p === "security:self")).toBe(true);
    expect(hasAdminPermission("read_only", "alerts:create")).toBe(false);
    expect(hasAdminPermission("read_only", "blog:write")).toBe(false);
  });

  it("maps every critical admin route to the right permission and fails closed on unknown writes", () => {
    expect(resolveAdminRoutePermission("/api/v1/admin/domain-verifications/12/review", "POST")).toBe("domains:approve");
    expect(resolveAdminRoutePermission("/api/v1/admin/alerts/5/publish", "POST")).toBe("alerts:publish");
    expect(resolveAdminRoutePermission("/api/v1/admin/broadcast", "POST")).toBe("broadcast:send");
    expect(resolveAdminRoutePermission("/api/v1/admin/staff/3/role", "PATCH")).toBe("roles:manage");
    expect(resolveAdminRoutePermission("/api/v1/admin/institutions/import", "POST")).toBe("institutions:import");
    expect(resolveAdminRoutePermission("/api/v1/admin/users/42", "DELETE")).toBe("users:delete");
    expect(resolveAdminRoutePermission("/api/v1/admin/media", "GET")).toBe("media:read");
    expect(resolveAdminRoutePermission("/api/v1/admin/media/duplicates", "GET")).toBe("media:read");
    expect(resolveAdminRoutePermission("/api/v1/admin/media/dedupe", "POST")).toBe("media:delete");
    expect(resolveAdminRoutePermission("/api/v1/admin/blog/duplicates", "GET")).toBe("blog:read");
    expect(resolveAdminRoutePermission("/api/v1/admin/blog/dedupe", "POST")).toBe("blog:delete");
    expect(resolveAdminRoutePermission("/api/v1/admin/media/7", "GET")).toBe("media:read");
    expect(resolveAdminRoutePermission("/api/v1/admin/media", "POST")).toBe("media:write");
    expect(resolveAdminRoutePermission("/api/v1/admin/media/7", "PATCH")).toBe("media:write");
    expect(resolveAdminRoutePermission("/api/v1/admin/media/7/replace", "POST")).toBe("media:write");
    expect(resolveAdminRoutePermission("/api/v1/admin/media/reconcile", "POST")).toBe("media:delete");
    expect(resolveAdminRoutePermission("/api/v1/admin/media/7", "DELETE")).toBe("media:delete");
    expect(resolveAdminRoutePermission("/api/v1/admin/media/7/restore", "POST")).toBe("media:delete");
    expect(resolveAdminRoutePermission("/api/v1/admin/bootstrap", "GET")).toBe("dashboard:read");
    expect(resolveAdminRoutePermission("/api/v1/admin/unknown-future-mutation", "POST")).toBe("roles:manage");
    expect(resolveAdminRoutePermission("/api/v1/admin/unknown-future-read", "GET")).toBe("roles:manage");
  });

  it("separates media:read, media:write, and media:delete permissions across roles", () => {
    expect(hasAdminPermission("read_only", "media:read")).toBe(true);
    expect(hasAdminPermission("read_only", "media:write")).toBe(false);
    expect(hasAdminPermission("read_only", "media:delete")).toBe(false);

    expect(hasAdminPermission("content_manager", "media:read")).toBe(true);
    expect(hasAdminPermission("content_manager", "media:write")).toBe(true);
    expect(hasAdminPermission("content_manager", "media:delete")).toBe(false);

    expect(hasAdminPermission("editor", "media:read")).toBe(true);
    expect(hasAdminPermission("editor", "media:write")).toBe(true);
    expect(hasAdminPermission("editor", "media:delete")).toBe(false);

    expect(hasAdminPermission("administrator", "media:read")).toBe(true);
    expect(hasAdminPermission("administrator", "media:write")).toBe(true);
    expect(hasAdminPermission("administrator", "media:delete")).toBe(true);

    expect(hasAdminPermission("super_admin", "media:delete")).toBe(true);
  });

  it("enforces settings:read, settings:write, and flags:write permissions across roles and routes", () => {
    expect(hasAdminPermission("read_only", "settings:read")).toBe(true);
    expect(hasAdminPermission("read_only", "settings:write")).toBe(false);
    expect(hasAdminPermission("read_only", "flags:write")).toBe(false);

    expect(hasAdminPermission("editor", "settings:read")).toBe(true);
    expect(hasAdminPermission("editor", "settings:write")).toBe(false);
    expect(hasAdminPermission("editor", "flags:write")).toBe(false);

    expect(hasAdminPermission("administrator", "settings:read")).toBe(true);
    expect(hasAdminPermission("administrator", "settings:write")).toBe(true);
    expect(hasAdminPermission("administrator", "flags:write")).toBe(true);

    expect(resolveAdminRoutePermission("/api/v1/admin/settings", "GET")).toBe("settings:read");
    expect(resolveAdminRoutePermission("/api/v1/admin/settings/site.closing_soon_window_days", "PATCH")).toBe("settings:write");
    expect(resolveAdminRoutePermission("/api/v1/admin/settings/site.closing_soon_window_days/rollback", "POST")).toBe("settings:write");
    expect(resolveAdminRoutePermission("/api/v1/admin/feature-flags", "GET")).toBe("settings:read");
    expect(resolveAdminRoutePermission("/api/v1/admin/feature-flags/ui.closing_soon_strip", "PATCH")).toBe("flags:write");
    expect(resolveAdminRoutePermission("/api/v1/admin/feature-flags/ui.closing_soon_strip/rollback", "POST")).toBe("flags:write");
    expect(resolveAdminRoutePermission("/api/v1/admin/integrations/status", "GET")).toBe("settings:read");
  });

  it("enforces redirects:read, redirects:write, and redirects:delete across roles and routes", () => {
    expect(hasAdminPermission("read_only", "redirects:read")).toBe(true);
    expect(hasAdminPermission("read_only", "redirects:write")).toBe(false);
    expect(hasAdminPermission("read_only", "redirects:delete")).toBe(false);

    expect(hasAdminPermission("editor", "redirects:read")).toBe(true);
    expect(hasAdminPermission("editor", "redirects:write")).toBe(false);
    expect(hasAdminPermission("editor", "redirects:delete")).toBe(false);

    expect(hasAdminPermission("administrator", "redirects:read")).toBe(true);
    expect(hasAdminPermission("administrator", "redirects:write")).toBe(true);
    expect(hasAdminPermission("administrator", "redirects:delete")).toBe(true);

    expect(resolveAdminRoutePermission("/api/v1/admin/redirects", "GET")).toBe("redirects:read");
    expect(resolveAdminRoutePermission("/api/v1/admin/redirects/5", "GET")).toBe("redirects:read");
    expect(resolveAdminRoutePermission("/api/v1/admin/redirects", "POST")).toBe("redirects:write");
    expect(resolveAdminRoutePermission("/api/v1/admin/redirects/5", "PATCH")).toBe("redirects:write");
    expect(resolveAdminRoutePermission("/api/v1/admin/redirects/5", "DELETE")).toBe("redirects:delete");
  });

  it("enforces Gate 5 staff invitation & promotion permissions and excludes super_admin from invitable roles", () => {
    expect(INVITABLE_STAFF_ROLES).toEqual(["administrator", "editor", "content_manager", "read_only"]);
    expect(isInvitableStaffRole("super_admin")).toBe(false);
    expect(isInvitableStaffRole("editor")).toBe(true);

    expect(hasAdminPermission("super_admin", "staff:read")).toBe(true);
    expect(hasAdminPermission("super_admin", "staff:invite")).toBe(true);
    expect(hasAdminPermission("super_admin", "staff:promote")).toBe(true);

    expect(hasAdminPermission("administrator", "staff:invite")).toBe(false);
    expect(hasAdminPermission("administrator", "staff:promote")).toBe(false);
    expect(hasAdminPermission("editor", "staff:invite")).toBe(false);

    expect(resolveAdminRoutePermission("/api/v1/admin/staff/invitations", "GET")).toBe("staff:read");
    expect(resolveAdminRoutePermission("/api/v1/admin/staff/invitations", "POST")).toBe("staff:invite");
    expect(resolveAdminRoutePermission("/api/v1/admin/staff/invitations/9/revoke", "POST")).toBe("staff:invite");
    expect(resolveAdminRoutePermission("/api/v1/admin/users/12/promote", "POST")).toBe("staff:promote");
    expect(resolveAdminRoutePermission("/api/v1/admin/auth/reauth", "POST")).toBe("security:self");
    expect(resolveAdminRoutePermission("/api/v1/admin/auth/step-up-status", "GET")).toBe("security:self");
  });

  it("maps Gate 6 audit export and content version history/restore routes with strict per-entity least privilege", () => {
    expect(resolveAdminRoutePermission("/api/v1/admin/audit-logs", "GET")).toBe("audit:read");
    expect(resolveAdminRoutePermission("/api/v1/admin/audit-logs/export", "GET")).toBe("audit:read");
    expect(resolveAdminRoutePermission("/api/v1/admin/content-versions", "GET")).toBe("dashboard:read");
    expect(resolveAdminRoutePermission("/api/v1/admin/content-versions/alert/12", "GET")).toBe("dashboard:read");
    expect(resolveAdminRoutePermission("/api/v1/admin/content-versions/alert/12/restore", "POST")).toBe("alerts:edit");
    expect(resolveAdminRoutePermission("/api/v1/admin/content-versions/blog_post/5/restore", "POST")).toBe("blog:write");
    expect(resolveAdminRoutePermission("/api/v1/admin/content-versions/agency/3/restore", "POST")).toBe("agencies:write");
    expect(resolveAdminRoutePermission("/api/v1/admin/content-versions/agency_status_hub/3/restore", "POST")).toBe("agencies:write");
    expect(resolveAdminRoutePermission("/api/v1/admin/status-hubs", "GET")).toBe("agencies:read");
    expect(resolveAdminRoutePermission("/api/v1/admin/status-hubs/7", "GET")).toBe("agencies:read");
    expect(resolveAdminRoutePermission("/api/v1/admin/status-hubs", "POST")).toBe("agencies:write");
    expect(resolveAdminRoutePermission("/api/v1/admin/status-hubs/7", "PATCH")).toBe("agencies:write");
    expect(resolveAdminRoutePermission("/api/v1/admin/status-hubs/7", "DELETE")).toBe("agencies:delete");

    expect(hasAdminPermission("content_manager", "audit:read")).toBe(false);
    expect(hasAdminPermission("content_manager", "alerts:edit")).toBe(true);
    expect(hasAdminPermission("content_manager", "agencies:write")).toBe(false);

    expect(hasAdminPermission("read_only", "audit:read")).toBe(true);
    expect(hasAdminPermission("read_only", "alerts:edit")).toBe(false);
    expect(hasAdminPermission("read_only", "blog:write")).toBe(false);
    expect(hasAdminPermission("read_only", "agencies:write")).toBe(false);
  });

  it("enforces Gate 7 jobs:read and jobs:manage permissions across roles and routes", () => {
    expect(hasAdminPermission("super_admin", "jobs:read")).toBe(true);
    expect(hasAdminPermission("super_admin", "jobs:manage")).toBe(true);
    expect(hasAdminPermission("administrator", "jobs:read")).toBe(true);
    expect(hasAdminPermission("administrator", "jobs:manage")).toBe(true);

    expect(hasAdminPermission("editor", "jobs:read")).toBe(false);
    expect(hasAdminPermission("editor", "jobs:manage")).toBe(false);
    expect(hasAdminPermission("content_manager", "jobs:read")).toBe(false);
    expect(hasAdminPermission("content_manager", "jobs:manage")).toBe(false);

    expect(hasAdminPermission("read_only", "jobs:read")).toBe(true);
    expect(hasAdminPermission("read_only", "jobs:manage")).toBe(false);

    expect(resolveAdminRoutePermission("/api/v1/admin/ops/jobs", "GET")).toBe("jobs:read");
    expect(resolveAdminRoutePermission("/api/v1/admin/ops/schedules", "GET")).toBe("jobs:read");
    expect(resolveAdminRoutePermission("/api/v1/admin/ops/jobs", "POST")).toBe("jobs:manage");
    expect(resolveAdminRoutePermission("/api/v1/admin/ops/jobs/12/retry", "POST")).toBe("jobs:manage");
    expect(resolveAdminRoutePermission("/api/v1/admin/ops/jobs/12/cancel", "POST")).toBe("jobs:manage");
    expect(resolveAdminRoutePermission("/api/v1/admin/ops/worker/run", "POST")).toBe("jobs:manage");
    expect(resolveAdminRoutePermission("/api/v1/admin/ops/schedules/portal-health-digest", "PATCH")).toBe("jobs:manage");
  });

  it("enforces Gate 4 cms:read and cms:write permissions across roles and routes", () => {
    expect(hasAdminPermission("super_admin", "cms:read")).toBe(true);
    expect(hasAdminPermission("super_admin", "cms:write")).toBe(true);
    expect(hasAdminPermission("administrator", "cms:read")).toBe(true);
    expect(hasAdminPermission("administrator", "cms:write")).toBe(true);
    expect(hasAdminPermission("editor", "cms:read")).toBe(true);
    expect(hasAdminPermission("editor", "cms:write")).toBe(false);

    expect(hasAdminPermission("content_manager", "cms:read")).toBe(true);
    expect(hasAdminPermission("content_manager", "cms:write")).toBe(false);
    expect(hasAdminPermission("read_only", "cms:read")).toBe(true);
    expect(hasAdminPermission("read_only", "cms:write")).toBe(false);

    expect(resolveAdminRoutePermission("/api/v1/admin/cms-pages", "GET")).toBe("cms:read");
    expect(resolveAdminRoutePermission("/api/v1/admin/cms-pages/4", "GET")).toBe("cms:read");
    expect(resolveAdminRoutePermission("/api/v1/admin/cms-pages", "POST")).toBe("cms:write");
    expect(resolveAdminRoutePermission("/api/v1/admin/cms-pages/4", "PATCH")).toBe("cms:write");
    expect(resolveAdminRoutePermission("/api/v1/admin/content-versions/cms_page/4", "GET")).toBe("dashboard:read");
    expect(resolveAdminRoutePermission("/api/v1/admin/content-versions/cms_page/4/restore", "POST")).toBe("cms:write");
  });

  it("enforces Gate 5 parity inspection (dashboard:read) and reconcile (settings:write)", () => {
    expect(resolveAdminRoutePermission("/api/v1/admin/phase2-parity", "GET")).toBe("dashboard:read");
    expect(resolveAdminRoutePermission("/api/v1/admin/phase2-parity/reconcile", "POST")).toBe("settings:write");
    expect(hasAdminPermission("super_admin", "settings:write")).toBe(true);
    expect(hasAdminPermission("administrator", "settings:write")).toBe(true);
    expect(hasAdminPermission("editor", "settings:write")).toBe(false);
    expect(hasAdminPermission("content_manager", "settings:write")).toBe(false);
    expect(hasAdminPermission("read_only", "settings:write")).toBe(false);
  });

  it("enforces Phase 3 Gate 1 workflow checklist, review submission, and preview token routes", () => {
    expect(resolveAdminRoutePermission("/api/v1/admin/alerts/10/checklist", "GET")).toBe("alerts:read");
    expect(resolveAdminRoutePermission("/api/v1/admin/alerts/10/submit-review", "POST")).toBe("alerts:edit");
    expect(resolveAdminRoutePermission("/api/v1/admin/blog/10/submit-review", "POST")).toBe("blog:write");
    expect(resolveAdminRoutePermission("/api/v1/admin/preview-tokens", "GET")).toBe("dashboard:read");
    expect(resolveAdminRoutePermission("/api/v1/admin/preview-tokens", "POST")).toBe("dashboard:read");
    expect(resolveAdminRoutePermission("/api/v1/admin/preview-tokens/10/revoke", "POST")).toBe("dashboard:read");
  });

  it("restricts /api/v1/admin/alerts/export to super_admin and administrator only", () => {
    expect(resolveAdminRoutePermission("/api/v1/admin/alerts/export", "GET")).toBe("alerts:export");
    expect(hasAdminPermission("super_admin", "alerts:export")).toBe(true);
    expect(hasAdminPermission("administrator", "alerts:export")).toBe(true);
    expect(hasAdminPermission("editor", "alerts:export")).toBe(false);
    expect(hasAdminPermission("content_manager", "alerts:export")).toBe(false);
    expect(hasAdminPermission("read_only", "alerts:export")).toBe(false);
  });

  it("enforces Gate 3 RBAC: editor can draft Telegram/Social, admin-only approves/sends/manages", () => {
    expect(resolveAdminRoutePermission("/api/v1/admin/notifications/queue", "GET")).toBe("notifications:read");
    expect(resolveAdminRoutePermission("/api/v1/admin/notifications/queue/drain", "POST")).toBe("notifications:manage");
    expect(resolveAdminRoutePermission("/api/v1/admin/notifications/queue/5/retry", "POST")).toBe("notifications:manage");

    expect(resolveAdminRoutePermission("/api/v1/admin/telegram-queue", "GET")).toBe("telegram_queue:read");
    expect(resolveAdminRoutePermission("/api/v1/admin/telegram-queue", "POST")).toBe("telegram_queue:draft");
    expect(resolveAdminRoutePermission("/api/v1/admin/telegram-queue/5", "PATCH")).toBe("telegram_queue:draft");
    expect(resolveAdminRoutePermission("/api/v1/admin/telegram-queue/5/approve", "POST")).toBe("telegram_queue:approve");
    expect(resolveAdminRoutePermission("/api/v1/admin/telegram-queue/5/send", "POST")).toBe("telegram_queue:approve");
    expect(resolveAdminRoutePermission("/api/v1/admin/telegram-queue/5/retry", "POST")).toBe("telegram_queue:approve");

    expect(resolveAdminRoutePermission("/api/v1/admin/social-drafts", "GET")).toBe("social_drafts:read");
    expect(resolveAdminRoutePermission("/api/v1/admin/social-drafts/generate", "POST")).toBe("social_drafts:draft");
    expect(resolveAdminRoutePermission("/api/v1/admin/social-drafts/5", "PATCH")).toBe("social_drafts:draft");
    expect(resolveAdminRoutePermission("/api/v1/admin/social-drafts/5/approve", "POST")).toBe("social_drafts:approve");
    expect(resolveAdminRoutePermission("/api/v1/admin/social-drafts/5/mark-posted", "POST")).toBe("social_drafts:approve");

    expect(hasAdminPermission("editor", "telegram_queue:draft")).toBe(true);
    expect(hasAdminPermission("editor", "telegram_queue:approve")).toBe(false);
    expect(hasAdminPermission("editor", "social_drafts:draft")).toBe(true);
    expect(hasAdminPermission("editor", "social_drafts:approve")).toBe(false);
    expect(hasAdminPermission("editor", "notifications:manage")).toBe(false);

    expect(hasAdminPermission("administrator", "telegram_queue:approve")).toBe(true);
    expect(hasAdminPermission("administrator", "social_drafts:approve")).toBe(true);
    expect(hasAdminPermission("administrator", "notifications:manage")).toBe(true);
    expect(hasAdminPermission("administrator", "notifications:read")).toBe(true);
    expect(hasAdminPermission("read_only", "notifications:read")).toBe(false);
    expect(hasAdminPermission("read_only", "notifications:manage")).toBe(false);
    expect(hasAdminPermission("read_only", "telegram_queue:read")).toBe(false);
    expect(hasAdminPermission("read_only", "telegram_queue:draft")).toBe(false);
    expect(hasAdminPermission("read_only", "social_drafts:read")).toBe(false);
    expect(hasAdminPermission("read_only", "social_drafts:draft")).toBe(false);
  });

  it("restricts CEO scorecard / revenue read & mutations and DB backup/export/dry-run to admins only", () => {
    expect(resolveAdminRoutePermission("/api/v1/admin/analytics", "GET")).toBe("analytics:read");
    expect(resolveAdminRoutePermission("/api/v1/admin/scorecard", "GET")).toBe("revenue:read");
    expect(resolveAdminRoutePermission("/api/v1/admin/scorecard/revenue", "GET")).toBe("revenue:read");
    expect(resolveAdminRoutePermission("/api/v1/admin/scorecard/revenue", "POST")).toBe("scorecard:write");
    expect(resolveAdminRoutePermission("/api/v1/admin/scorecard/revenue/12", "DELETE")).toBe("scorecard:write");

    expect(resolveAdminRoutePermission("/api/v1/admin/backups", "GET")).toBe("backups:manage");
    expect(resolveAdminRoutePermission("/api/v1/admin/backups/export", "GET")).toBe("backups:manage");
    expect(resolveAdminRoutePermission("/api/v1/admin/backups/snapshot", "POST")).toBe("backups:manage");
    expect(resolveAdminRoutePermission("/api/v1/admin/backups/dry-run", "POST")).toBe("backups:manage");

    expect(hasAdminPermission("super_admin", "revenue:read")).toBe(true);
    expect(hasAdminPermission("super_admin", "scorecard:write")).toBe(true);
    expect(hasAdminPermission("super_admin", "backups:manage")).toBe(true);
    expect(hasAdminPermission("administrator", "revenue:read")).toBe(true);
    expect(hasAdminPermission("administrator", "scorecard:write")).toBe(true);
    expect(hasAdminPermission("administrator", "backups:manage")).toBe(true);

    expect(hasAdminPermission("editor", "revenue:read")).toBe(false);
    expect(hasAdminPermission("editor", "scorecard:write")).toBe(false);
    expect(hasAdminPermission("editor", "backups:manage")).toBe(false);
    expect(hasAdminPermission("content_manager", "revenue:read")).toBe(false);
    expect(hasAdminPermission("content_manager", "scorecard:write")).toBe(false);
    expect(hasAdminPermission("content_manager", "backups:manage")).toBe(false);
    expect(hasAdminPermission("read_only", "revenue:read")).toBe(false);
    expect(hasAdminPermission("read_only", "scorecard:write")).toBe(false);
    expect(hasAdminPermission("read_only", "backups:manage")).toBe(false);
  });

  it("enforces seo:read, seo:write, and media:write across dynamic SEO & cover generator routes", () => {
    expect(resolveAdminRoutePermission("/api/v1/admin/seo", "GET")).toBe("seo:read");
    expect(resolveAdminRoutePermission("/api/v1/admin/seo", "PATCH")).toBe("seo:write");
    expect(resolveAdminRoutePermission("/api/v1/admin/seo/sitemap/regenerate", "POST")).toBe("seo:write");
    expect(resolveAdminRoutePermission("/api/v1/admin/seo/indexnow/submit", "POST")).toBe("seo:write");
    expect(resolveAdminRoutePermission("/api/v1/admin/covers/templates", "GET")).toBe("seo:read");
    expect(resolveAdminRoutePermission("/api/v1/admin/covers/templates", "POST")).toBe("seo:write");
    expect(resolveAdminRoutePermission("/api/v1/admin/covers/templates/3", "PATCH")).toBe("seo:write");
    expect(resolveAdminRoutePermission("/api/v1/admin/covers/templates/3", "DELETE")).toBe("seo:write");
    expect(resolveAdminRoutePermission("/api/v1/admin/covers/generate", "POST")).toBe("media:write");
    expect(resolveAdminRoutePermission("/api/v1/admin/covers/save", "POST")).toBe("media:write");

    expect(hasAdminPermission("super_admin", "seo:write")).toBe(true);
    expect(hasAdminPermission("administrator", "seo:write")).toBe(true);
    expect(hasAdminPermission("editor", "seo:read")).toBe(true);
    expect(hasAdminPermission("editor", "seo:write")).toBe(false);
    expect(hasAdminPermission("editor", "media:write")).toBe(true);
    expect(hasAdminPermission("content_manager", "seo:write")).toBe(false);
    expect(hasAdminPermission("read_only", "seo:read")).toBe(true);
    expect(hasAdminPermission("read_only", "seo:write")).toBe(false);
  });

  it("enforces admin-only writes for all Phase 4 Gate 2A Institutions and Taxonomies routes", () => {
    expect(resolveAdminRoutePermission("/api/v1/admin/institutions", "GET")).toBe("institutions:read");
    expect(resolveAdminRoutePermission("/api/v1/admin/institutions/duplicates", "GET")).toBe("institutions:read");
    expect(resolveAdminRoutePermission("/api/v1/admin/institutions/quality-report", "GET")).toBe("institutions:read");
    expect(resolveAdminRoutePermission("/api/v1/admin/institutions/export", "GET")).toBe("institutions:read");
    expect(resolveAdminRoutePermission("/api/v1/admin/institutions", "POST")).toBe("institutions:write");
    expect(resolveAdminRoutePermission("/api/v1/admin/institutions/merge", "POST")).toBe("institutions:write");
    expect(resolveAdminRoutePermission("/api/v1/admin/institutions/batch-publish-tier-a", "POST")).toBe("institutions:write");
    expect(resolveAdminRoutePermission("/api/v1/admin/institutions/42", "PATCH")).toBe("institutions:write");
    expect(resolveAdminRoutePermission("/api/v1/admin/institutions/42", "DELETE")).toBe("institutions:delete");
    expect(resolveAdminRoutePermission("/api/v1/admin/institutions/import", "POST")).toBe("institutions:import");

    expect(resolveAdminRoutePermission("/api/v1/admin/taxonomies", "GET")).toBe("taxonomies:read");
    expect(resolveAdminRoutePermission("/api/v1/admin/taxonomies", "POST")).toBe("taxonomies:write");
    expect(resolveAdminRoutePermission("/api/v1/admin/taxonomies/8", "PATCH")).toBe("taxonomies:write");
    expect(resolveAdminRoutePermission("/api/v1/admin/taxonomies/8", "DELETE")).toBe("taxonomies:delete");

    for (const nonAdmin of ["editor", "content_manager", "read_only"] as const) {
      expect(hasAdminPermission(nonAdmin, "institutions:read")).toBe(true);
      expect(hasAdminPermission(nonAdmin, "taxonomies:read")).toBe(true);
      expect(hasAdminPermission(nonAdmin, "institutions:write")).toBe(false);
      expect(hasAdminPermission(nonAdmin, "institutions:delete")).toBe(false);
      expect(hasAdminPermission(nonAdmin, "institutions:import")).toBe(false);
      expect(hasAdminPermission(nonAdmin, "taxonomies:write")).toBe(false);
      expect(hasAdminPermission(nonAdmin, "taxonomies:delete")).toBe(false);
    }

    for (const adminRole of ["super_admin", "administrator"] as const) {
      expect(hasAdminPermission(adminRole, "institutions:write")).toBe(true);
      expect(hasAdminPermission(adminRole, "institutions:delete")).toBe(true);
      expect(hasAdminPermission(adminRole, "institutions:import")).toBe(true);
      expect(hasAdminPermission(adminRole, "taxonomies:write")).toBe(true);
      expect(hasAdminPermission(adminRole, "taxonomies:delete")).toBe(true);
    }
  });

  it("enforces admin-only permissions for Gate 3 API keys, webhooks, OpenAPI, templates & user operations", () => {
    expect(resolveAdminRoutePermission("/api/v1/admin/openapi.json", "GET")).toBe("automation:manage");
    expect(resolveAdminRoutePermission("/api/v1/admin/api-keys", "POST")).toBe("automation:manage");
    expect(resolveAdminRoutePermission("/api/v1/admin/webhooks", "POST")).toBe("automation:manage");
    expect(resolveAdminRoutePermission("/api/v1/admin/notifications/templates", "GET")).toBe("notifications:read");
    expect(resolveAdminRoutePermission("/api/v1/admin/notifications/templates/job_published_email", "PATCH")).toBe("notifications:manage");
    expect(resolveAdminRoutePermission("/api/v1/admin/notifications/templates/test-send", "POST")).toBe("notifications:manage");
    expect(resolveAdminRoutePermission("/api/v1/admin/users/web/42/detail", "GET")).toBe("users:manage");
    expect(resolveAdminRoutePermission("/api/v1/admin/users/web/42/export", "GET")).toBe("users:manage");
    expect(resolveAdminRoutePermission("/api/v1/admin/users/keywords/export", "GET")).toBe("users:manage");

    expect(hasAdminPermission("editor", "automation:manage")).toBe(false);
    expect(hasAdminPermission("editor", "notifications:manage")).toBe(false);
    expect(hasAdminPermission("editor", "users:manage")).toBe(false);
    expect(hasAdminPermission("read_only", "automation:manage")).toBe(false);
    expect(hasAdminPermission("administrator", "automation:manage")).toBe(true);
    expect(hasAdminPermission("super_admin", "automation:manage")).toBe(true);
  });

  it("enforces super_admin-only roles:manage for Gate 4 staff MFA reset", () => {
    expect(resolveAdminRoutePermission("/api/v1/admin/staff/2/mfa/reset", "POST")).toBe("roles:manage");
    expect(hasAdminPermission("super_admin", "roles:manage")).toBe(true);
    for (const nonSuper of ["administrator", "editor", "content_manager", "read_only"] as const) {
      expect(hasAdminPermission(nonSuper, "roles:manage")).toBe(false);
    }
  });

  it("enforces Gate 5 portal monitoring and link-check RBAC routes", () => {
    expect(resolveAdminRoutePermission("/api/v1/admin/portals/1/history", "GET")).toBe("portals:read");
    expect(resolveAdminRoutePermission("/api/v1/admin/portals/1/trigger-check", "POST")).toBe("portals:write");
    expect(resolveAdminRoutePermission("/api/v1/admin/portals/trigger-check-all", "POST")).toBe("portals:write");
    expect(resolveAdminRoutePermission("/api/v1/admin/link-checks", "GET")).toBe("alerts:read");
    expect(resolveAdminRoutePermission("/api/v1/admin/link-checks/run", "POST")).toBe("portals:write");
    expect(resolveAdminRoutePermission("/api/v1/admin/alerts/9/check-links", "POST")).toBe("alerts:edit");

    expect(hasAdminPermission("editor", "portals:write")).toBe(false);
    expect(hasAdminPermission("read_only", "portals:write")).toBe(false);
    expect(hasAdminPermission("content_manager", "portals:write")).toBe(false);
    expect(hasAdminPermission("administrator", "portals:write")).toBe(true);
    expect(hasAdminPermission("super_admin", "portals:write")).toBe(true);
  });
});
