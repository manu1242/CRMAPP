import { create } from 'zustand';
import { MyPermissionsData, Permission } from '../models/Permission';
import { PermissionService } from '../services/PermissionService';

export const MODULE_ALIASES: Record<string, string[]> = {
  'Leads & Properties': [
    'Leads',
    'Properties',
    'SalesPipelines',
    'Tasks',
    'WebhookLeads',
    'Lead Management',
    'Property Management',
    'Leads & Props',
    'leads-properties',
  ],
  'Sales': ['Quotations', 'Bookings', 'Invoices', 'Payments', 'Sales', 'sales'],
  'Finance': ['Revenue', 'Expenses', 'Profit', 'Finance', 'finance'],
  'Team Management': [
    'Team Management',
    'Agents',
    'Agent',
    'PartnerTracking',
    'Employees',
    'Channel Partner',
    'Team Mgmt',
    'team-management',
  ],
  'User Management': [
    'Users',
    'User Management',
    'ManageUsers',
    'RolesManagement',
    'User Mgmt',
    'user-management',
  ],
  'Attendance': ['Attendance', 'attendance', 'AgentAttendance', 'My Attendance'],
  'Payouts': [
    'Payouts',
    'AgentPayout',
    'ChannelPartnerPayout',
    'PartnerCommission',
    'payouts',
  ],
  'Dashboard': ['Dashboard', 'dashboard'],
  'Settings': ['Settings', 'settings', 'Profile', 'EmailSettings', 'SystemSettings'],
  'Subscriptions': [
    'Subscriptions',
    'subscriptions',
    'SaasSubscription',
    'Subscription',
    'RazorpayTransactions',
    'PartnerTransactions',
    'Plans',
  ],
  'Financial Settings': [
    'Financial',
    'FinancialSettings',
    'Payment & Banking',
    'financial-settings',
    'bankaccountconfig',
    'paymentconfig',
  ],
  'Testimonials': ['Testimonials', 'testimonials', 'testimonial'],
  'Chatbot': ['Chatbot', 'chatbot', 'chatbot-dashboard'],
};

