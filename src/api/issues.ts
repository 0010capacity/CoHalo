import type { Approval, Issue, IssueAttachment, IssueComment, IssueLabel } from "@/lib/shared";
import { api, isTauri } from "./client";
import { invoke } from "@tauri-apps/api/core";

export const issuesApi = {
  list: (
    companyId: string,
    filters?: {
      status?: string;
      projectId?: string;
      assigneeAgentId?: string;
      assigneeUserId?: string;
      touchedByUserId?: string;
      unreadForUserId?: string;
      labelId?: string;
      q?: string;
    },
  ) => {
    if (isTauri()) {
      return api.get<Issue[]>(`/companies/${companyId}/issues`, "get_issues", { companyId });
    }
    const params = new URLSearchParams();
    if (filters?.status) params.set("status", filters.status);
    if (filters?.projectId) params.set("projectId", filters.projectId);
    if (filters?.assigneeAgentId) params.set("assigneeAgentId", filters.assigneeAgentId);
    if (filters?.assigneeUserId) params.set("assigneeUserId", filters.assigneeUserId);
    if (filters?.touchedByUserId) params.set("touchedByUserId", filters.touchedByUserId);
    if (filters?.unreadForUserId) params.set("unreadForUserId", filters.unreadForUserId);
    if (filters?.labelId) params.set("labelId", filters.labelId);
    if (filters?.q) params.set("q", filters.q);
    const qs = params.toString();
    return api.get<Issue[]>(`/companies/${companyId}/issues${qs ? `?${qs}` : ""}`);
  },

  // Labels
  listLabels: (companyId: string) => {
    if (isTauri()) {
      return invoke<IssueLabel[]>("list_labels", { companyId });
    }
    return api.get<IssueLabel[]>(`/companies/${companyId}/labels`);
  },

  createLabel: (companyId: string, data: { name: string; color: string }) => {
    if (isTauri()) {
      return invoke<IssueLabel>("create_label", {
        input: { company_id: companyId, name: data.name, color: data.color },
      });
    }
    return api.post<IssueLabel>(`/companies/${companyId}/labels`, data);
  },

  deleteLabel: (id: string) => {
    if (isTauri()) {
      return invoke<void>("delete_label", { id }).then(() => undefined);
    }
    return api.delete<IssueLabel>(`/labels/${id}`);
  },

  setIssueLabels: (issueId: string, labelIds: string[]) => {
    if (isTauri()) {
      return invoke<IssueLabel[]>("set_issue_labels", { issueId, labelIds });
    }
    return api.post<IssueLabel[]>(`/issues/${issueId}/labels`, { labelIds });
  },

  getIssueLabels: (issueId: string) => {
    if (isTauri()) {
      return invoke<IssueLabel[]>("get_issue_labels", { issueId });
    }
    return api.get<IssueLabel[]>(`/issues/${issueId}/labels`);
  },

  // Read states
  markRead: (id: string) => {
    if (isTauri()) {
      return invoke<{ issueId: string; readAt: string }>("mark_issue_read", { issueId: id });
    }
    return api.post<{ issueId: string; readAt: string }>(`/issues/${id}/read`, {});
  },

  markAllRead: (companyId: string) => {
    if (isTauri()) {
      return invoke<number>("mark_all_issues_read", { companyId });
    }
    return api.post<{ count: number }>(`/companies/${companyId}/issues/read-all`, {});
  },

  getUnreadCount: (companyId: string) => {
    if (isTauri()) {
      return invoke<number>("get_unread_issue_count", { companyId });
    }
    return api.get<{ count: number }>(`/companies/${companyId}/issues/unread-count`);
  },

  // Core CRUD
  get: (id: string) => {
    if (isTauri()) {
      return api.get<Issue>(`/issues/${id}`, "get_issue", { id });
    }
    return api.get<Issue>(`/issues/${id}`);
  },

  create: (companyId: string, data: Record<string, unknown>) => {
    if (isTauri()) {
      return api.post<Issue>(
        `/companies/${companyId}/issues`,
        data,
        "create_issue",
        { input: { company_id: companyId, ...data } },
      );
    }
    return api.post<Issue>(`/companies/${companyId}/issues`, data);
  },

  update: (id: string, data: Record<string, unknown>) => {
    if (isTauri()) {
      return api.patch<Issue>(`/issues/${id}`, data, "update_issue", { id, input: data });
    }
    return api.patch<Issue>(`/issues/${id}`, data);
  },

  remove: (id: string) => {
    if (isTauri()) {
      return api.delete<Issue>(`/issues/${id}`, "delete_issue", { id });
    }
    return api.delete<Issue>(`/issues/${id}`);
  },

  // Comments
  listComments: (id: string) => {
    if (isTauri()) {
      return invoke<IssueComment[]>("list_issue_comments", { issueId: id });
    }
    return api.get<IssueComment[]>(`/issues/${id}/comments`);
  },

  addComment: (id: string, body: string, reopen?: boolean, interrupt?: boolean) => {
    if (isTauri()) {
      return invoke<IssueComment>("create_issue_comment", {
        input: { issue_id: id, author_type: "user", author_id: "user", body },
      });
    }
    return api.post<IssueComment>(
      `/issues/${id}/comments`,
      {
        body,
        ...(reopen === undefined ? {} : { reopen }),
        ...(interrupt === undefined ? {} : { interrupt }),
      },
    );
  },

  // Checkout/Release (HTTP-only for now - no Tauri backend)
  checkout: (id: string, agentId: string) =>
    api.post<Issue>(`/issues/${id}/checkout`, {
      agentId,
      expectedStatuses: ["todo", "backlog", "blocked"],
    }),

  release: (id: string) => api.post<Issue>(`/issues/${id}/release`, {}),

  // Attachments (Tauri backend with HTTP fallback)
  listAttachments: (id: string) => {
    if (isTauri()) {
      return invoke<IssueAttachment[]>("list_issue_attachments", { issueId: id });
    }
    return api.get<IssueAttachment[]>(`/issues/${id}/attachments`);
  },

  uploadAttachment: (
    companyId: string,
    issueId: string,
    file: File,
    issueCommentId?: string | null,
  ) => {
    const form = new FormData();
    form.append("file", file);
    if (issueCommentId) {
      form.append("issueCommentId", issueCommentId);
    }
    return api.postForm<IssueAttachment>(`/companies/${companyId}/issues/${issueId}/attachments`, form);
  },

  deleteAttachment: (id: string) => {
    if (isTauri()) {
      return invoke<void>("delete_issue_attachment", { id }).then(() => undefined);
    }
    return api.delete<{ ok: true }>(`/attachments/${id}`);
  },

  // Approvals linking (HTTP-only for now)
  listApprovals: (id: string) => api.get<Approval[]>(`/issues/${id}/approvals`),
  linkApproval: (id: string, approvalId: string) =>
    api.post<Approval[]>(`/issues/${id}/approvals`, { approvalId }),
  unlinkApproval: (id: string, approvalId: string) =>
    api.delete<{ ok: true }>(`/issues/${id}/approvals/${approvalId}`),
};
