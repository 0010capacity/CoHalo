import { invoke } from "@tauri-apps/api/core";

// Check if running in Tauri environment
export const isTauri = typeof window !== "undefined" && "__TAURI__" in window;

export class TauriApiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TauriApiError";
  }
}

async function tauriRequest<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  try {
    return await invoke<T>(command, args);
  } catch (error) {
    throw new TauriApiError(String(error));
  }
}

// Tauri API client that mirrors the existing API interface
export const tauriApi = {
  get: <T>(command: string, args?: Record<string, unknown>) =>
    tauriRequest<T>(command, args),
  post: <T>(command: string, body: unknown) =>
    tauriRequest<T>(command, { input: body }),
  patch: <T>(command: string, body: unknown) =>
    tauriRequest<T>(command, { input: body }),
  delete: <T>(command: string, args?: Record<string, unknown>) =>
    tauriRequest<T>(command, args),
};

// Companies API
export const tauriCompaniesApi = {
  list: () => tauriApi.get<import("@cohalo/shared").Company[]>("get_companies"),
  get: (id: string) => tauriApi.get<import("@cohalo/shared").Company>("get_company", { id }),
  create: (data: {
    name: string;
    description?: string | null;
    templateKey?: string;
    workspacePath?: string | null;
  }) => tauriApi.post<import("@cohalo/shared").Company>("create_company", data),
  update: (id: string, data: Partial<import("@cohalo/shared").Company>) =>
    tauriApi.patch<import("@cohalo/shared").Company>("update_company", { id, input: data }),
  delete: (id: string) => tauriApi.delete<{ ok: true }>("delete_company", { id }),
};

// Agents API
export const tauriAgentsApi = {
  list: (companyId: string) =>
    tauriApi.get<import("@cohalo/shared").Agent[]>("get_agents", { companyId }),
  get: (id: string) => tauriApi.get<import("@cohalo/shared").Agent>("get_agent", { id }),
  create: (data: {
    companyId: string;
    name: string;
    role?: string;
    title?: string;
    icon?: string;
    adapterType?: string;
    adapterConfig?: Record<string, unknown>;
    systemPrompt?: string;
    reportsTo?: string;
  }) => tauriApi.post<import("@cohalo/shared").Agent>("create_agent", data),
  update: (id: string, data: Record<string, unknown>) =>
    tauriApi.patch<import("@cohalo/shared").Agent>("update_agent", { id, input: data }),
  delete: (id: string) => tauriApi.delete<{ ok: true }>("delete_agent", { id }),
};

// Projects API
export const tauriProjectsApi = {
  list: (companyId: string) =>
    tauriApi.get<import("@cohalo/shared").Project[]>("get_projects", { companyId }),
  get: (id: string) => tauriApi.get<import("@cohalo/shared").Project>("get_project", { id }),
  create: (data: {
    companyId: string;
    name: string;
    description?: string;
    goalId?: string;
    leadAgentId?: string;
    targetDate?: string;
    color?: string;
  }) => tauriApi.post<import("@cohalo/shared").Project>("create_project", data),
  update: (id: string, data: Record<string, unknown>) =>
    tauriApi.patch<import("@cohalo/shared").Project>("update_project", { id, input: data }),
  delete: (id: string) => tauriApi.delete<{ ok: true }>("delete_project", { id }),
  archive: (id: string) => tauriApi.post<import("@cohalo/shared").Project>("archive_project", { id }),
};

// Issues API
export const tauriIssuesApi = {
  list: (companyId: string) =>
    tauriApi.get<import("@cohalo/shared").Issue[]>("get_issues", { companyId }),
  get: (id: string) => tauriApi.get<import("@cohalo/shared").Issue>("get_issue", { id }),
  create: (data: {
    companyId: string;
    projectId?: string;
    goalId?: string;
    parentId?: string;
    title: string;
    description?: string;
    priority?: string;
    assigneeAgentId?: string;
    billingCode?: string;
  }) => tauriApi.post<import("@cohalo/shared").Issue>("create_issue", data),
  update: (id: string, data: Record<string, unknown>) =>
    tauriApi.patch<import("@cohalo/shared").Issue>("update_issue", { id, input: data }),
  delete: (id: string) => tauriApi.delete<{ ok: true }>("delete_issue", { id }),
};

// Skills API
export const tauriSkillsApi = {
  list: () => tauriApi.get<import("@cohalo/shared").Skill[]>("get_skills"),
  get: (id: string) => tauriApi.get<import("@cohalo/shared").Skill>("get_skill", { id }),
};

// Goals API
export const tauriGoalsApi = {
  list: (companyId: string) =>
    tauriApi.get<import("@cohalo/shared").Goal[]>("get_goals", { companyId }),
  create: (data: {
    companyId: string;
    name: string;
    description?: string;
    targetDate?: string;
  }) => tauriApi.post<import("@cohalo/shared").Goal>("create_goal", data),
};

// Meetings API
export const tauriMeetingsApi = {
  list: (companyId: string) =>
    tauriApi.get<import("@cohalo/shared").Meeting[]>("get_meetings", { companyId }),
  create: (data: { companyId: string; title: string }) =>
    tauriApi.post<import("@cohalo/shared").Meeting>("create_meeting", data),
};

// Chat API
export const tauriChatApi = {
  list: (companyId: string) =>
    tauriApi.get<import("@cohalo/shared").ChatMessage[]>("get_chat_messages", { companyId }),
  create: (data: {
    companyId: string;
    agentId?: string;
    role: string;
    content: string;
    parentId?: string;
  }) => tauriApi.post<import("@cohalo/shared").ChatMessage>("create_chat_message", data),
};

// Documents API
export const tauriDocumentsApi = {
  list: (companyId: string) =>
    tauriApi.get<import("@cohalo/shared").CompanyDocument[]>("get_documents", { companyId }),
  create: (data: { companyId: string; title: string; slug?: string }) =>
    tauriApi.post<import("@cohalo/shared").CompanyDocument>("create_document", data),
};
