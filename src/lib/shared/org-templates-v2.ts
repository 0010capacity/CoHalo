import type { AgentRole, AgentIconName } from "./constants.js";
import type { OrgTemplate, OrgTemplateAgent } from "./org-templates.js";

// ============================================================================
// Org Template V2 Types
// ============================================================================

export type OrgTemplateSize = "small" | "medium" | "large";

/**
 * Agent definition in Org Template V2
 * Uses stable `key` for references instead of mutable `name`
 */
export interface OrgTemplateV2Agent {
  /** Stable identifier for this agent (used in reportsToKey references) */
  key: string;
  /** Display name for the agent */
  name: string;
  /** Role of the agent */
  role: AgentRole;
  /** Optional job title */
  title?: string;
  /** Optional icon name */
  icon?: AgentIconName;
  /** Key of the agent this one reports to (stable reference) */
  reportsToKey?: string;
  /** Capabilities description */
  capabilities?: string;
}

/**
 * Org Template V2 with metadata and stable agent keys
 */
export interface OrgTemplateV2 {
  /** Unique template identifier */
  key: string;
  /** Human-readable label */
  label: string;
  /** Detailed description of the template */
  description: string;
  /** Tags describing what this template is best for */
  bestForTags: string[];
  /** Size classification based on agent count */
  size: OrgTemplateSize;
  /** Agent definitions with stable keys */
  agents: OrgTemplateV2Agent[];
}

// ============================================================================
// Org Template V2 Definitions
// ============================================================================

