/**
 * Display name for a user's role, e.g. "admin" → "Admin", "agent" → "Agent",
 * "ChannelPartner" → "Channel Partner". Custom roles from the web's Role Management
 * ("Sales Manager"…) are shown as named there.
 */
const KNOWN: Record<string, string> = {
  superadmin: 'Super Admin',
  admin: 'Admin',
  agent: 'Agent',
  partner: 'Channel Partner',
  channelpartner: 'Channel Partner',
  employee: 'Employee',
};

export function roleLabel(role?: string | null, fallback = 'Admin'): string {
  const raw = (role || '').trim();
  if (!raw) return fallback;
  const known = KNOWN[raw.toLowerCase().replace(/[\s_-]/g, '')];
  if (known) return known;
  // "salesManager" / "sales_manager" → "Sales Manager"
  return raw
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}
