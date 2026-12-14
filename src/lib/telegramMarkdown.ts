// Escape Telegram legacy-Markdown metacharacters in dynamic text
// (agency/job titles, deadlines) so a title containing \ _ * ` [
// cannot break parsing or inject formatting/links into broadcasts.
export function escapeTelegramMarkdown(text: unknown): string {
  return String(text ?? "").replace(/([\\_*`[])/g, "\\$1");
}
