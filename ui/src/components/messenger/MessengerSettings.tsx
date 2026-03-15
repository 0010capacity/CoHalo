import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  messengerApi,
  type MessengerChannel,
  type MessengerChannelDetail,
  type MessengerSession,
} from "@/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Loader2, MessageSquare, Trash2, Edit, Plus, Key } from "lucide-react";

const CHANNEL_META: Record<MessengerChannel, { name: string; description: string; targetLabel: string }> = {
  telegram: {
    name: "Telegram",
    description: "Connect Telegram bot for receiving messages",
    targetLabel: "Chat ID",
  },
  discord: {
    name: "Discord",
    description: "Connect Discord bot for receiving messages",
    targetLabel: "Channel ID",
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
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Assistant Messenger Control</h2>
        <p className="text-muted-foreground">
          Configure Telegram and Discord as external control channels for your secretary agent.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {(["telegram", "discord"] as const).map((channel) => {
          const existingChannel = channels.find((c) => c.channel === channel);
          const meta = CHANNEL_META[channel];

          return (
            <Card key={channel}>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <MessageSquare className="h-5 w-5" />
                    <CardTitle className="text-lg">{meta.name}</CardTitle>
                  </div>
                  {existingChannel && (
                    <Badge variant={existingChannel.isEnabled ? "default" : "secondary"}>
                      {existingChannel.isEnabled ? "Enabled" : "Disabled"}
                    </Badge>
                  )}
                </div>
                <CardDescription>{meta.description}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {existingChannel && (
                  <>
                    <div className="flex items-center justify-between">
                      <Label>Enabled</Label>
                      <Switch
                        checked={existingChannel.isEnabled}
                        onCheckedChange={(checked) => handleToggleEnabled(channel, checked)}
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <Label>Receive Messages</Label>
                      <Switch
                        checked={existingChannel.receiveEnabled}
                        onCheckedChange={(checked) => handleToggleReceive(channel, checked)}
                      />
                    </div>
                  </>
                )}

                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleOpenTokenDialog(channel)}
                  >
                    <Key className="h-4 w-4 mr-2" />
                    {existingChannel?.hasToken ? "Update Token" : "Add Token"}
                  </Button>
                  {existingChannel?.hasToken && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setSelectedChannel(channel)}
                    >
                      <Plus className="h-4 w-4 mr-2" />
                      Sessions
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Session Panel */}
      {selectedChannel && channelDetail && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>{CHANNEL_META[selectedChannel].name} Sessions</CardTitle>
              <Button size="sm" onClick={() => handleOpenSessionDialog()}>
                <Plus className="h-4 w-4 mr-2" />
                Add Session
              </Button>
            </div>
            <CardDescription>
              Configure which chats/channels to receive messages from and route to agents.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {channelDetail.sessions.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                No sessions configured. Add a session to start receiving messages.
              </p>
            ) : (
              <div className="space-y-2">
                {channelDetail.sessions.map((session) => (
                  <div
                    key={session.id}
                    className="flex items-center justify-between p-3 border rounded-lg"
                  >
                    <div>
                      <div className="font-medium">{session.name || session.targetId}</div>
                      <div className="text-sm text-muted-foreground">
                        {CHANNEL_META[selectedChannel].targetLabel}: {session.targetId}
                        {session.agentId && <span className="ml-2">→ Agent: {session.agentId}</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={session.isEnabled ? "default" : "secondary"}>
                        {session.isEnabled ? "Enabled" : "Disabled"}
                      </Badge>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleOpenSessionDialog(session)}
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => deleteSessionMutation.mutate(session.id)}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Token Dialog */}
      <Dialog open={showTokenDialog} onOpenChange={setShowTokenDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {selectedChannel && CHANNEL_META[selectedChannel].name} Bot Token
            </DialogTitle>
            <DialogDescription>
              Enter your bot token. For Telegram, get it from @BotFather. For Discord, get it from the Developer Portal.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Bot Token</Label>
              <Input
                type="password"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Enter bot token..."
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowTokenDialog(false)}>
              Cancel
            </Button>
            <Button onClick={handleSaveToken} disabled={!token || upsertChannelMutation.isPending}>
              {upsertChannelMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Save Token
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Session Dialog */}
      <Dialog open={showSessionDialog} onOpenChange={setShowSessionDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingSession ? "Edit Session" : "Add Session"}</DialogTitle>
            <DialogDescription>
              Configure a chat or channel to receive messages from.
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
                    ? "e.g., -1001234567890"
                    : "e.g., 123456789012345678"
                }
              />
            </div>
            <div className="space-y-2">
              <Label>Name (optional)</Label>
              <Input
                value={sessionName}
                onChange={(e) => setSessionName(e.target.value)}
                placeholder="Friendly name for this session"
              />
            </div>
            <div className="space-y-2">
              <Label>Agent ID (optional)</Label>
              <Input
                value={sessionAgentId}
                onChange={(e) => setSessionAgentId(e.target.value)}
                placeholder="Route messages to specific agent"
              />
            </div>
            <div className="space-y-2">
              <Label>Override Token (optional)</Label>
              <Input
                type="password"
                value={sessionToken}
                onChange={(e) => setSessionToken(e.target.value)}
                placeholder="Use different bot token for this session"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowSessionDialog(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleSaveSession}
              disabled={!sessionTargetId || createSessionMutation.isPending || updateSessionMutation.isPending}
            >
              {(createSessionMutation.isPending || updateSessionMutation.isPending) && (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              )}
              {editingSession ? "Update" : "Create"} Session
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
