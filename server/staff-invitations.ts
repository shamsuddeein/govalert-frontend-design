import crypto from "node:crypto";
import type { Client, Transaction } from "@libsql/client";
import {
  hashPassword,
  hashToken,
  validateStaffPassword,
  verifyPassword,
} from "./auth-security";
import {
  ADMIN_ROLE_LABELS,
  INVITABLE_STAFF_ROLES,
  isInvitableStaffRole,
  type InvitableStaffRole,
} from "./rbac";

export type InvitationStatus = "pending" | "accepted" | "revoked" | "expired";

export interface StaffInvitationSummary {
  id: number;
  email: string;
  role: InvitableStaffRole;
  roleLabel: string;
  status: InvitationStatus;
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

export interface StaffInvitePreview {
  valid: true;
  emailMasked: string;
  role: InvitableStaffRole;
  roleLabel: string;
  expiresAt: string;
  invitedByUsername: string;
  note: string;
  existingAccount: boolean;
}

export class StaffInviteError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(message: string, code: string, status = 400) {
    super(message);
    this.name = "StaffInviteError";
    this.code = code;
    this.status = status;
  }
}

const INVITE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MIN_INVITE_HOURS = 1;
const MAX_INVITE_HOURS = 168; // 7 days
const DEFAULT_INVITE_HOURS = 72;

export function normalizeInviteEmail(raw: unknown): string {
  const email = String(raw || "").trim().toLowerCase();
  if (!email || email.length > 254 || !INVITE_EMAIL_RE.test(email)) {
    throw new StaffInviteError("Please provide a valid email address.", "INVALID_EMAIL", 400);
  }
  return email;
}

/**
 * Architectural Correction C: Never permit inviting or promoting anyone directly
 * as `super_admin`. Only administrator, editor, content_manager, read_only are allowed.
 */
export function assertInvitableRole(rawRole: unknown): InvitableStaffRole {
  const role = String(rawRole || "").trim();
  if (role === "super_admin") {
    throw new StaffInviteError(
      "Super Admin cannot be assigned via staff invitations or web-user promotion.",
      "SUPER_ADMIN_INVITE_FORBIDDEN",
      403,
    );
  }
  if (!isInvitableStaffRole(role)) {
    throw new StaffInviteError(
      `Invalid staff role "${role}". Allowed roles: ${INVITABLE_STAFF_ROLES.join(", ")}.`,
      "INVALID_ROLE",
      400,
    );
  }
  return role;
}

export function maskEmailAddress(email: string): string {
  const parts = String(email || "").split("@");
  if (parts.length !== 2) return "***";
  const [local, domain] = parts;
  if (local.length <= 2) return `${local[0] || "*"}***@${domain}`;
  return `${local[0]}${"*".repeat(Math.min(5, local.length - 2))}${local[local.length - 1]}@${domain}`;
}

export function generateInviteToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

function rowToSummary(row: Record<string, unknown>, nowIso: string): StaffInvitationSummary {
  const rawStatus = String(row.status || "pending") as InvitationStatus;
  const expiresAt = String(row.expires_at || "");
  const effectiveStatus: InvitationStatus =
    rawStatus === "pending" && expiresAt && expiresAt <= nowIso ? "expired" : rawStatus;
  const role = isInvitableStaffRole(String(row.role || ""))
    ? (String(row.role) as InvitableStaffRole)
    : "read_only";

  return {
    id: Number(row.id),
    email: String(row.email || ""),
    role,
    roleLabel: ADMIN_ROLE_LABELS[role],
    status: effectiveStatus,
    invitedById: Number(row.invited_by_id || 0),
    invitedByUsername: String(row.invited_by_username || ""),
    note: String(row.note || ""),
    expiresAt,
    acceptedUserId: row.accepted_user_id != null ? Number(row.accepted_user_id) : null,
    acceptedAt: row.accepted_at ? String(row.accepted_at) : null,
    revokedByUsername: row.revoked_by_username ? String(row.revoked_by_username) : null,
    revokedAt: row.revoked_at ? String(row.revoked_at) : null,
    createdAt: String(row.created_at || ""),
    updatedAt: String(row.updated_at || ""),
  };
}

