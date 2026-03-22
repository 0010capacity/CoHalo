import { api, isTauri } from "./client";
import { invoke } from "@tauri-apps/api/core";

// ---------------------------------------------------------------------------
// Types (matching Rust backend)
// ---------------------------------------------------------------------------

export type MessengerChannel = "telegram" | "discord";

interface TauriMessengerChannel {
  id: string;
  company_id: string;
  channel_type: string;
  is_enabled: boolean;
  created_at: string;
  updated_at: string;
}

interface TauriMessengerSession {
  id: string;
  channel_id: string;
  chat_id: string;
  session_type: string;
  session_key: string;
  agent_id: string | null;
  title: string | null;
  is_active: boolean;
  last_message_at: string | null;
  created_at: string;
  updated_at: string;
}

interface TauriInboxMessage {
  id: string;
  company_id: string;
  channel_id: string;
  session_id: string | null;
  message_id: string;
  sender_id: string;
  sender_name: string | null;
  content: string;
  is_processed: boolean;
  processed_at: string | null;
  created_at: string;
}

export interface MessengerChannelStatus {
  id: string;
  channel: MessengerChannel;
  label: string;
  isEnabled: boolean;
  receiveEnabled: boolean;
  hasToken: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MessengerSession {
  id: string;
  name: string | null;
  targetId: string;
  isEnabled: boolean;
  agentId: string | null;
  hasToken: boolean;
}

export interface MessengerChannelDetail extends MessengerChannelStatus {
  sessions: MessengerSession[];
}

export interface CreateChannelInput {
  token?: string;
  isEnabled?: boolean;
  receiveEnabled?: boolean;
}

export interface CreateSessionInput {
  channelId: string;
  targetId: string;
  name?: string;
  agentId?: string;
  token?: string;
  isEnabled?: boolean;
}

export interface UpdateSessionInput {
  targetId?: string;
  name?: string;
  agentId?: string;
  token?: string;
  isEnabled?: boolean;
}

export interface InboxMessage {
  id: string;
  companyId: string;
  source: string;
  messageId: string;
  author: string | null;
  chat: string;
  text: string;
  processed: boolean;
  processedAt: string | null;
  sessionId: string | null;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// API
// ---------------------------------------------------------------------------

function adaptChannel(c: TauriMessengerChannel): MessengerChannelStatus {
  return {
    id: c.id,
    channel: c.channel_type as MessengerChannel,
    label: c.channel_type === "telegram" ? "Telegram" : "Discord",
    isEnabled: c.is_enabled,
    receiveEnabled: c.is_enabled,
    hasToken: true,
    createdAt: c.created_at,
    updatedAt: c.updated_at,
  };
}

function adaptSession(s: TauriMessengerSession): MessengerSession {
  return {
    id: s.id,
    name: s.title,
    targetId: s.chat_id,
    isEnabled: s.is_active,
    agentId: s.agent_id,
    hasToken: true,
  };
}

function adaptInboxMessage(m: TauriInboxMessage): InboxMessage {
  return {
    id: m.id,
    companyId: m.company_id,
    source: m.channel_id,
    messageId: m.message_id,
    author: m.sender_name,
    chat: m.session_id || m.sender_id,
    text: m.content,
    processed: m.is_processed,
    processedAt: m.processed_at,
    sessionId: m.session_id,
    createdAt: m.created_at,
  };
}

export const messengerApi = {
  /**
   * List all messenger channels for a company
   */
  async listChannels(companyId: string): Promise<MessengerChannelStatus[]> {
    if (isTauri()) {
      const channels = await invoke<TauriMessengerChannel[]>("list_messenger_channels", { companyId });
      return channels.map(adaptChannel);
    }
    const response = await api.get<MessengerChannelStatus[]>(
      `/companies/${companyId}/messenger/channels`
    );
    return response;
  },

  /**
   * Get a specific channel with sessions
   */
  async getChannel(
    companyId: string,
    channel: MessengerChannel
  ): Promise<MessengerChannelDetail> {
    if (isTauri()) {
      const c = await invoke<TauriMessengerChannel>("get_messenger_channel", { id: companyId });
      const sessions = await invoke<TauriMessengerSession[]>("list_messenger_sessions", { channelId: c.id });
      return {
        ...adaptChannel(c),
        sessions: sessions.map(adaptSession),
      };
    }
    const response = await api.get<MessengerChannelDetail>(
      `/companies/${companyId}/messenger/channels/${channel}`
    );
    return response;
  },

  /**
   * Create or update a channel
   */
  async upsertChannel(
    companyId: string,
    channel: MessengerChannel,
    input: CreateChannelInput
  ): Promise<MessengerChannelStatus> {
    if (isTauri()) {
      const result = await invoke<TauriMessengerChannel>("upsert_messenger_channel", {
        input: {
          company_id: companyId,
          channel_type: channel,
          bot_token: input.token || "",
          webhook_secret: null,
          is_enabled: input.isEnabled ?? true,
        },
      });
      return adaptChannel(result);
    }
    const response = await api.post<MessengerChannelStatus>(
      `/companies/${companyId}/messenger/channels/${channel}`,
      input
    );
    return response;
  },

  /**
   * Delete a channel
   */
  async deleteChannel(companyId: string, channelId: string): Promise<void> {
    if (isTauri()) {
      await invoke<void>("delete_messenger_channel", { id: channelId });
      return;
    }
    await api.delete(`/companies/${companyId}/messenger/channels/${channelId}`);
  },

  /**
   * Create a session
   */
  async createSession(
    companyId: string,
    input: CreateSessionInput
  ): Promise<MessengerSession> {
    if (isTauri()) {
      const result = await invoke<TauriMessengerSession>("create_messenger_session", {
        input: {
          channel_id: input.channelId,
          chat_id: input.targetId,
          session_type: "direct",
          session_key: input.targetId,
          agent_id: input.agentId ?? null,
          title: input.name ?? null,
        },
      });
      return adaptSession(result);
    }
    const response = await api.post<MessengerSession>(
      `/companies/${companyId}/messenger/sessions`,
      input
    );
    return response;
  },

  /**
   * Update a session
   */
  async updateSession(
    companyId: string,
    sessionId: string,
    input: UpdateSessionInput
  ): Promise<MessengerSession> {
    if (isTauri()) {
      const result = await invoke<TauriMessengerSession>("update_messenger_session", {
        id: sessionId,
        input: {
          agent_id: input.agentId ?? null,
          title: input.name ?? null,
          is_active: input.isEnabled ?? true,
        },
      });
      return adaptSession(result);
    }
    const response = await api.patch<MessengerSession>(
      `/companies/${companyId}/messenger/sessions/${sessionId}`,
      input
    );
    return response;
  },

  /**
   * Delete a session
   */
  async deleteSession(companyId: string, sessionId: string): Promise<void> {
    if (isTauri()) {
      await invoke<void>("delete_messenger_session", { id: sessionId });
      return;
    }
    await api.delete(`/companies/${companyId}/messenger/sessions/${sessionId}`);
  },

  /**
   * Get inbox messages for a company
   */
  async getInboxMessages(
    companyId: string,
    limit?: number
  ): Promise<InboxMessage[]> {
    if (isTauri()) {
      const messages = await invoke<TauriInboxMessage[]>("get_inbox_messages", {
        companyId,
        limit: limit ?? null,
      });
      return messages.map(adaptInboxMessage);
    }
    const params = limit ? `?limit=${limit}` : "";
    const response = await api.get<InboxMessage[]>(
      `/companies/${companyId}/inbox${params}`
    );
    return response;
  },

  /**
   * Mark inbox message as processed
   */
  async markMessageProcessed(messageId: string): Promise<void> {
    if (isTauri()) {
      await invoke<void>("mark_inbox_processed", { messageId });
      return;
    }
    await api.post(`/inbox/${messageId}/processed`, {});
  },
};
