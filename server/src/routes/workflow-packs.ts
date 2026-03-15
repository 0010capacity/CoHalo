import { Router } from "express";
import type { Db } from "@paperclipai/db";
import { workflowPackService, projectService } from "../services/index.js";
import {
  createWorkflowPackSchema,
  updateWorkflowPackSchema,
  updateProjectDefaultPackSchema,
  classifyTaskSchema,
} from "@paperclipai/shared";

export function workflowPackRoutes(db: Db) {
  const router = Router();
  const packsSvc = workflowPackService(db);
  const projectsSvc = projectService(db);

  // Initialize built-in packs (idempotent)
  router.post("/workflow-packs/initialize", async (req, res) => {
    const packs = await packsSvc.initializeBuiltInPacks();
    res.json({ initialized: packs.length, packs });
  });

  // List all workflow packs
  router.get("/workflow-packs", async (req, res) => {
    const packs = await packsSvc.listAll();
    res.json(packs);
  });

  // Get a workflow pack by key
  router.get("/workflow-packs/key/:key", async (req, res) => {
    const key = req.params.key;
    const pack = await packsSvc.getByKey(key);
    if (!pack) {
      res.status(404).json({ error: "Workflow pack not found" });
      return;
    }
    res.json(pack);
  });

  // Get a workflow pack by ID
  router.get("/workflow-packs/:id", async (req, res) => {
    const id = req.params.id;
    const pack = await packsSvc.getById(id);
    if (!pack) {
      res.status(404).json({ error: "Workflow pack not found" });
      return;
    }
    res.json(pack);
  });

  // Create a custom workflow pack
  router.post("/workflow-packs", async (req, res) => {
    const parsed = createWorkflowPackSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid input" });
      return;
    }

    const data = parsed.data;

    // Check if pack key already exists
    const existing = await packsSvc.getByKey(data.key);
    if (existing) {
      res.status(409).json({ error: "Workflow pack with this key already exists" });
      return;
    }

    const pack = await packsSvc.create(data);
    res.status(201).json(pack);
  });

  // Update a custom workflow pack
  router.patch("/workflow-packs/:id", async (req, res) => {
    const id = req.params.id;

    const parsed = updateWorkflowPackSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid input" });
      return;
    }

    const pack = await packsSvc.update(id, parsed.data);
    if (!pack) {
      res.status(404).json({ error: "Workflow pack not found or is a built-in pack" });
      return;
    }
    res.json(pack);
  });

  // Delete a custom workflow pack
  router.delete("/workflow-packs/:id", async (req, res) => {
    const id = req.params.id;

    const deleted = await packsSvc.delete(id);
    if (!deleted) {
      res.status(404).json({ error: "Workflow pack not found or is a built-in pack" });
      return;
    }
    res.json({ ok: true });
  });

  // Get project's default workflow pack
  router.get("/projects/:projectId/default-pack", async (req, res) => {
    const projectId = req.params.projectId;
    const project = await projectsSvc.getById(projectId);
    if (!project) {
      res.status(404).json({ error: "Project not found" });
      return;
    }

    const packKey = await packsSvc.getProjectDefaultPack(projectId);
    if (!packKey) {
      res.json({ defaultPackKey: null });
      return;
    }

    const pack = await packsSvc.getByKey(packKey);
    res.json({ defaultPackKey: packKey, pack });
  });

  // Set project's default workflow pack
  router.patch("/projects/:projectId/default-pack", async (req, res) => {
    const projectId = req.params.projectId;

    const parsed = updateProjectDefaultPackSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid input" });
      return;
    }

    const project = await projectsSvc.getById(projectId);
    if (!project) {
      res.status(404).json({ error: "Project not found" });
      return;
    }

    const updated = await packsSvc.setProjectDefaultPack(projectId, parsed.data.defaultPackKey);
    if (!updated) {
      res.status(404).json({ error: "Project not found" });
      return;
    }
    res.json({ defaultPackKey: parsed.data.defaultPackKey });
  });

  // Classify a task description
  router.post("/workflow-packs/classify", async (req, res) => {
    const parsed = classifyTaskSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid input" });
      return;
    }

    const { taskDescription, projectId } = parsed.data;
    const packKey = await packsSvc.resolvePackForTask(projectId, taskDescription);
    const pack = await packsSvc.getByKey(packKey);

    res.json({ packKey, pack });
  });

  return router;
}
