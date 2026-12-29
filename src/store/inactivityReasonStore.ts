import { create } from 'zustand';

/** Payload of the server's 409 { reasonRequired: true } answer (web LeadInactivityGuardFilter). */
export interface InactivityReasonPrompt {
  leadId: number;
  leadName?: string;
  message?: string;
}

interface InactivityReasonState {
  prompt: InactivityReasonPrompt | null;
  open: (data: any) => void;
  close: () => void;
}

export const useInactivityReasonStore = create<InactivityReasonState>((set) => ({
  prompt: null,
  open: (data) => {
    const leadId = Number(data?.leadId ?? data?.LeadId);
    if (!leadId) return;
    set({
      prompt: {
        leadId,
        leadName: data?.leadName ?? data?.LeadName ?? undefined,
        message: data?.message ?? data?.Message ?? undefined,
      },
    });
  },
  close: () => set({ prompt: null }),
}));
