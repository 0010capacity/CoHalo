import type {
  Agent,
  AdapterEnvironmentTestResult,
  AgentRuntimeState,
  AgentTaskSession,
  HeartbeatRun,
  Approval,
  AgentConfigRevision,
} from "@/lib/shared";
import { isUuidLike, normalizeAgentUrlKey } from "@/lib/shared";
import { ApiError, api, isTauri } from "./client";
import { invoke } from "@tauri-apps/api/core";

export interface AdapterModel {
  id: string;
  label: string;
}

export interface ClaudeLoginResult {
  exitCode: number | null;
  signal: string | null;
  timedOut: boolean;
  loginUrl: string | null;
  stdout: string;
  stderr: string;
}

export interface OrgNode {
  id: string;
  name: string;
  role: string;
  status: string;
  reports: OrgNode[];
}

export interface AgentHireResponse {
  agent: Agent;
  approval: Approval | null;
}

function withCompanyScope(path: string, companyId?: string) {
  if (!companyId) return path;
  const separator = path.includes("?") ? "&" : "?";
  return `${path}${separator}companyId=${encodeURIComponent(companyId)}`;
}

function agentPath(id: string, companyId?: string, suffix = "") {
  return withCompanyScope(`/agents/${encodeURIComponent(id)}${suffix}`, companyId);
}