export const ROUTE_MAP: Record<string, { module: string; controller: string; defaultAction?: string }> = {
  // Dashboard
  '/admin/dashboard': { module: 'Dashboard', controller: 'Home' },
  '/admin/PartnerDashboard': { module: 'Dashboard', controller: 'Home' },

  // Leads & Properties
  '/admin/leads': { module: 'Leads & Properties', controller: 'Leads' },
  '/admin/leads/AddLead': { module: 'Leads & Properties', controller: 'Leads', defaultAction: 'Create' },
  '/admin/sales': { module: 'Leads & Properties', controller: 'SalesPipelines' },
  '/admin/Tasks': { module: 'Leads & Properties', controller: 'Tasks' },
  '/admin/unassigned': { module: 'Leads & Properties', controller: 'WebhookLeads' },
  '/admin/leads/LeadIntegrations': { module: 'Leads & Properties', controller: 'LeadIntegrations' },
  '/admin/properties': { module: 'Leads & Properties', controller: 'Properties' },
  '/admin/properties/add-property': { module: 'Leads & Properties', controller: 'Properties', defaultAction: 'Create' },

  // Sales
  '/admin/SalesUnit/quotation': { module: 'Sales', controller: 'Quotations' },
  '/admin/SalesUnit/bookings': { module: 'Sales', controller: 'Bookings' },
  '/admin/SalesUnit/invoice': { module: 'Sales', controller: 'Invoices' },
  '/admin/SalesUnit/payments': { module: 'Sales', controller: 'Payments' },

  // Finance
  '/admin/finance/expenses': { module: 'Finance', controller: 'Expenses' },
  '/admin/finance/revenue': { module: 'Finance', controller: 'Revenue' },
  '/admin/finance/profit': { module: 'Finance', controller: 'Profit' },

  // Team Management
  '/admin/teammanagement/Agent': { module: 'Team Management', controller: 'Agent' },
  '/admin/teammanagement/AgentLeadTracking': { module: 'Team Management', controller: 'Leads' },
  '/admin/teammanagement/Employees': { module: 'Team Management', controller: 'ManageUsers' },
  '/admin/teammanagement/channelpartner/channel': { module: 'Team Management', controller: 'ManageUsers' },

  // Attendance
  '/admin/attendance/AgentAttendance': { module: 'Attendance', controller: 'Attendance' },

  // Payouts
  '/admin/payouts/AgentPayout': { module: 'Payouts', controller: 'AgentPayout' },
  '/admin/payouts/PartnerPayout': { module: 'Payouts', controller: 'PartnerCommission' },

  // User Management
  '/admin/users': { module: 'User Management', controller: 'ManageUsers' },
  '/admin/usemanagement/ManageUsers': { module: 'User Management', controller: 'ManageUsers' },
  '/admin/usemanagement/RolesManagement': { module: 'User Management', controller: 'ManageUsers' },
  '/admin/usemanagement/CreateUser': { module: 'User Management', controller: 'ManageUsers', defaultAction: 'Create' },
  '/admin/usemanagement/EditUser': { module: 'User Management', controller: 'ManageUsers', defaultAction: 'Edit' },
  '/admin/usemanagement/RolePermissions': { module: 'User Management', controller: 'ManageUsers', defaultAction: 'Edit' },

  // Settings
  '/admin/settings': { module: 'Settings', controller: 'Settings' },
  '/admin/settings/profile/Profile': { module: 'Settings', controller: 'Profile' },
  '/admin/settings/systemsettings/setting': { module: 'Settings', controller: 'Settings' },
  '/admin/settings/company': { module: 'Settings', controller: 'Settings' },
  '/admin/settings/emailconfig/EmailConfig': { module: 'Settings', controller: 'EmailSettings' },

  // Subscriptions
  '/admin/subscriptions/plans/Plans': { module: 'Subscriptions', controller: 'Subscription' },
  '/admin/subscriptions/partnersubscriptions/PartnerSubscriptions': { module: 'Subscriptions', controller: 'Subscription' },
  '/admin/subscriptions/razaorpay/RazorpayTransactions': { module: 'Subscriptions', controller: 'RazorpayTransactions' },
  '/admin/subscriptions/pendingrefunds/PendingRefunds': { module: 'Subscriptions', controller: 'Subscription' },
  '/admin/subscriptions/crmplans/MyCrmPlan': { module: 'Subscriptions', controller: 'SaasSubscription' },
  '/admin/subscriptions/crmtransactions/CrmTransactions': { module: 'Subscriptions', controller: 'SaasSubscription' },

  // Financial Settings
  '/admin/paymentconfig': { module: 'Financial Settings', controller: 'Financial' },
  '/admin/bankaccountconfig': { module: 'Financial Settings', controller: 'Financial' },

  // Marketing & AI
  '/admin/testimonial': { module: 'Testimonials', controller: 'Settings' },
  '/admin/chatbot': { module: 'Chatbot', controller: 'Chatbot' },
};

/**
 * Mobile route → the web sidebar's canViewPage("Controller", "Action") key(s) for the same link
 * (Views/Shared/_Layout.cshtml). A route is shown when ANY of its keys is granted. The server computes
 * the keys with the web's PermissionService (`menuAccess`), so a change in the web's Role Management
 * shows/hides the same links in the app.
 */
const DASHBOARD_KEYS = ['Home/Index', 'Home/SalesOverview', 'PartnerTracking/Index', 'Home/TeamDashboard', 'MilestoneTracking/Index'];

export const ACTIVITY_MONITOR_ROUTE = '/admin/attendance/ActivityMonitor';

