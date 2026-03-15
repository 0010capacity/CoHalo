import { eq, and } from "drizzle-orm";
import type { Db } from "@paperclipai/db";
import {
  messengerChannels,
  messengerSessions,
  type MessengerChannel,
} from "@paperclipai/db";
import { isMessengerChannel } from "./channels.js";
import { buildMessengerTokenKey } from "./token-hint.js";
import { decryptMessengerTokenForRuntime } from "./token-crypto.js";

export type SessionAgentRoute = {
  channel: MessengerChannel;
  sessionId: string;
  sessionName: string;
  targetId: string;
  agentId: string;
};

export type SessionTargetRoute = {
  channel: MessengerChannel;
  sessionId: string;
  sessionName: string;
  targetId: string;
  agentId?: string;
  workflowPackKey?: string;
};

export type AgentSessionRoute = {
  channel: MessengerChannel;
  sessionId: string;
  sessionName: string;
  targetId: string;
};

export type SourceChatRoute = {
  channel: MessengerChannel;
  targetId: string;
};

type ParsedSource = {
  channel: MessengerChannel;
  tokenKey: string | null;
};

function normalizeText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeSource(value: unknown): ParsedSource | null {
  const raw = normalizeText(value).toLowerCase();
  if (!raw) return null;
  const [rawChannel, ...rawHint] = raw.split("#");
  const sourceTokenKey = rawHint.join("#").trim() || null;
  if (isMessengerChannel(rawChannel)) {
    return {
      channel: rawChannel,
      tokenKey: sourceTokenKey,
    };
  }
  return null;
}

function stripKnownPrefix(channel: MessengerChannel, value: string): string {
  const lower = value.toLowerCase();
  const prefixes = new Set<string>([`${channel}:`, "channel:", "chat:"]);
  if (channel === "discord") {
    prefixes.add("discord:");
  }

  for (const prefix of prefixes) {
    if (lower.startsWith(prefix)) {
      return value.slice(prefix.length).trim();
    }
  }
  return value;
}

function normalizeTargetId(channel: MessengerChannel, value: unknown): string {
  const normalized = normalizeText(value);
  if (!normalized) return "";
  return stripKnownPrefix(channel, normalized);
}

function buildTargetCandidates(channel: MessengerChannel, chat: unknown): Set<string> {
  const raw = normalizeText(chat);
  const candidates = new Set<string>();
  if (!raw) return candidates;

  const stripped = stripKnownPrefix(channel, raw);
  if (stripped) candidates.add(stripped);
  candidates.add(raw);
  return candidates;
}

export function resolveSourceChatRoute(params: { source: unknown; chat: unknown }): SourceChatRoute | null {
  const source = normalizeSource(params.source);
  if (!source) return null;
  const targetId = normalizeTargetId(source.channel, params.chat);
  if (!targetId) return null;
  return { channel: source.channel, targetId };
}

/**
 * Resolve session route from database using Drizzle ORM
 */
export async function resolveSessionTargetRouteFromDb(params: {
  db: Db;
  companyId: string;
  source: unknown;
  chat: unknown;
}): Promise<SessionTargetRoute | null> {
  const { db, companyId, source, chat } = params;
  const parsedSource = normalizeSource(source);
  if (!parsedSource) return null;
  const channel = parsedSource.channel;

  const candidates = buildTargetCandidates(channel, chat);
  if (candidates.size === 0) return null;

  // Get channel config
  const channelRow = await db
    .select()
    .from(messengerChannels)
    .where(
      and(
        eq(messengerChannels.companyId, companyId),
        eq(messengerChannels.channel, channel)
      )
    )
    .then((rows) => rows[0]);

  if (!channelRow || !channelRow.isEnabled || !channelRow.receiveEnabled) {
    return null;
  }

  const channelToken = channelRow.tokenEnc
    ? decryptMessengerTokenForRuntime(channel, channelRow.tokenEnc)
    : "";

  // Get sessions for this channel
  const sessions = await db
    .select()
    .from(messengerSessions)
    .where(
      and(
        eq(messengerSessions.companyId, companyId),
        eq(messengerSessions.channelId, channelRow.id),
        eq(messengerSessions.isEnabled, true)
      )
    );

  for (const session of sessions) {
    const targetId = normalizeTargetId(channel, session.targetId);
    if (!targetId) continue;
    if (!candidates.has(targetId)) continue;

    // Check token key if source includes hint
    if (parsedSource.tokenKey) {
      const sessionToken = session.tokenEnc
        ? decryptMessengerTokenForRuntime(channel, session.tokenEnc)
        : "";
      const effectiveToken = sessionToken || channelToken;
      const routeTokenKey = buildMessengerTokenKey(channel, effectiveToken);
      if (!routeTokenKey || routeTokenKey !== parsedSource.tokenKey) continue;
    }

    const sessionId = session.id;
    const sessionName = session.name || sessionId;

    return {
      channel,
      sessionId,
      sessionName,
      targetId,
      ...(session.agentId ? { agentId: session.agentId } : {}),
      ...(session.workflowPackKey ? { workflowPackKey: session.workflowPackKey } : {}),
    };
  }

  return null;
}

/**
 * Resolve session agent route from database
 */
export async function resolveSessionAgentRouteFromDb(params: {
  db: Db;
  companyId: string;
  source: unknown;
  chat: unknown;
}): Promise<SessionAgentRoute | null> {
  const route = await resolveSessionTargetRouteFromDb(params);
  if (!route?.agentId) return null;
  return {
    channel: route.channel,
    sessionId: route.sessionId,
    sessionName: route.sessionName,
    targetId: route.targetId,
    agentId: route.agentId,
  };
}

/**
 * Get all session routes for a specific agent
 */
export async function resolveAgentSessionRoutesFromDb(params: {
  db: Db;
  companyId: string;
  agentId: string;
}): Promise<AgentSessionRoute[]> {
  const { db, companyId, agentId } = params;

  const sessions = await db
    .select()
    .from(messengerSessions)
    .where(
      and(
        eq(messengerSessions.companyId, companyId),
        eq(messengerSessions.agentId, agentId),
        eq(messengerSessions.isEnabled, true)
      )
    );

  const routes: AgentSessionRoute[] = [];
  const dedupe = new Set<string>();

  for (const session of sessions) {
    // Get channel to determine channel type
    const channelRow = await db
      .select()
      .from(messengerChannels)
      .where(eq(messengerChannels.id, session.channelId))
      .then((rows) => rows[0]);

    if (!channelRow || !isMessengerChannel(channelRow.channel)) continue;

    const channel = channelRow.channel;
    const targetId = normalizeTargetId(channel, session.targetId);
    if (!targetId) continue;

    const sessionId = session.id;
    const sessionName = session.name || sessionId;
    const key = `${channel}:${targetId}`;
    if (dedupe.has(key)) continue;
    dedupe.add(key);

    routes.push({
      channel,
      sessionId,
      sessionName,
      targetId,
    });
  }

  return routes;
}
