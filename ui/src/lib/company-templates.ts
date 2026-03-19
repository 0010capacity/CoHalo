import type { TFunction } from "i18next";
import type { AgentRole, SkillCategory } from "@cohalo/shared";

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

/**
 * Full template type including translatable strings (for backward compatibility).
 * @deprecated Use CompanyTemplateConfig and helper functions instead.
 */
export interface CompanyTemplate {
  key: CompanyTemplateKey;
  label: string;
  description: string;
  governance: CompanyTemplateConfig["governance"];
  organization: {
    seedScope: "ceo_secretary_only";
    hiringOrder: SeedRole[];
    seedAgents: Array<{
      role: SeedRole;
      defaultName: string;
      responsibility: string;
    }>;
  };
  startupGoal: string;
  firstTask: {
    title: string;
    description: string;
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
// Legacy support (deprecated - will be removed in future)
// ============================================================================

/**
 * Build a full CompanyTemplate object with translations.
 * @deprecated Use getCompanyTemplateConfigByKey and helper functions instead.
 */
export function buildCompanyTemplate(
  t: TFunction,
  key: CompanyTemplateKey
): CompanyTemplate {
  const config = getCompanyTemplateConfigByKey(key);
  return {
    key: config.key,
    label: getTemplateLabel(t, key),
    description: getTemplateDescription(t, key),
    governance: config.governance,
    organization: {
      seedScope: config.organization.seedScope,
      hiringOrder: config.organization.hiringOrder,
      seedAgents: config.organization.seedAgentRoles.map((role) => ({
        role,
        defaultName: getTemplateAgentName(t, key, role),
        responsibility: getTemplateAgentResponsibility(t, key, role),
      })),
    },
    startupGoal: getTemplateStartupGoal(t, key),
    firstTask: {
      title: getTemplateFirstTaskTitle(t, key),
      description: getTemplateFirstTaskDescription(t, key),
      assigneeRole: config.firstTask.assigneeRole,
    },
  };
}

/**
 * @deprecated Use companyTemplateConfigs instead.
 */
const defaultTaskDescription = `Setup yourself as the CEO. Use the ceo persona found here: [https://github.com/cohaloai/companies/blob/main/default/ceo/AGENTS.md](https://github.com/cohaloai/companies/blob/main/default/ceo/AGENTS.md)

Ensure you have a folder agents/ceo and then download this AGENTS.md as well as the sibling HEARTBEAT.md, SOUL.md, and TOOLS.md. and set that AGENTS.md as the path to your agents instruction file

And after you've finished that, hire yourself a Founding Engineer agent`;

/**
 * @deprecated Use companyTemplateConfigs and buildCompanyTemplate() instead.
 * This export is kept for backward compatibility during migration.
 */
export const companyTemplates: CompanyTemplate[] = [
  {
    key: "balanced_startup",
    label: "Balanced Startup",
    description: "CEO drives strategy while secretary coordinates execution and reporting.",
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
      seedAgents: [
        {
          role: "ceo",
          defaultName: "CEO",
          responsibility: "Define strategy and set company-level goals.",
        },
        {
          role: "secretary",
          defaultName: "Secretary",
          responsibility: "Coordinate operations, reporting, and communication.",
        },
      ],
    },
    startupGoal: "Build a sustainable AI-native company with clear execution cadence.",
    firstTask: {
      title: "Create your CEO HEARTBEAT.md",
      description: defaultTaskDescription,
      assigneeRole: "ceo",
    },
  },
  {
    key: "assistant_led_ops",
    label: "Assistant-led Ops",
    description: "Secretary is the primary user proxy for command, reporting, and coordination.",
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
      seedAgents: [
        {
          role: "ceo",
          defaultName: "CEO",
          responsibility: "Approve strategic direction and governance boundaries.",
        },
        {
          role: "secretary",
          defaultName: "Chief Assistant",
          responsibility: "Operate daily control plane and act as user proxy.",
        },
      ],
    },
    startupGoal: "Run operations through the secretary while preserving board governance.",
    firstTask: {
      title: "Set up assistant command center",
      description:
        "Define how the secretary reports status, escalates approvals, and routes directives to agents.\n\nDocument daily and weekly reporting cadence plus delegation templates for routine operations.",
      assigneeRole: "secretary",
    },
  },
  {
    key: "engineering_first",
    label: "Engineering First",
    description: "Prioritize shipping product milestones with lean operations support.",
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
      seedAgents: [
        {
          role: "ceo",
          defaultName: "Founding CEO",
          responsibility: "Drive product roadmap and engineering priorities.",
        },
        {
          role: "secretary",
          defaultName: "Ops Secretary",
          responsibility: "Track delivery cadence and coordinate follow-ups.",
        },
      ],
    },
    startupGoal: "Ship product milestones quickly while secretary manages coordination and approvals hygiene.",
    firstTask: {
      title: "Define engineering execution protocol",
      description:
        "Create an execution protocol for coding agents: planning, implementation, verification, and review loops.\n\nInclude escalation conditions and how secretary tracks blockers.",
      assigneeRole: "ceo",
    },
  },
];

/**
 * @deprecated Use getCompanyTemplateConfigByKey instead.
 */
export function getCompanyTemplateByKey(key: CompanyTemplateKey): CompanyTemplate {
  return companyTemplates.find((template) => template.key === key) ?? companyTemplates[0]!;
}

// ============================================================================
// Skill recommendations (unchanged)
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