export const WEB_MENU_ACCESS: Record<string, string[]> = {
  // Dashboard
  '/admin/dashboard': DASHBOARD_KEYS,
  '/admin/dashboard?tab=admin': ['Home/Index'],
  '/admin/dashboard?tab=sales': ['Home/SalesOverview'],
  '/admin/PartnerDashboard': ['Home/SalesOverview'], // web: Partner's "Partner Dashboard" = Home/SalesOverview
  '/admin/dashboard?tab=team': ['Home/TeamDashboard'],
  '/admin/dashboard?tab=tracking': ['PartnerTracking/Index'],
  '/admin/dashboard?tab=milestone': ['MilestoneTracking/Index'],

  // Reports — the home grid is shown when ANY report link is (web: the Reports dropdown condition)
  '/admin/reports': [
    'Reports/LeadSource',
    'Reports/AgentPerformance',
    'Reports/Analytics',
    'Reports/ResponseFollowUp',
    'Reports/BookingsRevenue',
    'Reports/LeadActivity',
    'Reports/CustomBuilder',
    'Reports/LeadResponseOfficeHours',
  ],
  '/admin/reports/lead-source': ['Reports/LeadSource'],
  '/admin/reports/analytics': ['Reports/Analytics'],
  '/admin/reports/agent-performance': ['Reports/AgentPerformance'],
  '/admin/reports/response-followup': ['Reports/ResponseFollowUp'],
  '/admin/reports/bookings-revenue': ['Reports/BookingsRevenue'],
  '/admin/reports/lead-activity': ['Reports/LeadActivity'],
  '/admin/reports/custom-builder': ['Reports/CustomBuilder'],
  '/admin/reports/lead-office-hours': ['Reports/LeadResponseOfficeHours'],

  // Leads & Properties
  '/admin/leads': ['Leads/Index'],
  '/admin/sales': ['SalesPipelines/Index'],
  '/admin/Tasks': ['Tasks/Index'],
  '/admin/unassigned': ['WebhookLeads/Index'],
  '/admin/leads/LeadIntegrations': ['Integrations/LeadIntegrations'],
  '/admin/properties': ['Properties/Index'],

  // Sales
  '/admin/SalesUnit/quotation': ['Quotations/Index'],
  '/admin/SalesUnit/bookings': ['Bookings/Index'],
  '/admin/SalesUnit/invoice': ['Invoices/Index'],
  '/admin/SalesUnit/payments': ['Payments/Index'],

  // Finance
  '/admin/finance/expenses': ['Expenses/Index'],
  '/admin/finance/revenue': ['Revenue/Index'],
  '/admin/finance/profit': ['Profit/Index'],

  // Team Management
  '/admin/teammanagement/Agent': ['Agent/Index'],
  '/admin/teammanagement/AgentDetails': ['Agent/Index'],
  '/admin/teammanagement/CreateAgent': ['Agent/Index'],
  '/admin/teammanagement/AgentLeadTracking': ['Leads/AgentTracking'],
  '/admin/teammanagement/Employees': ['ManageUsers/Employees'],
  '/admin/teammanagement/channelpartner': ['ManageUsers/PartnerApproval'],

  // Attendance — web: "My Attendance" (Calendar) / "Agent Attendance" (AgentList)
  '/admin/attendance/AgentCalender': ['Attendance/Calendar'],
  '/admin/attendance/AgentAttendance': ['Attendance/AgentList'],

  // Payouts
  '/admin/payouts/AgentPayout': ['AgentPayout/Index'],
  '/admin/payouts/PartnerPayout': ['ChannelPartnerPayout/Index', 'PartnerCommission/Index'],

  // User Management
  '/admin/users': ['ManageUsers/Index'],
  '/admin/usemanagement/ManageUsers': ['ManageUsers/Index'],
  '/admin/usemanagement/CreateUser': ['ManageUsers/Index'],
  '/admin/usemanagement/EditUser': ['ManageUsers/Index'],
  '/admin/usemanagement/RolesManagement': ['ManageUsers/Roles'],
  '/admin/usemanagement/RolePermissions': ['ManageUsers/Roles'],

  // Settings
  '/admin/settings/profile': ['Profile/Index'],
  '/admin/settings/company': ['Settings/Index'],
  '/admin/settings/systemsettings': ['Settings/Index'],
  '/admin/settings/emailconfig': ['EmailSettings/Index'],

  // Subscriptions (web shows the whole group on Subscription/Plans)
  '/admin/subscriptions': ['Subscription/Plans'],

  // Payment & Banking
  '/admin/paymentconfig': ['Financial/PaymentGateways'],
  '/admin/bankaccountconfig': ['Financial/BankAccounts'],

  // Marketing & AI
  '/admin/testimonial': ['Settings/Testimonials'],
  '/admin/chatbot': ['ChatbotDashboard/Index'],
};

/** Web keys for a route: exact match (incl. ?tab=…), else the longest parent route (e.g. /admin/leads/12 → /admin/leads). */
export function resolveWebMenuKeys(route: string): string[] | null {
  if (!route) return null;
  if (WEB_MENU_ACCESS[route]) return WEB_MENU_ACCESS[route];
  const clean = route.split('?')[0].replace(/\/+$/, '');
  if (WEB_MENU_ACCESS[clean]) return WEB_MENU_ACCESS[clean];
  const lower = clean.toLowerCase();
  let best: string | null = null;
  for (const key of Object.keys(WEB_MENU_ACCESS)) {
    if (key.includes('?')) continue;
    const k = key.toLowerCase();
    if ((lower === k || lower.startsWith(`${k}/`)) && (!best || key.length > best.length)) best = key;
  }
  return best ? WEB_MENU_ACCESS[best] : null;
}