export const ORG_TEMPLATES_V2: OrgTemplateV2[] = [
  {
    key: "solo_founder",
    label: "Solo Founder",
    description: "Minimal setup with CEO and Secretary. Perfect for MVP development and solo founders who need basic coordination support.",
    bestForTags: ["MVP", "solo founder", "fast iteration", "minimal overhead"],
    size: "small",
    agents: [
      {
        key: "ceo",
        name: "CEO",
        role: "ceo",
        title: "Chief Executive Officer",
        capabilities: "Strategic leadership, company vision, decision making, resource allocation",
      },
      {
        key: "secretary",
        name: "Secretary",
        role: "secretary",
        title: "Executive Secretary",
        reportsToKey: "ceo",
        capabilities: "Administrative support, scheduling, coordination, documentation",
      },
    ],
  },
  {
    key: "lean_product_team",
    label: "Lean Product Team",
    description: "Small product-focused team with CEO, PM, Engineer, and Designer. Ideal for early-stage product development with UX focus.",
    bestForTags: ["product development", "early stage", "UX focus", "agile"],
    size: "small",
    agents: [
      {
        key: "ceo",
        name: "CEO",
        role: "ceo",
        title: "Chief Executive Officer",
        capabilities: "Strategic leadership, product vision, stakeholder management",
      },
      {
        key: "pm",
        name: "PM",
        role: "pm",
        title: "Product Manager",
        reportsToKey: "ceo",
        capabilities: "Feature specification, sprint planning, user research, roadmap management",
      },
      {
        key: "engineer",
        name: "Engineer",
        role: "engineer",
        title: "Software Engineer",
        reportsToKey: "pm",
        capabilities: "Full-stack development, feature implementation, bug fixing",
      },
      {
        key: "designer",
        name: "Designer",
        role: "designer",
        title: "Product Designer",
        reportsToKey: "pm",
        capabilities: "UI/UX design, prototyping, user research, design systems",
      },
    ],
  },
  {
    key: "engineering_core",
    label: "Engineering Core",
    description: "Engineering-focused team with clear reporting structure. Designed for feature delivery with quality and reliability focus.",
    bestForTags: ["engineering", "feature delivery", "quality", "reliability"],
    size: "medium",
    agents: [
      {
        key: "ceo",
        name: "CEO",
        role: "ceo",
        title: "Chief Executive Officer",
        capabilities: "Strategic leadership, company vision, resource allocation",
      },
      {
        key: "cto",
        name: "CTO",
        role: "cto",
        title: "Chief Technology Officer",
        reportsToKey: "ceo",
        capabilities: "Technical leadership, architecture decisions, code review, technology strategy",
      },
      {
        key: "senior_engineer",
        name: "Senior Engineer",
        role: "engineer",
        title: "Senior Software Engineer",
        reportsToKey: "cto",
        capabilities: "Full-stack development, code review, mentoring, technical design",
      },
      {
        key: "engineer",
        name: "Engineer",
        role: "engineer",
        title: "Software Engineer",
        reportsToKey: "senior_engineer",
        capabilities: "Software development, bug fixing, feature implementation, testing",
      },
      {
        key: "qa",
        name: "QA",
        role: "qa",
        title: "QA Engineer",
        reportsToKey: "cto",
        capabilities: "Test planning, automated testing, bug reporting, quality assurance",
      },
      {
        key: "devops",
        name: "DevOps",
        role: "devops",
        title: "DevOps Engineer",
        reportsToKey: "cto",
        capabilities: "CI/CD pipelines, infrastructure, deployment, monitoring",
      },
    ],
  },
  {
    key: "research_lab",
    label: "Research Lab",
    description: "Research-focused hierarchy with Director, Senior Researcher, Researcher, and Assistant. Ideal for R&D, experiments, and papers.",
    bestForTags: ["R&D", "research", "experiments", "papers", "knowledge generation"],
    size: "medium",
    agents: [
      {
        key: "director",
        name: "Director",
        role: "ceo",
        title: "Research Director",
        capabilities: "Research leadership, strategic direction, funding, publication oversight",
      },
      {
        key: "senior_researcher",
        name: "Senior Researcher",
        role: "researcher",
        title: "Senior Researcher",
        reportsToKey: "director",
        capabilities: "Research design, data analysis, mentoring, publication, methodology",
      },
      {
        key: "researcher",
        name: "Researcher",
        role: "researcher",
        title: "Researcher",
        reportsToKey: "senior_researcher",
        capabilities: "Research execution, data collection, analysis, documentation",
      },
      {
        key: "assistant",
        name: "Research Assistant",
        role: "researcher",
        title: "Research Assistant",
        reportsToKey: "researcher",
        capabilities: "Data collection, literature review, administrative support",
      },
    ],
  },
  {
    key: "full_startup",
    label: "Full Startup",
    description: "Complete C-suite with CEO, CTO, CMO, CFO and their direct reports. Designed for balanced growth across all functions.",
    bestForTags: ["growth", "scaling", "balanced", "multi-function"],
    size: "large",
    agents: [
      {
        key: "ceo",
        name: "CEO",
        role: "ceo",
        title: "Chief Executive Officer",
        capabilities: "Strategic leadership, company vision, fundraising, board management",
      },
      {
        key: "cto",
        name: "CTO",
        role: "cto",
        title: "Chief Technology Officer",
        reportsToKey: "ceo",
        capabilities: "Technical strategy, engineering leadership, architecture, innovation",
      },
      {
        key: "cmo",
        name: "CMO",
        role: "cmo",
        title: "Chief Marketing Officer",
        reportsToKey: "ceo",
        capabilities: "Marketing strategy, brand building, growth, customer acquisition",
      },
      {
        key: "cfo",
        name: "CFO",
        role: "cfo",
        title: "Chief Financial Officer",
        reportsToKey: "ceo",
        capabilities: "Financial planning, budgeting, forecasting, investor relations",
      },
      {
        key: "engineer",
        name: "Engineer",
        role: "engineer",
        title: "Software Engineer",
        reportsToKey: "cto",
        capabilities: "Full-stack development, feature implementation, testing",
      },
      {
        key: "designer",
        name: "Designer",
        role: "designer",
        title: "Designer",
        reportsToKey: "cmo",
        capabilities: "UI/UX design, brand design, marketing materials",
      },
    ],
  },
  {
    key: "indie_studio",
    label: "Indie Studio",
    description: "Small team for indie developers building software. Includes CEO, CTO, Engineer, Designer, and Marketing.",
    bestForTags: ["indie developer", "software studio", "app development", "game development", "small team"],
    size: "medium",
    agents: [
      {
        key: "ceo",
        name: "CEO",
        role: "ceo",
        title: "Chief Executive Officer",
        capabilities: "Strategic leadership, product vision, decision making",
      },
      {
        key: "cto",
        name: "CTO",
        role: "cto",
        title: "Chief Technology Officer",
        reportsToKey: "ceo",
        capabilities: "Technical leadership, architecture, code review",
      },
      {
        key: "engineer",
        name: "Engineer",
        role: "engineer",
        title: "Software Engineer",
        reportsToKey: "cto",
        capabilities: "Full-stack development, feature implementation",
      },
      {
        key: "designer",
        name: "Designer",
        role: "designer",
        title: "UI/UX Designer",
        reportsToKey: "cto",
        capabilities: "UI/UX design, prototyping, design systems",
      },
      {
        key: "marketing",
        name: "Marketing",
        role: "cmo",
        title: "Marketing Lead",
        reportsToKey: "ceo",
        capabilities: "Marketing strategy, content creation, growth",
      },
    ],
  },
  {
    key: "content_studio",
    label: "Content Studio",
    description: "Small team for content creators. Includes CEO, Writer, Editor, and Social Media manager.",
    bestForTags: ["content creation", "blogging", "newsletter", "social media", "creator"],
    size: "small",
    agents: [
      {
        key: "ceo",
        name: "CEO",
        role: "ceo",
        title: "Content Director",
        capabilities: "Content strategy, editorial direction, audience growth",
      },
      {
        key: "writer",
        name: "Writer",
        role: "general",
        title: "Content Writer",
        reportsToKey: "ceo",
        capabilities: "Writing, research, storytelling",
      },
      {
        key: "editor",
        name: "Editor",
        role: "general",
        title: "Editor",
        reportsToKey: "ceo",
        capabilities: "Editing, proofreading, quality control",
      },
      {
        key: "social",
        name: "Social",
        role: "cmo",
        title: "Social Media Manager",
        reportsToKey: "ceo",
        capabilities: "Social media management, community engagement",
      },
    ],
  },
  {
    key: "ops_automation",
    label: "Ops + Automation",
    description: "Operations-focused team with Secretary coordination. Ideal for operational excellence and automation workflows.",
    bestForTags: ["operations", "automation", "reliability", "efficiency"],
    size: "medium",
    agents: [
      {
        key: "ceo",
        name: "CEO",
        role: "ceo",
        title: "Chief Executive Officer",
        capabilities: "Strategic leadership, company vision, decision making",
      },
      {
        key: "secretary",
        name: "Secretary",
        role: "secretary",
        title: "Executive Secretary",
        reportsToKey: "ceo",
        capabilities: "Coordination, reporting, approvals follow-up, administrative support",
      },
      {
        key: "devops",
        name: "DevOps",
        role: "devops",
        title: "DevOps Engineer",
        reportsToKey: "secretary",
        capabilities: "CI/CD pipelines, infrastructure, deployment, monitoring, automation",
      },
      {
        key: "qa",
        name: "QA",
        role: "qa",
        title: "QA Engineer",
        reportsToKey: "secretary",
        capabilities: "Test automation, quality assurance, bug reporting",
      },
      {
        key: "general",
        name: "General Agent",
        role: "general",
        title: "Operations Agent",
        reportsToKey: "secretary",
        capabilities: "General tasks, communication, organization, support, coordination",
      },
    ],
  },
];

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Get an Org Template V2 by its key
 */
