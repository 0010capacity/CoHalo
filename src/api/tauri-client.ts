import { invoke } from "@tauri-apps/api/core";
import { isTauri } from "@/lib/utils";

// Re-export for backward compatibility
export { isTauri };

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
  list: () => tauriApi.get<import("@/lib/shared").Company[]>("get_companies"),
  get: (id: string) => tauriApi.get<import("@/lib/shared").Company>("get_company", { id }),
  create: (data: {
    name: string;
    description?: string | null;
    templateKey?: string;
    workspacePath?: string | null;
  }) => tauriApi.post<import("@/lib/shared").Company>("create_company", data),
  update: (id: string, data: Partial<import("@/lib/shared").Company>) =>
    tauriApi.patch<import("@/lib/shared").Company>("update_company", { id, input: data }),
  delete: (id: string) => tauriApi.delete<{ ok: true }>("delete_company", { id }),
};

// Agents API
export const tauriAgentsApi = {
  list: (companyId: string) =>
    tauriApi.get<import("@/lib/shared").Agent[]>("get_agents", { companyId }),
  get: (id: string) => tauriApi.get<import("@/lib/shared").Agent>("get_agent", { id }),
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
  }) => tauriApi.post<import("@/lib/shared").Agent>("create_agent", data),
  update: (id: string, data: Record<string, unknown>) =>
    tauriApi.patch<import("@/lib/shared").Agent>("update_agent", { id, input: data }),
  delete: (id: string) => tauriApi.delete<{ ok: true }>("delete_agent", { id }),
  // Non-blocking invocation
  startInvocation: (agentId: string, input?: string, taskKey?: string) =>
    tauriApi.post<import("./agent-types").InvocationHandle>("start_agent_invocation", {
      agentId,
      input,
      taskKey,
    }),
  getInvocationStatus: (runId: string) =>
    tauriApi.get<import("./agent-types").InvocationStatus>("get_invocation_status", { runId }),
  completeInvocation: (runId: string, result: import("./agent-types").InvokeAgentResult) =>
    tauriApi.post<void>("complete_invocation", { runId, result }),
};

// Projects API
export const tauriProjectsApi = {
  list: (companyId: string) =>
    tauriApi.get<import("@/lib/shared").Project[]>("get_projects", { companyId }),
  get: (id: string) => tauriApi.get<import("@/lib/shared").Project>("get_project", { id }),
  create: (data: {
    companyId: string;
    name: string;
    description?: string;
    goalId?: string;
    leadAgentId?: string;
    targetDate?: string;
    color?: string;
  }) => tauriApi.post<import("@/lib/shared").Project>("create_project", data),
  update: (id: string, data: Record<string, unknown>) =>
    tauriApi.patch<import("@/lib/shared").Project>("update_project", { id, input: data }),
  delete: (id: string) => tauriApi.delete<{ ok: true }>("delete_project", { id }),
  archive: (id: string) => tauriApi.post<import("@/lib/shared").Project>("archive_project", { id }),
};

// Issues API
export const tauriIssuesApi = {
  list: (companyId: string) =>
    tauriApi.get<import("@/lib/shared").Issue[]>("get_issues", { companyId }),
  get: (id: string) => tauriApi.get<import("@/lib/shared").Issue>("get_issue", { id }),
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
  }) => tauriApi.post<import("@/lib/shared").Issue>("create_issue", data),
  update: (id: string, data: Record<string, unknown>) =>
    tauriApi.patch<import("@/lib/shared").Issue>("update_issue", { id, input: data }),
  delete: (id: string) => tauriApi.delete<{ ok: true }>("delete_issue", { id }),
};

// Skills API
export const tauriSkillsApi = {
  list: () => tauriApi.get<import("@/lib/shared").Skill[]>("get_skills"),
  get: (id: string) => tauriApi.get<import("@/lib/shared").Skill>("get_skill", { id }),
};

// Goals API
export const tauriGoalsApi = {
  list: (companyId: string) =>
    tauriApi.get<import("@/lib/shared").Goal[]>("get_goals", { companyId }),
  create: (data: {
    companyId: string;
    name: string;
    description?: string;
    targetDate?: string;
  }) => tauriApi.post<import("@/lib/shared").Goal>("create_goal", data),
};

// Meetings API
export const tauriMeetingsApi = {
  list: (companyId: string) =>
    tauriApi.get<import("@/lib/shared").Meeting[]>("get_meetings", { companyId }),
  create: (data: { companyId: string; title: string }) =>
    tauriApi.post<import("@/lib/shared").Meeting>("create_meeting", data),
};

// Chat API
export const tauriChatApi = {
  list: (companyId: string) =>
    tauriApi.get<import("@/lib/shared").ChatMessage[]>("get_chat_messages", { companyId }),
  create: (data: {
    companyId: string;
    agentId?: string;
    role: string;
    content: string;
    parentId?: string;
  }) => tauriApi.post<import("@/lib/shared").ChatMessage>("create_chat_message", data),
};

