// Strict email shape + length cap for public forms (bug hunt
// 2026-12-12: keyword subscriptions accepted "not-an-email").
export function isValidEmail(email: string): boolean {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && !email.includes("..");
}