export function getOrgTemplateV2(key: string): OrgTemplateV2 | undefined {
  return ORG_TEMPLATES_V2.find((t) => t.key === key);
}

/**
 * Get all Org Template V2 definitions
 */
export function getOrgTemplatesV2(): OrgTemplateV2[] {
  return ORG_TEMPLATES_V2;
}

/**
 * Get templates filtered by size
 */
export function getOrgTemplatesBySize(size: OrgTemplateSize): OrgTemplateV2[] {
  return ORG_TEMPLATES_V2.filter((t) => t.size === size);
}

/**
 * Get templates matching a specific tag
 */
export function getOrgTemplatesByTag(tag: string): OrgTemplateV2[] {
  const lowerTag = tag.toLowerCase();
  return ORG_TEMPLATES_V2.filter((t) =>
    t.bestForTags.some((t) => t.toLowerCase().includes(lowerTag))
  );
}

/**
 * Upgrade a V1 OrgTemplate to V2 format
 * Generates stable keys from agent names (lowercase, underscored)
 */
export function upgradeOrgTemplate(old: OrgTemplate): OrgTemplateV2 {
  // Create a map from agent names to generated keys
  const nameToKey = new Map<string, string>();
  old.agents.forEach((agent) => {
    const baseKey = agent.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "");
    let key = baseKey;
    let counter = 1;
    while (nameToKey.has(key)) {
      key = `${baseKey}_${counter}`;
      counter++;
    }
    nameToKey.set(agent.name, key);
  });

  const v2Agents: OrgTemplateV2Agent[] = old.agents.map((agent) => ({
    key: nameToKey.get(agent.name)!,
    name: agent.name,
    role: agent.role,
    title: agent.title,
    icon: agent.icon,
    reportsToKey: agent.reportsTo ? nameToKey.get(agent.reportsTo) : undefined,
    capabilities: agent.capabilities,
  }));

  // Infer size from agent count
  const size: OrgTemplateSize =
    old.agents.length <= 3 ? "small" : old.agents.length <= 6 ? "medium" : "large";

  return {
    key: old.key,
    label: old.key
      .split("_")
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" "),
    description: `Organization template: ${old.key}`,
    bestForTags: [],
    size,
    agents: v2Agents,
  };
}

/**
 * Build a lookup map from agent key to agent definition
 */
export function buildAgentKeyMap(
  template: OrgTemplateV2
): Map<string, OrgTemplateV2Agent> {
  return new Map(template.agents.map((a) => [a.key, a]));
}

/**
 * Resolve the reporting chain for an agent (from agent up to root)
 */
export function getReportingChain(
  template: OrgTemplateV2,
  agentKey: string
): OrgTemplateV2Agent[] {
  const keyMap = buildAgentKeyMap(template);
  const chain: OrgTemplateV2Agent[] = [];
  let current = keyMap.get(agentKey);

  while (current) {
    chain.push(current);
    if (current.reportsToKey) {
      current = keyMap.get(current.reportsToKey);
    } else {
      break;
    }
  }

  return chain;
}
