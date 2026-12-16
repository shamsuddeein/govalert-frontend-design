export type SeoHubKind = "university" | "healthcare";

type HubRecord = {
  title?: string | null;
  name?: string | null;
  agency_name?: string | null;
  agency_acronym?: string | null;
  acronym?: string | null;
  category?: string | null;
  positions?: string | null;
};

const UNIVERSITY_PATTERN =
  /\b(university|universities|polytechnic|college of education|federal college|state college)\b/i;
const HEALTHCARE_PATTERN =
  /\b(health|hospital|hospitals|medical|nursing|nurse|midwife|clinic|primary health care|phcda|teaching hospital)\b/i;

function recordText(record: HubRecord): string {
  return [
    record.title,
    record.name,
    record.agency_name,
    record.agency_acronym,
    record.acronym,
    record.category,
    record.positions,
  ]
    .filter(Boolean)
    .join(" ");
}

export function matchesSeoHub(kind: SeoHubKind, record: HubRecord): boolean {
  const category = String(record.category || "").trim().toLowerCase();
  const text = recordText(record);
  if (kind === "university") {
    return UNIVERSITY_PATTERN.test(text);
  }
  return category === "health" || HEALTHCARE_PATTERN.test(text);
}
