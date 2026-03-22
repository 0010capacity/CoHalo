import type { ScheduledTask } from "@/lib/shared";
import { api } from "./client";

export const scheduledTasksApi = {
  list: (companyId: string) =>
    api.get<ScheduledTask[]>(
      `/companies/${companyId}/scheduled-tasks`,
      "list_scheduled_tasks",
      { companyId },
    ),
  get: (id: string) =>
    api.get<ScheduledTask>(
      `/scheduled-tasks/${id}`,
      "get_scheduled_task",
      { id },
    ),
  create: (companyId: string, data: Record<string, unknown>) =>
    api.post<ScheduledTask>(
      `/companies/${companyId}/scheduled-tasks`,
      data,
      "create_scheduled_task",
      { input: { companyId, ...data } },
    ),
  update: (id: string, data: Record<string, unknown>) =>
    api.patch<ScheduledTask>(
      `/scheduled-tasks/${id}`,
      data,
      "update_scheduled_task",
      { id, input: data },
    ),
  delete: (id: string) =>
    api.delete<ScheduledTask>(
      `/scheduled-tasks/${id}`,
      "delete_scheduled_task",
      { id },
    ),
  toggle: (id: string, enabled: boolean) =>
    api.post<ScheduledTask>(
      `/scheduled-tasks/${id}/toggle`,
      { enabled },
      "toggle_scheduled_task",
      { id, enabled },
    ),
};
