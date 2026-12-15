// Checked recruitment-status updates for agency pages.
// Only add an entry when the facts come from the employer's own
// official source. Dates are the day RecruitmentAlert checked.

export interface AgencyStatusUpdate {
  checkedLabel: string;
  headline: string;
  summary: string;
  lastExercise: string;
  officialPortalLabel: string;
  officialPortalUrl: string;
  howToCheck: string;
  warning: string;
  nextStep: string;
  faqs: { question: string; answer: string }[];
}

const AGENCY_STATUS_UPDATES: Record<string, AgencyStatusUpdate> = {
  efcc: {
    checkedLabel: "Checked 15 Dec 2026",
    headline: "EFCC applications are closed. Review is ongoing.",
    summary:
      "The EFCC is not taking new applications right now. The last exercise closed on 1 Nov 2026, submitted applications are under review, and no shortlist or aptitude test date has been announced.",
    lastExercise: "Last exercise closed 1 Nov 2026.",
    officialPortalLabel: "recruitment.efcc.gov.ng",
    officialPortalUrl: "https://recruitment.efcc.gov.ng",
    howToCheck:
      "If you applied, sign in to recruitment.efcc.gov.ng and check your dashboard. Also watch the email address you registered with — shortlisted candidates are notified by email and through the portal.",
    warning:
      "The EFCC has disowned a fake notice claiming an aptitude test on 3 Dec 2026. Ignore test dates shared on WhatsApp or social media. EFCC recruitment is free — do not pay anybody.",
    nextStep:
      "Next step: shortlist notification by email and through the portal. The screening date is yet to be announced.",
    faqs: [
      {
        question: "Is EFCC recruiting now?",
        answer:
          "No. EFCC applications closed on 1 Nov 2026. Submitted applications are under review, and no shortlist or aptitude test date has been announced. Checked 15 Dec 2026.",
      },
      {
        question: "Has the EFCC shortlist come out?",
        answer:
          "No shortlist has been announced. Shortlisted candidates will be notified by email and through recruitment.efcc.gov.ng. The EFCC disowned a fake notice claiming a 3 Dec 2026 aptitude test.",
      },
      {
        question: "How do I check my EFCC application status?",
        answer:
          "Sign in to recruitment.efcc.gov.ng with the email and password you used to apply, then check your dashboard. Also watch your registered email.",
      },
    ],
  },
};

export function getAgencyStatusUpdate(slug: string | null | undefined): AgencyStatusUpdate | null {
  if (!slug) return null;
  return AGENCY_STATUS_UPDATES[slug.toLowerCase()] ?? null;
}
