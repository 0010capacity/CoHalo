import { z } from "zod";
import { SKILL_CATEGORIES } from "../types/skill.js";

const skillInstallSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(["brew", "npm", "go", "uv", "download"]),
  formula: z.string().optional(),
  package: z.string().optional(),
  module: z.string().optional(),
  url: z.string().url().optional(),
  bins: z.array(z.string().min(1)),
  label: z.string().min(1),
  os: z.array(z.enum(["darwin", "linux", "win32"])).optional(),
});

export const createSkillSchema = z.object({
  name: z
    .string()
    .min(1)
    .max(100)
    .regex(/^[a-z0-9-]+$/, "Name must be lowercase alphanumeric with hyphens"),
  displayName: z.string().min(1).max(100),
  description: z.string().min(1).max(500),
  category: z.enum(SKILL_CATEGORIES).default("other"),
  emoji: z.string().max(10).optional().nullable(),
  homepage: z.string().url().optional().nullable(),
  requiresBins: z.array(z.string()).default([]),
  requiresEnv: z.array(z.string()).default([]),
  install: z.array(skillInstallSchema).optional().nullable(),
  content: z.string().optional().nullable(),
  metadata: z.record(z.string(), z.unknown()).optional().nullable(),
  installedProviders: z.array(z.string()).optional(),
});

export type CreateSkill = z.infer<typeof createSkillSchema>;

export const updateSkillSchema = createSkillSchema.partial().extend({
  isEnabled: z.boolean().optional(),
});

export type UpdateSkill = z.infer<typeof updateSkillSchema>;

export const assignSkillSchema = z.object({
  skillId: z.string().uuid(),
  isEnabled: z.boolean().default(true),
  config: z.record(z.string(), z.unknown()).optional().nullable(),
});

export type AssignSkill = z.infer<typeof assignSkillSchema>;

export const updateAgentSkillSchema = z.object({
  config: z.record(z.string(), z.unknown()).optional().nullable(),
  isEnabled: z.boolean().optional(),
});

export type UpdateAgentSkill = z.infer<typeof updateAgentSkillSchema>;

export const batchAssignSchema = z.object({
  skillIds: z.array(z.string().uuid()).min(1),
});

export type BatchAssign = z.infer<typeof batchAssignSchema>;

export const batchUnassignSchema = z.object({
  skillIds: z.array(z.string().uuid()).min(1),
});

export type BatchUnassign = z.infer<typeof batchUnassignSchema>;
