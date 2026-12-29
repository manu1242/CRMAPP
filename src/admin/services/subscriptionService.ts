import { apiClient } from '../../api/apiClient';
import { API_ENDPOINTS } from '../../api/endpoints';

export interface GenericApiResponse<T = any> {
  success: boolean;
  message?: string;
  data?: T;
}

// --- 1. Subscription Plans Interfaces ---
export interface SubscriptionPlanItem {
  planId: number;
  encodedPlanId?: string;
  planName: string;
  description?: string;
  monthlyPrice: number;
  yearlyPrice: number;
  maxAgents: number;
  maxLeadsPerMonth: number;
  maxStorageGB: number;
  hasWhatsAppIntegration: boolean;
  hasFacebookIntegration: boolean;
  hasEmailIntegration: boolean;
  hasCustomAPIAccess: boolean;
  hasAdvancedReports: boolean;
  hasCustomReports: boolean;
  hasDataExport: boolean;
  hasPrioritySupport: boolean;
  hasPhoneSupport: boolean;
  hasDedicatedmanager: boolean;
  supportLevel?: string;
  planType?: string;
  isActive: boolean;
  sortOrder: number;
  createdDate?: string;
  updatedOn?: string | null;
  activeSubscribers?: number;
}

export interface PlanStats {
  totalPlans: number;
  activePlans: number;
  inactivePlans: number;
}

export interface GetPlansResponse {
  success: boolean;
  message?: string;
  data: {
    stats: PlanStats;
    plans: SubscriptionPlanItem[];
  };
}

export interface GetPlanDetailsResponse {
  success: boolean;
  message?: string;
  data: SubscriptionPlanItem;
}

export interface CreatePlanPayload {
  planName: string;
  description?: string;
  monthlyPrice: number;
  yearlyPrice: number;
  maxAgents: number;
  maxLeadsPerMonth: number;
  maxStorageGB: number;
  hasWhatsAppIntegration: boolean;
  hasFacebookIntegration: boolean;
  hasEmailIntegration: boolean;
  hasCustomAPIAccess: boolean;
  hasAdvancedReports: boolean;
  hasCustomReports: boolean;
  hasDataExport: boolean;
  hasPrioritySupport: boolean;
  hasPhoneSupport: boolean;
  hasDedicatedmanager: boolean;
  supportLevel?: string;
  planType?: string;
  isActive: boolean;
  sortOrder: number;
}

// --- 2. Partner Subscriptions Interfaces ---
export interface PartnerSubscriptionItem {
  subscriptionId: number;
  channelPartnerId: number;
  partnerName: string;
  contactPerson?: string;
  email: string;
  phone?: string;
  planId: number;
  planName: string;
  billingCycle: string;
  amount: number;
  startDate: string;
  endDate: string;
  status: string;
  autoRenew: boolean;
  paymentMethod?: string;
  paymentTransactionId?: string;
  currentAgentCount: number;
  currentMonthLeads: number;
  currentStorageUsedGB: number;
  createdOn?: string;
}

export interface PartnerSubStats {
  totalSubscriptions: number;
  active: number;
  expiringSoon: number;
  expired: number;
}

export interface GetPartnerSubscriptionsResponse {
  success: boolean;
  message?: string;
  data: {
    stats: PartnerSubStats;
    page: number;
    pageSize: number;
    totalPages: number;
    totalCount: number;
    subscriptions: PartnerSubscriptionItem[];
  };
}

export interface AssignSubscriptionPayload {
  channelPartnerId: number;
  planId: number;
  billingCycle: string;
  amount: number;
  autoRenew: boolean;
  paymentMethod?: string;
  paymentTransactionId?: string;
}

