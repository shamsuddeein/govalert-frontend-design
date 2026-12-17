import fs from "node:fs";

// Usage: node scripts/import-institutions.mjs [file] --approve
// The server requires an explicit approval decision with the items, so a
// remote import only runs when --approve (or INSTITUTIONS_IMPORT_APPROVE=true)
// is given. Without it this script only validates the file locally.
const args = process.argv.slice(2);
const approve =
  args.includes("--approve") || process.env.INSTITUTIONS_IMPORT_APPROVE === "true";
const file = args.find((a) => !a.startsWith("--")) || "data/institutions.json";
const items = JSON.parse(fs.readFileSync(file, "utf8"));

function slugPart(v) {
  return String(v || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function normalizeStateKey(state) {
  const cleaned = String(state || "")
    .toLowerCase()
    .replace(/\bstate\b/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  if (!cleaned) return "";
  if (["fct", "fct abuja", "abuja", "federal capital territory"].includes(cleaned)) return "fct";
  return cleaned.replace(/\s+/g, "-");
}

function stateAwareSlug(item) {
  if (item.slug && String(item.slug).trim()) return String(item.slug).trim();
  const base = slugPart(item.name);
  const st = normalizeStateKey(item.state);
  if (!st) return base;
  const tokens = new Set(base.split("-").filter(Boolean));
  const parts = st.split("-").filter(Boolean);
  if (base.includes(st) || (parts.length > 0 && parts.every((p) => tokens.has(p)))) return base;
  return base ? `${base}-${st}` : st;
}

const seen = new Set();
let invalid = 0;
let duplicateSlugs = 0;

for (const x of items) {
  if (!x.name || !x.category || !/^https?:\/\//.test(x.source_url || "")) {
    invalid++;
    continue;
  }
  const k = stateAwareSlug(x);
  if (seen.has(k)) {
    duplicateSlugs++;
  }
  seen.add(k);
}

console.log({
  file,
  total: items.length,
  invalid,
  duplicateSlugs,
  valid: items.length - invalid - duplicateSlugs,
});

const importUrl = process.env.INSTITUTIONS_IMPORT_URL;
if (importUrl && !approve) {
  console.error(
    "Refusing remote import without explicit approval. Re-run with --approve " +
      "(or INSTITUTIONS_IMPORT_APPROVE=true) to send {items, approve:true}.",
  );
  process.exit(1);
}
if (importUrl) {
  let bearer = process.env.ADMIN_JWT || "";
  if (!bearer) {
    const email = process.env.ADMIN_IMPORT_EMAIL;
    const password = process.env.ADMIN_IMPORT_PASSWORD;
    if (!email || !password) {
      console.error("Set ADMIN_IMPORT_EMAIL and ADMIN_IMPORT_PASSWORD (or ADMIN_JWT) to run remote import.");
      process.exit(1);
    }
    const loginUrl = new URL("/api/v1/admin/auth/login/", importUrl).toString();
    const loginRes = await fetch(loginUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: email, email, password }),
    });
    const loginJson = await loginRes.json().catch(() => ({}));
    if (!loginRes.ok || !loginJson.access) {
      console.error(
        "Admin login failed:",
        loginRes.status,
        loginJson.detail ||
          (loginJson.mfa_required
            ? "MFA is required for this account; use an ADMIN_JWT from a completed sign-in instead."
            : "unknown error"),
      );
      process.exit(1);
    }
    bearer = loginJson.access;
  }

  const res = await fetch(importUrl, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${bearer}`,
    },
    body: JSON.stringify({ items, approve: true }),
  });
  console.log(res.status, await res.text());
  if (!res.ok) process.exit(1);
}
