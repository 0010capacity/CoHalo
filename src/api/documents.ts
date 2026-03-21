import type {
  CompanyDocument,
  DocumentVersion,
  DocumentFilters,
  CreateDocumentInput,
  UpdateDocumentInput,
} from "@/lib/shared";
import { api, isTauri } from "./client";
import { invoke } from "@tauri-apps/api/core";

export const documentsApi = {
  list: (companyId: string, filters?: DocumentFilters) => {
    if (isTauri()) {
      return invoke<CompanyDocument[]>("get_documents", { companyId });
    }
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

  get: (companyId: string, id: string) => {
    if (isTauri()) {
      return invoke<CompanyDocument>("get_document", { id });
    }
    return api.get<CompanyDocument>(`/companies/${companyId}/documents/${id}`);
  },

  getByPath: (companyId: string, path: string) =>
    api.get<CompanyDocument>(`/companies/${companyId}/documents/by-path${path}`),

  create: (companyId: string, data: CreateDocumentInput) => {
    if (isTauri()) {
      return invoke<CompanyDocument>("create_document", {
        input: { company_id: companyId, title: data.title, slug: data.path, content: data.content },
      });
    }
    return api.post<CompanyDocument>(`/companies/${companyId}/documents`, data);
  },

  update: (companyId: string, id: string, data: UpdateDocumentInput) => {
    if (isTauri()) {
      return invoke<CompanyDocument>("update_document", { id, input: data });
    }
    return api.patch<CompanyDocument>(`/companies/${companyId}/documents/${id}`, data);
  },

  delete: (companyId: string, id: string) => {
    if (isTauri()) {
      return invoke<{ ok: true }>("delete_document", { id });
    }
    return api.delete<{ ok: true }>(`/companies/${companyId}/documents/${id}`);
  },

  getVersionHistory: (companyId: string, id: string) => {
    if (isTauri()) {
      return invoke<DocumentVersion[]>("get_document_versions", { documentId: id });
    }
    return api.get<DocumentVersion[]>(`/companies/${companyId}/documents/${id}/versions`);
  },

  getVersion: (companyId: string, id: string, version: number) => {
    if (isTauri()) {
      return invoke<DocumentVersion>("get_document_version", { documentId: id, version });
    }
    return api.get<DocumentVersion>(
      `/companies/${companyId}/documents/${id}/versions/${version}`,
    );
  },

  restoreVersion: (companyId: string, id: string, version: number) => {
    if (isTauri()) {
      return invoke<CompanyDocument>("restore_document_version", { documentId: id, version });
    }
    return api.post<CompanyDocument>(
      `/companies/${companyId}/documents/${id}/versions/${version}/restore`,
      {},
    );
  },
};
