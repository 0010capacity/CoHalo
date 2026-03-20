import type { TFunction } from "i18next";
import type { AgentRole, SkillCategory } from "@/lib/shared";

export type CompanyTemplateKey = "balanced_startup" | "assistant_led_ops" | "engineering_first";

type SeedRole = Extract<AgentRole, "ceo" | "secretary">;

/**
 * Internal configuration for company templates (non-translatable settings).
 * Translatable strings (label, description, etc.) are loaded from i18n.
 */
export interface CompanyTemplateConfig {
  key: CompanyTemplateKey;
  governance: {
    assistantIsPrimaryOperator: boolean;
    externalControlChannels: Array<"telegram" | "discord">;
    assistantControlScopes: string[];
  };
  organization: {
    seedScope: "ceo_secretary_only";
    hiringOrder: SeedRole[];
    seedAgentRoles: SeedRole[];
  };
  firstTask: {
    assigneeRole: SeedRole;
  };
}

// Internal configuration only (no translatable strings)
export const companyTemplateConfigs: CompanyTemplateConfig[] = [
  {
    key: "balanced_startup",
    governance: {
      assistantIsPrimaryOperator: false,
      externalControlChannels: ["telegram", "discord"],
      assistantControlScopes: [
        "company_status_reporting",
        "cross_agent_routing",
        "approval_followups",
      ],
    },
    organization: {
      seedScope: "ceo_secretary_only",
      hiringOrder: ["ceo", "secretary"],
      seedAgentRoles: ["ceo", "secretary"],
    },
    firstTask: {
      assigneeRole: "ceo",
    },
  },
  {
    key: "assistant_led_ops",
    governance: {
      assistantIsPrimaryOperator: true,
      externalControlChannels: ["telegram", "discord"],
      assistantControlScopes: [
        "company_status_reporting",
        "agent_orchestration",
        "meeting_scheduling",
        "approval_escalation",
      ],
    },
    organization: {
      seedScope: "ceo_secretary_only",
      hiringOrder: ["ceo", "secretary"],
      seedAgentRoles: ["ceo", "secretary"],
    },
    firstTask: {
      assigneeRole: "secretary",
    },
  },
  {
    key: "engineering_first",
    governance: {
      assistantIsPrimaryOperator: false,
      externalControlChannels: ["telegram", "discord"],
      assistantControlScopes: [
        "execution_status_reporting",
        "blocker_escalation",
        "coordination_support",
      ],
    },
    organization: {
      seedScope: "ceo_secretary_only",
      hiringOrder: ["ceo", "secretary"],
      seedAgentRoles: ["ceo", "secretary"],
    },
    firstTask: {
      assigneeRole: "ceo",
    },
  },
];

// ============================================================================
// Helper functions for i18n translations
// ============================================================================

/**
 * Get translated label for a template.
 */
export function getTemplateLabel(t: TFunction, key: CompanyTemplateKey): string {
  return t(`company_templates:templates.${key}.label`);
}

/**
 * Get translated description for a template.
 */
export function getTemplateDescription(t: TFunction, key: CompanyTemplateKey): string {
  return t(`company_templates:templates.${key}.description`);
}

/**
 * Get translated startup goal for a template.
 */
export function getTemplateStartupGoal(t: TFunction, key: CompanyTemplateKey): string {
  return t(`company_templates:templates.${key}.startup_goal`);
}

/**
 * Get translated agent name for a role in a template.
 */
export function getTemplateAgentName(
  t: TFunction,
  templateKey: CompanyTemplateKey,
  role: SeedRole
): string {
  return t(`company_templates:templates.${templateKey}.seed_agents.${role}.name`);
}

/**
 * Get translated agent responsibility for a role in a template.
 */
export function getTemplateAgentResponsibility(
  t: TFunction,
  templateKey: CompanyTemplateKey,
  role: SeedRole
): string {
  return t(`company_templates:templates.${templateKey}.seed_agents.${role}.responsibility`);
}

/**
 * Get translated first task title for a template.
 */
export function getTemplateFirstTaskTitle(t: TFunction, key: CompanyTemplateKey): string {
  return t(`company_templates:templates.${key}.first_task.title`);
}

/**
 * Get translated first task description for a template.
 */
export function getTemplateFirstTaskDescription(t: TFunction, key: CompanyTemplateKey): string {
  return t(`company_templates:templates.${key}.first_task.description`);
}

/**
 * Get translated hiring order prefix.
 */
export function getHiringOrderPrefix(t: TFunction): string {
  return t("company_templates:common.hiring_order_prefix");
}

/**
 * Get translated seed scope note.
 */
export function getSeedScopeNote(t: TFunction): string {
  return t("company_templates:common.seed_scope_note");
}

// ============================================================================
// Config getters
// ============================================================================

/**
 * Get template config by key.
 */
export function getCompanyTemplateConfigByKey(key: CompanyTemplateKey): CompanyTemplateConfig {
  return companyTemplateConfigs.find((template) => template.key === key) ?? companyTemplateConfigs[0]!;
}

// ============================================================================
// Skill recommendations
// ============================================================================

export const roleSkillCategoryRecommendations: Partial<Record<AgentRole, SkillCategory[]>> = {
  secretary: ["assistant", "communication", "productivity", "automation"],
  ceo: ["assistant", "communication", "productivity", "data"],
  cto: ["development", "automation", "data"],
  cmo: ["communication", "social", "data"],
  cfo: ["data", "productivity", "assistant"],
  engineer: ["development", "automation", "data"],
  designer: ["media", "assistant", "communication"],
  pm: ["productivity", "communication", "assistant"],
  qa: ["development", "automation", "productivity"],
  devops: ["automation", "development", "system"],
  researcher: ["data", "assistant", "productivity"],
  general: ["assistant", "productivity", "communication"],
};

export function getRecommendedSkillCategoriesForRole(role: string | null | undefined): SkillCategory[] {
  const normalizedRole = (role ?? "").toLowerCase() as AgentRole;
  return roleSkillCategoryRecommendations[normalizedRole] ?? ["assistant", "productivity"];
}
