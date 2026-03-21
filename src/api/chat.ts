import { api, isTauri } from "./client";
import { invoke } from "@tauri-apps/api/core";
import type { ChatMessage } from "@/lib/shared";

export type { ChatMessage };

export interface SendChatMessageInput {
  content: string;
}

export interface ResolveChatActionInput {
  decision: "confirmed" | "rejected";
}

export const chatApi = {
  list: (companyId: string, limit = 50) => {
    if (isTauri()) {
      return invoke<ChatMessage[]>("get_chat_messages", { companyId, limit });
    }
    return api.get<ChatMessage[]>(`/companies/${companyId}/chat?limit=${limit}`);
  },

  send: (companyId: string, data: SendChatMessageInput) => {
    if (isTauri()) {
      return invoke<ChatMessage>("create_chat_message", {
        input: { company_id: companyId, role: "user", content: data.content },
      });
    }
    return api.post<ChatMessage>(`/companies/${companyId}/chat`, data);
  },

  resolveAction: (messageId: string, data: ResolveChatActionInput) => {
    if (isTauri()) {
      return invoke<ChatMessage>("resolve_chat_action", { messageId, decision: data.decision });
    }
    return api.post<ChatMessage>(`/chat/${messageId}/action`, data);
  },

  clear: (companyId: string) => {
    if (isTauri()) {
      return invoke<{ ok: boolean; deletedCount: number }>("clear_chat_messages", { companyId });
    }
    return api.delete<{ ok: boolean; deletedCount: number }>(`/companies/${companyId}/chat`);
  },
};
