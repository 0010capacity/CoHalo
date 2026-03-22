import { z } from "zod";
import type { AgentAdapterType } from "./constants.js";
import {
  processAdapterConfigSchema,
  httpAdapterConfigSchema,
  localCliAdapterConfigSchema,
  openclawGatewayAdapterConfigSchema,
  adapterConfigBaseSchema,
} from "./validators/adapter.js";

// ============================================================================
// Adapter Definition Interface
// ============================================================================

export type AdapterCategory = "local" | "remote" | "generic";

export interface AdapterDefinition {
  /** Adapter type identifier */
  type: AgentAdapterType;
  /** Human-readable label for UI display */
  label: string;
  /** Execution class category */
  category: AdapterCategory;
  /** Whether this adapter requires a workspace path */
  requiresWorkspace: boolean;
  /** Whether this adapter supports environment variable configuration */
  supportsEnv: boolean;
  /** Whether this adapter supports model selection */
  supportsModel: boolean;
  /** Whether this adapter supports heartbeat interval configuration */
  supportsHeartbeatConfig: boolean;
  /** Whether this adapter supports secrets provider integration */
  supportsSecretsProvider: boolean;
  /** Whether this adapter supports environment testing */
  supportsEnvTest: boolean;
  /** Zod schema for validating adapter config */
  configSchema: z.ZodType;
  /** UI-specific metadata */
  ui: {
    /** Short description of the adapter */
    description: string;
    /** Link to documentation (optional) */
    docsUrl?: string;
    /** Whether this is a recommended adapter for new users */
    recommended?: boolean;
    /** Icon name for UI display (lucide icon name) */
    icon?: string;
    /** Ordering hint for UI display (lower = earlier) */
    orderHint?: number;
  };
}

// ============================================================================
// Adapter Registry
// ============================================================================

export const ADAPTER_REGISTRY: Record<AgentAdapterType, AdapterDefinition> = {
  // Local CLI Adapters
  claude_local: {
    type: "claude_local",
    label: "Claude CLI",
    category: "local",
    requiresWorkspace: true,
    supportsEnv: true,
    supportsModel: true,
    supportsHeartbeatConfig: true,
    supportsSecretsProvider: true,
    supportsEnvTest: true,
    configSchema: localCliAdapterConfigSchema,
    ui: {
      description: "Anthropic's official Claude CLI agent for local development",
      docsUrl: "https://docs.anthropic.com/en/docs/claude-cli",
      recommended: true,
      icon: "bot",
      orderHint: 10,
    },
  },

  codex_local: {
    type: "codex_local",
    label: "Codex CLI",
    category: "local",
    requiresWorkspace: true,
    supportsEnv: true,
    supportsModel: true,
    supportsHeartbeatConfig: true,
    supportsSecretsProvider: true,
    supportsEnvTest: true,
    configSchema: localCliAdapterConfigSchema,
    ui: {
      description: "OpenAI's Codex CLI agent for code generation and assistance",
      docsUrl: "https://github.com/openai/codex",
      recommended: true,
      icon: "code",
      orderHint: 20,
    },
  },

  opencode_local: {
    type: "opencode_local",
    label: "OpenCode CLI",
    category: "local",
    requiresWorkspace: true,
    supportsEnv: true,
    supportsModel: true,
    supportsHeartbeatConfig: true,
    supportsSecretsProvider: true,
    supportsEnvTest: true,
    configSchema: localCliAdapterConfigSchema,
    ui: {
      description: "Multi-provider AI coding assistant with OpenAI-compatible API",
      docsUrl: "https://github.com/opencode-ai/opencode",
      recommended: false,
      icon: "terminal",
      orderHint: 30,
    },
  },

  pi_local: {
    type: "pi_local",
    label: "Pi CLI",
    category: "local",
    requiresWorkspace: true,
    supportsEnv: true,
    supportsModel: true,
    supportsHeartbeatConfig: true,
    supportsSecretsProvider: true,
    supportsEnvTest: true,
    configSchema: localCliAdapterConfigSchema,
    ui: {
      description: "Pi AI coding assistant",
      recommended: false,
      icon: "cpu",
      orderHint: 40,
    },
  },

  cursor: {
    type: "cursor",
    label: "Cursor",
    category: "local",
    requiresWorkspace: true,
    supportsEnv: true,
    supportsModel: true,
    supportsHeartbeatConfig: true,
    supportsSecretsProvider: true,
    supportsEnvTest: true,
    configSchema: localCliAdapterConfigSchema,
    ui: {
      description: "Cursor IDE's AI-powered coding assistant",
      docsUrl: "https://cursor.sh",
      recommended: false,
      icon: "cursor",
      orderHint: 50,
    },
  },

  // Remote HTTP Adapters
  http: {
    type: "http",
    label: "HTTP Endpoint",
    category: "remote",
    requiresWorkspace: false,
    supportsEnv: true,
    supportsModel: false,
    supportsHeartbeatConfig: true,
    supportsSecretsProvider: true,
    supportsEnvTest: true,
    configSchema: httpAdapterConfigSchema,
    ui: {
      description: "Generic HTTP endpoint for remote AI agents",
      recommended: false,
      icon: "globe",
      orderHint: 200,
    },
  },

  openclaw_gateway: {
    type: "openclaw_gateway",
    label: "OpenClaw Gateway",
    category: "remote",
    requiresWorkspace: false,
    supportsEnv: true,
    supportsModel: true,
    supportsHeartbeatConfig: true,
    supportsSecretsProvider: true,
    supportsEnvTest: true,
    configSchema: openclawGatewayAdapterConfigSchema,
    ui: {
      description: "OpenClaw managed gateway for distributed AI agents",
      recommended: false,
      icon: "cloud",
      orderHint: 210,
    },
  },

  // Generic Process Adapter
  process: {
    type: "process",
    label: "Custom Process",
    category: "generic",
    requiresWorkspace: true,
    supportsEnv: true,
    supportsModel: false,
    supportsHeartbeatConfig: true,
    supportsSecretsProvider: true,
    supportsEnvTest: true,
    configSchema: processAdapterConfigSchema,
    ui: {
      description: "Run any custom command or script as an agent",
      recommended: false,
      icon: "terminal",
      orderHint: 300,
    },
  },
};

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Get the adapter definition for a given adapter type
 */
export function getAdapterDefinition(type: AgentAdapterType): AdapterDefinition | undefined {
  return ADAPTER_REGISTRY[type];
}

/**
 * Get all adapter definitions as an array
 */
export function getAdapterDefinitions(): AdapterDefinition[] {
  return Object.values(ADAPTER_REGISTRY);
}

/**
 * Get adapter definitions filtered by category
 */
export function getAdaptersByCategory(category: AdapterCategory): AdapterDefinition[] {
  return getAdapterDefinitions().filter((def) => def.category === category);
}

/**
 * Get recommended adapters for new users
 */
export function getRecommendedAdapters(): AdapterDefinition[] {
  return getAdapterDefinitions()
    .filter((def) => def.ui.recommended)
    .sort((a, b) => (a.ui.orderHint ?? 100) - (b.ui.orderHint ?? 100));
}

/**
 * Check if an adapter type is valid
 */
export function isValidAdapterType(type: string): type is AgentAdapterType {
  return type in ADAPTER_REGISTRY;
}

/**
 * Get adapter definitions sorted by order hint (for UI display)
 */
export function getSortedAdapterDefinitions(): AdapterDefinition[] {
  return getAdapterDefinitions().sort(
    (a, b) => (a.ui.orderHint ?? 100) - (b.ui.orderHint ?? 100)
  );
}
