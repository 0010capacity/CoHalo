import { useState, useRef, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { MeetingMessageItem } from "./MeetingMessage";
import { useMeetingMessages, useConcludeMeeting, useSendMeetingMessage, useResolveMeetingAction, useGenerateMeetingSummary } from "../../hooks/useLiveEvents";
import { useMeetingTyping } from "../../context/MeetingTypingContext";
import type { Meeting } from "../../api/meetings";

interface Agent {
  id: string;
  name: string;
  role: string;
}

interface Props {
  meeting: Meeting;
  agents: Agent[];
  onConcluded?: () => void;
}

export function MeetingRoom({ meeting, agents, onConcluded }: Props) {
  const { t } = useTranslation("components");
  const { data: messages = [], isLoading } = useMeetingMessages(meeting.id);
  const concludeMutation = useConcludeMeeting();
  const sendMutation = useSendMeetingMessage();
  const resolveActionMutation = useResolveMeetingAction();
  const generateSummaryMutation = useGenerateMeetingSummary();
  const { getTypingAgents } = useMeetingTyping();
  const [input, setInput] = useState("");
  const [showConcludeModal, setShowConcludeModal] = useState(false);
  const [summary, setSummary] = useState("");
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionIndex, setMentionIndex] = useState(0);
  const [mentionAgentIds, setMentionAgentIds] = useState<string[]>([]);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const agentMap = Object.fromEntries(agents.map((a) => [a.id, a]));
  const typingAgentIds = getTypingAgents(meeting.id);
  const typingAgentNames = typingAgentIds
    .map((id) => agentMap[id]?.name ?? id.slice(0, 8))
    .filter(Boolean);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (!showConcludeModal) return;

    window.history.pushState({ concludeModal: true }, "");

    const handlePopState = (e: PopStateEvent) => {
      if (showConcludeModal) {
        e.preventDefault();
        setShowConcludeModal(false);
      }
    };

    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, [showConcludeModal]);

  const handleOpenConclude = async () => {
    setShowConcludeModal(true);
    setSummary("");
    try {
      const result = await generateSummaryMutation.mutateAsync(meeting.id);
      setSummary(result.summary);
    } catch {
      setSummary("");
    }
  };

  const handleSend = async () => {
    const content = input.trim();
    if (!content || sendMutation.isPending) return;

    setInput("");
    try {
      await sendMutation.mutateAsync({
        meetingId: meeting.id,
        content,
        contentType: "text",
        mentionAgentIds,
      });
      setMentionAgentIds([]);
      closeMentionMenu();
    } catch (err) {
      console.error("Failed to send message:", err);
      setInput(content);
    }
  };

  const handleConclude = async () => {
    if (!summary.trim()) return;
    try {
      await concludeMutation.mutateAsync({ meetingId: meeting.id, summary });
      setShowConcludeModal(false);
      onConcluded?.();
    } catch (err) {
      console.error("Failed to conclude meeting:", err);
    }
  };

  const handleActionConfirm = async (messageId: string) => {
    try {
      await resolveActionMutation.mutateAsync({
        meetingId: meeting.id,
        messageId,
        decision: "confirmed",
      });
    } catch (err) {
      console.error("Failed to confirm action:", err);
    }
  };

  const handleActionReject = async (messageId: string) => {
    try {
      await resolveActionMutation.mutateAsync({
        meetingId: meeting.id,
        messageId,
        decision: "rejected",
      });
    } catch (err) {
      console.error("Failed to reject action:", err);
    }
  };

  const isActive = meeting.status === "in_progress" || meeting.status === "scheduled";

  const typingLabel = (() => {
    if (typingAgentNames.length === 0) return null;
    if (typingAgentNames.length === 1) {
      return t("meeting.typing_one", { agent: typingAgentNames[0] });
    }
    return t("meeting.typing_many", { agents: typingAgentNames.join(", ") });
  })();

  const mentionCandidates = mentionQuery === null
    ? []
    : agents.filter((agent) => agent.name.toLowerCase().includes(mentionQuery.toLowerCase())).slice(0, 8);

  useEffect(() => {
    if (mentionCandidates.length === 0) {
      setMentionIndex(0);
      return;
    }
    if (mentionIndex >= mentionCandidates.length) {
      setMentionIndex(0);
    }
  }, [mentionCandidates.length, mentionIndex]);

  const closeMentionMenu = () => {
    setMentionQuery(null);
    setMentionIndex(0);
  };

  const recalcMentionAgentIds = (nextContent: string) => {
    const lower = nextContent.toLowerCase();
    const ids = agents
      .filter((agent) => lower.includes(`@${agent.name.toLowerCase()}`))
      .map((agent) => agent.id);
    setMentionAgentIds(ids);
  };

  const handleInputChange = (nextValue: string) => {
    setInput(nextValue);
    recalcMentionAgentIds(nextValue);

    const caret = inputRef.current?.selectionStart ?? nextValue.length;
    const head = nextValue.slice(0, caret);
    const match = /(?:^|\s)@([a-zA-Z0-9._-]*)$/.exec(head);
    if (!match) {
      closeMentionMenu();
      return;
    }
    setMentionQuery(match[1] ?? "");
  };

  const applyMention = (agentName: string) => {
    const textarea = inputRef.current;
    if (!textarea) return;
    const caret = textarea.selectionStart;
    const head = input.slice(0, caret);
    const tail = input.slice(caret);
    const match = /(?:^|\s)@([a-zA-Z0-9._-]*)$/.exec(head);
    if (!match) return;

    const tokenStart = match.index + (match[0].startsWith(" ") ? 1 : 0);
    const nextValue = `${input.slice(0, tokenStart)}@${agentName} ${tail}`;
    setInput(nextValue);
    recalcMentionAgentIds(nextValue);
    closeMentionMenu();

    requestAnimationFrame(() => {
      const nextCaret = tokenStart + agentName.length + 2;
      textarea.focus();
      textarea.setSelectionRange(nextCaret, nextCaret);
    });
  };

  return (
    <div className="flex h-full flex-col bg-background">
      {/* Meeting room header */}
      <div className="flex items-center justify-between border-b px-4 py-3">
        <div>
          <div className="flex items-center gap-2">
            {meeting.status === "in_progress" && (
              <span className="h-2 w-2 animate-pulse rounded-full bg-green-400" />
            )}
            <h2 className="font-semibold text-foreground">{meeting.title}</h2>
            <Badge variant={meeting.type === "sync" ? "default" : "secondary"}>
              {meeting.type === "sync" ? t("meeting.sync") : t("meeting.async")}
            </Badge>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {t("meeting.participants", { count: agents.length })}
          </p>
        </div>

        {isActive && (
          <Button
            variant="outline"
            size="sm"
            onClick={handleOpenConclude}
          >
            {t("meeting.end")}
          </Button>
        )}

        {meeting.status === "concluded" && (
          <Badge variant="outline">{t("meeting.ended")}</Badge>
        )}
      </div>

      {/* Messages list */}
      <div className="flex-1 overflow-y-auto px-4 py-4">
        {isLoading ? (
          <div className="flex h-full items-center justify-center">
            <p className="text-sm text-muted-foreground">{t("common.loading")}</p>
          </div>
        ) : messages.length === 0 ? (
          <div className="mt-8 text-center">
            <p className="text-sm text-muted-foreground">{t("meeting.empty")}</p>
          </div>
        ) : (
          <div className="space-y-5">
            {messages.map((msg) => (
              <MeetingMessageItem
                key={msg.id}
                message={msg}
                agent={msg.senderAgentId ? agentMap[msg.senderAgentId] : undefined}
                isCurrentUser={msg.senderAgentId === null}
                onActionConfirm={handleActionConfirm}
                onActionReject={handleActionReject}
              />
            ))}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {isActive && typingLabel && (
        <div className="flex items-center gap-2 px-4 pb-1">
          <span className="flex gap-0.5">
            <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground [animation-delay:0ms]" />
            <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground [animation-delay:150ms]" />
            <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground [animation-delay:300ms]" />
          </span>
          <p className="text-xs text-muted-foreground">{typingLabel}</p>
        </div>
      )}

      {/* Summary (if concluded) */}
      {meeting.status === "concluded" && meeting.summary && (
        <div className="mx-4 mb-3 rounded-lg border border-border bg-muted/50 p-3">
          <p className="mb-1 text-xs font-semibold text-muted-foreground">{t("meeting.notes")}</p>
          <p className="whitespace-pre-wrap text-sm text-foreground">{meeting.summary}</p>
        </div>
      )}

      {/* Input area (active meetings only) */}
      {isActive && (
        <div className="relative border-t px-4 py-3">
          <p className="mb-2 text-xs text-muted-foreground">{t("meeting.mention_hint")}</p>
          <div className="flex items-end gap-2">
            <Textarea
              ref={inputRef}
              value={input}
              onChange={(e) => handleInputChange(e.target.value)}
              onKeyDown={(e) => {
                if (mentionQuery !== null && mentionCandidates.length > 0) {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setMentionIndex((prev) => Math.min(prev + 1, mentionCandidates.length - 1));
                    return;
                  }
                  if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setMentionIndex((prev) => Math.max(prev - 1, 0));
                    return;
                  }
                  if (e.key === "Enter" || e.key === "Tab") {
                    e.preventDefault();
                    const selected = mentionCandidates[mentionIndex];
                    if (selected) applyMention(selected.name);
                    return;
                  }
                  if (e.key === "Escape") {
                    e.preventDefault();
                    closeMentionMenu();
                    return;
                  }
                }
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder={t("meeting.placeholder")}
              className="max-h-32 min-h-[40px] flex-1 resize-none"
              rows={1}
              disabled={sendMutation.isPending}
            />
            {mentionQuery !== null && mentionCandidates.length > 0 && (
              <div className="absolute bottom-16 left-4 z-20 min-w-[220px] rounded-md border border-border bg-popover shadow-md">
                {mentionCandidates.map((agent, idx) => (
                  <button
                    key={agent.id}
                    type="button"
                    className={cn(
                      "block w-full px-3 py-1.5 text-left text-sm hover:bg-accent/50",
                      idx === mentionIndex && "bg-accent",
                    )}
                    onMouseDown={(event) => {
                      event.preventDefault();
                      applyMention(agent.name);
                    }}
                    onMouseEnter={() => setMentionIndex(idx)}
                  >
                    @{agent.name}
                  </button>
                ))}
              </div>
            )}
            <Button
              onClick={handleSend}
              disabled={!input.trim() || sendMutation.isPending}
              size="sm"
            >
              {sendMutation.isPending ? "..." : t("meeting.send")}
            </Button>
          </div>
        </div>
      )}

      {/* Conclude modal */}
      <Dialog open={showConcludeModal} onOpenChange={setShowConcludeModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("meeting.end_title")}</DialogTitle>
            <DialogDescription>{t("meeting.end_desc")}</DialogDescription>
          </DialogHeader>
          {generateSummaryMutation.isPending ? (
            <div className="flex min-h-[120px] items-center justify-center rounded-md border bg-muted/30">
              <p className="text-sm text-muted-foreground">{t("meeting.generating_summary")}</p>
            </div>
          ) : (
            <>
              {generateSummaryMutation.isError && !summary && (
                <p className="text-xs text-destructive">{t("meeting.generate_summary_error")}</p>
              )}
              <Textarea
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder={t("meeting.summary_placeholder")}
                className="min-h-[120px]"
              />
            </>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setShowConcludeModal(false)}>
              {t("meeting.cancel")}
            </Button>
            <Button
              onClick={handleConclude}
              disabled={!summary.trim() || concludeMutation.isPending || generateSummaryMutation.isPending}
            >
              {concludeMutation.isPending ? "..." : t("meeting.end_confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
