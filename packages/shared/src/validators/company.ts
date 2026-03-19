import { z } from "zod";
import {
  AGENT_ADAPTER_TYPES,
  COMPANY_STATUSES,
  COMPANY_TEMPLATE_KEYS,
  GITHUB_CONNECTION_MODES,
} from "../constants.js";

const githubRepoUrlSchema = z.string().url().refine((value) => {
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    if (host !== "github.com" && host !== "www.github.com") return false;
    if (parsed.search.length > 0 || parsed.hash.length > 0) return false;
    const segments = parsed.pathname.split("/").filter(Boolean);
    if (segments.length !== 2) return false;
    const [owner, repoRaw] = segments;
    const repo = repoRaw?.replace(/\.git$/i, "") ?? "";
    return Boolean(owner && repo);
  } catch {
    return false;
  }
}, {
  message: "Must be a valid GitHub repository URL",
});

export const createCompanySchema = z.object({
  name: z.string().min(1),
  description: z.string().optional().nullable(),
  budgetMonthlyCents: z.number().int().nonnegative().optional().default(0),
  templateKey: z.enum(COMPANY_TEMPLATE_KEYS).optional().default("balanced_startup"),
  githubConnectionMode: z.enum(GITHUB_CONNECTION_MODES).optional().default("repo_url"),
  githubRepoUrl: githubRepoUrlSchema.optional().nullable(),
  githubRepoDefaultBranch: z.string().min(1).optional().nullable(),
  workspacePath: z.string().optional().nullable(),
  templateSeed: z
    .object({
      enabled: z.boolean(),
      adapterType: z.enum(AGENT_ADAPTER_TYPES),
      ceoAdapterConfig: z.record(z.string(), z.unknown()).optional().default({}),
      secretaryAdapterType: z.enum(AGENT_ADAPTER_TYPES).optional(),
      secretaryAdapterConfig: z.record(z.string(), z.unknown()).optional(),
    })
    .optional(),
});

export const companyTemplateSeedSchema = z.object({
  adapterType: z.enum(AGENT_ADAPTER_TYPES),
  ceoAdapterConfig: z.record(z.string(), z.unknown()).optional().default({}),
  secretaryAdapterType: z.enum(AGENT_ADAPTER_TYPES).optional(),
  secretaryAdapterConfig: z.record(z.string(), z.unknown()).optional(),
});

export type CompanyTemplateSeed = z.infer<typeof companyTemplateSeedSchema>;

export type CreateCompany = z.infer<typeof createCompanySchema>;

export const updateCompanySchema = createCompanySchema
  .omit({ templateSeed: true })
  .partial()
  .extend({
    status: z.enum(COMPANY_STATUSES).optional(),
    spentMonthlyCents: z.number().int().nonnegative().optional(),
    requireBoardApprovalForNewAgents: z.boolean().optional(),
    githubConnectionMode: z.enum(GITHUB_CONNECTION_MODES).optional(),
    githubRepoUrl: githubRepoUrlSchema.optional().nullable(),
    githubRepoDefaultBranch: z.string().min(1).optional().nullable(),
    brandColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable().optional(),
    templateKey: z.enum(COMPANY_TEMPLATE_KEYS).optional(),
    workspacePath: z.string().nullable().optional(),
  });

export type UpdateCompany = z.infer<typeof updateCompanySchema>;

export const connectCompanyGitHubRepoSchema = z.object({
  mode: z.enum(GITHUB_CONNECTION_MODES).default("repo_url"),
  repoUrl: githubRepoUrlSchema.nullable().optional(),
  defaultBranch: z.string().min(1).nullable().optional(),
}).superRefine((value, ctx) => {
  if (value.mode === "repo_url" && !value.repoUrl) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "repoUrl is required when mode is repo_url",
      path: ["repoUrl"],
    });
  }
});

export type ConnectCompanyGitHubRepo = z.infer<typeof connectCompanyGitHubRepoSchema>;
