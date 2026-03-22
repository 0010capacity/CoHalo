/**
 * Skill categories for organizing skills
 */
export const SKILL_CATEGORIES = [
  "social", // Social media (Twitter/X, LinkedIn, etc.)
  "productivity", // Productivity tools (Notion, Obsidian, etc.)
  "communication", // Communication (Slack, Discord, Email)
  "development", // Development tools (GitHub, Git)
  "media", // Media handling (Images, Video, Audio)
  "automation", // Automation & workflows
  "data", // Data & analytics
  "assistant", // AI assistant features
  "system", // System utilities
  "other", // Uncategorized
] as const;

export type SkillCategory = (typeof SKILL_CATEGORIES)[number];

export interface SkillInstallSpec {
  id: string;
  kind: "brew" | "npm" | "go" | "uv" | "download";
  formula?: string;
  package?: string;
  module?: string;
  url?: string;
  bins: string[];
  label: string;
  os?: ("darwin" | "linux" | "win32")[];
}

export interface Skill {
  id: string;
  name: string;
  displayName: string;
  description: string;
  category: SkillCategory;
  emoji: string | null;
  homepage: string | null;
  requiresBins: string[];
  requiresEnv: string[];
  install: SkillInstallSpec[] | null;
  content: string | null;
  isBundled: boolean;
  isEnabled: boolean;
  installedProviders: string[];
  metadata: Record<string, unknown> | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AgentSkill {
  id: string;
  agentId: string;
  skillId: string;
  isEnabled: boolean;
  config: Record<string, unknown> | null;
  createdAt: Date;
  // Joined skill data
  skill?: Skill;
}

export interface SkillWithAssignment extends Skill {
  isAssigned: boolean;
  agentSkillId?: string;
  agentSkillEnabled?: boolean;
  agentSkillConfig?: Record<string, unknown> | null;
}
