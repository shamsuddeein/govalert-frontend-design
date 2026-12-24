export type AdminRole =
  | "super_admin"
  | "administrator"
  | "editor"
  | "content_manager"
  | "read_only";

export const ADMIN_ROLES: readonly AdminRole[] = [
  "super_admin",
  "administrator",
  "editor",
  "content_manager",
  "read_only",
] as const;

export type InvitableStaffRole = Exclude<AdminRole, "super_admin">;

/**
 * Architectural Correction C: Staff invitations & web-user promotions may ONLY
 * grant non-Super-Admin roles. `super_admin` is never an invitable option.
 */
export const INVITABLE_STAFF_ROLES: readonly InvitableStaffRole[] = [
  "administrator",
  "editor",
  "content_manager",
  "read_only",
] as const;

export function isInvitableStaffRole(value: unknown): value is InvitableStaffRole {
  return typeof value === "string" && (INVITABLE_STAFF_ROLES as readonly string[]).includes(value);
}

export const ADMIN_ROLE_LABELS: Record<AdminRole, string> = {
  super_admin: "Super Admin",
  administrator: "Administrator",
  editor: "Editor",
  content_manager: "Content Manager",
  read_only: "Read-only",
};

export type AdminPermission =
  | "dashboard:read"
  | "analytics:read"
  | "revenue:read"
  | "scorecard:write"
  | "backups:manage"
  | "audit:read"
  | "alerts:read"
  | "alerts:export"
  | "alerts:create"
  | "alerts:edit"
  | "alerts:review"
  | "alerts:publish"
  | "alerts:delete"
  | "broadcast:send"
  | "agencies:read"
  | "agencies:write"
  | "agencies:delete"
  | "domains:read"
  | "domains:submit"
  | "domains:approve"
  | "portals:read"
  | "portals:write"
  | "blog:read"
  | "blog:write"
  | "blog:delete"
  | "media:read"
  | "media:write"
  | "media:delete"
  | "institutions:read"
  | "institutions:review"
  | "institutions:write"
  | "institutions:delete"
  | "institutions:import"
  | "taxonomies:read"
  | "taxonomies:write"
  | "taxonomies:delete"
  | "automation:manage"
  | "users:read"
  | "users:manage"
  | "users:delete"
  | "roles:manage"
  | "staff:read"
  | "staff:invite"
  | "staff:promote"
  | "settings:read"
  | "settings:write"
  | "flags:write"
  | "redirects:read"
  | "redirects:write"
  | "redirects:delete"
  | "seo:read"
  | "seo:write"
  | "cms:read"
  | "cms:write"
  | "jobs:read"
  | "jobs:manage"
  | "notifications:read"
  | "notifications:manage"
  | "telegram_queue:read"
  | "telegram_queue:draft"
  | "telegram_queue:approve"
  | "social_drafts:read"
  | "social_drafts:draft"
  | "social_drafts:approve"
  | "security:self";

const ALL_PERMISSIONS: readonly AdminPermission[] = [
  "dashboard:read",
  "analytics:read",
  "revenue:read",
  "scorecard:write",
  "backups:manage",
  "audit:read",
  "alerts:read",
  "alerts:export",
  "alerts:create",
  "alerts:edit",
  "alerts:review",
  "alerts:publish",
  "alerts:delete",
  "broadcast:send",
  "agencies:read",
  "agencies:write",
  "agencies:delete",
  "domains:read",
  "domains:submit",
  "domains:approve",
  "portals:read",
  "portals:write",
  "blog:read",
  "blog:write",
  "blog:delete",
  "media:read",
  "media:write",
  "media:delete",
  "institutions:read",
  "institutions:review",
  "institutions:write",
  "institutions:delete",
  "institutions:import",
  "taxonomies:read",
  "taxonomies:write",
  "taxonomies:delete",
  "automation:manage",
  "users:read",
  "users:manage",
  "users:delete",
  "roles:manage",
  "staff:read",
  "staff:invite",
  "staff:promote",
  "settings:read",
  "settings:write",
  "flags:write",
  "redirects:read",
  "redirects:write",
  "redirects:delete",
  "seo:read",
  "seo:write",
  "cms:read",
  "cms:write",
  "jobs:read",
  "jobs:manage",
  "notifications:read",
  "notifications:manage",
  "telegram_queue:read",
  "telegram_queue:draft",
  "telegram_queue:approve",
  "social_drafts:read",
  "social_drafts:draft",
  "social_drafts:approve",
  "security:self",
];

