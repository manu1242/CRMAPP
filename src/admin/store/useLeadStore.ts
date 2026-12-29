import { create } from 'zustand';
import { LeadItem, LeadQueryParams, LeadFullDetails } from '../models/LeadTypes';
import { LeadService } from '../services/LeadService';
import { describeLeadError, INVALID_LEAD, LeadLoadError } from '../../utils/leadLoadError';

interface LeadState {
  leads: LeadItem[];
  totalCount: number;
  pageNumber: number;
  pageSize: number;
  totalPages: number;
  isLoading: boolean;
  error: string | null;

  // Selected Lead Details
  selectedLeadDetails: LeadFullDetails | null;
  isLoadingDetails: boolean;
  detailsError: LeadLoadError | null;

  // Filter state
  search: string;
  stage: string;
  status: string;
  executiveId: number | undefined;
  source: string;

  // Actions
  fetchLeads: (overrideParams?: LeadQueryParams) => Promise<void>;
  fetchLeadDetails: (id: number | string) => Promise<void>;
  clearLeadDetails: () => void;
  addLeadNote: (id: number | string, noteText: string) => Promise<boolean>;
  updateLeadNote: (id: number | string, noteId: number | string, noteText: string) => Promise<boolean>;
  deleteLeadNote: (id: number | string, noteId: number | string) => Promise<boolean>;
  /** Resolve to null when saved, else to the message to show. */
  addLeadFollowUp: (id: number | string, payload: any) => Promise<string | null>;
  editLeadFollowUp: (id: number | string, followUpId: number | string, payload: any) => Promise<string | null>;
  deleteLeadFollowUp: (id: number | string, followUpId: number | string) => Promise<boolean>;
  uploadLeadDocument: (id: number | string, formData: FormData) => Promise<boolean>;
  deleteLeadDocument: (id: number | string, uploadId: number | string) => Promise<boolean>;
  scheduleSiteVisit: (id: number | string, data: any) => Promise<boolean>;
  updateInterestStatus: (id: number | string, followUpId: number | string, status: string) => Promise<boolean>;
  updateLeadStatus: (id: number | string, status: string) => Promise<boolean>;
  updateLeadStage: (id: number | string, stage: string, stageReason?: string) => Promise<boolean>;
  setSearch: (search: string) => void;
  setStage: (stage: string) => void;
  setStatus: (status: string) => void;
  setExecutiveId: (executiveId: number | undefined) => void;
  setSource: (source: string) => void;
  setPage: (page: number) => void;
  setPageSize: (pageSize: number) => void;
  resetFilters: () => void;
}

/** Only the newest request may fill the screen: a slow answer for the previous lead must not replace it. */
let detailsRequest = 0;

const saveError = (err: any): string =>
  err?.response?.data?.message ||
  (err?.response ? 'The follow-up could not be saved. Please try again.' : 'Check your internet connection and try again.');

