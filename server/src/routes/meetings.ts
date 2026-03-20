import { Router } from "express";
import type { Db } from "@cohalo/db";
import { z } from "zod";
import { validate } from "../middleware/validate.js";
import { meetingService } from "../services/meetings.js";
import { heartbeatService } from "../services/heartbeat.js";
import { agentService } from "../services/agents.js";
import { documentService } from "../services/documents.js";
import { resolveMentionedAgentIds } from "../services/meeting-mentions.js";
import { publishLiveEvent } from "../services/live-events.js";
import { assertCompanyAccess, getActorInfo } from "./authz.js";
import { logActivity } from "../services/activity-log.js";
import { logger } from "../middleware/logger.js";

// Schemas for validation
const createMeetingSchema = z.object({
  title: z.string().min(1),
  type: z.enum(["sync", "async"]),
  participantAgentIds: z.array(z.string().uuid()).default([]),
  scheduledAt: z.string().datetime().nullable().optional(),
  initiatedByAgentId: z.string().uuid().optional(),
});

const concludeMeetingSchema = z.object({
  summary: z.string().nullable().optional(),
  actionItemIssueIds: z.array(z.string().uuid()).optional(),
});

const createMeetingMessageSchema = z.object({
  content: z.string().min(1),
  contentType: z.enum(["text", "action_request", "action_result"]).optional(),
  actionPayload: z.record(z.string(), z.unknown()).nullable().optional(),
  senderAgentId: z.string().uuid().optional(),
  mentionAgentIds: z.array(z.string().uuid()).optional(),
});

const addParticipantSchema = z.object({
  agentId: z.string().uuid().nullable().optional(),
});

const resolveMessageActionSchema = z.object({
  decision: z.enum(["confirmed", "rejected"]),
});

const continuationTimers = new Map<string, ReturnType<typeof setTimeout>[]>();
const SYNC_CONTINUATION_DELAY_MS = 2200;
const SYNC_CONTINUATION_ROUNDS = 2;

function clearContinuationTimers(meetingId: string) {
  const handles = continuationTimers.get(meetingId);
  if (!handles) return;
  for (const handle of handles) {
    clearTimeout(handle);
  }
  continuationTimers.delete(meetingId);
}

