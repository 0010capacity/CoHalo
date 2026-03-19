import { Router } from "express";
import { spawn } from "node:child_process";
import type { Db } from "@cohalo/db";
import { oauthAccounts } from "@cohalo/db";
import { and, eq } from "drizzle-orm";
import {
  connectCompanyGitHubRepoSchema,
  companyTemplateSeedSchema,
  companyPortabilityExportSchema,
  companyPortabilityImportSchema,
  companyPortabilityPreviewSchema,
  createCompanySchema,
  updateCompanySchema,
} from "@cohalo/shared";
import { forbidden } from "../errors.js";
import { validate } from "../middleware/validate.js";
import { accessService, companyPortabilityService, companyService, logActivity } from "../services/index.js";
import { assertBoard, assertCompanyAccess, getActorInfo } from "./authz.js";

export function companyRoutes(db: Db) {
  const router = Router();
  const svc = companyService(db);
  const portability = companyPortabilityService(db);
  const access = accessService(db);

  async function runGhCommand(args: string[]): Promise<{ code: number | null; stdout: string; stderr: string }> {
    return new Promise((resolve) => {
      const child = spawn("gh", args, {
        env: process.env,
        stdio: ["ignore", "pipe", "pipe"],
      });
      let stdout = "";
      let stderr = "";
      child.stdout.on("data", (chunk: Buffer | string) => {
        stdout += chunk.toString();
      });
      child.stderr.on("data", (chunk: Buffer | string) => {
        stderr += chunk.toString();
      });
      child.on("error", (err) => {
        resolve({ code: -1, stdout, stderr: err.message || "spawn_failed" });
      });
      child.on("close", (code) => {
        resolve({ code, stdout, stderr });
      });
    });
  }

  router.get("/", async (req, res) => {
    assertBoard(req);
    const result = await svc.list();
    if (req.actor.source === "local_implicit" || req.actor.isInstanceAdmin) {
      res.json(result);
      return;
    }
    const allowed = new Set(req.actor.companyIds ?? []);
    res.json(result.filter((company) => allowed.has(company.id)));
  });

  router.get("/stats", async (req, res) => {
    assertBoard(req);
    const allowed = req.actor.source === "local_implicit" || req.actor.isInstanceAdmin
      ? null
      : new Set(req.actor.companyIds ?? []);
    const stats = await svc.stats();
    if (!allowed) {
      res.json(stats);
      return;
    }
    const filtered = Object.fromEntries(Object.entries(stats).filter(([companyId]) => allowed.has(companyId)));
    res.json(filtered);
  });

  // Common malformed path when companyId is empty in "/api/companies/{companyId}/issues".
  router.get("/issues", (_req, res) => {
    res.status(400).json({
      error: "Missing companyId in path. Use /api/companies/{companyId}/issues.",
    });
  });

  router.get("/:companyId", async (req, res) => {
    assertBoard(req);
    const companyId = req.params.companyId as string;
    assertCompanyAccess(req, companyId);
    const company = await svc.getById(companyId);
    if (!company) {
      res.status(404).json({ error: "Company not found" });
      return;
    }
    res.json(company);
  });

  router.post("/:companyId/export", validate(companyPortabilityExportSchema), async (req, res) => {
    const companyId = req.params.companyId as string;
    assertCompanyAccess(req, companyId);
    const result = await portability.exportBundle(companyId, req.body);
    res.json(result);
  });

  router.post("/import/preview", validate(companyPortabilityPreviewSchema), async (req, res) => {
    if (req.body.target.mode === "existing_company") {
      assertCompanyAccess(req, req.body.target.companyId);
    } else {
      assertBoard(req);
    }
    const preview = await portability.previewImport(req.body);
    res.json(preview);
  });

  router.post("/import", validate(companyPortabilityImportSchema), async (req, res) => {
    if (req.body.target.mode === "existing_company") {
      assertCompanyAccess(req, req.body.target.companyId);
    } else {
      assertBoard(req);
    }
    const actor = getActorInfo(req);
    const result = await portability.importBundle(req.body, req.actor.type === "board" ? req.actor.userId : null);
    await logActivity(db, {
      companyId: result.company.id,
      actorType: actor.actorType,
      actorId: actor.actorId,
      action: "company.imported",
      entityType: "company",
      entityId: result.company.id,
      agentId: actor.agentId,
      runId: actor.runId,
      details: {
        include: req.body.include ?? null,
        agentCount: result.agents.length,
        warningCount: result.warnings.length,
        companyAction: result.company.action,
      },
    });
    res.json(result);
  });

  router.post("/", validate(createCompanySchema), async (req, res) => {
    assertBoard(req);
    if (!(req.actor.source === "local_implicit" || req.actor.isInstanceAdmin)) {
      throw forbidden("Instance admin required");
    }
    const createPayload = {
      name: req.body.name,
      description: req.body.description,
      budgetMonthlyCents: req.body.budgetMonthlyCents,
      templateKey: req.body.templateKey,
      githubConnectionMode: req.body.githubConnectionMode,
      githubRepoUrl: req.body.githubRepoUrl,
      githubRepoDefaultBranch: req.body.githubRepoDefaultBranch,
      workspacePath: req.body.workspacePath,
    };

    const templateSeed =
      req.body && typeof req.body === "object" && "templateSeed" in req.body
        ? (req.body as Record<string, unknown>).templateSeed
        : null;
    const seedRecord =
      templateSeed && typeof templateSeed === "object" && !Array.isArray(templateSeed)
        ? (templateSeed as Record<string, unknown>)
        : null;
    const seedEnabled = seedRecord ? seedRecord.enabled === true : false;
    const seedInputResult = companyTemplateSeedSchema.safeParse(seedRecord ?? null);
    const seedInput = seedInputResult.success ? seedInputResult.data : null;
    const result = await svc.createWithTemplateSeed(createPayload, {
      enabled: seedEnabled && Boolean(seedInput),
      adapterType: seedInput?.adapterType ?? "process",
      ceoAdapterConfig: seedInput?.ceoAdapterConfig ?? {},
      secretaryAdapterType: seedInput?.secretaryAdapterType,
      secretaryAdapterConfig: seedInput?.secretaryAdapterConfig,
    });
    const company = result.company;
    const seeded = result.seeded;

    await access.ensureMembership(company.id, "user", req.actor.userId ?? "local-board", "owner", "active");

    await logActivity(db, {
      companyId: company.id,
      actorType: "user",
      actorId: req.actor.userId ?? "board",
      action: "company.created",
      entityType: "company",
      entityId: company.id,
      details: {
        name: company.name,
        templateKey: company.templateKey,
        seeded,
      },
    });

    if (seeded) {
      await logActivity(db, {
        companyId: company.id,
        actorType: "user",
        actorId: req.actor.userId ?? "board",
        action: "agent.created",
        entityType: "agent",
        entityId: seeded.ceoAgentId,
        details: { seededByTemplate: company.templateKey, role: "ceo" },
      });
      await logActivity(db, {
        companyId: company.id,
        actorType: "user",
        actorId: req.actor.userId ?? "board",
        action: "agent.created",
        entityType: "agent",
        entityId: seeded.secretaryAgentId,
        details: { seededByTemplate: company.templateKey, role: "secretary" },
      });
    }
    res.status(201).json({ company, seeded });
  });

  router.patch("/:companyId", validate(updateCompanySchema), async (req, res) => {
    assertBoard(req);
    const companyId = req.params.companyId as string;
    assertCompanyAccess(req, companyId);
    const company = await svc.update(companyId, req.body);
    if (!company) {
      res.status(404).json({ error: "Company not found" });
      return;
    }
    await logActivity(db, {
      companyId,
      actorType: "user",
      actorId: req.actor.userId ?? "board",
      action: "company.updated",
      entityType: "company",
      entityId: companyId,
      details: req.body,
    });
    res.json(company);
  });

  router.get("/:companyId/github-repo", async (req, res) => {
    assertBoard(req);
    const companyId = req.params.companyId as string;
    assertCompanyAccess(req, companyId);
    const company = await svc.getById(companyId);
    if (!company) {
      res.status(404).json({ error: "Company not found" });
      return;
    }

    const oauthConnected = await db
      .select({ id: oauthAccounts.id })
      .from(oauthAccounts)
      .where(and(eq(oauthAccounts.provider, "github"), eq(oauthAccounts.status, "active")))
      .limit(1)
      .then((rows) => rows.length > 0);

    res.json({
      mode: company.githubConnectionMode,
      repoUrl: company.githubRepoUrl,
      defaultBranch: company.githubRepoDefaultBranch,
      oauth: {
        connected: oauthConnected,
      },
    });
  });

  router.post("/:companyId/github-repo", validate(connectCompanyGitHubRepoSchema), async (req, res) => {
    assertBoard(req);
    const companyId = req.params.companyId as string;
    assertCompanyAccess(req, companyId);

    const mode = req.body.mode as "repo_url" | "oauth";
    const repoUrl = req.body.repoUrl ?? null;
    const defaultBranch = req.body.defaultBranch ?? null;

    const persistedRepoUrl = mode === "repo_url" ? repoUrl : null;
    const persistedDefaultBranch = mode === "repo_url" ? defaultBranch : null;

    const company = await svc.update(companyId, {
      githubConnectionMode: mode,
      githubRepoUrl: persistedRepoUrl,
      githubRepoDefaultBranch: persistedDefaultBranch,
    });
    if (!company) {
      res.status(404).json({ error: "Company not found" });
      return;
    }

    await logActivity(db, {
      companyId,
      actorType: "user",
      actorId: req.actor.userId ?? "board",
      action: "company.github_repo_connected",
      entityType: "company",
      entityId: companyId,
      details: {
        mode,
        hasRepoUrl: Boolean(persistedRepoUrl),
        defaultBranch: persistedDefaultBranch,
      },
    });

    const oauthConnected = await db
      .select({ id: oauthAccounts.id })
      .from(oauthAccounts)
      .where(and(eq(oauthAccounts.provider, "github"), eq(oauthAccounts.status, "active")))
      .limit(1)
      .then((rows) => rows.length > 0);

    res.status(201).json({
      mode: company.githubConnectionMode,
      repoUrl: company.githubRepoUrl,
      defaultBranch: company.githubRepoDefaultBranch,
      oauth: {
        connected: oauthConnected,
      },
    });
  });

  router.get("/:companyId/github-cli-status", async (req, res) => {
    assertBoard(req);
    const companyId = req.params.companyId as string;
    assertCompanyAccess(req, companyId);

    const versionResult = await runGhCommand(["--version"]);
    const installed = versionResult.code === 0;
    if (!installed) {
      res.json({
        installed: false,
        authenticated: false,
        account: null,
        host: null,
        message: "GitHub CLI is not installed or not available in PATH",
      });
      return;
    }

    const authResult = await runGhCommand(["auth", "status"]);
    const authenticated = authResult.code === 0;

    const hostLine = authResult.stdout
      .split("\n")
      .map((line) => line.trim())
      .find((line) => line.startsWith("Logged in to "));

    let host: string | null = null;
    let account: string | null = null;
    if (hostLine) {
      const hostMatch = hostLine.match(/^Logged in to\s+([^\s]+)\s+as\s+([^\s]+)/i);
      if (hostMatch) {
        host = hostMatch[1] ?? null;
        account = hostMatch[2] ?? null;
      }
    }

    if (!account) {
      const apiUserResult = await runGhCommand(["api", "user", "--jq", ".login"]);
      if (apiUserResult.code === 0 && apiUserResult.stdout.trim()) {
        account = apiUserResult.stdout.trim();
      }
    }

    res.json({
      installed: true,
      authenticated,
      account,
      host,
      message: authenticated
        ? "GitHub CLI is installed and authenticated"
        : "GitHub CLI is installed but not authenticated",
    });
  });

  router.post("/:companyId/archive", async (req, res) => {
    assertBoard(req);
    const companyId = req.params.companyId as string;
    assertCompanyAccess(req, companyId);
    const company = await svc.archive(companyId);
    if (!company) {
      res.status(404).json({ error: "Company not found" });
      return;
    }
    await logActivity(db, {
      companyId,
      actorType: "user",
      actorId: req.actor.userId ?? "board",
      action: "company.archived",
      entityType: "company",
      entityId: companyId,
    });
    res.json(company);
  });

  router.post("/:companyId/restore", async (req, res) => {
    assertBoard(req);
    const companyId = req.params.companyId as string;
    assertCompanyAccess(req, companyId);
    const company = await svc.restore(companyId);
    if (!company) {
      res.status(404).json({ error: "Company not found" });
      return;
    }
    await logActivity(db, {
      companyId,
      actorType: "user",
      actorId: req.actor.userId ?? "board",
      action: "company.restored",
      entityType: "company",
      entityId: companyId,
    });
    res.json(company);
  });

  router.delete("/:companyId", async (req, res) => {
    assertBoard(req);
    const companyId = req.params.companyId as string;
    assertCompanyAccess(req, companyId);
    const company = await svc.remove(companyId);
    if (!company) {
      res.status(404).json({ error: "Company not found" });
      return;
    }
    res.json({ ok: true });
  });

  return router;
}
