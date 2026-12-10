// Generated cover illustrations for job alerts, self-hosted in
// public/jobs/ (SVG wrapping a JPEG, so the asset can live in the repo
// as text — same convention as public/agencies/ and public/blog/).
// Ordered by Shamsuddeen 2026-12-10: every job post carries a fitting
// generated cover, shown on the job detail page and used as the social
// share image.
//
// VARIETY RULE (his verdict 2026-12-10, "Same images"): every cover
// must be visibly its own — different composition, subject, angle and
// background. NEVER the repeated template of a group of people standing
// in a row on white. Prefer still life / close-up / environment scenes;
// people as the main subject in at most a minority of covers, and then
// seated, from behind, or in action — never posed facing camera.
// Brand coherence only: clean editorial illustration, emerald as the
// accent colour, no text, no logos, no flags, no coats of arms. Covers
// never depict a real institution building, crest or named person, and
// imply no endorsement.
//
// CACHE RULE: /jobs/*.svg is served immutable (1-year cache). Never
// replace a cover's contents at the same URL — ship a new versioned
// filename (<ref>-v2.svg, -v3, …), point this registry at it, and
// delete the old file in the same PR.
//
// To add a cover for a new alert: generate the image (variety rule
// above), save it as public/jobs/<ref>.svg, and add the ref with its
// filename and pixel size below.

const JOB_COVERS: Record<string, { file: string; width: number; height: number }> = {
  // Orthopaedic still life: crutches, prosthetic leg, knee X-ray.
  "0032-GA": { file: "0032-GA-v2.svg", width: 1200, height: 400 }, // National Orthopaedic Hospital, Igbobi
  // Lecture hall from behind the students.
  "0033-GA": { file: "0033-GA-v2.svg", width: 1200, height: 514 }, // Federal University of Education, Kontagora
  // Nurse pushing a wheelchair down a corridor, back view.
  "0034-GA": { file: "0034-GA-v2.svg", width: 1200, height: 514 }, // UDUTH Sokoto
  // Engineering workbench close-up, dark charcoal.
  "0035-GA": { file: "0035-GA-v2.svg", width: 1200, height: 400 }, // Federal Polytechnic, Ede
  // Students under a tree outdoors with laptops and solar panel.
  "0036-GA": { file: "0036-GA-v2.svg", width: 1200, height: 400 }, // ASCETA Arochukwu
  // Laboratory macro: microscope, test tubes, DNA helix.
  "0037-GA": { file: "0037-GA-v2.svg", width: 1200, height: 400 }, // Federal University of Health Sciences, Otukpo
};

export interface JobCover {
  url: string;
  width: number;
  height: number;
}

export function jobCover(ref: string | null | undefined): JobCover | null {
  const key = (ref || "").trim();
  const cover = JOB_COVERS[key];
  return cover ? { url: `/jobs/${cover.file}`, width: cover.width, height: cover.height } : null;
}

export function jobCoverUrl(ref: string | null | undefined): string | null {
  return jobCover(ref)?.url ?? null;
}
