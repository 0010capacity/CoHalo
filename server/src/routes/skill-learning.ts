import { Router } from "express";
import type { Db } from "@cohalo/db";
import { skillLearningService } from "../services/skill-learning.js";
import type { SkillLearnStatus } from "@cohalo/db";
import type { InstalledSkill } from "../services/skill-learning.js";

export function skillLearningRoutes(db: Db) {
  const router = Router();
  const service = skillLearningService(db);

  // Create a new skill learning job
  router.post("/skill-learning/learn", async (req, res) => {
    try {
      const { repo, skillId, providers, agentIds } = req.body;

      if (!repo || typeof repo !== "string") {
        res.status(400).json({ error: "repo is required" });
        return;
      }

      if (!service.SKILL_LEARN_REPO_RE.test(repo)) {
        res.status(400).json({ error: "Invalid repo format. Expected: owner/repo or owner/repo/path" });
        return;
      }

      const normalizedProviders = service.normalizeSkillLearnProviders(providers);
      if (normalizedProviders.length === 0) {
        res.status(400).json({ error: "At least one valid provider is required (claude, codex, gemini, opencode, kimi)" });
        return;
      }

      const job = service.createSkillLearnJob(repo, skillId ?? "", normalizedProviders, {
        assignToAgentIds: agentIds ?? [],
      });
      res.status(201).json(job);
    } catch (error) {
      console.error("[skill-learning] Error creating job:", error);
      res.status(500).json({ error: "Failed to create skill learning job" });
    }
  });

  // Get a specific job
  router.get("/skill-learning/jobs/:jobId", async (req, res) => {
    try {
      const job = service.getJob(req.params.jobId);
      if (!job) {
        res.status(404).json({ error: "Job not found" });
        return;
      }
      res.json(job);
    } catch (error) {
      console.error("[skill-learning] Error getting job:", error);
      res.status(500).json({ error: "Failed to get job" });
    }
  });

  // List all active jobs
  router.get("/skill-learning/jobs", async (req, res) => {
    try {
      const jobs = service.getAllJobs();
      res.json({ jobs });
    } catch (error) {
      console.error("[skill-learning] Error listing jobs:", error);
      res.status(500).json({ error: "Failed to list jobs" });
    }
  });

  // Query history
  router.get("/skill-learning/history", async (req, res) => {
    try {
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 50));
      const offset = Math.max(0, parseInt(req.query.offset as string) || 0);
      const provider = req.query.provider as string | undefined;
      const repo = req.query.repo as string | undefined;
      const skillId = req.query.skillId as string | undefined;
      const status = req.query.status as SkillLearnStatus | undefined;
      const from = req.query.from ? new Date(req.query.from as string) : null;
      const to = req.query.to ? new Date(req.query.to as string) : null;

      // Validate dates
      if (from && isNaN(from.getTime())) {
        res.status(400).json({ error: "Invalid from date" });
        return;
      }
      if (to && isNaN(to.getTime())) {
        res.status(400).json({ error: "Invalid to date" });
        return;
      }

      // Validate provider
      if (provider && !service.isSkillHistoryProvider(provider)) {
        res.status(400).json({ error: "Invalid provider" });
        return;
      }

      // Validate status
      const validStatuses = ["queued", "running", "succeeded", "failed"];
      if (status && !validStatuses.includes(status)) {
        res.status(400).json({ error: "Invalid status" });
        return;
      }

      const history = await service.getHistory({
        limit,
        offset,
        provider,
        repo,
        skillId,
        status,
        from,
        to,
      });

      res.json({ history });
    } catch (error) {
      console.error("[skill-learning] Error getting history:", error);
      res.status(500).json({ error: "Failed to get history" });
    }
  });

  // Prune old jobs
  router.post("/skill-learning/prune", async (req, res) => {
    try {
      service.pruneSkillLearnJobs();
      res.json({ ok: true });
    } catch (error) {
      console.error("[skill-learning] Error pruning jobs:", error);
      res.status(500).json({ error: "Failed to prune jobs" });
    }
  });

  // List installed skills from the skills CLI
  router.get("/skill-learning/installed", async (req, res) => {
    try {
      const skills = await service.listInstalledSkills();
      res.json({ skills });
    } catch (error) {
      console.error("[skill-learning] Error listing installed skills:", error);
      res.status(500).json({ error: "Failed to list installed skills" });
    }
  });

  // Sync installed skills to database
  router.post("/skill-learning/sync", async (req, res) => {
    try {
      const result = await service.syncInstalledSkills();
      res.json(result);
    } catch (error) {
      console.error("[skill-learning] Error syncing installed skills:", error);
      res.status(500).json({ error: "Failed to sync installed skills" });
    }
  });

  return router;
}
