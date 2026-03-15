import type {
  WorkflowPack,
  WorkflowPackKey,
  CreateWorkflowPack,
  UpdateWorkflowPack,
} from "@paperclipai/shared";
import { api } from "./client";

export interface ClassifyTaskResult {
  packKey: WorkflowPackKey;
  pack: WorkflowPack | null;
}

export interface ProjectDefaultPack {
  defaultPackKey: WorkflowPackKey | null;
  pack: WorkflowPack | null;
}

export interface InitializeResult {
  initialized: number;
  packs: WorkflowPack[];
}

export const workflowPacksApi = {
  // Initialize built-in packs
  initialize: () => api.post<InitializeResult>("/workflow-packs/initialize", {}),

  // List all workflow packs
  list: () => api.get<WorkflowPack[]>("/workflow-packs"),

  // Get by key
  getByKey: (key: WorkflowPackKey) =>
    api.get<WorkflowPack>(`/workflow-packs/key/${encodeURIComponent(key)}`),

  // Get by ID
  get: (id: string) =>
    api.get<WorkflowPack>(`/workflow-packs/${encodeURIComponent(id)}`),

  // Custom pack CRUD
  create: (data: CreateWorkflowPack) =>
    api.post<WorkflowPack>("/workflow-packs", data),
  update: (id: string, data: UpdateWorkflowPack) =>
    api.patch<WorkflowPack>(`/workflow-packs/${encodeURIComponent(id)}`, data),
  delete: (id: string) =>
    api.delete<{ ok: true }>(`/workflow-packs/${encodeURIComponent(id)}`),

  // Project default pack
  getProjectDefaultPack: (projectId: string) =>
    api.get<ProjectDefaultPack>(`/projects/${encodeURIComponent(projectId)}/default-pack`),
  setProjectDefaultPack: (projectId: string, defaultPackKey: WorkflowPackKey | null) =>
    api.patch<{ defaultPackKey: WorkflowPackKey | null }>(
      `/projects/${encodeURIComponent(projectId)}/default-pack`,
      { defaultPackKey }
    ),

  // Task classification
  classify: (taskDescription: string, projectId?: string) =>
    api.post<ClassifyTaskResult>("/workflow-packs/classify", {
      taskDescription,
      projectId,
    }),
};
