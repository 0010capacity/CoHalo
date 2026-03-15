import {
  pgTable,
  uuid,
  text,
  timestamp,
  jsonb,
  index,
  boolean,
} from "drizzle-orm/pg-core";

/**
 * Workflow pack keys - defines available workflow types
 */
export const WORKFLOW_PACK_KEYS = [
  "development",
  "novel",
  "report",
  "video_preprod",
  "web_research_report",
  "roleplay",
] as const;

export type WorkflowPackKey = (typeof WORKFLOW_PACK_KEYS)[number];

export const DEFAULT_WORKFLOW_PACK_KEY: WorkflowPackKey = "development";

/**
 * Check if a value is a valid workflow pack key
 */
export function isWorkflowPackKey(value: unknown): value is WorkflowPackKey {
  return typeof value === "string" && (WORKFLOW_PACK_KEYS as readonly string[]).includes(value);
}

/**
 * Input schema definition for a workflow pack
 */
export interface WorkflowInputSchema {
  required: string[];
  optional: string[];
}

/**
 * Prompt preset configuration
 */
export interface WorkflowPromptPreset {
  mode: string;
  [key: string]: unknown;
}

/**
 * QA rules configuration
 */
export interface WorkflowQaRules {
  [key: string]: unknown;
}

/**
 * Output template configuration
 */
export interface WorkflowOutputTemplate {
  sections: string[];
}

/**
 * Cost profile for workflow execution
 */
export interface WorkflowCostProfile {
  maxInputTokens: number;
  maxOutputTokens: number;
  maxRounds: number;
  defaultReasoning?: "low" | "medium" | "high";
}

/**
 * Workflow packs table - stores workflow pack definitions
 */
export const workflowPacks = pgTable(
  "workflow_packs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    key: text("key").notNull().unique(),
    name: text("name").notNull(),
    description: text("description"),
    inputSchema: jsonb("input_schema").$type<WorkflowInputSchema>().notNull(),
    promptPreset: jsonb("prompt_preset").$type<WorkflowPromptPreset>().notNull(),
    qaRules: jsonb("qa_rules").$type<WorkflowQaRules>().notNull(),
    outputTemplate: jsonb("output_template").$type<WorkflowOutputTemplate>().notNull(),
    routingKeywords: jsonb("routing_keywords").$type<string[]>().notNull().default([]),
    costProfile: jsonb("cost_profile").$type<WorkflowCostProfile>().notNull(),
    // Metadata
    isEnabled: boolean("is_enabled").notNull().default(true),
    isBuiltIn: boolean("is_built_in").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    keyIdx: index("workflow_packs_key_idx").on(table.key),
    isEnabledIdx: index("workflow_packs_is_enabled_idx").on(table.isEnabled),
  }),
);
