import { api } from "./client";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type MessengerChannel = "telegram" | "discord";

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
  workflowPackKey: string | null;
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
  workflowPackKey?: string;
  token?: string;
  isEnabled?: boolean;
}

export interface UpdateSessionInput {
  targetId?: string;
  name?: string;
  agentId?: string;
  workflowPackKey?: string;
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

export const messengerApi = {
  /**
   * List all messenger channels for a company
   */
  async listChannels(companyId: string): Promise<MessengerChannelStatus[]> {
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
    await api.delete(`/companies/${companyId}/messenger/channels/${channelId}`);
  },

  /**
   * Create a session
   */
  async createSession(
    companyId: string,
    input: CreateSessionInput
  ): Promise<MessengerSession> {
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
    await api.delete(`/companies/${companyId}/messenger/sessions/${sessionId}`);
  },

  /**
   * Get inbox messages for a company
   */
  async getInboxMessages(
    companyId: string,
    limit?: number
  ): Promise<InboxMessage[]> {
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
    await api.post(`/inbox/${messageId}/processed`, {});
  },
};
