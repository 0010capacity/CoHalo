import type { HeartbeatRun, HeartbeatRunEvent, AgentRuntimeState, AgentTaskSession } from "@/lib/shared";
import { api, isTauri } from "./client";
import { invoke } from "@tauri-apps/api/core";

export interface ActiveRunForIssue extends HeartbeatRun {
  agentId: string;
  agentName: string;
  adapterType: string;
}

export interface LiveRunForIssue {
  id: string;
  status: string;
  invocationSource: string;
  triggerDetail: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
  agentId: string;
  agentName: string;
  adapterType: string;
  issueId?: string | null;
}

export interface CreateHeartbeatRunEventInput {
  runId: string;
  eventType: string;
  stream: string | null;
  content: string | null;
  payload: Record<string, unknown> | null;
}

export const heartbeatsApi = {
  list: (companyId: string, agentId?: string, limit?: number) => {
    if (isTauri()) {
      return invoke<HeartbeatRun[]>("get_heartbeat_runs", {
        companyId,
        agentId: agentId ?? null,
        limit: limit ?? 50,
      });
    }
    const searchParams = new URLSearchParams();
    if (agentId) searchParams.set("agentId", agentId);
    if (limit) searchParams.set("limit", String(limit));
    const qs = searchParams.toString();
    return api.get<HeartbeatRun[]>(`/companies/${companyId}/heartbeat-runs${qs ? `?${qs}` : ""}`);
  },

  get: (id: string) => {
    if (isTauri()) {
      return invoke<HeartbeatRun>("get_heartbeat_run", { id });
    }
    return api.get<HeartbeatRun>(`/heartbeat-runs/${id}`);
  },

  events: (runId: string, afterSeq = 0, limit = 200) => {
    if (isTauri()) {
      return invoke<HeartbeatRunEvent[]>("get_heartbeat_run_events", {
        runId,
        afterSeq: afterSeq > 0 ? afterSeq : null,
        limit,
      });
    }
    return api.get<HeartbeatRunEvent[]>(
      `/heartbeat-runs/${runId}/events?afterSeq=${encodeURIComponent(String(afterSeq))}&limit=${encodeURIComponent(String(limit))}`,
    );
  },

  cancel: (runId: string) => {
    if (isTauri()) {
      return invoke<void>("cancel_heartbeat_run", { id: runId });
    }
    return api.post<void>(`/heartbeat-runs/${runId}/cancel`, {});
  },

  getRuntimeState: (agentId: string) => {
    if (isTauri()) {
      return invoke<AgentRuntimeState | null>("get_agent_runtime_state", { agentId });
    }
    return api.get<AgentRuntimeState | null>(`/agents/${agentId}/runtime-state`);
  },

  resetSession: (agentId: string, taskKey?: string | null) => {
    if (isTauri()) {
      return invoke<void>("reset_agent_session", { agentId, taskKey: taskKey ?? null });
    }
    return api.post<void>(`/agents/${agentId}/runtime-state/reset-session`, { taskKey: taskKey ?? null });
  },

  getTaskSessions: (agentId: string) => {
    if (isTauri()) {
      return invoke<AgentTaskSession[]>("get_agent_task_sessions", { agentId });
    }
    return api.get<AgentTaskSession[]>(`/agents/${agentId}/task-sessions`);
  },

  setTaskSession: (agentId: string, taskKey: string, sessionParams: string, displayId?: string) => {
    if (isTauri()) {
      return invoke<AgentTaskSession>("set_agent_task_session", { agentId, taskKey, sessionParams, displayId: displayId ?? null });
    }
    return api.post<AgentTaskSession>(`/agents/${agentId}/task-sessions`, { taskKey, sessionParams, displayId });
  },

  createEvent: (input: CreateHeartbeatRunEventInput) => {
    if (isTauri()) {
      return invoke<HeartbeatRunEvent>("create_heartbeat_run_event", {
        runId: input.runId,
        eventType: input.eventType,
        stream: input.stream,
        content: input.content,
        payload: input.payload,
      });
    }
    return api.post<HeartbeatRunEvent>(`/heartbeat-runs/${input.runId}/events`, input);
  },

  // These don't have Rust backends yet - HTTP only
  log: (runId: string, offset = 0, limitBytes = 256000) =>
    api.get<{ runId: string; store: string; logRef: string; content: string; nextOffset?: number }>(
      `/heartbeat-runs/${runId}/log?offset=${encodeURIComponent(String(offset))}&limitBytes=${encodeURIComponent(String(limitBytes))}`,
    ),
  liveRunsForIssue: (issueId: string) => {
    if (isTauri()) {
      return invoke<LiveRunForIssue[]>("get_live_runs_for_issue", { issueId });
    }
    return api.get<LiveRunForIssue[]>(`/issues/${issueId}/live-runs`);
  },
  activeRunForIssue: (issueId: string) => {
    if (isTauri()) {
      return invoke<LiveRunForIssue | null>("get_active_run_for_issue", { issueId });
    }
    return api.get<LiveRunForIssue | null>(`/issues/${issueId}/active-run`);
  },
  liveRunsForCompany: (companyId: string, minCount?: number) => {
    if (isTauri()) {
      return invoke<LiveRunForIssue[]>("get_live_runs_for_company", { companyId, minCount: minCount ?? null });
    }
    return api.get<LiveRunForIssue[]>(`/companies/${companyId}/live-runs${minCount ? `?minCount=${minCount}` : ""}`);
  },
};
