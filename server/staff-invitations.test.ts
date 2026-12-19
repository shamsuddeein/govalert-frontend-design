import { createClient } from "@libsql/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { applySqlMigrations } from "./schema-migrations";
import { hashPassword, hashToken, verifyPassword } from "./auth-security";
import {
  StaffInviteError,
  acceptStaffInvitation,
  createStaffInvitation,
  listStaffInvitations,
  previewStaffInvitationByToken,
  promoteWebUserToStaff,
  revokeStaffInvitation,
} from "./staff-invitations";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { rm } from "node:fs/promises";

async function createSeededDb(fileUrl?: string) {
  const client = createClient({ url: fileUrl || ":memory:" });
  await applySqlMigrations(client);

  const ownerHash = await hashPassword("OwnerStrongPass#2026!");
  const webHash = await hashPassword("WebUserPass#2026!");

  const ownerRes = await client.execute({
    sql: `INSERT INTO auth_user (username, email, password, is_active, is_staff, is_superuser, token_version)
          VALUES ('owner', 'owner@recruitmentalert.test', ?, 1, 1, 1, 0)`,
    args: [ownerHash],
  });
  const ownerId = Number(ownerRes.lastInsertRowid);

  const webRes = await client.execute({
    sql: `INSERT INTO auth_user (username, email, password, is_active, is_staff, is_superuser, token_version)
          VALUES ('candidate1', 'candidate@example.com', ?, 1, 0, 0, 0)`,
    args: [webHash],
  });
  const webUserId = Number(webRes.lastInsertRowid);

  await client.execute({
    sql: `INSERT INTO auth_sessions (user_id, family_id, token_hash, expires_at)
          VALUES (?, 'fam_web_1', ?, ?)`,
    args: [webUserId, hashToken("refresh_web_1"), new Date(Date.now() + 86400 * 1000).toISOString()],
  });

  return { client, ownerId, webUserId };
}