export const agentsApi = {
  list: (companyId: string) => {
    if (isTauri()) {
      return api.get<Agent[]>(`/companies/${companyId}/agents`, "get_agents", { companyId });
    }
    return api.get<Agent[]>(`/companies/${companyId}/agents`);
  },
  org: (companyId: string) => api.get<OrgNode[]>(`/companies/${companyId}/org`),
  listConfigurations: (companyId: string) =>
    api.get<Record<string, unknown>[]>(`/companies/${companyId}/agent-configurations`),
  get: async (id: string, companyId?: string) => {
    if (isTauri()) {
      return api.get<Agent>(agentPath(id, companyId), "get_agent", { id });
    }
    try {
      return await api.get<Agent>(agentPath(id, companyId));
    } catch (error) {
      // Backward-compat fallback: if backend shortname lookup reports ambiguity,
      // resolve using company agent list while ignoring terminated agents.
      if (
        !(error instanceof ApiError) ||
        error.status !== 409 ||
        !companyId ||
        isUuidLike(id)
      ) {
        throw error;
      }

      const urlKey = normalizeAgentUrlKey(id);
      if (!urlKey) throw error;

      const agents = await api.get<Agent[]>(`/companies/${companyId}/agents`);
      const matches = agents.filter(
        (agent) => agent.status !== "terminated" && normalizeAgentUrlKey(agent.urlKey) === urlKey,
      );
      if (matches.length !== 1) throw error;
      return api.get<Agent>(agentPath(matches[0]!.id, companyId));
    }
  },
  getConfiguration: (id: string, companyId?: string) =>
    api.get<Record<string, unknown>>(agentPath(id, companyId, "/configuration")),
  listConfigRevisions: (id: string, companyId?: string) => {
    if (isTauri()) {
      return invoke<AgentConfigRevision[]>("list_agent_config_revisions", { agentId: id });
    }
    return api.get<AgentConfigRevision[]>(agentPath(id, companyId, "/config-revisions"));
  },
  getConfigRevision: (id: string, revisionId: string, companyId?: string) => {
    if (isTauri()) {
      return invoke<AgentConfigRevision>("get_agent_config_revision", { id: revisionId });
    }
    return api.get<AgentConfigRevision>(agentPath(id, companyId, `/config-revisions/${revisionId}`));
  },
  rollbackConfigRevision: (id: string, revisionId: string, companyId?: string) => {
    if (isTauri()) {
      return invoke<Agent>("restore_agent_config_revision", { id: revisionId });
    }
    return api.post<Agent>(agentPath(id, companyId, `/config-revisions/${revisionId}/rollback`), {});
  },
  create: (companyId: string, data: Record<string, unknown>) => {
    if (isTauri()) {
      return api.post<Agent>(
        `/companies/${companyId}/agents`,
        data,
        "create_agent",
        { input: { company_id: companyId, ...data } },
      );
    }
    return api.post<Agent>(`/companies/${companyId}/agents`, data);
  },
  hire: (companyId: string, data: Record<string, unknown>) =>
    api.post<AgentHireResponse>(`/companies/${companyId}/agent-hires`, data),
  update: (id: string, data: Record<string, unknown>, companyId?: string) => {
    if (isTauri()) {
      return api.patch<Agent>(agentPath(id, companyId), data, "update_agent", { id, input: data });
    }
    return api.patch<Agent>(agentPath(id, companyId), data);
  },
  updatePermissions: (id: string, data: { canCreateAgents: boolean }, companyId?: string) =>
    api.patch<Agent>(agentPath(id, companyId, "/permissions"), data),
  pause: (id: string, companyId?: string) => api.post<Agent>(agentPath(id, companyId, "/pause"), {}),
  resume: (id: string, companyId?: string) => api.post<Agent>(agentPath(id, companyId, "/resume"), {}),
  terminate: (id: string, companyId?: string) => api.post<Agent>(agentPath(id, companyId, "/terminate"), {}),
  remove: (id: string, companyId?: string) => {
    if (isTauri()) {
      return api.delete<{ ok: true }>(agentPath(id, companyId), "delete_agent", { id });
    }
    return api.delete<{ ok: true }>(agentPath(id, companyId));
  },
  runtimeState: (id: string, companyId?: string) => {
    if (isTauri()) {
      return invoke<AgentRuntimeState | null>("get_agent_runtime_state", { agentId: id });
    }
    return api.get<AgentRuntimeState>(agentPath(id, companyId, "/runtime-state"));
  },
  taskSessions: (id: string, companyId?: string) => {
    if (isTauri()) {
      return invoke<AgentTaskSession[]>("get_agent_task_sessions", { agentId: id });
    }
    return api.get<AgentTaskSession[]>(agentPath(id, companyId, "/task-sessions"));
  },
  resetSession: (id: string, taskKey?: string | null, companyId?: string) => {
    if (isTauri()) {
      return invoke<void>("reset_agent_session", { agentId: id, taskKey: taskKey ?? null });
    }
    return api.post<void>(agentPath(id, companyId, "/runtime-state/reset-session"), { taskKey: taskKey ?? null });
  },
  adapterModels: async (companyId: string, type: string): Promise<AdapterModel[]> => {
    if (isTauri()) {
      return invoke<AdapterModel[]>("get_adapter_models", { adapterType: type });
    }
    return api.get<AdapterModel[]>(
      `/companies/${encodeURIComponent(companyId)}/adapters/${encodeURIComponent(type)}/models`,
    );
  },
  globalAdapterModels: async (type: string): Promise<AdapterModel[]> => {
    if (isTauri()) {
      return invoke<AdapterModel[]>("get_adapter_models", { adapterType: type });
    }
    return api.get<AdapterModel[]>(`/adapters/${encodeURIComponent(type)}/models`);
  },
  testEnvironment: (
    companyId: string,
    type: string,
    data: { adapterConfig: Record<string, unknown> },
  ) => {
    if (isTauri()) {
      return invoke<AdapterEnvironmentTestResult>("test_adapter_environment", {
        adapterType: type,
        config: data.adapterConfig,
      });
    }
    return api.post<AdapterEnvironmentTestResult>(
      `/companies/${companyId}/adapters/${type}/test-environment`,
      data,
    );
  },
  globalTestEnvironment: (
    type: string,
    data: { adapterConfig: Record<string, unknown> },
  ) => {
    if (isTauri()) {
      return invoke<AdapterEnvironmentTestResult>("test_adapter_environment", {
        adapterType: type,
        config: data.adapterConfig,
      });
    }
    return api.post<AdapterEnvironmentTestResult>(
      `/adapters/${type}/test-environment`,
      data,
    );
  },
  invoke: (id: string, companyId?: string) => {
    if (isTauri()) {
      return invoke<HeartbeatRun>("invoke_agent", { agentId: id });
    }
    return api.post<HeartbeatRun>(agentPath(id, companyId, "/heartbeat/invoke"), {});
  },

  startInvocation: (id: string, input?: string, taskKey?: string) => {
    if (isTauri()) {
      return invoke<{ runId: string; agentId: string; companyId: string }>("start_agent_invocation", {
        agentId: id,
        input: input ?? null,
        taskKey: taskKey ?? null,
      });
    }
    return api.post<{ runId: string; agentId: string; companyId: string }>(`/agents/${id}/invocation/start`, { input, taskKey });
  },

  getInvocationStatus: (runId: string) => {
    if (isTauri()) {
      return invoke<{ runId: string; agentId: string; status: string; result: unknown }>("get_invocation_status", { runId });
    }
    return api.get<{ runId: string; agentId: string; status: string; result: unknown }>(`/heartbeat-runs/${runId}/invocation-status`);
  },
  wakeup: (
    id: string,
    data: {
      source?: "timer" | "assignment" | "on_demand" | "automation";
      triggerDetail?: "manual" | "ping" | "callback" | "system";
      reason?: string | null;
      payload?: Record<string, unknown> | null;
      idempotencyKey?: string | null;
    },
    companyId?: string,
  ) => {
    if (isTauri() && companyId) {
      return invoke<HeartbeatRun | { status: "skipped" }>("request_agent_wakeup", {
        input: {
          companyId,
          agentId: id,
          source: data.source ?? "on_demand",
          triggerDetail: data.triggerDetail ?? null,
          reason: data.reason ?? null,
          payload: data.payload ?? null,
          idempotencyKey: data.idempotencyKey ?? null,
        },
      });
    }
    return api.post<HeartbeatRun | { status: "skipped" }>(agentPath(id, companyId, "/wakeup"), data);
  },
  loginWithClaude: (id: string, companyId?: string) =>
    api.post<ClaudeLoginResult>(agentPath(id, companyId, "/claude-login"), {}),
  updateSecretarySettings: (
    id: string,
    data: { name?: string; tone?: string; language?: string },
    companyId?: string,
  ) => {
    if (isTauri()) {
      return invoke<Agent>("update_secretary_settings", { id, input: data });
    }
    return api.patch<Agent>(agentPath(id, companyId, "/secretary-settings"), data);
  },
  applyTemplate: (
    companyId: string,
    data: {
      templateKey: string;
      adapterType?: string;
      model?: string;
      adapterConfig?: Record<string, unknown>;
      dissolveExisting?: boolean;
    },
  ) => {
    if (isTauri()) {
      return invoke<{ created: Agent[]; errors: string[] }>("apply_template", {
        companyId,
        input: {
          template_key: data.templateKey,
          adapter_type: data.adapterType ?? null,
          adapter_config: data.adapterConfig ?? null,
        },
      });
    }
    return api.post<{ created: Agent[]; errors: string[] }>(
      `/companies/${companyId}/agents/batch-from-template`,
      data,
    );
  },
};
