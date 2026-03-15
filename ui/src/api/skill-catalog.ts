import { api } from "./client";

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
  list: () => api.get<SkillCatalogListResult>("/skill-catalog"),
  getDetail: (source: string, skillId: string) =>
    api.get<SkillCatalogDetailResult>(
      `/skill-catalog/detail?source=${encodeURIComponent(source)}&skillId=${encodeURIComponent(skillId)}`
    ),
  clearCache: () => api.post<{ ok: boolean }>("/skill-catalog/clear-cache", {}),
};
