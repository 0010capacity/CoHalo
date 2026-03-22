import type { Project, ProjectWorkspace } from "@/lib/shared";
import { api, isTauri } from "./client";
import { invoke } from "@tauri-apps/api/core";

function withCompanyScope(path: string, companyId?: string) {
  if (!companyId) return path;
  const separator = path.includes("?") ? "&" : "?";
  return `${path}${separator}companyId=${encodeURIComponent(companyId)}`;
}

function projectPath(id: string, companyId?: string, suffix = "") {
  return withCompanyScope(`/projects/${encodeURIComponent(id)}${suffix}`, companyId);
}

export const projectsApi = {
  list: (companyId: string) => {
    if (isTauri()) {
      return api.get<Project[]>(`/companies/${companyId}/projects`, "get_projects", { companyId });
    }
    return api.get<Project[]>(`/companies/${companyId}/projects`);
  },
  get: (id: string, companyId?: string) => {
    if (isTauri()) {
      return api.get<Project>(projectPath(id, companyId), "get_project", { id });
    }
    return api.get<Project>(projectPath(id, companyId));
  },
  create: (companyId: string, data: Record<string, unknown>) => {
    if (isTauri()) {
      return api.post<Project>(
        `/companies/${companyId}/projects`,
        data,
        "create_project",
        { input: { company_id: companyId, ...data } },
      );
    }
    return api.post<Project>(`/companies/${companyId}/projects`, data);
  },
  update: (id: string, data: Record<string, unknown>, companyId?: string) => {
    if (isTauri()) {
      return api.patch<Project>(projectPath(id, companyId), data, "update_project", { id, input: data });
    }
    return api.patch<Project>(projectPath(id, companyId), data);
  },
  listWorkspaces: (projectId: string, companyId?: string) =>
    api.get<ProjectWorkspace[]>(projectPath(projectId, companyId, "/workspaces")),
  createWorkspace: (projectId: string, data: Record<string, unknown>, companyId?: string) =>
    api.post<ProjectWorkspace>(projectPath(projectId, companyId, "/workspaces"), data),
  updateWorkspace: (projectId: string, workspaceId: string, data: Record<string, unknown>, companyId?: string) =>
    api.patch<ProjectWorkspace>(
      projectPath(projectId, companyId, `/workspaces/${encodeURIComponent(workspaceId)}`),
      data,
    ),
  removeWorkspace: (projectId: string, workspaceId: string, companyId?: string) =>
    api.delete<ProjectWorkspace>(projectPath(projectId, companyId, `/workspaces/${encodeURIComponent(workspaceId)}`)),
  remove: (id: string, companyId?: string) => {
    if (isTauri()) {
      return api.delete<Project>(projectPath(id, companyId), "delete_project", { id });
    }
    return api.delete<Project>(projectPath(id, companyId));
  },
  archive: (id: string) => {
    if (isTauri()) {
      return invoke<Project>("archive_project", { id });
    }
    return api.post<Project>(`/projects/${encodeURIComponent(id)}/archive`, {});
  },
};
