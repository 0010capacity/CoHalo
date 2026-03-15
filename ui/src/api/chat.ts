import { api } from "./client";
import type { ChatMessage } from "@paperclipai/shared";

export type { ChatMessage };

export interface SendChatMessageInput {
  content: string;
}

export interface ResolveChatActionInput {
  decision: "confirmed" | "rejected";
}

export const chatApi = {
  list: (companyId: string, limit = 50) =>
    api.get<ChatMessage[]>(`/companies/${companyId}/chat?limit=${limit}`),

  send: (companyId: string, data: SendChatMessageInput) =>
    api.post<ChatMessage>(`/companies/${companyId}/chat`, data),

  resolveAction: (messageId: string, data: ResolveChatActionInput) =>
    api.post<ChatMessage>(`/chat/${messageId}/action`, data),

  clear: (companyId: string) =>
    api.delete<{ ok: boolean; deletedCount: number }>(`/companies/${companyId}/chat`),
};
