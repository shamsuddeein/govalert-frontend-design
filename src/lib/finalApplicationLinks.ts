// Final "Ready to apply?" application-links section (his order
// 2026-12-16): the section exists only for genuinely distinct,
// clearly labelled routes the main Apply button cannot cover —
// e.g. FUHSO teaching vs non-teaching forms, Nigerian Breweries'
// four trainee tracks. A single route that duplicates the Apply
// button, or any route whose label is generic/unclear ("Apply only
// through application", "Application link 1"), is hidden: the main
// button already takes the visitor there.

export interface FinalApplicationLink {
  label: string;
  href: string;
}

const URL_TOKEN =
  /(?:https?:\/\/)?(?:[a-z0-9-]+\.)+(?:gov\.ng|edu\.ng|org\.ng|com\.ng|mil\.ng|ng|com|org|net|edu|gle|io|co)(?:\/[^\s)\]]*)?/gi;

// Words that make a label a sentence fragment or a generic pointer
// rather than the name of a distinct route.
const GENERIC_WORDS =
  /\b(apply|applying|click|open|visit|submit|complete|fill|register|only|through|via|official|portal|website|site|link|links|here|below|above|online|advert|page|now|free)\b/i;

function normalizeHref(href: string): string {
  try {
    const url = new URL(href);
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    const path = url.pathname.replace(/\/+$/, "").toLowerCase();
    return `${host}${path}${url.search}`;
  } catch {
    return href.trim().toLowerCase().replace(/\/+$/, "");
  }
}

function cleanColonLabel(raw: string): string {
  return raw
    .replace(/[*_>`#]/g, "")
    .replace(/^[-*\d.\s]+/, "")
    .trim();
}

// A label names a distinct route only when it is a short noun phrase
// ("Brewing", "Packaging", "Academic staff form"), never an
// instruction fragment ("Apply only through", "Open the portal").
function isDistinctLabel(colonLabel: string): boolean {
  if (!colonLabel || colonLabel.length > 40) return false;
  if (/https?/i.test(colonLabel)) return false;
  if (GENERIC_WORDS.test(colonLabel)) return false;
  const words = colonLabel.split(/\s+/).filter(Boolean);
  if (words.length === 0 || words.length > 4) return false;
  // "Application" / "Application form" alone names no route.
  if (/^application(\s+form)?$/i.test(colonLabel)) return false;
  return true;
}

export function extractFinalApplicationLinks(
  routeText: string,
  knownHrefs: Array<string | null | undefined>,
): FinalApplicationLink[] {
  const known = new Set(
    knownHrefs.filter(Boolean).map((href) => normalizeHref(href as string)),
  );
  const seen = new Set<string>();
  const links: FinalApplicationLink[] = [];

  for (const m of routeText.matchAll(URL_TOKEN)) {
    const raw = m[0].replace(/[.,;]+$/, "");
    // A Google Form /edit URL is the editor for that same form id;
    // applicants need its respondent view.
    const href = (/^https?:\/\//i.test(raw) ? raw : `https://${raw}`).replace(
      /^(https:\/\/docs\.google\.com\/forms\/d\/[^/]+)\/edit(?:[?#].*)?$/i,
      "$1/viewform",
    );
    if (/recruitmentalert\.com\.ng/i.test(href)) continue;
    if ((m.index ?? 0) > 0 && routeText[(m.index ?? 0) - 1] === "@") continue;
    const key = normalizeHref(href);
    if (seen.has(key)) continue;
    seen.add(key);

    const before = routeText.slice(Math.max(0, (m.index ?? 0) - 90), m.index ?? 0);
    const tail = before.split("\n").pop() || "";
    const colonLabel = cleanColonLabel(tail.split(":")[0] ?? "");
    const hasColon = tail.includes(":");

    let label: string | null = null;
    if (/non[- ]teaching/i.test(before)) {
      label = "Non-teaching staff form";
    } else if (/teaching staff/i.test(before)) {
      label = "Teaching staff form";
    } else if (hasColon && isDistinctLabel(colonLabel)) {
      const base = colonLabel.charAt(0).toUpperCase() + colonLabel.slice(1);
      label = /\b(application|form)$/i.test(base) ? base : `${base} application`;
    }
    // Generic or unlabelled route: the main Apply button covers it.
    if (!label) continue;
    links.push({ label, href });
  }

  // Several labelled routes all stay, including the one the main
  // Apply button points to (e.g. the Brewing track). A lone route
  // that is the main button's own destination is a duplicate.
  if (links.length > 1) return links;
  return links.filter((link) => !known.has(normalizeHref(link.href)));
}
