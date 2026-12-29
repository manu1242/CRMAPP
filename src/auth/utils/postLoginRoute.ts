/**
 * Where a signed-in user lands — same rule as the web AccountController.RedirectAfterLoginAsync:
 *   - Admin                                   → Dashboard
 *   - Partner / Channel Partner               → Leads
 *   - every other staff role (Agent, Sales,
 *     Manager and other custom roles)         → Reports → My Targets (Reports/Analytics?tab=agent-login-portal)
 *   - SuperAdmin (platform)                   → SuperAdmin dashboard
 * A user without a role yet (multi-workspace login) picks a workspace first.
 */
export function postLoginRoute(user: { role?: string | null; tenantId?: number | null } | null | undefined): string {
  const role = (user?.role ?? '').trim().toLowerCase();
  if (role === 'superadmin' || role === 'super admin') return '/superadmin/dashboard';
  if (role === 'admin') return '/admin/dashboard';
  if (role === 'partner' || role === 'channel partner' || role === 'channelpartner') return '/admin/leads';
  if (role) return '/admin/reports/analytics';
  return user?.tenantId && user.tenantId > 0 ? '/admin/dashboard' : '/select-workspace';
}