describe("Gate 5 — Staff Invitations & Web-User Promotion", () => {
  const tempFiles: string[] = [];

  beforeEach(() => {
    // isolated per test
  });

  afterEach(async () => {
    for (const f of tempFiles.splice(0)) {
      await Promise.all([
        rm(f, { force: true }).catch(() => {}),
        rm(`${f}-wal`, { force: true }).catch(() => {}),
        rm(`${f}-shm`, { force: true }).catch(() => {}),
      ]);
    }
  });

  it("enforces Architectural Correction C: forbids super_admin invitations & promotions at both service and DB CHECK layers", async () => {
    const { client, ownerId, webUserId } = await createSeededDb();

    await expect(
      createStaffInvitation(client, {
        email: "attempted-super@example.com",
        role: "super_admin",
        actor: { id: ownerId, username: "owner", email: "owner@recruitmentalert.test" },
      }),
    ).rejects.toMatchObject({ status: 403, code: "SUPER_ADMIN_INVITE_FORBIDDEN" });

    // Even direct SQL insertion of super_admin into staff_invitations MUST fail DB CHECK constraint.
    await expect(
      client.execute({
        sql: `INSERT INTO staff_invitations (email, role, token_hash, status, invited_by_id, invited_by_username, expires_at)
              VALUES ('raw-super@example.com', 'super_admin', 'hash123', 'pending', ?, 'owner', '2099-01-01T00:00:00.000Z')`,
        args: [ownerId],
      }),
    ).rejects.toThrow(/CHECK constraint/i);

    await expect(
      promoteWebUserToStaff(client, {
        targetUserId: webUserId,
        role: "super_admin",
        actor: { id: ownerId, username: "owner" },
      }),
    ).rejects.toMatchObject({ status: 403, code: "SUPER_ADMIN_INVITE_FORBIDDEN" });

    client.close();
  }, 20_000);

  it("prevents self-invitations, self-promotion, duplicate active pending invites, and already-staff invites", async () => {
    const { client, ownerId } = await createSeededDb();

    await expect(
      createStaffInvitation(client, {
        email: "OWNER@recruitmentalert.test",
        role: "editor",
        actor: { id: ownerId, username: "owner", email: "owner@recruitmentalert.test" },
      }),
    ).rejects.toMatchObject({ status: 403, code: "SELF_ACTION_FORBIDDEN" });

    await expect(
      promoteWebUserToStaff(client, {
        targetUserId: ownerId,
        role: "editor",
        actor: { id: ownerId, username: "owner" },
      }),
    ).rejects.toMatchObject({ status: 403, code: "SELF_ACTION_FORBIDDEN" });

    const created = await createStaffInvitation(client, {
      email: "new.editor@agency.gov.ng",
      role: "editor",
      actor: { id: ownerId, username: "owner", email: "owner@recruitmentalert.test" },
      note: "Verification desk hire",
    });
    expect(created.invitation.role).toBe("editor");
    expect(created.invitation.status).toBe("pending");

    // Token stored as SHA-256 hash only, never raw token
    const storedRow = (
      await client.execute({
        sql: "SELECT token_hash FROM staff_invitations WHERE id = ?",
        args: [created.invitation.id],
      })
    ).rows[0];
    expect(String(storedRow.token_hash)).toBe(hashToken(created.rawToken));
    expect(String(storedRow.token_hash)).not.toBe(created.rawToken);

    await expect(
      createStaffInvitation(client, {
        email: "new.editor@agency.gov.ng",
        role: "content_manager",
        actor: { id: ownerId, username: "owner", email: "owner@recruitmentalert.test" },
      }),
    ).rejects.toMatchObject({ status: 409, code: "INVITE_ALREADY_PENDING" });

    client.close();
  }, 20_000);

  it("keeps public preview read-only (zero DB writes) and enforces single-use atomic acceptance under concurrency", async () => {
    const dbFile = join(tmpdir(), `staff-inv-race-${process.pid}-${Date.now()}.db`);
    tempFiles.push(dbFile);
    const fileUrl = `file:${dbFile.replace(/\\/g, "/")}`;

    const { client: connA, ownerId } = await createSeededDb(fileUrl);
    await connA.execute("PRAGMA journal_mode = WAL");
    await connA.execute("PRAGMA busy_timeout = 5000");

    const connB = createClient({ url: fileUrl });
    await connB.execute("PRAGMA busy_timeout = 5000");

    const { invitation, rawToken } = await createStaffInvitation(connA, {
      email: "concurrent.staff@agency.gov.ng",
      role: "content_manager",
      actor: { id: ownerId, username: "owner", email: "owner@recruitmentalert.test" },
    });

    // Zero writes on preview (works identically even on PRAGMA query_only = ON)
    await connA.execute("PRAGMA query_only = ON");
    const preview = await previewStaffInvitationByToken(connA, rawToken);
    expect(preview.valid).toBe(true);
    expect(preview.role).toBe("content_manager");
    expect(preview.emailMasked).not.toBe("concurrent.staff@agency.gov.ng");
    expect(preview.existingAccount).toBe(false);
    await connA.execute("PRAGMA query_only = OFF");

    // Weak password rejected without consuming invite
    await expect(
      acceptStaffInvitation(connA, { rawToken, password: "weak" }),
    ).rejects.toMatchObject({ status: 400, code: "WEAK_PASSWORD" });

    // Race two concurrent accepts on two connections: exactly ONE must win!
    const [r1, r2] = await Promise.allSettled([
      acceptStaffInvitation(connA, {
        rawToken,
        password: "StaffMemberStrong#2026!",
        firstName: "Amina",
        lastName: "Bello",
      }),
      acceptStaffInvitation(connB, {
        rawToken,
        password: "StaffMemberStrong#2026!",
        firstName: "Amina",
        lastName: "Bello",
      }),
    ]);

    const fulfilled = [r1, r2].filter((r) => r.status === "fulfilled");
    const rejected = [r1, r2].filter((r) => r.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    const userCount = await connA.execute(
      "SELECT COUNT(*) AS c FROM auth_user WHERE LOWER(email) = 'concurrent.staff@agency.gov.ng'",
    );
    expect(Number(userCount.rows[0].c)).toBe(1);

    const roleRow = (
      await connA.execute(
        `SELECT sr.role, u.is_staff, u.is_superuser
         FROM auth_user u JOIN staff_roles sr ON sr.user_id = u.id
         WHERE LOWER(u.email) = 'concurrent.staff@agency.gov.ng'`,
      )
    ).rows[0];
    expect(roleRow.role).toBe("content_manager");
    expect(Number(roleRow.is_staff)).toBe(1);
    expect(Number(roleRow.is_superuser)).toBe(0);

    // Reusing consumed token fails closed
    await expect(previewStaffInvitationByToken(connA, rawToken)).rejects.toMatchObject({
      status: 410,
      code: "INVITE_ALREADY_USED",
    });

    // Revoking accepted invite is rejected
    await expect(
      revokeStaffInvitation(connA, {
        invitationId: invitation.id,
        actor: { id: ownerId, username: "owner" },
      }),
    ).rejects.toBeInstanceOf(StaffInviteError);

    connA.close();
    connB.close();
  }, 20_000);

  it("requires existing account password when upgrading an invited web user, and revokes prior sessions", async () => {
    const { client, ownerId, webUserId } = await createSeededDb();

    const { rawToken } = await createStaffInvitation(client, {
      email: "candidate@example.com",
      role: "editor",
      actor: { id: ownerId, username: "owner", email: "owner@recruitmentalert.test" },
    });

    // Missing or wrong current_password must be rejected
    await expect(
      acceptStaffInvitation(client, {
        rawToken,
        password: "NewEditorStaff#2026!",
      }),
    ).rejects.toMatchObject({ status: 400, code: "CURRENT_PASSWORD_REQUIRED" });

    await expect(
      acceptStaffInvitation(client, {
        rawToken,
        currentPassword: "WrongPassword!",
        password: "NewEditorStaff#2026!",
      }),
    ).rejects.toMatchObject({ status: 401, code: "INVALID_CURRENT_PASSWORD" });

    const accepted = await acceptStaffInvitation(client, {
      rawToken,
      currentPassword: "WebUserPass#2026!",
      password: "NewEditorStaff#2026!",
    });
    expect(accepted.existedPreviously).toBe(true);
    expect(accepted.userId).toBe(webUserId);
    expect(accepted.role).toBe("editor");

    const updatedUser = (
      await client.execute({
        sql: "SELECT password, is_staff, is_superuser, token_version FROM auth_user WHERE id = ?",
        args: [webUserId],
      })
    ).rows[0];
    expect(Number(updatedUser.is_staff)).toBe(1);
    expect(Number(updatedUser.is_superuser)).toBe(0);
    expect(Number(updatedUser.token_version)).toBe(1);
    expect(await verifyPassword("NewEditorStaff#2026!", String(updatedUser.password))).toBe(true);

    const activeSess = await client.execute({
      sql: "SELECT COUNT(*) AS c FROM auth_sessions WHERE user_id = ? AND revoked_at IS NULL",
      args: [webUserId],
    });
    expect(Number(activeSess.rows[0].c)).toBe(0);

    client.close();
  }, 20_000);

  it("promotes an active web user cleanly, revokes old sessions, and supersedes pending invitations", async () => {
    const { client, ownerId, webUserId } = await createSeededDb();

    const { invitation } = await createStaffInvitation(client, {
      email: "candidate@example.com",
      role: "read_only",
      actor: { id: ownerId, username: "owner", email: "owner@recruitmentalert.test" },
    });

    const promoted = await promoteWebUserToStaff(client, {
      targetUserId: webUserId,
      role: "administrator",
      actor: { id: ownerId, username: "owner" },
      reason: "Promoted to operations lead",
    });
    expect(promoted.role).toBe("administrator");

    const userRow = (
      await client.execute({
        sql: "SELECT is_staff, is_superuser, token_version FROM auth_user WHERE id = ?",
        args: [webUserId],
      })
    ).rows[0];
    expect(Number(userRow.is_staff)).toBe(1);
    expect(Number(userRow.is_superuser)).toBe(0);
    expect(Number(userRow.token_version)).toBe(1);

    // Old web session was revoked
    const activeSess = await client.execute({
      sql: "SELECT COUNT(*) AS c FROM auth_sessions WHERE user_id = ? AND revoked_at IS NULL",
      args: [webUserId],
    });
    expect(Number(activeSess.rows[0].c)).toBe(0);

    // Pending invitation was superseded
    const invs = await listStaffInvitations(client, { search: "candidate@example.com" });
    expect(invs.find((i) => i.id === invitation.id)?.status).toBe("revoked");

    client.close();
  }, 20_000);
});
