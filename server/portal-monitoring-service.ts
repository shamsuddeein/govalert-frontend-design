import crypto from "node:crypto";
import { lookup as nodeDnsLookup } from "node:dns/promises";
import type { Client } from "@libsql/client";
import {
  isPrivateOrReservedIpAddress,
  isSafePublicHttpsUrl,
} from "./institutions-taxonomies-service";

export type ProbeDnsLookup = (
  hostname: string,
  options: { all: true; verbatim: true },
) => Promise<Array<{ address: string; family: number }>>;

export type ProbeStatus =
  | "ok"
  | "redirect"
  | "client_error"
  | "server_error"
  | "timeout"
  | "network_error"
  | "blocked_ssrf"
  | "blocked_http"
  | "invalid_url";

export interface UrlProbeResult {
  status: ProbeStatus;
  httpStatus: number | null;
  finalUrl: string | null;
  redirectCount: number;
  responseTimeMs: number;
  contentHash: string;
  errorMessage: string | null;
}

export interface PortalHealthCheckOutcome {
  portalId: number;
  portalName: string;
  url: string;
  portalStatus: "online" | "maintenance" | "offline";
  healthStatus: "HEALTHY" | "DEGRADED" | "DOWN";
  consecutiveFailures: number;
  uptimePercentage: number;
  hasChange: boolean;
  probe: UrlProbeResult;
  snapshot: {
    id: number;
    portal: number;
    content_hash: string;
    status_code: number;
    response_time_ms: number;
    scrape_method_used: string;
    has_change: boolean;
    triggered_alert: boolean;
    created_at: string;
    timestamp: string;
  };
}

export interface LinkCheckRowRecord {
  id: number;
  entity_type: "alert" | "portal" | "agency_hub";
  entity_id: number;
  entity_title?: string | null;
  entity_ref?: string | null;
  agency_acronym?: string | null;
  target_url: string;
  check_kind: "official_link" | "portal_health";
  status: ProbeStatus;
  http_status: number | null;
  final_url: string | null;
  redirect_count: number;
  response_time_ms: number;
  error_message: string | null;
  checked_by: string;
  checked_at: string;
}

const MAX_REDIRECT_HOPS = 3;
const DEFAULT_TIMEOUT_MS = 8000;
const MAX_BODY_BYTES = 64 * 1024;
const USER_AGENT = "RecruitmentAlertMonitor/1.0 (+https://www.recruitmentalert.com.ng)";

export async function ensureMonitoringTables(dbClient: Pick<Client, "execute">): Promise<void> {
  await dbClient.execute(`CREATE TABLE IF NOT EXISTS snapshots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    content_hash TEXT NOT NULL,
    raw_content TEXT,
    status_code INTEGER NOT NULL DEFAULT 200,
    response_time_ms INTEGER NOT NULL DEFAULT 0,
    scrape_method_used TEXT DEFAULT 'REQUESTS',
    has_change INTEGER NOT NULL DEFAULT 0,
    triggered_alert INTEGER NOT NULL DEFAULT 0,
    created_at TEXT DEFAULT (CURRENT_TIMESTAMP),
    portal_id INTEGER REFERENCES portals(id) ON DELETE CASCADE
  )`);
  await dbClient.execute(`CREATE TABLE IF NOT EXISTS link_checks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    entity_type TEXT NOT NULL DEFAULT 'alert',
    entity_id INTEGER NOT NULL,
    target_url TEXT NOT NULL,
    check_kind TEXT NOT NULL DEFAULT 'official_link',
    status TEXT NOT NULL,
    http_status INTEGER,
    final_url TEXT,
    redirect_count INTEGER NOT NULL DEFAULT 0,
    response_time_ms INTEGER NOT NULL DEFAULT 0,
    error_message TEXT,
    checked_by TEXT NOT NULL DEFAULT 'system',
    checked_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
  )`);
}

