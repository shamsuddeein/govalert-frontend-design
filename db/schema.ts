import { sqliteTable, text, integer, real, index, uniqueIndex } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

export const agencies = sqliteTable(
  "agencies",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    acronym: text("acronym").notNull(),
    officialDomains: text("official_domains"),
    logoUrl: text("logo_url"),
    category: text("category").notNull().default("OTHER"),
    isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
    description: text("description"),
    subscriberCount: integer("subscriber_count").notNull().default(0),
    totalAlertsSent: integer("total_alerts_sent").notNull().default(0),
    createdAt: text("created_at").default(sql`(CURRENT_TIMESTAMP)`),
    updatedAt: text("updated_at").default(sql`(CURRENT_TIMESTAMP)`),
    slug: text("slug").notNull().unique(),
    logoNeedsDarkChip: integer("logo_needs_dark_chip", { mode: "boolean" }).notNull().default(false),
    logoIsWide: integer("logo_is_wide", { mode: "boolean" }).notNull().default(false),
    avgConfidenceScore: integer("avg_confidence_score").notNull().default(90),
    falsePositives: integer("false_positives").notNull().default(0),
    scamDomainsBlocked: integer("scam_domains_blocked").notNull().default(0),
    vettedScore: integer("vetted_score").notNull().default(100),
  },
  (table) => [
    index("idx_agencies_slug").on(table.slug),
    index("idx_agencies_category").on(table.category),
    index("idx_agencies_active").on(table.isActive, table.name),
    index("idx_agencies_acronym").on(table.acronym),
  ]
);

