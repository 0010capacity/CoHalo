import { z } from "zod";
import { WORKFLOW_PACK_KEYS } from "../types/workflow-pack.js";

const inputSchemaSchema = z.object({
  required: z.array(z.string()),
  optional: z.array(z.string()),
});

const promptPresetSchema = z.record(z.string(), z.unknown());

const qaRulesSchema = z.record(z.string(), z.unknown());

const outputTemplateSchema = z.object({
  sections: z.array(z.string()),
});

const costProfileSchema = z.object({
  maxInputTokens: z.number().int().positive(),
  maxOutputTokens: z.number().int().positive(),
  maxRounds: z.number().int().positive(),
  defaultReasoning: z.enum(["low", "medium", "high"]).optional(),
});

export const workflowPackKeySchema = z.enum(WORKFLOW_PACK_KEYS);

export const createWorkflowPackSchema = z.object({
  key: workflowPackKeySchema,
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional().nullable(),
  inputSchema: inputSchemaSchema,
  promptPreset: promptPresetSchema,
  qaRules: qaRulesSchema,
  outputTemplate: outputTemplateSchema,
  routingKeywords: z.array(z.string()).default([]),
  costProfile: costProfileSchema,
});

export type CreateWorkflowPack = z.infer<typeof createWorkflowPackSchema>;

export const updateWorkflowPackSchema = createWorkflowPackSchema.partial().extend({
  isEnabled: z.boolean().optional(),
});

export type UpdateWorkflowPack = z.infer<typeof updateWorkflowPackSchema>;

export const updateProjectDefaultPackSchema = z.object({
  defaultPackKey: workflowPackKeySchema.nullable(),
});

export type UpdateProjectDefaultPack = z.infer<typeof updateProjectDefaultPackSchema>;

export const classifyTaskSchema = z.object({
  taskDescription: z.string().min(1),
  projectId: z.string().uuid().optional().nullable(),
});

export type ClassifyTask = z.infer<typeof classifyTaskSchema>;
