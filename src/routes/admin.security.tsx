import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Database, KeyRound, ShieldCheck, Wrench } from "lucide-react";
import {
  adminApi,
  getAdminAccessToken,
  getAdminUser,
} from "../lib/adminApi";

export const Route = createFileRoute("/admin/security")({
  component: AdminSecurityPage,
});

// The password-change endpoint lives under /api/v1/auth, not /api/v1/admin,
// so this page calls it directly with the signed-in admin's token, using
// the same API host the admin client uses (VITE_API_BASE_URL, or same origin).
const API_HOST =
  (typeof import.meta !== "undefined" &&
    import.meta.env?.VITE_API_BASE_URL) ||
  "";
const PASSWORD_CHANGE_URL = `${API_HOST ? String(API_HOST).replace(/\/$/, "") : ""}/api/v1/auth/password/change/`;

function AdminSecurityPage() {
  const adminUser = getAdminUser();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [migrating, setMigrating] = useState(false);
  const [migrationMessage, setMigrationMessage] = useState("");
  const [migrationError, setMigrationError] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setMessage("");
    setError("");
    if (!currentPassword || !newPassword || !confirmPassword) {
      setError("Please fill in all three password fields.");
      return;
    }
    if (newPassword.length < 8) {
      setError("Your new password must be at least 8 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("The new passwords do not match.");
      return;
    }
    const token = getAdminAccessToken();
    if (!token) {
      setError("Your admin session has expired. Please sign in again.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(PASSWORD_CHANGE_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          old_password: currentPassword,
          new_password: newPassword,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        detail?: string;
      };
      if (!res.ok) {
        setError(data?.detail || "Password change failed. Please try again.");
        return;
      }
      setMessage("Password changed successfully.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function handleRunMigration() {
    setMigrationMessage("");
    setMigrationError("");
    setMigrating(true);
    try {
      const result = await adminApi.runColumnMigration();
      const added = result?.columns_added ?? [];
      if (added.length > 0) {
        setMigrationMessage(`Columns added: ${added.join(", ")}`);
      } else {
        setMigrationMessage("Already up to date — nothing added");
      }
    } catch (err: any) {
      setMigrationError(
        err?.data?.error ||
          err?.message ||
          "Migration failed. Please try again."
      );
    } finally {
      setMigrating(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-[#0e311d]">Security</h1>
        <p className="mt-1 text-sm text-gray-500">
          Change the password for the signed-in admin account
          {adminUser?.email ? ` (${adminUser.email})` : ""}.
        </p>
      </div>

      <div className="max-w-xl rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
        <div className="mb-5 flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#0e311d] text-[#d3ab56]">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-lg font-semibold text-[#0e311d]">
              Change password
            </h2>
            <p className="text-sm text-gray-500">
              Your current password is checked against the stored password
              before the new one is saved.
            </p>
          </div>
        </div>

        {message && (
          <p className="mb-4 rounded-lg bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
            {message}
          </p>
        )}
        {error && (
          <p className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
            {error}
          </p>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="current-password"
              className="mb-1 block text-sm font-medium text-gray-700"
            >
              Current password
            </label>
            <input
              id="current-password"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-[#0e311d] focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="new-password"
              className="mb-1 block text-sm font-medium text-gray-700"
            >
              New password
            </label>
            <input
              id="new-password"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-[#0e311d] focus:outline-none"
            />
            <p className="mt-1 text-xs text-gray-500">
              At least 8 characters.
            </p>
          </div>
          <div>
            <label
              htmlFor="confirm-password"
              className="mb-1 block text-sm font-medium text-gray-700"
            >
              Confirm new password
            </label>
            <input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-[#0e311d] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-full bg-[#0e311d] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0a2415] disabled:opacity-50"
          >
            <KeyRound className="h-4 w-4" />
            {saving ? "Updating..." : "Change password"}
          </button>
        </form>
      </div>

      <div className="max-w-xl rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
        <div className="mb-5 flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#0e311d] text-[#d3ab56]">
            <Database className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-lg font-semibold text-[#0e311d]">
              Database Maintenance
            </h2>
            <p className="text-sm text-gray-500">
              Adds the location, description and closing-date columns to the
              alerts table. Safe to run more than once — it only adds what is
              missing.
            </p>
          </div>
        </div>

        {migrationMessage && (
          <p className="mb-4 rounded-lg bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
            {migrationMessage}
          </p>
        )}
        {migrationError && (
          <p className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
            {migrationError}
          </p>
        )}

        <button
          type="button"
          onClick={handleRunMigration}
          disabled={migrating}
          className="inline-flex items-center gap-2 rounded-full bg-[#0e311d] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0a2415] disabled:opacity-50"
        >
          <Wrench className="h-4 w-4" />
          {migrating ? "Running..." : "Run Column Migration"}
        </button>
      </div>
    </div>
  );
}
