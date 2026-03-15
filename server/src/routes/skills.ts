import { Router } from "express";
import type { Db } from "@paperclipai/db";
import { skillService, agentService, skillRequirementsService } from "../services/index.js";
import { notFound, forbidden } from "../errors.js";
import { assertCompanyAccess, assertBoard } from "./authz.js";
import {
  createSkillSchema,
  updateSkillSchema,
  type CreateSkill,
  type UpdateSkill,
  type Skill,
} from "@paperclipai/shared";

export function skillRoutes(db: Db) {
  const router = Router();
  const skillsSvc = skillService(db);
  const agentsSvc = agentService(db);
  const requirementsSvc = skillRequirementsService(db);

  // Create a new custom skill
  router.post("/skills", async (req, res) => {
    const parsed = createSkillSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid input" });
      return;
    }

    const data = parsed.data as CreateSkill;

    // Check if skill name already exists
    const existing = await skillsSvc.getByName(data.name);
    if (existing) {
      res.status(409).json({ error: "Skill with this name already exists" });
      return;
    }

    const skill = await skillsSvc.create(data);
    res.status(201).json(skill);
  });

  // Update a custom skill
  router.patch("/skills/:id", async (req, res) => {
    const id = req.params.id;

    const parsed = updateSkillSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid input" });
      return;
    }

    const data = parsed.data as UpdateSkill;

    // If name is being changed, check for conflicts
    if (data.name) {
      const existing = await skillsSvc.getByName(data.name);
      if (existing && existing.id !== id) {
        res.status(409).json({ error: "Skill with this name already exists" });
        return;
      }
    }

    const skill = await skillsSvc.update(id, data);
    if (!skill) {
      res.status(404).json({ error: "Skill not found or is a bundled skill" });
      return;
    }
    res.json(skill);
  });

  // Delete a custom skill
  router.delete("/skills/:id", async (req, res) => {
    const id = req.params.id;

    const deleted = await skillsSvc.delete(id);
    if (!deleted) {
      res.status(404).json({ error: "Skill not found or is a bundled skill" });
      return;
    }
    res.json({ ok: true });
  });

  // List all available skills
  router.get("/skills", async (req, res) => {
    const skills = await skillsSvc.listAll();
    res.json(skills);
  });

  // List skills by category
  router.get("/skills/category/:category", async (req, res) => {
    const category = req.params.category;
    const skills = await skillsSvc.listByCategory(category);
    res.json(skills);
  });

  // Export skills (returns JSON array of skills) - must be before /skills/:id
  router.post("/skills/export", async (req, res) => {
    const skillIds = req.body?.skillIds;
    if (!Array.isArray(skillIds) || skillIds.length === 0) {
      res.status(400).json({ error: "skillIds array is required" });
      return;
    }

    const exportedSkills = [];
    for (const id of skillIds) {
      const skill = await skillsSvc.getById(id);
      if (skill) {
        exportedSkills.push({
          name: skill.name,
          displayName: skill.displayName,
          description: skill.description,
          category: skill.category,
          emoji: skill.emoji,
          homepage: skill.homepage,
          requiresBins: skill.requiresBins,
          requiresEnv: skill.requiresEnv,
          install: skill.install,
          content: skill.content,
        });
      }
    }

    res.json({ skills: exportedSkills, exportedAt: new Date().toISOString() });
  });

  // Import skills from JSON - must be before /skills/:id
  router.post("/skills/import", async (req, res) => {
    const skillsData = req.body?.skills;
    if (!Array.isArray(skillsData) || skillsData.length === 0) {
      res.status(400).json({ error: "skills array is required" });
      return;
    }

    const results = {
      imported: [] as string[],
      skipped: [] as { name: string; reason: string }[],
      errors: [] as { name: string; error: string }[],
    };

    for (const skillData of skillsData) {
      try {
        // Check if skill already exists
        const existing = await skillsSvc.getByName(skillData.name);
        if (existing) {
          results.skipped.push({ name: skillData.name, reason: "Skill with this name already exists" });
          continue;
        }

        // Validate skill data
        const parsed = createSkillSchema.safeParse(skillData);
        if (!parsed.success) {
          results.errors.push({
            name: skillData.name ?? "unknown",
            error: parsed.error.issues[0]?.message ?? "Invalid skill data",
          });
          continue;
        }

        // Create the skill
        const skill = await skillsSvc.create(parsed.data);
        results.imported.push(skill.name);
      } catch (err) {
        results.errors.push({
          name: skillData.name ?? "unknown",
          error: err instanceof Error ? err.message : "Unknown error",
        });
      }
    }

    res.status(201).json(results);
  });

  // Check requirements for a specific skill - must be before /skills/:id
  router.get("/skills/:id/requirements", async (req, res) => {
    const id = req.params.id;
    const skill = await skillsSvc.getById(id);
    if (!skill) {
      res.status(404).json({ error: "Skill not found" });
      return;
    }

    // Get env from query params (optional)
    const envParam = req.query.env as string | undefined;
    const env = envParam ? JSON.parse(envParam) : undefined;

    const check = await requirementsSvc.checkSkillRequirements(skill as unknown as Skill, { env });
    res.json(check);
  });

  // Get a single skill by ID
  router.get("/skills/:id", async (req, res) => {
    const id = req.params.id;
    const skill = await skillsSvc.getById(id);
    if (!skill) {
      res.status(404).json({ error: "Skill not found" });
      return;
    }
    res.json(skill);
  });

  // List skills assigned to an agent
  router.get("/agents/:agentId/skills", async (req, res) => {
    const agentId = req.params.agentId;
    const agent = await agentsSvc.getById(agentId);
    if (!agent) {
      res.status(404).json({ error: "Agent not found" });
      return;
    }
    assertCompanyAccess(req, agent.companyId);

    const skills = await skillsSvc.listForAgent(agentId);
    res.json(skills);
  });

  // List all skills with assignment status for an agent
  router.get("/agents/:agentId/skills/with-unassigned", async (req, res) => {
    const agentId = req.params.agentId;
    const agent = await agentsSvc.getById(agentId);
    if (!agent) {
      res.status(404).json({ error: "Agent not found" });
      return;
    }
    assertCompanyAccess(req, agent.companyId);

    const skills = await skillsSvc.listWithAssignmentForAgent(agentId);
    res.json(skills);
  });

  // Assign a skill to an agent
  router.post("/agents/:agentId/skills/:skillId", async (req, res) => {
    const agentId = req.params.agentId;
    const skillId = req.params.skillId;

    const agent = await agentsSvc.getById(agentId);
    if (!agent) {
      res.status(404).json({ error: "Agent not found" });
      return;
    }
    assertCompanyAccess(req, agent.companyId);

    const skill = await skillsSvc.getById(skillId);
    if (!skill) {
      res.status(404).json({ error: "Skill not found" });
      return;
    }

    const config = req.body?.config as Record<string, unknown> | undefined;
    const assignment = await skillsSvc.assignToAgent(agentId, skillId, config);
    res.status(201).json(assignment);
  });

  // Update agent skill configuration
  router.patch("/agents/:agentId/skills/:skillId", async (req, res) => {
    const agentId = req.params.agentId;
    const skillId = req.params.skillId;

    const agent = await agentsSvc.getById(agentId);
    if (!agent) {
      res.status(404).json({ error: "Agent not found" });
      return;
    }
    assertCompanyAccess(req, agent.companyId);

    const config = req.body?.config as Record<string, unknown> | undefined;
    if (!config) {
      res.status(400).json({ error: "config is required" });
      return;
    }

    const assignment = await skillsSvc.updateAgentSkillConfig(agentId, skillId, config);
    if (!assignment) {
      res.status(404).json({ error: "Skill assignment not found" });
      return;
    }
    res.json(assignment);
  });

  // Toggle agent skill enabled status
  router.patch("/agents/:agentId/skills/:skillId/enabled", async (req, res) => {
    const agentId = req.params.agentId;
    const skillId = req.params.skillId;

    const agent = await agentsSvc.getById(agentId);
    if (!agent) {
      res.status(404).json({ error: "Agent not found" });
      return;
    }
    assertCompanyAccess(req, agent.companyId);

    const enabled = req.body?.enabled;
    if (typeof enabled !== "boolean") {
      res.status(400).json({ error: "enabled (boolean) is required" });
      return;
    }

    const assignment = await skillsSvc.toggleAgentSkill(agentId, skillId, enabled);
    if (!assignment) {
      res.status(404).json({ error: "Skill assignment not found" });
      return;
    }
    res.json(assignment);
  });

  // Unassign a skill from an agent
  router.delete("/agents/:agentId/skills/:skillId", async (req, res) => {
    const agentId = req.params.agentId;
    const skillId = req.params.skillId;

    const agent = await agentsSvc.getById(agentId);
    if (!agent) {
      res.status(404).json({ error: "Agent not found" });
      return;
    }
    assertCompanyAccess(req, agent.companyId);

    const deleted = await skillsSvc.unassignFromAgent(agentId, skillId);
    if (!deleted) {
      res.status(404).json({ error: "Skill assignment not found" });
      return;
    }
    res.json({ ok: true });
  });

  // Batch assign skills to an agent
  router.post("/agents/:agentId/skills/batch-assign", async (req, res) => {
    const agentId = req.params.agentId;
    const agent = await agentsSvc.getById(agentId);
    if (!agent) {
      res.status(404).json({ error: "Agent not found" });
      return;
    }
    assertCompanyAccess(req, agent.companyId);

    const skillIds = req.body?.skillIds;
    if (!Array.isArray(skillIds)) {
      res.status(400).json({ error: "skillIds array is required" });
      return;
    }

    const assignments = await skillsSvc.batchAssignToAgent(agentId, skillIds);
    res.status(201).json(assignments);
  });

  // Batch unassign skills from an agent
  router.post("/agents/:agentId/skills/batch-unassign", async (req, res) => {
    const agentId = req.params.agentId;
    const agent = await agentsSvc.getById(agentId);
    if (!agent) {
      res.status(404).json({ error: "Agent not found" });
      return;
    }
    assertCompanyAccess(req, agent.companyId);

    const skillIds = req.body?.skillIds;
    if (!Array.isArray(skillIds)) {
      res.status(400).json({ error: "skillIds array is required" });
      return;
    }

    const deleted = await skillsSvc.batchUnassignFromAgent(agentId, skillIds);
    res.json({ count: deleted.length });
  });

  // Check skill requirements for an agent
  router.get("/agents/:agentId/skills/requirements", async (req, res) => {
    const agentId = req.params.agentId;
    const agent = await agentsSvc.getById(agentId);
    if (!agent) {
      res.status(404).json({ error: "Agent not found" });
      return;
    }
    assertCompanyAccess(req, agent.companyId);

    // Get env from query params (optional)
    const envParam = req.query.env as string | undefined;
    const env = envParam ? JSON.parse(envParam) : undefined;

    const check = await requirementsSvc.checkAgentSkillsRequirements(agentId, { env });
    res.json(check);
  });

  return router;
}
