// Generated cover illustrations for job alerts, self-hosted in
// public/jobs/<ref>.svg (SVG wrapping a JPEG, so the asset can live in
// the repo as text — same convention as public/agencies/ and
// public/blog/). Ordered by Shamsuddeen 2026-12-10: every job post
// carries a fitting generated cover, shown on the job detail page and
// used as the social share image.
//
// These are generic illustrations of the institution type (hospital,
// university, polytechnic). They never depict a real institution
// building, crest or named person, and imply no endorsement.
//
// To add a cover for a new alert: generate the image, save it as
// public/jobs/<ref>.svg, and add the ref with its pixel size below.

const JOB_COVERS: Record<string, { width: number; height: number }> = {
  "0032-GA": { width: 1200, height: 400 }, // National Orthopaedic Hospital, Igbobi
  "0033-GA": { width: 1200, height: 600 }, // Federal University of Education, Kontagora
  "0034-GA": { width: 1200, height: 400 }, // UDUTH Sokoto
  "0035-GA": { width: 1200, height: 400 }, // Federal Polytechnic, Ede
  "0036-GA": { width: 1200, height: 400 }, // ASCETA Arochukwu
  "0037-GA": { width: 1200, height: 600 }, // Federal University of Health Sciences, Otukpo
};

export interface JobCover {
  url: string;
  width: number;
  height: number;
}

export function jobCover(ref: string | null | undefined): JobCover | null {
  const key = (ref || "").trim();
  const size = JOB_COVERS[key];
  return size ? { url: `/jobs/${key}.svg`, ...size } : null;
}

export function jobCoverUrl(ref: string | null | undefined): string | null {
  return jobCover(ref)?.url ?? null;
}