// --- 3. Razorpay Transactions Interfaces ---
export interface RazorpayTransactionItem {
  transactionId: number;
  transactionReference: string;
  razorpayPaymentId?: string;
  razorpayOrderId?: string;
  channelPartnerId?: number;
  partnerName?: string;
  subscriptionId?: number;
  planName?: string;
  amount: number;
  currency: string;
  transactionType: string;
  status: string;
  paymentMethod?: string;
  cardType?: string;
  cardNetwork?: string;
  cardLast4?: string;
  bankName?: string;
  transactionDate: string;
  completedDate?: string;
  description?: string;
  failureReason?: string | null;
}

export interface RazorpayStats {
  totalTransactions: number;
  successCount: number;
  failedCount: number;
  pendingCount: number;
  totalSuccessfulAmount: number;
}

export interface GetRazorpayTransactionsResponse {
  success: boolean;
  message?: string;
  data: {
    stats: RazorpayStats;
    page: number;
    pageSize: number;
    totalPages: number;
    totalCount: number;
    transactions: RazorpayTransactionItem[];
  };
}

// --- 4. Pending Refunds Interfaces ---
export interface PendingRefundItem {
  transactionId: number;
  subscriptionId: number;
  transactionReference: string;
  razorpayPaymentId?: string;
  channelPartnerId?: number;
  partnerName?: string;
  email?: string;
  planName?: string;
  amount: number;
  currency: string;
  status: string;
  requestDate: string;
  completedDate?: string | null;
  description?: string;
}

export interface RefundStats {
  totalRefundRequests: number;
  pendingCount: number;
  processedCount: number;
  totalRefundedAmount: number;
}

export interface GetPendingRefundsResponse {
  success: boolean;
  message?: string;
  data: {
    stats: RefundStats;
    page: number;
    pageSize: number;
    totalPages: number;
    totalCount: number;
    refunds: PendingRefundItem[];
  };
}

export interface ProcessRefundPayload {
  subscriptionId: number;
  amount: number;
  reason?: string;
}

// --- 5. My CRM Plan Interfaces ---
export interface MyCrmPlanUsage {
  agentsUsed: number;
  maxAgents: number;
  agentsRemaining: number;
  partnersUsed?: number;
  maxPartners?: number;
  leadsUsedThisMonth: number;
  maxLeadsPerMonth: number;
  leadsRemaining: number;
  storageUsedGB: number;
  maxStorageGB: number;
}

export interface MyCrmPlanFeatures {
  hasWhatsAppIntegration: boolean;
  hasFacebookIntegration: boolean;
  hasEmailIntegration: boolean;
  hasCustomAPIAccess: boolean;
  hasAdvancedReports: boolean;
  hasPrioritySupport: boolean;
  supportLevel?: string;
}

export interface CurrentSubscription {
  planId?: number;
  planName: string;
  billingCycle: string;
  amount: number;
  amountPaid?: number;
  remainingPlanValue?: number;
  status: string;
  startDate: string;
  endDate: string;
  formattedEndDate?: string;
  daysRemaining: number;
  isTrial: boolean;
  trialExpiresOn?: string;
  autoRenew?: boolean;
  autoRenewProvider?: string;
  autoRenewStatus?: string;
}

export interface UpgradeOptionType {
  key: string;
  label: string;
  description: string;
}

export interface UpgradeOptions {
  types: UpgradeOptionType[];
}

export interface AvailablePlanItem {
  planId: number;
  planName: string;
  description?: string;
  monthlyPrice: number;
  yearlyPrice: number;
  isCurrentPlan: boolean;
  isScheduledPlan?: boolean;
  maxAgents?: number;
  maxPartners?: number;
  maxLeadsPerMonth?: number;
  maxStorageGB?: number;
  hasWhatsAppIntegration?: boolean;
  hasFacebookIntegration?: boolean;
  hasEmailIntegration?: boolean;
  hasCustomAPIAccess?: boolean;
  hasAdvancedReports?: boolean;
  hasCustomReports?: boolean;
  hasDataExport?: boolean;
  supportLevel?: string;
  features: string[];
}

export type MyCrmAvailablePlan = AvailablePlanItem;

