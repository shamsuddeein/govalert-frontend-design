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

Registration is not yet open. Prepare your documents now and get an alert so you can apply as soon as registration opens.

> Update, 18 December 2026: the official portal now says applications are paused and applicant registration is not yet open. The roles are listed with a deadline of 29 January 2027. Prepare your documents and check the official portal for registration to open. Do not pay anybody to register for you.

## Positions available

- Academic staff, 353 roles, from Graduate Assistant to Reader, across many departments
- Administrative, 11 roles
- Technical, 7 roles
- Support, 6 roles
- Clerical, 4 roles

Each role has its own requirements. Check the role that matches your discipline and prepare what it asks for.

## Who should prepare

- Qualified candidates for the exact role they choose
- You will need to verify your identity with your National Identification Number (NIN) before you can submit an application
- Prepare a complete Primary CV: education, experience, publications and supporting documents

## When registration opens

Registration is not yet open on the official portal. When it opens:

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
- Registration was still paused when last checked, so prepare now and apply as soon as it opens

## Important

The portal states no application fee. Government recruitment is free, never pay anyone to register for you. When registration opens, apply only on the official portal linked at the end of this page.

Source: official UNIZIK careers portal (the official portal linked at the end of this page). Last verified 18 December 2026.`;

export const jobFactCorrections: JobFactCorrection[] = [
  {
    // Official recheck 2026-12-18: careers.unizik.edu.ng lists 381
    // roles (353 academic), deadline 29 Jan 2027, applications paused
    // and registration not yet open. Replaces the 4 Jan 2027 closing
    // date and "last verified 10 December" text.
    version: "job-correction-0038-unizik-2026-12-18-v2",
    alertId: 38,
    description: UNIZIK_DESCRIPTION,
    closingDate: "2027-01-29",
    deadline: "29 January 2027",
    positionsSummary: "381 open roles",
    lastCheckedAt: "2026-12-18",
  },
];
