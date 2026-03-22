// Runtime types for Tauri process management

export interface ProcessConfig {
  command: string;
  args: string[];
  cwd: string;
  env: Record<string, string>;
  timeoutSec?: number;
  stdin?: string;
  maxOutputBytes?: number;
}

export interface ProcessResult {
  exitCode: number | null;
  signal: string | null;
  timedOut: boolean;
  stdout: string;
  stderr: string;
  stdoutTruncated: boolean;
  stderrTruncated: boolean;
}

export interface ProcessInfo {
  id: string;
  companyId: string;
  agentId: string;
  status: "pending" | "running" | "completed" | "failed" | "cancelled" | "timeout";
  startedAt: string;
  completedAt: string | null;
  pid: number | null;
}

export interface StreamChunk {
  runId: string;
  stream: "stdout" | "stderr";
  content: string;
  timestamp: string;
}
