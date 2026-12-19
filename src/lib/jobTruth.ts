/**
 * Truth-first institution and application-method classifiers shared across
 * job detail pages and agency pages so Quick Answers, CTAs, and JSON-LD
 * never contradict the verified advert body.
 */

export type InstitutionKind = "private-university" | "private-company" | "international" | "government";

export interface InstitutionInfo {
  isPrivate: boolean;
  kind: InstitutionKind;
  label: string;
}

const KNOWN_PRIVATE_UNIVERSITY_PATTERNS = [
  /\bclaretian\s+university\b/i,
  /\bfortune\s+university\b/i,
  /\bcovenant\s+university\b/i,
  /\bbabcock\s+university\b/i,
  /\bafe\s+babalola\s+university\b/i,
  /\bigbinedion\s+university\b/i,
  /\bbaze\s+university\b/i,
  /\bnile\s+university\b/i,
  /\bamerican\s+university\s+of\s+nigeria\b/i,
  /\bpan-?atlantic\s+university\b/i,
  /\bbowen\s+university\b/i,
  /\bbenson\s+idahosa\s+university\b/i,
  /\bmadonna\s+university\b/i,
  /\blead\s+city\s+university\b/i,
  /\bredeemer'?s\s+university\b/i,
  /\bcaleb\s+university\b/i,
  /\bcrawford\s+university\b/i,
  /\blandmark\s+university\b/i,
  /\bal-?hikmah\s+university\b/i,
  /\bbells\s+university\b/i,
  /\belizade\s+university\b/i,
  /\badeleke\s+university\b/i,
  /\bkoladaisi\s+university\b/i,
  /\bdominican\s+university\b/i,
  /\bskyline\s+university\b/i,
  /\bmewar\s+(?:international\s+)?university\b/i,
  /\bwigwe\s+university\b/i,
  /\bcosmopolitan\s+university\b/i,
  /\bveritas\s+university\b/i,
  /\bgodfrey\s+okoye\s+university\b/i,
  /\bpaul\s+university\b/i,
  /\bcaritas\s+university\b/i,
  /\bmountain\s+top\s+university\b/i,
  /\bachievers\s+university\b/i,
  /\bajayi\s+crowther\s+university\b/i,
  /\bnovena\s+university\b/i,
  /\brenaissance\s+university\b/i,
  /\bwellspring\s+university\b/i,
  /\bsalem\s+university\b/i,
  /\btansian\s+university\b/i,
  /\bfountain\s+university\b/i,
  /\bcrescent\s+university\b/i,
  /\bkwararafa\s+university\b/i,
  /\brhema\s+university\b/i,
  /\bwestern\s+delta\s+university\b/i,
  /\bchrisland\s+university\b/i,
  /\bchristopher\s+university\b/i,
  /\bedwin\s+clark\s+university\b/i,
  /\bgregory\s+university\b/i,
  /\bhallmark\s+university\b/i,
  /\bhezekiah\s+university\b/i,
  /\bkings\s+university\b/i,
  /\bmcpherson\s+university\b/i,
  /\bmicheal\s+and\s+cecilia\b/i,
  /\boduduwa\s+university\b/i,
  /\britman\s+university\b/i,
  /\bsamuel\s+adegboyega\s+university\b/i,
  /\bsouthwestern\s+university\b/i,
  /\bsummit\s+university\b/i,
  /\btopfaith\s+university\b/i,
  /\btrinity\s+university\b/i,
  /\bwestland\s+university\b/i,
];

const KNOWN_PRIVATE_UNIVERSITY_SLUGS = new Set([
  "claretian",
  "claretian-university",
  "claretian-university-of-nigeria",
  "cun",
  "fortune",
  "fortune-university",
  "fortune-university-igbotako",
]);

export function classifyInstitution(input: {
  name?: string | null;
  acronym?: string | null;
  slug?: string | null;
  category?: string | null;
  description?: string | null;
}): InstitutionInfo {
  const name = String(input.name || "").trim();
  const acronym = String(input.acronym || "").trim();
  const slug = String(input.slug || "").trim().toLowerCase();
  const category = String(input.category || "").trim();
  const description = String(input.description || "").trim();
  const combined = `${name} ${acronym} ${description}`;

  const isPrivateUni =
    KNOWN_PRIVATE_UNIVERSITY_SLUGS.has(slug) ||
    KNOWN_PRIVATE_UNIVERSITY_PATTERNS.some((re) => re.test(name) || re.test(description)) ||
    /\bprivate\s+(?:catholic\s+|christian\s+|islamic\s+|faith-based\s+|nigerian\s+)?(?:university|polytechnic|college|institution|tertiary)\b/i.test(
      combined,
    );

  if (isPrivateUni) {
    return { isPrivate: true, kind: "private-university", label: "Private university" };
  }

  const isInternational =
    /^(wfp|unicef|unops|unfpa|undp|unhcr|who|ilo|iom|ipa)$/i.test(acronym) ||
    /\b(world food programme|united nations|unicef|innovations for poverty action)\b/i.test(name) ||
    /\binternational (?:organisation|organization|ngo|non-governmental)\b/i.test(combined);
  if (isInternational) {
    return { isPrivate: true, kind: "international", label: "International organisation" };
  }

  const isPrivateCompany =
    /\bprivate\b/i.test(category) ||
    /\bprivate\s+(?:company|employer|sector|firm|bank|graduate\s+programme|organisation|organization)\b/i.test(
      description,
    );

  if (isPrivateCompany) {
    return { isPrivate: true, kind: "private-company", label: "Private employer" };
  }

  return { isPrivate: false, kind: "government", label: "Public institution" };
}