export const agencyStatusHubs = sqliteTable(
  "agency_status_hubs",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    agencyId: integer("agency_id").references(() => agencies.id, { onDelete: "set null" }),
    agencySlug: text("agency_slug").notNull().unique(),
    checkedDate: text("checked_date").notNull(),
    checkedLabel: text("checked_label").notNull(),
    headline: text("headline").notNull(),
    summary: text("summary").notNull(),
    lastExercise: text("last_exercise").notNull().default(""),
    officialPortalLabel: text("official_portal_label").notNull().default(""),
    officialPortalUrl: text("official_portal_url").notNull().default(""),
    howToCheck: text("how_to_check").notNull().default(""),
    warning: text("warning").notNull().default(""),
    nextStep: text("next_step").notNull().default(""),
    applicationsOpen: integer("applications_open", { mode: "boolean" }).notNull().default(false),
    feeAnswer: text("fee_answer"),
    statusHeading: text("status_heading"),
    candidateHub: integer("candidate_hub", { mode: "boolean" }).notNull().default(false),
    candidateAlertHeading: text("candidate_alert_heading"),
    candidateAlertText: text("candidate_alert_text"),
    portalSafetyText: text("portal_safety_text"),
    closingSafetyText: text("closing_safety_text"),
    seoTitle: text("seo_title"),
    seoDescription: text("seo_description"),
    guideLinksJson: text("guide_links_json").notNull().default("[]"),
    keyDatesJson: text("key_dates_json").notNull().default("[]"),
    feesJson: text("fees_json").notNull().default("[]"),
    officialLinksJson: text("official_links_json").notNull().default("[]"),
    stepsJson: text("steps_json").notNull().default("[]"),
    coverImage: text("cover_image"),
    coverAlt: text("cover_alt"),
    faqsJson: text("faqs_json").notNull().default("[]"),
    relatedSlugsJson: text("related_slugs_json").notNull().default("[]"),
    isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
    updatedBy: text("updated_by").notNull().default("System"),
    createdAt: text("created_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
    updatedAt: text("updated_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
  },
  (table) => [
    uniqueIndex("idx_agency_status_hubs_slug").on(table.agencySlug),
    index("idx_agency_status_hubs_active").on(table.isActive, table.agencySlug),
    index("idx_agency_status_hubs_agency_id").on(table.agencyId),
  ]
);

export const cmsPages = sqliteTable(
  "cms_pages",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    pageKey: text("page_key").notNull().unique(),
    pageType: text("page_type").notNull().default("page"),
    routePath: text("route_path").notNull().default("/"),
    navLabel: text("nav_label").notNull().default(""),
    eyebrow: text("eyebrow").notNull().default(""),
    headline: text("headline").notNull().default(""),
    subtitle: text("subtitle").notNull().default(""),
    seoTitle: text("seo_title").notNull().default(""),
    seoDescription: text("seo_description").notNull().default(""),
    contentJson: text("content_json").notNull().default("{}"),
    isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
    checkedDate: text("checked_date").notNull().default(""),
    updatedBy: text("updated_by").notNull().default("System"),
    createdAt: text("created_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
    updatedAt: text("updated_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
  },
  (table) => [
    uniqueIndex("idx_cms_pages_key").on(table.pageKey),
    index("idx_cms_pages_type_active").on(table.pageType, table.isActive, table.pageKey),
  ]
);

export const portals = sqliteTable(
  "portals",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    url: text("url").notNull(),
    scrapeMethod: text("scrape_method").notNull().default("REQUESTS"),
    checkIntervalMinutes: integer("check_interval_minutes").notNull().default(30),
    isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
    status: text("status").notNull().default("unknown"), // online, offline, maintenance, unknown
    lastCheckedAt: text("last_checked_at"),
    lastSuccessfulCheckAt: text("last_successful_check_at"),
    lastChangeDetectedAt: text("last_change_detected_at"),
    consecutiveFailures: integer("consecutive_failures").notNull().default(0),
    uptimePercentage: real("uptime_percentage").notNull().default(0),
    notes: text("notes"),
    createdAt: text("created_at").default(sql`(CURRENT_TIMESTAMP)`),
    updatedAt: text("updated_at").default(sql`(CURRENT_TIMESTAMP)`),
    agencyId: integer("agency_id").references(() => agencies.id, { onDelete: "cascade" }),
    confidence: integer("confidence"),
    country: text("country").default("NG"),
    healthStatus: text("health_status").default("UNKNOWN"),
    pollInterval: integer("poll_interval"),
    priority: text("priority").notNull().default("MEDIUM"),
    responseTimeMs: integer("response_time_ms").notNull().default(0),
    tags: text("tags"),
    locationState: text("location_state").default("Federal"),
  },
  (table) => [
    index("idx_portals_agency").on(table.agencyId),
    index("idx_portals_status").on(table.status),
    index("idx_portals_last_checked").on(table.lastCheckedAt),
  ]
);

export const alerts = sqliteTable(
  "alerts",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    eventType: text("event_type").notNull().default("RECRUITMENT_OPEN"),
    title: text("title").notNull(),
    positions: text("positions"),
    deadline: text("deadline"),
    // Real location of the recruitment, set by hand in the admin console.
    // locationState is the Nigerian state (or "Federal"); location is the
    // free-text locality ("Arochukwu, Abia State"). Both stay null until
    // an editor fills them in — the API falls back to the portal's state.
    locationState: text("location_state"),
    location: text("location"),
    // Full public description of the notice, written at capture time.
    // Distinct from contentExcerpt (a short internal summary).
    description: text("description"),
    // The real closing date as an ISO date (YYYY-MM-DD), entered by hand.
    // Never derived from the free-text deadline above; null when the
    // advert gives no exact date. Only this field may feed the
    // JobPosting schema's validThrough.
    closingDate: text("closing_date"),
    requirements: text("requirements"),
    sourceUrl: text("source_url").notNull(),
    contentExcerpt: text("content_excerpt"),
    trustScore: integer("trust_score").notNull().default(0),
    aiClassification: text("ai_classification").notNull().default("UNCERTAIN"),
    aiConfidence: real("ai_confidence").notNull().default(0.0),
    aiRedFlags: text("ai_red_flags"),
    status: text("status").notNull().default("PENDING"), // APPROVED, PENDING, REJECTED, HELD
    isVerified: integer("is_verified", { mode: "boolean" }).notNull().default(false),
    verifiedAt: text("verified_at"),
    adminNotes: text("admin_notes"),
    recipientsCount: integer("recipients_count").notNull().default(0),
    sentAt: text("sent_at"),
    reportCount: integer("report_count").notNull().default(0),
    createdAt: text("created_at").default(sql`(CURRENT_TIMESTAMP)`),
    updatedAt: text("updated_at").default(sql`(CURRENT_TIMESTAMP)`),
    agencyId: integer("agency_id").references(() => agencies.id, { onDelete: "cascade" }),
    portalId: integer("portal_id").references(() => portals.id, { onDelete: "set null" }),
    verifiedById: integer("verified_by_id"),
    recruitmentEventId: integer("recruitment_event_id"),
    trustScoreOverriddenAt: text("trust_score_overridden_at"),
    trustScoreOverriddenById: integer("trust_score_overridden_by_id"),
    decisionSource: text("decision_source").default("AI_ASSISTED"),
    trustCategory: text("trust_category"),
    // Admin-system content fields (added 2026-12-10): cover image is a
    // media_assets URL uploaded in admin; originalPublishedDate is the
    // advert's own publication date; lastCheckedAt is when the source
    // was last re-verified; positionsSummary is the short Positions
    // cell text; intro is the plain opening paragraph.
    coverImageUrl: text("cover_image_url"),
    applyUrl: text("apply_url"),
    originalPublishedDate: text("original_published_date"),
    lastCheckedAt: text("last_checked_at"),
    positionsSummary: text("positions_summary"),
    intro: text("intro"),
    // Phase 3 Gate 1: editorial workflow, attribution, verification evidence & logged cover exceptions.
    workflowStatus: text("workflow_status").notNull().default("draft"),
    createdById: integer("created_by_id"),
    createdBy: text("created_by"),
    reviewedById: integer("reviewed_by_id"),
    reviewedBy: text("reviewed_by"),
    reviewedAt: text("reviewed_at"),
    publishedById: integer("published_by_id"),
    publishedBy: text("published_by"),
    scheduledPublishAt: text("scheduled_publish_at"),
    evidenceNotes: text("evidence_notes"),
    evidenceSnapshot: text("evidence_snapshot"),
    verificationChecklistJson: text("verification_checklist_json"),
    exceptionReason: text("exception_reason"),
    // Phase 3 Gate 2: structured application tracks and cloned source tracking.
    applicationTracksJson: text("application_tracks_json"),
    clonedFromAlertId: integer("cloned_from_alert_id"),
    // Phase 5 Gate 4: DB-first optional Job SEO metadata.
    seoTitle: text("seo_title"),
    seoDescription: text("seo_description"),
  },
  (table) => [
    index("idx_alerts_agency").on(table.agencyId),
    index("idx_alerts_status").on(table.status),
    index("idx_alerts_created_at").on(table.createdAt),
  ]
);

export const recruitmentEvents = sqliteTable("recruitment_events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  eventId: text("event_id").notNull().unique(),
  eventType: text("event_type").notNull().default("RECRUITMENT_OPEN"),
  contentHash: text("content_hash"),
  createdAt: text("created_at").default(sql`(CURRENT_TIMESTAMP)`),
  portalId: integer("portal_id").references(() => portals.id),
  status: text("status").notNull().default("NEW"),
  title: text("title"),
  deadline: text("deadline"),
  positions: text("positions"),
  fingerprint: text("fingerprint"),
  previousEventId: integer("previous_event_id"),
});

export const snapshots = sqliteTable("snapshots", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  contentHash: text("content_hash").notNull(),
  rawContent: text("raw_content"),
  statusCode: integer("status_code").notNull().default(200),
  responseTimeMs: integer("response_time_ms").notNull().default(0),
  scrapeMethodUsed: text("scrape_method_used").default("REQUESTS"),
  hasChange: integer("has_change", { mode: "boolean" }).notNull().default(false),
  triggeredAlert: integer("triggered_alert", { mode: "boolean" }).notNull().default(false),
  createdAt: text("created_at").default(sql`(CURRENT_TIMESTAMP)`),
  portalId: integer("portal_id").references(() => portals.id, { onDelete: "cascade" }),
});

