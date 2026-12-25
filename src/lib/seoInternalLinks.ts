import type { ApiAgency, ApiJob } from "./api";
import { isJobClosed } from "./formatDate";
import { jobSlug } from "./jobSlug";

export interface InternalGuideLink {
  href: string;
  label: string;
}

const EVERGREEN_JOB_GUIDES: InternalGuideLink[] = [
  {
    href: "/blog/documents-to-prepare-before-government-recruitment",
    label: "Documents to prepare before government recruitment",
  },
  {
    href: "/blog/what-happens-after-you-apply-government-recruitment",
    label: "What happens after you apply: shortlist and screening",
  },
  {
    href: "/blog/official-gov-ng-recruitment-portals-the-verified-list-for-2026",
    label: "Official Nigerian government recruitment portals",
  },
];

const AGENCY_TO_GUIDES: Array<{
  pattern: RegExp;
  guide: InternalGuideLink;
}> = [
  {
    pattern: /\b(cdcfib|cdfipb|nis|nscdc|ffs|ncos|immigration|civil defence|fire service|correctional)\b/i,
    guide: {
      href: "/blog/cdcfib-documentation-starts-29-december-2026",
      label: "CDCFIB documentation and appointment letter check",
    },
  },
  {
    pattern: /\b(cdcfib|cdfipb)\b/i,
    guide: {
      href: "/blog/cdcfib-final-list-appointment-letter-training-date",
      label: "CDCFIB final list and training date update",
    },
  },
  {
    pattern: /\b(nda|nigerian defence academy)\b/i,
    guide: {
      href: "/blog/nda-postgraduate-admission-2027-2028-programmes-fee-how-to-apply",
      label: "NDA Postgraduate programmes, fee and how to apply",
    },
  },
  {
    pattern: /\b(inec|inecpres)\b/i,
    guide: {
      href: "/blog/inec-ad-hoc-staff-training-shortlist-status-2026",
      label: "INEC ad-hoc staff training and shortlist status",
    },
  },
  {
    pattern: /\b(frsc|federal road safety)\b/i,
    guide: {
      href: "/blog/frsc-recruitment-shortlist-training-status-2026",
      label: "FRSC recruitment shortlist and camp invitation status",
    },
  },
  {
    pattern: /\b(ncs|customs|nigeria customs)\b/i,
    guide: {
      href: "/blog/nigeria-customs-recruitment-second-batch-status-2026",
      label: "Nigeria Customs recruitment shortlist and second batch status",
    },
  },
  {
    pattern: /\b(army|nigerian army|92rri)\b/i,
    guide: {
      href: "/blog/nigerian-army-92rri-final-list-training-date-status-2026",
      label: "Nigerian Army final list and training date status",
    },
  },
  {
    pattern: /\b(kaduna-subeb|kaduna subeb|subeb)\b/i,
    guide: {
      href: "/blog/kaduna-subeb-recruitment-2026-opens-21-december",
      label: "Kaduna SUBEB recruitment guide and eligibility",
    },
  },
  {
    pattern: /\b(npf|psc|police)\b/i,
    guide: {
      href: "/blog/police-constables-training-date-status-2026",
      label: "Nigeria Police Force constables training date status",
    },
  },
  {
    pattern: /\b(efcc)\b/i,
    guide: {
      href: "/blog/efcc-recruitment-shortlist-status-2026",
      label: "EFCC recruitment shortlist and aptitude test status",
    },
  },
  {
    pattern: /\b(nnpc)\b/i,
    guide: {
      href: "/blog/how-to-spot-a-fake-nnpc-recruitment",
      label: "How to spot fake NNPC recruitment portals",
    },
  },
  {
    pattern: /\b(adsphcda)\b/i,
    guide: {
      href: "/blog/adsphcda-shortlist-interview-dates-2026",
      label: "ADSPHCDA shortlist and LGA interview dates",
    },
  },
  {
    pattern: /\b(nysc)\b/i,
    guide: {
      href: "/blog/nysc-portal-registration-mobilisation-guide",
      label: "NYSC portal registration and mobilisation guide",
    },
  },
  {
    pattern: /\b(jamb)\b/i,
    guide: {
      href: "/blog/jamb-2027-utme-registration-dates-fees-how-to-register",
      label: "JAMB 2027 UTME registration dates and guide",
    },
  },
];

const CV_GUIDE: InternalGuideLink = {
  href: "/blog/how-to-write-your-cv-for-nigerian-government-jobs",
  label: "How to write your CV for Nigerian government jobs",
};

const SCAM_GUIDE: InternalGuideLink = {
  href: "/blog/why-legitimate-nigerian-government-jobs-never-ask-for-payment",
  label: "Why legitimate Nigerian government jobs never ask for payment",
};