async function ensureInvitationSchema(dbClient: Pick<Client, "execute">): Promise<void> {
  await dbClient.execute(`CREATE TABLE IF NOT EXISTS staff_invitations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('administrator', 'editor', 'content_manager', 'read_only')),
    token_hash TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked', 'expired')),
    invited_by_id INTEGER NOT NULL,
    invited_by_username TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    expires_at TEXT NOT NULL,
    accepted_user_id INTEGER,
    accepted_at TEXT,
    revoked_by_id INTEGER,
    revoked_by_username TEXT,
    revoked_at TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  await dbClient.execute(
    "CREATE INDEX IF NOT EXISTS idx_staff_invitations_email_status ON staff_invitations(email, status)",
  );
  await dbClient.execute(
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_staff_invitations_token_hash ON staff_invitations(token_hash)",
  );
  await dbClient.execute(
    "CREATE INDEX IF NOT EXISTS idx_staff_invitations_status_expires ON staff_invitations(status, expires_at)",
  );
}

export async function createStaffInvitation(
  dbClient: Client,
  params: {
    email: string;
    role: unknown;
    actor: { id: number; username: string; email: string };
    expiresInHours?: unknown;
    note?: unknown;
  },
): Promise<{ invitation: StaffInvitationSummary; rawToken: string }> {
  await ensureInvitationSchema(dbClient);

  const normalizedEmail = normalizeInviteEmail(params.email);
  const role = assertInvitableRole(params.role);

  if (normalizedEmail === String(params.actor.email || "").trim().toLowerCase()) {
    throw new StaffInviteError(
      "You cannot create a staff invitation for your own email address.",
      "SELF_ACTION_FORBIDDEN",
      403,
    );
  }

  const parsedHours = Number(params.expiresInHours ?? DEFAULT_INVITE_HOURS);
  const expiresInHours = Number.isFinite(parsedHours)
    ? Math.max(MIN_INVITE_HOURS, Math.min(MAX_INVITE_HOURS, Math.round(parsedHours)))
    : DEFAULT_INVITE_HOURS;
  const note = String(params.note || "").trim().slice(0, 300);

  const rawToken = generateInviteToken();
  const tokenHash = hashToken(rawToken);
  const now = new Date();
  const nowIso = now.toISOString();
  const expiresIso = new Date(now.getTime() + expiresInHours * 3600 * 1000).toISOString();

  const tx = await dbClient.transaction("write");
  try {
    const existingStaffRes = await tx.execute({
      sql: "SELECT id, is_staff, is_superuser FROM auth_user WHERE LOWER(email) = ? LIMIT 1",
      args: [normalizedEmail],
    });
    const existingUser = existingStaffRes.rows[0] as Record<string, unknown> | undefined;
    if (existingUser && (Boolean(existingUser.is_staff) || Boolean(existingUser.is_superuser))) {
      await tx.rollback();
      throw new StaffInviteError(
        `A staff account already exists for ${normalizedEmail}. Update their role directly instead.`,
        "ALREADY_STAFF",
        409,
      );
    }

    // Expire overdue pending invites for this email before checking active conflicts.
    await tx.execute({
      sql: "UPDATE staff_invitations SET status = 'expired', updated_at = ? WHERE LOWER(email) = ? AND status = 'pending' AND expires_at <= ?",
      args: [nowIso, normalizedEmail, nowIso],
    });

    const activeRes = await tx.execute({
      sql: "SELECT id FROM staff_invitations WHERE LOWER(email) = ? AND status = 'pending' AND expires_at > ? LIMIT 1",
      args: [normalizedEmail, nowIso],
    });
    if (activeRes.rows.length > 0) {
      await tx.rollback();
      throw new StaffInviteError(
        `An active pending staff invitation already exists for ${normalizedEmail}. Revoke it first before sending another.`,
        "INVITE_ALREADY_PENDING",
        409,
      );
    }

    const insertRes = await tx.execute({
      sql: `INSERT INTO staff_invitations
            (email, role, token_hash, status, invited_by_id, invited_by_username, note, expires_at, created_at, updated_at)
            VALUES (?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?)`,
      args: [
        normalizedEmail,
        role,
        tokenHash,
        params.actor.id,
        params.actor.username,
        note,
        expiresIso,
        nowIso,
        nowIso,
      ],
    });

    const createdId = Number(insertRes.lastInsertRowid);
    const createdRes = await tx.execute({
      sql: "SELECT * FROM staff_invitations WHERE id = ? LIMIT 1",
      args: [createdId],
    });
    await tx.commit();

    return {
      invitation: rowToSummary(createdRes.rows[0] as Record<string, unknown>, nowIso),
      rawToken,
    };
  } catch (err) {
    if (err instanceof StaffInviteError) throw err;
    await tx.rollback().catch(() => {});
    throw err;
  }
}

export async function listStaffInvitations(
  dbClient: Client,
  options: { status?: string; search?: string } = {},
): Promise<StaffInvitationSummary[]> {
  await ensureInvitationSchema(dbClient);
  const nowIso = new Date().toISOString();

  // Keep overdue pending invitations marked expired in authenticated admin reads.
  await dbClient.execute({
    sql: "UPDATE staff_invitations SET status = 'expired', updated_at = ? WHERE status = 'pending' AND expires_at <= ?",
    args: [nowIso, nowIso],
  });

  const conditions: string[] = [];
  const args: (string | number)[] = [];
  const statusFilter = String(options.status || "all").trim().toLowerCase();
  if (statusFilter && statusFilter !== "all") {
    conditions.push("status = ?");
    args.push(statusFilter);
  }
  const q = String(options.search || "").trim().toLowerCase();
  if (q) {
    conditions.push("(LOWER(email) LIKE ? OR LOWER(invited_by_username) LIKE ? OR LOWER(note) LIKE ?)");
    const like = `%${q}%`;
    args.push(like, like, like);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const res = await dbClient.execute({
    sql: `SELECT * FROM staff_invitations ${where}
          ORDER BY CASE WHEN status = 'pending' THEN 0 ELSE 1 END, id DESC
          LIMIT 200`,
    args,
  });

  return (res.rows as Record<string, unknown>[]).map((r) => rowToSummary(r, nowIso));
}

export async function revokeStaffInvitation(
  dbClient: Client,
  params: { invitationId: number; actor: { id: number; username: string } },
): Promise<StaffInvitationSummary> {
  await ensureInvitationSchema(dbClient);
  const nowIso = new Date().toISOString();
  const tx = await dbClient.transaction("write");
  try {
    const existingRes = await tx.execute({
      sql: "SELECT * FROM staff_invitations WHERE id = ? LIMIT 1",
      args: [params.invitationId],
    });
    const row = existingRes.rows[0] as Record<string, unknown> | undefined;
    if (!row) {
      await tx.rollback();
      throw new StaffInviteError("Staff invitation not found.", "INVITE_NOT_FOUND", 404);
    }
    if (String(row.status) !== "pending") {
      await tx.rollback();
      throw new StaffInviteError(
        `Only pending invitations can be revoked (current status: ${row.status}).`,
        "INVITE_NOT_PENDING",
        409,
      );
    }

    const upd = await tx.execute({
      sql: `UPDATE staff_invitations
            SET status = 'revoked', revoked_by_id = ?, revoked_by_username = ?, revoked_at = ?, updated_at = ?
            WHERE id = ? AND status = 'pending'`,
      args: [params.actor.id, params.actor.username, nowIso, nowIso, params.invitationId],
    });
    if ((upd.rowsAffected ?? 0) === 0) {
      await tx.rollback();
      throw new StaffInviteError("Invitation could not be revoked because its status changed.", "INVITE_CONFLICT", 409);
    }
    const updatedRes = await tx.execute({
      sql: "SELECT * FROM staff_invitations WHERE id = ? LIMIT 1",
      args: [params.invitationId],
    });
    await tx.commit();
    return rowToSummary(updatedRes.rows[0] as Record<string, unknown>, nowIso);
  } catch (err) {
    if (err instanceof StaffInviteError) throw err;
    await tx.rollback().catch(() => {});
    throw err;
  }
}

/**
 * Public read-only preview (`GET /api/v1/admin/auth/invite-preview`).
 * Performs ZERO database writes.
 */
export async function previewStaffInvitationByToken(
  dbClient: Pick<Client, "execute">,
  rawToken: string,
): Promise<StaffInvitePreview> {
  const token = String(rawToken || "").trim();
  if (!token || token.length < 16 || token.length > 256) {
    throw new StaffInviteError("Invalid or missing invitation token.", "INVALID_TOKEN", 400);
  }
  const tokenHash = hashToken(token);
  const nowIso = new Date().toISOString();

  let row: Record<string, unknown> | undefined;
  try {
    const res = await dbClient.execute({
      sql: "SELECT * FROM staff_invitations WHERE token_hash = ? LIMIT 1",
      args: [tokenHash],
    });
    row = res.rows[0] as Record<string, unknown> | undefined;
  } catch {
    throw new StaffInviteError("Invitation is unavailable.", "INVITE_NOT_FOUND", 404);
  }
  if (!row) {
    throw new StaffInviteError("Invitation link is invalid or does not exist.", "INVITE_NOT_FOUND", 404);
  }

  const status = String(row.status || "");
  if (status === "revoked") {
    throw new StaffInviteError("This staff invitation has been revoked.", "INVITE_REVOKED", 410);
  }
  if (status === "accepted") {
    throw new StaffInviteError("This staff invitation has already been used.", "INVITE_ALREADY_USED", 410);
  }
  if (status === "expired" || String(row.expires_at || "") <= nowIso) {
    throw new StaffInviteError("This staff invitation has expired.", "INVITE_EXPIRED", 410);
  }
  const role = assertInvitableRole(row.role);

  const existingUserRes = await dbClient.execute({
    sql: "SELECT id, is_staff, is_superuser, is_active FROM auth_user WHERE LOWER(email) = LOWER(?) LIMIT 1",
    args: [String(row.email)],
  });
  const existingUser = existingUserRes.rows[0] as Record<string, unknown> | undefined;
  if (existingUser && (Boolean(existingUser.is_staff) || Boolean(existingUser.is_superuser))) {
    throw new StaffInviteError("This email already belongs to a staff account.", "ALREADY_STAFF", 409);
  }

  return {
    valid: true,
    emailMasked: maskEmailAddress(String(row.email || "")),
    role,
    roleLabel: ADMIN_ROLE_LABELS[role],
    expiresAt: String(row.expires_at || ""),
    invitedByUsername: String(row.invited_by_username || ""),
    note: String(row.note || ""),
    existingAccount: Boolean(existingUser),
  };
}

export async function acceptStaffInvitation(
  dbClient: Client,
  params: {
    rawToken: string;
    password: string;
    currentPassword?: string;
    firstName?: string;
    lastName?: string;
    username?: string;
  },
): Promise<{
  userId: number;
  username: string;
  email: string;
  role: InvitableStaffRole;
  roleLabel: string;
  existedPreviously: boolean;
}> {
  await ensureInvitationSchema(dbClient);

  const token = String(params.rawToken || "").trim();
  if (!token || token.length < 16 || token.length > 256) {
    throw new StaffInviteError("Invalid or missing invitation token.", "INVALID_TOKEN", 400);
  }
  const passCheck = validateStaffPassword(params.password);
  if (!passCheck.ok) {
    throw new StaffInviteError(passCheck.error || "Weak staff password.", "WEAK_PASSWORD", 400);
  }

  const tokenHash = hashToken(token);
  const preRes = await dbClient.execute({
    sql: "SELECT * FROM staff_invitations WHERE token_hash = ? LIMIT 1",
    args: [tokenHash],
  });
  const preRow = preRes.rows[0] as Record<string, unknown> | undefined;
  if (!preRow) {
    throw new StaffInviteError("Invitation link is invalid or does not exist.", "INVITE_NOT_FOUND", 404);
  }
  const nowIso = new Date().toISOString();
  if (String(preRow.status) === "revoked") {
    throw new StaffInviteError("This staff invitation has been revoked.", "INVITE_REVOKED", 410);
  }
  if (String(preRow.status) === "accepted") {
    throw new StaffInviteError("This staff invitation has already been used.", "INVITE_ALREADY_USED", 410);
  }
  if (String(preRow.status) === "expired" || String(preRow.expires_at || "") <= nowIso) {
    throw new StaffInviteError("This staff invitation has expired.", "INVITE_EXPIRED", 410);
  }

  const role = assertInvitableRole(preRow.role);
  const email = String(preRow.email || "").trim().toLowerCase();

  // Check password proof BEFORE opening write transaction (PBKDF2 runs outside lock).
  const preUserRes = await dbClient.execute({
    sql: "SELECT id, password, is_active, is_staff, is_superuser FROM auth_user WHERE LOWER(email) = ? LIMIT 1",
    args: [email],
  });
  const preUser = preUserRes.rows[0] as Record<string, unknown> | undefined;
  if (preUser) {
    if (Number(preUser.is_active ?? 1) === 0 || preUser.is_active === false) {
      throw new StaffInviteError(
        "This account is deactivated and cannot accept a staff invitation.",
        "ACCOUNT_DISABLED",
        403,
      );
    }
    if (Boolean(preUser.is_staff) || Boolean(preUser.is_superuser)) {
      throw new StaffInviteError("This account already has staff access.", "ALREADY_STAFF", 409);
    }
    const existingPwd = String(params.currentPassword || "");
    if (!existingPwd) {
      throw new StaffInviteError(
        "An account with this email already exists. Provide your current account password to verify ownership.",
        "CURRENT_PASSWORD_REQUIRED",
        400,
      );
    }
    const okExisting = await verifyPassword(existingPwd, String(preUser.password || ""));
    if (!okExisting) {
      throw new StaffInviteError(
        "Current account password is incorrect.",
        "INVALID_CURRENT_PASSWORD",
        401,
      );
    }
  }

  const newPassHash = await hashPassword(params.password);
  const firstName = String(params.firstName || "").trim().slice(0, 80);
  const lastName = String(params.lastName || "").trim().slice(0, 80);
  const requestedUsername = String(params.username || "")
    .trim()
    .replace(/[^a-zA-Z0-9_.-]/g, "_")
    .slice(0, 40);

  const tx: Transaction = await dbClient.transaction("write");
  try {
    const curIso = new Date().toISOString();
    const invRes = await tx.execute({
      sql: "SELECT * FROM staff_invitations WHERE id = ? LIMIT 1",
      args: [Number(preRow.id)],
    });
    const inv = invRes.rows[0] as Record<string, unknown> | undefined;
    if (!inv || String(inv.status) !== "pending" || String(inv.expires_at || "") <= curIso) {
      await tx.rollback();
      throw new StaffInviteError(
        "This staff invitation is no longer valid or has already been used.",
        "INVITE_NO_LONGER_VALID",
        410,
      );
    }

    const userRes = await tx.execute({
      sql: "SELECT id, username, email, is_staff, is_superuser, is_active FROM auth_user WHERE LOWER(email) = ? LIMIT 1",
      args: [email],
    });
    const existing = userRes.rows[0] as Record<string, unknown> | undefined;

    let userId: number;
    let finalUsername: string;
    let existedPreviously = false;

    if (existing) {
      if (Number(existing.is_active ?? 1) === 0 || existing.is_active === false) {
        await tx.rollback();
        throw new StaffInviteError("This account is deactivated.", "ACCOUNT_DISABLED", 403);
      }
      if (Boolean(existing.is_staff) || Boolean(existing.is_superuser)) {
        await tx.rollback();
        throw new StaffInviteError("This account already has staff access.", "ALREADY_STAFF", 409);
      }
      existedPreviously = true;
      userId = Number(existing.id);
      finalUsername = String(existing.username || email.split("@")[0]);

      await tx.execute({
        sql: `UPDATE auth_user
              SET password = ?,
                  is_staff = 1,
                  is_superuser = 0,
                  token_version = COALESCE(token_version, 0) + 1
              WHERE id = ? AND is_staff = 0 AND is_superuser = 0`,
        args: [newPassHash, userId],
      });
      await tx.execute({
        sql: "UPDATE auth_sessions SET revoked_at = CURRENT_TIMESTAMP WHERE user_id = ? AND revoked_at IS NULL",
        args: [userId],
      });
    } else {
      const base =
        requestedUsername ||
        email
          .split("@")[0]
          .replace(/[^a-zA-Z0-9_]/g, "_")
          .slice(0, 30) ||
        "staff";
      const dupUsernameRes = await tx.execute({
        sql: "SELECT id FROM auth_user WHERE LOWER(username) = LOWER(?) LIMIT 1",
        args: [base],
      });
      finalUsername =
        dupUsernameRes.rows.length > 0
          ? `${base}_${crypto.randomBytes(3).toString("hex")}`
          : base;

      const insUser = await tx.execute({
        sql: `INSERT INTO auth_user
              (password, is_superuser, username, first_name, last_name, email, is_staff, is_active, date_joined, token_version)
              VALUES (?, 0, ?, ?, ?, ?, 1, 1, ?, 0)`,
        args: [newPassHash, finalUsername, firstName || finalUsername, lastName, email, curIso],
      });
      userId = Number(insUser.lastInsertRowid);
    }

    // Consume invitation atomically — single-use enforcement
    const consumeRes = await tx.execute({
      sql: `UPDATE staff_invitations
            SET status = 'accepted', accepted_user_id = ?, accepted_at = ?, updated_at = ?
            WHERE id = ? AND status = 'pending' AND expires_at > ?`,
      args: [userId, curIso, curIso, Number(inv.id), curIso],
    });
    if ((consumeRes.rowsAffected ?? 0) !== 1) {
      await tx.rollback();
      throw new StaffInviteError(
        "This staff invitation has already been consumed.",
        "INVITE_ALREADY_USED",
        410,
      );
    }

    await tx.execute({
      sql: `INSERT INTO staff_roles (user_id, role, assigned_by, updated_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(user_id) DO UPDATE SET
              role = excluded.role,
              assigned_by = excluded.assigned_by,
              updated_at = excluded.updated_at`,
      args: [userId, role, Number(inv.invited_by_id), curIso],
    });

    await tx.commit();
    return {
      userId,
      username: finalUsername,
      email,
      role,
      roleLabel: ADMIN_ROLE_LABELS[role],
      existedPreviously,
    };
  } catch (err) {
    if (err instanceof StaffInviteError) throw err;
    await tx.rollback().catch(() => {});
    throw err;
  }
}

export async function promoteWebUserToStaff(
  dbClient: Client,
  params: {
    targetUserId: number;
    role: unknown;
    actor: { id: number; username: string };
    reason?: unknown;
  },
): Promise<{
  userId: number;
  username: string;
  email: string;
  role: InvitableStaffRole;
  roleLabel: string;
}> {
  await ensureInvitationSchema(dbClient);

  const role = assertInvitableRole(params.role);
  if (params.targetUserId === params.actor.id) {
    throw new StaffInviteError(
      "You cannot promote or alter your own account through user promotion.",
      "SELF_ACTION_FORBIDDEN",
      403,
    );
  }

  const nowIso = new Date().toISOString();
  const cleanReason = String(params.reason || "").trim().slice(0, 300);
  const tx = await dbClient.transaction("write");
  try {
    const targetRes = await tx.execute({
      sql: "SELECT id, username, email, is_active, is_staff, is_superuser FROM auth_user WHERE id = ? LIMIT 1",
      args: [params.targetUserId],
    });
    const target = targetRes.rows[0] as Record<string, unknown> | undefined;
    if (!target) {
      await tx.rollback();
      throw new StaffInviteError("User account not found.", "USER_NOT_FOUND", 404);
    }
    if (Number(target.is_active ?? 1) === 0 || target.is_active === false) {
      await tx.rollback();
      throw new StaffInviteError(
        "Suspended accounts cannot be promoted to staff. Reactivate the account first if appropriate.",
        "ACCOUNT_DISABLED",
        400,
      );
    }
    if (Boolean(target.is_staff) || Boolean(target.is_superuser)) {
      await tx.rollback();
      throw new StaffInviteError(
        "Account already has staff access. Manage its role from the Admin Staff panel.",
        "ALREADY_STAFF",
        409,
      );
    }

    const upd = await tx.execute({
      sql: `UPDATE auth_user
            SET is_staff = 1,
                is_superuser = 0,
                token_version = COALESCE(token_version, 0) + 1
            WHERE id = ? AND is_staff = 0 AND is_superuser = 0`,
      args: [params.targetUserId],
    });
    if ((upd.rowsAffected ?? 0) !== 1) {
      await tx.rollback();
      throw new StaffInviteError("User account state changed concurrently; retry.", "USER_CONFLICT", 409);
    }

    await tx.execute({
      sql: `INSERT INTO staff_roles (user_id, role, assigned_by, updated_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(user_id) DO UPDATE SET
              role = excluded.role,
              assigned_by = excluded.assigned_by,
              updated_at = excluded.updated_at`,
      args: [params.targetUserId, role, params.actor.id, nowIso],
    });

    // Revoke active public sessions so the promoted user must establish a fresh admin session cleanly.
    await tx.execute({
      sql: "UPDATE auth_sessions SET revoked_at = CURRENT_TIMESTAMP WHERE user_id = ? AND revoked_at IS NULL",
      args: [params.targetUserId],
    });

    // Close out any pending invitations for the same email to prevent stale token use.
    const email = String(target.email || "").trim().toLowerCase();
    if (email) {
      await tx.execute({
        sql: `UPDATE staff_invitations
              SET status = 'revoked',
                  revoked_by_id = ?,
                  revoked_by_username = ?,
                  revoked_at = ?,
                  note = CASE WHEN note = '' THEN ? ELSE note || ' | ' || ? END,
                  updated_at = ?
              WHERE LOWER(email) = ? AND status = 'pending'`,
        args: [
          params.actor.id,
          params.actor.username,
          nowIso,
          cleanReason ? `Superseded by direct promotion: ${cleanReason}` : "Superseded by direct promotion",
          cleanReason ? `Superseded by direct promotion: ${cleanReason}` : "Superseded by direct promotion",
          nowIso,
          email,
        ],
      });
    }

    await tx.commit();
    return {
      userId: params.targetUserId,
      username: String(target.username || ""),
      email,
      role,
      roleLabel: ADMIN_ROLE_LABELS[role],
    };
  } catch (err) {
    if (err instanceof StaffInviteError) throw err;
    await tx.rollback().catch(() => {});
    throw err;
  }
}
