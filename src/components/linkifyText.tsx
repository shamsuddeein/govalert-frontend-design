import React from "react";

// Turn bare https URLs, t.me/... addresses and email addresses in
// plain text into real links, as React elements only — never raw
// HTML — so stored text cannot inject markup.
const PATTERN =
  /(https?:\/\/[^\s<>"']+|\bt\.me\/[A-Za-z0-9_]+|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/g;

export function linkifyText(text: string, keyPrefix = "link"): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let last = 0;
  let i = 0;
  for (const match of text.matchAll(PATTERN)) {
    let raw = match[0];
    const start = match.index ?? 0;
    // Trim sentence punctuation glued to the end.
    while (/[.,;:!?]$/.test(raw)) raw = raw.slice(0, -1);
    while (raw.endsWith(")") && !raw.includes("(")) raw = raw.slice(0, -1);
    if (!raw) continue;
    if (start > last) nodes.push(text.slice(last, start));
    const isEmail = raw.includes("@") && !raw.includes("://");
    const href = isEmail ? `mailto:${raw}` : raw.startsWith("t.me/") ? `https://${raw}` : raw;
    nodes.push(
      <a
        key={`${keyPrefix}-${i++}`}
        href={href}
        {...(isEmail ? {} : { target: "_blank", rel: "noopener noreferrer" })}
        className="text-[#0a5c38] dark:text-[#3fb68e] font-semibold underline underline-offset-2 hover:opacity-80 break-words"
      >
        {raw}
      </a>,
    );
    last = start + raw.length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes.length > 0 ? nodes : [text];
}
