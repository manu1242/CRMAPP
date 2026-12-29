import { apiClient } from '../../api/apiClient';
import { API_ENDPOINTS } from '../../api/endpoints';

/** One web GlobalSearch result (CRM_Mahi SearchController.SearchResult). */
export interface SearchResult {
  id: number;
  title: string;
  subtitle: string | null;
  type: string;
  icon: string | null;
  /** Web URL of the result — used to work out which app screen opens it. */
  url: string;
}

interface Envelope<T> {
  success: boolean;
  message: string;
  data: T;
}

export const SearchService = {
  search: (q: string, signal?: AbortSignal) =>
    apiClient.get<Envelope<{ results?: SearchResult[]; message?: string }>>(API_ENDPOINTS.SEARCH.GLOBAL, { q }, { signal }),
  recent: () => apiClient.get<Envelope<{ searches?: string[] }>>(API_ENDPOINTS.SEARCH.RECENT),
  saveRecent: (searchTerm: string) => apiClient.post<Envelope<unknown>>(API_ENDPOINTS.SEARCH.RECENT, { searchTerm }),
  removeRecent: (term: string) =>
    apiClient.delete<Envelope<unknown>>(`${API_ENDPOINTS.SEARCH.RECENT}?term=${encodeURIComponent(term)}`),
};

/** Web page URLs (SearchController "Page" results) → app routes. Pages the app doesn't have are left out. */
const PAGE_ROUTES: Record<string, string> = {
  '/home': '/admin/dashboard',
  '/home/salesoverview': '/admin/dashboard?tab=sales',
  '/home/teamdashboard': '/admin/dashboard?tab=team',
  '/milestonetracking': '/admin/dashboard?tab=milestone',
  '/leads': '/admin/leads',
  '/salespipelines': '/admin/sales',
  '/tasks': '/admin/Tasks',
  '/unassignedleads': '/admin/unassigned',
  '/properties': '/admin/properties',
  '/quotations': '/admin/SalesUnit/quotation',
  '/bookings': '/admin/SalesUnit/bookings',
  '/invoices': '/admin/SalesUnit/invoice',
  '/payments': '/admin/SalesUnit/payments',
  '/expenses': '/admin/finance/expenses',
  '/revenue': '/admin/finance/revenue',
  '/profit': '/admin/finance/profit',
  '/agent/list': '/admin/teammanagement/Agent',
  '/manageusers/partnerapproval': '/admin/teammanagement/channelpartner/channel',
  '/manageusers/employees': '/admin/teammanagement/Employees',
  '/attendance/calendar': '/admin/attendance/AgentCalender',
  '/attendance/agentlist': '/admin/attendance/AgentAttendance',
  '/agentpayout': '/admin/payouts/AgentPayout',
  '/partnercommission': '/admin/payouts/PartnerPayout',
  '/manageusers': '/admin/usemanagement/ManageUsers',
  '/profile': '/admin/settings/profile/Profile',
  '/settings': '/admin/settings/company',
  '/settings/branding': '/admin/settings/company/branding',
  '/emailsettings': '/admin/settings/emailconfig/EmailConfig',
  '/subscription/plans': '/admin/subscriptions/crmplans',
  '/subscription/myplan': '/admin/subscriptions/crmplans',
  '/razorpaytransactions': '/admin/subscriptions/crmtransactions',
  '/subscription/pendingrefunds': '/admin/subscriptions/pendingrefunds',
  '/financial/paymentgateways': '/admin/paymentconfig',
  '/financial/bankaccounts': '/admin/bankaccountconfig',
  '/integrations/leadintegrations': '/admin/leads/LeadIntegrations',
};

/**
 * Which app screen opens a search result. The web result's URL tells the record kind (a "Document" result
 * points at its lead / property / booking / employee / partner); the result's id is the record id.
 * Returns null when the app has no screen for it.
 */
export function resultRoute(result: SearchResult): string | null {
  const url = (result.url || '').toLowerCase();
  const id = result.id;
  if (url.startsWith('/leaddetails/')) return `/admin/leads/${id}`;
  if (url.startsWith('/properties/details/')) return `/admin/properties/propertydetails?id=${id}`;
  if (url.startsWith('/agent/details/')) return `/admin/teammanagement/AgentDetails?id=${id}`;
  if (url.startsWith('/bookings/details/')) return `/admin/SalesUnit/bookings/${id}`;
  if (url.startsWith('/quotationdetails/')) return `/admin/SalesUnit/quotation/${id}`;
  if (url.startsWith('/invoicedetails/')) return `/admin/SalesUnit/invoice/${id}`;
  if (url.startsWith('/partnerdetails/')) return `/admin/teammanagement/channelpartner/PartnerDetails?id=${id}`;
  if (url.startsWith('/payments/receipt/')) return '/admin/SalesUnit/payments';
  if (url.startsWith('/expensedetails/')) return '/admin/finance/expenses';
  if (url.startsWith('/revenuedetails/')) return '/admin/finance/revenue';
  if (url.startsWith('/employeedetails/')) return '/admin/teammanagement/Employees';
  return PAGE_ROUTES[url.replace(/\/+$/, '')] ?? null;
}