export const blogPosts = sqliteTable("blog_posts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  slug: text("slug").notNull().unique(),
  excerpt: text("excerpt"),
  category: text("category").default("Verification Guide"),
  author: text("author").default("RecruitmentAlert Editorial"),
  readTime: text("read_time").default("4 min read"),
  isPublished: integer("is_published", { mode: "boolean" }).notNull().default(true),
  createdAt: text("created_at").default(sql`(CURRENT_TIMESTAMP)`),
  updatedAt: text("updated_at").default(sql`(CURRENT_TIMESTAMP)`),
  body: text("body"),
  metaDescription: text("meta_description"),
  publishedDate: text("published_date"),
  readingTime: integer("reading_time").default(4),
  content: text("content"),
  coverImageUrl: text("cover_image_url"),
  workflowStatus: text("workflow_status").notNull().default("draft"),
  createdById: integer("created_by_id"),
  createdBy: text("created_by"),
  reviewedById: integer("reviewed_by_id"),
  reviewedBy: text("reviewed_by"),
  reviewedAt: text("reviewed_at"),
  scheduledPublishAt: text("scheduled_publish_at"),
}, (table) => [
  index("idx_blog_posts_published_created").on(table.isPublished, table.createdAt),
]);

export const previewTokens = sqliteTable(
  "preview_tokens",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    tokenHash: text("token_hash").notNull().unique(),
    entityType: text("entity_type").notNull(),
    entityId: integer("entity_id").notNull(),
    createdById: integer("created_by_id"),
    createdBy: text("created_by").notNull(),
    expiresAt: text("expires_at").notNull(),
    revokedAt: text("revoked_at"),
    lastAccessedAt: text("last_accessed_at"),
    accessCount: integer("access_count").notNull().default(0),
    createdAt: text("created_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
  },
  (table) => [
    uniqueIndex("idx_preview_tokens_hash").on(table.tokenHash),
    index("idx_preview_tokens_entity").on(table.entityType, table.entityId, table.createdAt),
    index("idx_preview_tokens_expires").on(table.expiresAt, table.revokedAt),
  ]
);

// Uploaded images (agency logos, job covers, blog covers) stored in
// the database and served by /api/v1/media/<kind>/<owner_key>.
// Posting = uploading: no image ever needs a code deploy again.
export const mediaAssets = sqliteTable(
  "media_assets",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    kind: text("kind").notNull(), // logo | job-cover | blog-cover
    ownerKey: text("owner_key").notNull(), // agency slug | job ref | blog slug
    mimeType: text("mime_type").notNull(),
    dataBase64: text("data_base64").notNull(),
    byteSize: integer("byte_size").notNull().default(0),
    sha256: text("sha256"),
    width: integer("width"),
    height: integer("height"),
    altText: text("alt_text"),
    sourceUrl: text("source_url"),
    verificationStatus: text("verification_status").notNull().default("unverified"),
    uploadedBy: text("uploaded_by"),
    storageProvider: text("storage_provider").notNull().default("turso"),
    objectKey: text("object_key"),
    publicUrl: text("public_url"),
    migratedAt: text("migrated_at"),
    migrationVerifiedAt: text("migration_verified_at"),
    reconciledAt: text("reconciled_at"),
    deletedAt: text("deleted_at"),
    deletedBy: text("deleted_by"),
    deleteReason: text("delete_reason"),
    createdAt: text("created_at").default(sql`(CURRENT_TIMESTAMP)`),
    updatedAt: text("updated_at").default(sql`(CURRENT_TIMESTAMP)`),
  },
  (table) => [
    uniqueIndex("idx_media_kind_key").on(table.kind, table.ownerKey),
    index("idx_media_assets_deleted_at").on(table.deletedAt),
    index("idx_media_assets_sha256").on(table.sha256),
  ],
);

export const mediaUsages = sqliteTable(
  "media_usages",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    mediaKind: text("media_kind").notNull(),
    mediaKey: text("media_key").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: integer("entity_id").notNull(),
    usageRole: text("usage_role").notNull(),
    createdAt: text("created_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
  },
  (table) => [
    uniqueIndex("idx_media_usages_unique").on(
      table.mediaKind,
      table.mediaKey,
      table.entityType,
      table.entityId,
      table.usageRole,
    ),
    index("idx_media_usages_asset").on(table.mediaKind, table.mediaKey),
    index("idx_media_usages_entity").on(table.entityType, table.entityId),
  ],
);

export const keywordSubscriptions = sqliteTable("keyword_subscriptions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  email: text("email").notNull(),
  queryText: text("query_text").notNull(),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  createdAt: text("created_at").default(sql`(CURRENT_TIMESTAMP)`),
  lastMatchedAt: text("last_matched_at"),
});

export const auditLogs = sqliteTable("audit_logs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  action: text("action").notNull(),
  details: text("details"),
  actor: text("actor").default("System"),
  ipAddress: text("ip_address"),
  entityType: text("entity_type"),
  entityId: text("entity_id"),
  beforeJson: text("before_json"),
  afterJson: text("after_json"),
  diffJson: text("diff_json"),
  createdAt: text("created_at").default(sql`(CURRENT_TIMESTAMP)`),
});

