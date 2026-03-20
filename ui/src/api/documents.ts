import type {
  CompanyDocument,
  DocumentVersion,
  DocumentFilters,
  CreateDocumentInput,
  UpdateDocumentInput,
} from "@cohalo/shared";
import { api } from "./client";

export const documentsApi = {
  list: (companyId: string, filters?: DocumentFilters) => {
    const params = new URLSearchParams();
    if (filters?.tag) params.set("tag", filters.tag);
    if (filters?.pathPrefix) params.set("pathPrefix", filters.pathPrefix);
    if (filters?.includeDeleted) params.set("includeDeleted", "true");
    const query = params.toString();
    return api.get<CompanyDocument[]>(
      `/companies/${companyId}/documents${query ? `?${query}` : ""}`,
    );
  },

  listFolders: (companyId: string, parentPath?: string) => {
    const params = new URLSearchParams();
    if (parentPath) params.set("parentPath", parentPath);
    const query = params.toString();
    return api.get<string[]>(
      `/companies/${companyId}/documents/folders${query ? `?${query}` : ""}`,
    );
  },

  search: (companyId: string, query: string) => {
    const params = new URLSearchParams();
    params.set("q", query);
    return api.get<CompanyDocument[]>(`/companies/${companyId}/documents/search?${params}`);
  },

  get: (companyId: string, id: string) =>
    api.get<CompanyDocument>(`/companies/${companyId}/documents/${id}`),

  getByPath: (companyId: string, path: string) =>
    api.get<CompanyDocument>(`/companies/${companyId}/documents/by-path${path}`),

  create: (companyId: string, data: CreateDocumentInput) =>
    api.post<CompanyDocument>(`/companies/${companyId}/documents`, data),

  update: (companyId: string, id: string, data: UpdateDocumentInput) =>
    api.patch<CompanyDocument>(`/companies/${companyId}/documents/${id}`, data),

  delete: (companyId: string, id: string) =>
    api.delete<{ ok: true }>(`/companies/${companyId}/documents/${id}`),

  getVersionHistory: (companyId: string, id: string) =>
    api.get<DocumentVersion[]>(`/companies/${companyId}/documents/${id}/versions`),

  getVersion: (companyId: string, id: string, version: number) =>
    api.get<DocumentVersion>(
      `/companies/${companyId}/documents/${id}/versions/${version}`,
    ),

  restoreVersion: (companyId: string, id: string, version: number) =>
    api.post<CompanyDocument>(
      `/companies/${companyId}/documents/${id}/versions/${version}/restore`,
      {},
    ),
};
