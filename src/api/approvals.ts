import type { Approval, ApprovalComment, Issue } from "@/lib/shared";
import { api, isTauri } from "./client";
import { invoke } from "@tauri-apps/api/core";

export interface CreateApprovalInput {
  companyId: string;
  requestType: string;
  requestData: string;
  requestedByAgentId?: string;
}

export interface ReviewApprovalInput {
  status: "approved" | "rejected";
  comment?: string;
  reviewedBy?: string;
}

export interface CreateApprovalCommentInput {
  approvalId: string;
  authorType: string;
  authorId: string;
  body: string;
}

export const approvalsApi = {
  list: (companyId: string, status?: string) => {
    if (isTauri()) {
      return invoke<Approval[]>("list_approvals", {
        companyId,
        status: status ?? null,
      });
    }
    return api.get<Approval[]>(
      `/companies/${companyId}/approvals${status ? `?status=${encodeURIComponent(status)}` : ""}`,
    );
  },

  get: (id: string) => {
    if (isTauri()) {
      return invoke<Approval>("get_approval", { id });
    }
    return api.get<Approval>(`/approvals/${id}`);
  },

  create: (input: CreateApprovalInput) => {
    if (isTauri()) {
      return invoke<Approval>("create_approval", {
        input: {
          company_id: input.companyId,
          request_type: input.requestType,
          request_data: input.requestData,
          requested_by_agent_id: input.requestedByAgentId ?? null,
        },
      });
    }
    return api.post<Approval>(`/companies/${input.companyId}/approvals`, input);
  },

  approve: (id: string, decisionNote?: string) => {
    if (isTauri()) {
      return invoke<Approval>("review_approval", {
        id,
        input: {
          status: "approved",
          comment: decisionNote ?? null,
          reviewed_by: null,
        },
      });
    }
    return api.post<Approval>(`/approvals/${id}/approve`, { decisionNote });
  },

  reject: (id: string, decisionNote?: string) => {
    if (isTauri()) {
      return invoke<Approval>("review_approval", {
        id,
        input: {
          status: "rejected",
          comment: decisionNote ?? null,
          reviewed_by: null,
        },
      });
    }
    return api.post<Approval>(`/approvals/${id}/reject`, { decisionNote });
  },

  delete: (id: string) => {
    if (isTauri()) {
      return invoke<void>("delete_approval", { id });
    }
    return api.delete(`/approvals/${id}`);
  },

  listComments: (approvalId: string) => {
    if (isTauri()) {
      return invoke<ApprovalComment[]>("list_approval_comments", { approvalId });
    }
    return api.get<ApprovalComment[]>(`/approvals/${approvalId}/comments`);
  },

  addComment: (input: CreateApprovalCommentInput) => {
    if (isTauri()) {
      return invoke<ApprovalComment>("create_approval_comment", {
        input: {
          approval_id: input.approvalId,
          author_type: input.authorType,
          author_id: input.authorId,
          body: input.body,
        },
      });
    }
    return api.post<ApprovalComment>(`/approvals/${input.approvalId}/comments`, { body: input.body });
  },

  updateComment: (id: string, body: string) => {
    if (isTauri()) {
      return invoke<ApprovalComment>("update_approval_comment", { id, body });
    }
    return api.patch<ApprovalComment>(`/approvals/comments/${id}`, { body });
  },

  deleteComment: (id: string) => {
    if (isTauri()) {
      return invoke<void>("delete_approval_comment", { id });
    }
    return api.delete(`/approvals/comments/${id}`);
  },

  // These don't have Tauri commands yet
  requestRevision: (id: string, decisionNote?: string) =>
    api.post<Approval>(`/approvals/${id}/request-revision`, { decisionNote }),
  resubmit: (id: string, payload?: Record<string, unknown>) =>
    api.post<Approval>(`/approvals/${id}/resubmit`, { payload }),
  listIssues: (id: string) => api.get<Issue[]>(`/approvals/${id}/issues`),
};
