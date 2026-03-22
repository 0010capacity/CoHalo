import React, { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Clock, Plus, Pencil, Trash2, ToggleLeft, ToggleRight, Calendar, Wand2, Loader2, FolderOpen } from "lucide-react";
import { scheduledTasksApi } from "../api/scheduled-tasks";
import { projectsApi } from "../api/projects";
import { useCompany } from "../context/CompanyContext";
import { useBreadcrumbs } from "../context/BreadcrumbContext";
import { scheduledTasksKeys } from "../lib/queryKeys";
import { EmptyState } from "../components/EmptyState";
import { PageSkeleton } from "../components/PageSkeleton";
import { getHumanDescription, getNextRuns, parseCronExpression, type ScheduleConfig, buildCronExpression } from "../lib/cron-builder";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { ScheduledTask } from "@/lib/shared";
import type { ScheduleFrequency } from "@/lib/cron-builder";
import { invoke } from "@tauri-apps/api/core";

type Frequency = ScheduleFrequency;

function formatDate(date: string | Date | null | undefined): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  if (isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

function formatShortDate(date: Date | null | undefined): string {
  if (!date || isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

// Mini Timeline Component
function MiniTimeline({ cron, locale }: { cron: string; locale: string }) {
  const config = parseCronExpression(cron);
  if (!config) {
    return (
      <div className="mt-3 pt-3 border-t border-border/50">
        <p className="text-xs text-muted-foreground">Invalid schedule</p>
      </div>
    );
  }

  const days = locale === "ko"
    ? ["일", "월", "화", "수", "목", "금", "토"]
    : ["S", "M", "T", "W", "T", "F", "S"];

  const today = new Date().getDay();
  const now = new Date();
  const currentHour = now.getHours();
  const currentMinute = now.getMinutes();

  // Get active days for weekly schedules
  const activeDays = config.frequency === "weekly"
    ? (config.daysOfWeek ?? [])
    : config.frequency === "daily" || config.frequency === "hourly" || config.frequency === "minutes"
      ? [0, 1, 2, 3, 4, 5, 6]
      : [];

  // Get schedule time
  const scheduleHour = config.hour ?? 9;
  const scheduleMinute = config.minute ?? 0;

  return (
    <div className="mt-3 pt-3 border-t border-border/50">
      <div className="flex items-center justify-between">
        {/* Week days */}
        <div className="flex gap-1">
          {days.map((day, index) => {
            const isActive = activeDays.includes(index);
            const isToday = index === today;
            const hasPassedToday = isToday && (currentHour > scheduleHour || (currentHour === scheduleHour && currentMinute >= scheduleMinute));

            return (
              <div
                key={index}
                className={cn(
                  "w-7 h-7 rounded-full flex items-center justify-center text-xs font-medium transition-colors",
                  isActive
                    ? "bg-primary/20 text-primary"
                    : "bg-muted/50 text-muted-foreground",
                  isToday && isActive && "ring-2 ring-primary ring-offset-1 ring-offset-background",
                  hasPassedToday && isActive && "opacity-50"
                )}
              >
                {day}
              </div>
            );
          })}
        </div>

        {/* Time indicator */}
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Clock className="h-3 w-3" />
          <span>
            {String(scheduleHour).padStart(2, "0")}:{String(scheduleMinute).padStart(2, "0")}
          </span>
        </div>
      </div>
    </div>
  );
}

interface ScheduleDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task?: ScheduledTask | null;
  onSave: (data: CreateInput) => Promise<void>;
  saving: boolean;
}

interface CreateInput {
  name: string;
  cron_expression: string;
  prompt: string;
  [key: string]: unknown;
}

function ScheduleDialog({ open, onOpenChange, task, onSave, saving }: ScheduleDialogProps) {
  const { t, i18n } = useTranslation("pages");
  const locale = i18n.language;
  const { selectedCompanyId } = useCompany();
  const [name, setName] = useState("");
  const [frequency, setFrequency] = useState<Frequency>("daily");
  const [minute, setMinute] = useState(0);
  const [hour, setHour] = useState(9);
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>([1]);
  const [dayOfMonth, setDayOfMonth] = useState(1);
  const [intervalMinutes, setIntervalMinutes] = useState(5);
  const [prompt, setPrompt] = useState("");
  const [projectId, setProjectId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refining, setRefining] = useState(false);

  // Fetch projects for selection
  const { data: projects } = useQuery({
    queryKey: ["projects", selectedCompanyId],
    queryFn: () => projectsApi.list(selectedCompanyId!),
    enabled: !!selectedCompanyId,
  });

  useEffect(() => {
    if (task) {
      setName(task.name);
      setPrompt(task.prompt);
      setProjectId(task.project_id);
      // Parse existing cron and populate form
      const parts = task.cron_expression.trim().split(/\s+/);
      if (parts.length === 5) {
        const [min, hr, dom, , dow] = parts;
        if (min.startsWith("*/")) {
          setFrequency("minutes");
          setIntervalMinutes(parseInt(min.slice(2), 10) || 5);
        } else if (min === "0" && hr === "*") {
          setFrequency("hourly");
        } else if (dom === "*" && dow === "*") {
          setFrequency("daily");
          setMinute(parseInt(min, 10) || 0);
          setHour(parseInt(hr, 10) || 9);
        } else if (dom === "*") {
          setFrequency("weekly");
          setMinute(parseInt(min, 10) || 0);
          setHour(parseInt(hr, 10) || 9);
          setDaysOfWeek(dow.split(",").map(Number));
        } else {
          setFrequency("monthly");
          setMinute(parseInt(min, 10) || 0);
          setHour(parseInt(hr, 10) || 9);
          setDayOfMonth(parseInt(dom, 10) || 1);
        }
      }
    } else {
      setName("");
      setFrequency("daily");
      setMinute(0);
      setHour(9);
      setDaysOfWeek([1]);
      setDayOfMonth(1);
      setIntervalMinutes(5);
      setPrompt("");
      setProjectId(null);
    }
    setError(null);
  }, [task, open]);

  const config: ScheduleConfig = {
    frequency,
    minute,
    hour,
    daysOfWeek,
    dayOfMonth,
    intervalMinutes,
  };

  const cronExpression = buildCronExpression(config);
  const humanDesc = getHumanDescription(cronExpression, locale);
  const nextRuns = getNextRuns(cronExpression, 3);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError(t("schedules.name") + " required");
      return;
    }
    if (!prompt.trim()) {
      setError(t("schedules.prompt") + " required");
      return;
    }
    try {
      await onSave({ name: name.trim(), cron_expression: cronExpression, prompt: prompt.trim(), project_id: projectId });
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save");
    }
  }

  const toggleDay = (day: number) => {
    setDaysOfWeek((prev) =>
      prev.includes(day) ? prev.filter((x) => x !== day) : [...prev, day]
    );
  };

  // Refine prompt with AI assistant
  const handleRefinePrompt = async () => {
    if (!prompt.trim()) return;
    setRefining(true);
    try {
      const frequencyLabel = locale === "ko"
        ? t(`schedules.frequency_${frequency}`)
        : frequency;

      const result = await invoke<{ prompt: string; suggestions: string[] }>(
        "refine_schedule_prompt",
        {
          draft: prompt,
          scheduleName: name || (locale === "ko" ? "스케줄" : "Schedule"),
          scheduleFrequency: frequencyLabel,
        }
      );

      if (result.prompt) {
        setPrompt(result.prompt);
      }
    } catch (err) {
      console.error("Failed to refine prompt:", err);
    } finally {
      setRefining(false);
    }
  };

  const dayOptions = locale === "ko"
    ? [
        { value: 0, label: t("schedules.days.sun") },
        { value: 1, label: t("schedules.days.mon") },
        { value: 2, label: t("schedules.days.tue") },
        { value: 3, label: t("schedules.days.wed") },
        { value: 4, label: t("schedules.days.thu") },
        { value: 5, label: t("schedules.days.fri") },
        { value: 6, label: t("schedules.days.sat") },
      ]
    : [
        { value: 0, label: t("schedules.days.sun") },
        { value: 1, label: t("schedules.days.mon") },
        { value: 2, label: t("schedules.days.tue") },
        { value: 3, label: t("schedules.days.wed") },
        { value: 4, label: t("schedules.days.thu") },
        { value: 5, label: t("schedules.days.fri") },
        { value: 6, label: t("schedules.days.sat") },
      ];

  // Hour options (0-23)
  const hourOptions = Array.from({ length: 24 }, (_, i) => i);
  // Minute options (0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55)
  const minuteOptions = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {task ? t("schedules.edit_schedule") : t("schedules.create_schedule")}
          </DialogTitle>
          <DialogDescription className="sr-only">
            {task ? t("schedules.edit_schedule") : t("schedules.create_schedule")}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <p className="text-sm text-destructive">{error}</p>
          )}

          <div className="space-y-2">
            <Label htmlFor="name">{t("schedules.name")}</Label>
            <Input
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("schedules.name_placeholder")}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="project">{t("schedules.project")}</Label>
            <Select value={projectId || "none"} onValueChange={(v) => setProjectId(v === "none" ? null : v)}>
              <SelectTrigger>
                <SelectValue placeholder={t("schedules.select_project")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">{t("schedules.no_project")}</SelectItem>
                {projects?.map((project) => (
                  <SelectItem key={project.id} value={project.id}>
                    {project.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="frequency">{t("schedules.frequency")}</Label>
            <Select value={frequency} onValueChange={(v) => setFrequency(v as Frequency)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="minutes">{t("schedules.frequency_minutes")}</SelectItem>
                <SelectItem value="hourly">{t("schedules.frequency_hourly")}</SelectItem>
                <SelectItem value="daily">{t("schedules.frequency_daily")}</SelectItem>
                <SelectItem value="weekly">{t("schedules.frequency_weekly")}</SelectItem>
                <SelectItem value="monthly">{t("schedules.frequency_monthly")}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {frequency === "minutes" && (
            <div className="space-y-2">
              <Label htmlFor="interval">{t("schedules.interval_minutes")}</Label>
              <Select value={String(intervalMinutes)} onValueChange={(v) => setIntervalMinutes(parseInt(v, 10) || 5)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[1, 2, 5, 10, 15, 20, 30, 45, 60].map((m) => (
                    <SelectItem key={m} value={String(m)}>{m}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {frequency === "hourly" && (
            <p className="text-sm text-muted-foreground">
              {locale === "ko" ? "매시간 정각에 실행됩니다" : "Runs at the top of every hour"}
            </p>
          )}

          {(frequency === "daily" || frequency === "weekly" || frequency === "monthly") && (
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>{t("schedules.hour")}</Label>
                <Select value={String(hour)} onValueChange={(v) => setHour(parseInt(v, 10) || 0)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="max-h-[200px]">
                    {hourOptions.map((h) => (
                      <SelectItem key={h} value={String(h)}>
                        {String(h).padStart(2, "0")}
                        {locale === "ko" ? "시" : `:00`}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>{t("schedules.minute")}</Label>
                <Select value={String(minute)} onValueChange={(v) => setMinute(parseInt(v, 10) || 0)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {minuteOptions.map((m) => (
                      <SelectItem key={m} value={String(m)}>
                        {String(m).padStart(2, "0")}
                        {locale === "ko" ? "분" : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          {frequency === "weekly" && (
            <div className="space-y-2">
              <Label>{t("schedules.days_of_week")}</Label>
              <div className="flex flex-wrap gap-1.5">
                {dayOptions.map((day) => (
                  <button
                    key={day.value}
                    type="button"
                    onClick={() => toggleDay(day.value)}
                    className={cn(
                      "px-3 py-1.5 text-sm rounded-full border transition-colors",
                      daysOfWeek.includes(day.value)
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-background hover:bg-accent border-input"
                    )}
                  >
                    {day.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {frequency === "monthly" && (
            <div className="space-y-2">
              <Label>{t("schedules.day_of_month")}</Label>
              <Select value={String(dayOfMonth)} onValueChange={(v) => setDayOfMonth(parseInt(v, 10) || 1)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-[200px]">
                  {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                    <SelectItem key={d} value={String(d)}>
                      {d}{locale === "ko" ? "일" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="prompt">{t("schedules.prompt")}</Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleRefinePrompt}
                disabled={refining || !prompt.trim()}
                className="gap-2"
              >
                {refining ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Wand2 className="h-4 w-4" />
                )}
                {t("schedules.refine_prompt")}
              </Button>
            </div>
            <textarea
              id="prompt"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={t("schedules.prompt_placeholder")}
              className="w-full min-h-[100px] px-3 py-2 text-sm rounded-md border border-input bg-background resize-none focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div className="rounded-md bg-muted p-3 space-y-2">
            <p className="text-sm font-medium">{t("schedules.preview")}</p>
            <p className="text-sm text-foreground">{humanDesc}</p>
            <p className="text-xs text-muted-foreground font-mono">{cronExpression}</p>
            {nextRuns.length > 0 && (
              <div className="pt-2 space-y-1">
                <p className="text-xs text-muted-foreground">{t("schedules.next_runs")}:</p>
                <div className="flex flex-wrap gap-1.5">
                  {nextRuns.map((d, i) => (
                    <Badge key={i} variant="secondary" className="text-xs">
                      {formatShortDate(d)}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("schedules.cancel")}
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? t("schedules.saving") : task ? t("schedules.save") : t("schedules.create_schedule")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// Schedule Card Component
function ScheduleCard({
  task,
  projects,
  onEdit,
  onDelete,
  onToggle,
  locale,
}: {
  task: ScheduledTask;
  projects?: { id: string; name: string }[];
  onEdit: () => void;
  onDelete: () => void;
  onToggle: () => void;
  locale: string;
}) {
  const { t } = useTranslation("pages");
  const humanDesc = getHumanDescription(task.cron_expression, locale);
  const nextRuns = getNextRuns(task.cron_expression, 3);
  const project = task.project_id ? projects?.find(p => p.id === task.project_id) : null;

  return (
    <Card className="overflow-hidden">
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between">
          <div className="flex-1 min-w-0">
            <CardTitle className="text-lg truncate">{task.name}</CardTitle>
            <p className="text-sm text-muted-foreground mt-1">{humanDesc}</p>
            {project && (
              <div className="flex items-center gap-1.5 mt-1 text-xs text-muted-foreground">
                <FolderOpen className="h-3 w-3" />
                <span>{project.name}</span>
              </div>
            )}
          </div>
          <Badge
            variant={task.enabled ? "default" : "secondary"}
            className={cn(
              "ml-2 shrink-0",
              task.enabled && "bg-green-600 hover:bg-green-700"
            )}
          >
            {task.enabled ? t("schedules.status_enabled") : t("schedules.status_disabled")}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {/* Prompt preview */}
        <p className="text-sm text-muted-foreground line-clamp-2">{task.prompt}</p>

        {/* Mini timeline */}
        <MiniTimeline cron={task.cron_expression} locale={locale} />

        {/* Next runs */}
        {nextRuns.length > 0 && nextRuns[0] && !isNaN(nextRuns[0].getTime()) && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Calendar className="h-3 w-3" />
            <span>{t("schedules.next_run")}:</span>
            <span className="font-medium">{formatShortDate(nextRuns[0])}</span>
          </div>
        )}

        {/* Last run info */}
        {task.last_run_at && (
          <div className="text-xs text-muted-foreground">
            {t("schedules.last_run")}: {formatDate(task.last_run_at)}
          </div>
        )}

        {/* Actions */}
        <div className="flex items-center justify-between pt-2 border-t border-border/50">
          <button
            onClick={onToggle}
            className="flex items-center gap-1.5 text-sm hover:opacity-80 transition-opacity"
          >
            {task.enabled ? (
              <ToggleRight className="h-5 w-5 text-green-600" />
            ) : (
              <ToggleLeft className="h-5 w-5 text-muted-foreground" />
            )}
            <span className={task.enabled ? "text-green-600" : "text-muted-foreground"}>
              {task.enabled ? t("schedules.status_enabled") : t("schedules.status_disabled")}
            </span>
          </button>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon-sm" onClick={onEdit}>
              <Pencil className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="icon-sm" onClick={onDelete}>
              <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export function Schedules() {
  const { t, i18n } = useTranslation("pages");
  const locale = i18n.language;
  const { selectedCompanyId } = useCompany();
  const { setBreadcrumbs } = useBreadcrumbs();
  const queryClient = useQueryClient();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<ScheduledTask | null>(null);

  useEffect(() => {
    setBreadcrumbs([{ label: t("schedules.title") }]);
  }, [setBreadcrumbs, t]);

  const { data: tasks, isLoading, error } = useQuery({
    queryKey: scheduledTasksKeys.list(selectedCompanyId!),
    queryFn: () => scheduledTasksApi.list(selectedCompanyId!),
    enabled: !!selectedCompanyId,
  });

  // Fetch projects for display
  const { data: projects } = useQuery({
    queryKey: ["projects", selectedCompanyId],
    queryFn: () => projectsApi.list(selectedCompanyId!),
    enabled: !!selectedCompanyId,
  });

  const createMutation = useMutation({
    mutationFn: (data: { name: string; cron_expression: string; prompt: string }) =>
      scheduledTasksApi.create(selectedCompanyId!, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: scheduledTasksKeys.list(selectedCompanyId!) });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Record<string, unknown> }) =>
      scheduledTasksApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: scheduledTasksKeys.list(selectedCompanyId!) });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => scheduledTasksApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: scheduledTasksKeys.list(selectedCompanyId!) });
    },
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) =>
      scheduledTasksApi.toggle(id, enabled),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: scheduledTasksKeys.list(selectedCompanyId!) });
    },
  });

  if (!selectedCompanyId) {
    return <EmptyState icon={Clock} message={t("schedules.select_company")} />;
  }

  if (isLoading) {
    return <PageSkeleton />;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">{t("schedules.title")}</h1>
        <Button
          onClick={() => {
            setEditingTask(null);
            setDialogOpen(true);
          }}
        >
          <Plus className="h-4 w-4 mr-1" />
          {t("schedules.new_schedule")}
        </Button>
      </div>

      {error && <p className="text-sm text-destructive">{error.message}</p>}

      {tasks && tasks.length === 0 ? (
        <EmptyState
          icon={Clock}
          message={t("schedules.no_schedules")}
        />
      ) : tasks && tasks.length > 0 ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {tasks.map((task) => (
            <ScheduleCard
              key={task.id}
              task={task}
              projects={projects}
              locale={locale}
              onEdit={() => {
                setEditingTask(task);
                setDialogOpen(true);
              }}
              onDelete={() => {
                if (confirm(t("schedules.delete_confirm"))) {
                  deleteMutation.mutate(task.id);
                }
              }}
              onToggle={() => toggleMutation.mutate({ id: task.id, enabled: !task.enabled })}
            />
          ))}
        </div>
      ) : null}

      <ScheduleDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        task={editingTask}
        onSave={async (data) => {
          if (editingTask) {
            await updateMutation.mutateAsync({ id: editingTask.id, data });
          } else {
            await createMutation.mutateAsync(data);
          }
        }}
        saving={createMutation.isPending || updateMutation.isPending}
      />
    </div>
  );
}