// Documents API
export const tauriDocumentsApi = {
  list: (companyId: string) =>
    tauriApi.get<import("@/lib/shared").CompanyDocument[]>("get_documents", { companyId }),
  create: (data: { companyId: string; title: string; slug?: string }) =>
    tauriApi.post<import("@/lib/shared").CompanyDocument>("create_document", data),
};

// Runtime API (for process management)
export const tauriRuntimeApi = {
  testSpawnProcess: (command: string, args: string[], cwd?: string, timeoutSec?: number) =>
    tauriApi.post<import("./runtime-types").ProcessResult>("test_spawn_process", { command, args, cwd, timeoutSec }),
  spawnAgentProcess: (agentId: string, config: import("./runtime-types").ProcessConfig) =>
    tauriApi.post<import("./runtime-types").ProcessInfo>("spawn_agent_process", { agentId, config }),
  waitForProcess: (processId: string, timeoutSec?: number) =>
    tauriApi.post<import("./runtime-types").ProcessResult>("wait_for_process", { processId, timeoutSec }),
  cancelProcess: (processId: string) =>
    tauriApi.post<void>("cancel_process", { processId }),
  getProcessInfo: (processId: string) =>
    tauriApi.get<import("./runtime-types").ProcessInfo | null>("get_process_info", { processId }),
  listCompanyProcesses: (companyId: string) =>
    tauriApi.get<import("./runtime-types").ProcessInfo[]>("list_company_processes", { companyId }),
  listAgentProcesses: (agentId: string) =>
    tauriApi.get<import("./runtime-types").ProcessInfo[]>("list_agent_processes", { agentId }),
};

// Heartbeats API
export const tauriHeartbeatsApi = {
  listRuns: (companyId: string, agentId?: string, limit?: number) =>
    tauriApi.get<import("./heartbeat-types").HeartbeatRun[]>("get_heartbeat_runs", { companyId, agentId, limit }),
  getRun: (id: string) =>
    tauriApi.get<import("./heartbeat-types").HeartbeatRun>("get_heartbeat_run", { id }),
  getRunEvents: (runId: string, afterSeq?: number, limit?: number) =>
    tauriApi.get<import("./heartbeat-types").HeartbeatRunEvent[]>("get_heartbeat_run_events", { runId, afterSeq, limit }),
  cancelRun: (id: string) =>
    tauriApi.post<void>("cancel_heartbeat_run", { id }),
  getAgentRuntimeState: (agentId: string) =>
    tauriApi.get<import("./heartbeat-types").AgentRuntimeState | null>("get_agent_runtime_state", { agentId }),
  resetAgentSession: (agentId: string, taskKey?: string) =>
    tauriApi.post<void>("reset_agent_session", { agentId, taskKey }),
  getAgentTaskSessions: (agentId: string) =>
    tauriApi.get<import("./heartbeat-types").AgentTaskSession[]>("get_agent_task_sessions", { agentId }),
  setAgentTaskSession: (agentId: string, taskKey: string, sessionParams: string, displayId?: string) =>
    tauriApi.post<import("./heartbeat-types").AgentTaskSession>("set_agent_task_session", { agentId, taskKey, sessionParams, displayId }),
  createRunEvent: (input: import("./heartbeat-types").CreateHeartbeatRunEvent) =>
    tauriApi.post<import("./heartbeat-types").HeartbeatRunEvent>("create_heartbeat_run_event", {
      runId: input.runId,
      eventType: input.eventType,
      stream: input.stream,
      content: input.content,
      payload: input.payload,
    }),
};

// Wakeup API
export const tauriWakeupApi = {
  request: (input: import("./wakeup-types").CreateWakeupRequest) =>
    tauriApi.post<import("./wakeup-types").WakeupRequestResult>("request_agent_wakeup", {
      companyId: input.companyId,
      agentId: input.agentId,
      source: input.source,
      triggerDetail: input.triggerDetail,
      reason: input.reason,
      payload: input.payload,
      idempotencyKey: input.idempotencyKey,
    }),
  list: (agentId: string, status?: string, limit?: number) =>
    tauriApi.get<import("./wakeup-types").AgentWakeupRequest[]>("get_wakeup_requests", { agentId, status, limit }),
  listPending: (companyId: string, limit?: number) =>
    tauriApi.get<import("./wakeup-types").AgentWakeupRequest[]>("get_pending_wakeup_requests", { companyId, limit }),
  claim: (id: string) =>
    tauriApi.post<import("./wakeup-types").AgentWakeupRequest>("claim_wakeup_request", { id }),
  complete: (id: string, runId?: string, error?: string) =>
    tauriApi.post<void>("complete_wakeup_request", { id, runId, error }),
  cancel: (id: string) =>
    tauriApi.post<void>("cancel_wakeup_request", { id }),
  processQueue: (companyId: string, limit?: number) =>
    tauriApi.post<import("./wakeup-types").WakeupProcessResult[]>("process_wakeup_queue", { companyId, limit }),
};
