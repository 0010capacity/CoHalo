import type { ActivityEvent } from "@/lib/shared";
import { api, isTauri } from "./client";
import { invoke } from "@tauri-apps/api/core";

export interface RunForIssue {
  runId: string;
  status: string;
  agentId: string;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
  invocationSource: string;
  usageJson: Record<string, unknown> | null;
  resultJson: Record<string, unknown> | null;
}

export interface IssueForRun {
  issueId: string;
  identifier: string | null;
  title: string;
  status: string;
  priority: string;
}

export const activityApi = {
  list: (companyId: string, options?: { limit?: number; entityType?: string }) => {
    if (isTauri()) {
      return invoke<ActivityEvent[]>("list_activities", {
        companyId,
        limit: options?.limit ?? null,
        entityType: options?.entityType ?? null,
        entityId: null,
      });
    }
    const params = new URLSearchParams();
    if (options?.limit) params.set("limit", String(options.limit));
    if (options?.entityType) params.set("entityType", options.entityType);
    const qs = params.toString();
    return api.get<ActivityEvent[]>(
      `/companies/${companyId}/activity${qs ? `?${qs}` : ""}`,
    );
  },

  forIssue: (issueId: string) => {
    if (isTauri()) {
      return invoke<ActivityEvent[]>("list_activities", {
        companyId: "", // Not used when filtering by entity
        limit: null,
        entityType: "issue",
        entityId: issueId,
      });
    }
    return api.get<ActivityEvent[]>(`/issues/${issueId}/activity`);
  },

  runsForIssue: (issueId: string) => {
    if (isTauri()) {
      // Use list_heartbeat_runs if available, otherwise fallback
      return invoke<RunForIssue[]>("get_heartbeat_runs_for_issue", { issueId });
    }
    return api.get<RunForIssue[]>(`/issues/${issueId}/runs`);
  },

  issuesForRun: (runId: string) => {
    if (isTauri()) {
      return invoke<IssueForRun[]>("get_issues_for_run", { runId });
    }
    return api.get<IssueForRun[]>(`/heartbeat-runs/${runId}/issues`);
  },
};
