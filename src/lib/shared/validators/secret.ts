import { z } from "zod";
import { SECRET_PROVIDERS } from "../constants.js";

export const envBindingPlainSchema = z.object({
  type: z.literal("plain"),
  value: z.string(),
});

export const envBindingSecretRefSchema = z.object({
  type: z.literal("secret_ref"),
  secretId: z.string().uuid(),
  version: z.union([z.literal("latest"), z.number().int().positive()]).optional(),
});

// Backward-compatible union that accepts legacy inline values.
export const envBindingSchema = z.union([
  z.string(),
  envBindingPlainSchema,
  envBindingSecretRefSchema,
]);

export type EnvBinding = z.infer<typeof envBindingSchema>;

export const envConfigSchema = z.record(z.string(), envBindingSchema);

// Strict mode schema - rejects plain text env values
export const envConfigStrictSchema = z.record(z.string(), z.union([
  envBindingSecretRefSchema,
  // In strict mode, we only allow secret_ref, not plain text or legacy strings
])).superRefine((data, ctx) => {
  for (const [key, value] of Object.entries(data)) {
    // Legacy string format (raw string)
    if (typeof value === "string") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Plain text env values are not allowed in strict mode for key "${key}". Use secret_ref instead.`,
        path: [key],
      });
    }
    // Plain object format without type
    if (typeof value === "object" && value !== null && !("type" in value)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Plain text env values are not allowed in strict mode for key "${key}". Use secret_ref instead.`,
        path: [key],
      });
    }
  }
});

export const createSecretSchema = z.object({
  name: z.string().min(1),
  provider: z.enum(SECRET_PROVIDERS).optional(),
  value: z.string().min(1),
  description: z.string().optional().nullable(),
  externalRef: z.string().optional().nullable(),
});

export type CreateSecret = z.infer<typeof createSecretSchema>;

export const rotateSecretSchema = z.object({
  value: z.string().min(1),
  externalRef: z.string().optional().nullable(),
});

export type RotateSecret = z.infer<typeof rotateSecretSchema>;

export const updateSecretSchema = z.object({
  name: z.string().min(1).optional(),
  description: z.string().optional().nullable(),
  externalRef: z.string().optional().nullable(),
});

export type UpdateSecret = z.infer<typeof updateSecretSchema>;

/**
 * Validates adapter config env bindings in strict mode
 * @param envConfig The env config to validate
 * @param strictMode Whether strict mode is enabled
 * @returns true if valid, throws ZodError if invalid in strict mode
 */
export function validateEnvConfigStrict(
  envConfig: Record<string, unknown> | undefined,
  strictMode: boolean
): boolean {
  if (!strictMode || !envConfig) return true;
  const result = envConfigStrictSchema.safeParse(envConfig);
  return result.success;
}