const ROLE_PERMISSION_MATRIX: Record<AdminRole, ReadonlySet<AdminPermission>> = {
  super_admin: new Set<AdminPermission>(ALL_PERMISSIONS),
  administrator: new Set<AdminPermission>([
    "dashboard:read",
    "analytics:read",
    "revenue:read",
    "scorecard:write",
    "backups:manage",
    "audit:read",
    "alerts:read",
    "alerts:export",
    "alerts:create",
    "alerts:edit",
    "alerts:review",
    "alerts:publish",
    "alerts:delete",
    "broadcast:send",
    "agencies:read",
    "agencies:write",
    "agencies:delete",
    "domains:read",
    "domains:submit",
    "domains:approve",
    "portals:read",
    "portals:write",
    "blog:read",
    "blog:write",
    "blog:delete",
    "media:read",
    "media:write",
    "media:delete",
    "institutions:read",
    "institutions:review",
    "institutions:write",
    "institutions:delete",
    "institutions:import",
    "taxonomies:read",
    "taxonomies:write",
    "taxonomies:delete",
    "automation:manage",
    "users:read",
    "users:manage",
    "settings:read",
    "settings:write",
    "flags:write",
    "redirects:read",
    "redirects:write",
    "redirects:delete",
    "seo:read",
    "seo:write",
    "cms:read",
    "cms:write",
    "jobs:read",
    "jobs:manage",
    "notifications:read",
    "notifications:manage",
    "telegram_queue:read",
    "telegram_queue:draft",
    "telegram_queue:approve",
    "social_drafts:read",
    "social_drafts:draft",
    "social_drafts:approve",
    "security:self",
  ]),
  editor: new Set<AdminPermission>([
    "dashboard:read",
    "analytics:read",
    "alerts:read",
    "alerts:create",
    "alerts:edit",
    "alerts:review",
    "alerts:publish",
    "agencies:read",
    "domains:read",
    "domains:submit",
    "portals:read",
    "blog:read",
    "blog:write",
    "media:read",
    "media:write",
    "institutions:read",
    "taxonomies:read",
    "settings:read",
    "redirects:read",
    "seo:read",
    "cms:read",
    "notifications:read",
    "telegram_queue:read",
    "telegram_queue:draft",
    "social_drafts:read",
    "social_drafts:draft",
    "security:self",
  ]),
  content_manager: new Set<AdminPermission>([
    "dashboard:read",
    "analytics:read",
    "alerts:read",
    "alerts:create",
    "alerts:edit",
    "agencies:read",
    "domains:read",
    "domains:submit",
    "portals:read",
    "blog:read",
    "blog:write",
    "media:read",
    "media:write",
    "institutions:read",
    "taxonomies:read",
    "settings:read",
    "redirects:read",
    "seo:read",
    "cms:read",
    "notifications:read",
    "telegram_queue:read",
    "telegram_queue:draft",
    "social_drafts:read",
    "social_drafts:draft",
    "security:self",
  ]),
  read_only: new Set<AdminPermission>([
    "dashboard:read",
    "analytics:read",
    "audit:read",
    "alerts:read",
    "agencies:read",
    "domains:read",
    "portals:read",
    "blog:read",
    "media:read",
    "institutions:read",
    "taxonomies:read",
    "users:read",
    "settings:read",
    "redirects:read",
    "seo:read",
    "cms:read",
    "jobs:read",
    "security:self",
  ]),
};

export function isValidAdminRole(value: unknown): value is AdminRole {
  return typeof value === "string" && (ADMIN_ROLES as readonly string[]).includes(value);
}

