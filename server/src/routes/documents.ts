import { Router } from "express";
import type { Db } from "@cohalo/db";
import { assertBoard, assertCompanyAccess } from "./authz.js";
import { documentService } from "../services/index.js";

export function documentRoutes(db: Db) {
  const router = Router();
  const svc = documentService(db);

  // List documents
  router.get("/companies/:companyId/documents", async (req, res) => {
    assertBoard(req);
    const companyId = req.params.companyId as string;
    assertCompanyAccess(req, companyId);

    const filters = {
      tag: req.query.tag as string | undefined,
      pathPrefix: req.query.pathPrefix as string | undefined,
      includeDeleted: req.query.includeDeleted === "true",
    };

    const documents = await svc.list(companyId, filters);
    res.json(documents);
  });

  // List folders
  router.get("/companies/:companyId/documents/folders", async (req, res) => {
    assertBoard(req);
    const companyId = req.params.companyId as string;
    assertCompanyAccess(req, companyId);

    const parentPath = req.query.parentPath as string | undefined;
    const folders = await svc.listFolders(companyId, parentPath);
    res.json(folders);
  });

  // Search documents
  router.get("/companies/:companyId/documents/search", async (req, res) => {
    assertBoard(req);
    const companyId = req.params.companyId as string;
    assertCompanyAccess(req, companyId);

    const query = req.query.q as string;
    if (!query) {
      res.json([]);
      return;
    }

    const results = await svc.search(companyId, query);
    res.json(results);
  });

  // Get document by ID
  router.get("/companies/:companyId/documents/:id", async (req, res) => {
    assertBoard(req);
    const companyId = req.params.companyId as string;
    const id = req.params.id as string;
    assertCompanyAccess(req, companyId);

    const doc = await svc.getById(companyId, id);
    if (!doc) {
      res.status(404).json({ error: "Document not found" });
      return;
    }

    res.json(doc);
  });

  // Get document by path
  router.get("/companies/:companyId/documents/by-path/{*docPath}", async (req, res) => {
    assertBoard(req);
    const companyId = req.params.companyId as string;
    assertCompanyAccess(req, companyId);

    const docPath = req.params.docPath;
    const path = "/" + (Array.isArray(docPath) ? docPath.join("/") : docPath);
    const doc = await svc.getByPath(companyId, path);
    if (!doc) {
      res.status(404).json({ error: "Document not found" });
      return;
    }

    res.json(doc);
  });

  // Create document
  router.post("/companies/:companyId/documents", async (req, res) => {
    assertBoard(req);
    const companyId = req.params.companyId as string;
    assertCompanyAccess(req, companyId);

    const { path, title, content, tags } = req.body;

    if (!path || !title) {
      res.status(400).json({ error: "Path and title are required" });
      return;
    }

    const doc = await svc.create(
      companyId,
      { path, title, content: content ?? "", tags: tags ?? [] },
      req.actor.userId,
    );

    res.status(201).json(doc);
  });

  // Update document
  router.patch("/companies/:companyId/documents/:id", async (req, res) => {
    assertBoard(req);
    const companyId = req.params.companyId as string;
    const id = req.params.id as string;
    assertCompanyAccess(req, companyId);

    const { title, content, tags, path } = req.body;

    const updated = await svc.update(
      companyId,
      id,
      { title, content, tags, path },
      req.actor.userId,
    );

    res.json(updated);
  });

  // Delete document (soft delete)
  router.delete("/companies/:companyId/documents/:id", async (req, res) => {
    assertBoard(req);
    const companyId = req.params.companyId as string;
    const id = req.params.id as string;
    assertCompanyAccess(req, companyId);

    await svc.softDelete(companyId, id);
    res.json({ ok: true });
  });

  // Get version history
  router.get("/companies/:companyId/documents/:id/versions", async (req, res) => {
    assertBoard(req);
    const companyId = req.params.companyId as string;
    const id = req.params.id as string;
    assertCompanyAccess(req, companyId);

    // Verify document exists in company
    const doc = await svc.getById(companyId, id);
    if (!doc) {
      res.status(404).json({ error: "Document not found" });
      return;
    }

    const versions = await svc.getVersionHistory(id);
    res.json(versions);
  });

  // Get specific version
  router.get("/companies/:companyId/documents/:id/versions/:version", async (req, res) => {
    assertBoard(req);
    const companyId = req.params.companyId as string;
    const id = req.params.id as string;
    const version = parseInt(req.params.version as string, 10);
    assertCompanyAccess(req, companyId);

    // Verify document exists in company
    const doc = await svc.getById(companyId, id);
    if (!doc) {
      res.status(404).json({ error: "Document not found" });
      return;
    }

    const versionDoc = await svc.getVersion(id, version);
    if (!versionDoc) {
      res.status(404).json({ error: "Version not found" });
      return;
    }

    res.json(versionDoc);
  });

  // Restore version
  router.post("/companies/:companyId/documents/:id/versions/:version/restore", async (req, res) => {
    assertBoard(req);
    const companyId = req.params.companyId as string;
    const id = req.params.id as string;
    const version = parseInt(req.params.version as string, 10);
    assertCompanyAccess(req, companyId);

    const restored = await svc.restoreVersion(companyId, id, version, req.actor.userId);
    res.json(restored);
  });

  return router;
}