export interface UpgradeCalculationDetails {
  currentPlan?: string;
  newPlan?: string;
  remainingDays?: number;
  remainingAmount?: number;
  requiredAmount?: number;
  shortfall?: number;
  upgradePerDayRate?: number;
  newAmount?: number;
  creditAmount?: number;
  rewardPoints?: number;
  adjustedAmount?: number;
  paymentRequired?: number;
  startDate?: string;
  endDate?: string;
  upgradeEndDate?: string;
}

export interface CalculateUpgradeResponse {
  success: boolean;
  insufficientAmount?: boolean;
  upgradeType?: string;
  message?: string;
  calculation?: UpgradeCalculationDetails;
  activated?: boolean;
}

export interface MyCrmPlanData {
  currentSubscription: CurrentSubscription;
  usage: MyCrmPlanUsage;
  features: MyCrmPlanFeatures;
  upgradeOptions?: UpgradeOptions;
  availablePlans?: AvailablePlanItem[];
}

export interface GetMyCrmPlanResponse {
  success: boolean;
  message?: string;
  data: MyCrmPlanData;
}

// --- 6. CRM Transactions Interfaces ---
export interface CrmTransactionItem {
  transactionId: number;
  transactionReference: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  invoiceNumber: string;
  invoiceDate: string;
  companyName?: string;
  planName: string;
  billingCycle: string;
  amount: number;
  taxAmount?: number;
  netAmount?: number;
  currency: string;
  transactionType: string;
  status: string;
  rawStatus?: string;
  paymentMethod: string;
  cardNetwork?: string;
  cardLast4?: string;
  cardType?: string;
  bankName?: string;
  transactionDate: string;
  completedDate?: string;
  description?: string;
  failureReason?: string;
  canRetry?: boolean;
  canCancel?: boolean;
  canDownloadInvoice?: boolean;
}

export interface CrmTxStats {
  totalTransactions: number;
  successfulTransactions?: number;
  netRevenue?: number;
  pendingTransactions?: number;
  totalPayments?: number;
  totalRefunds?: number;
  totalPaidAmount?: number;
}

export interface GetCrmTransactionsResponse {
  success: boolean;
  message?: string;
  data: {
    stats: CrmTxStats;
    page: number;
    pageSize: number;
    totalPages: number;
    totalCount: number;
    transactions: CrmTransactionItem[];
  };
}

// --- SUBSCRIPTION SERVICE ---

// ── My CRM Plan (web SaasSubscriptionController via Api/SaasPlanApiController) ──
export interface SaasPlanSubscription {
  subscriptionId: number;
  planId: number;
  planName: string;
  billingCycle: string;
  amount: number;
  status: string;
  startDate: string;
  endDate: string;
  formattedStartDate: string;
  formattedEndDate: string;
  fixedTermEndDate?: string | null;
  isFixedTerm: boolean;
  daysRemaining: number;
  isTrial: boolean;
  autoRenew: boolean;
  autoRenewStatus: string;
  autoRenewProvider?: string | null;
}

export interface SaasPlanOption {
  planId: number;
  planName: string;
  description?: string | null;
  billingMode: string;
  isFixedTerm: boolean;
  monthlyPrice: number;
  yearlyPrice: number;
  fixedTermYears?: number | null;
  fixedTermUpfrontPrice?: number | null;
  fixedTermAnnualInstallmentPrice?: number | null;
  maxAgents: number;
  maxPartners: number;
  maxLeadsPerMonth: number;
  supportLevel?: string;
  isCurrentPlan: boolean;
  isScheduledPlan: boolean;
}

