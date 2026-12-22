// Checked SEO overrides for the job pages Google already sends
// candidates to (Search Console, 12 to 18 Dec 2026). Titles and
// descriptions answer the portal, closing-date and shortlist searches
// directly. Facts must stay exact and be rechecked before changing
// any date here. No official domain is named in early visible copy;
// the official link stays at the end of the job page.

export interface JobSeoOverride {
  title?: string;
  description?: string;
  notice?: {
    heading: string;
    text: string;
    links: { href: string; label: string }[];
  };
  faqs?: { q: string; a: string }[];
  guideLinks?: { href: string; label: string }[];
}

const DOCUMENTS_GUIDE = {
  href: "/blog/documents-to-prepare-before-government-recruitment",
  label: "Documents to prepare before government recruitment",
};
const AFTER_APPLY_GUIDE = {
  href: "/blog/what-happens-after-you-apply-government-recruitment",
  label: "What happens after you apply: shortlist and screening",
};
const PORTALS_GUIDE = {
  href: "/blog/official-gov-ng-recruitment-portals-the-verified-list-for-2026",
  label: "Official Nigerian government recruitment portals",
};

export const JOB_SEO_OVERRIDES: Record<string, JobSeoOverride> = {
  // UNIZIK is the winning page. Keep its title close to the indexed
  // one; only sharpen the description and candidate answers.
  "0038-GA": {
    description:
      "UNIZIK recruitment 2026 portal is open for 381 roles. Closing date 29 Jan 2027. See who can apply, positions, documents and how to apply. Application is free.",
    faqs: [
      {
        q: "Are there vacancies for teaching and non-teaching staff in UNIZIK?",
        a: "Yes. UNIZIK lists 381 open roles: 353 academic, 11 administrative, 7 clerical, 4 medical and 6 technical positions. Applications close 29 Jan 2027.",
      },
      {
        q: "Is the UNIZIK recruitment portal open?",
        a: "Yes. The official portal lists 381 open roles with Apply Now, checked 20 Dec 2026. Apply only through the official link at the end of this page.",
      },
      {
        q: "How many UNIZIK roles are open?",
        a: "There are 381 open roles: 353 academic, 11 administrative, 7 clerical, 4 medical and 6 technical positions.",
      },
      {
        q: "Has the UNIZIK shortlist come out?",
        a: "No shortlist is announced in the checked advert. Applications close 29 Jan 2027. Join Telegram or save a UNIZIK alert below for shortlist updates.",
      },
    ],
    guideLinks: [
      { href: "/agencies/unizik", label: "UNIZIK recruitment status and portal" },
      { href: "/jobs/mouau-umudike-recruitment-2026-0045-ga", label: "MOUAU Umudike Recruitment 2026" },
      {
        href: "/jobs/federal-university-of-education-kontagora-recruitment-2026-0033-ga",
        label: "Federal University of Education Kontagora Recruitment 2026",
      },
      DOCUMENTS_GUIDE,
      AFTER_APPLY_GUIDE,
    ],
  },
  "0042-GA": {
    title: "OgunTEACh Recruitment 2026 Portal | Closing Date 28 Dec | RecruitmentAlert",
    description:
      "OgunTEACh recruitment 2026 portal is open for teaching interns in Ogun public schools and technical colleges. Closes 28 Dec 2026. How to apply.",
    faqs: [
      {
        q: "How do I apply online for Ogun State teachers recruitment 2026?",
        a: "Use the official OGSERA portal linked at the end of this page. Create an account, complete the form and submit before 28 Dec 2026. Keep your application reference. No PDF form is stated in the checked advert; do not pay anyone for a form.",
      },
      {
        q: "Is the OgunTEACh portal open?",
        a: "Yes. The official OGSERA portal is open for new accounts and returning applicants, checked 20 Dec 2026. Use the official link at the end of this page.",
      },
      {
        q: "When does OgunTEACh recruitment close?",
        a: "Applications close 28 Dec 2026. Submit before the closing date and keep your application reference.",
      },
      {
        q: "Has the OgunTEACh shortlist come out?",
        a: "No shortlist date is stated in the checked advert. Join Telegram or save an OgunTEACh alert below, and check only the official portal for updates.",
      },
    ],
    guideLinks: [
      { href: "/agencies/ogunteach", label: "OgunTEACh recruitment status and portal" },
      { href: "/jobs/unizik-awka-recruitment-2026-0038-ga", label: "UNIZIK Awka Recruitment 2026" },
      { href: "/jobs/mouau-umudike-recruitment-2026-0045-ga", label: "MOUAU Umudike Recruitment 2026" },
      DOCUMENTS_GUIDE,
      AFTER_APPLY_GUIDE,
    ],
  },
  "0043-GA": {
    title: "ADSPHCDA Shortlist 2026 | Interview Dates 21 to 23 Dec | RecruitmentAlert",
    description:
      "ADSPHCDA shortlist 2026 is out (closed 18 Dec 2026). Interviews hold 21 to 23 Dec 2026 by LGA at Jimeta, Yola. Check your Application ID and print slip.",
    notice: {
      heading: "Shortlist update: interviews 21 to 23 December 2026",
      text: "Applications have closed and the interview shortlist is out by LGA. Interviews hold at ADSPHCDA Headquarters, Kofare Layout, Jimeta, Yola. Check your Application ID, print your invitation slip, and come only on your own LGA day with the slip, NIN slip and originals of uploaded documents.",
      links: [
        {
          href: "/blog/adsphcda-shortlist-interview-dates-2026",
          label: "ADSPHCDA shortlist: how to check and what to bring",
        },
        { href: "/agencies/adsphcda", label: "ADSPHCDA shortlist status" },
      ],
    },
    faqs: [
      {
        q: "Adamawa State Primary Health Care Development Agency recruitment: what is the latest update?",
        a: "Applications closed 18 Dec 2026 and the shortlist is out. Interviews hold 21 to 23 Dec 2026 by LGA at ADSPHCDA Headquarters, Jimeta, Yola. Check your Application ID on the official portal linked at the end of this page.",
      },
      {
        q: "Has the ADSPHCDA shortlist come out?",
        a: "Yes. The official portal lists shortlisted Application IDs by LGA, checked 20 Dec 2026.",
      },
      {
        q: "When and where are ADSPHCDA interviews?",
        a: "Interviews hold on 21, 22 and 23 Dec 2026 by LGA at ADSPHCDA Headquarters, Kofare Layout, Jimeta, Yola. Your invitation slip shows your day and time.",
      },
      {
        q: "What should shortlisted ADSPHCDA candidates bring?",
        a: "Bring your printed interview invitation slip, your NIN slip and the originals of all documents uploaded during application.",
      },
    ],
    guideLinks: [
      {
        href: "/blog/adsphcda-shortlist-interview-dates-2026",
        label: "ADSPHCDA shortlist and interview guide",
      },
      { href: "/agencies/adsphcda", label: "ADSPHCDA recruitment status" },
      { href: "/healthcare-jobs", label: "Healthcare jobs" },
      AFTER_APPLY_GUIDE,
    ],
  },
  "0045-GA": {
    title: "MOUAU Recruitment 2026 Portal | Closing Date 20 Jan 2027 | RecruitmentAlert",
    description:
      "MOUAU recruitment 2026 portal lists academic and non-teaching vacancies at Umudike. Closing date 20 Jan 2027. See who can apply, positions and how to apply.",
    faqs: [
      {
        q: "Is the MOUAU recruitment portal open?",
        a: "Yes. The university vacancies page explains sign up, activation, vacancy selection and application ID steps. Use the official link at the end of this page.",
      },
      {
        q: "When does MOUAU recruitment close?",
        a: "Applications close 20 Jan 2027. Keep your Application ID after you submit.",
      },
      {
        q: "Has the MOUAU shortlist come out?",
        a: "No shortlist date is stated in the checked advert. Join Telegram or save a MOUAU alert below for updates.",
      },
    ],
    guideLinks: [
      { href: "/agencies/mouau", label: "MOUAU recruitment status and portal" },
      { href: "/jobs/unizik-awka-recruitment-2026-0038-ga", label: "UNIZIK Awka Recruitment 2026" },
      {
        href: "/jobs/federal-university-of-education-kontagora-recruitment-2026-0033-ga",
        label: "Federal University of Education Kontagora Recruitment 2026",
      },
      DOCUMENTS_GUIDE,
    ],
  },
  "0036-GA": {
    title: "ASCETA Recruitment 2026 Closed | Shortlist Status | RecruitmentAlert",
    description:
      "ASCETA supplementary recruitment 2026 closed 18 Dec 2026. No shortlist date is stated yet. See positions, requirements and where to watch for updates.",
    faqs: [
      {
        q: "Is ASCETA recruitment still open?",
        a: "No. The official portal states the deadline was 18 Dec 2026.",
      },
      {
        q: "Has the ASCETA shortlist come out?",
        a: "No shortlist date is stated in the checked advert. Join Telegram or save an ASCETA alert below, and check only the official college portal for updates.",
      },
    ],
    guideLinks: [
      { href: "/agencies/asceta", label: "ASCETA recruitment status" },
      { href: "/jobs/unizik-awka-recruitment-2026-0038-ga", label: "UNIZIK Awka Recruitment 2026" },
      { href: "/jobs/mouau-umudike-recruitment-2026-0045-ga", label: "MOUAU Umudike Recruitment 2026" },
      AFTER_APPLY_GUIDE,
    ],
  },
  "0033-GA": {
    title: "FUEK Kontagora Recruitment 2026 | Closing Date 18 Jan 2027 | RecruitmentAlert",
    description:
      "FUEK Kontagora recruitment 2026 is paper application only. Closing date 18 Jan 2027. See positions, copies required and where to send your application.",
    faqs: [
      {
        q: "Is there an online portal for FUEK Kontagora recruitment?",
        a: "No. This is a paper application only. Follow the hard-copy steps on this page and check the official advert linked at the end.",
      },
      {
        q: "When does FUEK Kontagora recruitment close?",
        a: "Applications close 18 Jan 2027, six weeks from the 7 Dec 2026 advert.",
      },
      {
        q: "Has the FUEK shortlist come out?",
        a: "No shortlist date is stated in the checked advert. Join Telegram or save an alert below for updates.",
      },
    ],
    guideLinks: [
      { href: "/agencies/fuek", label: "FUEK recruitment status" },
      { href: "/jobs/unizik-awka-recruitment-2026-0038-ga", label: "UNIZIK Awka Recruitment 2026" },
      { href: "/jobs/mouau-umudike-recruitment-2026-0045-ga", label: "MOUAU Umudike Recruitment 2026" },
      PORTALS_GUIDE,
    ],
  },
};

export function getJobSeoOverride(ref: string | null | undefined): JobSeoOverride | null {
  if (!ref) return null;
  return JOB_SEO_OVERRIDES[ref.toUpperCase()] ?? null;
}

// Preferred related alerts for the pages candidates already visit.
// Only open jobs are shown by the route, so closed refs here are
// harmless if an exercise ends.
export const PREFERRED_RELATED_JOB_REFS: Record<string, string[]> = {
  "0038-GA": ["0045-GA", "0033-GA", "0042-GA", "0037-GA"],
  "0042-GA": ["0038-GA", "0045-GA", "0033-GA", "0037-GA"],
  "0043-GA": ["0038-GA", "0045-GA", "0042-GA", "0033-GA"],
  "0045-GA": ["0038-GA", "0033-GA", "0042-GA", "0037-GA"],
  "0036-GA": ["0038-GA", "0045-GA", "0033-GA", "0042-GA"],
  "0033-GA": ["0038-GA", "0045-GA", "0042-GA", "0037-GA"],
};
