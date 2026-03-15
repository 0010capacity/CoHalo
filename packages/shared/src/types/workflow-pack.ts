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
 * Workflow pack definition
 */
export interface WorkflowPack {
  id: string;
  key: WorkflowPackKey;
  name: string;
  description: string | null;
  inputSchema: WorkflowInputSchema;
  promptPreset: WorkflowPromptPreset;
  qaRules: WorkflowQaRules;
  outputTemplate: WorkflowOutputTemplate;
  routingKeywords: string[];
  costProfile: WorkflowCostProfile;
  isEnabled: boolean;
  isBuiltIn: boolean;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Seed data for initializing workflow packs
 */
export interface WorkflowPackSeed {
  key: WorkflowPackKey;
  name: string;
  inputSchema: WorkflowInputSchema;
  promptPreset: WorkflowPromptPreset;
  qaRules: WorkflowQaRules;
  outputTemplate: WorkflowOutputTemplate;
  routingKeywords: string[];
  costProfile: WorkflowCostProfile;
}
