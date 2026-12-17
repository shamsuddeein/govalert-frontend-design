// Strict email shape + length cap for public forms (bug hunt
// 2026-12-12: keyword subscriptions accepted "not-an-email").
export function isValidEmail(email: string): boolean {
  const value = email.trim();
  if (value.length > 254 || value.includes("..")) return false;
  const parts = value.split("@");
  if (parts.length !== 2 || !parts[0] || parts[0].length > 64 || parts[0].startsWith(".") || parts[0].endsWith(".")) return false;
  return /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(parts[0]) && /^(?=.{1,253}$)(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$/.test(parts[1]);
}
