import type {
  Company,
  CompanyTemplateKey,
} from "@/lib/shared";
import { api, isTauri } from "./client";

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
  list: () => {
    if (isTauri()) {
      return api.get<Company[]>("/companies", "get_companies");
    }
    return api.get<Company[]>("/companies");
  },
  get: (companyId: string) => {
    if (isTauri()) {
      return api.get<Company>(`/companies/${companyId}`, "get_company", { id: companyId });
    }
    return api.get<Company>(`/companies/${companyId}`);
  },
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
  }) => {
    if (isTauri()) {
      // In Tauri mode, create with simplified data
      // Note: Tauri backend returns Company directly, not CompanyCreateResult
      return api.post<Company>(
        "/companies",
        {
          name: data.name,
          description: data.description,
          templateKey: data.templateKey,
          workspacePath: data.workspacePath,
        },
        "create_company",
        {
          input: {
            name: data.name,
            description: data.description,
            templateKey: data.templateKey,
            workspacePath: data.workspacePath,
          },
        },
      );
    }
    return api.post<CompanyCreateResult>("/companies", data);
  },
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
  ) => {
    if (isTauri()) {
      return api.patch<Company>(
        `/companies/${companyId}`,
        data,
        "update_company",
        { id: companyId, input: data },
      );
    }
    return api.patch<Company>(`/companies/${companyId}`, data);
  },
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
  remove: (companyId: string) => {
    if (isTauri()) {
      return api.delete<{ ok: true }>(`/companies/${companyId}`, "delete_company", { id: companyId });
    }
    return api.delete<{ ok: true }>(`/companies/${companyId}`);
  },
  resetAll: () => {
    if (isTauri()) {
      return invoke<{ ok: true }>("reset_all_companies", {});
    }
    return api.delete<{ ok: true }>("/companies/reset-all");
  },
  exportBundle: (companyId: string, data: { include?: { company?: boolean; agents?: boolean } }) =>
    api.post<CompanyPortabilityExportResult>(`/companies/${companyId}/export`, data),
  importPreview: (data: CompanyPortabilityPreviewRequest) =>
    api.post<CompanyPortabilityPreviewResult>("/companies/import/preview", data),
  importBundle: (data: CompanyPortabilityImportRequest) =>
    api.post<CompanyPortabilityImportResult>("/companies/import", data),
};

// Types for portability (not yet implemented in Tauri)
import type {
  CompanyPortabilityExportResult,
  CompanyPortabilityImportRequest,
  CompanyPortabilityImportResult,
  CompanyPortabilityPreviewRequest,
  CompanyPortabilityPreviewResult,
} from "@/lib/shared";