function summarizeSentence(input: string, max = 180): string {
  const compact = input
    .replace(/\s+/g, " ")
    .replace(/^[-*\d.\s]+/, "")
    .trim();
  if (!compact) return "";
  const [first] = compact.split(/(?<=[.!?。！？])\s+/);
  const chosen = (first ?? compact).trim();
  if (chosen.length <= max) return chosen;
  return `${chosen.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

function pushUnique(target: string[], value: string, limit: number) {
  const normalized = value.trim().toLowerCase();
  if (!normalized) return;
  if (target.some((entry) => entry.trim().toLowerCase() === normalized)) return;
  if (target.length >= limit) return;
  target.push(value.trim());
}

function formatKoreanDateTime(value: string | Date) {
  return new Date(value).toLocaleString("ko-KR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatSecretarySummary(input: {
  title: string;
  type: "sync" | "async";
  createdAt: string | Date;
  participants: string[];
  messages: Array<{
    sender: string;
    content: string;
    contentType: "text" | "action_request" | "action_result";
    actionStatus: string | null;
  }>;
}) {
  const textMessages = input.messages.filter((m) => m.contentType === "text" && m.content.trim().length > 0);
  const decisionRegex = /(결정|합의|확정|결론|채택|진행하기로|decided|decision|agree|agreed|approved|confirm)/i;
  const issueRegex = /(리스크|위험|우려|이슈|문제|막힘|블로커|쟁점|risk|issue|blocker|concern|trade-?off|question)/i;
  const actionHintRegex = /(해야|진행|담당|후속|TODO|액션|follow[- ]?up|next step|owner|due|by\s)/i;

  const highlights: string[] = [];
  const decisions: string[] = [];
  const openIssues: string[] = [];
  const actionItems: string[] = [];

  for (const msg of textMessages) {
    const sentence = summarizeSentence(msg.content, 160);
    if (!sentence) continue;

    if (decisionRegex.test(msg.content)) {
      pushUnique(decisions, `${sentence}`, 8);
    }
    if (issueRegex.test(msg.content)) {
      pushUnique(openIssues, `${sentence}`, 8);
    }
    if (actionHintRegex.test(msg.content)) {
      pushUnique(actionItems, `${sentence}`, 10);
    }
  }

  const actionRequests = input.messages.filter((m) => m.contentType === "action_request");
  for (const req of actionRequests) {
    const sentence = summarizeSentence(req.content, 160);
    if (!sentence) continue;
    if (req.actionStatus === "confirmed") {
      pushUnique(decisions, `${sentence}`, 8);
      pushUnique(actionItems, `${sentence}`, 10);
      continue;
    }
    if (req.actionStatus === "pending") {
      pushUnique(actionItems, `${sentence} (검토 필요)`, 10);
    }
    if (req.actionStatus === "rejected") {
      pushUnique(openIssues, `${sentence} (거절됨, 대안 필요)`, 8);
    }
  }

  const bySpeaker = new Map<string, string[]>();
  for (const msg of textMessages) {
    const sentence = summarizeSentence(msg.content, 140);
    if (!sentence) continue;
    const existing = bySpeaker.get(msg.sender) ?? [];
    if (existing.length < 2) existing.push(sentence);
    bySpeaker.set(msg.sender, existing);
  }
  for (const [speaker, points] of bySpeaker.entries()) {
    for (const point of points) {
      pushUnique(highlights, `${speaker}: ${point}`, 10);
    }
  }

  const intro = [
    `회의 목적은 **${input.title}**에 대한 방향 정리와 실행 조율이었다.`,
    `${input.type === "sync" ? "실시간" : "비동기"} 방식으로 진행되었고, 총 ${input.messages.length}개의 발언이 오갔다.`,
    `참여자들은 핵심 쟁점 검토와 실행 항목 식별에 집중했다.`,
  ];

  const participantLine = input.participants.join(", ");

  const decisionLines = decisions.length > 0 ? decisions : ["명시적으로 최종 확정된 항목은 제한적이며, 추가 확정이 필요하다."];
  const actionLines = actionItems.length > 0 ? actionItems : ["즉시 실행으로 확정된 액션 아이템이 없어 추가 지정이 필요하다."];
  const issueLines = openIssues.length > 0 ? openIssues : ["현재 미해결 쟁점은 크지 않으나, 세부 실행계획 확인이 필요하다."];
  const highlightLines = highlights.length > 0 ? highlights : ["핵심 논의가 축약 가능한 형태로 충분히 식별되지 않았다."];

  return [
    `# ${input.title}`,
    "",
    `**Participants:** ${participantLine}`,
    `**Meeting Type:** ${input.type === "sync" ? "Sync" : "Async"}`,
    `**Created At:** ${formatKoreanDateTime(input.createdAt)}`,
    `**Message Count:** ${input.messages.length}`,
    "",
    "## Executive Summary",
    "",
    ...intro.map((line) => `- ${line}`),
    "",
    "## Key Discussion Highlights",
    "",
    ...highlightLines.map((line) => `- ${line}`),
    "",
    "## Decisions",
    "",
    ...decisionLines.map((line) => `- ${line}`),
    "",
    "## Action Items",
    "",
    ...actionLines.map((line) => `- ${line}`),
    "",
    "## Open Issues / Follow-ups",
    "",
    ...issueLines.map((line) => `- ${line}`),
    "",
  ].join("\n");
}

