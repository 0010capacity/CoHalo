import { api, isTauri } from "./client";

export interface SkillCatalogEntry {
  rank: number;
  name: string;
  skillId: string;
  repo: string;
  installs: number;
}

export interface SkillCatalogDetail {
  title: string;
  description: string;
  whenToUse: string[];
  weeklyInstalls: string;
  firstSeen: string;
  installCommand: string;
  platforms: Array<{ name: string; installs: string }>;
  audits: Array<{ name: string; status: string }>;
}

export interface SkillCatalogListResult {
  skills: SkillCatalogEntry[];
  fromCache: boolean;
}

export interface SkillCatalogDetailResult {
  ok: boolean;
  detail: SkillCatalogDetail | null;
  fromCache: boolean;
}

export const skillCatalogApi = {
  list: () => {
    if (isTauri()) {
      // Stub: skill-catalog not yet implemented in Tauri backend
      return Promise.resolve({ skills: [], fromCache: false });
    }
    return api.get<SkillCatalogListResult>("/skill-catalog");
  },
  getDetail: (source: string, skillId: string) => {
    if (isTauri()) {
      // Stub: skill-catalog not yet implemented in Tauri backend
      return Promise.resolve({ ok: true, detail: null, fromCache: false });
    }
    return api.get<SkillCatalogDetailResult>(
      `/skill-catalog/detail?source=${encodeURIComponent(source)}&skillId=${encodeURIComponent(skillId)}`
    );
  },
  clearCache: () => {
    if (isTauri()) {
      return Promise.resolve({ ok: true });
    }
    return api.post<{ ok: boolean }>("/skill-catalog/clear-cache", {});
  },
};
