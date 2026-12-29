/**
 * One place that decides which screen a notification opens — used for pushes (foreground, background,
 * cold start) and for the in-app notification lists. No React Native imports, so it can be unit-tested.
 *
 * Reminder notifications carry the FOLLOW-UP id in `relatedEntityId`, not the lead id. The lead id comes from
 * `leadId` (mobile API), else from the link, else the server is asked (`kind: 'resolve'`). A follow-up id is
 * never used as a lead id.
 */
export interface NotificationPayload {
  id?: number | string | null;
  notificationId?: number | string | null;
  title?: string | null;
  message?: string | null;
  type?: string | null;
  link?: string | null;
  screen?: string | null;
  relatedEntityType?: string | null;
  entityType?: string | null;
  relatedEntityId?: number | string | null;
  entityId?: number | string | null;
  leadId?: number | string | null;
  followUpId?: number | string | null;
  bookingId?: number | string | null;
  quotationId?: number | string | null;
  invoiceId?: number | string | null;
}

export type NotificationTarget =
  | { kind: 'route'; route: string; leadId?: number }
  | { kind: 'external'; url: string }
  | { kind: 'resolve'; query: { notificationId?: number; followUpId?: number }; fallback: string }
  | { kind: 'none' };

const SIGNATURE_LENGTH = 10;

/** Firebase data values arrive as strings, and "0" / "" mean "no id". */
export function toId(value: unknown): number | undefined {
  if (value === null || value === undefined) return undefined;
  const text = String(value).trim();
  if (!/^\d{1,10}$/.test(text)) return undefined;
  const n = Number(text);
  return n > 0 && n <= 2147483647 ? n : undefined;
}

/**
 * Lead id inside a web link: "/leaddetails/{hex id + 10-character signature}" or "/Leads/Details/42".
 * The signature is checked by nobody here: the server still decides whether this user may open the lead.
 */
