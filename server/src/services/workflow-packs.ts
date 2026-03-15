import type { Db } from "@paperclipai/db";
import { workflowPacks, projects } from "@paperclipai/db";
import type {
  WorkflowInputSchema,
  WorkflowPromptPreset,
  WorkflowQaRules,
  WorkflowOutputTemplate,
  WorkflowCostProfile,
} from "@paperclipai/db";
import { and, eq } from "drizzle-orm";
import type { CreateWorkflowPack, UpdateWorkflowPack } from "@paperclipai/shared";
import { DEFAULT_WORKFLOW_PACK_SEEDS } from "../workflow-packs/definitions.js";
import {
  resolveProjectDefaultPackKey,
  classifyTaskByKeywords,
  resolveWorkflowPackKeyForTask,
} from "../workflow-packs/classifier.js";

export function workflowPackService(db: Db) {
  return {
    /**
     * Initialize built-in workflow packs from seed data
     */
    async initializeBuiltInPacks() {
      const existing = await db.select().from(workflowPacks);
      const existingKeys = new Set(existing.map((p) => p.key));

      const toInsert = DEFAULT_WORKFLOW_PACK_SEEDS.filter(
        (seed) => !existingKeys.has(seed.key),
      );

      if (toInsert.length === 0) return [];

      return db
        .insert(workflowPacks)
        .values(
          toInsert.map((seed) => ({
            key: seed.key,
            name: seed.name,
            description: null,
            inputSchema: seed.inputSchema,
            promptPreset: seed.promptPreset,
            qaRules: seed.qaRules,
            outputTemplate: seed.outputTemplate,
            routingKeywords: seed.routingKeywords,
            costProfile: seed.costProfile,
            isBuiltIn: true,
            isEnabled: true,
          })),
        )
        .returning();
    },

    /**
     * List all workflow packs
     */
    async listAll() {
      return db
        .select()
        .from(workflowPacks)
        .where(eq(workflowPacks.isEnabled, true))
        .orderBy(workflowPacks.name);
    },

    /**
     * Get a workflow pack by key
     */
    async getByKey(key: string) {
      const [pack] = await db
        .select()
        .from(workflowPacks)
        .where(eq(workflowPacks.key, key))
        .limit(1);
      return pack ?? null;
    },

    /**
     * Get a workflow pack by ID
     */
    async getById(id: string) {
      const [pack] = await db
        .select()
        .from(workflowPacks)
        .where(eq(workflowPacks.id, id))
        .limit(1);
      return pack ?? null;
    },

    /**
     * Create a custom workflow pack
     */
    async create(data: CreateWorkflowPack) {
      const [pack] = await db
        .insert(workflowPacks)
        .values({
          key: data.key,
          name: data.name,
          description: data.description ?? null,
          inputSchema: data.inputSchema as WorkflowInputSchema,
          promptPreset: data.promptPreset as WorkflowPromptPreset,
          qaRules: data.qaRules as WorkflowQaRules,
          outputTemplate: data.outputTemplate as WorkflowOutputTemplate,
          routingKeywords: data.routingKeywords,
          costProfile: data.costProfile as WorkflowCostProfile,
          isBuiltIn: false,
          isEnabled: true,
        })
        .returning();
      return pack;
    },

    /**
     * Update a workflow pack (only custom packs)
     */
    async update(id: string, data: UpdateWorkflowPack) {
      const [existing] = await db
        .select()
        .from(workflowPacks)
        .where(eq(workflowPacks.id, id));
      if (!existing) return null;

      // Only allow updating custom packs
      if (existing.isBuiltIn) {
        return null;
      }

      const [updated] = await db
        .update(workflowPacks)
        .set({
          name: data.name ?? existing.name,
          description: data.description !== undefined ? data.description : existing.description,
          inputSchema: (data.inputSchema ?? existing.inputSchema) as WorkflowInputSchema,
          promptPreset: (data.promptPreset ?? existing.promptPreset) as WorkflowPromptPreset,
          qaRules: (data.qaRules ?? existing.qaRules) as WorkflowQaRules,
          outputTemplate: (data.outputTemplate ?? existing.outputTemplate) as WorkflowOutputTemplate,
          routingKeywords: data.routingKeywords ?? existing.routingKeywords,
          costProfile: (data.costProfile ?? existing.costProfile) as WorkflowCostProfile,
          isEnabled: data.isEnabled !== undefined ? data.isEnabled : existing.isEnabled,
          updatedAt: new Date(),
        })
        .where(eq(workflowPacks.id, id))
        .returning();
      return updated ?? null;
    },

    /**
     * Delete a workflow pack (only custom packs)
     */
    async delete(id: string) {
      const [existing] = await db
        .select()
        .from(workflowPacks)
        .where(eq(workflowPacks.id, id));
      if (!existing) return false;

      if (existing.isBuiltIn) {
        return false;
      }

      await db.delete(workflowPacks).where(eq(workflowPacks.id, id));
      return true;
    },

    /**
     * Get project's default pack key
     */
    async getProjectDefaultPack(projectId: string) {
      return resolveProjectDefaultPackKey(db, projectId);
    },

    /**
     * Set project's default pack
     */
    async setProjectDefaultPack(projectId: string, packKey: string | null) {
      const [updated] = await db
        .update(projects)
        .set({
          defaultPackKey: packKey,
          updatedAt: new Date(),
        })
        .where(eq(projects.id, projectId))
        .returning();
      return updated ?? null;
    },

    /**
     * Classify a task description
     */
    classifyTask(taskDescription: string) {
      return classifyTaskByKeywords(taskDescription);
    },

    /**
     * Resolve workflow pack for a task
     */
    async resolvePackForTask(
      projectId: string | null | undefined,
      taskDescription?: string,
      explicitPackKey?: string,
    ) {
      return resolveWorkflowPackKeyForTask(db, {
        explicitPackKey,
        projectId,
        taskDescription,
      });
    },
  };
}
