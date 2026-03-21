import type { Skill, SkillWithAssignment, CreateSkill, UpdateSkill } from "@/lib/shared";
import { api, isTauri } from "./client";
import { invoke } from "@tauri-apps/api/core";

export interface AgentSkillAssignment {
  id: string;
  agentId: string;
  skillId: string;
  isEnabled: boolean;
  config: Record<string, unknown> | null;
  createdAt: Date;
}

export interface SkillRequirementCheckItem {
  type: "bin" | "env" | "config";
  name: string;
  status: "pass" | "fail" | "warn";
  message: string;
  hint?: string;
}

export interface SkillRequirementCheck {
  skillId: string;
  skillName: string;
  checks: SkillRequirementCheckItem[];
  overallStatus: "ready" | "partial" | "unavailable";
}

export interface AgentSkillsRequirementCheck {
  agentId: string;
  skills: SkillRequirementCheck[];
  overallStatus: "ready" | "partial" | "unavailable";
  readyCount: number;
  totalCount: number;
}

export interface SkillExportResult {
  skills: Array<{
    name: string;
    displayName: string;
    description: string;
    category: string;
    emoji: string | null;
    homepage: string | null;
    requiresBins: string[];
    requiresEnv: string[];
    install: unknown;
    content: string | null;
  }>;
  exportedAt: string;
}

export interface SkillImportResult {
  imported: string[];
  skipped: Array<{ name: string; reason: string }>;
  errors: Array<{ name: string; error: string }>;
}

export const skillsApi = {
  list: () => {
    if (isTauri()) {
      return invoke<Skill[]>("get_skills");
    }
    return api.get<Skill[]>("/skills");
  },

  listByCategory: (category: string) =>
    api.get<Skill[]>(`/skills/category/${encodeURIComponent(category)}`),

  get: (id: string) => {
    if (isTauri()) {
      return invoke<Skill>("get_skill", { id });
    }
    return api.get<Skill>(`/skills/${encodeURIComponent(id)}`);
  },

  // Custom skill CRUD
  create: (data: CreateSkill) => {
    if (isTauri()) {
      return invoke<Skill>("create_skill", { input: data });
    }
    return api.post<Skill>("/skills", data);
  },

  update: (id: string, data: UpdateSkill) => {
    if (isTauri()) {
      return invoke<Skill>("update_skill", { id, input: data });
    }
    return api.patch<Skill>(`/skills/${encodeURIComponent(id)}`, data);
  },

  delete: (id: string) => {
    if (isTauri()) {
      return invoke<{ ok: true }>("delete_skill", { id });
    }
    return api.delete<{ ok: true }>(`/skills/${encodeURIComponent(id)}`);
  },

  // Agent skill assignments
  listForAgent: (agentId: string) => {
    if (isTauri()) {
      return invoke<AgentSkillAssignment[]>("list_agent_skills", { agentId });
    }
    return api.get<SkillWithAssignment[]>(`/agents/${encodeURIComponent(agentId)}/skills`);
  },

  listWithUnassigned: (agentId: string) =>
    api.get<SkillWithAssignment[]>(`/agents/${encodeURIComponent(agentId)}/skills/with-unassigned`),

  assign: (agentId: string, skillId: string, config?: Record<string, unknown>) => {
    if (isTauri()) {
      return invoke<AgentSkillAssignment>("assign_skill", { agentId, skillId, config: config ?? null });
    }
    return api.post<AgentSkillAssignment>(`/agents/${encodeURIComponent(agentId)}/skills/${encodeURIComponent(skillId)}`, {
      config,
    });
  },

  updateConfig: (agentId: string, skillId: string, config: Record<string, unknown>) => {
    if (isTauri()) {
      return invoke<AgentSkillAssignment>("update_agent_skill_config", { agentId, skillId, config });
    }
    return api.patch<AgentSkillAssignment>(
      `/agents/${encodeURIComponent(agentId)}/skills/${encodeURIComponent(skillId)}`,
      { config },
    );
  },

  toggleEnabled: (agentId: string, skillId: string, enabled: boolean) =>
    api.patch<AgentSkillAssignment>(
      `/agents/${encodeURIComponent(agentId)}/skills/${encodeURIComponent(skillId)}/enabled`,
      { enabled },
    ),

  unassign: (agentId: string, skillId: string) => {
    if (isTauri()) {
      return invoke<{ ok: true }>("unassign_skill", { agentId, skillId });
    }
    return api.delete<{ ok: true }>(`/agents/${encodeURIComponent(agentId)}/skills/${encodeURIComponent(skillId)}`);
  },

  // Batch operations
  batchAssign: (agentId: string, skillIds: string[]) =>
    api.post<AgentSkillAssignment[]>(`/agents/${encodeURIComponent(agentId)}/skills/batch-assign`, { skillIds }),
  batchUnassign: (agentId: string, skillIds: string[]) =>
    api.post<{ count: number }>(`/agents/${encodeURIComponent(agentId)}/skills/batch-unassign`, { skillIds }),

  // Requirements checking
  checkSkillRequirements: (skillId: string, env?: Record<string, string>) =>
    api.get<SkillRequirementCheck>(
      `/skills/${encodeURIComponent(skillId)}/requirements${env ? `?env=${encodeURIComponent(JSON.stringify(env))}` : ""}`
    ),
  checkAgentSkillsRequirements: (agentId: string, env?: Record<string, string>) =>
    api.get<AgentSkillsRequirementCheck>(
      `/agents/${encodeURIComponent(agentId)}/skills/requirements${env ? `?env=${encodeURIComponent(JSON.stringify(env))}` : ""}`
    ),

  // Import/Export
  export: (skillIds: string[]) =>
    api.post<SkillExportResult>("/skills/export", { skillIds }),
  import: (skills: Array<CreateSkill>) =>
    api.post<SkillImportResult>("/skills/import", { skills }),
};
