import { apiClient } from '../../api/apiClient';
import { API_ENDPOINTS } from '../../api/endpoints';
import { downloadAndShareFile } from '../../Services/downloadService';

export interface EmployeeDocument {
  documentId: number;
  documentName: string;
  fileName: string;
  documentType: string;
  fileSize: number;
  uploadedOn: string;
  isLegacyAgentDocument: boolean;
}

/** Web "Employee details" page (ManageUsersController.EmployeeDetails). */
export interface EmployeeDetails {
  userId: number;
  username: string;
  fullName?: string | null;
  email: string;
  phone: string | null;
  role: string;
  isActive: boolean;
  createdDate: string;
  lastActivity: string | null;
  canManageDocuments: boolean;
  documentTypes: string[];
  documents: EmployeeDocument[];
}

interface Envelope<T> {
  success: boolean;
  message: string;
  data: T;
}

export const EmployeeDetailsService = {
  get: (userId: number) => apiClient.get<Envelope<EmployeeDetails>>(API_ENDPOINTS.EMPLOYEES.DETAILS(userId)),

  uploadDocument: (userId: number, file: { uri: string; name: string; type: string }, documentName: string, documentType: string) => {
    const form = new FormData();
    form.append('documentName', documentName);
    form.append('documentType', documentType);
    form.append('documentFile', file as any);
    return apiClient.postForm<Envelope<unknown>>(API_ENDPOINTS.EMPLOYEES.DOCUMENTS(userId), form);
  },

  deleteDocument: (userId: number, documentId: number) =>
    apiClient.delete<Envelope<unknown>>(`${API_ENDPOINTS.EMPLOYEES.DOCUMENTS(userId)}/${documentId}`),

  downloadDocument: (userId: number, doc: EmployeeDocument) =>
    downloadAndShareFile({
      url: `${API_ENDPOINTS.EMPLOYEES.DOCUMENTS(userId)}/${doc.documentId}/download?legacy=${doc.isLegacyAgentDocument}`,
      fileName: doc.fileName || doc.documentName,
      dialogTitle: doc.documentName,
    }),
};
