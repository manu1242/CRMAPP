/** Web shows the full name when known ("-" means unknown) and falls back to the username. */
export function displayName(fullName?: string | null, username?: string | null): string {
  const f = (fullName ?? '').trim();
  return f && f !== '-' ? f : (username ?? '').trim();
}

/** True when a full name is shown, so the username is worth showing as a second line. */
export const hasFullName = (fullName?: string | null) => {
  const f = (fullName ?? '').trim();
  return !!f && f !== '-';
};
