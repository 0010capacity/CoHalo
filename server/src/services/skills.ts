import type { Db } from "@cohalo/db";
import { skills, agentSkills, DEFAULT_SKILLS } from "@cohalo/db";
import { and, eq, inArray, not } from "drizzle-orm";
import type { CreateSkill, UpdateSkill } from "@cohalo/shared";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BUNDLED_SKILLS_DIR = path.resolve(__dirname, "../../../packages/db/bundled-skills");

export function skillService(db: Db) {
  const bundledSkillsDir = BUNDLED_SKILLS_DIR;

  /**
   * Get bundled skill content from file
   */
  function getBundledSkillContent(skillName: string): string | null {
    const skill = DEFAULT_SKILLS.find((s) => s.name === skillName);
    if (!skill?.contentPath) return null;
    try {
      const filePath = path.join(bundledSkillsDir, skill.contentPath);
      return fs.readFileSync(filePath, "utf-8");
    } catch (error) {
      console.error(`Failed to read bundled skill content for ${skillName}:`, error);
      return null;
    }
  }

  return {
    /**
     * Create a new custom skill
     */
    async create(data: CreateSkill) {
      const [skill] = await db
        .insert(skills)
        .values({
          name: data.name,
          displayName: data.displayName,
          description: data.description,
          category: data.category,
          emoji: data.emoji ?? null,
          homepage: data.homepage ?? null,
          requiresBins: data.requiresBins ?? [],
          requiresEnv: data.requiresEnv ?? [],
          install: data.install ?? null,
          content: data.content ?? null,
          installedProviders: data.installedProviders ?? [],
          isBundled: false,
          isEnabled: true,
          metadata: data.metadata ?? null,
        })
        .returning();
      return skill;
    },

    /**
     * Update a skill (only custom skills)
     */
    async update(id: string, data: UpdateSkill) {
      const [existing] = await db.select().from(skills).where(eq(skills.id, id));
      if (!existing) return null;

      // Only allow updating custom skills
      if (existing.isBundled) {
        return null;
      }

      const [updated] = await db
        .update(skills)
        .set({
          name: data.name ?? existing.name,
          displayName: data.displayName ?? existing.displayName,
          description: data.description ?? existing.description,
          category: data.category ?? existing.category,
          emoji: data.emoji !== undefined ? data.emoji : existing.emoji,
          homepage: data.homepage !== undefined ? data.homepage : existing.homepage,
          requiresBins: data.requiresBins ?? existing.requiresBins,
          requiresEnv: data.requiresEnv ?? existing.requiresEnv,
          install: data.install !== undefined ? data.install : existing.install,
          content: data.content !== undefined ? data.content : existing.content,
          metadata: data.metadata !== undefined ? data.metadata : existing.metadata,
          isEnabled: data.isEnabled !== undefined ? data.isEnabled : existing.isEnabled,
          updatedAt: new Date(),
        })
        .where(eq(skills.id, id))
        .returning();
      return updated ?? null;
    },

    /**
     * Delete a skill (only custom skills)
     */
    async delete(id: string) {
      const [existing] = await db.select().from(skills).where(eq(skills.id, id));
      if (!existing) return false;

      // Only allow deleting custom skills
      if (existing.isBundled) {
        return false;
      }

      await db.delete(skills).where(eq(skills.id, id));
      return true;
    },

    /**
     * List all enabled skills (global registry)
     */
    async listAll() {
      const dbSkills = await db
        .select()
        .from(skills)
        .where(eq(skills.isEnabled, true))
        .orderBy(skills.category, skills.name);

      // Merge content from files for bundled skills
      return dbSkills.map((skill) => {
        if (skill.isBundled) {
          return {
            ...skill,
            content: getBundledSkillContent(skill.name),
          };
        }
        return skill;
      });
    },

    /**
     * List skills by category
     */
    async listByCategory(category: string) {
      const dbSkills = await db
        .select()
        .from(skills)
        .where(and(eq(skills.category, category), eq(skills.isEnabled, true)))
        .orderBy(skills.name);

      // Merge content from files for bundled skills
      return dbSkills.map((skill) => {
        if (skill.isBundled) {
          return {
            ...skill,
            content: getBundledSkillContent(skill.name),
          };
        }
        return skill;
      });
    },

    /**
     * Get a skill by ID
     */
    async getById(id: string) {
      const [skill] = await db.select().from(skills).where(eq(skills.id, id));
      if (!skill) return null;

      // If bundled, load content from file
      if (skill.isBundled) {
        return {
          ...skill,
          content: getBundledSkillContent(skill.name),
        };
      }
      return skill;
    },

    /**
     * Get a skill by name
     */
    async getByName(name: string) {
      const [skill] = await db.select().from(skills).where(eq(skills.name, name));
      if (!skill) return null;

      // If bundled, load content from file
      if (skill.isBundled) {
        return {
          ...skill,
          content: getBundledSkillContent(skill.name),
        };
      }
      return skill;
    },

    /**
     * List skills assigned to an agent with assignment info
     */
    async listForAgent(agentId: string) {
      const assigned = await db
        .select({
          id: skills.id,
          name: skills.name,
          displayName: skills.displayName,
          description: skills.description,
          category: skills.category,
          emoji: skills.emoji,
          homepage: skills.homepage,
          requiresBins: skills.requiresBins,
          requiresEnv: skills.requiresEnv,
          install: skills.install,
          content: skills.content,
          isBundled: skills.isBundled,
          isEnabled: skills.isEnabled,
          metadata: skills.metadata,
          createdAt: skills.createdAt,
          updatedAt: skills.updatedAt,
          agentSkillId: agentSkills.id,
          agentSkillEnabled: agentSkills.isEnabled,
          agentSkillConfig: agentSkills.config,
        })
        .from(skills)
        .innerJoin(agentSkills, eq(skills.id, agentSkills.skillId))
        .where(eq(agentSkills.agentId, agentId));

      return assigned.map((row) => ({
        id: row.id,
        name: row.name,
        displayName: row.displayName,
        description: row.description,
        category: row.category,
        emoji: row.emoji,
        homepage: row.homepage,
        requiresBins: row.requiresBins as string[],
        requiresEnv: row.requiresEnv as string[],
        install: row.install,
        content: row.content,
        isBundled: row.isBundled,
        isEnabled: row.isEnabled,
        metadata: row.metadata,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        isAssigned: true,
        agentSkillId: row.agentSkillId,
        agentSkillEnabled: row.agentSkillEnabled,
        agentSkillConfig: row.agentSkillConfig,
      }));
    },

    /**
     * List all skills with assignment status for an agent
     */
    async listWithAssignmentForAgent(agentId: string) {
      const allSkills = await db
        .select()
        .from(skills)
        .where(eq(skills.isEnabled, true))
        .orderBy(skills.category, skills.name);

      const assignments = await db
        .select()
        .from(agentSkills)
        .where(eq(agentSkills.agentId, agentId));

      const assignmentMap = new Map(assignments.map((a) => [a.skillId, a]));

      return allSkills.map((skill) => {
        const assignment = assignmentMap.get(skill.id);
        const content = skill.isBundled ? getBundledSkillContent(skill.name) : skill.content;
        return {
          id: skill.id,
          name: skill.name,
          displayName: skill.displayName,
          description: skill.description,
          category: skill.category,
          emoji: skill.emoji,
          homepage: skill.homepage,
          requiresBins: skill.requiresBins as string[],
          requiresEnv: skill.requiresEnv as string[],
          install: skill.install,
          content,
          isBundled: skill.isBundled,
          isEnabled: skill.isEnabled,
          metadata: skill.metadata,
          createdAt: skill.createdAt,
          updatedAt: skill.updatedAt,
          isAssigned: !!assignment,
          agentSkillId: assignment?.id ?? undefined,
          agentSkillEnabled: assignment?.isEnabled ?? undefined,
          agentSkillConfig: assignment?.config ?? undefined,
        };
      });
    },

    /**
     * Assign a skill to an agent
     */
    async assignToAgent(agentId: string, skillId: string, config?: Record<string, unknown>) {
      const [existing] = await db
        .select()
        .from(agentSkills)
        .where(and(eq(agentSkills.agentId, agentId), eq(agentSkills.skillId, skillId)));

      if (existing) {
        const [updated] = await db
          .update(agentSkills)
          .set({
            isEnabled: true,
            config: config ?? existing.config,
          })
          .where(eq(agentSkills.id, existing.id))
          .returning();
        return updated ?? null;
      }

      const [created] = await db
        .insert(agentSkills)
        .values({
          agentId,
          skillId,
          isEnabled: true,
          config: config ?? null,
        })
        .returning();
      return created ?? null;
    },

    /**
     * Update agent skill configuration
     */
    async updateAgentSkillConfig(
      agentId: string,
      skillId: string,
      config: Record<string, unknown>,
    ) {
      const [updated] = await db
        .update(agentSkills)
        .set({ config })
        .where(and(eq(agentSkills.agentId, agentId), eq(agentSkills.skillId, skillId)))
        .returning();
      return updated ?? null;
    },

    /**
     * Toggle agent skill enabled status
     */
    async toggleAgentSkill(agentId: string, skillId: string, enabled: boolean) {
      const [updated] = await db
        .update(agentSkills)
        .set({ isEnabled: enabled })
        .where(and(eq(agentSkills.agentId, agentId), eq(agentSkills.skillId, skillId)))
        .returning();
      return updated ?? null;
    },

    /**
     * Unassign a skill from an agent
     */
    async unassignFromAgent(agentId: string, skillId: string) {
      const [deleted] = await db
        .delete(agentSkills)
        .where(and(eq(agentSkills.agentId, agentId), eq(agentSkills.skillId, skillId)))
        .returning();
      return deleted ?? null;
    },

    /**
     * Batch assign skills to an agent
     */
    async batchAssignToAgent(agentId: string, skillIds: string[]) {
      const existing = await db
        .select()
        .from(agentSkills)
        .where(eq(agentSkills.agentId, agentId));

      const existingSkillIds = new Set(existing.map((a) => a.skillId));
      const toAdd = skillIds.filter((id) => !existingSkillIds.has(id));

      if (toAdd.length === 0) return [];

      return db
        .insert(agentSkills)
        .values(
          toAdd.map((skillId) => ({
            agentId,
            skillId,
            isEnabled: true,
            config: null,
          })),
        )
        .returning();
    },

    /**
     * Batch unassign skills from an agent
     */
    async batchUnassignFromAgent(agentId: string, skillIds: string[]) {
      if (skillIds.length === 0) return [];

      return db
        .delete(agentSkills)
        .where(
          and(
            eq(agentSkills.agentId, agentId),
            inArray(agentSkills.skillId, skillIds),
          ),
        )
        .returning();
    },

    /**
     * Update installed providers for a skill
     */
    async updateInstalledProviders(skillId: string, providers: string[]) {
      const [updated] = await db
        .update(skills)
        .set({
          installedProviders: providers,
          updatedAt: new Date(),
        })
        .where(eq(skills.id, skillId))
        .returning();
      return updated ?? null;
    },
  };
}
