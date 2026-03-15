import type { AgentRole, SkillCategory } from "@paperclipai/shared";

export type CompanyTemplateKey = "balanced_startup" | "assistant_led_ops" | "engineering_first";

type SeedRole = Extract<AgentRole, "ceo" | "secretary">;

export interface CompanyTemplate {
  key: CompanyTemplateKey;
  label: string;
  description: string;
  governance: {
    assistantIsPrimaryOperator: boolean;
    externalControlChannels: Array<"telegram" | "discord">;
    assistantControlScopes: string[];
  };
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

const defaultTaskDescription = `Setup yourself as the CEO. Use the ceo persona found here: [https://github.com/paperclipai/companies/blob/main/default/ceo/AGENTS.md](https://github.com/paperclipai/companies/blob/main/default/ceo/AGENTS.md)

Ensure you have a folder agents/ceo and then download this AGENTS.md as well as the sibling HEARTBEAT.md, SOUL.md, and TOOLS.md. and set that AGENTS.md as the path to your agents instruction file

And after you've finished that, hire yourself a Founding Engineer agent`;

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

export function getCompanyTemplateByKey(key: CompanyTemplateKey): CompanyTemplate {
  return companyTemplates.find((template) => template.key === key) ?? companyTemplates[0]!;
}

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