/**
 * Resolves the effective AdminRole for a staff account.
 * Owner guarantee: `isSuperuser === true` ALWAYS resolves to `super_admin` when no
 * explicit role row exists (and prevents accidental lockout).
 * Non-superuser staff default to `read_only` if no explicit role row exists yet.
 */
export function resolveEffectiveAdminRole(params: {
  isSuperuser: boolean;
  storedRole?: string | null;
}): AdminRole {
  if (params.storedRole && isValidAdminRole(params.storedRole)) {
    return params.storedRole;
  }
  return params.isSuperuser ? "super_admin" : "read_only";
}

export function getPermissionsForRole(role: AdminRole): AdminPermission[] {
  return Array.from(ROLE_PERMISSION_MATRIX[role]);
}

export function hasAdminPermission(role: AdminRole, permission: AdminPermission): boolean {
  return ROLE_PERMISSION_MATRIX[role].has(permission);
}

/**
 * Maps every `/api/v1/admin/*` pathname + HTTP method to its required server-side permission.
 * Fails closed: returns `"roles:manage"` (Super Admin only) for any unknown mutating admin route.
 */
export function resolveAdminRoutePermission(
  pathname: string,
  method: string,
): AdminPermission | null {
  const m = method.toUpperCase();

  // Auth / self-security endpoints (allowed for any authenticated staff member)
  if (
    pathname === "/api/v1/admin/auth/me" ||
    pathname.startsWith("/api/v1/admin/auth/mfa/") ||
    pathname === "/api/v1/admin/auth/reauth" ||
    pathname === "/api/v1/admin/auth/step-up-status" ||
    pathname === "/api/v1/admin/auth/sessions" ||
    pathname.startsWith("/api/v1/admin/auth/sessions/")
  ) {
    return "security:self";
  }

  // Staff role, invitation & web-user promotion management (Super Admin only)
  if (pathname === "/api/v1/admin/staff" && m === "GET") return "roles:manage";
  if (pathname === "/api/v1/admin/staff/invitations" && m === "GET") return "staff:read";
  if (pathname === "/api/v1/admin/staff/invitations" && m === "POST") return "staff:invite";
  if (/^\/api\/v1\/admin\/staff\/invitations\/\d+\/revoke$/.test(pathname) && m === "POST") {
    return "staff:invite";
  }
  if (/^\/api\/v1\/admin\/users\/\d+\/promote$/.test(pathname) && m === "POST") {
    return "staff:promote";
  }
  if (/^\/api\/v1\/admin\/staff\/\d+\/role$/.test(pathname) && m === "PATCH") return "roles:manage";
  if (/^\/api\/v1\/admin\/users\/\d+\/role$/.test(pathname) && m === "PATCH") return "roles:manage";

  // Audit logs & safe CSV export
  if ((pathname === "/api/v1/admin/audit-logs" || pathname === "/api/v1/admin/audit-logs/export") && m === "GET") {
    return "audit:read";
  }

  // Content version history & Correction D trust-gated restore (Gate 6)
  if (pathname === "/api/v1/admin/content-versions" && m === "GET") return "dashboard:read";
  if (/^\/api\/v1\/admin\/content-versions\/(alert|blog_post|agency|agency_status_hub|cms_page)\/\d+$/.test(pathname) && m === "GET") {
    return "dashboard:read";
  }
  if (/^\/api\/v1\/admin\/content-versions\/alert\/\d+\/restore$/.test(pathname) && m === "POST") {
    return "alerts:edit";
  }
  if (/^\/api\/v1\/admin\/content-versions\/blog_post\/\d+\/restore$/.test(pathname) && m === "POST") {
    return "blog:write";
  }
  if (/^\/api\/v1\/admin\/content-versions\/agency\/\d+\/restore$/.test(pathname) && m === "POST") {
    return "agencies:write";
  }
  if (/^\/api\/v1\/admin\/content-versions\/agency_status_hub\/\d+\/restore$/.test(pathname) && m === "POST") {
    return "agencies:write";
  }
  if (/^\/api\/v1\/admin\/content-versions\/cms_page\/\d+\/restore$/.test(pathname) && m === "POST") {
    return "cms:write";
  }

  // Analytics, CEO Scorecard (Revenue read/write admin-only) & Admin-only Backups
  if (pathname === "/api/v1/admin/analytics" && m === "GET") return "analytics:read";
  if (
    (pathname === "/api/v1/admin/scorecard" || pathname === "/api/v1/admin/scorecard/revenue") &&
    m === "GET"
  ) {
    return "revenue:read";
  }
  if (pathname === "/api/v1/admin/scorecard/revenue" && m === "POST") return "scorecard:write";
  if (/^\/api\/v1\/admin\/scorecard\/revenue\/\d+$/.test(pathname) && m === "DELETE") {
    return "scorecard:write";
  }
  if (
    (pathname === "/api/v1/admin/backups" ||
      pathname === "/api/v1/admin/backups/export" ||
      pathname === "/api/v1/admin/backups/full/status") &&
    m === "GET"
  ) {
    return "backups:manage";
  }
  if (
    (pathname === "/api/v1/admin/backups/snapshot" ||
      pathname === "/api/v1/admin/backups/dry-run" ||
      pathname === "/api/v1/admin/backups/full/run") &&
    m === "POST"
  ) {
    return "backups:manage";
  }

  // Dynamic SEO, Sitemap, Robots/llms, IndexNow & Cover Templates (Phase 4 Gate 2)
  if ((pathname === "/api/v1/admin/seo" || pathname === "/api/v1/admin/covers/templates") && m === "GET") {
    return "seo:read";
  }
  if (
    (pathname === "/api/v1/admin/seo" && m === "PATCH") ||
    (pathname === "/api/v1/admin/seo/sitemap/regenerate" && m === "POST") ||
    (pathname === "/api/v1/admin/seo/indexnow/submit" && m === "POST") ||
    (pathname === "/api/v1/admin/covers/templates" && m === "POST") ||
    (/^\/api\/v1\/admin\/covers\/templates\/\d+$/.test(pathname) && (m === "PATCH" || m === "DELETE"))
  ) {
    return "seo:write";
  }
  if ((pathname === "/api/v1/admin/covers/generate" || pathname === "/api/v1/admin/covers/save") && m === "POST") {
    return "media:write";
  }
  if (pathname === "/api/v1/admin/system-health" && m === "GET") return "dashboard:read";
  if (pathname === "/api/v1/admin/content-audit" && m === "GET") return "dashboard:read";
  if (pathname === "/api/v1/admin/bootstrap" && m === "GET") return "dashboard:read";

  // Alerts
  if ((pathname === "/api/v1/admin/alerts" || pathname === "/api/v1/admin/alerts/stats") && m === "GET") {
    return "alerts:read";
  }
  if (pathname === "/api/v1/admin/alerts/export" && m === "GET") {
    return "alerts:export";
  }
  if (/^\/api\/v1\/admin\/alerts\/\d+$/.test(pathname) && m === "GET") return "alerts:read";
  if (/^\/api\/v1\/admin\/alerts\/\d+\/checklist$/.test(pathname) && m === "GET") return "alerts:read";
  if ((pathname === "/api/v1/admin/alerts" || pathname === "/api/v1/admin/alerts/import") && m === "POST") {
    return "alerts:create";
  }
  if (/^\/api\/v1\/admin\/alerts\/\d+\/clone$/.test(pathname) && m === "POST") return "alerts:create";
  if (/^\/api\/v1\/admin\/alerts\/\d+$/.test(pathname) && m === "PATCH") return "alerts:edit";
  if (/^\/api\/v1\/admin\/alerts\/\d+\/check-links$/.test(pathname) && m === "POST") return "alerts:edit";
  if (/^\/api\/v1\/admin\/alerts\/\d+\/submit-review$/.test(pathname) && m === "POST") return "alerts:edit";
  if (/^\/api\/v1\/admin\/alerts\/\d+$/.test(pathname) && m === "DELETE") return "alerts:delete";
  if (/^\/api\/v1\/admin\/alerts\/\d+\/(approve|publish|schedule)$/.test(pathname) && m === "POST") {
    return "alerts:publish";
  }
  if (/^\/api\/v1\/admin\/alerts\/\d+\/(reject|hold)$/.test(pathname) && m === "POST") {
    return "alerts:review";
  }

  // Signed Preview Links (entity-specific alerts:edit / blog:write additionally verified inside handler)
  if (pathname === "/api/v1/admin/preview-tokens" && (m === "GET" || m === "POST")) {
    return "dashboard:read";
  }
  if (/^\/api\/v1\/admin\/preview-tokens\/\d+\/revoke$/.test(pathname) && m === "POST") {
    return "dashboard:read";
  }

  // Broadcast, Notifications Queue, Telegram Queue & Social Drafts
  if (pathname === "/api/v1/admin/broadcast" && m === "POST") return "broadcast:send";
  if (pathname === "/api/v1/admin/notifications/retry-email" && m === "POST") return "notifications:manage";
  if ((pathname === "/api/v1/admin/notifications/counts" || pathname === "/api/v1/admin/notifications/queue") && m === "GET") {
    return "notifications:read";
  }
  if (pathname === "/api/v1/admin/notifications/queue/drain" && m === "POST") {
    return "notifications:manage";
  }
  if (/^\/api\/v1\/admin\/notifications\/queue\/\d+\/retry$/.test(pathname) && m === "POST") {
    return "notifications:manage";
  }
  if (pathname === "/api/v1/admin/notifications/templates" && m === "GET") {
    return "notifications:read";
  }
  if (
    (/^\/api\/v1\/admin\/notifications\/templates\/[^/]+$/.test(pathname) && m === "PATCH") ||
    (pathname === "/api/v1/admin/notifications/templates/preview" && m === "POST") ||
    (pathname === "/api/v1/admin/notifications/templates/test-send" && m === "POST")
  ) {
    return "notifications:manage";
  }

  if (pathname === "/api/v1/admin/telegram-queue" && m === "GET") return "telegram_queue:read";
  if (pathname === "/api/v1/admin/telegram-queue" && m === "POST") return "telegram_queue:draft";
  if (/^\/api\/v1\/admin\/telegram-queue\/\d+$/.test(pathname) && m === "PATCH") {
    return "telegram_queue:draft";
  }
  if (/^\/api\/v1\/admin\/telegram-queue\/\d+\/(approve|send|retry|cancel)$/.test(pathname) && m === "POST") {
    return "telegram_queue:approve";
  }

  if (pathname === "/api/v1/admin/social-drafts" && m === "GET") return "social_drafts:read";
  if ((pathname === "/api/v1/admin/social-drafts" || pathname === "/api/v1/admin/social-drafts/generate") && m === "POST") {
    return "social_drafts:draft";
  }
  if (/^\/api\/v1\/admin\/social-drafts\/\d+$/.test(pathname) && m === "PATCH") {
    return "social_drafts:draft";
  }
  if (/^\/api\/v1\/admin\/social-drafts\/\d+\/(approve|reject|mark-posted)$/.test(pathname) && m === "POST") {
    return "social_drafts:approve";
  }

  // Agencies & Domain Verification
  if (pathname === "/api/v1/admin/agencies" && m === "GET") return "agencies:read";
  if (/^\/api\/v1\/admin\/agencies\/\d+$/.test(pathname) && m === "GET") return "agencies:read";
  if (pathname === "/api/v1/admin/agencies" && m === "POST") return "agencies:write";
  if (/^\/api\/v1\/admin\/agencies\/\d+$/.test(pathname) && m === "PATCH") return "agencies:write";
  if (/^\/api\/v1\/admin\/agencies\/\d+$/.test(pathname) && m === "DELETE") return "agencies:delete";
  if (pathname === "/api/v1/admin/status-hubs" && m === "GET") return "agencies:read";
  if (/^\/api\/v1\/admin\/status-hubs\/\d+$/.test(pathname) && m === "GET") return "agencies:read";
  if (pathname === "/api/v1/admin/status-hubs" && m === "POST") return "agencies:write";
  if (/^\/api\/v1\/admin\/status-hubs\/\d+$/.test(pathname) && m === "PATCH") return "agencies:write";
  if (/^\/api\/v1\/admin\/status-hubs\/\d+$/.test(pathname) && m === "DELETE") return "agencies:delete";
  if (pathname === "/api/v1/admin/domain-verifications" && m === "GET") return "domains:read";
  if (/^\/api\/v1\/admin\/agencies\/\d+\/domains$/.test(pathname) && m === "POST") return "domains:submit";
  if (/^\/api\/v1\/admin\/domain-verifications\/\d+\/review$/.test(pathname) && m === "POST") {
    return "domains:approve";
  }

  // Portals
  if (pathname === "/api/v1/admin/portals" && m === "GET") return "portals:read";
  if (/^\/api\/v1\/admin\/portals\/\d+(\/history)?$/.test(pathname) && m === "GET") return "portals:read";
  if (pathname === "/api/v1/admin/portals" && m === "POST") return "portals:write";
  if (/^\/api\/v1\/admin\/portals\/\d+$/.test(pathname) && (m === "PATCH" || m === "DELETE")) return "portals:write";
  if (/^\/api\/v1\/admin\/portals\/(\d+\/trigger-check|trigger-check-all)$/.test(pathname) && m === "POST") {
    return "portals:write";
  }
  if (pathname === "/api/v1/admin/link-checks" && m === "GET") return "alerts:read";
  if (pathname === "/api/v1/admin/link-checks/run" && m === "POST") return "portals:write";

  // Blog
  if (pathname === "/api/v1/admin/blog" && m === "GET") return "blog:read";
  if (pathname === "/api/v1/admin/blog/duplicates" && m === "GET") return "blog:read";
  if (pathname === "/api/v1/admin/blog" && m === "POST") return "blog:write";
  if (/^\/api\/v1\/admin\/blog\/\d+\/(submit-review|schedule)$/.test(pathname) && m === "POST") return "blog:write";
  if (pathname === "/api/v1/admin/blog/dedupe" && m === "POST") return "blog:delete";
  if (/^\/api\/v1\/admin\/blog\/\d+$/.test(pathname) && (m === "PUT" || m === "PATCH")) return "blog:write";
  if (/^\/api\/v1\/admin\/blog\/\d+$/.test(pathname) && m === "DELETE") return "blog:delete";

  // Media Library (separate read / write / delete permissions; reconcile, soft-quarantine & restore require media:delete)
  if (pathname === "/api/v1/admin/media" && m === "GET") return "media:read";
  if (pathname === "/api/v1/admin/media/duplicates" && m === "GET") return "media:read";
  if (/^\/api\/v1\/admin\/media\/\d+$/.test(pathname) && m === "GET") return "media:read";
  if (pathname === "/api/v1/admin/media" && m === "POST") return "media:write";
  if (/^\/api\/v1\/admin\/media\/\d+$/.test(pathname) && m === "PATCH") return "media:write";
  if (/^\/api\/v1\/admin\/media\/\d+\/replace$/.test(pathname) && m === "POST") return "media:write";
  if (pathname === "/api/v1/admin/media/reconcile" && m === "POST") return "media:delete";
  if (pathname === "/api/v1/admin/media/dedupe" && m === "POST") return "media:delete";
  if (pathname === "/api/v1/admin/media/r2-backfill" && m === "POST") return "media:delete";
  if (/^\/api\/v1\/admin\/media\/\d+$/.test(pathname) && m === "DELETE") return "media:delete";
  if (/^\/api\/v1\/admin\/media\/\d+\/restore$/.test(pathname) && m === "POST") return "media:delete";

  // Institutions (Admin-only writes: super_admin & administrator)
  if (
    (pathname === "/api/v1/admin/institutions" ||
      pathname === "/api/v1/admin/institutions/duplicates" ||
      pathname === "/api/v1/admin/institutions/quality-report" ||
      pathname === "/api/v1/admin/institutions/export") &&
    m === "GET"
  ) {
    return "institutions:read";
  }
  if (pathname === "/api/v1/admin/institutions" && m === "POST") return "institutions:write";
  if (pathname === "/api/v1/admin/institutions/merge" && m === "POST") return "institutions:write";
  if (pathname === "/api/v1/admin/institutions/batch-publish-tier-a" && m === "POST") {
    return "institutions:write";
  }
  if (/^\/api\/v1\/admin\/institutions\/\d+$/.test(pathname) && m === "PATCH") {
    return "institutions:write";
  }
  if (/^\/api\/v1\/admin\/institutions\/\d+$/.test(pathname) && m === "DELETE") {
    return "institutions:delete";
  }
  if (pathname === "/api/v1/admin/institutions/import" && m === "POST") return "institutions:import";

  // Taxonomies (Categories, States, LGAs, Qualifications, Job Types, Blog Categories/Tags — Admin-only writes)
  if (pathname === "/api/v1/admin/taxonomies" && m === "GET") return "taxonomies:read";
  if (pathname === "/api/v1/admin/taxonomies" && m === "POST") return "taxonomies:write";
  if (/^\/api\/v1\/admin\/taxonomies\/\d+$/.test(pathname) && m === "PATCH") return "taxonomies:write";
  if (/^\/api\/v1\/admin\/taxonomies\/\d+$/.test(pathname) && m === "DELETE") return "taxonomies:delete";

  // Users & Keyword Subscriptions / NDPA Admin Operations
  if ((pathname === "/api/v1/admin/users" || pathname === "/api/v1/admin/users/stats") && m === "GET") {
    return "users:read";
  }
  if (
    (/^\/api\/v1\/admin\/users\/web\/\d+\/detail$/.test(pathname) && m === "GET") ||
    (/^\/api\/v1\/admin\/users\/web\/\d+\/export$/.test(pathname) && m === "GET") ||
    (pathname === "/api/v1/admin/users/keywords/export" && m === "GET") ||
    (/^\/api\/v1\/admin\/users\/keywords\/\d+\/toggle$/.test(pathname) && m === "PATCH")
  ) {
    return "users:manage";
  }
  if (/^\/api\/v1\/admin\/users\/[a-zA-Z_]+\/\d+\/toggle-active$/.test(pathname) && m === "PATCH") {
    return "users:manage";
  }
  if (/^\/api\/v1\/admin\/users\/\d+$/.test(pathname) && m === "DELETE") return "users:delete";

  // Staff Role Management, Invitations, Promotion & Step-Up Re-Auth
  if (/^\/api\/v1\/admin\/staff\/\d+\/mfa\/reset$/.test(pathname) && m === "POST") {
    return "roles:manage";
  }

  // Automation API Keys, Outbound Webhooks & OpenAPI (Admin-only)
  if (
    pathname === "/api/v1/admin/openapi.json" ||
    pathname === "/api/v1/admin/api-keys" ||
    /^\/api\/v1\/admin\/api-keys\/\d+\/revoke$/.test(pathname) ||
    pathname === "/api/v1/admin/webhooks" ||
    /^\/api\/v1\/admin\/webhooks\/\d+$/.test(pathname) ||
    pathname === "/api/v1/admin/webhooks/deliveries" ||
    /^\/api\/v1\/admin\/webhooks\/deliveries\/\d+\/retry$/.test(pathname)
  ) {
    return "automation:manage";
  }

  // Typed Settings, Feature Flags & Read-Only Integration Status (Gate 3)
  if (pathname === "/api/v1/admin/integrations/status" && m === "GET") return "settings:read";
  if (pathname === "/api/v1/admin/settings" && m === "GET") return "settings:read";
  if (pathname === "/api/v1/admin/settings" && m === "POST") return "settings:write";
  if (/^\/api\/v1\/admin\/settings\/[^/]+\/history$/.test(pathname) && m === "GET") return "settings:read";
  if (/^\/api\/v1\/admin\/settings\/[^/]+$/.test(pathname) && m === "GET") return "settings:read";
  if (/^\/api\/v1\/admin\/settings\/[^/]+$/.test(pathname) && m === "PATCH") return "settings:write";
  if (/^\/api\/v1\/admin\/settings\/[^/]+\/rollback$/.test(pathname) && m === "POST") return "settings:write";

  if (pathname === "/api/v1/admin/feature-flags" && m === "GET") return "settings:read";
  if (pathname === "/api/v1/admin/feature-flags" && m === "POST") return "flags:write";
  if (/^\/api\/v1\/admin\/feature-flags\/[^/]+\/history$/.test(pathname) && m === "GET") return "settings:read";
  if (/^\/api\/v1\/admin\/feature-flags\/[^/]+$/.test(pathname) && m === "GET") return "settings:read";
  if (/^\/api\/v1\/admin\/feature-flags\/[^/]+$/.test(pathname) && m === "PATCH") return "flags:write";
  if (/^\/api\/v1\/admin\/feature-flags\/[^/]+\/rollback$/.test(pathname) && m === "POST") return "flags:write";

  // Redirect Manager (Gate 4)
  if (pathname === "/api/v1/admin/redirects" && m === "GET") return "redirects:read";
  if (/^\/api\/v1\/admin\/redirects\/\d+$/.test(pathname) && m === "GET") return "redirects:read";
  if (pathname === "/api/v1/admin/redirects" && m === "POST") return "redirects:write";
  if (/^\/api\/v1\/admin\/redirects\/\d+$/.test(pathname) && m === "PATCH") return "redirects:write";
  if (/^\/api\/v1\/admin\/redirects\/\d+$/.test(pathname) && m === "DELETE") return "redirects:delete";

  // CMS Pages, FAQ, Homepage, SEO Hubs & Navigation/Footer (Phase 2 Gate 4)
  if (pathname === "/api/v1/admin/cms-pages" && m === "GET") return "cms:read";
  if (/^\/api\/v1\/admin\/cms-pages\/\d+$/.test(pathname) && m === "GET") return "cms:read";
  if (pathname === "/api/v1/admin/cms-pages" && m === "POST") return "cms:write";
  if (/^\/api\/v1\/admin\/cms-pages\/\d+$/.test(pathname) && m === "PATCH") return "cms:write";

  // Phase 2 Parity & Cutover Readiness (Phase 2 Gate 5)
  if (pathname === "/api/v1/admin/phase2-parity" && m === "GET") return "dashboard:read";
  if (pathname === "/api/v1/admin/phase2-parity/reconcile" && m === "POST") return "settings:write";

  // Background Operations & Scheduled Tasks Monitor (Gate 7)
  if (pathname === "/api/v1/admin/ops/jobs" && m === "GET") return "jobs:read";
  if (pathname === "/api/v1/admin/ops/schedules" && m === "GET") return "jobs:read";
  if (pathname === "/api/v1/admin/ops/jobs" && m === "POST") return "jobs:manage";
  if (/^\/api\/v1\/admin\/ops\/jobs\/\d+\/retry$/.test(pathname) && m === "POST") return "jobs:manage";
  if (/^\/api\/v1\/admin\/ops\/jobs\/\d+\/cancel$/.test(pathname) && m === "POST") return "jobs:manage";
  if (pathname === "/api/v1/admin/ops/worker/run" && m === "POST") return "jobs:manage";
  if (/^\/api\/v1\/admin\/ops\/schedules\/[^/]+$/.test(pathname) && m === "PATCH") {
    return "jobs:manage";
  }

  // Fail closed for any unknown /api/v1/admin/* path
  if (pathname.startsWith("/api/v1/admin/")) {
    return "roles:manage";
  }
  return null;
}
