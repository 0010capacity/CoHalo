import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import type { Db } from "@cohalo/db";
import { skillLearningHistory } from "@cohalo/db";
import { and, eq, lte, gte, desc, sql } from "drizzle-orm";
import type {
  SkillLearnProvider,
  SkillHistoryProvider,
  SkillLearnStatus,
  SkillLearnJob,
} from "@cohalo/db";
import { skillService } from "./skills.js";

// Types for installed skills
export interface InstalledSkill {
  name: string;
  path: string;
  scope: "project" | "global";
  agents: string[];
}

// Constants
export const SKILL_LEARN_PROVIDER_TO_AGENT: Record<SkillLearnProvider, string> = {
  claude: "claude-code",
  codex: "codex",
  gemini: "gemini-cli",
  opencode: "opencode",
  kimi: "kimi-code",
};

// Reverse mapping: agent display name -> provider identifier
export const AGENT_NAME_TO_PROVIDER: Record<string, SkillLearnProvider> = {
  "Claude Code": "claude",
  "Codex": "codex",
  "Gemini CLI": "gemini",
  "OpenCode": "opencode",
  "Kimi": "kimi",
  "OpenClaw": "opencode", // OpenClaw uses opencode adapter
};

export const SKILL_HISTORY_PROVIDER_TO_AGENT: Record<SkillHistoryProvider, string | null> = {
  claude: "claude-code",
  codex: "codex",
  gemini: " gemini-cli",
  opencode: "opencode",
  kimi: "kimi-code",
  copilot: "github-copilot",
  antigravity: "antigravity",
  api: null,
};

export const SKILL_LEARN_REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*$/;
export const SKILL_LEARN_MAX_LOG_LINES = 120;
export const SKILL_LEARN_JOB_TTL_MS = 30 * 60 * 1000; // 30 minutes
export const SKILL_LEARN_MAX_JOBS = 200;
export const SKILL_LEARN_HISTORY_RETENTION_DAYS = 180;
export const SKILL_LEARN_HISTORY_RETENTION_MS = SKILL_LEARN_HISTORY_RETENTION_DAYS * 24 * 60 * 60 * 1000;
export const SKILL_LEARN_HISTORY_MAX_ROWS_PER_PROVIDER = 2_000;
export const SKILL_LEARN_HISTORY_MAX_QUERY_LIMIT = 200;
export const SKILL_UNLEARN_TIMEOUT_MS = 20_000;
export const SKILLS_NPX_CMD = process.platform === "win32" ? "npx.cmd" : "npx";

export function isSkillLearnProvider(value: string): value is SkillLearnProvider {
  return ["claude", "codex", "gemini", "opencode", "kimi"].includes(value);
}

export function isSkillHistoryProvider(value: string): value is SkillHistoryProvider {
  return isSkillLearnProvider(value) || ["copilot", "antigravity", "api"].includes(value);
}

function normalizeSkillLearnProviders(input: unknown): SkillLearnProvider[] {
  if (!Array.isArray(input)) return [];
  const out: SkillLearnProvider[] = [];
  for (const raw of input) {
    const value = String(raw ?? "")
      .trim()
      .toLowerCase();
    if (isSkillLearnProvider(value) && !out.includes(value)) {
      out.push(value);
    }
  }
  return out;
}

function normalizeSkillLearnSkillId(skillId: string, repo: string): string {
  const trimmed = skillId.trim();
  if (trimmed) return trimmed;
  const repoTail = repo.split("/").filter(Boolean).pop();
  if (repoTail) return repoTail;
  return "unknown-skill";
}

function appendSkillLearnLogs(job: SkillLearnJob, chunk: string): void {
  for (const rawLine of chunk.split(/\r?\n/)) {
    const line = rawLine.trimEnd();
    if (!line) continue;
    job.logTail.push(line);
  }
  if (job.logTail.length > SKILL_LEARN_MAX_LOG_LINES) {
    job.logTail.splice(0, job.logTail.length - SKILL_LEARN_MAX_LOG_LINES);
  }
  job.updatedAt = new Date();
}

function buildSkillLearnLabel(repo: string, skillId: string): string {
  if (!skillId) return repo;
  return `${repo}#${skillId}`;
}

