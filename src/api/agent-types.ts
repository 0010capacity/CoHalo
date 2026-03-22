// Agent invocation types for Tauri

export interface InvokeAgentResult {
  runId: string;
  agentId: string;
  companyId: string;
  status: string;
  output: string;
  sessionId: string | null;
  usage: TokenUsage | null;
  costCents: number | null;
  error: string | null;
}

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

export interface InvocationHandle {
  runId: string;
  agentId: string;
  companyId: string;
}

export interface InvocationStatus {
  runId: string;
  agentId: string;
  status: "pending" | "running" | "completed" | "failed" | "cancelled" | "timeout";
  startedAt: string;
  completedAt: string | null;
  result: InvokeAgentResult | null;
}
