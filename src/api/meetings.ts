import { api, isTauri } from "./client";
import { invoke } from "@tauri-apps/api/core";

// Types - these will be moved to @cohalo/shared by Agent 3
export interface Meeting {
  id: string;
  companyId: string;
  title: string;
  type: "sync" | "async";
  status: "scheduled" | "in_progress" | "concluded" | "cancelled";
  summary?: string;
  createdAt: string;
  concludedAt?: string;
}

export interface MeetingParticipant {
  id: string;
  meetingId: string;
  agentId: string;
  joinedAt: string;
}

export interface MeetingMessage {
  id: string;
  meetingId: string;
  senderAgentId: string | null;
  content: string;
  contentType: "text" | "action_request" | "action_result";
  actionPayload?: Record<string, unknown> | null;
  actionStatus?: "pending" | "confirmed" | "rejected";
  createdAt: string;
}

export interface CreateMeetingInput {
  title: string;
  type: "sync" | "async";
  participantAgentIds: string[];
}

export interface ConcludeMeetingInput {
  summary: string;
}

export interface CreateMeetingMessageInput {
  content: string;
  contentType?: "text" | "action_request";
  mentionAgentIds?: string[];
}

export interface ResolveActionInput {
  decision: "confirmed" | "rejected";
}

export interface GenerateSummaryResponse {
  summary: string;
}

export const meetingsApi = {
  list: (companyId: string) => {
    if (isTauri()) {
      return invoke<Meeting[]>("get_meetings", { companyId });
    }
    return api.get<Meeting[]>(`/companies/${companyId}/meetings`);
  },

  get: (meetingId: string) => {
    if (isTauri()) {
      return invoke<Meeting>("get_meeting", { id: meetingId });
    }
    return api.get<Meeting>(`/meetings/${meetingId}`);
  },

  create: (companyId: string, data: CreateMeetingInput) => {
    if (isTauri()) {
      return invoke<Meeting>("create_meeting", {
        input: { company_id: companyId, title: data.title },
      });
    }
    return api.post<Meeting>(`/companies/${companyId}/meetings`, data);
  },

  conclude: (meetingId: string, data: ConcludeMeetingInput) => {
    if (isTauri()) {
      return invoke<Meeting>("conclude_meeting", { id: meetingId, summary: data.summary });
    }
    return api.post<Meeting>(`/meetings/${meetingId}/conclude`, data);
  },

  cancel: (meetingId: string) => {
    if (isTauri()) {
      return invoke<Meeting>("cancel_meeting", { id: meetingId });
    }
    return api.delete<Meeting>(`/meetings/${meetingId}`);
  },

  delete: (meetingId: string) => {
    if (isTauri()) {
      return invoke<void>("delete_meeting", { id: meetingId });
    }
    return api.delete<void>(`/meetings/${meetingId}`);
  },

  messages: {
    list: (meetingId: string) => {
      if (isTauri()) {
        return invoke<MeetingMessage[]>("get_meeting_messages", { meetingId });
      }
      return api.get<MeetingMessage[]>(`/meetings/${meetingId}/messages`);
    },

    send: (meetingId: string, data: CreateMeetingMessageInput) => {
      if (isTauri()) {
        return invoke<MeetingMessage>("create_meeting_message", {
          input: { meeting_id: meetingId, content: data.content },
        });
      }
      return api.post<MeetingMessage>(`/meetings/${meetingId}/messages`, data);
    },

    resolveAction: (meetingId: string, messageId: string, data: ResolveActionInput) => {
      if (isTauri()) {
        return invoke<MeetingMessage>("resolve_chat_action", {
          messageId,
          decision: data.decision,
        });
      }
      return api.post<MeetingMessage>(`/meetings/${meetingId}/messages/${messageId}/resolve`, data);
    },
  },

  generateSummary: (meetingId: string) =>
    api.post<GenerateSummaryResponse>(`/meetings/${meetingId}/generate-summary`, {}),
};