async function assertPublicTargetWithDns(
  rawUrl: string,
  lookupFn: ProbeDnsLookup,
): Promise<{ ok: true; url: string } | { ok: false; status: "invalid_url" | "blocked_ssrf" | "network_error"; error: string }> {
  let parsed: URL;
  try {
    parsed = new URL(String(rawUrl || "").trim());
  } catch {
    return { ok: false, status: "invalid_url", error: "Malformed target URL." };
  }

  if (!isSafePublicHttpsUrl(parsed.toString())) {
    return {
      ok: false,
      status: "blocked_ssrf",
      error: "Target URL must be public HTTPS without credentials or private/localhost hostnames.",
    };
  }

  const hostname = parsed.hostname.trim().toLowerCase().replace(/^\[|\]$/g, "");
  try {
    const records = await lookupFn(hostname, { all: true, verbatim: true });
    if (!Array.isArray(records) || records.length === 0) {
      return {
        ok: false,
        status: "network_error",
        error: `DNS lookup returned no addresses for '${hostname}'.`,
      };
    }
    for (const rec of records) {
      if (isPrivateOrReservedIpAddress(rec.address)) {
        return {
          ok: false,
          status: "blocked_ssrf",
          error: `Host '${hostname}' resolved to a private or reserved IP address and was blocked.`,
        };
      }
    }
  } catch (err: unknown) {
    return {
      ok: false,
      status: "network_error",
      error: err instanceof Error ? `DNS resolution failed: ${err.message}` : "DNS resolution failed.",
    };
  }

  return { ok: true, url: parsed.toString() };
}

