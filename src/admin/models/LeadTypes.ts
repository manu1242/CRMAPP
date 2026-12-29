export interface LeadItem {
  leadId: number;
  fullName: string;
  name?: string;
  email: string;
  phone: string;
  stage?: string;
  status: string;
  source: string;
  preferredLocation?: string;
  groupName?: string;
  locationDistance?: string;
  modifiedOn?: string;
  type?: string;
  propertyType?: string;
  bhk?: string;
  requirement?: string;
  handoverStatus?: string;
  /** Web "Lead registration" column */
  /** Web "Interested project" column (project name by the web rule) and the project's location */
  interestedProject?: string | null;
  interestedProjectLocation?: string | null;
  /** Name to filter by when the project is tapped (missing on older servers = interestedProject) */
  interestedProjectFilter?: string | null;
  leadRegistrationStatus?: string;
  assignedToAgentId?: number;
  assignedToAgentName?: string;
  agentName?: string;
  executiveName?: string;
  followUpDate?: string;
  createdDate: string;
  createdOn?: string;
  executiveId?: number;
  rating?: string;
  /** How many leads share this phone number (0 or missing = no duplicate) */
  duplicateGroupSize?: number;
  /** false = a colleague's lead shown read-only (web "View all"). Missing on older servers = allowed. */
  canManageLead?: boolean;
}

export interface AddLeadPayload {
  fullName: string;
  email: string;
  phone: string;

  stage: string;
  /** Required by the server for Junk / Dummy Lead / No Requirement */
  stageReason?: string;
  status: string;
  source: string;

  followUpDate?: string;
  rating?: string;

  preferredLocation?: string;
  locationDistance?: string;
  sqft?: string;
  facing?: string;
  type?: string;
  propertyType?: string;
  bhk?: string;
  requirement?: string;

  executiveId?: number;
  assignedToAgentId?: number;
  comments?: string;
}

export interface LeadQueryParams {
  search?: string;
  page?: number;
  pageSize?: number;
  stage?: string;
  status?: string;
  executiveId?: number;
  source?: string;
  type?: string;
  propertyType?: string;
  from?: string;
  to?: string;
  groupName?: string;
  preferredLocation?: string;
  handoverStatus?: string;
  sortBy?: string;
  sortDir?: string;
  /** 'new' | 'converted' — web KPI quick filters */
  quick?: string;
  /** 'sitevisits' — web "Site visits done" KPI card */
  kpiFilter?: string;
  /** 'duplicates' — leads that share a phone number */
  quickFilter?: string;
  /** Web multi-select filters (sent as repeated query parameters) */
  registrationFilters?: string[];
  /** Interested-project names (web project filter pills) */
  projectFilters?: string[];
  ownershipFilters?: string[];
}

export interface LeadListResponseData {
  items: LeadItem[];
  totalCount: number;
  pageNumber: number;
  pageSize: number;
  totalPages: number;
  /** Web KPI cards, counted before filters */
  stats?: LeadListStats;
  /** Web Leads/AssignEmployees "ViewSource" permission — the Source filter and column are shown only with it. */
  canViewSource?: boolean;
  /** Web Source filter options (distinct sources of the leads this user can see). */
  sources?: string[];
  /** Number of leads that share a phone number with another lead */
  duplicateLeadCount?: number;
  /** Web "Ownership" filter: only with full access to leads */
  canViewLeadOwnership?: boolean;
}

export interface LeadListStats {
  total: number;
  /** Stage "New" only (web New card) */
  new: number;
  unassigned: number;
  /** Stage "Converted" or "Booked" (web "Converted & Booked" card) */
  converted: number;
  /** Stage "Site Visit Done" (web "Site visits done" card) */
  completedSiteVisits?: number;
}

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
}

export interface LeadPhone {
  id?: number;
  phoneNumber: string;
  label: string;
  isPrimary: boolean;
}

export interface LeadContactInformation {
  leadId: number;
  fullName: string;
  email: string;
  phone: string;
  stage?: string;
  status?: string;
  source?: string;
  rating?: string;
  comments?: string;
  handoverStatus?: string;
  channelPartnerId?: number | null;
  assignedToAgentId?: number | null;
  assignedToAgentName?: string | null;
  followUpDate?: string | null;
  createdDate?: string | null;
  executiveId?: number | null;
  locationDistance?: string | null;
  modifiedOn?: string | null;
  groupName?: string | null;
  /** All numbers (web "Manage phone numbers"): label + exactly one Primary */
  phones?: LeadPhone[];
}

export interface LeadPropertyRequirements {
  groupName?: string | null;
  preferredLocation?: string | null;
  sqft?: string | null;
  facing?: string | null;
  type?: string | null;
  propertyType?: string | null;
  bhk?: string | null;
  requirement?: string | null;
  locationDistance?: string | null;
}

export interface LeadActivity {
  historyId: number;
  leadId: number;
  activity: string;
  activityDate: string;
  activityDateFormatted?: string | null;
  executiveId?: number | null;
  executiveName?: string | null;
}

export interface LeadFollowUp {
  followUpId: number;
  leadId: number;
  stage?: string | null;
  status?: string | null;
  followUpDate?: string | null;
  followUpTime?: string | null;
  comments?: string | null;
  executiveId?: number | null;
  executiveName?: string | null;
  propertyId?: number | null;
  interestStatus?: string | null;
  rating?: string | null;
  createdOn?: string | null;
  completedOn?: string | null;
}

export interface LeadNote {
  noteId: number;
  leadId: number;
  noteText: string;
  executiveId?: number | null;
  executiveName?: string | null;
  createdOn?: string | null;
}

export interface LeadDocument {
  uploadId: number;
  leadId: number;
  fileName: string;
  filePath: string;
  fileType?: string | null;
  uploadedBy?: number | null;
  uploadedByName?: string | null;
  uploadedOn?: string | null;
}

export interface LeadSiteVisit {
  followUpId: number;
  leadId: number;
  stage?: string | null;
  status?: string | null;
  followUpDate?: string | null;
  followUpTime?: string | null;
  visitDate?: string | null;
  visitDateFormatted?: string | null;
  visitTime?: string | null;
  propertyName?: string | null;
  comments?: string | null;
  executiveId?: number | null;
  executiveName?: string | null;
  propertyId?: number | null;
  interestStatus?: string | null;
  rating?: string | null;
  createdOn?: string | null;
  completedOn?: string | null;
}

export interface LeadTransition {
  historyId: number;
  leadId: number;
  activity: string;
  activityDate: string;
  activityDateFormatted?: string | null;
  executiveId?: number | null;
  executiveName?: string | null;
}

export interface LeadFullDetails {
  contactInformation: LeadContactInformation;
  propertyRequirements: LeadPropertyRequirements;
  activities: LeadActivity[];
  followUps: LeadFollowUp[];
  notes: LeadNote[];
  documents: LeadDocument[];
  siteVisits: LeadSiteVisit[];
  transitions: LeadTransition[];
  /** Web Lead details: interested project (+ location) and lead registration status */
  interestedProject?: string | null;
  interestedProjectLocation?: string | null;
  leadRegistrationStatus?: string | null;
  /** What this user may do with this lead (missing on older servers → fall back to the page permissions) */
  canManageLead?: boolean;
  canEditLead?: boolean;
  canDeleteLead?: boolean;
  canCreateQuotation?: boolean;
}

export interface AddNotePayload {
  noteText: string;
}

export interface AddFollowUpPayload {
  stage?: string;
  status?: string;
  followUpDate?: string;
  followUpTime?: string;
  comments?: string;
  propertyId?: number | null;
  interestStatus?: string;
  rating?: string;
}