export function skillLearningService(db: Db) {
  const skillLearnJobs = new Map<string, SkillLearnJob>();

  function pruneSkillLearnJobs(now = Date.now()): void {
    if (skillLearnJobs.size === 0) return;
    for (const [id, job] of skillLearnJobs.entries()) {
      const end = job.completedAt?.getTime() ?? job.updatedAt.getTime();
      const expired = job.status !== "running" && now - end > SKILL_LEARN_JOB_TTL_MS;
      if (expired) skillLearnJobs.delete(id);
    }
    if (skillLearnJobs.size <= SKILL_LEARN_MAX_JOBS) return;
    const oldest = [...skillLearnJobs.values()]
      .sort((a, b) => a.updatedAt.getTime() - b.updatedAt.getTime())
      .slice(0, Math.max(0, skillLearnJobs.size - SKILL_LEARN_MAX_JOBS));
    for (const job of oldest) {
      if (job.status === "running") continue;
      skillLearnJobs.delete(job.id);
    }
  }

  async function pruneSkillLearningHistory(now = Date.now()): Promise<void> {
    const cutoff = new Date(now - SKILL_LEARN_HISTORY_RETENTION_MS);
    await db
      .delete(skillLearningHistory)
      .where(lte(skillLearningHistory.createdAt, cutoff));
  }

  async function recordSkillLearnHistory(
    job: SkillLearnJob,
    status: SkillLearnStatus,
    opts: {
      error?: string | null;
      startedAt?: Date | null;
      completedAt?: Date | null;
    } = {},
  ): Promise<void> {
    const now = new Date();
    const normalizedSkillId = normalizeSkillLearnSkillId(job.skillId, job.repo);
    const skillLabel = buildSkillLearnLabel(job.repo, normalizedSkillId);

    for (const provider of job.providers) {
      const [existing] = await db
        .select()
        .from(skillLearningHistory)
        .where(and(
          eq(skillLearningHistory.jobId, job.id),
          eq(skillLearningHistory.provider, provider)
        ))
        .limit(1);

      if (existing) {
        await db
          .update(skillLearningHistory)
          .set({
            status,
            error: opts.error ?? null,
            runStartedAt: opts.startedAt ?? existing.runStartedAt,
            runCompletedAt: opts.completedAt ?? null,
            updatedAt: now,
          })
          .where(and(
            eq(skillLearningHistory.id, existing.id)
          ));
      } else {
        await db.insert(skillLearningHistory).values({
          id: randomUUID(),
          jobId: job.id,
          provider,
          repo: job.repo,
          skillId: normalizedSkillId,
          skillLabel,
          status,
          command: job.command,
          error: opts.error ?? null,
          runStartedAt: opts.startedAt ?? null,
          runCompletedAt: opts.completedAt ?? null,
          createdAt: now,
          updatedAt: now,
        });
      }
    }
    await pruneSkillLearningHistory(now.getTime());
  }

  function createSkillLearnJob(
    repo: string,
    skillId: string,
    providers: SkillLearnProvider[],
    options?: { assignToAgentIds?: string[] },
  ): SkillLearnJob {
    const id = randomUUID();
    const normalizedSkillId = normalizeSkillLearnSkillId(skillId, repo);
    const agents = providers
      .map((provider) => SKILL_LEARN_PROVIDER_TO_AGENT[provider])
      .filter((value, index, arr) => arr.indexOf(value) === index);
    const args = ["--yes", "skills@latest", "add", repo, "--yes", "--agent", ...agents];
    const job: SkillLearnJob = {
      id,
      repo,
      skillId: normalizedSkillId,
      providers,
      agents,
      assignToAgentIds: options?.assignToAgentIds,
      status: "queued",
      command: `npx ${args.join(" ")}`,
      createdAt: new Date(),
      startedAt: null,
      completedAt: null,
      updatedAt: new Date(),
      exitCode: null,
      logTail: [],
      error: null,
    };
    skillLearnJobs.set(id, job);
    recordSkillLearnHistory(job, "queued").catch(err => {
      console.warn(`[skills.learn] failed to record queued history: ${String(err)}`);
    });

    setTimeout(() => {
      job.status = "running";
      job.startedAt = new Date();
      job.updatedAt = job.startedAt;
      recordSkillLearnHistory(job, "running", { startedAt: job.startedAt }).catch(err => {
        console.warn(`[skills.learn] failed to record running history: ${String(err)}`);
      });

      let child: ReturnType<typeof spawn> | null = null;
      try {
        child = spawn(SKILLS_NPX_CMD, args, {
          cwd: process.cwd(),
          env: { ...process.env, FORCE_COLOR: "0" },
          stdio: ["ignore", "pipe", "pipe"],
          shell: process.platform === "win32",
        });
      } catch (err) {
        job.status = "failed";
        job.error = err instanceof Error ? err.message : String(err);
        job.completedAt = new Date();
        job.updatedAt = job.completedAt;
        appendSkillLearnLogs(job, `ERROR: ${job.error}`);
        recordSkillLearnHistory(job, "failed", {
          error: job.error,
          startedAt: job.startedAt,
          completedAt: job.completedAt,
        }).catch(err => {
          console.warn(`[skills.learn] failed to record spawn error history: ${String(err)}`);
        });
        pruneSkillLearnJobs();
        return;
      }

      child.stdout?.setEncoding("utf8");
      child.stderr?.setEncoding("utf8");
      child.stdout?.on("data", (chunk: string | Buffer) => {
        appendSkillLearnLogs(job, String(chunk));
      });
      child.stderr?.on("data", (chunk: string | Buffer) => {
        appendSkillLearnLogs(job, String(chunk));
      });
      child.on("error", (err: Error) => {
        job.status = "failed";
        job.error = err.message || String(err);
        job.completedAt = new Date();
        job.updatedAt = job.completedAt;
        appendSkillLearnLogs(job, `ERROR: ${job.error}`);
        recordSkillLearnHistory(job, "failed", {
          error: job.error,
          startedAt: job.startedAt,
          completedAt: job.completedAt,
        }).catch(err => {
          console.warn(`[skills.learn] failed to record error history: ${String(err)}`);
        });
        pruneSkillLearnJobs();
      });
      child.on("close", (code: number | null, signal: NodeJS.Signals | null) => {
        job.exitCode = code;
        job.completedAt = new Date();
        job.updatedAt = job.completedAt;
        if (code === 0) {
          job.status = "succeeded";

          // Register skill in database and optionally assign to agents
          (async () => {
            try {
              const skills = skillService(db);
              // Check if skill already exists
              let skillRecord = await skills.getByName(job.skillId);
              if (!skillRecord) {
                // Create new skill record with installed providers
                skillRecord = await skills.create({
                  name: job.skillId,
                  displayName: job.skillId,
                  description: `Skill from ${job.repo}`,
                  category: "other",
                  requiresBins: [],
                  requiresEnv: [],
                  installedProviders: job.providers,
                });
              } else {
                // Update installed providers - merge with existing
                const existingProviders = ((skillRecord as any).installedProviders ?? []) as SkillLearnProvider[];
                const newProviders = [...new Set([...existingProviders, ...job.providers])];
                if (newProviders.length !== existingProviders.length ||
                    !newProviders.every((p) => existingProviders.includes(p))) {
                  await skills.updateInstalledProviders(skillRecord.id, newProviders);
                }
              }

              // Assign to specified agents if any
              if (job.assignToAgentIds && job.assignToAgentIds.length > 0 && skillRecord) {
                for (const agentId of job.assignToAgentIds) {
                  await skills.assignToAgent(agentId, skillRecord.id);
                }
              }
            } catch (err) {
              console.warn(`[skills.learn] failed to register skill: ${String(err)}`);
            }
          })().catch(err => {
            console.warn(`[skills.learn] failed to register/assign skill: ${String(err)}`);
          });
        } else {
          job.status = "failed";
          job.error = signal ? `process terminated by ${signal}` : `process exited with code ${String(code)}`;
        }
        recordSkillLearnHistory(job, job.status, {
          error: job.error,
          startedAt: job.startedAt,
          completedAt: job.completedAt,
        }).catch(err => {
          console.warn(`[skills.learn] failed to record close history: ${String(err)}`);
        });
        pruneSkillLearnJobs();
      });
    }, 0);

    return job;
  }

  // Job management
  function getJob(id: string): SkillLearnJob | undefined {
    return skillLearnJobs.get(id);
  }

  function getAllJobs(): SkillLearnJob[] {
    return [...skillLearnJobs.values()];
  }

  // History queries
  async function getHistory(options: {
    limit: number;
    offset: number;
    provider?: string;
    repo?: string;
    skillId?: string;
    status?: SkillLearnStatus;
    from?: Date | null;
    to?: Date | null;
  }): Promise<SkillLearnJob[]> {
    const { limit, offset, provider, repo, skillId, status, from, to } = options;
    const whereConditions = [];

    if (provider) {
      whereConditions.push(eq(skillLearningHistory.provider, provider));
    }
    if (repo) {
      whereConditions.push(eq(skillLearningHistory.repo, repo));
    }
    if (skillId) {
      whereConditions.push(eq(skillLearningHistory.skillId, skillId));
    }
    if (status) {
      whereConditions.push(eq(skillLearningHistory.status, status));
    }
    if (from) {
      whereConditions.push(gte(skillLearningHistory.createdAt, from));
    }
    if (to) {
      whereConditions.push(lte(skillLearningHistory.createdAt, to));
    }

    const rows = await db
      .select()
      .from(skillLearningHistory)
      .where(and(...whereConditions))
      .limit(Math.min(limit, SKILL_LEARN_HISTORY_MAX_QUERY_LIMIT))
      .offset(offset)
      .orderBy(desc(skillLearningHistory.createdAt));

    // Group by job_id to return unique jobs
    const jobMap = new Map<string, SkillLearnJob>();
    for (const row of rows) {
      if (!jobMap.has(row.jobId)) {
        jobMap.set(row.jobId, {
          id: row.jobId,
          repo: row.repo,
          skillId: row.skillId,
          providers: [],
          agents: [],
          status: row.status as SkillLearnStatus,
          command: row.command,
          createdAt: row.createdAt,
          startedAt: row.runStartedAt,
          completedAt: row.runCompletedAt,
          updatedAt: row.updatedAt,
          exitCode: null,
          logTail: [],
          error: row.error,
        });
      }
      const job = jobMap.get(row.jobId)!;
      if (!job.providers.includes(row.provider as SkillLearnProvider)) {
        job.providers.push(row.provider as SkillLearnProvider);
      }
    }

    return [...jobMap.values()];
  }

  /**
   * List installed skills from the skills CLI
   */
  async function listInstalledSkills(): Promise<InstalledSkill[]> {
    return new Promise((resolve, reject) => {
      const child = spawn(SKILLS_NPX_CMD, ["skills@latest", "list", "--json"], {
        cwd: process.cwd(),
        env: { ...process.env, FORCE_COLOR: "0" },
        stdio: ["ignore", "pipe", "pipe"],
        shell: process.platform === "win32",
      });

      let stdout = "";
      let stderr = "";

      child.stdout?.setEncoding("utf8");
      child.stderr?.setEncoding("utf8");
      child.stdout?.on("data", (chunk: string | Buffer) => {
        stdout += String(chunk);
      });
      child.stderr?.on("data", (chunk: string | Buffer) => {
        stderr += String(chunk);
      });

      child.on("close", (code: number | null) => {
        if (code === 0) {
          try {
            // Parse JSON output, skipping npm warnings
            const lines = stdout.split("\n");
            const jsonLine = lines.find((line) => line.trim().startsWith("["));
            if (jsonLine) {
              const skills = JSON.parse(jsonLine) as InstalledSkill[];
              resolve(skills);
            } else {
              resolve([]);
            }
          } catch (err) {
            console.warn(`[skills.list] failed to parse output: ${String(err)}`);
            resolve([]);
          }
        } else {
          console.warn(`[skills.list] failed with code ${code}: ${stderr}`);
          resolve([]);
        }
      });

      child.on("error", (err: Error) => {
        console.warn(`[skills.list] error: ${err.message}`);
        resolve([]);
      });
    });
  }

  /**
   * Sync installed skills to the database
   * Returns the number of skills synced
   */
  async function syncInstalledSkills(): Promise<{ synced: number; skills: InstalledSkill[] }> {
    const installed = await listInstalledSkills();
    const skills = skillService(db);
    let synced = 0;

    for (const skill of installed) {
      try {
        // Map agent names to provider identifiers
        const providers = skill.agents
          .map((agent) => AGENT_NAME_TO_PROVIDER[agent])
          .filter((p): p is SkillLearnProvider => p !== undefined);

        // Check if skill already exists in DB
        const existing = await skills.getByName(skill.name);
        if (!existing) {
          // Create new skill record with installed providers
          await skills.create({
            name: skill.name,
            displayName: skill.name,
            description: `Installed skill from ${skill.scope} scope`,
            category: "other",
            requiresBins: [],
            requiresEnv: [],
            installedProviders: providers,
          });
          synced++;
        } else {
          // Update installed providers if changed
          const existingProviders = (existing as any).installedProviders ?? [];
          const newProviders = [...new Set([...existingProviders, ...providers])];
          if (newProviders.length !== existingProviders.length ||
              !newProviders.every((p) => existingProviders.includes(p))) {
            await skills.updateInstalledProviders(existing.id, newProviders);
          }
        }
      } catch (err) {
        console.warn(`[skills.sync] failed to sync skill ${skill.name}: ${String(err)}`);
      }
    }

    return { synced, skills: installed };
  }

  return {
    // Constants
    SKILL_LEARN_REPO_RE,
    SKILL_LEARN_HISTORY_RETENTION_DAYS,
    SKILL_LEARN_HISTORY_MAX_QUERY_LIMIT,
    skillLearnJobs,
    normalizeSkillLearnProviders,
    isSkillHistoryProvider,
    pruneSkillLearnJobs,
    pruneSkillLearningHistory,
    createSkillLearnJob,
    // Job management
    getJob,
    getAllJobs,
    // History queries
    getHistory,
    // Installed skills
    listInstalledSkills,
    syncInstalledSkills,
  };
}