async function readBoundedBodyHash(res: Response): Promise<string> {
  const hash = crypto.createHash("sha256");
  if (!res.body) {
    const txt = await res.text().catch(() => "");
    hash.update(txt.slice(0, MAX_BODY_BYTES));
    return hash.digest("hex");
  }
  const reader = res.body.getReader();
  let total = 0;
  try {
    while (total < MAX_BODY_BYTES) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      const take = Math.min(value.byteLength, MAX_BODY_BYTES - total);
      hash.update(value.subarray(0, take));
      total += take;
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  return hash.digest("hex");
}

function classifyHttpStatus(httpStatus: number): ProbeStatus {
  if (httpStatus >= 200 && httpStatus < 300) return "ok";
  if (httpStatus >= 300 && httpStatus < 400) return "redirect";
  // 401/403/429 usually means the official site's WAF blocked our
  // checker (e.g. UNIZIK roles page: 403 to Vercel IP, 200 in a
  // browser). That is not proof the link is broken for applicants.
  if (httpStatus === 401 || httpStatus === 403 || httpStatus === 429) return "blocked_http";
  if (httpStatus >= 400 && httpStatus < 500) return "client_error";
  return "server_error";
}

/**
 * Probes an external official HTTPS URL safely with DNS SSRF validation,
 * manual redirect hop checks, bounded timeout, and bounded 64 KB body read.
 */
export async function safeProbePublicUrl(
  rawUrl: string,
  opts?: {
    fetchImpl?: typeof fetch;
    lookupImpl?: ProbeDnsLookup;
    timeoutMs?: number;
  },
): Promise<UrlProbeResult> {
  const startedAt = Date.now();
  const fetchFn = opts?.fetchImpl ?? fetch;
  const lookupFn = opts?.lookupImpl ?? (nodeDnsLookup as unknown as ProbeDnsLookup);
  const timeoutMs = Math.max(1000, Math.min(15000, opts?.timeoutMs ?? DEFAULT_TIMEOUT_MS));

  let currentUrl = String(rawUrl || "").trim();
  if (!currentUrl) {
    return {
      status: "invalid_url",
      httpStatus: null,
      finalUrl: null,
      redirectCount: 0,
      responseTimeMs: 0,
      contentHash: "",
      errorMessage: "Empty target URL.",
    };
  }

  let redirectCount = 0;

  while (true) {
    const ssrfCheck = await assertPublicTargetWithDns(currentUrl, lookupFn);
    if (!ssrfCheck.ok) {
      return {
        status: ssrfCheck.status,
        httpStatus: null,
        finalUrl: currentUrl,
        redirectCount,
        responseTimeMs: Date.now() - startedAt,
        contentHash: "",
        errorMessage: ssrfCheck.error,
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response: Response;
    try {
      response = await fetchFn(ssrfCheck.url, {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "user-agent": USER_AGENT,
          accept: "text/html,application/xhtml+xml,*/*;q=0.8",
        },
      });
    } catch (err: unknown) {
      clearTimeout(timer);
      const isTimeout =
        (err instanceof Error && err.name === "AbortError") ||
        String((err as { message?: unknown })?.message || "").toLowerCase().includes("abort");
      return {
        status: isTimeout ? "timeout" : "network_error",
        httpStatus: null,
        finalUrl: ssrfCheck.url,
        redirectCount,
        responseTimeMs: Date.now() - startedAt,
        contentHash: "",
        errorMessage: isTimeout
          ? `Request timed out after ${timeoutMs}ms.`
          : err instanceof Error
            ? err.message.slice(0, 300)
            : "Network error while probing URL.",
      };
    }
    clearTimeout(timer);

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      await response.body?.cancel().catch(() => {});
      if (!location) {
        return {
          status: "redirect",
          httpStatus: response.status,
          finalUrl: ssrfCheck.url,
          redirectCount,
          responseTimeMs: Date.now() - startedAt,
          contentHash: "",
          errorMessage: `HTTP ${response.status} redirect without Location header.`,
        };
      }
      if (redirectCount >= MAX_REDIRECT_HOPS) {
        return {
          status: "redirect",
          httpStatus: response.status,
          finalUrl: ssrfCheck.url,
          redirectCount,
          responseTimeMs: Date.now() - startedAt,
          contentHash: "",
          errorMessage: `Exceeded maximum ${MAX_REDIRECT_HOPS} redirect hops.`,
        };
      }
      let nextUrl: string;
      try {
        nextUrl = new URL(location, ssrfCheck.url).toString();
      } catch {
        return {
          status: "invalid_url",
          httpStatus: response.status,
          finalUrl: ssrfCheck.url,
          redirectCount,
          responseTimeMs: Date.now() - startedAt,
          contentHash: "",
          errorMessage: "Malformed redirect Location header.",
        };
      }
      redirectCount += 1;
      currentUrl = nextUrl;
      continue;
    }

    const contentHash = await readBoundedBodyHash(response);
    const probeStatus = classifyHttpStatus(response.status);
    return {
      status: probeStatus,
      httpStatus: response.status,
      finalUrl: ssrfCheck.url,
      redirectCount,
      responseTimeMs: Date.now() - startedAt,
      contentHash,
      errorMessage: probeStatus === "ok" ? null : `HTTP ${response.status}`,
    };
  }
}

async function recordLinkCheckRow(
  dbClient: Pick<Client, "execute">,
  input: {
    entityType: "alert" | "portal" | "agency_hub";
    entityId: number;
    targetUrl: string;
    checkKind: "official_link" | "portal_health";
    probe: UrlProbeResult;
    checkedBy: string;
    nowIso: string;
  },
): Promise<number> {
  await ensureMonitoringTables(dbClient);
  const res = await dbClient.execute({
    sql: `INSERT INTO link_checks (
            entity_type, entity_id, target_url, check_kind, status,
            http_status, final_url, redirect_count, response_time_ms,
            error_message, checked_by, checked_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      input.entityType,
      input.entityId,
      input.targetUrl,
      input.checkKind,
      input.probe.status,
      input.probe.httpStatus,
      input.probe.finalUrl,
      input.probe.redirectCount,
      input.probe.responseTimeMs,
      input.probe.errorMessage,
      input.checkedBy,
      input.nowIso,
    ],
  });
  return Number(res.lastInsertRowid || 0);
}

/**
 * Checks a single portal URL, inserts a snapshot (without raw HTML blobs) and a link_checks row,
 * and updates portal health metrics. Never alters any alert publishing state.
 */
export async function checkPortalHealthById(
  dbClient: Pick<Client, "execute">,
  portalId: number,
  opts?: {
    checkedBy?: string;
    fetchImpl?: typeof fetch;
    lookupImpl?: ProbeDnsLookup;
  },
): Promise<PortalHealthCheckOutcome | null> {
  await ensureMonitoringTables(dbClient);
  const pRes = await dbClient.execute({
    sql: "SELECT id, name, url, consecutive_failures, last_successful_check_at, last_change_detected_at FROM portals WHERE id = ? LIMIT 1",
    args: [portalId],
  });
  const portal = pRes.rows[0] as Record<string, unknown> | undefined;
  if (!portal) return null;

  const portalName = String(portal.name || "Official Portal");
  const targetUrl = String(portal.url || "").trim();
  const prevFailures = Number(portal.consecutive_failures || 0);
  const prevHashRes = await dbClient.execute({
    sql: "SELECT content_hash FROM snapshots WHERE portal_id = ? ORDER BY created_at DESC, id DESC LIMIT 1",
    args: [portalId],
  });
  const prevHash = prevHashRes.rows[0]?.content_hash ? String(prevHashRes.rows[0].content_hash) : "";

  const probe = await safeProbePublicUrl(targetUrl, {
    fetchImpl: opts?.fetchImpl,
    lookupImpl: opts?.lookupImpl,
  });
  const nowIso = new Date().toISOString();
  const isOk = probe.status === "ok";
  const nextFailures = isOk ? 0 : prevFailures + 1;
  const portalStatus: "online" | "maintenance" | "offline" = isOk
    ? "online"
    : probe.httpStatus === 503 || probe.httpStatus === 502 || nextFailures < 2
      ? "maintenance"
      : "offline";
  const healthStatus: "HEALTHY" | "DEGRADED" | "DOWN" = isOk
    ? "HEALTHY"
    : portalStatus === "maintenance"
      ? "DEGRADED"
      : "DOWN";

  const effectiveHash = probe.contentHash || `err:${probe.status}:${probe.httpStatus ?? 0}`;
  const hasChange = Boolean(isOk && prevHash && effectiveHash !== prevHash);
  const statusCode = probe.httpStatus ?? 0;

  const snapRes = await dbClient.execute({
    sql: `INSERT INTO snapshots (
            content_hash, raw_content, status_code, response_time_ms,
            scrape_method_used, has_change, triggered_alert, created_at, portal_id
          ) VALUES (?, '', ?, ?, 'REQUESTS', ?, 0, ?, ?)`,
    args: [effectiveHash, statusCode, probe.responseTimeMs, hasChange ? 1 : 0, nowIso, portalId],
  });
  const snapshotId = Number(snapRes.lastInsertRowid || 0);

  const uptimeRes = await dbClient.execute({
    sql: `SELECT COUNT(*) AS total,
                 SUM(CASE WHEN status_code >= 200 AND status_code < 300 THEN 1 ELSE 0 END) AS ok_cnt
          FROM (
            SELECT status_code FROM snapshots WHERE portal_id = ? ORDER BY created_at DESC, id DESC LIMIT 30
          )`,
    args: [portalId],
  });
  const tot = Number(uptimeRes.rows[0]?.total || 1);
  const okCnt = Number(uptimeRes.rows[0]?.ok_cnt || (isOk ? 1 : 0));
  const uptimePercentage = Number(((okCnt / Math.max(1, tot)) * 100).toFixed(1));

  await dbClient.execute({
    sql: `UPDATE portals
          SET status = ?,
              health_status = ?,
              last_checked_at = ?,
              last_successful_check_at = ?,
              last_change_detected_at = ?,
              consecutive_failures = ?,
              response_time_ms = ?,
              uptime_percentage = ?,
              updated_at = ?
          WHERE id = ?`,
    args: [
      portalStatus,
      healthStatus,
      nowIso,
      isOk ? nowIso : (portal.last_successful_check_at ? String(portal.last_successful_check_at) : null),
      hasChange ? nowIso : (portal.last_change_detected_at ? String(portal.last_change_detected_at) : null),
      nextFailures,
      probe.responseTimeMs,
      uptimePercentage,
      nowIso,
      portalId,
    ],
  });

  await recordLinkCheckRow(dbClient, {
    entityType: "portal",
    entityId: portalId,
    targetUrl,
    checkKind: "portal_health",
    probe,
    checkedBy: opts?.checkedBy || "system",
    nowIso,
  });

  return {
    portalId,
    portalName,
    url: targetUrl,
    portalStatus,
    healthStatus,
    consecutiveFailures: nextFailures,
    uptimePercentage,
    hasChange,
    probe,
    snapshot: {
      id: snapshotId,
      portal: portalId,
      content_hash: effectiveHash,
      status_code: statusCode,
      response_time_ms: probe.responseTimeMs,
      scrape_method_used: "REQUESTS",
      has_change: hasChange,
      triggered_alert: false,
      created_at: nowIso,
      timestamp: nowIso,
    },
  };
}

/**
 * Checks up to `limit` active portals ordered oldest-checked-first.
 */
export async function runPortalHealthBatch(
  dbClient: Pick<Client, "execute">,
  opts?: {
    limit?: number;
    checkedBy?: string;
    fetchImpl?: typeof fetch;
    lookupImpl?: ProbeDnsLookup;
  },
): Promise<{
  checked: number;
  online: number;
  maintenance: number;
  offline: number;
  blocked_ssrf: number;
  results: Array<{ portal_id: number; name: string; status: string; http_status: number | null; response_time_ms: number }>;
}> {
  const limit = Math.max(1, Math.min(25, Number(opts?.limit || 15)));
  const candidates = await dbClient.execute({
    sql: `SELECT id FROM portals
          WHERE is_active = 1
          ORDER BY CASE WHEN last_checked_at IS NULL THEN 0 ELSE 1 END ASC, last_checked_at ASC, id ASC
          LIMIT ?`,
    args: [limit],
  });

  const outcomes: PortalHealthCheckOutcome[] = [];
  for (const row of candidates.rows) {
    const out = await checkPortalHealthById(dbClient, Number(row.id), opts);
    if (out) outcomes.push(out);
  }

  return {
    checked: outcomes.length,
    online: outcomes.filter((o) => o.portalStatus === "online").length,
    maintenance: outcomes.filter((o) => o.portalStatus === "maintenance").length,
    offline: outcomes.filter((o) => o.portalStatus === "offline").length,
    blocked_ssrf: outcomes.filter((o) => o.probe.status === "blocked_ssrf").length,
    results: outcomes.map((o) => ({
      portal_id: o.portalId,
      name: o.portalName,
      status: o.portalStatus,
      http_status: o.probe.httpStatus,
      response_time_ms: o.probe.responseTimeMs,
    })),
  };
}

/**
 * Report-only link check for a single alert's official source_url and apply_url.
 * Strictly report-only: never modifies alerts.status or unpublishes any listing.
 */
export async function checkAlertOfficialLinksById(
  dbClient: Pick<Client, "execute">,
  alertId: number,
  opts?: {
    checkedBy?: string;
    fetchImpl?: typeof fetch;
    lookupImpl?: ProbeDnsLookup;
  },
): Promise<{ checked: number; rows: Array<{ target_url: string; status: ProbeStatus; http_status: number | null; error_message: string | null }> } | null> {
  await ensureMonitoringTables(dbClient);
  const res = await dbClient.execute({
    sql: "SELECT id, source_url, apply_url FROM alerts WHERE id = ? LIMIT 1",
    args: [alertId],
  });
  const alert = res.rows[0] as Record<string, unknown> | undefined;
  if (!alert) return null;

  const urls = Array.from(
    new Set(
      [String(alert.source_url || "").trim(), String(alert.apply_url || "").trim()].filter(Boolean),
    ),
  );
  const checkedBy = opts?.checkedBy || "system";
  const rows: Array<{ target_url: string; status: ProbeStatus; http_status: number | null; error_message: string | null }> = [];

  for (const targetUrl of urls) {
    const probe = await safeProbePublicUrl(targetUrl, {
      fetchImpl: opts?.fetchImpl,
      lookupImpl: opts?.lookupImpl,
    });
    const nowIso = new Date().toISOString();
    await recordLinkCheckRow(dbClient, {
      entityType: "alert",
      entityId: alertId,
      targetUrl,
      checkKind: "official_link",
      probe,
      checkedBy,
      nowIso,
    });
    rows.push({
      target_url: targetUrl,
      status: probe.status,
      http_status: probe.httpStatus,
      error_message: probe.errorMessage,
    });
  }

  return { checked: rows.length, rows };
}

/**
 * Scheduled/manual report-only sweep of published alerts' official URLs (least recently checked first).
 * Never mutates alerts.status or unpublishes any listing.
 */
export async function runAlertLinkCheckBatch(
  dbClient: Pick<Client, "execute">,
  opts?: {
    limit?: number;
    checkedBy?: string;
    fetchImpl?: typeof fetch;
    lookupImpl?: ProbeDnsLookup;
  },
): Promise<{
  alerts_scanned: number;
  urls_checked: number;
  ok: number;
  broken: number;
  blocked_ssrf: number;
}> {
  await ensureMonitoringTables(dbClient);
  const limit = Math.max(1, Math.min(30, Number(opts?.limit || 15)));
  const candidates = await dbClient.execute({
    sql: `SELECT a.id,
                 MAX(lc.checked_at) AS last_link_check
          FROM alerts a
          LEFT JOIN link_checks lc
            ON lc.entity_type = 'alert' AND lc.entity_id = a.id
          WHERE a.status = 'APPROVED'
            AND (a.closing_date IS NULL OR TRIM(a.closing_date) = ''
                 OR substr(TRIM(a.closing_date), 1, 10) >= date('now', '+1 hour'))
          GROUP BY a.id
          ORDER BY CASE WHEN last_link_check IS NULL THEN 0 ELSE 1 END ASC, last_link_check ASC, a.id ASC
          LIMIT ?`,
    args: [limit],
  });

  let alertsScanned = 0;
  let urlsChecked = 0;
  let ok = 0;
  let broken = 0;
  let blockedSsrf = 0;

  for (const row of candidates.rows) {
    const out = await checkAlertOfficialLinksById(dbClient, Number(row.id), opts);
    if (!out) continue;
    alertsScanned += 1;
    urlsChecked += out.checked;
    for (const item of out.rows) {
      if (item.status === "ok") ok += 1;
      else if (item.status === "blocked_ssrf") blockedSsrf += 1;
      else if (item.status === "blocked_http") { /* WAF-blocked checker, not broken */ }
      else broken += 1;
    }
  }

  return {
    alerts_scanned: alertsScanned,
    urls_checked: urlsChecked,
    ok,
    broken,
    blocked_ssrf: blockedSsrf,
  };
}

export async function listLinkCheckReport(
  dbClient: Pick<Client, "execute">,
  params?: {
    status?: string;
    entityType?: string;
    limit?: number;
  },
): Promise<{
  summary: {
    total: number;
    ok: number;
    broken: number;
    blocked_ssrf: number;
  };
  results: LinkCheckRowRecord[];
}> {
  await ensureMonitoringTables(dbClient);
  const limit = Math.max(1, Math.min(100, Number(params?.limit || 50)));
  const statusFilter = String(params?.status || "all").trim().toLowerCase();
  const entityTypeFilter = String(params?.entityType || "all").trim().toLowerCase();

  // Compute latest status per (entity_type, entity_id, target_url)
  const allRowsRes = await dbClient.execute(`
    SELECT lc.id, lc.entity_type, lc.entity_id, lc.target_url, lc.check_kind, lc.status,
           lc.http_status, lc.final_url, lc.redirect_count, lc.response_time_ms,
           lc.error_message, lc.checked_by, lc.checked_at,
           COALESCE(a.title, p.name) AS entity_title,
           ag.acronym AS agency_acronym
    FROM link_checks lc
    LEFT JOIN alerts a ON lc.entity_type = 'alert' AND lc.entity_id = a.id
    LEFT JOIN portals p ON lc.entity_type = 'portal' AND lc.entity_id = p.id
    LEFT JOIN agencies ag ON ag.id = COALESCE(a.agency_id, p.agency_id)
    WHERE lc.id IN (
      SELECT MAX(id) FROM link_checks GROUP BY entity_type, entity_id, target_url
    )
    ORDER BY lc.checked_at DESC, lc.id DESC
  `);

  const mapped: LinkCheckRowRecord[] = allRowsRes.rows.map((r) => {
    const et = String(r.entity_type || "alert") as LinkCheckRowRecord["entity_type"];
    const eid = Number(r.entity_id);
    return {
      id: Number(r.id),
      entity_type: et,
      entity_id: eid,
      entity_title: r.entity_title ? String(r.entity_title) : null,
      entity_ref: et === "alert" ? `${String(eid).padStart(4, "0")}-GA` : null,
      agency_acronym: r.agency_acronym ? String(r.agency_acronym) : null,
      target_url: String(r.target_url || ""),
      check_kind: String(r.check_kind || "official_link") as LinkCheckRowRecord["check_kind"],
      status: String(r.status || "network_error") as ProbeStatus,
      http_status: r.http_status === null || r.http_status === undefined ? null : Number(r.http_status),
      final_url: r.final_url ? String(r.final_url) : null,
      redirect_count: Number(r.redirect_count || 0),
      response_time_ms: Number(r.response_time_ms || 0),
      error_message: r.error_message ? String(r.error_message) : null,
      checked_by: String(r.checked_by || "system"),
      checked_at: String(r.checked_at || ""),
    };
  });

  const summary = {
    total: mapped.length,
    ok: mapped.filter((m) => m.status === "ok").length,
    broken: mapped.filter((m) => m.status !== "ok" && m.status !== "blocked_ssrf" && m.status !== "blocked_http").length,
    blocked_ssrf: mapped.filter((m) => m.status === "blocked_ssrf").length,
  };

  const filtered = mapped
    .filter((row) => {
      if (entityTypeFilter !== "all" && row.entity_type !== entityTypeFilter) return false;
      if (statusFilter === "ok") return row.status === "ok";
      if (statusFilter === "broken" || statusFilter === "issues") return row.status !== "ok";
      return true;
    })
    .slice(0, limit);

  return { summary, results: filtered };
}
