export interface AgentTrackingAgent {
  userId: number;
  name: string;
  email?: string;
  leadCount: number;
}

export interface AgentTrackingLead {
  leadId: number;
  name: string;
  contact: string;
  email: string;
  stage: string;
  status: string;
  source: string;
  location: string;
  createdOn: string;
  followUpDate: string | null;
  assignedAgentId: number | null;
  assignedAgentName: string;
  /** Web: partner team cannot reassign once a lead is handed over */
  canReassign?: boolean;
}

export interface AgentTrackingFilters {
  executiveId?: number;
  search?: string;
  stage?: string;
  source?: string;
  /** yyyy-MM-dd (web "Created date range") */
  createdFrom?: string;
  createdTo?: string;
  page?: number;
  pageSize?: number;
}

/** Web stat cards: Total Leads / Assigned / Follow-ups / Overdue (search + team-member scope). */
export interface AgentTrackingStats {
  total: number;
  assigned: number;
  followUps: number;
  overdue: number;
}

export interface AgentTrackingData {
  agents: AgentTrackingAgent[];
  selectedExecutiveId: number | null;
  canAssignLeads: boolean;
  /** Web: the "Filter by team member" picker shows only with Leads/AssignEmployees */
  canSelectEmployees?: boolean;
  isPartnerTeamUser: boolean;
  stats?: AgentTrackingStats;
  /** Stage / source options from the leads in scope (web dropdowns) */
  stages?: string[];
  sources?: string[];
  items: AgentTrackingLead[];
  totalCount: number;
  pageNumber: number;
  pageSize: number;
  totalPages: number;
}

export interface AssignAgentLeadPayload {
  leadId: number;
  agentId: number | null;
}

