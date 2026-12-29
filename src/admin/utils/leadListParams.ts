import type { LeadQueryParams } from '../models/LeadTypes';

/** KPI card / quick filter of the Leads list. */
export type LeadQuickFilter = '' | 'new' | 'converted' | 'sitevisits' | 'duplicates';
/** Web "Ownership" filter: whose leads. */
export type LeadOwnership = '' | 'self' | 'other' | 'unassigned';

/** The list endpoint reads each quick filter from its own parameter. */
export function quickFilterParams(quick: LeadQuickFilter): Pick<LeadQueryParams, 'quick' | 'kpiFilter' | 'quickFilter'> {
  if (quick === 'new' || quick === 'converted') return { quick };
  if (quick === 'sitevisits') return { kpiFilter: 'sitevisits' };
  if (quick === 'duplicates') return { quickFilter: 'duplicates' };
  return {};
}

/**
 * Filters the server's export does not know (nor does the web's). Exporting "this view" with one of them
 * active would quietly put more leads in the file than are on screen.
 */
export function filtersMissingFromExport(filters: { quick: LeadQuickFilter; ownership: LeadOwnership; registrations: string[] }): string[] {
  const missing: string[] = [];
  if (filters.quick === 'sitevisits') missing.push('Site visits done');
  if (filters.quick === 'duplicates') missing.push('Duplicates');
  if (filters.ownership) missing.push('Ownership');
  if (filters.registrations.length) missing.push('Registration');
  return missing;
}
