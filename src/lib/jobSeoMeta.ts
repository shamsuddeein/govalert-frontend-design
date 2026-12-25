import type { InstitutionKind } from "./jobTruth";
import { closingLabel } from "./formatDate";

export interface JobFreeTextResult {
  metaSuffix: string;
  quickAnswer: string;
}

/**
 * Produces truthful fee/employer wording for both meta descriptions and
 * Quick Answers. Only government agencies (and private/international
 * adverts that explicitly state applying is free) assert free applications.
 */
export function buildJobFreeText(input: {
  institutionKind: InstitutionKind;
  agencyName: string;
  statesFree: boolean;
}): JobFreeTextResult {
  const name = input.agencyName.trim() || "This employer";
  if (input.institutionKind === "private-university") {
    return input.statesFree
      ? {
          metaSuffix: "Private university; advert states applying is free.",
          quickAnswer: `${name} is a private university, not a government agency. The university says applying is free. Never pay anyone for a form, shortlist or application slot.`,
        }
      : {
          metaSuffix: "Private university, not a government job.",
          quickAnswer: `${name} is a private university, not a government agency. Check the employer's advert before you apply, and never pay any agent or third party for a form, shortlist or application slot.`,
        };
  }
  if (input.institutionKind === "private-company") {
    return input.statesFree
      ? {
          metaSuffix: "Private company; official application is free.",
          quickAnswer: `${name} is a private company, not a government job. Application is free on the official careers page. Never pay anyone for a form, shortlist or application slot.`,
        }
      : {
          metaSuffix: "Private company, not a government job.",
          quickAnswer: `${name} is a private company, not a government job. Apply only on the official careers page and never pay anyone for a form, shortlist or application slot.`,
        };
  }
  if (input.institutionKind === "international") {
    return input.statesFree
      ? {
          metaSuffix: "International organisation; advert states applying is free.",
          quickAnswer: `Yes. ${name} is an international organisation, not a Nigerian government agency, and its advert states applying is free. Never pay anyone for a form, shortlist or application slot.`,
        }
      : {
          metaSuffix: "International organisation, not a government job.",
          quickAnswer: `${name} is an international organisation, not a Nigerian government agency. Check its official careers page before applying, and never pay any third party for a form, shortlist or slot.`,
        };
  }
  return {
    metaSuffix: "Applying is free.",
    quickAnswer:
      "Yes. Government recruitment is free. Never pay anyone for a form, shortlist or application slot.",
  };
}

export function clampMetaDescription(text: string, maxLength = 160): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLength) return clean;
  // Prefer dropping trailing sentence(s) cleanly over mid-word truncation.
  const sentences = clean.split(/(?<=[.!?])\s+/);
  let kept = "";
  for (const s of sentences) {
    const candidate = kept ? `${kept} ${s}` : s;
    if (candidate.length <= maxLength) {
      kept = candidate;
    } else {
      break;
    }
  }
  if (kept.length >= 60) return kept;
  const sliced = clean.slice(0, maxLength - 1).replace(/\s+\S*$/, "").replace(/[,:;.\s-]+$/, "");
  return `${sliced}.`;
}

function containsTokenInsensitive(haystack: string, needle: string): boolean {
  const cleanNeedle = needle.trim();
  if (!cleanNeedle) return false;
  return haystack.toLowerCase().includes(cleanNeedle.toLowerCase());
}

/**
 * Generates an accurate meta description <= 160 characters with:
 * - Short agency name included at most once (never duplicated after title)
 * - Fixed calendar closing date (never relative "Closes today" / "X days left")
 * - Correct free/non-government wording for international & private jobs
 */
export function buildJobMetaDescription(input: {
  title: string;
  agencyName: string;
  agencyAcronym?: string | null;
  closingDate?: string | null;
  deadline?: string | null;
  isClosed: boolean;
  registrationPaused: boolean;
  applyBefore?: string | null;
  freeMetaSuffix: string;
}): string {
  const title = input.title.trim();
  const shortName = String(input.agencyAcronym || "").trim();
  const fullName = input.agencyName.trim();
  const alreadyNamesAgency =
    containsTokenInsensitive(title, shortName) || containsTokenInsensitive(title, fullName);
  const label =
    alreadyNamesAgency || !shortName
      ? title
      : `${title} (${shortName})`;
  const fixedDate = closingLabel(input.closingDate, input.deadline);

  let core: string;
  if (input.isClosed) {
    core = `${label} closed ${fixedDate}. Eligibility, positions and advert details remain on this page.`;
  } else if (input.registrationPaused) {
    core = `${label}: registration not yet open; listed deadline ${fixedDate}. Prepare documents and check requirements.`;
  } else if (input.applyBefore) {
    core = `${label}: closing date unconfirmed, apply well before ${input.applyBefore}. Eligibility, roles and how to apply.`;
  } else {
    core = `${label}: closes ${fixedDate}. Who can apply, positions and how to apply.`;
  }

  const withFree = `${core} ${input.freeMetaSuffix}`;
  if (withFree.length <= 160) return withFree;
  if (core.length <= 160) return core;
  return clampMetaDescription(core, 160);
}

function smartLowerFirst(text: string): string {
  // Preserve abbreviations/degrees/initialisms like B.Sc, HND, NYSC, MBBS, PhD.
  if (/^[A-Z](?:\.[A-Za-z]|[A-Z0-9])/.test(text)) return text;
  if (/^[A-Z][a-z]/.test(text)) {
    return text.charAt(0).toLowerCase() + text.slice(1);
  }
  return text;
}

/**
 * Ensures "Who can apply?" Quick Answers always render as full grammatical
 * sentences rather than raw bullet fragments.
 */
export function formatRequirementsQuickAnswer(input: {
  requirementLines: string[];
  isClosed: boolean;
  registrationPaused: boolean;
}): string {
  if (input.isClosed) {
    return "Applications have closed, and the original eligibility requirements remain listed above for reference.";
  }
  if (input.registrationPaused) {
    return "Qualified candidates for their chosen role should prepare their documents and Primary CV while waiting for registration to open.";
  }
  const cleaned = input.requirementLines
    .slice(0, 2)
    .map((line) => line.replace(/^[-*•\d.)\s]+/, "").replace(/[.;,\s]+$/, "").trim())
    .filter(Boolean);
  if (cleaned.length === 0) {
    return "See the eligibility requirements listed above, and confirm all criteria on the employer's official advert before applying.";
  }
  const alreadySentence = /^(applicants|candidates|you|all\s+candidates|interested\s+(?:applicants|candidates))\s+/i.test(
    cleaned[0],
  );
  if (alreadySentence) {
    return `${cleaned.join("; ")}. Check the full advert above for additional requirements.`;
  }
  const formatted = cleaned.map((item) => smartLowerFirst(item)).join("; ");
  return `Applicants must meet the advert criteria, including ${formatted}. Check the full requirements above before applying.`;
}
