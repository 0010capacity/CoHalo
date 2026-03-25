import { api, isTauri } from "./client";

// Types for skill learning - TODO: move to @cohalo/shared
export type SkillLearnProvider = "github" | "clawhub" | "npm" | "local";
export type SkillLearnStatus = "queued" | "running" | "succeeded" | "failed";

export interface SkillLearnJob {
  id: string;
  repo: string;
  skillId: string | null;
  providers: SkillLearnProvider[];
  status: SkillLearnStatus;
  error: string | null;
  command?: string;
  logTail?: string[];
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
}

export interface SkillLearnJobsResult {
  jobs: SkillLearnJob[];
}

export interface CreateSkillLearnInput {
  repo: string;
  skillId?: string;
  providers: SkillLearnProvider[];
  agentIds?: string[];
}

export interface SkillLearningHistoryParams {
  limit?: number;
  offset?: number;
  provider?: string;
  repo?: string;
  skillId?: string;
  status?: SkillLearnStatus;
  from?: string;
  to?: string;
}

export interface SkillLearningHistoryResult {
  history: SkillLearnJob[];
}

export interface InstalledSkill {
  name: string;
  path: string;
  scope: "project" | "global";
  agents: string[];
}

export interface InstalledSkillsResult {
  skills: InstalledSkill[];
}

export interface SyncResult {
  synced: number;
  skills: InstalledSkill[];
}

export const skillLearningApi = {
  // Create a new learning job
  learn: (input: CreateSkillLearnInput) => {
    if (isTauri()) {
      // Stub: skill-learning not yet implemented in Tauri backend
      const job: SkillLearnJob = {
        id: "",
        repo: input.repo,
        skillId: input.skillId ?? null,
        providers: input.providers,
        status: "queued",
        error: null,
        createdAt: new Date().toISOString(),
        startedAt: null,
        completedAt: null,
      };
      return Promise.resolve(job);
    }
    return api.post<SkillLearnJob>("/skill-learning/learn", input);
  },

  // Get a specific job
  getJob: (jobId: string) =>
    api.get<SkillLearnJob>(`/skill-learning/jobs/${encodeURIComponent(jobId)}`),

  // List all active jobs
  listJobs: () =>
    api.get<{ jobs: SkillLearnJob[] }>("/skill-learning/jobs"),

  // Get history
  getHistory: (params: SkillLearningHistoryParams = {}) => {
    const searchParams = new URLSearchParams();
    if (params.limit) searchParams.set("limit", String(params.limit));
    if (params.offset) searchParams.set("offset", String(params.offset));
    if (params.provider) searchParams.set("provider", params.provider);
    if (params.repo) searchParams.set("repo", params.repo);
    if (params.skillId) searchParams.set("skillId", params.skillId);
    if (params.status) searchParams.set("status", params.status);
    if (params.from) searchParams.set("from", params.from);
    if (params.to) searchParams.set("to", params.to);

    const query = searchParams.toString();
    return api.get<SkillLearningHistoryResult>(
      `/skill-learning/history${query ? `?${query}` : ""}`
    );
  },

  // Prune old jobs
  pruneJobs: () =>
    api.post<{ ok: boolean }>("/skill-learning/prune", {}),

  // List installed skills from the skills CLI
  listInstalled: () =>
    api.get<InstalledSkillsResult>("/skill-learning/installed"),

  // Sync installed skills to database
  syncInstalled: () => {
    if (isTauri()) {
      // Stub: skill-learning sync not yet implemented in Tauri backend
      return Promise.resolve({ synced: 0, skills: [] });
    }
    return api.post<SyncResult>("/skill-learning/sync", {});
  },
};
