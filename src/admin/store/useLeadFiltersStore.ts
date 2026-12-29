import { create } from 'zustand';
import type { LeadOwnership, LeadQuickFilter } from '../utils/leadListParams';

export type { LeadOwnership, LeadQuickFilter };

/** Web "Added" filter: any time, today, last N days, last N months, or a custom from/to range. */
export type LeadDatePreset = 'all' | 'today' | '15' | '30' | '45' | '90' | '3months' | '6months' | '12months' | 'custom';
export type LeadSortOption = 'newest' | 'oldest';

/** Agent filter: null = all agents, id 0 = unassigned leads only, id > 0 = one agent. */
export interface LeadAssigneeFilter {
  id: number;
  name: string;
}

export interface LeadFilters {
  status: string;
  stage: string;
  datePreset: LeadDatePreset;
  customFrom: string;
  customTo: string;
  assignee: LeadAssigneeFilter | null;
  /** Web "Source" filter (only offered with the Leads ViewSource permission). */
  source: string;
  /** Web project filter pills — tap a lead's interested project to add it, × to remove (several allowed). */
  projects: string[];
  /** Lead registration statuses (several allowed) */
  registrations: string[];
  ownership: LeadOwnership;
  quick: LeadQuickFilter;
  sortOption: LeadSortOption;
}

export const DEFAULT_LEAD_FILTERS: LeadFilters = {
  status: '',
  stage: '',
  datePreset: 'all',
  customFrom: '',
  customTo: '',
  assignee: null,
  source: '',
  projects: [],
  registrations: [],
  ownership: '',
  quick: '',
  sortOption: 'newest',
};

export const UNASSIGNED_FILTER: LeadAssigneeFilter = { id: 0, name: 'Unassigned' };

interface LeadFiltersState {
  filters: LeadFilters;
  search: string;
  page: number;
  /** Change some filters; always goes back to page 1. */
  setFilters: (patch: Partial<LeadFilters>) => void;
  setSearch: (search: string) => void;
  setPage: (page: number) => void;
  reset: () => void;
}

/**
 * Applied filters of the Leads list. Kept outside the screen so they survive opening a lead
 * and coming back (or switching tabs).
 */
export const useLeadFiltersStore = create<LeadFiltersState>((set) => ({
  filters: DEFAULT_LEAD_FILTERS,
  search: '',
  page: 1,
  setFilters: (patch) => set((s) => ({ filters: { ...s.filters, ...patch }, page: 1 })),
  setSearch: (search) => set({ search, page: 1 }),
  setPage: (page) => set({ page: Math.max(1, page) }),
  reset: () => set({ filters: DEFAULT_LEAD_FILTERS, search: '', page: 1 }),
}));
