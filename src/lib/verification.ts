// Evidence-based verification (Owner rule 2026-12-12): a trust score
// alone never makes a listing verified.
export type EvidenceRow = {
  status?: string | null;
  trustScore?: number | null;
  isVerified?: boolean | number | null;
  verifiedAt?: string | null;
  sourceUrl?: string | null;
};
export function hasVerificationEvidence(row: EvidenceRow): boolean {
  return (
    row.status === "APPROVED" &&
    Boolean(row.isVerified) &&
    Boolean(row.verifiedAt) &&
    Boolean(String(row.sourceUrl || "").trim()) &&
    (row.trustScore ?? 0) >= 90
  );
}
