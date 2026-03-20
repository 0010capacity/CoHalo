import {
  pgTable,
  uuid,
  text,
  timestamp,
  boolean,
  jsonb,
  index,
} from "drizzle-orm/pg-core";
import { agents } from "./agents.js";

/**
 * Skill categories for organizing skills
 */
export const SKILL_CATEGORIES = [
  "social",
  "productivity",
  "communication",
  "development",
  "media",
  "automation",
  "data",
  "assistant",
  "system",
  "other",
] as const;

export type SkillCategory = (typeof SKILL_CATEGORIES)[number];

/**
 * Skills table - stores all available skills (global registry)
 */
export const skills = pgTable(
  "skills",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull().unique(),
    displayName: text("display_name").notNull(),
    description: text("description").notNull(),
    category: text("category").notNull().default("other"),
    emoji: text("emoji"),
    homepage: text("homepage"),
    // Installation requirements
    requiresBins: jsonb("requires_bins").$type<string[]>().notNull().default([]),
    requiresEnv: jsonb("requires_env").$type<string[]>().notNull().default([]),
    // Install instructions (brew, npm, go, etc.)
    install: jsonb("install").$type<SkillInstallSpec[]>(),
    // Skill content (the actual SKILL.md content)
    content: text("content"),
    // Which providers have this skill installed (e.g., ["claude-code", "codex"])
    installedProviders: jsonb("installed_providers").$type<string[]>().notNull().default([]),
    // Metadata
    isBundled: boolean("is_bundled").notNull().default(true),
    isEnabled: boolean("is_enabled").notNull().default(true),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    categoryIdx: index("skills_category_idx").on(table.category),
    isEnabledIdx: index("skills_is_enabled_idx").on(table.isEnabled),
  }),
);

/**
 * Agent-Skills junction table - many-to-many relationship
 */
export const agentSkills = pgTable(
  "agent_skills",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    agentId: uuid("agent_id").notNull().references(() => agents.id, { onDelete: "cascade" }),
    skillId: uuid("skill_id").notNull().references(() => skills.id, { onDelete: "cascade" }),
    isEnabled: boolean("is_enabled").notNull().default(true),
    // Per-agent configuration overrides
    config: jsonb("config").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    agentIdx: index("agent_skills_agent_idx").on(table.agentId),
    skillIdx: index("agent_skills_skill_idx").on(table.skillId),
    uniqueAgentSkill: index("agent_skills_unique_idx").on(table.agentId, table.skillId),
  }),
);

/**
 * Installation specification for a skill
 */
/**
 * Installation specification for a skill
 */
export interface SkillInstallSpec {
  id: string;
  kind: "brew" | "npm" | "go" | "uv" | "download";
  formula?: string; // for brew
  package?: string; // for npm/go
  module?: string; // for go
  url?: string; // for download
  bins: string[];
  label: string;
  os?: ("darwin" | "linux" | "win32")[];
}

/**
 * Skill learning provider type
 */
export type SkillLearnProvider = "claude" | "codex" | "gemini" | "opencode" | "kimi";

/**
 * Skill history provider (includes non-CLI agents)
 */
export type SkillHistoryProvider = SkillLearnProvider | "copilot" | "antigravity" | "api";

/**
 * Skill learning status
 */
export type SkillLearnStatus = "queued" | "running" | "succeeded" | "failed";

/**
 * Skill learning history table - tracks skill learning/unlearning operations
 */
export const skillLearningHistory = pgTable(
  "skill_learning_history",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    jobId: uuid("job_id").notNull(),
    provider: text("provider").notNull(),
    repo: text("repo").notNull(),
    skillId: text("skill_id").notNull(),
    skillLabel: text("skill_label").notNull(),
    status: text("status").notNull(),
    command: text("command").notNull(),
    error: text("error"),
    runStartedAt: timestamp("run_started_at", { withTimezone: true }),
    runCompletedAt: timestamp("run_completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    jobIdIdx: index("skill_learning_history_job_id_idx").on(table.jobId),
    providerIdx: index("skill_learning_history_provider_idx").on(table.provider),
    skillIdIdx: index("skill_learning_history_skill_id_idx").on(table.skillId),
  }),
);

/**
 * Skill learning job from the catalog
 */
export interface SkillCatalogEntry {
  rank: number;
  name: string;
  skillId: string;
  repo: string;
  installs: number;
}

/**
 * Skill detail from the catalog
 */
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

/**
 * Skill learning job in progress
 */
export interface SkillLearnJob {
  id: string;
  repo: string;
  skillId: string;
  providers: SkillLearnProvider[];
  agents: string[];
  assignToAgentIds?: string[];
  status: SkillLearnStatus;
  command: string;
  createdAt: Date;
  startedAt: Date | null;
  completedAt: Date | null;
  updatedAt: Date;
  exitCode: number | null;
  logTail: string[];
  error: string | null;
}
