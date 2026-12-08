// Single source of truth for blog read time: word count ÷ 200, rounded up, minimum 1 minute.

export function countWords(text: string): number {
  if (!text) return 0;
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export function readTimeMinutes(text: string): number {
  return Math.max(1, Math.ceil(countWords(text) / 200));
}

export function formatReadTime(text: string): string {
  return `${readTimeMinutes(text)} min read`;
}
