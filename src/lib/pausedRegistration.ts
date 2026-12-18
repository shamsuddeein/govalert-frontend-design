// A listing can have roles published before applicant registration
// opens. That state must never be presented as "apply now": the
// main action becomes preparing documents and getting an alert.
export function isRegistrationPaused(text: string | null | undefined): boolean {
  if (!text) return false;
  const t = text.toLowerCase();
  return (
    /registration (?:is )?(?:not yet open|paused|has not opened)/.test(t) ||
    /applications? (?:are |is )?paused/.test(t) ||
    /applicant registration is not yet open/.test(t)
  );
}
