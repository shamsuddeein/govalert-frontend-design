// Verified fact corrections for live job listings.
//
// When an official recheck shows a published listing's facts have
// changed (deadline moved, applications paused, role count changed),
// the correction is recorded here with the recheck date and applied
// to the database row once per version by server/content-system.ts.
// This keeps the correction in code review instead of a silent admin
// edit, and every surface (job page, homepage, agency page, schema)
// reads the corrected row. Bump the version to re-apply.

export interface JobFactCorrection {
  /** Unique marker; applied once per version. */
  version: string;
  /** Numeric alerts.id the correction targets. */
  alertId: number;
  description: string;
  closingDate: string;
  deadline: string;
  positionsSummary: string;
  lastCheckedAt: string;
}

const UNIZIK_DESCRIPTION = `Nnamdi Azikiwe University, Awka (UNIZIK) has listed roles on its official careers portal. There are 381 open roles listed, academic and non-teaching.

Registration is open on the official portal. Apply for the exact role that matches your discipline before the deadline.

> Update, 19 December 2026: the official portal now shows Apply Now for the 381 open roles, with a deadline of 29 January 2027. Registration was paused when checked on 18 December. Do not pay anybody to register for you.

## Positions available

- Academic staff, 353 roles, from Graduate Assistant to Reader, across many departments
- Administrative, 11 roles
- Clerical, 7 roles
- Medical, 4 roles
- Technical, 6 roles

Each role has its own requirements. Check the role that matches your discipline and prepare what it asks for.

## Who can apply

- Qualified candidates for the exact role they choose
- You will need to verify your identity with your National Identification Number (NIN) before you can submit an application
- Prepare a complete Primary CV: education, experience, publications and supporting documents

## How to apply

Registration is open on the official portal:

1. Open the official UNIZIK careers portal linked at the end of this page.
2. Create your account with your email and verify it.
3. Build your Primary CV, education, experience, publications and supporting documents.
4. Complete the NIN identity verification.
5. Find the role that matches your discipline and submit your application.
6. Track your progress on the portal after you submit.

You may apply for more than one vacancy, but only one application per vacancy.

## What to submit

- A government-issued ID document
- Your NYSC certificate
- Your primary academic credentials

Uploads must be PDF, DOCX, JPG, JPEG or PNG, maximum 5 MB each. You do not need every document at registration, but you need them before you can submit.

## Deadline

- Applications close: **29 January 2027**, as listed on the official portal for the open roles
- Registration is open when last checked on 19 December 2026

## Important

The portal states no application fee. Government recruitment is free, never pay anyone to register for you. Apply only on the official portal linked at the end of this page.

Source: official UNIZIK careers portal (the official portal linked at the end of this page). Last verified 19 December 2026.`;

export const jobFactCorrections: JobFactCorrection[] = [
  {
    // Official recheck 2026-12-18: careers.unizik.edu.ng lists 381
    // roles (353 academic), deadline 29 Jan 2027, applications paused
    // and registration not yet open. Replaces the 4 Jan 2027 closing
    // date and "last verified 10 December" text.
    version: "job-correction-0038-unizik-2026-12-19-v3",
    alertId: 38,
    description: UNIZIK_DESCRIPTION,
    closingDate: "2027-01-29",
    deadline: "29 January 2027",
    positionsSummary: "381 open roles",
    lastCheckedAt: "2026-12-19",
  },
];