export const institutions = sqliteTable("institutions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  abbreviation: text("abbreviation"),
  slug: text("slug").notNull().unique(),
  category: text("category").notNull(),
  categoryOrder: integer("category_order").notNull(),
  ownership: text("ownership"),
  institutionType: text("institution_type"),
  state: text("state"),
  lga: text("lga"),
  city: text("city"),
  officialWebsite: text("official_website"),
  recruitmentUrl: text("recruitment_url"),
  recruitmentStatus: text("recruitment_status").notNull().default("unknown"),
  sourceUrl: text("source_url").notNull(),
  sourceName: text("source_name"),
  lastCheckedAt: text("last_checked_at"),
  agencySlug: text("agency_slug"),
  logoUrl: text("logo_url"),
  reviewStatus: text("review_status").notNull().default("pending"),
  qualityScore: integer("quality_score").notNull().default(0),
  accreditationNotes: text("accreditation_notes"),
  isPublished: integer("is_published", { mode: "boolean" }).notNull().default(false),
  createdAt: text("created_at").default(sql`(CURRENT_TIMESTAMP)`),
  updatedAt: text("updated_at").default(sql`(CURRENT_TIMESTAMP)`),
}, (t) => [index("idx_institutions_category").on(t.categoryOrder), index("idx_institutions_state").on(t.state), index("idx_institutions_review").on(t.reviewStatus), index("idx_institutions_review_order").on(t.reviewStatus, t.categoryOrder, t.name)]);

// ─── Runtime Authentication, User & Notification Tables ───────────────────────

export const authUser = sqliteTable("auth_user", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  username: text("username").notNull().unique(),
  email: text("email").notNull().unique(),
  password: text("password").notNull(),
  firstName: text("first_name").notNull().default(""),
  lastName: text("last_name").notNull().default(""),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  isStaff: integer("is_staff", { mode: "boolean" }).notNull().default(false),
  isSuperuser: integer("is_superuser", { mode: "boolean" }).notNull().default(false),
  tokenVersion: integer("token_version").notNull().default(0),
  lastLogin: text("last_login"),
  dateJoined: text("date_joined").default(sql`(CURRENT_TIMESTAMP)`),
});

export const webUsers = sqliteTable("web_users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull().unique().references(() => authUser.id, { onDelete: "cascade" }),
  phone: text("phone").default(""),
  categoriesOfInterest: text("categories_of_interest").default("[]"),
  authProvider: text("auth_provider").default("email"),
  googleSub: text("google_sub").default(""),
  emailAlertsEnabled: integer("email_alerts_enabled", { mode: "boolean" }).notNull().default(true),
  inAppAlertsEnabled: integer("in_app_alerts_enabled", { mode: "boolean" }).notNull().default(true),
  preferredAgenciesJson: text("preferred_agencies_json").notNull().default("[]"),
  preferredStatesJson: text("preferred_states_json").notNull().default("[]"),
  createdAt: text("created_at").default(sql`(CURRENT_TIMESTAMP)`),
  updatedAt: text("updated_at").default(sql`(CURRENT_TIMESTAMP)`),
});

export const webUsersSavedJobs = sqliteTable(
  "web_users_saved_jobs",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    webuserId: integer("webuser_id").notNull().references(() => webUsers.id, { onDelete: "cascade" }),
    alertId: integer("alert_id").notNull().references(() => alerts.id, { onDelete: "cascade" }),
    createdAt: text("created_at").default(sql`(CURRENT_TIMESTAMP)`),
  },
  (t) => [uniqueIndex("idx_saved_jobs_user_alert").on(t.webuserId, t.alertId)],
);

export const webNotifications = sqliteTable(
  "web_notifications",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id").notNull().references(() => authUser.id, { onDelete: "cascade" }),
    alertId: integer("alert_id").references(() => alerts.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    body: text("body").notNull().default(""),
    notificationType: text("notification_type").notNull().default("NEW_JOB"),
    targetUrl: text("target_url").notNull().default(""),
    isRead: integer("is_read", { mode: "boolean" }).notNull().default(false),
    createdAt: text("created_at").default(sql`(CURRENT_TIMESTAMP)`),
  },
  (t) => [index("idx_web_notif_user").on(t.userId, t.isRead)],
);

export const pushSubscriptions = sqliteTable(
  "push_subscriptions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id").references(() => webUsers.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull().unique(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
    userAgent: text("user_agent").default(""),
    createdAt: text("created_at").default(sql`(CURRENT_TIMESTAMP)`),
    updatedAt: text("updated_at").default(sql`(CURRENT_TIMESTAMP)`),
  },
  (t) => [index("idx_push_subscriptions_user_active").on(t.userId, t.isActive)],
);

export const telegramUsers = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  telegramId: integer("telegram_id").unique(),
  username: text("username"),
  firstName: text("first_name"),
  lastName: text("last_name"),
  state: text("state").notNull().default("ACTIVE"),
  isAdmin: integer("is_admin", { mode: "boolean" }).notNull().default(false),
  receiveAlerts: integer("receive_alerts", { mode: "boolean" }).notNull().default(true),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  joinedAt: text("joined_at").default(sql`(CURRENT_TIMESTAMP)`),
  lastActiveAt: text("last_active_at"),
  createdAt: text("created_at").default(sql`(CURRENT_TIMESTAMP)`),
  updatedAt: text("updated_at").default(sql`(CURRENT_TIMESTAMP)`),
});

export const emailDeliveries = sqliteTable(
  "email_deliveries",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    alertId: integer("alert_id").references(() => alerts.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    keyword: text("keyword"),
    status: text("status").notNull().default("queued"),
    detail: text("detail"),
    errorDetail: text("error_detail"),
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(5),
    nextRetryAt: text("next_retry_at"),
    lastError: text("last_error"),
    matchReasonsJson: text("match_reasons_json").notNull().default("[]"),
    deadLetteredAt: text("dead_lettered_at"),
    sentAt: text("sent_at"),
    createdAt: text("created_at").default(sql`(CURRENT_TIMESTAMP)`),
    updatedAt: text("updated_at").default(sql`(CURRENT_TIMESTAMP)`),
  },
  (t) => [index("idx_email_deliveries_status").on(t.status, t.alertId)],
);

