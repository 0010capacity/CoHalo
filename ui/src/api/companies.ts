import type {
  Company,
  CompanyTemplateKey,
  CompanyPortabilityExportResult,
  CompanyPortabilityImportRequest,
  CompanyPortabilityImportResult,
  CompanyPortabilityPreviewRequest,
  CompanyPortabilityPreviewResult,
} from "@cohalo/shared";
import { api } from "./client";

export type CompanyStats = Record<string, { agentCount: number; issueCount: number }>;

export interface CompanyCreateResult {
  company: Company;
  seeded: {
    ceoAgentId: string;
    secretaryAgentId: string;
  } | null;
}

export interface CompanyGitHubRepoConnection {
  mode: "repo_url" | "oauth";
  repoUrl: string | null;
  defaultBranch: string | null;
  oauth: {
    connected: boolean;
  };
}

export interface CompanyGitHubCliStatus {
  installed: boolean;
  authenticated: boolean;
  account: string | null;
  host: string | null;
  message: string;
}

export const companiesApi = {
  list: () => api.get<Company[]>("/companies"),
  get: (companyId: string) => api.get<Company>(`/companies/${companyId}`),
  stats: () => api.get<CompanyStats>("/companies/stats"),
  create: (data: {
    name: string;
    description?: string | null;
    budgetMonthlyCents?: number;
    templateKey?: CompanyTemplateKey;
    workspacePath?: string | null;
    templateSeed?: {
      enabled: boolean;
      adapterType: string;
      ceoAdapterConfig: Record<string, unknown>;
      secretaryAdapterType?: string;
      secretaryAdapterConfig?: Record<string, unknown>;
    };
  }) => api.post<CompanyCreateResult>("/companies", data),
  update: (
    companyId: string,
    data: Partial<
      Pick<
        Company,
        | "name"
        | "description"
        | "status"
        | "budgetMonthlyCents"
        | "requireBoardApprovalForNewAgents"
        | "brandColor"
        | "githubConnectionMode"
        | "githubRepoUrl"
        | "githubRepoDefaultBranch"
        | "workspacePath"
      >
    >,
  ) => api.patch<Company>(`/companies/${companyId}`, data),
  getGitHubRepo: (companyId: string) =>
    api.get<CompanyGitHubRepoConnection>(`/companies/${companyId}/github-repo`),
  connectGitHubRepo: (
    companyId: string,
    data: { mode: "repo_url" | "oauth"; repoUrl?: string | null; defaultBranch?: string | null },
  ) => api.post<CompanyGitHubRepoConnection>(`/companies/${companyId}/github-repo`, data),
  getGitHubCliStatus: (companyId: string) =>
    api.get<CompanyGitHubCliStatus>(`/companies/${companyId}/github-cli-status`),
  archive: (companyId: string) => api.post<Company>(`/companies/${companyId}/archive`, {}),
  restore: (companyId: string) => api.post<Company>(`/companies/${companyId}/restore`, {}),
  remove: (companyId: string) => api.delete<{ ok: true }>(`/companies/${companyId}`),
  exportBundle: (companyId: string, data: { include?: { company?: boolean; agents?: boolean } }) =>
    api.post<CompanyPortabilityExportResult>(`/companies/${companyId}/export`, data),
  importPreview: (data: CompanyPortabilityPreviewRequest) =>
    api.post<CompanyPortabilityPreviewResult>("/companies/import/preview", data),
  importBundle: (data: CompanyPortabilityImportRequest) =>
    api.post<CompanyPortabilityImportResult>("/companies/import", data),
};
