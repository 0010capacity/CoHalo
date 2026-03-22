// Heartbeat types for Tauri heartbeat runs

export interface HeartbeatRun {
  id: string;
  companyId: string;
  agentId: string;
  status: string;
  invocationSource: string | null;
  wakeupRequestId: string | null;
  taskKey: string | null;
  exitCode: number | null;
  sessionIdBefore: string | null;
  sessionIdAfter: string | null;
  usageJson: string | null;
  costCents: number;
  contextSnapshot: string | null;
  startedAt: string | null;
  completedAt: string | null;
  error: string | null;
  createdAt: string;
}

export interface HeartbeatRunEvent {
  id: string;
  runId: string;
  seq: number;
  eventType: string;
  stream: string | null;
  content: string | null;
  payload: string | null;
  createdAt: string;
}

export interface AgentRuntimeState {
  id: string;
  agentId: string;
  companyId: string;
  status: string;
  currentRunId: string | null;
  lastRunAt: string | null;
  lastRunStatus: string | null;
  consecutiveFailures: number;
  totalRuns: number;
  totalCostCents: number;
  sessionParams: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AgentTaskSession {
  id: string;
  agentId: string;
  taskKey: string;
  sessionParams: string;
  displayId: string | null;
  lastUsedAt: string;
  createdAt: string;
}

export interface CreateHeartbeatRunEvent {
  runId: string;
  eventType: string;
  stream?: string;
  content?: string;
  payload?: string;
}
