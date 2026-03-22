// Wakeup types for Tauri wakeup requests

export interface AgentWakeupRequest {
  id: string;
  companyId: string;
  agentId: string;
  source: string;
  triggerDetail: string | null;
  reason: string | null;
  payload: string | null;
  status: string;
  coalescedCount: number;
  idempotencyKey: string | null;
  runId: string | null;
  requestedAt: string;
  claimedAt: string | null;
  finishedAt: string | null;
  error: string | null;
}

export interface CreateWakeupRequest {
  companyId: string;
  agentId: string;
  source: string;
  triggerDetail?: string;
  reason?: string;
  payload?: string;
  idempotencyKey?: string;
}

export interface WakeupRequestResult {
  status: "created" | "coalesced" | "skipped";
  requestId: string | null;
  message: string | null;
}

export interface WakeupProcessResult {
  requestId: string;
  agentId: string;
  status: "started" | "skipped" | "failed";
  runId: string | null;
  error: string | null;
}
