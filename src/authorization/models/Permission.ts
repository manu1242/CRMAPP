export interface Permission {
  id: string;
  name: string;
  module: string;
  description?: string;
  createdAt: string;
}

export interface MyPermissionsData {
  role: string;
  isSuperAdmin: boolean;
  isAdmin: boolean;
  isManager: boolean;
  isAgent: boolean;
  isPartner: boolean;
  isCustomRole: boolean;
  channelPartnerId: number | null;
  allowedModules: string[];
  canViewAll: boolean;
  canCreateAll: boolean;
  canEditAll: boolean;
  canDeleteAll: boolean;
  canExportAll: boolean;
  pagePermissions: Record<string, Record<string, boolean>>;
  hasPartnerFeature?: boolean;
  maxPartners?: number;
  /** Role inside the current login token (may be stale after a web-side role change) */
  tokenRole?: string;
  /** true when the web changed this user's role — app must refresh its token */
  roleChanged?: boolean;
  /** false when the web deactivated this account */
  isActive?: boolean;
  /**
   * Web sidebar visibility, computed on the server with the web's own canViewPage(controller, action)
   * checks (Views/Shared/_Layout.cshtml): "Controller/Action" → shown on web?
   */
  menuAccess?: Record<string, boolean>;
  /** Modules where this role has every permission (web Role Management "Full access") */
  fullAccessModules?: string[];
  /** Web sidebar "Activity Monitor" link (absent on older servers) */
  canViewActivityMonitor?: boolean;
}

export interface MyPermissionsResponse {
  success: boolean;
  message?: string;
  data: MyPermissionsData;
}
