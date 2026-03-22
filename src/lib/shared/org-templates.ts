import type { AgentRole, AgentIconName } from "./constants.js";

export interface OrgTemplateAgent {
  name: string;
  role: AgentRole;
  title?: string;
  icon?: AgentIconName;
  reportsTo?: string;
  capabilities?: string;
}

export interface OrgTemplate {
  key: string;
  agents: OrgTemplateAgent[];
}

export const ORG_TEMPLATES: OrgTemplate[] = [
  {
    key: "engineering_team",
    agents: [
      {
        name: "CTO",
        role: "cto",
        title: "Chief Technology Officer",
        capabilities: "Technical leadership, architecture decisions, code review, team management, technology strategy",
      },
      {
        name: "Senior Engineer",
        role: "engineer",
        title: "Senior Software Engineer",
        reportsTo: "CTO",
        capabilities: "Full-stack development, code review, mentoring, technical design, implementation",
      },
      {
        name: "Engineer",
        role: "engineer",
        title: "Software Engineer",
        reportsTo: "Senior Engineer",
        capabilities: "Software development, bug fixing, feature implementation, testing",
      },
      {
        name: "DevOps",
        role: "devops",
        title: "DevOps Engineer",
        reportsTo: "CTO",
        capabilities: "CI/CD pipelines, infrastructure, deployment, monitoring, cloud services",
      },
      {
        name: "QA",
        role: "qa",
        title: "QA Engineer",
        reportsTo: "CTO",
        capabilities: "Test planning, automated testing, bug reporting, quality assurance",
      },
    ],
  },
  {
    key: "startup_founding",
    agents: [
      {
        name: "CEO",
        role: "ceo",
        title: "Chief Executive Officer",
        capabilities: "Strategic leadership, company vision, stakeholder management, decision making",
      },
      {
        name: "CTO",
        role: "cto",
        title: "Chief Technology Officer",
        reportsTo: "CEO",
        capabilities: "Technical leadership, architecture decisions, hands-on development, technology strategy",
      },
      {
        name: "Engineer",
        role: "engineer",
        title: "Founding Engineer",
        reportsTo: "CTO",
        capabilities: "Full-stack development, rapid prototyping, problem solving, adaptability",
      },
    ],
  },
  {
    key: "research_lab",
    agents: [
      {
        name: "Director",
        role: "ceo",
        title: "Research Director",
        capabilities: "Research leadership, strategic direction, funding, publication oversight",
      },
      {
        name: "Senior Researcher",
        role: "researcher",
        title: "Senior Researcher",
        reportsTo: "Director",
        capabilities: "Research design, data analysis, mentoring, publication, methodology",
      },
      {
        name: "Researcher",
        role: "researcher",
        title: "Researcher",
        reportsTo: "Senior Researcher",
        capabilities: "Research execution, data collection, analysis, documentation",
      },
      {
        name: "Research Assistant",
        role: "researcher",
        title: "Research Assistant",
        reportsTo: "Researcher",
        capabilities: "Data collection, literature review, administrative support",
      },
    ],
  },
  {
    key: "product_team",
    agents: [
      {
        name: "CPO",
        role: "ceo",
        title: "Chief Product Officer",
        capabilities: "Product strategy, roadmap planning, stakeholder management, vision",
      },
      {
        name: "PM",
        role: "pm",
        title: "Product Manager",
        reportsTo: "CPO",
        capabilities: "Feature specification, user research, sprint planning, stakeholder communication",
      },
      {
        name: "Designer",
        role: "designer",
        title: "Product Designer",
        reportsTo: "PM",
        capabilities: "UI/UX design, prototyping, user research, design systems",
      },
      {
        name: "Engineer",
        role: "engineer",
        title: "Software Engineer",
        reportsTo: "PM",
        capabilities: "Frontend development, feature implementation, bug fixing",
      },
    ],
  },
  {
    key: "full_startup",
    agents: [
      {
        name: "CEO",
        role: "ceo",
        title: "Chief Executive Officer",
        capabilities: "Strategic leadership, company vision, fundraising, board management",
      },
      {
        name: "CTO",
        role: "cto",
        title: "Chief Technology Officer",
        reportsTo: "CEO",
        capabilities: "Technical strategy, engineering leadership, architecture, innovation",
      },
      {
        name: "CMO",
        role: "cmo",
        title: "Chief Marketing Officer",
        reportsTo: "CEO",
        capabilities: "Marketing strategy, brand building, growth, customer acquisition",
      },
      {
        name: "CFO",
        role: "cfo",
        title: "Chief Financial Officer",
        reportsTo: "CEO",
        capabilities: "Financial planning, budgeting, forecasting, investor relations",
      },
      {
        name: "Engineer",
        role: "engineer",
        title: "Software Engineer",
        reportsTo: "CTO",
        capabilities: "Full-stack development, feature implementation, testing",
      },
      {
        name: "Designer",
        role: "designer",
        title: "Designer",
        reportsTo: "CMO",
        capabilities: "UI/UX design, brand design, marketing materials",
      },
    ],
  },
];

export function getOrgTemplate(key: string): OrgTemplate | undefined {
  return ORG_TEMPLATES.find((t) => t.key === key);
}
