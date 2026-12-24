// Agency status hub payload shape (DB agency_status_hubs row mapped
// to public form). Extracted from the retired code registry in
// cutover stage 4 (24 Dec 2026); content lives in the database.

export interface AgencyStatusUpdate {
  checkedDate: string; // ISO yyyy-mm-dd, drives sitemap lastmod
  checkedLabel: string;
  headline: string;
  summary: string;
  lastExercise: string;
  officialPortalLabel: string;
  officialPortalUrl: string;
  howToCheck: string;
  warning: string;
  nextStep: string;
  // True only when applications are open right now on the official
  // portal (checked). The agency template must not then tell readers
  // to wait for an alert or that no application is open.
  applicationsOpen?: boolean;
  // Set when the official process charges a fee, so the template's
  // generic "government recruitment is free" line is replaced with
  // the checked truth instead of contradicting the status box.
  feeAnswer?: string;
  statusHeading?: string;
  // Candidate hubs (JAMB) are searched by exam intent, not staff
  // recruitment intent: the template uses these instead of the
  // generic recruitment title, headings and duplicate FAQs.
  candidateHub?: boolean;
  candidateAlertHeading?: string;
  candidateAlertText?: string;
  portalSafetyText?: string;
  closingSafetyText?: string;
  seoTitle?: string;
  seoDescription?: string;
  guideLinks?: { slug: string; label: string }[];
  keyDates?: { label: string; value: string; note?: string }[];
  fees?: { label: string; value: string }[];
  officialLinks?: { label: string; url: string; note: string }[];
  steps?: string[];
  coverImage?: string;
  coverAlt?: string;
  faqs: { question: string; answer: string }[];
}