/** Is one web sidebar key ("Controller/Action") granted? Uses `menuAccess`, else the page's View permission. */
export function isWebMenuKeyGranted(data: MyPermissionsData, key: string): boolean {
  const lowerKey = key.toLowerCase();
  if (data.menuAccess) {
    const k = Object.keys(data.menuAccess).find((x) => x.toLowerCase() === lowerKey);
    return k ? Boolean(data.menuAccess[k]) : false;
  }
  // Older server without menuAccess: fall back to the page's View permission
  const pages = data.pagePermissions || {};
  const pageKey = Object.keys(pages).find((x) => x.toLowerCase() === lowerKey);
  if (!pageKey) return false;
  const viewKey = Object.keys(pages[pageKey] || {}).find((p) => p.toLowerCase() === 'view');
  return viewKey ? Boolean(pages[pageKey][viewKey]) : false;
}

/** pagePermissions[key][action] (case-insensitive). */
function pageGrant(data: MyPermissionsData, key: string, action: string): boolean {
  const pages = data.pagePermissions || {};
  const pageKey = Object.keys(pages).find((x) => x.toLowerCase() === key.toLowerCase());
  if (!pageKey) return false;
  const perms = pages[pageKey] || {};
  const actionKey = Object.keys(perms).find((p) => p.toLowerCase() === action.toLowerCase());
  return actionKey ? Boolean(perms[actionKey]) : false;
}

/** Web page keys ("Controller/Action") a button check refers to. */
function permissionKeysFor(data: MyPermissionsData, moduleOrKey: string): string[] {
  const key = (moduleOrKey || '').trim();
  if (!key) return [];
  if (key.startsWith('/')) return resolveWebMenuKeys(key) ?? [];
  if (key.includes('/')) return [key];
  // Controller name → its main page (Controller/Index), else every page of that controller
  const lower = key.toLowerCase();
  const all = Object.keys(data.pagePermissions || {}).filter((k) => k.includes('/'));
  const index = all.find((k) => k.toLowerCase() === `${lower}/index`);
  if (index) return [index];
  const ofController = all.filter((k) => k.toLowerCase().startsWith(`${lower}/`));
  if (ofController.length) return ofController;
  // Module names used by older screens ('Leads & Properties', 'Sales', …) → no page-level answer
  return [];
}

export type ActionType = 'View' | 'ViewAll' | 'Create' | 'Edit' | 'Delete' | 'Export' | 'BulkUpload';

interface PermissionState {
  myPermissions: MyPermissionsData | null;
  permissions: Permission[];
  isLoading: boolean;
  isLoaded: boolean;
  error: string | null;

  fetchMyPermissions: (force?: boolean) => Promise<MyPermissionsData | null>;
  /** Replace permissions without toggling isLoading; no-op (no re-render) when unchanged. Returns true if changed. */
  applyPermissions: (data: MyPermissionsData) => boolean;
  fetchPermissions: (roleName: string) => Promise<void>;
  hasModuleAccess: (moduleNameOrId: string) => boolean;
  hasScreenAccess: (routeOrKey: string) => boolean;
  /**
   * Web sidebar parity: is this mobile route's link shown on the web for the user's role?
   * Admin/SuperAdmin → true. Before permissions load → false (never show links optimistically).
   * Routes with no web counterpart (e.g. /profile) → true.
   */
  canSeeRoute: (route: string) => boolean;
  can: (action: ActionType, moduleOrKey: string) => boolean;
  canView: (moduleOrKey: string) => boolean;
  canCreate: (moduleOrKey: string) => boolean;
  canEdit: (moduleOrKey: string) => boolean;
  canDelete: (moduleOrKey: string) => boolean;
  canExport: (moduleOrKey: string) => boolean;
  resetPermissions: () => void;
}