export function extractHost(raw?: string | null): string {
  const s = String(raw || "").trim();
  if (!s) return "";
  try {
    return new URL(s).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

export function isThirdPartyFormUrl(raw?: string | null): boolean {
  const s = String(raw || "").trim();
  if (!s) return false;
  try {
    const u = new URL(s);
    const host = u.hostname.toLowerCase().replace(/^www\./, "");
    if (host === "forms.gle" || host === "forms.office.com" || host === "tally.so") return true;
    if (host === "docs.google.com" && u.pathname.toLowerCase().includes("/forms")) return true;
    if (host.endsWith(".jotform.com") || host === "jotform.com") return true;
    return false;
  } catch {
    return false;
  }
}

function extractHowToApplySection(description: string): string {
  const match = description.match(/##\s*how\s+to\s+apply\b([\s\S]*?)(?=\n##\s+|$)/i);
  return match ? match[1] : "";
}

export type ApplicationMethod = "paper" | "email" | "google-form" | "online-and-paper" | "portal";

export interface ApplicationMethodInfo {
  method: ApplicationMethod;
  emailAddress: string | null;
  singlePdfRequired: boolean;
  applyHost: string;
  sourceHost: string;
  ctaLabel: string;
  sourceLabel: string;
  usesExternalForm: boolean;
  hasDistinctOfficialSource: boolean;
}

/**
 * Returns true only when the employer's advert text explicitly states that
 * applying is free. Used so private universities/companies are never falsely
 * given the government-free sentence unless their own advert says so.
 */
export function advertStatesApplicationFree(description?: string | null): boolean {
  const text = String(description || "");
  if (!text.trim()) return false;
  return /\b(?:applying\s+is\s+free|application\s+is\s+free|free\s+to\s+apply|no\s+(?:application\s+)?fee|free\s+of\s+charge|free\s+on\s+the\s+official|says\s+applying\s+is\s+free)\b/i.test(
    text,
  );
}

const PAPER_RE =
  /(?:paper\s+application|hard\s*cop(?:y|ies)|written\s+application\s+(?:should\s+be\s+|must\s+be\s+)?(?:addressed|submitted|delivered|sent)|hand[- ]deliver|deliver(?:ed)?\s+(?:in\s+person|by\s+hand)|submit(?:ted)?\s+(?:in\s+person|physically|by\s+hand|hard\s*cop|to\s+the\s+(?:office|registry|registrar|secretariat|commission|secretary))|obtain\s+(?:the\s+)?(?:application\s+)?forms?\s+(?:from|at)\s+the|no\s+online\s+portal)/i;

const EMAIL_ACTION_RE =
  /(?:apply\s+(?:by|via)\s+e-?mail|send[^.\n]{0,60}\bby\s+e-?mail\b|(?:send|submit|forward|e-?mail)\s+(?:your\s+|an?\s+|all\s+|the\s+)?(?:application|cv|curriculum\s+vitae|resume|credentials|documents?|cover\s+letter|pdf)[^.\n]{0,90}\b(?:to|at|via)\s+(?:e-?mail\b|[\w.+-]+@))/i;

const ONLINE_PORTAL_OVERRIDE_RE =
  /(?:apply\s+online\s+(?:at|via|through)|online\s+application\s+portal|submit\s+(?:your\s+application\s+)?online\s+(?:at|via|through))/i;

const EMAIL_ADDR_RE = /\b([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\b/g;

function findEmployerEmail(text: string): string | null {
  const matches = text.matchAll(EMAIL_ADDR_RE);
  for (const m of matches) {
    const addr = m[1].toLowerCase();
    if (!addr.endsWith("@recruitmentalert.com.ng")) return m[1];
  }
  return null;
}

export function detectApplicationMethod(input: {
  title?: string | null;
  positions?: string | null;
  description?: string | null;
  requirements?: string[] | null;
  applyUrl?: string | null;
  sourceUrl?: string | null;
  agencyAcronym?: string | null;
}): ApplicationMethodInfo {
  const description = String(input.description || "");
  const howToApply = extractHowToApplySection(description);
  const searchScope = howToApply || `${input.title || ""} ${input.positions || ""} ${description} ${(input.requirements || []).join(" ")}`;
  const fullText = `${input.title || ""} ${input.positions || ""} ${description} ${(input.requirements || []).join(" ")}`;

  const applyTarget = input.applyUrl || input.sourceUrl || "";
  const sourceTarget = input.sourceUrl || input.applyUrl || "";
  const applyHost = extractHost(applyTarget);
  const sourceHost = extractHost(sourceTarget);
  const acronym = String(input.agencyAcronym || "Official").trim() || "Official";

  const applyIsForm = isThirdPartyFormUrl(applyTarget);
  const sourceIsForm = isThirdPartyFormUrl(sourceTarget);
  const hasDistinctOfficialSource = Boolean(sourceHost && !sourceIsForm && sourceHost !== applyHost);

  const mentionsExplicitNoOnline = /paper\s+application\s+only|no\s+online\s+portal|hard\s*cop(?:y|ies)\s+only/i.test(fullText);
  const mentionsPaper = PAPER_RE.test(searchScope) || PAPER_RE.test(fullText);
  const mentionsOnlinePortal = ONLINE_PORTAL_OVERRIDE_RE.test(howToApply || description);
  // Distinct form routes can live in the advert body itself (FUHSO
  // teaching/non-teaching Google forms) while apply_url stays the
  // employer's advert page.
  const bodyHasForm = [...fullText.matchAll(/https?:\/\/[^\s)\]]+/gi)].some((m) =>
    isThirdPartyFormUrl(m[0].replace(/[.,;]+$/, "")),
  );

  // 0. Online form AND hard copies (e.g. FUHSO: complete the Google
  // form, then submit five hard copies to the Registrar). Neither
  // half may be denied in the copy.
  if ((applyIsForm || bodyHasForm) && mentionsPaper && !mentionsExplicitNoOnline) {
    return {
      method: "online-and-paper",
      emailAddress: null,
      singlePdfRequired: false,
      applyHost,
      sourceHost,
      ctaLabel: "View official advert",
      sourceLabel: sourceHost ? `Announcement on ${sourceHost}` : `${acronym} Notice`,
      usesExternalForm: true,
      hasDistinctOfficialSource: Boolean(sourceHost && !sourceIsForm),
    };
  }

  // 1. Paper / physical submission (e.g. Bauchi JSC, FUE Kontagora)
  if (mentionsExplicitNoOnline || (mentionsPaper && !applyIsForm && !mentionsOnlinePortal)) {
    return {
      method: "paper",
      emailAddress: null,
      singlePdfRequired: false,
      applyHost,
      sourceHost,
      ctaLabel: "Open official announcement",
      sourceLabel: sourceHost ? `Announcement on ${sourceHost}` : `${acronym} Notice`,
      usesExternalForm: false,
      hasDistinctOfficialSource: false,
    };
  }

  // 2. Email submission (e.g. Claretian University)
  const emailMatchInScope = EMAIL_ACTION_RE.test(searchScope) || EMAIL_ACTION_RE.test(fullText);
  const employerEmail = findEmployerEmail(howToApply || description);
  const singlePdfRequired = /\b(?:single|one)\s+pdf\b/i.test(fullText);
  const hasDistinctPortalUrl = Boolean(
    input.applyUrl &&
      input.sourceUrl &&
      input.applyUrl.trim() !== input.sourceUrl.trim() &&
      !applyIsForm,
  );
  if (emailMatchInScope && employerEmail && !applyIsForm && !hasDistinctPortalUrl) {
    return {
      method: "email",
      emailAddress: employerEmail,
      singlePdfRequired,
      applyHost,
      sourceHost,
      // The link is the advert source, not an application portal —
      // the application itself is the email shown in the final card.
      ctaLabel: "View official advert",
      sourceLabel: sourceHost ? `Announcement on ${sourceHost}` : `${acronym} Notice`,
      usesExternalForm: false,
      hasDistinctOfficialSource: false,
    };
  }

  // 3. Google Forms / third-party form (e.g. FUHSO)
  if (applyIsForm || bodyHasForm) {
    return {
      method: "google-form",
      emailAddress: null,
      singlePdfRequired: false,
      applyHost,
      sourceHost,
      ctaLabel: !applyIsForm
        ? "View official advert"
        : hasDistinctOfficialSource
          ? "Open application form"
          : "Confirm on official site",
      sourceLabel: hasDistinctOfficialSource ? `Notice on ${sourceHost}` : `${acronym} Form`,
      usesExternalForm: true,
      hasDistinctOfficialSource,
    };
  }

  // 4. Standard official online portal
  return {
    method: "portal",
    emailAddress: null,
    singlePdfRequired: false,
    applyHost,
    sourceHost,
    ctaLabel: "Apply on official site",
    sourceLabel: sourceHost || `${acronym} Portal`,
    usesExternalForm: false,
    hasDistinctOfficialSource: false,
  };
}
