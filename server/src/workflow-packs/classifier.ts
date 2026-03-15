import type { Db } from "@paperclipai/db";
import { projects, workflowPacks } from "@paperclipai/db";
import {
  DEFAULT_WORKFLOW_PACK_KEY,
  isWorkflowPackKey,
  type WorkflowPackKey,
} from "@paperclipai/shared";
import { eq } from "drizzle-orm";
import { DEFAULT_WORKFLOW_PACK_SEEDS } from "./definitions.js";

/**
 * Normalize text input
 */
function normalizeText(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

/**
 * Resolve project's default pack key from database
 */
export async function resolveProjectDefaultPackKey(
  db: Db,
  projectId: string | null | undefined,
): Promise<WorkflowPackKey | null> {
  const id = normalizeText(projectId);
  if (!id) return null;

  const [project] = await db
    .select({ defaultPackKey: projects.defaultPackKey })
    .from(projects)
    .where(eq(projects.id, id))
    .limit(1);

  const packKey = project?.defaultPackKey;
  return isWorkflowPackKey(packKey) ? packKey : null;
}

/**
 * Classify a task description to determine the best workflow pack
 * Uses keyword matching against routing keywords
 */
export function classifyTaskByKeywords(taskDescription: string): WorkflowPackKey {
  const normalizedDesc = normalizeText(taskDescription);
  const words = normalizedDesc.split(/\s+/);

  // Score each pack based on keyword matches
  const scores: Map<WorkflowPackKey, number> = new Map();

  for (const seed of DEFAULT_WORKFLOW_PACK_SEEDS) {
    let score = 0;
    for (const keyword of seed.routingKeywords) {
      const normalizedKeyword = keyword.toLowerCase();
      // Check for exact word match
      if (words.includes(normalizedKeyword)) {
        score += 2;
      }
      // Check for substring match
      else if (normalizedDesc.includes(normalizedKeyword)) {
        score += 1;
      }
    }
    if (score > 0) {
      scores.set(seed.key, score);
    }
  }

  // Find the pack with the highest score
  let bestPack: WorkflowPackKey = DEFAULT_WORKFLOW_PACK_KEY;
  let bestScore = 0;

  for (const [packKey, score] of scores) {
    if (score > bestScore) {
      bestScore = score;
      bestPack = packKey;
    }
  }

  return bestPack;
}

/**
 * Resolve workflow pack key for a task with multiple fallbacks
 */
export async function resolveWorkflowPackKeyForTask(
  db: Db,
  params: {
    explicitPackKey?: unknown;
    projectId?: string | null;
    taskDescription?: string;
    fallbackPackKey?: WorkflowPackKey;
  },
): Promise<WorkflowPackKey> {
  const { explicitPackKey, projectId, taskDescription, fallbackPackKey } = params;

  // 1. Check explicit pack key
  if (isWorkflowPackKey(explicitPackKey)) {
    return explicitPackKey;
  }

  // 2. Check project default pack
  const projectPackKey = await resolveProjectDefaultPackKey(db, projectId);
  if (projectPackKey) {
    return projectPackKey;
  }

  // 3. Classify by task description
  if (taskDescription) {
    const classifiedPackKey = classifyTaskByKeywords(taskDescription);
    if (classifiedPackKey !== DEFAULT_WORKFLOW_PACK_KEY) {
      return classifiedPackKey;
    }
  }

  // 4. Use provided fallback or default
  return fallbackPackKey ?? DEFAULT_WORKFLOW_PACK_KEY;
}

/**
 * Get workflow pack routing keywords for matching
 */
export function getRoutingKeywords(packKey: WorkflowPackKey): string[] {
  const seed = DEFAULT_WORKFLOW_PACK_SEEDS.find((s) => s.key === packKey);
  return seed?.routingKeywords ?? [];
}

/**
 * Get all workflow pack keys with their routing keywords
 */
export function getAllPackRoutingKeywords(): Record<WorkflowPackKey, string[]> {
  const result: Record<string, string[]> = {};
  for (const seed of DEFAULT_WORKFLOW_PACK_SEEDS) {
    result[seed.key] = seed.routingKeywords;
  }
  return result;
}
