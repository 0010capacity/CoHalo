import { Router } from "express";
import type { Db } from "@paperclipai/db";
import { z } from "zod";
import { validate } from "../middleware/validate.js";
import { chatService, logActivity } from "../services/index.js";
import { heartbeatService } from "../services/heartbeat.js";
import { publishLiveEvent } from "../services/live-events.js";
import { agentService } from "../services/agents.js";
import { assertCompanyAccess, getActorInfo } from "./authz.js";
import { logger } from "../middleware/logger.js";

// Schemas for validation
const sendChatMessageSchema = z.object({
  content: z.string().min(1),
});

const resolveChatActionSchema = z.object({
  decision: z.enum(["confirmed", "rejected"]),
});

const SECRETARY_CONTEXT_MESSAGE_LIMIT = 20;

export function chatRoutes(db: Db) {
  const router = Router();
  const svc = chatService(db);
  const heartbeatSvc = heartbeatService(db);
  const agentsSvc = agentService(db);

  router.get("/companies/:companyId/chat", async (req, res) => {
    const companyId = req.params.companyId as string;
    assertCompanyAccess(req, companyId);

    const limit = Number(req.query.limit) || 50;
    const messages = await svc.list(companyId, limit);
    res.json(messages.reverse());
  });

  router.post(
    "/companies/:companyId/chat",
    validate(sendChatMessageSchema),
    async (req, res) => {
      const companyId = req.params.companyId as string;
      assertCompanyAccess(req, companyId);

      const actor = getActorInfo(req);
      const message = await svc.send(companyId, "user", actor.actorType === "user" ? actor.actorId : null, req.body);

      publishLiveEvent({
        companyId,
        type: "chat.message" as any,
        payload: { message },
      });

      const agents = await agentsSvc.list(companyId);
      const secretary = agents.find((a) => a.role === "secretary");
      if (secretary) {
        const recentMessages = await svc.list(companyId, SECRETARY_CONTEXT_MESSAGE_LIMIT);
        void heartbeatSvc.wakeup(secretary.id, {
          source: "on_demand",
          triggerDetail: "system",
          reason: "user_chat_message",
          contextSnapshot: {
            messageId: message.id,
            content: message.content,
            wakeReason: "user_chat_message",
            recentMessages: recentMessages.reverse().map((m) => ({
              id: m.id,
              senderType: m.senderType,
              content: m.content,
              contentType: m.contentType,
              createdAt: m.createdAt,
            })),
          },
        }).catch((err) => {
          logger.warn({ err, agentId: secretary.id }, "Failed to wake secretary agent for chat message");
        });
      }

      res.status(201).json(message);
    },
  );

  // 인라인 액션 응답 (사용자가 승인/거부)
  router.post(
    "/chat/:messageId/action",
    validate(resolveChatActionSchema),
    async (req, res) => {
      const messageId = req.params.messageId as string;
      const message = await svc.getById(messageId);

      if (!message) {
        res.status(404).json({ error: "Not found" });
        return;
      }

      assertCompanyAccess(req, message.companyId);

      const updated = await svc.resolveAction(messageId, req.body.decision);
      if (!updated) {
        res.status(404).json({ error: "Not found" });
        return;
      }

      publishLiveEvent({
        companyId: updated.companyId,
        type: "chat.action_resolved" as any,
        payload: {
          messageId: updated.id,
          decision: req.body.decision,
          actionPayload: updated.actionPayload,
        },
      });

      res.json(updated);
    },
  );

  router.delete("/companies/:companyId/chat", async (req, res) => {
    const companyId = req.params.companyId as string;
    assertCompanyAccess(req, companyId);

    const deletedCount = await svc.clear(companyId);

    publishLiveEvent({
      companyId,
      type: "chat.cleared" as any,
      payload: { deletedCount },
    });

    await logActivity(db, {
      companyId,
      actorType: "user",
      actorId: req.actor.userId ?? "board",
      action: "chat.cleared",
      entityType: "chat",
      entityId: companyId,
      details: { deletedCount },
    });

    res.json({ ok: true, deletedCount });
  });

  return router;
}