export const analyticsEvents = sqliteTable(
  "analytics_events",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    event: text("event").notNull(),
    path: text("path").notNull(),
    sessionHash: text("session_hash"),
    visitorHash: text("visitor_hash"),
    source: text("source"),
    referrerHost: text("referrer_host"),
    utmSource: text("utm_source"),
    utmMedium: text("utm_medium"),
    utmCampaign: text("utm_campaign"),
    jobSlug: text("job_slug"),
    category: text("category"),
    searchTerm: text("search_term"),
    createdAt: text("created_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
  },
  (t) => [
    index("analytics_events_created_idx").on(t.createdAt, t.event),
    index("idx_analytics_events_search_term").on(t.searchTerm, t.createdAt),
  ],
);

export const contentMigrations = sqliteTable("content_migrations", {
  name: text("name").primaryKey(),
  detail: text("detail"),
  appliedAt: text("applied_at").notNull(),
});

// ─── Admin Security, Sessions, MFA, RBAC, Domain Verification & Rate Limits ──

export const authSessions = sqliteTable(
  "auth_sessions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id").notNull().references(() => authUser.id, { onDelete: "cascade" }),
    familyId: text("family_id").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    userAgent: text("user_agent").notNull().default(""),
    ipAddress: text("ip_address").notNull().default(""),
    expiresAt: text("expires_at").notNull(),
    revokedAt: text("revoked_at"),
    replacedByHash: text("replaced_by_hash"),
    createdAt: text("created_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
    lastUsedAt: text("last_used_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
  },
  (t) => [
    index("idx_auth_sessions_user").on(t.userId),
    index("idx_auth_sessions_family").on(t.familyId),
  ],
);

