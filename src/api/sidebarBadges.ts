import type { SidebarBadges } from "@/lib/shared";
import { api, isTauri } from "./client";
import { invoke } from "@tauri-apps/api/core";

export const sidebarBadgesApi = {
  get: (companyId: string) => {
    if (isTauri()) {
      return invoke<SidebarBadges>("get_sidebar_badges", { companyId });
    }
    return api.get<SidebarBadges>(`/companies/${companyId}/sidebar-badges`);
  },
};