export function getGuidesForJob(input: {
  overrideLinks?: InternalGuideLink[] | null;
  agencySlug?: string | null;
  agencyAcronym?: string | null;
  agencyName?: string | null;
  category?: string | null;
  isPrivate?: boolean;
}): InternalGuideLink[] {
  const out: InternalGuideLink[] = [];
  const seen = new Set<string>();

  const push = (item: InternalGuideLink) => {
    const key = item.href.trim();
    if (!key || seen.has(key)) return;
    seen.add(key);
    out.push(item);
  };

  if (Array.isArray(input.overrideLinks)) {
    for (const item of input.overrideLinks) push(item);
  }

  const hay = [input.agencySlug, input.agencyAcronym, input.agencyName, input.category]
    .filter(Boolean)
    .join(" ");

  for (const entry of AGENCY_TO_GUIDES) {
    if (entry.pattern.test(hay)) {
      push(entry.guide);
    }
  }

  if (out.length < 4) push(CV_GUIDE);
  for (const fallback of EVERGREEN_JOB_GUIDES) {
    if (out.length >= 5) break;
    push(fallback);
  }
  if (!input.isPrivate && out.length < 5) {
    push(SCAM_GUIDE);
  }

  return out.slice(0, 5);
}

export interface BlogContextLinks {
  agencyLinks: InternalGuideLink[];
  jobLinks: InternalGuideLink[];
}

export function getContextLinksForBlogPost(input: {
  slug: string;
  title: string;
  agencies?: ApiAgency[];
  jobs?: ApiJob[];
}): BlogContextLinks {
  const haystack = `${input.slug.replace(/-/g, " ")} ${input.title}`.toLowerCase();
  const agencies = Array.isArray(input.agencies) ? input.agencies : [];
  const openJobs = (Array.isArray(input.jobs) ? input.jobs : []).filter(
    (j) => (j.status === "verified" || j.status === "new_opening") && !isJobClosed(j.status, j.closing_date),
  );

  const matchedAgencies = agencies.filter((ag) => {
    const slugWord = String(ag.slug || "").replace(/-/g, " ").trim().toLowerCase();
    const acr = String(ag.acronym || "").trim().toLowerCase();
    const acrMatch =
      acr.length >= 3 &&
      new RegExp(`\\b${acr.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(haystack);
    const slugMatch = slugWord.length >= 3 && haystack.includes(slugWord);
    return acrMatch || slugMatch;
  });

  const matchedAgencySlugs = new Set(matchedAgencies.map((a) => String(a.slug || "").toLowerCase()));
  const matchedAgencyAcronyms = new Set(matchedAgencies.map((a) => String(a.acronym || "").toLowerCase()));

  const agencyLinks: InternalGuideLink[] = [];
  const seenAgencyHrefs = new Set<string>();
  for (const ag of matchedAgencies.slice(0, 3)) {
    const href = `/agencies/${ag.slug}`;
    if (seenAgencyHrefs.has(href)) continue;
    seenAgencyHrefs.add(href);
    agencyLinks.push({
      href,
      label: `${ag.acronym || ag.name} recruitment status & official portal`,
    });
  }

  const jobLinks: InternalGuideLink[] = [];
  const seenJobHrefs = new Set<string>();

  for (const job of openJobs) {
    const jSlug = String(job.agency_slug || "").toLowerCase();
    const jAcr = String(job.agency_acronym || "").toLowerCase();
    const titleWords = `${job.title} ${job.agency_name}`.toLowerCase();
    const directlyMatches =
      matchedAgencySlugs.has(jSlug) ||
      (jAcr && matchedAgencyAcronyms.has(jAcr)) ||
      (jAcr.length >= 3 &&
        new RegExp(`\\b${jAcr.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(haystack)) ||
      (/subeb|teacher/i.test(haystack) && /subeb|teach/i.test(titleWords)) ||
      (/university|academic|lecturer/i.test(haystack) && /university|polytechnic|college/i.test(titleWords)) ||
      (/health|nurse|medical|hospital/i.test(haystack) && /hospital|medical|health/i.test(titleWords));
    if (!directlyMatches) continue;
    const href = `/jobs/${jobSlug(job.title, job.ref)}`;
    if (seenJobHrefs.has(href)) continue;
    seenJobHrefs.add(href);
    jobLinks.push({ href, label: job.title });
    if (jobLinks.length >= 3) break;
  }

  if (jobLinks.length === 0 && !/free-ai-course|telegram-bot/i.test(input.slug)) {
    for (const job of openJobs.slice(0, 3)) {
      const href = `/jobs/${jobSlug(job.title, job.ref)}`;
      if (seenJobHrefs.has(href)) continue;
      seenJobHrefs.add(href);
      jobLinks.push({ href, label: job.title });
    }
  }

  return { agencyLinks, jobLinks };
}