export interface SaasPlanData {
  tenantId: number;
  currentSubscription: SaasPlanSubscription | null;
  scheduledSubscription: SaasPlanSubscription | null;
  lastExpiredSubscription: SaasPlanSubscription | null;
  cancelledWithPendingRefund: number;
  amountPaid: number | null;
  remainingValue: number | null;
  usage: { agentsUsed: number; maxAgents: number; partnersUsed: number; maxPartners: number; leadsUsedThisMonth: number; maxLeadsPerMonth: number };
  features: Record<string, any> | null;
  autoRenewAvailable: boolean;
  availablePlans: SaasPlanOption[];
  /** true when loaded from the older /subscriptions/my-crm-plan endpoint (server not updated yet) — view only */
  legacy?: boolean;
}

export type SaasUpgradeType = 'existing' | 'immediate' | 'scheduled';


// ── Partner self-service (web "My Plan / My Transactions / My Refunds", Api/PartnerPlanApiController) ──
export interface PartnerPlanSubscription {
  subscriptionId: number;
  planId: number;
  planName: string;
  billingCycle: string;
  amount: number;
  status: string;
  formattedStartDate: string;
  formattedEndDate: string;
  daysRemaining: number;
  isTrial: boolean;
}
export interface PartnerPlanOption {
  planId: number;
  planName: string;
  description?: string | null;
  monthlyPrice: number;
  yearlyPrice: number;
  maxAgents: number;
  maxLeadsPerMonth: number;
  supportLevel?: string;
  isCurrentPlan: boolean;
  isScheduledPlan: boolean;
}
export interface PartnerPlanData {
  partnerId: number;
  currentSubscription: PartnerPlanSubscription | null;
  scheduledSubscription: PartnerPlanSubscription | null;
  cancelledWithPendingRefund: number;
  limits: { maxAgents: number; maxLeadsPerMonth: number } | null;
  availablePlans: PartnerPlanOption[];
}
/** Web PartnerTransactions row: Razorpay payment / refund — amount in paise, created_at in Unix seconds */
export interface PartnerTransactionRow {
  id: string;
  amount: number;
  status: string;
  method: string;
  created_at: number;
  type: 'payment' | 'refund';
}
export interface PartnerRefundRow {
  transactionId: number;
  amount: number;
  currency: string;
  status: string;
  transactionType: string;
  planName?: string | null;
  description?: string | null;
  transactionDate: string;
}

