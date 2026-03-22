import { z } from "zod";
import { AGENT_ADAPTER_TYPES } from "../constants.js";
import { SECRET_PROVIDERS } from "../constants.js";
import {
  envBindingSchema,
  envBindingPlainSchema,
  envBindingSecretRefSchema,
  type EnvBinding,
} from "./secret.js";

// Re-export for convenience
export {
  envBindingSchema,
  envBindingPlainSchema,
  envBindingSecretRefSchema,
  type EnvBinding,
};

export type EnvBindingMap = Record<string, EnvBinding>;

// ============================================================================
// Secret Reference Schema
// ============================================================================

export const secretRefSchema = z.object({
  provider: z.enum(SECRET_PROVIDERS),
  key: z.string().min(1),
  injectAs: z.string().min(1),
});

export type SecretRef = z.infer<typeof secretRefSchema>;

// ============================================================================
// Heartbeat Configuration Schema
// ============================================================================

export const heartbeatConfigSchema = z.object({
  intervalMinutes: z.number().int().positive().optional(),
  jitterSeconds: z.number().int().nonnegative().optional(),
});

export type HeartbeatConfig = z.infer<typeof heartbeatConfigSchema>;

// ============================================================================
// Base Adapter Config (shared by all adapters)
// ============================================================================

export const adapterConfigBaseSchema = z.object({
  instructionsPath: z.string().optional(),
  workspaceRoot: z.string().optional(),
  env: z.record(z.string(), envBindingSchema).optional(),
  secretRefs: z.array(secretRefSchema).optional(),
  model: z.string().optional(),
  heartbeat: heartbeatConfigSchema.optional(),
});

export type AdapterConfigBase = z.infer<typeof adapterConfigBaseSchema>;

// ============================================================================
// Adapter-Specific Config Schemas
// ============================================================================

/**
 * Process adapter config - for generic command execution
 */
export const processAdapterConfigSchema = adapterConfigBaseSchema.extend({
  command: z.string().min(1),
  args: z.array(z.string()).optional(),
  cwd: z.string().optional(),
});

export type ProcessAdapterConfig = z.infer<typeof processAdapterConfigSchema>;

/**
 * HTTP adapter config - for remote agent endpoints
 */
export const httpAdapterConfigSchema = adapterConfigBaseSchema.extend({
  url: z.string().url(),
  headers: z.record(z.string(), z.string()).optional(),
  auth: z.object({
    type: z.enum(["bearer", "basic"]),
    token: z.string().optional(),
    username: z.string().optional(),
    password: z.string().optional(),
  }).optional(),
  timeout: z.number().int().positive().optional(),
});

export type HttpAdapterConfig = z.infer<typeof httpAdapterConfigSchema>;

/**
 * Local CLI adapter config - for claude_local, codex_local, opencode_local, cursor, pi_local
 */
export const localCliAdapterConfigSchema = adapterConfigBaseSchema.extend({
  model: z.string().optional(),
  extraArgs: z.array(z.string()).optional(),
  workingDirectory: z.string().optional(),
  bypassApprovalsAndSandbox: z.boolean().optional(),
});

export type LocalCliAdapterConfig = z.infer<typeof localCliAdapterConfigSchema>;

/**
 * OpenClaw Gateway adapter config
 */
export const openclawGatewayAdapterConfigSchema = adapterConfigBaseSchema.extend({
  url: z.string().url(),
  headers: z.record(z.string(), z.string()).optional(),
  devicePrivateKeyPem: z.string().optional(),
});

export type OpenClawGatewayAdapterConfig = z.infer<typeof openclawGatewayAdapterConfigSchema>;

// ============================================================================
// Discriminated Union Schema for Adapter Config
// ============================================================================

/**
 * Full adapter config schema that validates based on adapter type
 * This is used in the registry to provide type-safe config validation
 */
export function getAdapterConfigSchema(adapterType: string): z.ZodType {
  switch (adapterType) {
    case "process":
      return processAdapterConfigSchema;
    case "http":
      return httpAdapterConfigSchema;
    case "claude_local":
    case "codex_local":
    case "opencode_local":
    case "pi_local":
    case "cursor":
      return localCliAdapterConfigSchema;
    case "openclaw_gateway":
      return openclawGatewayAdapterConfigSchema;
    default:
      // Fallback to base schema for unknown types
      return adapterConfigBaseSchema;
  }
}

// ============================================================================
// Legacy adapter config schema (for backward compatibility in validators/agent.ts)
// ============================================================================

/**
 * Generic adapter config schema that accepts any record structure
 * Used for backward compatibility with existing code
 */
export const legacyAdapterConfigSchema = z.record(z.string(), z.unknown());

export type LegacyAdapterConfig = z.infer<typeof legacyAdapterConfigSchema>;
