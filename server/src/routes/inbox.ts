import { Router, type Request, type Response, type NextFunction } from "express";
import { eq } from "drizzle-orm";
import type { Db } from "@paperclipai/db";
import { inboxMessages, messengerSessions } from "@paperclipai/db";
import { resolveSessionTargetRouteFromDb } from "../messenger/session-routing.js";

export function inboxRoutes(db: Db) {
  const router = Router();

  // Webhook secret validation middleware
  const validateInboxSecret = (req: Request, res: Response, next: NextFunction) => {
    const inboxSecret = process.env.INBOX_WEBHOOK_SECRET;
    if (!inboxSecret) {
      res.status(500).json({ error: "INBOX_WEBHOOK_SECRET not configured" });
      return;
    }

    const providedSecret = req.headers["x-inbox-secret"];
    if (!providedSecret || providedSecret !== inboxSecret) {
      res.status(401).json({ error: "Invalid inbox secret" });
      return;
    }

    next();
  };

  // Receive incoming message from messenger receivers
  router.post("/inbox", validateInboxSecret, async (req, res) => {
    const { source, message_id, author, chat, text } = req.body;

    if (!source || !message_id || !chat || !text) {
      res.status(400).json({ error: "Missing required fields: source, message_id, chat, text" });
      return;
    }

    // Try to resolve session to get company and session info
    // Parse chat to get targetId (format: "telegram:chatId" or "discord:channelId")
    const [chatSource, targetId] = chat.split(":") as [string, string | undefined];

    // Find a matching session to get company
    const sessions = await db
      .select()
      .from(messengerSessions)
      .where(eq(messengerSessions.targetId, targetId ?? chat));

    if (sessions.length === 0) {
      // No session found, still store message but without session link
      const message = await db
        .insert(inboxMessages)
        .values({
          companyId: "unknown",
          source,
          messageId: message_id,
          author: author || null,
          chat,
          text,
          processed: false,
        })
        .returning()
        .then((rows) => rows[0]);

      res.status(201).json({ id: message.id, status: "stored_no_session" });
      return;
    }

    // Use first matching session
    const session = sessions[0];
    const message = await db
      .insert(inboxMessages)
      .values({
        companyId: session.companyId,
        source,
        messageId: message_id,
        author: author || null,
        chat,
        text,
        processed: false,
        sessionId: session.id,
      })
      .returning()
      .then((rows) => rows[0]);

    res.status(201).json({
      id: message.id,
      status: "stored",
      sessionId: session.id,
      companyId: session.companyId,
    });
  });

  // Get unprocessed inbox messages for a company
  router.get("/companies/:companyId/inbox", async (req, res) => {
    // This would typically require auth - simplified for now
    const companyId = req.params.companyId as string;
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);

    const messages = await db
      .select()
      .from(inboxMessages)
      .where(eq(inboxMessages.companyId, companyId))
      .limit(limit);

    res.json(messages);
  });

  // Mark message as processed
  router.post("/inbox/:messageId/processed", async (req, res) => {
    const messageId = req.params.messageId as string;

    const updated = await db
      .update(inboxMessages)
      .set({
        processed: true,
        processedAt: new Date(),
      })
      .where(eq(inboxMessages.id, messageId))
      .returning()
      .then((rows) => rows[0]);

    if (!updated) {
      res.status(404).json({ error: "Message not found" });
      return;
    }

    res.json({ ok: true });
  });

  return router;
}