export const usePermissionStore = create<PermissionState>((set, get) => ({
  myPermissions: null,
  permissions: [],
  isLoading: false,
  isLoaded: false,
  error: null,

  fetchMyPermissions: async (force = false) => {
    const state = get();
    if (state.myPermissions && state.isLoaded && !force) {
      return state.myPermissions;
    }

    set({ isLoading: true, error: null });
    try {
      const data = await PermissionService.getMyPermissions();
      set({ myPermissions: data, isLoaded: true, isLoading: false });
      return data;
    } catch (err: any) {
      set({ error: err.message || 'Failed to fetch user permissions', isLoading: false });
      return null;
    }
  },

  applyPermissions: (data: MyPermissionsData) => {
    const current = get().myPermissions;
    if (current && JSON.stringify(current) === JSON.stringify(data)) return false;
    set({ myPermissions: data, isLoaded: true, error: null });
    return true;
  },

  fetchPermissions: async (roleName: string) => {
    set({ isLoading: true, error: null });
    try {
      const permissions = await PermissionService.getRolePermissions(roleName);
      set({ permissions, isLoading: false });
    } catch (err: any) {
      set({ error: err.message || 'Failed to fetch permissions', isLoading: false });
    }
  },

  hasModuleAccess: (moduleNameOrId: string) => {
    const { myPermissions } = get();
    if (!myPermissions) return true; // optimistic default during hydration

    // SuperAdmin and Admin have unrestricted module access
    if (myPermissions.isSuperAdmin || myPermissions.isAdmin) {
      return true;
    }

    const target = moduleNameOrId.trim().toLowerCase();

    // Find the canonical module name
    let matchedCanonical: string | null = null;
    for (const [canonical, aliases] of Object.entries(MODULE_ALIASES)) {
      if (
        canonical.toLowerCase() === target ||
        aliases.some((a) => a.toLowerCase() === target)
      ) {
        matchedCanonical = canonical;
        break;
      }
    }

    const checkList = matchedCanonical
      ? [matchedCanonical, ...(MODULE_ALIASES[matchedCanonical] || [])]
      : [target];

    return myPermissions.allowedModules.some((allowed) => {
      const aLower = allowed.trim().toLowerCase();
      return checkList.some((c) => c.toLowerCase() === aLower);
    });
  },

  // Same rule as the menu: the web's per-page View permission (no hard-coded per-role route lists)
  hasScreenAccess: (routeOrKey: string) => get().canSeeRoute(routeOrKey),

  canSeeRoute: (route: string) => {
    const { myPermissions } = get();
    if (!myPermissions) return false;
    // The web decides this link with its own rule (Attendance Management), sent as a separate flag
    if (route.split('?')[0] === ACTIVITY_MONITOR_ROUTE) return Boolean(myPermissions.canViewActivityMonitor);
    const keys = resolveWebMenuKeys(route);
    if (!keys) return true;
    // The server's menuAccess is the web sidebar's own answer for this role — including Admin, where the
    // web still applies plan conditions (e.g. Lead Integrations needs the plan's custom API access).
    if (myPermissions.menuAccess) return keys.some((key) => isWebMenuKeyGranted(myPermissions, key));
    // No menuAccess (old/cached data): never guess from page data — older servers marked every page as
    // viewable for Agents/Partners, which showed links the API then refused (403). Admin only.
    return Boolean(myPermissions.isSuperAdmin || myPermissions.isAdmin);
  },

  /**
   * Web parity for buttons: may this role do `action` (View/Create/Edit/Delete/Export/BulkUpload) on a page?
   * `moduleOrKey` can be a controller name ('Leads', 'Expenses'), a web page key ('Leads/Details') or an app
   * route ('/admin/finance/expenses'). Answers come from the server's pagePermissions, which are computed
   * with the web's PermissionService — so a grant/revoke in the web's Role Management applies here.
   */
  can: (action: ActionType, moduleOrKey: string) => {
    const { myPermissions } = get();
    if (!myPermissions) return false;
    if (myPermissions.isSuperAdmin || myPermissions.isAdmin) return true;

    const keys = permissionKeysFor(myPermissions, moduleOrKey);
    if (keys.length === 0) return false;
    if (action === 'View') {
      return keys.some((k) => isWebMenuKeyGranted(myPermissions, k) || pageGrant(myPermissions, k, 'View'));
    }
    return keys.some((k) => pageGrant(myPermissions, k, action));
  },

  canView: (key: string) => get().can('View', key),
  canCreate: (key: string) => get().can('Create', key),
  canEdit: (key: string) => get().can('Edit', key),
  canDelete: (key: string) => get().can('Delete', key),
  canExport: (key: string) => get().can('Export', key),

  resetPermissions: () => {
    set({ myPermissions: null, permissions: [], isLoaded: false, error: null });
  },
}));
