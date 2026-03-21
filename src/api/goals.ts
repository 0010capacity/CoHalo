import type { Goal } from "@/lib/shared";
import { api } from "./client";

export const goalsApi = {
  list: (companyId: string) => api.get<Goal[]>(
    `/companies/${companyId}/goals`,
    "get_goals",
    { company_id: companyId },
  ),
  get: (id: string) => api.get<Goal>(
    `/goals/${id}`,
    "get_goal",
    { id },
  ),
  create: (companyId: string, data: Record<string, unknown>) =>
    api.post<Goal>(
      `/companies/${companyId}/goals`,
      data,
      "create_goal",
      { input: { company_id: companyId, ...data } },
    ),
  update: (id: string, data: Record<string, unknown>) =>
    api.patch<Goal>(
      `/goals/${id}`,
      data,
      "update_goal",
      { id, input: data },
    ),
  remove: (id: string) =>
    api.delete<Goal>(
      `/goals/${id}`,
      "delete_goal",
      { id },
    ),
};
