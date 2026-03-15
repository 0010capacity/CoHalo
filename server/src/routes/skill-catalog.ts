import { Router } from "express";
import { skillCatalogService } from "../services/skill-catalog.js";

export function skillCatalogRoutes() {
  const router = Router();

  // List all skills from the catalog
  router.get("/skill-catalog", async (req, res) => {
    try {
      const result = await skillCatalogService.listSkills();
      res.json(result);
    } catch (error) {
      console.error("[skill-catalog] Error listing skills:", error);
      res.status(500).json({ error: "Failed to fetch skill catalog" });
    }
  });

  // Get skill detail from the catalog
  router.get("/skill-catalog/detail", async (req, res) => {
    try {
      const source = String(req.query.source ?? "");
      const skillId = String(req.query.skillId ?? "");

      if (!source || !skillId) {
        res.status(400).json({ error: "source and skillId are required" });
        return;
      }

      const result = await skillCatalogService.getSkillDetail(source, skillId);
      res.json(result);
    } catch (error) {
      console.error("[skill-catalog] Error fetching skill detail:", error);
      res.status(500).json({ error: "Failed to fetch skill detail" });
    }
  });

  // Clear the cache
  router.post("/skill-catalog/clear-cache", async (req, res) => {
    try {
      skillCatalogService.clearCache();
      res.json({ ok: true });
    } catch (error) {
      console.error("[skill-catalog] Error clearing cache:", error);
      res.status(500).json({ error: "Failed to clear cache" });
    }
  });

  return router;
}
