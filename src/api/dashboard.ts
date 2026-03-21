import type { DashboardSummary } from "@/lib/shared";
import { api, isTauri } from "./client";
import { invoke } from "@tauri-apps/api/core";

export const dashboardApi = {
  summary: (companyId: string) => {
    if (isTauri()) {
      return invoke<DashboardSummary>("get_dashboard_summary", { companyId });
    }
    return api.get<DashboardSummary>(`/companies/${companyId}/dashboard`);
  },
};
