import { Router } from "express";
import { eq, and } from "drizzle-orm";
import type { Db } from "@paperclipai/db";
import {
  messengerChannels,
  messengerSessions,
  MESSENGER_CHANNELS,
  CHANNEL_META,
  type MessengerChannel,
} from "@paperclipai/db";
import { assertBoard, assertCompanyAccess } from "./authz.js";
import { encryptMessengerChannelsForStorage, decryptMessengerChannelsForClient } from "../messenger/token-crypto.js";
import { logActivity } from "../services/index.js";

export function messengerRoutes(db: Db) {
  const router = Router();

  // List all messenger channels for a company
  router.get("/companies/:companyId/messenger/channels", async (req, res) => {
    assertBoard(req);
    const companyId = req.params.companyId as string;
    assertCompanyAccess(req, companyId);

    const channels = await db
      .select()
      .from(messengerChannels)
      .where(eq(messengerChannels.companyId, companyId));

    // Decrypt tokens for client display (masked)
    const decrypted = decryptMessengerChannelsForClient({
      telegram: channels.find((c) => c.channel === "telegram")
        ? {
            token: channels.find((c) => c.channel === "telegram")?.tokenEnc,
            receiveEnabled: channels.find((c) => c.channel === "telegram")?.receiveEnabled,
          }
        : undefined,
      discord: channels.find((c) => c.channel === "discord")
        ? {
            token: channels.find((c) => c.channel === "discord")?.tokenEnc,
            receiveEnabled: channels.find((c) => c.channel === "discord")?.receiveEnabled,
          }
        : undefined,
    });

    res.json(
      channels.map((ch) => ({
        id: ch.id,
        channel: ch.channel,
        label: CHANNEL_META[ch.channel as MessengerChannel]?.label ?? ch.channel,
        isEnabled: ch.isEnabled,
        receiveEnabled: ch.receiveEnabled,
        hasToken: !!ch.tokenEnc,
        createdAt: ch.createdAt,
        updatedAt: ch.updatedAt,
      }))
    );
  });

  // Get a specific channel with sessions
  router.get("/companies/:companyId/messenger/channels/:channel", async (req, res) => {
    assertBoard(req);
    const companyId = req.params.companyId as string;
    const channel = req.params.channel as string;
    assertCompanyAccess(req, companyId);

    if (!MESSENGER_CHANNELS.includes(channel as MessengerChannel)) {
      res.status(400).json({ error: "Invalid channel" });
      return;
    }

    const channelRow = await db
      .select()
      .from(messengerChannels)
      .where(
        and(eq(messengerChannels.companyId, companyId), eq(messengerChannels.channel, channel))
      )
      .then((rows) => rows[0]);

    if (!channelRow) {
      res.json({ channel, sessions: [], isEnabled: false, receiveEnabled: true });
      return;
    }

    const sessions = await db
      .select()
      .from(messengerSessions)
      .where(eq(messengerSessions.channelId, channelRow.id));

    res.json({
      id: channelRow.id,
      channel: channelRow.channel,
      isEnabled: channelRow.isEnabled,
      receiveEnabled: channelRow.receiveEnabled,
      hasToken: !!channelRow.tokenEnc,
      sessions: sessions.map((s) => ({
        id: s.id,
        name: s.name,
        targetId: s.targetId,
        isEnabled: s.isEnabled,
        agentId: s.agentId,
        workflowPackKey: s.workflowPackKey,
        hasToken: !!s.tokenEnc,
      })),
    });
  });

  // Create or update a channel
  router.post("/companies/:companyId/messenger/channels/:channel", async (req, res) => {
    assertBoard(req);
    const companyId = req.params.companyId as string;
    const channel = req.params.channel as string;
    assertCompanyAccess(req, companyId);

    if (!MESSENGER_CHANNELS.includes(channel as MessengerChannel)) {
      res.status(400).json({ error: "Invalid channel" });
      return;
    }

    const { token, isEnabled, receiveEnabled } = req.body;

    const existing = await db
      .select()
      .from(messengerChannels)
      .where(
        and(eq(messengerChannels.companyId, companyId), eq(messengerChannels.channel, channel))
      )
      .then((rows) => rows[0]);

    // Encrypt token if provided
    const encrypted = encryptMessengerChannelsForStorage({
      [channel]: { token },
    }) as Record<string, { token?: string }>;
    const tokenEnc = encrypted[channel]?.token;

    let result;
    if (existing) {
      result = await db
        .update(messengerChannels)
        .set({
          ...(tokenEnc !== undefined && { tokenEnc }),
          ...(isEnabled !== undefined && { isEnabled }),
          ...(receiveEnabled !== undefined && { receiveEnabled }),
          updatedAt: new Date(),
        })
        .where(eq(messengerChannels.id, existing.id))
        .returning()
        .then((rows) => rows[0]);
    } else {
      result = await db
        .insert(messengerChannels)
        .values({
          companyId,
          channel,
          tokenEnc: tokenEnc || null,
          isEnabled: isEnabled ?? true,
          receiveEnabled: receiveEnabled ?? true,
        })
        .returning()
        .then((rows) => rows[0]);
    }

    await logActivity(db, {
      companyId,
      actorType: "user",
      actorId: req.actor.userId ?? "board",
      action: existing ? "messenger_channel.updated" : "messenger_channel.created",
      entityType: "messenger_channel",
      entityId: result.id,
      details: { channel },
    });

    res.json({
      id: result.id,
      channel: result.channel,
      isEnabled: result.isEnabled,
      receiveEnabled: result.receiveEnabled,
      hasToken: !!result.tokenEnc,
    });
  });

  // Create a session
  router.post("/companies/:companyId/messenger/sessions", async (req, res) => {
    assertBoard(req);
    const companyId = req.params.companyId as string;
    assertCompanyAccess(req, companyId);

    const { channelId, targetId, name, agentId, workflowPackKey, token, isEnabled } = req.body;

    if (!channelId || !targetId) {
      res.status(400).json({ error: "channelId and targetId are required" });
      return;
    }

    // Verify channel belongs to company
    const channel = await db
      .select()
      .from(messengerChannels)
      .where(
        and(eq(messengerChannels.id, channelId), eq(messengerChannels.companyId, companyId))
      )
      .then((rows) => rows[0]);

    if (!channel) {
      res.status(404).json({ error: "Channel not found" });
      return;
    }

    // Encrypt token if provided
    let tokenEnc: string | null = null;
    if (token) {
      const encrypted = encryptMessengerChannelsForStorage({
        [channel.channel]: { sessions: [{ token }] },
      }) as Record<string, { sessions?: Array<{ token?: string }> }>;
      tokenEnc = encrypted[channel.channel]?.sessions?.[0]?.token ?? null;
    }

    const session = await db
      .insert(messengerSessions)
      .values({
        companyId,
        channelId,
        targetId,
        name: name || null,
        agentId: agentId || null,
        workflowPackKey: workflowPackKey || null,
        tokenEnc,
        isEnabled: isEnabled ?? true,
      })
      .returning()
      .then((rows) => rows[0]);

    await logActivity(db, {
      companyId,
      actorType: "user",
      actorId: req.actor.userId ?? "board",
      action: "messenger_session.created",
      entityType: "messenger_session",
      entityId: session.id,
      details: { channel: channel.channel, targetId },
    });

    res.status(201).json({
      id: session.id,
      name: session.name,
      targetId: session.targetId,
      isEnabled: session.isEnabled,
      agentId: session.agentId,
      workflowPackKey: session.workflowPackKey,
      hasToken: !!session.tokenEnc,
    });
  });

  // Update a session
  router.patch("/companies/:companyId/messenger/sessions/:sessionId", async (req, res) => {
    assertBoard(req);
    const companyId = req.params.companyId as string;
    const sessionId = req.params.sessionId as string;
    assertCompanyAccess(req, companyId);

    const existing = await db
      .select()
      .from(messengerSessions)
      .where(
        and(eq(messengerSessions.id, sessionId), eq(messengerSessions.companyId, companyId))
      )
      .then((rows) => rows[0]);

    if (!existing) {
      res.status(404).json({ error: "Session not found" });
      return;
    }

    const { targetId, name, agentId, workflowPackKey, token, isEnabled } = req.body;

    // Get channel for token encryption
    const channel = await db
      .select()
      .from(messengerChannels)
      .where(eq(messengerChannels.id, existing.channelId))
      .then((rows) => rows[0]);

    // Encrypt token if provided
    let tokenEnc: string | null | undefined = undefined;
    if (token !== undefined) {
      if (token) {
        const encrypted = encryptMessengerChannelsForStorage({
          [channel?.channel ?? "telegram"]: { sessions: [{ token }] },
        }) as Record<string, { sessions?: Array<{ token?: string }> }>;
        tokenEnc = encrypted[channel?.channel ?? "telegram"]?.sessions?.[0]?.token ?? null;
      } else {
        tokenEnc = null;
      }
    }

    const updated = await db
      .update(messengerSessions)
      .set({
        ...(targetId !== undefined && { targetId }),
        ...(name !== undefined && { name: name || null }),
        ...(agentId !== undefined && { agentId: agentId || null }),
        ...(workflowPackKey !== undefined && { workflowPackKey: workflowPackKey || null }),
        ...(tokenEnc !== undefined && { tokenEnc }),
        ...(isEnabled !== undefined && { isEnabled }),
        updatedAt: new Date(),
      })
      .where(eq(messengerSessions.id, sessionId))
      .returning()
      .then((rows) => rows[0]);

    await logActivity(db, {
      companyId,
      actorType: "user",
      actorId: req.actor.userId ?? "board",
      action: "messenger_session.updated",
      entityType: "messenger_session",
      entityId: sessionId,
      details: { targetId: updated.targetId },
    });

    res.json({
      id: updated.id,
      name: updated.name,
      targetId: updated.targetId,
      isEnabled: updated.isEnabled,
      agentId: updated.agentId,
      workflowPackKey: updated.workflowPackKey,
      hasToken: !!updated.tokenEnc,
    });
  });

  // Delete a session
  router.delete("/companies/:companyId/messenger/sessions/:sessionId", async (req, res) => {
    assertBoard(req);
    const companyId = req.params.companyId as string;
    const sessionId = req.params.sessionId as string;
    assertCompanyAccess(req, companyId);

    const existing = await db
      .select()
      .from(messengerSessions)
      .where(
        and(eq(messengerSessions.id, sessionId), eq(messengerSessions.companyId, companyId))
      )
      .then((rows) => rows[0]);

    if (!existing) {
      res.status(404).json({ error: "Session not found" });
      return;
    }

    await db.delete(messengerSessions).where(eq(messengerSessions.id, sessionId));

    await logActivity(db, {
      companyId,
      actorType: "user",
      actorId: req.actor.userId ?? "board",
      action: "messenger_session.deleted",
      entityType: "messenger_session",
      entityId: sessionId,
      details: { targetId: existing.targetId },
    });

    res.json({ ok: true });
  });

  // Delete a channel
  router.delete("/companies/:companyId/messenger/channels/:channelId", async (req, res) => {
    assertBoard(req);
    const companyId = req.params.companyId as string;
    const channelId = req.params.channelId as string;
    assertCompanyAccess(req, companyId);

    const existing = await db
      .select()
      .from(messengerChannels)
      .where(
        and(eq(messengerChannels.id, channelId), eq(messengerChannels.companyId, companyId))
      )
      .then((rows) => rows[0]);

    if (!existing) {
      res.status(404).json({ error: "Channel not found" });
      return;
    }

    // Sessions will be cascade deleted
    await db.delete(messengerChannels).where(eq(messengerChannels.id, channelId));

    await logActivity(db, {
      companyId,
      actorType: "user",
      actorId: req.actor.userId ?? "board",
      action: "messenger_channel.deleted",
      entityType: "messenger_channel",
      entityId: channelId,
      details: { channel: existing.channel },
    });

    res.json({ ok: true });
  });

  return router;
}