export function leadIdFromLink(link?: string | null): number | undefined {
  if (!link) return undefined;
  const path = link.split(/[?#]/)[0].replace(/\/+$/, '');
  const match = path.match(/\/(?:leaddetails|leads\/details)\/([^/]+)$/i);
  if (!match) return undefined;
  const token = match[1];
  if (token.length > SIGNATURE_LENGTH && /^[0-9a-f]+$/i.test(token)) {
    return toId(parseInt(token.slice(0, -SIGNATURE_LENGTH), 16));
  }
  return toId(token);
}

type Category =
  | 'followup' | 'publicLead' | 'unassigned' | 'integration' | 'lead' | 'booking' | 'quotation' | 'invoice'
  | 'payment' | 'property' | 'task' | 'attendance' | 'target' | 'agentTracking' | 'partnerPayout' | 'agentPayout'
  | 'partner' | 'agent' | 'subscription' | 'user' | 'tenant' | 'inquiry';

/** Order matters: the more specific word first ("PartnerPayout" is a payout, "AgentPerformanceTarget" a target). */
const CATEGORY_WORDS: [RegExp, Category][] = [
  [/public\s?lead/, 'publicLead'],
  [/unassigned/, 'unassigned'],
  [/integration/, 'integration'],
  [/follow[\s-]?up|followup|overdue|sitevisit|site visit|^reminder/, 'followup'],
  [/lead/, 'lead'],
  [/booking/, 'booking'],
  [/quotation/, 'quotation'],
  [/invoice/, 'invoice'],
  [/payment/, 'payment'],
  [/partner\s?payout/, 'partnerPayout'],
  [/payout/, 'agentPayout'],
  [/performance\s?target/, 'target'],
  [/propert/, 'property'],
  [/task/, 'task'],
  [/attendance/, 'attendance'],
  [/agent.*tracking/, 'agentTracking'],
  [/partner|channel/, 'partner'],
  [/agent/, 'agent'],
  [/subscri|\bplan\b|myplan|usagelimit/, 'subscription'],
  [/tenant/, 'tenant'],
  [/inquir/, 'inquiry'],
  [/user|role/, 'user'],
];

function classify(value?: string | null): Category | undefined {
  const text = (value || '').trim().toLowerCase();
  if (!text) return undefined;
  return CATEGORY_WORDS.find(([words]) => words.test(text))?.[1];
}

/** Numeric id at the end of a web link ("/Bookings/Details/42", "?id=42"). */
function idFromLink(link: string): number | undefined {
  const match = link.match(/\/details\/(\d+)(?:[/?#]|$)/i) || link.match(/\/(\d+)(?:[/?#]|$)/) || link.match(/[?&]id=(\d+)/i);
  return match ? toId(match[1]) : undefined;
}

const withId = (id: number | undefined, detail: (id: number) => string, list: string) => (id ? detail(id) : list);

export function resolveNotificationTarget(
  item?: NotificationPayload | null,
  options: { isSuperAdmin?: boolean } = {}
): NotificationTarget {
  if (!item) return { kind: 'none' };
  const link = (item.link || '').trim();
  if (/^https?:\/\//i.test(link)) return { kind: 'external', url: link };

  const screen = (item.screen || '').trim();
  if (/^\/(admin|superadmin)\//.test(screen)) return { kind: 'route', route: screen };

  const entityType = item.relatedEntityType || item.entityType;
  const entityId = toId(item.relatedEntityId) ?? toId(item.entityId);
  const notificationId = toId(item.notificationId) ?? toId(item.id);

  const fromEntity = classify(entityType);
  const linkIsLead = /^\/(?:leaddetails|leads\/details)\//i.test(link);
  const fromType = classify(item.type);
  const linkPath = link === '#' ? '' : link;
  const fromLink = linkIsLead ? 'lead' : classify(linkPath);
  const known = fromEntity ?? (fromType === 'followup' ? fromType : undefined) ?? fromLink ?? fromType;
  const category = known ?? classify(`${item.title || ''} ${item.message || ''}`);

  // An id is only trusted when we know which kind of record it belongs to
  const recordId = (fromEntity && fromEntity === category ? entityId : undefined)
    ?? (fromLink === category ? idFromLink(linkPath) : undefined)
    ?? (known && known === category && !entityType ? entityId : undefined);

  const leadRoute = (id: number): NotificationTarget => ({ kind: 'route', route: `/admin/leads/${id}`, leadId: id });
  const route = (path: string): NotificationTarget => ({ kind: 'route', route: path });

  if (options.isSuperAdmin || category === 'publicLead' || category === 'tenant' || category === 'inquiry') {
    if (category === 'publicLead') return route(withId(recordId, (id) => `/superadmin/public-leads/${id}`, '/superadmin/public-leads'));
    if (category === 'tenant') return route(withId(recordId, (id) => `/superadmin/tenants/${id}`, '/superadmin/tenants'));
    if (category === 'inquiry') return route('/superadmin/inquiries');
    if (category === 'subscription') return route('/superadmin/subscriptions');
    if (category === 'property') return route('/superadmin/pending-properties');
    if (link.startsWith('/superadmin/')) return route(link);
    return { kind: 'none' };
  }

  const leadId = toId(item.leadId)
    ?? leadIdFromLink(link)
    ?? (fromEntity === 'lead' ? entityId : undefined);

  switch (category) {
    case 'unassigned':
      return route('/admin/unassigned');
    case 'integration':
      return route('/admin/leads/LeadIntegrations');
    case 'followup':
    case 'lead': {
      if (leadId) return leadRoute(leadId);
      const followUpId = toId(item.followUpId) ?? (fromEntity === 'followup' ? entityId : undefined);
      const fallback = category === 'followup' ? '/admin/Tasks' : '/admin/leads';
      // Lead unknown on the phone (older payloads): the server looks it up from the notification itself
      if (known && (notificationId || followUpId)) {
        return { kind: 'resolve', query: { notificationId, followUpId }, fallback };
      }
      return route(fallback);
    }
    case 'booking':
      return route(withId(toId(item.bookingId) ?? recordId, (id) => `/admin/SalesUnit/bookings/${id}`, '/admin/SalesUnit/bookings'));
    case 'quotation':
      return route(withId(toId(item.quotationId) ?? recordId, (id) => `/admin/SalesUnit/quotation/${id}`, '/admin/SalesUnit/quotation'));
    case 'invoice':
      return route(withId(toId(item.invoiceId) ?? recordId, (id) => `/admin/SalesUnit/invoice/${id}`, '/admin/SalesUnit/invoice'));
    case 'payment':
      return route('/admin/SalesUnit/payments');
    case 'property':
      return route(withId(recordId, (id) => `/admin/properties/propertydetails?id=${id}`, '/admin/properties'));
    case 'task':
      return route('/admin/Tasks');
    case 'attendance':
      return route('/admin/attendance/AgentAttendance');
    case 'target':
      return route('/admin/dashboard');
    case 'agentTracking':
      return route('/admin/teammanagement/AgentLeadTracking');
    case 'agent':
      return route(withId(recordId, (id) => `/admin/teammanagement/AgentDetails?id=${id}`, '/admin/teammanagement/Agent'));
    case 'partner':
      return route(withId(recordId, (id) => `/admin/teammanagement/channelpartner/PartnerDetails?id=${id}`, '/admin/teammanagement/channelpartner/channel'));
    case 'partnerPayout':
      return route('/admin/payouts/PartnerPayout');
    case 'agentPayout':
      return route('/admin/payouts/AgentPayout');
    case 'subscription':
      return route('/admin/subscriptions');
    case 'user':
      return route('/admin/usemanagement/ManageUsers');
    default:
      break;
  }
  if (link.startsWith('/admin/')) return route(link);
  return { kind: 'none' };
}

export type ServerTargetStatus = 'ok' | 'not_found' | 'deleted' | 'no_access' | 'expired' | 'no_destination';

/** What to tell the user when a notification can't be opened. */
export function unavailableMessage(status?: string | null, serverMessage?: string | null): string {
  if (serverMessage) return serverMessage;
  switch (status) {
    case 'deleted':
      return 'This record has been deleted.';
    case 'no_access':
      return 'This lead is no longer assigned to you.';
    case 'expired':
      return 'This notification has expired.';
    case 'no_destination':
      return 'This notification has nothing to open.';
    default:
      return 'This notification is no longer available.';
  }
}