export const staffMfa = sqliteTable("staff_mfa", {
  userId: integer("user_id").primaryKey(),
  secretEncrypted: text("secret_encrypted").notNull(),
  pendingSecretEncrypted: text("pending_secret_encrypted"),
  isEnabled: integer("is_enabled", { mode: "boolean" }).notNull().default(false),
  recoveryCodesJson: text("recovery_codes_json").notNull().default("[]"),
  enabledAt: text("enabled_at"),
  lastUsedStep: integer("last_used_step"),
  updatedAt: text("updated_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
});

export const staffRoles = sqliteTable("staff_roles", {
  userId: integer("user_id").primaryKey(),
  role: text("role").notNull(),
  assignedBy: integer("assigned_by"),
  updatedAt: text("updated_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
});

export const agencyDomainVerifications = sqliteTable(
  "agency_domain_verifications",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    agencyId: integer("agency_id").notNull().references(() => agencies.id, { onDelete: "cascade" }),
    domain: text("domain").notNull(),
    status: text("status").notNull().default("pending"),
    submittedBy: text("submitted_by").notNull(),
    submittedAt: text("submitted_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
    reviewedBy: text("reviewed_by"),
    reviewedAt: text("reviewed_at"),
    evidenceUrl: text("evidence_url"),
    evidenceNotes: text("evidence_notes"),
    reason: text("reason"),
    updatedAt: text("updated_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
  },
  (t) => [
    uniqueIndex("idx_adv_agency_domain").on(t.agencyId, t.domain),
    index("idx_adv_agency_status").on(t.agencyId, t.status),
  ],
);

export const rateLimits = sqliteTable("rate_limits", {
  bucketKey: text("bucket_key").primaryKey(),
  count: integer("count").notNull().default(0),
  resetAt: integer("reset_at").notNull(),
});

export const appSettings = sqliteTable("app_settings", {
  settingKey: text("setting_key").primaryKey(),
  category: text("category").notNull(),
  valueType: text("value_type").notNull(),
  valueJson: text("value_json").notNull(),
  version: integer("version").notNull().default(1),
  updatedBy: text("updated_by"),
  updateReason: text("update_reason"),
  createdAt: text("created_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
  updatedAt: text("updated_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
});

export const appSettingVersions = sqliteTable(
  "app_setting_versions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    settingKey: text("setting_key").notNull(),
    version: integer("version").notNull(),
    valueType: text("value_type").notNull(),
    valueJson: text("value_json").notNull(),
    previousValueJson: text("previous_value_json"),
    changedBy: text("changed_by").notNull(),
    reason: text("reason").notNull().default(""),
    createdAt: text("created_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
  },
  (t) => [
    uniqueIndex("idx_app_setting_versions_key_ver").on(t.settingKey, t.version),
    index("idx_app_setting_versions_key").on(t.settingKey, t.id),
  ],
);

export const featureFlags = sqliteTable("feature_flags", {
  flagKey: text("flag_key").primaryKey(),
  enabled: integer("enabled", { mode: "boolean" }).notNull().default(false),
  rolloutMode: text("rollout_mode").notNull().default("off"),
  description: text("description").notNull().default(""),
  version: integer("version").notNull().default(1),
  updatedBy: text("updated_by"),
  updateReason: text("update_reason"),
  createdAt: text("created_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
  updatedAt: text("updated_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
});

export const featureFlagVersions = sqliteTable(
  "feature_flag_versions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    flagKey: text("flag_key").notNull(),
    version: integer("version").notNull(),
    enabled: integer("enabled", { mode: "boolean" }).notNull(),
    rolloutMode: text("rollout_mode").notNull(),
    previousEnabled: integer("previous_enabled", { mode: "boolean" }),
    previousRolloutMode: text("previous_rollout_mode"),
    changedBy: text("changed_by").notNull(),
    reason: text("reason").notNull().default(""),
    createdAt: text("created_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
  },
  (t) => [
    uniqueIndex("idx_feature_flag_versions_key_ver").on(t.flagKey, t.version),
    index("idx_feature_flag_versions_key").on(t.flagKey, t.id),
  ],
);

export const redirects = sqliteTable(
  "redirects",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    sourcePath: text("source_path").notNull().unique(),
    targetPath: text("target_path").notNull(),
    statusCode: integer("status_code").notNull().default(301),
    redirectType: text("redirect_type").notNull().default("path"),
    isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
    isLegacySeed: integer("is_legacy_seed", { mode: "boolean" }).notNull().default(false),
    notes: text("notes").notNull().default(""),
    createdBy: text("created_by"),
    updatedBy: text("updated_by"),
    createdAt: text("created_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
    updatedAt: text("updated_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
  },
  (t) => [
    uniqueIndex("idx_redirects_source_path").on(t.sourcePath),
    index("idx_redirects_active_type").on(t.isActive, t.redirectType),
    index("idx_redirects_target_path").on(t.targetPath),
  ],
);

export const staffInvitations = sqliteTable(
  "staff_invitations",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    email: text("email").notNull(),
    role: text("role").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    status: text("status").notNull().default("pending"),
    invitedById: integer("invited_by_id").notNull(),
    invitedByUsername: text("invited_by_username").notNull(),
    note: text("note").notNull().default(""),
    expiresAt: text("expires_at").notNull(),
    acceptedUserId: integer("accepted_user_id"),
    acceptedAt: text("accepted_at"),
    revokedById: integer("revoked_by_id"),
    revokedByUsername: text("revoked_by_username"),
    revokedAt: text("revoked_at"),
    createdAt: text("created_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
    updatedAt: text("updated_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
  },
  (t) => [
    index("idx_staff_invitations_email_status").on(t.email, t.status),
    uniqueIndex("idx_staff_invitations_token_hash").on(t.tokenHash),
    index("idx_staff_invitations_status_expires").on(t.status, t.expiresAt),
  ],
);

export const contentVersions = sqliteTable(
  "content_versions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    entityType: text("entity_type").notNull(),
    entityId: integer("entity_id").notNull(),
    version: integer("version").notNull(),
    action: text("action").notNull(),
    actor: text("actor").notNull().default("System"),
    reason: text("reason").notNull().default(""),
    snapshotJson: text("snapshot_json").notNull(),
    changedFieldsJson: text("changed_fields_json").notNull().default("[]"),
    diffJson: text("diff_json").notNull().default("{}"),
    createdAt: text("created_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
  },
  (t) => [
    uniqueIndex("idx_content_versions_entity_ver").on(t.entityType, t.entityId, t.version),
    index("idx_content_versions_entity_id").on(t.entityType, t.entityId, t.id),
  ],
);

export const scheduledTasks = sqliteTable(
  "scheduled_tasks",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    taskKey: text("task_key").notNull().unique(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    jobType: text("job_type").notNull(),
    intervalMinutes: integer("interval_minutes").notNull().default(60),
    enabled: integer("enabled").notNull().default(1),
    payloadJson: text("payload_json").notNull().default("{}"),
    lastRunAt: text("last_run_at"),
    nextRunAt: text("next_run_at"),
    lastJobId: integer("last_job_id"),
    lastStatus: text("last_status").notNull().default("never"),
    updatedBy: text("updated_by").notNull().default("System"),
    createdAt: text("created_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
    updatedAt: text("updated_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
  },
  (t) => [index("idx_scheduled_tasks_due").on(t.enabled, t.nextRunAt)],
);

export const backgroundJobs = sqliteTable(
  "background_jobs",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    jobType: text("job_type").notNull(),
    scheduledTaskKey: text("scheduled_task_key"),
    idempotencyKey: text("idempotency_key").unique(),
    payloadJson: text("payload_json").notNull().default("{}"),
    status: text("status").notNull().default("queued"),
    priority: integer("priority").notNull().default(100),
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(3),
    runAfter: text("run_after").notNull().default(sql`(CURRENT_TIMESTAMP)`),
    lockedBy: text("locked_by"),
    lockedAt: text("locked_at"),
    leaseExpiresAt: text("lease_expires_at"),
    startedAt: text("started_at"),
    finishedAt: text("finished_at"),
    resultJson: text("result_json"),
    lastError: text("last_error"),
    triggeredBy: text("triggered_by").notNull().default("System"),
    createdAt: text("created_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
    updatedAt: text("updated_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
  },
  (t) => [
    uniqueIndex("idx_background_jobs_idempotency").on(t.idempotencyKey),
    index("idx_background_jobs_due").on(t.status, t.runAfter, t.priority, t.id),
    index("idx_background_jobs_lease").on(t.status, t.leaseExpiresAt),
    index("idx_background_jobs_task").on(t.scheduledTaskKey, t.createdAt),
  ],
);

export const notificationReminderReceipts = sqliteTable(
  "notification_reminder_receipts",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    alertId: integer("alert_id").notNull().references(() => alerts.id, { onDelete: "cascade" }),
    userId: integer("user_id"),
    recipientKey: text("recipient_key").notNull(),
    windowDays: integer("window_days").notNull(),
    channel: text("channel").notNull(),
    status: text("status").notNull().default("queued"),
    detail: text("detail").notNull().default(""),
    createdAt: text("created_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
  },
  (t) => [
    uniqueIndex("idx_reminder_receipts_unique").on(
      t.alertId,
      t.recipientKey,
      t.windowDays,
      t.channel,
    ),
    index("idx_reminder_receipts_alert").on(t.alertId, t.windowDays),
  ],
);

export const notificationDeliveries = sqliteTable(
  "notification_deliveries",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    alertId: integer("alert_id").notNull().references(() => alerts.id, { onDelete: "cascade" }),
    userId: integer("user_id"),
    recipientKey: text("recipient_key").notNull(),
    email: text("email"),
    channel: text("channel").notNull(),
    matchReasonsJson: text("match_reasons_json").notNull().default("[]"),
    status: text("status").notNull().default("queued"),
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(5),
    nextRetryAt: text("next_retry_at"),
    lastError: text("last_error"),
    detail: text("detail"),
    providerMessageId: text("provider_message_id"),
    sentAt: text("sent_at"),
    deadLetteredAt: text("dead_lettered_at"),
    createdAt: text("created_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
    updatedAt: text("updated_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
  },
  (t) => [
    uniqueIndex("idx_notif_deliveries_dedupe").on(t.alertId, t.recipientKey, t.channel),
    index("idx_notif_deliveries_due").on(t.status, t.channel, t.nextRetryAt, t.id),
    index("idx_notif_deliveries_alert").on(t.alertId, t.channel, t.status),
  ],
);

export const telegramQueue = sqliteTable(
  "telegram_queue",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    alertId: integer("alert_id").notNull().references(() => alerts.id, { onDelete: "cascade" }),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    channelHandle: text("channel_handle").notNull().default("@RecruitmentAlertch"),
    messageText: text("message_text").notNull(),
    targetUrl: text("target_url").notNull(),
    status: text("status").notNull().default("draft"),
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(5),
    nextRetryAt: text("next_retry_at"),
    telegramMessageId: integer("telegram_message_id"),
    lastError: text("last_error"),
    createdById: integer("created_by_id"),
    createdBy: text("created_by"),
    approvedById: integer("approved_by_id"),
    approvedBy: text("approved_by"),
    approvedAt: text("approved_at"),
    sentBy: text("sent_by"),
    sentAt: text("sent_at"),
    createdAt: text("created_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
    updatedAt: text("updated_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
  },
  (t) => [
    index("idx_telegram_queue_status").on(t.status, t.nextRetryAt, t.id),
    index("idx_telegram_queue_alert").on(t.alertId, t.status),
  ],
);

export const socialDrafts = sqliteTable(
  "social_drafts",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    alertId: integer("alert_id").notNull().references(() => alerts.id, { onDelete: "cascade" }),
    platform: text("platform").notNull(),
    copyText: text("copy_text").notNull(),
    targetUrl: text("target_url").notNull(),
    status: text("status").notNull().default("draft"),
    verifiedSnapshotJson: text("verified_snapshot_json").notNull().default("{}"),
    createdById: integer("created_by_id"),
    createdBy: text("created_by"),
    approvedById: integer("approved_by_id"),
    approvedBy: text("approved_by"),
    approvedAt: text("approved_at"),
    rejectionReason: text("rejection_reason"),
    postedUrl: text("posted_url"),
    postedBy: text("posted_by"),
    postedAt: text("posted_at"),
    createdAt: text("created_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
    updatedAt: text("updated_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
  },
  (t) => [
    index("idx_social_drafts_platform_status").on(t.platform, t.status, t.createdAt),
    index("idx_social_drafts_alert").on(t.alertId, t.platform, t.status),
  ],
);

export const ceoRevenueEntries = sqliteTable(
  "ceo_revenue_entries",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    periodDate: text("period_date").notNull(),
    sourceLabel: text("source_label").notNull(),
    amountNgn: real("amount_ngn").notNull().default(0),
    notes: text("notes").notNull().default(""),
    createdBy: text("created_by").notNull(),
    createdById: integer("created_by_id"),
    createdAt: text("created_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
    updatedAt: text("updated_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
  },
  (t) => [index("idx_ceo_revenue_period").on(t.periodDate, t.id)],
);

export const backupSnapshots = sqliteTable(
  "backup_snapshots",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    snapshotKey: text("snapshot_key").notNull().unique(),
    triggerMode: text("trigger_mode").notNull(),
    status: text("status").notNull().default("recorded"),
    format: text("format").notNull().default("json_redacted_v1"),
    tableCount: integer("table_count").notNull().default(0),
    totalRows: integer("total_rows").notNull().default(0),
    byteSize: integer("byte_size").notNull().default(0),
    sha256: text("sha256").notNull(),
    rowCountsJson: text("row_counts_json").notNull().default("{}"),
    excludedTablesJson: text("excluded_tables_json").notNull().default("[]"),
    redactedColumnsJson: text("redacted_columns_json").notNull().default("[]"),
    lastDryRunAt: text("last_dry_run_at"),
    lastDryRunOk: integer("last_dry_run_ok"),
    lastDryRunDetail: text("last_dry_run_detail"),
    createdBy: text("created_by").notNull().default("System"),
    createdAt: text("created_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
  },
  (t) => [index("idx_backup_snapshots_created").on(t.createdAt, t.id)],
);

export const seoConfig = sqliteTable("seo_config", {
  id: integer("id").primaryKey(),
  robotsTxt: text("robots_txt").notNull(),
  llmsTxt: text("llms_txt").notNull(),
  sitemapIncludeJobs: integer("sitemap_include_jobs", { mode: "boolean" }).notNull().default(true),
  sitemapIncludeAgencies: integer("sitemap_include_agencies", { mode: "boolean" }).notNull().default(true),
  sitemapIncludeBlog: integer("sitemap_include_blog", { mode: "boolean" }).notNull().default(true),
  sitemapIncludeStateHubs: integer("sitemap_include_state_hubs", { mode: "boolean" }).notNull().default(true),
  sitemapExcludedPathsJson: text("sitemap_excluded_paths_json").notNull().default("[]"),
  sitemapPrioritiesJson: text("sitemap_priorities_json").notNull().default('{"home":"1.0","jobs":"0.9","agencies":"0.8","blog":"0.85","state_hubs":"0.8","static":"0.6"}'),
  sitemapChangefreqsJson: text("sitemap_changefreqs_json").notNull().default('{"home":"daily","jobs":"daily","agencies":"weekly","blog":"weekly","state_hubs":"daily","static":"monthly"}'),
  lastSitemapGeneratedAt: text("last_sitemap_generated_at"),
  lastSitemapUrlCount: integer("last_sitemap_url_count").notNull().default(0),
  indexnowEnabled: integer("indexnow_enabled", { mode: "boolean" }).notNull().default(false),
  indexnowHost: text("indexnow_host").notNull().default("www.recruitmentalert.com.ng"),
  indexnowLastSubmittedAt: text("indexnow_last_submitted_at"),
  indexnowLastStatus: text("indexnow_last_status"),
  indexnowLastUrlCount: integer("indexnow_last_url_count").notNull().default(0),
  googleVerificationCode: text("google_verification_code").notNull().default("kR7UcDpncxOJecVqCmw0GrzlmRq77nWrG8Nd_UsTjjk"),
  bingVerificationCode: text("bing_verification_code").notNull().default(""),
  updatedBy: text("updated_by").notNull().default("System"),
  updatedAt: text("updated_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
});

export const coverPromptTemplates = sqliteTable(
  "cover_prompt_templates",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    templateKey: text("template_key").notNull().unique(),
    name: text("name").notNull(),
    targetKind: text("target_kind").notNull(),
    stylePreset: text("style_preset").notNull().default("clean-flat-editorial"),
    promptTemplate: text("prompt_template").notNull(),
    titleTemplate: text("title_template").notNull().default("{{agency_name}} Recruitment {{year}}"),
    accentColor: text("accent_color").notNull().default("#0a5c38"),
    bgColor: text("bg_color").notNull().default("#f8f9fa"),
    isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
    updatedBy: text("updated_by").notNull().default("System"),
    createdAt: text("created_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
    updatedAt: text("updated_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
  },
  (t) => [index("idx_cover_prompt_templates_kind").on(t.targetKind, t.isActive, t.templateKey)],
);

export const taxonomies = sqliteTable(
  "taxonomies",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    taxonomyType: text("taxonomy_type").notNull(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    parentSlug: text("parent_slug"),
    description: text("description").notNull().default(""),
    seoTitle: text("seo_title").notNull().default(""),
    seoDescription: text("seo_description").notNull().default(""),
    hubIntro: text("hub_intro").notNull().default(""),
    iconName: text("icon_name").notNull().default(""),
    sortOrder: integer("sort_order").notNull().default(100),
    isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
    metadataJson: text("metadata_json").notNull().default("{}"),
    updatedBy: text("updated_by").notNull().default("System"),
    createdAt: text("created_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
    updatedAt: text("updated_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
  },
  (t) => [
    uniqueIndex("idx_taxonomies_type_slug").on(t.taxonomyType, t.slug),
    index("idx_taxonomies_type_active_order").on(t.taxonomyType, t.isActive, t.sortOrder, t.name),
  ],
);

export const adminApiKeys = sqliteTable(
  "admin_api_keys",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    keyPrefix: text("key_prefix").notNull(),
    keyHash: text("key_hash").notNull().unique(),
    name: text("name").notNull(),
    scopesJson: text("scopes_json").notNull().default("[]"),
    allowedIpsJson: text("allowed_ips_json").notNull().default("[]"),
    rateLimitPerMin: integer("rate_limit_per_min").notNull().default(60),
    createdBy: text("created_by").notNull(),
    revokedAt: text("revoked_at"),
    revokedBy: text("revoked_by"),
    expiresAt: text("expires_at"),
    lastUsedAt: text("last_used_at"),
    lastUsedIp: text("last_used_ip"),
    createdAt: text("created_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
    updatedAt: text("updated_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
  },
  (t) => [index("idx_admin_api_keys_prefix").on(t.keyPrefix, t.revokedAt)],
);

export const outboundWebhooks = sqliteTable(
  "outbound_webhooks",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    targetUrl: text("target_url").notNull(),
    eventsJson: text("events_json").notNull().default("[]"),
    secretEncrypted: text("secret_encrypted").notNull(),
    secretPrefix: text("secret_prefix").notNull(),
    isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
    createdBy: text("created_by").notNull(),
    updatedBy: text("updated_by").notNull(),
    lastTriggeredAt: text("last_triggered_at"),
    lastStatus: text("last_status"),
    createdAt: text("created_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
    updatedAt: text("updated_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
  },
  (t) => [index("idx_outbound_webhooks_active").on(t.isActive, t.id)],
);

export const webhookDeliveries = sqliteTable(
  "webhook_deliveries",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    webhookId: integer("webhook_id")
      .notNull()
      .references(() => outboundWebhooks.id, { onDelete: "cascade" }),
    eventType: text("event_type").notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    payloadJson: text("payload_json").notNull(),
    signatureHeader: text("signature_header").notNull(),
    status: text("status").notNull().default("queued"),
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(5),
    responseStatus: integer("response_status"),
    responseBody: text("response_body"),
    lastError: text("last_error"),
    nextRetryAt: text("next_retry_at"),
    deliveredAt: text("delivered_at"),
    createdAt: text("created_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
    updatedAt: text("updated_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
  },
  (t) => [
    uniqueIndex("idx_webhook_deliveries_idem").on(t.webhookId, t.idempotencyKey),
    index("idx_webhook_deliveries_status").on(t.status, t.nextRetryAt, t.id),
  ],
);

export const notificationTemplates = sqliteTable(
  "notification_templates",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    templateKey: text("template_key").notNull().unique(),
    channel: text("channel").notNull(),
    name: text("name").notNull(),
    subjectTemplate: text("subject_template").notNull().default(""),
    bodyTemplate: text("body_template").notNull(),
    isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
    updatedBy: text("updated_by").notNull().default("System"),
    createdAt: text("created_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
    updatedAt: text("updated_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
  },
  (t) => [index("idx_notification_templates_channel").on(t.channel, t.isActive, t.templateKey)],
);

export const linkChecks = sqliteTable(
  "link_checks",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    entityType: text("entity_type").notNull().default("alert"),
    entityId: integer("entity_id").notNull(),
    targetUrl: text("target_url").notNull(),
    checkKind: text("check_kind").notNull().default("official_link"),
    status: text("status").notNull(),
    httpStatus: integer("http_status"),
    finalUrl: text("final_url"),
    redirectCount: integer("redirect_count").notNull().default(0),
    responseTimeMs: integer("response_time_ms").notNull().default(0),
    errorMessage: text("error_message"),
    checkedBy: text("checked_by").notNull().default("system"),
    checkedAt: text("checked_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
  },
  (t) => [
    index("idx_link_checks_entity").on(t.entityType, t.entityId, t.checkedAt, t.id),
    index("idx_link_checks_status").on(t.status, t.checkedAt, t.id),
  ],
);