export function meetingRoutes(db: Db) {
  const router = Router();
  const svc = meetingService(db);
  const heartbeatSvc = heartbeatService(db);
  const agentsSvc = agentService(db);
  const docsSvc = documentService(db);

  /**
   * 비서 기반 스마트 라우팅:
   * 1. 비서 에이전트를 깨워서 메시지 분석
   * 2. 비서가 적합한 답변자를 판단해서 wake-agents API 호출
   * 3. 비서가 없으면 @멘션된 에이전트만 깨움 (폴백)
   */
  const wakeSecretaryForRouting = async (input: {
    meetingId: string;
    companyId: string;
    senderAgentId: string | null;
    content: string;
    triggerMessageId: string;
    mentionAgentIds?: string[];
  }) => {
    const meeting = await svc.get(input.meetingId);
    if (!meeting || meeting.status !== "in_progress" || meeting.type !== "sync") return;

    const participants = await svc.getParticipants(input.meetingId);
    const allAgents = await agentsSvc.list(input.companyId);

    // 참여자 정보 구성 (비서에게 전달할 context용)
    const participantInfos = participants
      .map((p) => {
        if (!p.agentId) return null;
        const agent = allAgents.find((a) => a.id === p.agentId);
        if (!agent) return null;
        return {
          id: agent.id,
          name: agent.name,
          role: agent.role,
          title: agent.title,
          capabilities: agent.capabilities,
        };
      })
      .filter((p): p is NonNullable<typeof p> => p !== null);

    // 비서 찾기
    const secretary = allAgents.find(
      (a) => a.role === "secretary" && a.companyId === input.companyId && a.status !== "terminated" && a.status !== "paused",
    );

    // 비서가 있으면 비서에게 라우팅 위임
    if (secretary) {
      // 비서가 이미 참여자인지 확인, 아니면 추가
      const secretaryIsParticipant = participants.some((p) => p.agentId === secretary.id);
      if (!secretaryIsParticipant) {
        await svc.addParticipant(input.meetingId, secretary.id);
      }

      publishLiveEvent({
        companyId: input.companyId,
        type: "meeting.typing",
        payload: {
          meetingId: input.meetingId,
          agentId: secretary.id,
          isTyping: true,
        },
      });

      void heartbeatSvc.wakeup(secretary.id, {
        source: "on_demand",
        triggerDetail: "system",
        reason: "sync_meeting_routing",
        contextSnapshot: {
          meetingId: input.meetingId,
          meetingTitle: meeting.title,
          messageId: input.triggerMessageId,
          senderType: input.senderAgentId ? "agent" : "user",
          senderAgentId: input.senderAgentId,
          content: input.content,
          wakeReason: "sync_meeting_routing",
          mentionAgentIds: input.mentionAgentIds ?? [],
          // 비서가 라우팅 결정에 필요한 정보
          meetingParticipants: participantInfos,
        },
      }).catch((err) => {
        logger.warn({ err, secretaryId: secretary.id, meetingId: input.meetingId }, "Failed to wake secretary for routing");
      });
      return;
    }

    // 비서가 없으면 @멘션된 에이전트만 깨움 (폴백)
    const explicitMentionIds = new Set(input.mentionAgentIds ?? []);
    const parsedMentionIds = resolveMentionedAgentIds({
      content: input.content,
      participants,
      agents: allAgents.map((a) => ({ id: a.id, name: a.name })),
    });
    for (const id of parsedMentionIds) explicitMentionIds.add(id);

    if (explicitMentionIds.size === 0) {
      logger.info({ meetingId: input.meetingId }, "No secretary and no mentions - skipping wake");
      return;
    }

    const targetAgentIds = [...explicitMentionIds].filter(
      (id) => id !== input.senderAgentId && participantInfos.some((p) => p.id === id),
    );

    for (const agentId of targetAgentIds) {
      publishLiveEvent({
        companyId: input.companyId,
        type: "meeting.typing",
        payload: {
          meetingId: input.meetingId,
          agentId,
          isTyping: true,
        },
      });

      void heartbeatSvc.wakeup(agentId, {
        source: "on_demand",
        triggerDetail: "system",
        reason: "sync_meeting_message",
        contextSnapshot: {
          meetingId: input.meetingId,
          messageId: input.triggerMessageId,
          senderType: input.senderAgentId ? "agent" : "user",
          content: input.content,
          wakeReason: "sync_meeting_message",
        },
      }).catch((err) => {
        logger.warn({ err, agentId, meetingId: input.meetingId }, "Failed to wake mentioned agent");
      });
    }
  };

  // 비서가 호출하는 API: 특정 에이전트들을 깨움
  const wakeAgentsBySecretary = async (input: {
    meetingId: string;
    agentIds: string[];
    callerAgentId: string;
  }) => {
    const meeting = await svc.get(input.meetingId);
    if (!meeting || meeting.status !== "in_progress") {
      return { success: false, error: "Meeting not active" };
    }

    const caller = await agentsSvc.getById(input.callerAgentId);
    if (!caller || caller.role !== "secretary") {
      return { success: false, error: "Only secretary can wake agents" };
    }

    const participants = await svc.getParticipants(input.meetingId);
    const participantAgentIds = new Set(
      participants.map((p) => p.agentId).filter((id): id is string => Boolean(id)),
    );

    const validAgentIds = input.agentIds.filter((id) => participantAgentIds.has(id));
    let wokeCount = 0;

    for (const agentId of validAgentIds) {
      publishLiveEvent({
        companyId: meeting.companyId,
        type: "meeting.typing",
        payload: {
          meetingId: input.meetingId,
          agentId,
          isTyping: true,
        },
      });

      try {
        await heartbeatSvc.wakeup(agentId, {
          source: "on_demand",
          triggerDetail: "system",
          reason: "sync_meeting_message",
          contextSnapshot: {
            meetingId: input.meetingId,
            wakeReason: "sync_meeting_message",
            routedBySecretary: true,
            secretaryId: input.callerAgentId,
          },
        });
        wokeCount += 1;
      } catch (err) {
        logger.warn({ err, agentId, meetingId: input.meetingId }, "Failed to wake agent by secretary request");
      }
    }

    return { success: true, wokeCount };
  };

  const scheduleSyncContinuation = (input: {
    meetingId: string;
    companyId: string;
    senderAgentId: string | null;
    content: string;
    triggerMessageId: string;
    mentionAgentIds?: string[];
  }) => {
    clearContinuationTimers(input.meetingId);
    const handles: ReturnType<typeof setTimeout>[] = [];

    for (let round = 1; round <= SYNC_CONTINUATION_ROUNDS; round += 1) {
      const handle = setTimeout(() => {
        void wakeSecretaryForRouting(input);
      }, SYNC_CONTINUATION_DELAY_MS * round);
      handles.push(handle);
    }

    continuationTimers.set(input.meetingId, handles);
  };

  // 회의 목록
  router.get("/companies/:companyId/meetings", async (req, res) => {
    const companyId = req.params.companyId as string;
    assertCompanyAccess(req, companyId);
    const result = await svc.list(companyId);
    res.json(result);
  });

  // 회의 생성
  router.post(
    "/companies/:companyId/meetings",
    validate(createMeetingSchema),
    async (req, res) => {
      const companyId = req.params.companyId as string;
      assertCompanyAccess(req, companyId);

      const initiatedById = req.body.initiatedByAgentId ?? null;
      const meeting = await svc.create(companyId, req.body, initiatedById);

      // 참여 에이전트 wake
      const wakeReason =
        req.body.type === "sync" ? "sync_meeting_started" : "async_meeting_invited";
      for (const agentId of req.body.participantAgentIds) {
        void heartbeatSvc.wakeup(agentId, {
          source: "on_demand",
          triggerDetail: "system",
          reason: wakeReason,
          contextSnapshot: {
            meetingId: meeting.id,
            meetingTitle: meeting.title,
            wakeReason,
          },
        }).catch((err) => {
          // wake 실패가 회의 생성을 막지 않음
          logger.warn({ err, agentId, meetingId: meeting.id }, "Failed to wake agent for meeting");
        });
      }

      // 라이브 이벤트 브로드캐스트
      publishLiveEvent({
        companyId,
        type: "meeting.started" as any,
        payload: {
          meetingId: meeting.id,
          title: meeting.title,
          type: meeting.type,
          participantAgentIds: req.body.participantAgentIds,
        },
      });

      // 활동 로그
      const actor = getActorInfo(req);
      await logActivity(db, {
        companyId,
        actorType: actor.actorType,
        actorId: actor.actorId,
        agentId: actor.agentId,
        action: "meeting.created",
        entityType: "meeting",
        entityId: meeting.id,
        details: { title: meeting.title, type: meeting.type },
      });

      res.status(201).json(meeting);
    },
  );

  // 회의 상세
  router.get("/meetings/:meetingId", async (req, res) => {
    const meetingId = req.params.meetingId as string;
    const meeting = await svc.get(meetingId);
    if (!meeting) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    assertCompanyAccess(req, meeting.companyId);
    res.json(meeting);
  });

  // 회의 종료
  router.post(
    "/meetings/:meetingId/conclude",
    validate(concludeMeetingSchema),
    async (req, res) => {
      const meetingId = req.params.meetingId as string;
      const meeting = await svc.get(meetingId);
      if (!meeting) {
        res.status(404).json({ error: "Not found" });
        return;
      }
      assertCompanyAccess(req, meeting.companyId);

      if (meeting.status === "concluded" || meeting.status === "cancelled") {
        res.status(409).json({ error: "이미 종료된 회의입니다." });
        return;
      }

      clearContinuationTimers(meetingId);

      const updated = await svc.conclude(meetingId, req.body);

      // 회의록 자동 생성 및 문서고 저장
      try {
        const agents = await agentsSvc.list(meeting.companyId);
        const agentMap = new Map(agents.map((a) => [a.id, a]));
        const messages = await svc.listMessages(meetingId);

        const participants = await svc.getParticipants(meetingId);
        const participantNames = participants.map((p) =>
          p.agentId ? (agentMap.get(p.agentId)?.name ?? p.agentId) : "Board"
        );
        const messagesForSummary = messages.map((m) => ({
          sender: m.senderAgentId ? (agentMap.get(m.senderAgentId)?.name ?? "Agent") : "Board",
          content: m.content,
          contentType: m.contentType,
          actionStatus: m.actionStatus,
        }));

        const meetingMinutes = formatSecretarySummary({
          title: meeting.title,
          type: meeting.type,
          createdAt: meeting.createdAt,
          participants: participantNames,
          messages: messagesForSummary,
        });

        // 문서 경로 생성: /meetings/YYYY-MM-DD/제목.md
        const meetingDate = new Date(meeting.createdAt);
        const dateStr = meetingDate.toISOString().split("T")[0]!; // YYYY-MM-DD
        const sanitizedTitle = meeting.title
          .replace(/[^a-zA-Z0-9가-힣\s-]/g, "")
          .replace(/\s+/g, "-")
          .slice(0, 50);
        const docPath = `/meetings/${dateStr}-${sanitizedTitle}.md`;

        await docsSvc.create(
          meeting.companyId,
          {
            path: docPath,
            title: `[회의록] ${meeting.title}`,
            content: meetingMinutes,
            tags: ["회의록", meeting.type === "sync" ? "실시간" : "비동기"],
          },
          null, // 비서가 생성한 것이므로 userId는 null
        );

        logger.info({ meetingId, docPath }, "Meeting minutes saved to documents");
      } catch (err) {
        // 회의록 저장 실패가 회의 종료를 막지 않음
        logger.warn({ err, meetingId }, "Failed to save meeting minutes to documents");
      }

      publishLiveEvent({
        companyId: meeting.companyId,
        type: "meeting.concluded" as any,
        payload: {
          meetingId: updated.id,
          summary: updated.summary,
        },
      });

      const actor = getActorInfo(req);
      await logActivity(db, {
        companyId: meeting.companyId,
        actorType: actor.actorType,
        actorId: actor.actorId,
        agentId: actor.agentId,
        action: "meeting.concluded",
        entityType: "meeting",
        entityId: updated.id,
        details: { summary: updated.summary },
      });

      res.json(updated);
    },
  );

  // 회의 삭제
  router.delete("/meetings/:meetingId", async (req, res) => {
    const meetingId = req.params.meetingId as string;
    const meeting = await svc.get(meetingId);
    if (!meeting) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    assertCompanyAccess(req, meeting.companyId);

    clearContinuationTimers(meetingId);

    await svc.delete(meetingId);

    const actor = getActorInfo(req);
    await logActivity(db, {
      companyId: meeting.companyId,
      actorType: actor.actorType,
      actorId: actor.actorId,
      agentId: actor.agentId,
      action: "meeting.deleted",
      entityType: "meeting",
      entityId: meetingId,
    });

    res.status(204).send();
  });

  // 발언 목록
  router.get("/meetings/:meetingId/messages", async (req, res) => {
    const meetingId = req.params.meetingId as string;
    const meeting = await svc.get(meetingId);
    if (!meeting) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    assertCompanyAccess(req, meeting.companyId);

    const messages = await svc.listMessages(meetingId);
    res.json(messages);
  });

  // 발언 추가
  router.post(
    "/meetings/:meetingId/messages",
    validate(createMeetingMessageSchema),
    async (req, res) => {
      const meetingId = req.params.meetingId as string;
      const meeting = await svc.get(meetingId);
      if (!meeting) {
        res.status(404).json({ error: "Not found" });
        return;
      }
      assertCompanyAccess(req, meeting.companyId);

      if (meeting.status === "concluded" || meeting.status === "cancelled") {
        res.status(409).json({ error: "종료된 회의에는 발언할 수 없습니다." });
        return;
      }

      const senderAgentId = req.body.senderAgentId ?? null;

      if (senderAgentId) {
        const sender = await agentsSvc.getById(senderAgentId);
        if (!sender || sender.companyId !== meeting.companyId) {
          res.status(422).json({ error: "Invalid senderAgentId for this company" });
          return;
        }
      }

      const message = await svc.addMessage(meetingId, senderAgentId, req.body);

      publishLiveEvent({
        companyId: meeting.companyId,
        type: "meeting.message",
        payload: { meetingId: meeting.id, message },
      });

      if (senderAgentId) {
        publishLiveEvent({
          companyId: meeting.companyId,
          type: "meeting.typing",
          payload: { meetingId: meeting.id, agentId: senderAgentId, isTyping: false },
        });
      }

      if (meeting.type === "sync") {
        const mentionedAgentIds = Array.isArray(req.body.mentionAgentIds)
          ? req.body.mentionAgentIds
          : undefined;
        void wakeSecretaryForRouting({
          meetingId,
          companyId: meeting.companyId,
          senderAgentId,
          content: message.content,
          triggerMessageId: message.id,
          mentionAgentIds: mentionedAgentIds,
        }).catch((err) => {
          logger.warn({ err, meetingId, senderAgentId }, "Failed to wake sync participants");
        });
        scheduleSyncContinuation({
          meetingId,
          companyId: meeting.companyId,
          senderAgentId,
          content: message.content,
          triggerMessageId: message.id,
          mentionAgentIds: mentionedAgentIds,
        });
      }

      res.status(201).json(message);
    },
  );

  // 참여자 목록
  router.get("/meetings/:meetingId/participants", async (req, res) => {
    const meetingId = req.params.meetingId as string;
    const meeting = await svc.get(meetingId);
    if (!meeting) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    assertCompanyAccess(req, meeting.companyId);

    const participants = await svc.getParticipants(meetingId);
    res.json(participants);
  });

  // 참여자 추가
  router.post(
    "/meetings/:meetingId/participants",
    validate(addParticipantSchema),
    async (req, res) => {
      const meetingId = req.params.meetingId as string;
      const meeting = await svc.get(meetingId);
      if (!meeting) {
        res.status(404).json({ error: "Not found" });
        return;
      }
      assertCompanyAccess(req, meeting.companyId);

      const participant = await svc.addParticipant(meetingId, req.body.agentId ?? null);
      res.status(201).json(participant);
    },
  );

  router.post(
    "/meetings/:meetingId/messages/:messageId/resolve",
    validate(resolveMessageActionSchema),
    async (req, res) => {
      const meetingId = req.params.meetingId as string;
      const messageId = req.params.messageId as string;
      const meeting = await svc.get(meetingId);
      if (!meeting) {
        res.status(404).json({ error: "Not found" });
        return;
      }
      assertCompanyAccess(req, meeting.companyId);

      const updated = await svc.resolveMessageAction(messageId, req.body.decision);
      if (!updated) {
        res.status(404).json({ error: "Message not found" });
        return;
      }

      publishLiveEvent({
        companyId: meeting.companyId,
        type: "meeting.message_resolved",
        payload: { meetingId, messageId, decision: req.body.decision },
      });

      res.json(updated);
    },
  );

  router.post("/meetings/:meetingId/generate-summary", async (req, res) => {
    const meetingId = req.params.meetingId as string;
    const meeting = await svc.get(meetingId);
    if (!meeting) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    assertCompanyAccess(req, meeting.companyId);

    const agents = await agentsSvc.list(meeting.companyId);
    const agentMap = new Map(agents.map((a) => [a.id, a]));
    const messages = await svc.listMessages(meetingId);

    const participants = await svc.getParticipants(meetingId);
    const participantNames = participants.map((p) => (p.agentId ? (agentMap.get(p.agentId)?.name ?? p.agentId) : "Board"));
    const messagesForSummary = messages.map((m) => ({
      sender: m.senderAgentId ? (agentMap.get(m.senderAgentId)?.name ?? "Agent") : "Board",
      content: m.content,
      contentType: m.contentType,
      actionStatus: m.actionStatus,
    }));

    const draft = formatSecretarySummary({
      title: meeting.title,
      type: meeting.type,
      createdAt: meeting.createdAt,
      participants: participantNames,
      messages: messagesForSummary,
    });

    res.json({ summary: draft });
  });

  // 비서가 호출: 특정 에이전트들을 깨워서 회의에 참여시킴
  router.post(
    "/meetings/:meetingId/wake-agents",
    validate(z.object({ agentIds: z.array(z.string().uuid()).min(1) })),
    async (req, res) => {
      const meetingId = req.params.meetingId as string;
      const meeting = await svc.get(meetingId);
      if (!meeting) {
        res.status(404).json({ error: "Not found" });
        return;
      }
      assertCompanyAccess(req, meeting.companyId);

      // 호출자가 비서인지 확인
      const callerAgentId = req.body.senderAgentId ?? (req as any).agent?.id;
      if (!callerAgentId) {
        res.status(401).json({ error: "Agent authentication required" });
        return;
      }

      const result = await wakeAgentsBySecretary({
        meetingId,
        agentIds: req.body.agentIds,
        callerAgentId,
      });

      if (!result.success) {
        res.status(403).json({ error: result.error });
        return;
      }

      res.json({ success: true, wokeCount: result.wokeCount });
    },
  );

  return router;
}
