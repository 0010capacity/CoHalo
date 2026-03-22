"use client"

import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Monitor, Moon, Sun, Bell, BellOff, Keyboard, Globe } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useSettings } from "@/context/SettingsContext"
import { useDialog } from "@/context/DialogContext"
import { cn } from "@/lib/utils"

export function AppSettingsModal() {
  const { t } = useTranslation()
  const { appSettingsOpen, closeAppSettings } = useDialog()
  const { settings, updateSettings, updateNotificationSettings } = useSettings()
  const [activeTab, setActiveTab] = useState("general")

  return (
    <Dialog open={appSettingsOpen} onOpenChange={(open) => !open && closeAppSettings()}>
      <DialogContent className="sm:max-w-[600px] max-h-[80vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle>{t("settings.title", "Settings")}</DialogTitle>
        </DialogHeader>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 overflow-hidden flex flex-col">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="general" className="gap-2">
              <Monitor className="size-4" />
              {t("settings.tabs.general", "General")}
            </TabsTrigger>
            <TabsTrigger value="shortcuts" className="gap-2">
              <Keyboard className="size-4" />
              {t("settings.tabs.shortcuts", "Shortcuts")}
            </TabsTrigger>
            <TabsTrigger value="notifications" className="gap-2">
              <Bell className="size-4" />
              {t("settings.tabs.notifications", "Notifications")}
            </TabsTrigger>
          </TabsList>

          <div className="flex-1 overflow-y-auto py-4">
            <TabsContent value="general" className="mt-0">
              <div className="space-y-6">
                {/* Theme */}
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label>{t("settings.theme.title", "Theme")}</Label>
                    <p className="text-sm text-muted-foreground">
                      {t("settings.theme.description", "Choose your preferred appearance")}
                    </p>
                  </div>
                  <Select
                    value={settings.theme}
                    onValueChange={(value) => updateSettings({ theme: value as "light" | "dark" | "system" })}
                  >
                    <SelectTrigger className="w-36">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="light">
                        <div className="flex items-center gap-2">
                          <Sun className="size-4" />
                          {t("settings.theme.light", "Light")}
                        </div>
                      </SelectItem>
                      <SelectItem value="dark">
                        <div className="flex items-center gap-2">
                          <Moon className="size-4" />
                          {t("settings.theme.dark", "Dark")}
                        </div>
                      </SelectItem>
                      <SelectItem value="system">
                        <div className="flex items-center gap-2">
                          <Monitor className="size-4" />
                          {t("settings.theme.system", "System")}
                        </div>
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Language */}
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label>{t("settings.language.title", "Language")}</Label>
                    <p className="text-sm text-muted-foreground">
                      {t("settings.language.description", "Select your preferred language")}
                    </p>
                  </div>
                  <Select
                    value={settings.language}
                    onValueChange={(value) => updateSettings({ language: value as "en" | "ko" })}
                  >
                    <SelectTrigger className="w-36">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="en">
                        <div className="flex items-center gap-2">
                          <Globe className="size-4" />
                          English
                        </div>
                      </SelectItem>
                      <SelectItem value="ko">
                        <div className="flex items-center gap-2">
                          <Globe className="size-4" />
                          한국어
                        </div>
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Run in Background */}
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label>{t("settings.background.title", "Run in Background")}</Label>
                    <p className="text-sm text-muted-foreground">
                      {t("settings.background.description", "Keep app running in system tray when closed")}
                    </p>
                  </div>
                  <Switch
                    checked={settings.runInBackground}
                    onCheckedChange={(checked) => updateSettings({ runInBackground: checked })}
                  />
                </div>
              </div>
            </TabsContent>

            <TabsContent value="shortcuts" className="mt-0">
              <div className="space-y-4">
                <p className="text-sm text-muted-foreground mb-4">
                  {t("settings.shortcuts.description", "Global keyboard shortcuts that work even when the app is not focused.")}
                </p>

                <ShortcutItem
                  label={t("settings.shortcuts.commandPalette", "Command Palette")}
                  shortcut="Cmd/Ctrl + K"
                />
                <ShortcutItem
                  label={t("settings.shortcuts.newIssue", "New Issue")}
                  shortcut="Cmd/Ctrl + N"
                />
                <ShortcutItem
                  label={t("settings.shortcuts.settings", "Settings")}
                  shortcut="Cmd/Ctrl + ,"
                />
                <ShortcutItem
                  label={t("settings.shortcuts.newAgent", "New Agent")}
                  shortcut="Cmd/Ctrl + Shift + A"
                />
              </div>
            </TabsContent>

            <TabsContent value="notifications" className="mt-0">
              <div className="space-y-6">
                {/* Master toggle */}
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label>{t("settings.notifications.enable", "Enable Notifications")}</Label>
                    <p className="text-sm text-muted-foreground">
                      {t("settings.notifications.enableDescription", "Receive desktop notifications for important events")}
                    </p>
                  </div>
                  <Switch
                    checked={settings.notifications.enabled}
                    onCheckedChange={(checked) =>
                      updateNotificationSettings({ enabled: checked })
                    }
                  />
                </div>

                {settings.notifications.enabled && (
                  <>
                    <div className="space-y-3">
                      <Label className="text-sm font-medium">
                        {t("settings.notifications.types", "Notification Types")}
                      </Label>

                      <NotificationToggle
                        label={t("settings.notifications.newIssue", "New Issue Created")}
                        description={t("settings.notifications.newIssueDesc", "When a new issue is created")}
                        checked={settings.notifications.newIssue}
                        onCheckedChange={(checked) =>
                          updateNotificationSettings({ newIssue: checked })
                        }
                      />

                      <NotificationToggle
                        label={t("settings.notifications.issueAssigned", "Issue Assigned")}
                        description={t("settings.notifications.issueAssignedDesc", "When an issue is assigned to you or an agent")}
                        checked={settings.notifications.issueAssigned}
                        onCheckedChange={(checked) =>
                          updateNotificationSettings({ issueAssigned: checked })
                        }
                      />

                      <NotificationToggle
                        label={t("settings.notifications.agentStatus", "Agent Status Changed")}
                        description={t("settings.notifications.agentStatusDesc", "When an agent starts, stops, or completes a task")}
                        checked={settings.notifications.agentStatus}
                        onCheckedChange={(checked) =>
                          updateNotificationSettings({ agentStatus: checked })
                        }
                      />

                      <NotificationToggle
                        label={t("settings.notifications.approvalRequired", "Approval Required")}
                        description={t("settings.notifications.approvalRequiredDesc", "When an agent requests approval for an action")}
                        checked={settings.notifications.approvalRequired}
                        onCheckedChange={(checked) =>
                          updateNotificationSettings({ approvalRequired: checked })
                        }
                      />

                      <NotificationToggle
                        label={t("settings.notifications.chatMention", "Chat Mention")}
                        description={t("settings.notifications.chatMentionDesc", "When someone mentions you in a chat")}
                        checked={settings.notifications.chatMention}
                        onCheckedChange={(checked) =>
                          updateNotificationSettings({ chatMention: checked })
                        }
                      />
                    </div>
                  </>
                )}
              </div>
            </TabsContent>
          </div>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}

function ShortcutItem({ label, shortcut }: { label: string; shortcut: string }) {
  return (
    <div className="flex items-center justify-between py-2">
      <span className="text-sm">{label}</span>
      <kbd className="text-xs bg-muted text-muted-foreground px-2 py-1 rounded border">
        {shortcut}
      </kbd>
    </div>
  )
}

function NotificationToggle({
  label,
  description,
  checked,
  onCheckedChange,
}: {
  label: string
  description: string
  checked: boolean
  onCheckedChange: (checked: boolean) => void
}) {
  return (
    <div className="flex items-center justify-between py-2">
      <div className="space-y-0.5">
        <Label className="text-sm font-normal">{label}</Label>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      <Switch checked={checked} onCheckedChange={onCheckedChange} />
    </div>
  )
}