export const subscriptionService = {
  // 1. Subscription Plans
  getPlans: async (params?: { search?: string; isActive?: boolean; planType?: string }): Promise<GetPlansResponse> => {
    return await apiClient.get<GetPlansResponse>(API_ENDPOINTS.SUBSCRIPTION_API.PLANS.LIST, params);
  },

  getPlanDetails: async (id: number | string): Promise<GetPlanDetailsResponse> => {
    return await apiClient.get<GetPlanDetailsResponse>(API_ENDPOINTS.SUBSCRIPTION_API.PLANS.DETAILS(id));
  },

  createPlan: async (payload: CreatePlanPayload): Promise<GenericApiResponse> => {
    return await apiClient.post<GenericApiResponse>(API_ENDPOINTS.SUBSCRIPTION_API.PLANS.CREATE, payload);
  },

  updatePlan: async (id: number | string, payload: Partial<CreatePlanPayload>): Promise<GenericApiResponse> => {
    return await apiClient.put<GenericApiResponse>(API_ENDPOINTS.SUBSCRIPTION_API.PLANS.UPDATE(id), payload);
  },

  activatePlan: async (id: number | string): Promise<GenericApiResponse> => {
    return await apiClient.post<GenericApiResponse>(API_ENDPOINTS.SUBSCRIPTION_API.PLANS.ACTIVATE(id));
  },

  deactivatePlan: async (id: number | string): Promise<GenericApiResponse> => {
    return await apiClient.post<GenericApiResponse>(API_ENDPOINTS.SUBSCRIPTION_API.PLANS.DEACTIVATE(id));
  },

  deletePlan: async (id: number | string): Promise<GenericApiResponse> => {
    return await apiClient.delete<GenericApiResponse>(API_ENDPOINTS.SUBSCRIPTION_API.PLANS.DELETE(id));
  },

  // 2. Partner Subscriptions
  getPartnerSubscriptions: async (params?: {
    search?: string;
    status?: string;
    partnerId?: number;
    page?: number;
    pageSize?: number;
  }): Promise<GetPartnerSubscriptionsResponse> => {
    return await apiClient.get<GetPartnerSubscriptionsResponse>(
      API_ENDPOINTS.SUBSCRIPTION_API.PARTNER_SUBSCRIPTIONS.LIST,
      params
    );
  },

  getPartnerSubscriptionDetails: async (id: number | string): Promise<GenericApiResponse> => {
    return await apiClient.get<GenericApiResponse>(API_ENDPOINTS.SUBSCRIPTION_API.PARTNER_SUBSCRIPTIONS.DETAILS(id));
  },

  assignPartnerSubscription: async (payload: AssignSubscriptionPayload): Promise<GenericApiResponse> => {
    return await apiClient.post<GenericApiResponse>(API_ENDPOINTS.SUBSCRIPTION_API.PARTNER_SUBSCRIPTIONS.ASSIGN, payload);
  },

  // 3. Razorpay Transactions
  getRazorpayTransactions: async (params?: {
    status?: string;
    method?: string;
    fromDate?: string;
    toDate?: string;
    search?: string;
    page?: number;
    pageSize?: number;
  }): Promise<GetRazorpayTransactionsResponse> => {
    return await apiClient.get<GetRazorpayTransactionsResponse>(
      API_ENDPOINTS.SUBSCRIPTION_API.RAZORPAY_TRANSACTIONS.LIST,
      params
    );
  },

  getRazorpayTransactionDetails: async (id: number | string): Promise<GenericApiResponse> => {
    return await apiClient.get<GenericApiResponse>(API_ENDPOINTS.SUBSCRIPTION_API.RAZORPAY_TRANSACTIONS.DETAILS(id));
  },

  // 4. Pending Refunds
  getPendingRefunds: async (params?: { page?: number; pageSize?: number }): Promise<GetPendingRefundsResponse> => {
    return await apiClient.get<GetPendingRefundsResponse>(
      API_ENDPOINTS.SUBSCRIPTION_API.PENDING_REFUNDS.LIST,
      params
    );
  },

  processRefund: async (payload: ProcessRefundPayload): Promise<GenericApiResponse> => {
    return await apiClient.post<GenericApiResponse>(API_ENDPOINTS.SUBSCRIPTION_API.PENDING_REFUNDS.PROCESS, payload);
  },

  // 5. My CRM Plan
  getMyCrmPlan: async (): Promise<GetMyCrmPlanResponse> => {
    return await apiClient.get<GetMyCrmPlanResponse>(API_ENDPOINTS.SUBSCRIPTION_API.MY_CRM_PLAN.GET);
  },

  calculateUpgrade: async (payload: {
    newPlanId: number;
    billingCycle: string;
    upgradeType: string;
    activateNow?: boolean;
  }): Promise<CalculateUpgradeResponse> => {
    const res = await apiClient.post<any>('/api/v1/subscriptions/calculate-upgrade', payload);
    return res.data;
  },

  toggleAutoRenew: async (payload: {
    enable: boolean;
    provider?: string;
  }): Promise<GenericApiResponse> => {
    const res = await apiClient.post<GenericApiResponse>('/api/v1/subscriptions/toggle-auto-renew', payload);
    return res.data;
  },

  // 6. CRM Transactions
  getCrmTransactions: async (params?: {
    status?: string;
    type?: string;
    transactionType?: string;
    fromDate?: string;
    toDate?: string;
    search?: string;
    sortBy?: string;
    page?: number;
    pageSize?: number;
  }): Promise<GetCrmTransactionsResponse> => {
    return await apiClient.get<GetCrmTransactionsResponse>(
      API_ENDPOINTS.SUBSCRIPTION_API.CRM_TRANSACTIONS.LIST,
      params
    );
  },

  getCrmTransactionDetails: async (id: number | string): Promise<GenericApiResponse> => {
    return await apiClient.get<GenericApiResponse>(API_ENDPOINTS.SUBSCRIPTION_API.CRM_TRANSACTIONS.DETAILS(id));
  },

  cancelCrmTransaction: async (id: number | string): Promise<GenericApiResponse> => {
    // Web CancelTransaction (own company, pending / expired only)
    return await apiClient.post<GenericApiResponse>(`/api/v1/saas-plan/transactions/${id}/cancel`, {});
  },

  retryCrmTransaction: async (id: number | string): Promise<GenericApiResponse & { paymentUrl?: string }> => {
    // Web RetryTransaction — returns { success, paymentUrl } (fresh order for failed / expired payments)
    return await apiClient.post<GenericApiResponse & { paymentUrl?: string }>(`/api/v1/saas-plan/transactions/${id}/retry`, {});
  },

  // 7. Order & Payment
  createSubscriptionOrder: async (payload: {
    planId: number;
    billingCycle: string;
    upgradeType?: string;
    paymentGateway?: string;
  }): Promise<GenericApiResponse> => {
    return await apiClient.post<GenericApiResponse>(API_ENDPOINTS.SUBSCRIPTION_API.CREATE_ORDER, payload);
  },

  verifySubscriptionPayment: async (payload: {
    razorpayPaymentId: string;
    razorpayOrderId: string;
    razorpaySignature: string;
    planId: number;
    billingCycle: string;
    upgradeType?: string;
    paymentStatus?: string;
  }): Promise<GenericApiResponse> => {
    return await apiClient.post<GenericApiResponse>(API_ENDPOINTS.SUBSCRIPTION_API.VERIFY_PAYMENT, payload);
  },
  // ── My CRM Plan: web SaasSubscriptionController actions (Api/SaasPlanApiController) ──
  /**
   * My CRM Plan. Uses /api/v1/saas-plan (web MyPlan values). If that server endpoint is not deployed yet — a 404, or
   * a web page returned instead of JSON — it falls back to the older /subscriptions/my-crm-plan so the screen still
   * shows the plan (view only; plan changes need the updated server).
   */
  getSaasPlan: async (): Promise<{ success: boolean; message: string; data: SaasPlanData }> => {
    try {
      const res: any = await apiClient.get('/api/v1/saas-plan');
      if (res && typeof res === 'object' && res.data && Array.isArray(res.data.availablePlans)) return res;
    } catch (e: any) {
      const status = e?.response?.status;
      // Real errors (no access, session, server) are shown as they are
      if (status && status !== 404 && status !== 405) throw e;
    }
    const legacy: any = await apiClient.get(API_ENDPOINTS.SUBSCRIPTION_API.MY_CRM_PLAN.GET);
    const d = legacy?.data ?? {};
    const cs = d.currentSubscription;
    const u = d.usage ?? {};
    return {
      success: true,
      message: legacy?.message ?? '',
      data: {
        tenantId: 0,
        currentSubscription: cs
          ? {
              subscriptionId: 0,
              planId: cs.planId,
              planName: cs.planName,
              billingCycle: cs.billingCycle,
              amount: cs.amount,
              status: cs.status,
              startDate: cs.startDate,
              endDate: cs.endDate,
              formattedStartDate: cs.startDate,
              formattedEndDate: cs.formattedEndDate ?? cs.endDate,
              fixedTermEndDate: null,
              isFixedTerm: false,
              daysRemaining: cs.daysRemaining ?? 0,
              isTrial: !!cs.isTrial,
              autoRenew: !!cs.autoRenew,
              autoRenewStatus: cs.autoRenewStatus ?? 'Off',
              autoRenewProvider: cs.autoRenewProvider ?? null,
            }
          : null,
        scheduledSubscription: null,
        lastExpiredSubscription: null,
        cancelledWithPendingRefund: 0,
        amountPaid: cs?.amountPaid ?? null,
        remainingValue: null,
        usage: {
          agentsUsed: u.agentsUsed ?? 0,
          maxAgents: u.maxAgents ?? 0,
          partnersUsed: u.partnersUsed ?? 0,
          maxPartners: u.maxPartners ?? 0,
          leadsUsedThisMonth: u.leadsUsedThisMonth ?? 0,
          maxLeadsPerMonth: u.maxLeadsPerMonth ?? 0,
        },
        features: d.features ?? null,
        autoRenewAvailable: false,
        availablePlans: (d.availablePlans ?? []).map((p: any) => ({
          planId: p.planId,
          planName: p.planName,
          description: null,
          billingMode: 'Recurring',
          isFixedTerm: false,
          monthlyPrice: Number(p.monthlyPrice ?? 0),
          yearlyPrice: Number(p.yearlyPrice ?? 0),
          maxAgents: p.maxAgents ?? 0,
          maxPartners: p.maxPartners ?? 0,
          maxLeadsPerMonth: p.maxLeadsPerMonth ?? 0,
          supportLevel: p.supportLevel,
          isCurrentPlan: !!p.isCurrentPlan,
          isScheduledPlan: false,
        })),
        legacy: true,
      },
    };
  },
  /** Web CalculateUpgrade — returns { success, insufficientAmount?, message?, calculation } */
  calculateSaasUpgrade: async (payload: { newPlanId: number; billingCycle: string; upgradeType: SaasUpgradeType }) =>
    apiClient.post<any>('/api/v1/saas-plan/calculate-upgrade', payload),
  /** Web CreatePaymentLink (hosted pay page) — or SelectPlan's free activation when nothing is due */
  createSaasPaymentLink: async (payload: { newPlanId: number; billingCycle: string; upgradeType: SaasUpgradeType }) =>
    apiClient.post<any>('/api/v1/saas-plan/payment-link', payload),
  disableSaasAutoRenew: async () => apiClient.post<any>('/api/v1/saas-plan/auto-renew/disable', {}),
  cancelSaasPlan: async () => apiClient.post<any>('/api/v1/saas-plan/cancel', {}),
  cancelScheduledSaasPlan: async (subscriptionId: number) =>
    apiClient.post<any>('/api/v1/saas-plan/cancel-scheduled', { subscriptionId }),
  // ── Partner self-service ──
  getPartnerPlan: async () => apiClient.get<{ success: boolean; message: string; data: PartnerPlanData }>('/api/v1/partner-plan'),
  calculatePartnerUpgrade: async (payload: { newPlanId: number; billingCycle: string; upgradeType: SaasUpgradeType }) =>
    apiClient.post<any>('/api/v1/partner-plan/calculate', payload),
  /** Server prices the change; returns { paymentLink, amount } or an activation result */
  partnerCheckout: async (payload: { newPlanId: number; billingCycle: string; upgradeType: SaasUpgradeType }) =>
    apiClient.post<any>('/api/v1/partner-plan/checkout', payload),
  cancelPartnerPlan: async () => apiClient.post<any>('/api/v1/partner-plan/cancel', {}),
  cancelScheduledPartnerPlan: async (subscriptionId: number) =>
    apiClient.post<any>('/api/v1/partner-plan/cancel-scheduled', { subscriptionId }),
  getPartnerTransactions: async (params?: { status?: string; method?: string; fromDate?: string; toDate?: string }) =>
    apiClient.get<{ success: boolean; data: { items: PartnerTransactionRow[]; error?: string | null } }>('/api/v1/partner-plan/transactions', params),
  getPartnerRefunds: async (params?: { status?: string; page?: number }) =>
    apiClient.get<{ success: boolean; data: { items: PartnerRefundRow[]; totalRefundAmount?: number; totalCount?: number; totalPages?: number } }>(
      '/api/v1/partner-plan/refunds',
      params
    ),
};
