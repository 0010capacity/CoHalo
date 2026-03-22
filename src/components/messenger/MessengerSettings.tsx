import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  messengerApi,
  type MessengerChannel,
  type MessengerChannelDetail,
  type MessengerSession,
} from "@/api";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Loader2, MessageSquare, Trash2, Edit, Plus, Key, Send } from "lucide-react";

const CHANNEL_META: Record<MessengerChannel, { name: string; description: string; targetLabel: string }> = {
  telegram: {
    name: "Telegram",
    description: "Telegram 봇을 연결하여 메시지를 수신합니다",
    targetLabel: "채팅 ID",
  },
  discord: {
    name: "Discord",
    description: "Discord 봇을 연결하여 메시지를 수신합니다",
    targetLabel: "채널 ID",
  },
};

interface MessengerSettingsProps {
  companyId: string;
}

export function MessengerSettings({ companyId }: MessengerSettingsProps) {
  const queryClient = useQueryClient();
  const [selectedChannel, setSelectedChannel] = useState<MessengerChannel | null>(null);
  const [showTokenDialog, setShowTokenDialog] = useState(false);
  const [showSessionDialog, setShowSessionDialog] = useState(false);
  const [editingSession, setEditingSession] = useState<MessengerSession | null>(null);

  // Token form state
  const [token, setToken] = useState("");

  // Session form state
  const [sessionTargetId, setSessionTargetId] = useState("");
  const [sessionName, setSessionName] = useState("");
  const [sessionAgentId, setSessionAgentId] = useState("");
  const [sessionToken, setSessionToken] = useState("");

  // Fetch channels
  const { data: channels = [], isLoading } = useQuery({
    queryKey: ["messenger", "channels", companyId],
    queryFn: () => messengerApi.listChannels(companyId),
  });

  // Fetch channel detail when selected
  const { data: channelDetail } = useQuery({
    queryKey: ["messenger", "channel", companyId, selectedChannel],
    queryFn: () => messengerApi.getChannel(companyId, selectedChannel!),
    enabled: !!selectedChannel,
  });

  // Upsert channel mutation
  const upsertChannelMutation = useMutation({
    mutationFn: (input: { channel: MessengerChannel; token?: string; isEnabled?: boolean; receiveEnabled?: boolean }) =>
      messengerApi.upsertChannel(companyId, input.channel, {
        token: input.token,
        isEnabled: input.isEnabled,
        receiveEnabled: input.receiveEnabled,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["messenger", "channels", companyId] });
      queryClient.invalidateQueries({ queryKey: ["messenger", "channel", companyId, selectedChannel] });
      setShowTokenDialog(false);
      setToken("");
    },
  });

  // Create session mutation
  const createSessionMutation = useMutation({
    mutationFn: () =>
      messengerApi.createSession(companyId, {
        channelId: channelDetail!.id,
        targetId: sessionTargetId,
        name: sessionName || undefined,
        agentId: sessionAgentId || undefined,
        token: sessionToken || undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["messenger", "channel", companyId, selectedChannel] });
      resetSessionForm();
      setShowSessionDialog(false);
    },
  });

  // Update session mutation
  const updateSessionMutation = useMutation({
    mutationFn: () =>
      messengerApi.updateSession(companyId, editingSession!.id, {
        targetId: sessionTargetId,
        name: sessionName || undefined,
        agentId: sessionAgentId || undefined,
        token: sessionToken || undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["messenger", "channel", companyId, selectedChannel] });
      resetSessionForm();
      setShowSessionDialog(false);
      setEditingSession(null);
    },
  });

  // Delete session mutation
  const deleteSessionMutation = useMutation({
    mutationFn: (sessionId: string) => messengerApi.deleteSession(companyId, sessionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["messenger", "channel", companyId, selectedChannel] });
    },
  });

  const resetSessionForm = () => {
    setSessionTargetId("");
    setSessionName("");
    setSessionAgentId("");
    setSessionToken("");
  };

  const handleOpenTokenDialog = (channel: MessengerChannel) => {
    setSelectedChannel(channel);
    setShowTokenDialog(true);
  };

  const handleSaveToken = () => {
    if (selectedChannel && token) {
      upsertChannelMutation.mutate({ channel: selectedChannel, token });
    }
  };

  const handleOpenSessionDialog = (session?: MessengerSession) => {
    if (session) {
      setEditingSession(session);
      setSessionTargetId(session.targetId);
      setSessionName(session.name || "");
      setSessionAgentId(session.agentId || "");
      setSessionToken("");
    } else {
      setEditingSession(null);
      resetSessionForm();
    }
    setShowSessionDialog(true);
  };

  const handleSaveSession = () => {
    if (editingSession) {
      updateSessionMutation.mutate();
    } else {
      createSessionMutation.mutate();
    }
  };

  const handleToggleEnabled = (channel: MessengerChannel, isEnabled: boolean) => {
    upsertChannelMutation.mutate({ channel, isEnabled });
  };

  const handleToggleReceive = (channel: MessengerChannel, receiveEnabled: boolean) => {
    upsertChannelMutation.mutate({ channel, receiveEnabled });
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-8">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        {(["telegram", "discord"] as const).map((channel) => {
          const existingChannel = channels.find((c) => c.channel === channel);
          const meta = CHANNEL_META[channel];

          return (
            <div key={channel} className="rounded-lg border border-border p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
                    <MessageSquare className="h-4 w-4 text-primary" />
                  </div>
                  <div>
                    <div className="font-medium">{meta.name}</div>
                    <div className="text-xs text-muted-foreground">{meta.description}</div>
                  </div>
                </div>
                {existingChannel && (
                  <Badge variant={existingChannel.isEnabled ? "default" : "secondary"} className="text-xs">
                    {existingChannel.isEnabled ? "활성" : "비활성"}
                  </Badge>
                )}
              </div>

              {existingChannel ? (
                <>
                  <div className="flex items-center justify-between py-1">
                    <span className="text-sm">활성화</span>
                    <Switch
                      checked={existingChannel.isEnabled}
                      onCheckedChange={(checked) => handleToggleEnabled(channel, checked)}
                    />
                  </div>
                  <div className="flex items-center justify-between py-1">
                    <span className="text-sm">메시지 수신</span>
                    <Switch
                      checked={existingChannel.receiveEnabled}
                      onCheckedChange={(checked) => handleToggleReceive(channel, checked)}
                    />
                  </div>
                </>
              ) : null}

              <div className="flex gap-2 pt-1">
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-1"
                  onClick={() => handleOpenTokenDialog(channel)}
                >
                  <Key className="h-3.5 w-3.5 mr-1.5" />
                  {existingChannel?.hasToken ? "토큰 변경" : "토큰 추가"}
                </Button>
                {existingChannel?.hasToken && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSelectedChannel(channel);
                      handleOpenSessionDialog();
                    }}
                  >
                    <Plus className="h-3.5 w-3.5 mr-1" />
                    세션
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Session Panel */}
      {selectedChannel && channelDetail && (
        <div className="rounded-lg border border-border p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Send className="h-4 w-4 text-muted-foreground" />
              <span className="font-medium">{CHANNEL_META[selectedChannel].name} 세션</span>
            </div>
            <Button size="sm" variant="outline" onClick={() => handleOpenSessionDialog()}>
              <Plus className="h-3.5 w-3.5 mr-1" />
              세션 추가
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            메시지를 수신할 채팅/채널을 구성하고 에이전트로 라우팅합니다.
          </p>

          {channelDetail.sessions.length === 0 ? (
            <p className="text-sm text-muted-foreground py-2">
              설정된 세션이 없습니다.
            </p>
          ) : (
            <div className="space-y-2">
              {channelDetail.sessions.map((session) => (
                <div
                  key={session.id}
                  className="flex items-center justify-between p-3 rounded-md bg-muted/30"
                >
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-sm truncate">
                      {session.name || session.targetId}
                    </div>
                    <div className="text-xs text-muted-foreground truncate">
                      {CHANNEL_META[selectedChannel].targetLabel}: {session.targetId}
                      {session.agentId && <span className="ml-2">→ 에이전트: {session.agentId}</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 ml-2">
                    <Badge variant={session.isEnabled ? "default" : "secondary"} className="text-xs">
                      {session.isEnabled ? "활성" : "비활성"}
                    </Badge>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => handleOpenSessionDialog(session)}
                    >
                      <Edit className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => deleteSessionMutation.mutate(session.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-destructive" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Token Dialog */}
      <Dialog open={showTokenDialog} onOpenChange={setShowTokenDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {selectedChannel && CHANNEL_META[selectedChannel].name} 봇 토큰
            </DialogTitle>
            <DialogDescription>
              봇 토큰을 입력하세요. Telegram은 @BotFather에서, Discord는 Developer Portal에서 얻을 수 있습니다.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>봇 토큰</Label>
              <Input
                type="password"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="봇 토큰을 입력하세요..."
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowTokenDialog(false)}>
              취소
            </Button>
            <Button onClick={handleSaveToken} disabled={!token || upsertChannelMutation.isPending}>
              {upsertChannelMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              토큰 저장
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Session Dialog */}
      <Dialog open={showSessionDialog} onOpenChange={setShowSessionDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingSession ? "세션 수정" : "세션 추가"}</DialogTitle>
            <DialogDescription>
              메시지를 수신할 채팅 또는 채널을 구성합니다.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>{selectedChannel && CHANNEL_META[selectedChannel].targetLabel}</Label>
              <Input
                value={sessionTargetId}
                onChange={(e) => setSessionTargetId(e.target.value)}
                placeholder={
                  selectedChannel === "telegram"
                    ? "예: -1001234567890"
                    : "예: 123456789012345678"
                }
              />
            </div>
            <div className="space-y-2">
              <Label>이름 (선택)</Label>
              <Input
                value={sessionName}
                onChange={(e) => setSessionName(e.target.value)}
                placeholder="세션의 표시 이름"
              />
            </div>
            <div className="space-y-2">
              <Label>에이전트 ID (선택)</Label>
              <Input
                value={sessionAgentId}
                onChange={(e) => setSessionAgentId(e.target.value)}
                placeholder="메시지를 라우팅할 에이전트"
              />
            </div>
            <div className="space-y-2">
              <Label>토큰 덮어쓰기 (선택)</Label>
              <Input
                type="password"
                value={sessionToken}
                onChange={(e) => setSessionToken(e.target.value)}
                placeholder="이 세션에 다른 봇 토큰 사용"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowSessionDialog(false)}>
              취소
            </Button>
            <Button
              onClick={handleSaveSession}
              disabled={!sessionTargetId || createSessionMutation.isPending || updateSessionMutation.isPending}
            >
              {(createSessionMutation.isPending || updateSessionMutation.isPending) && (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              )}
              {editingSession ? "수정" : "생성"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
