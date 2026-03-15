import {
  pgTable,
  uuid,
  text,
  timestamp,
  boolean,
  jsonb,
  index,
} from "drizzle-orm/pg-core";
import { companies } from "./companies.js";
import { agents } from "./agents.js";

/**
 * Supported messenger channels
 */
export const MESSENGER_CHANNELS = ["telegram", "discord"] as const;
export type MessengerChannel = (typeof MESSENGER_CHANNELS)[number];

/**
 * Messenger channels configuration
 * Stores bot tokens and channel-level settings
 */
export const messengerChannels = pgTable(
  "messenger_channels",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    channel: text("channel").notNull(), // 'telegram' | 'discord'
    tokenEnc: text("token_enc"), // Encrypted bot token
    config: jsonb("config").$type<Record<string, unknown>>(),
    isEnabled: boolean("is_enabled").notNull().default(true),
    receiveEnabled: boolean("receive_enabled").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    companyIdx: index("messenger_channels_company_idx").on(table.companyId),
    channelIdx: index("messenger_channels_channel_idx").on(table.channel),
  })
);

/**
 * Messenger sessions - routes messages to specific agents
 * Each session maps a chat/channel to an agent
 */
export const messengerSessions = pgTable(
  "messenger_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    channelId: uuid("channel_id")
      .notNull()
      .references(() => messengerChannels.id, { onDelete: "cascade" }),
    targetId: text("target_id").notNull(), // Chat ID, channel ID, etc.
    name: text("name"), // Friendly name for the session
    agentId: uuid("agent_id").references(() => agents.id, { onDelete: "set null" }),
    workflowPackKey: text("workflow_pack_key"),
    tokenEnc: text("token_enc"), // Per-session token override
    isEnabled: boolean("is_enabled").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    companyIdx: index("messenger_sessions_company_idx").on(table.companyId),
    channelIdx: index("messenger_sessions_channel_idx").on(table.channelId),
    agentIdx: index("messenger_sessions_agent_idx").on(table.agentId),
    targetIdx: index("messenger_sessions_target_idx").on(table.targetId),
  })
);

/**
 * Messenger receiver state - tracks polling position
 */
export const messengerReceiverState = pgTable(
  "messenger_receiver_state",
  {
    channel: text("channel").primaryKey(), // 'telegram' | 'discord'
    companyId: uuid("company_id").references(() => companies.id, { onDelete: "cascade" }),
    offset: text("offset"), // Telegram update offset, Discord cursor, etc.
    lastPollAt: timestamp("last_poll_at", { withTimezone: true }),
    lastError: text("last_error"),
    isEnabled: boolean("is_enabled").notNull().default(true),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  }
);

/**
 * Inbox messages - stores incoming messages for processing
 */
export const inboxMessages = pgTable(
  "inbox_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    source: text("source").notNull(), // 'telegram#tokenHint' | 'discord' | etc.
    messageId: text("message_id").notNull(), // Original message ID from messenger
    author: text("author"), // Sender name/ID
    chat: text("chat").notNull(), // 'telegram:chatId' | 'discord:channelId'
    text: text("text").notNull(),
    processed: boolean("processed").notNull().default(false),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    sessionId: uuid("session_id").references(() => messengerSessions.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    sourceIdx: index("inbox_messages_source_idx").on(table.source),
    chatIdx: index("inbox_messages_chat_idx").on(table.chat),
    processedIdx: index("inbox_messages_processed_idx").on(table.processed),
    createdAtIdx: index("inbox_messages_created_at_idx").on(table.createdAt),
  })
);

/**
 * Messenger channel configuration (frontend type)
 */
export interface MessengerChannelConfig {
  token?: string;
  receiveEnabled?: boolean;
  sessions?: MessengerSessionConfig[];
}

/**
 * Messenger session configuration
 */
export interface MessengerSessionConfig {
  id?: string;
  name?: string;
  targetId?: string;
  enabled?: boolean;
  token?: string;
  agentId?: string;
  workflowPackKey?: string;
}

/**
 * Channel metadata
 */
export const CHANNEL_META: Record<MessengerChannel, { label: string; targetHint: string }> = {
  telegram: {
    label: "Telegram",
    targetHint: "chat_id",
  },
  discord: {
    label: "Discord",
    targetHint: "channel_id",
  },
};

/**
 * Decrypted messenger token (runtime use)
 */
export interface DecryptedMessengerToken {
  channelId: string;
  channel: MessengerChannel;
  token: string;
  receiveEnabled: boolean;
  sessions: DecryptedMessengerSession[];
}

/**
 * Decrypted messenger session
 */
export interface DecryptedMessengerSession {
  id: string;
  name: string | null;
  targetId: string;
  enabled: boolean;
  agentId: string | null;
  workflowPackKey: string | null;
  token: string | null;
}

/**
 * Resolved session route
 */
export interface ResolvedSessionRoute {
  channel: MessengerChannel;
  sessionId: string;
  sessionName: string | null;
  targetId: string;
  agentId: string | null;
  workflowPackKey: string | null;
}