export const useLeadStore = create<LeadState>((set, get) => ({
  leads: [],
  totalCount: 0,
  pageNumber: 1,
  pageSize: 10,
  totalPages: 1,
  isLoading: false,
  error: null,

  selectedLeadDetails: null,
  isLoadingDetails: false,
  detailsError: null,

  search: '',
  stage: '',
  status: '',
  executiveId: undefined,
  source: '',

  fetchLeads: async (overrideParams) => {
    set({ isLoading: true, error: null });
    const { search, pageNumber, pageSize, stage, status, executiveId, source } = get();

    const queryParams: LeadQueryParams = {
      search: overrideParams?.search ?? (search || undefined),
      page: overrideParams?.page ?? pageNumber,
      pageSize: overrideParams?.pageSize ?? pageSize,
      stage: overrideParams?.stage ?? (stage || undefined),
      status: overrideParams?.status ?? (status || undefined),
      executiveId: overrideParams?.executiveId ?? executiveId,
      source: overrideParams?.source ?? (source || undefined),
    };

    try {
      const response = await LeadService.getLeads(queryParams);
      if (response.success && response.data) {
        set({
          leads: response.data.items || [],
          totalCount: response.data.totalCount || 0,
          pageNumber: response.data.pageNumber || 1,
          pageSize: response.data.pageSize || 10,
          totalPages: response.data.totalPages || 1,
          isLoading: false,
        });
      } else {
        set({
          leads: [],
          totalCount: 0,
          isLoading: false,
          error: response.message || 'Failed to fetch leads',
        });
      }
    } catch (err: any) {
      const errMsg = err.response?.data?.message || err.message || 'Error fetching leads';
      set({
        leads: [],
        totalCount: 0,
        isLoading: false,
        error: errMsg,
      });
    }
  },

  fetchLeadDetails: async (id: number | string) => {
    const request = ++detailsRequest;
    const finish = (state: Partial<LeadState>) => {
      if (request === detailsRequest) set({ isLoadingDetails: false, ...state });
    };
    if (!/^[1-9]\d*$/.test(String(id))) {
      finish({ selectedLeadDetails: null, detailsError: INVALID_LEAD });
      return;
    }
    set({ isLoadingDetails: true, detailsError: null, selectedLeadDetails: null });
    try {
      const response = await LeadService.getLeadDetails(id);
      if (response.success && response.data) finish({ selectedLeadDetails: response.data });
      else finish({ detailsError: describeLeadError({ response: { status: 500 } }) });
    } catch (err: any) {
      console.warn('[Leads] Details unavailable:', err?.response?.status ?? err?.code ?? err?.message);
      finish({ detailsError: describeLeadError(err) });
    }
  },

  clearLeadDetails: () => {
    detailsRequest++;
    set({ selectedLeadDetails: null, detailsError: null, isLoadingDetails: false });
  },

  addLeadNote: async (id: number | string, noteText: string): Promise<boolean> => {
    try {
      const response = await LeadService.addNote(id, { noteText });
      if (response.success) {
        await get().fetchLeadDetails(id);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  },

  updateLeadNote: async (id: number | string, noteId: number | string, noteText: string): Promise<boolean> => {
    try {
      const response = await LeadService.updateNote(id, noteId, noteText);
      if (response.success) {
        await get().fetchLeadDetails(id);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  },

  deleteLeadNote: async (id: number | string, noteId: number | string): Promise<boolean> => {
    try {
      const response = await LeadService.deleteNote(id, noteId);
      if (response.success) {
        await get().fetchLeadDetails(id);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  },

  addLeadFollowUp: async (id: number | string, payload: any): Promise<string | null> => {
    try {
      const response = await LeadService.addFollowUp(id, payload);
      if (!response.success) return response.message || saveError({ response: {} });
    } catch (err) {
      return saveError(err);
    }
    await get().fetchLeadDetails(id);
    return null;
  },

  editLeadFollowUp: async (id: number | string, followUpId: number | string, payload: any): Promise<string | null> => {
    try {
      const response = await LeadService.editFollowUp(id, followUpId, payload);
      if (!response.success) return response.message || saveError({ response: {} });
    } catch (err) {
      return saveError(err);
    }
    await get().fetchLeadDetails(id);
    return null;
  },

  deleteLeadFollowUp: async (id: number | string, followUpId: number | string): Promise<boolean> => {
    try {
      const response = await LeadService.deleteFollowUp(id, followUpId);
      if (response.success) {
        await get().fetchLeadDetails(id);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  },

  uploadLeadDocument: async (id: number | string, formData: FormData): Promise<boolean> => {
    try {
      const response = await LeadService.uploadDocument(id, formData);
      if (response.success) {
        await get().fetchLeadDetails(id);
        return true;
      }
      return false;
    } catch (err: any) {
      console.error('useLeadStore.uploadLeadDocument error:', err?.response?.data || err?.message || err);
      return false;
    }
  },

  deleteLeadDocument: async (id: number | string, uploadId: number | string): Promise<boolean> => {
    try {
      const response = await LeadService.deleteDocument(id, uploadId);
      if (response.success) {
        await get().fetchLeadDetails(id);
        return true;
      }
      return false;
    } catch (err: any) {
      console.error('useLeadStore.deleteLeadDocument error:', err?.response?.data || err?.message || err);
      return false;
    }
  },

  scheduleSiteVisit: async (id: number | string, data: any): Promise<boolean> => {
    try {
      const response = await LeadService.scheduleSiteVisit(id, data);
      if (response.success) {
        await get().fetchLeadDetails(id);
        return true;
      }
      return false;
    } catch (err: any) {
      console.error('useLeadStore.scheduleSiteVisit error:', err?.response?.data || err?.message || err);
      return false;
    }
  },

  updateInterestStatus: async (id: number | string, followUpId: number | string, interestStatus: string): Promise<boolean> => {
    try {
      const response = await LeadService.updateInterestStatus(id, followUpId, interestStatus);
      if (response.success) {
        await get().fetchLeadDetails(id);
        return true;
      }
      return false;
    } catch (err: any) {
      console.error('useLeadStore.updateInterestStatus error:', err?.response?.data || err?.message || err);
      return false;
    }
  },

  updateLeadStatus: async (id: number | string, status: string): Promise<boolean> => {
    try {
      const response = await LeadService.updateStatus(id, status);
      if (response.success) {
        await get().fetchLeadDetails(id);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  },

  updateLeadStage: async (id: number | string, stage: string, stageReason?: string): Promise<boolean> => {
    try {
      const response = await LeadService.updateLeadStage(id, stage, stageReason);
      if (response && response.success !== false) {
        await get().fetchLeadDetails(id);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  },

  setSearch: (search) => {
    set({ search, pageNumber: 1 });
  },

  setStage: (stage) => {
    set({ stage, pageNumber: 1 });
  },

  setStatus: (status) => {
    set({ status, pageNumber: 1 });
  },

  setExecutiveId: (executiveId) => {
    set({ executiveId, pageNumber: 1 });
  },

  setSource: (source) => {
    set({ source, pageNumber: 1 });
  },

  setPage: (page) => {
    set({ pageNumber: page });
    get().fetchLeads({ page });
  },

  setPageSize: (pageSize) => {
    set({ pageSize, pageNumber: 1 });
    get().fetchLeads({ pageSize, page: 1 });
  },

  resetFilters: () => {
    set({
      search: '',
      stage: '',
      status: '',
      executiveId: undefined,
      source: '',
      pageNumber: 1,
    });
    get().fetchLeads({
      search: undefined,
      stage: undefined,
      status: undefined,
      executiveId: undefined,
      source: undefined,
      page: 1,
    });
  },
}));

