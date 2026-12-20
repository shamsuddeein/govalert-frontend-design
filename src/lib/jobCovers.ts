// Generated cover illustrations for job alerts, self-hosted in
// public/jobs/ (SVG wrapping a JPEG, so the asset can live in the repo
// as text — same convention as public/agencies/ and public/blog/).
// Ordered by Shamsuddeen 2026-12-10: every job post carries a fitting
// generated cover, shown on the job detail page and used as the social
// share image.
//
// STYLE RULE (his confirmed taste, verdict 2026-12-10 18:19 "I like
// this kind of images it look good but you changed them"): CLEAN flat
// editorial illustration — Nigerian people, soft white/light-grey
// background, emerald green accent, lots of white space, no text, no
// logos, no flags, no coats of arms. Variety means a distinct scene
// per post in the SAME clean style. A rich/cinematic cover set was
// tried 2026-12-10 and rejected the same day; never darken or richen
// covers without his word. Covers never depict a real institution
// building, crest or named person, and imply no endorsement.
//
// CACHE RULE: /jobs/*.svg is served immutable (1-year cache). Never
// replace a cover's contents at the same URL — ship a new versioned
// filename (<ref>-v2.svg, -v3, …), point this registry at it, and
// delete the old file in the same PR.
//
// To add a cover for a new alert: generate the image (style rule
// above), save it as public/jobs/<ref>.svg, and add the ref with its
// filename and pixel size below.

const JOB_COVERS: Record<string, { file: string; width: number; height: number }> = {
  // Physiotherapy scene: patient on parallel bars with staff.
  "0032-GA": { file: "0032-GA-v3.svg", width: 1200, height: 400 }, // National Orthopaedic Hospital, Igbobi
  // Lecturers and student teachers with books and a laptop.
  "0033-GA": { file: "0033-GA-v3.svg", width: 1200, height: 600 }, // Federal University of Education, Kontagora
  // Ward round beside a hospital bed.
  "0034-GA": { file: "0034-GA-v3.svg", width: 1200, height: 400 }, // UDUTH Sokoto
  // Engineering workshop bench with students.
  "0035-GA": { file: "0035-GA-v3.svg", width: 1200, height: 400 }, // Federal Polytechnic, Ede
  // Technical classroom, teacher and students at a bench.
  "0036-GA": { file: "0036-GA-v3.svg", width: 1200, height: 400 }, // ASCETA Arochukwu
  // Health workers in a laboratory with a microscope.
  "0037-GA": { file: "0037-GA-v3.svg", width: 1200, height: 600 }, // Federal University of Health Sciences, Otukpo
  // Lecturers and staff walking across a bright campus with palm trees.
  "0038-GA": { file: "0038-GA.svg", width: 1200, height: 400 }, // Nnamdi Azikiwe University, Awka (UNIZIK)
  // Judges in a bright courtroom.
  "0040-GA": { file: "0040-GA.svg", width: 1200, height: 400 }, // Bauchi JSC
  // Lecturers and students walking across a bright campus.
  "0041-GA": { file: "0041-GA.svg", width: 1200, height: 400 }, // Fortune University, Magama
  // Teaching interns with pupils in a bright classroom.
  "0042-GA": { file: "0042-GA.svg", width: 1200, height: 400 }, // OgunTEACh
  // Community health team serving mothers and children under a tree.
  "0043-GA": { file: "0043-GA.svg", width: 1200, height: 400 }, // ADSPHCDA Adamawa
  // Emergency preparedness team planning relief supplies by a map board.
  "0057-GA": { file: "0057-GA.svg", width: 1200, height: 400 }, // WFP Programme Policy Officer (EPR) NOB, Abuja
  // Partnership meeting with handshake and documents.
  "0058-GA": { file: "0058-GA.svg", width: 1200, height: 400 }, // WFP Programme Policy Officer (CPM) SC-8, Abuja
  // Field officer in community discussion under a tree, northern Nigeria.
  "0059-GA": { file: "0059-GA.svg", width: 1200, height: 400 }, // WFP Programme Policy Officer (NOC), Kano
  // Officer registering a family for social protection support.
  "0060-GA": { file: "0060-GA.svg", width: 1200, height: 400 }, // WFP Programme Policy Officer (Social Protection) NOC, Abuja
  // Nutritionist advising a mother with child beside healthy foods.
  "0061-GA": { file: "0061-GA.svg", width: 1200, height: 514 }, // WFP Nutritionist (NOB), Abuja
};

export const JOB_COVER_ENTRIES: Readonly<Record<string, { file: string; width: number; height: number }>> =
  Object.freeze(JOB_COVERS);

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
