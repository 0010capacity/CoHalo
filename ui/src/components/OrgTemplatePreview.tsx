import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  type OrgTemplateV2,
  type OrgTemplateV2Agent,
  type OrgTemplateSize,
  AGENT_ROLE_LABELS,
} from "@cohalo/shared";
import { User, Users, Zap, Building2, FlaskConical, Cpu, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { type CompanyGenreKey, getSuggestedOrgTemplates } from "../lib/company-genres";

// ============================================================================
// Tree Building for V2 Templates
// ============================================================================

interface PreviewNode {
  agent: OrgTemplateV2Agent;
  children: PreviewNode[];
}

function buildPreviewTreeV2(agents: OrgTemplateV2Agent[]): PreviewNode[] {
  const nodeMap = new Map<string, PreviewNode>();

  // First pass: create all nodes
  for (const agent of agents) {
    nodeMap.set(agent.key, { agent, children: [] });
  }

  // Second pass: build tree
  const roots: PreviewNode[] = [];
  for (const agent of agents) {
    const node = nodeMap.get(agent.key)!;
    if (agent.reportsToKey) {
      const parent = nodeMap.get(agent.reportsToKey);
      if (parent) {
        parent.children.push(node);
      } else {
        roots.push(node);
      }
    } else {
      roots.push(node);
    }
  }

  return roots;
}

// ============================================================================
// Org Chart Preview Component
// ============================================================================

interface OrgChartPreviewProps {
  nodes: PreviewNode[];
  depth?: number;
}

function OrgChartPreview({ nodes, depth = 0 }: OrgChartPreviewProps) {
  const { t } = useTranslation("components");

  if (nodes.length === 0) return null;

  return (
    <div className={cn("space-y-1", depth > 0 && "ml-4 border-l border-border pl-3")}>
      {nodes.map((node) => (
        <div key={node.agent.key} className="space-y-1">
          <div className="flex items-center gap-2 py-1">
            <div className="h-6 w-6 rounded-full bg-muted flex items-center justify-center">
              <User className="h-3 w-3 text-muted-foreground" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium truncate">{t(`org_templates.agents.${node.agent.key}.name`, node.agent.name)}</div>
              <div className="text-xs text-muted-foreground truncate">
                {node.agent.title ? t(`org_templates.agents.${node.agent.key}.title`, node.agent.title) : roleLabel(node.agent.role)}
              </div>
            </div>
          </div>
          {node.children.length > 0 && (
            <OrgChartPreview nodes={node.children} depth={depth + 1} />
          )}
        </div>
      ))}
    </div>
  );
}

// ============================================================================
// Size Badge Component
// ============================================================================

const sizeConfig: Record<OrgTemplateSize, { label: string; className: string }> = {
  small: { label: "Small", className: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400" },
  medium: { label: "Medium", className: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400" },
  large: { label: "Large", className: "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400" },
};

interface SizeBadgeProps {
  size: OrgTemplateSize;
}

function SizeBadge({ size }: SizeBadgeProps) {
  const config = sizeConfig[size];
  return (
    <span className={cn("px-2 py-0.5 text-xs rounded-full font-medium", config.className)}>
      {config.label}
    </span>
  );
}

// ============================================================================
// Template Icon Component
// ============================================================================

interface TemplateIconProps {
  templateKey: string;
  className?: string;
}

function TemplateIcon({ templateKey, className }: TemplateIconProps) {
  const iconProps = { className: cn("h-5 w-5", className) };

  switch (templateKey) {
    case "solo_founder":
      return <Zap {...iconProps} />;
    case "lean_product_team":
      return <Building2 {...iconProps} />;
    case "engineering_core":
      return <Cpu {...iconProps} />;
    case "research_lab":
      return <FlaskConical {...iconProps} />;
    case "full_startup":
      return <Building2 {...iconProps} />;
    case "ops_automation":
      return <Cpu {...iconProps} />;
    default:
      return <Users {...iconProps} />;
  }
}

// ============================================================================
// Template Preview Card Component
// ============================================================================

interface OrgTemplatePreviewCardProps {
  template: OrgTemplateV2;
  selected?: boolean;
  onClick?: () => void;
  recommendedFor?: CompanyGenreKey | null;
  compact?: boolean;
}

export function OrgTemplatePreviewCard({ template, selected, onClick, recommendedFor, compact }: OrgTemplatePreviewCardProps) {
  const { t } = useTranslation("components");
  const previewTree = useMemo(() => buildPreviewTreeV2(template.agents), [template.agents]);

  const isRecommended = recommendedFor &&
    getSuggestedOrgTemplates(recommendedFor).includes(template.key);

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "w-full flex flex-col items-start gap-3 rounded-lg border p-4 text-left transition-all duration-200 hover:shadow-md hover:-translate-y-0.5",
        selected
          ? "border-primary bg-primary/5 ring-1 ring-primary"
          : "border-border hover:bg-accent/50 hover:border-foreground/20"
      )}
    >
      {/* Header with icon and label */}
      <div className="flex items-start gap-3 w-full">
        <div
          className={cn(
            "flex h-12 w-12 shrink-0 items-center justify-center rounded-lg transition-colors",
            selected ? "bg-primary text-primary-foreground" : "bg-muted"
          )}
        >
          <TemplateIcon templateKey={template.key} className="h-6 w-6" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="font-medium text-base">{t(`org_templates.${template.key}.label`, template.label)}</div>
          <div className="flex items-center gap-2 mt-1">
            <SizeBadge size={template.size} />
            <span className="text-xs text-muted-foreground">
              {template.agents.length} agents
            </span>
          </div>
        </div>
      </div>

      {isRecommended && (
        <div className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-400 text-xs font-medium">
          <Check className="h-3 w-3" />
          해당 도메인에 추천하는 템플릿
        </div>
      )}

      {/* Description */}
      <p className="text-sm text-muted-foreground line-clamp-2">
        {t(`org_templates.${template.key}.description`, template.description)}
      </p>

      {/* Tags */}
      {template.bestForTags.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {template.bestForTags.slice(0, 3).map((tag) => (
            <span
              key={tag}
              className="px-1.5 py-0.5 text-[10px] bg-muted rounded text-muted-foreground"
            >
              {t(`org_templates.tags.${tag}`, tag)}
            </span>
          ))}
          {template.bestForTags.length > 3 && (
            <span className="px-1.5 py-0.5 text-[10px] text-muted-foreground">
              +{template.bestForTags.length - 3}
            </span>
          )}
        </div>
      )}

      {/* Mini org chart preview */}
      {!compact && (
        <div className="w-full pt-2 border-t border-border/50">
          <div className="text-xs text-muted-foreground mb-2">Preview</div>
          <div className="max-h-40 overflow-y-auto">
            <OrgChartPreview nodes={previewTree} />
          </div>
        </div>
      )}
    </button>
  );
}

// ============================================================================
// Full Template Preview Component (for expanded view)
// ============================================================================

interface OrgTemplateFullPreviewProps {
  template: OrgTemplateV2;
}

export function OrgTemplateFullPreview({ template }: OrgTemplateFullPreviewProps) {
  const { t } = useTranslation("components");
  const previewTree = useMemo(() => buildPreviewTreeV2(template.agents), [template.agents]);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-start gap-4">
        <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <TemplateIcon templateKey={template.key} className="h-6 w-6" />
        </div>
        <div className="flex-1">
          <h3 className="text-lg font-semibold">{t(`org_templates.${template.key}.label`, template.label)}</h3>
          <div className="flex items-center gap-2 mt-1">
            <SizeBadge size={template.size} />
            <span className="text-sm text-muted-foreground">
              {template.agents.length} agents
            </span>
          </div>
        </div>
      </div>

      {/* Description */}
      <p className="text-sm text-muted-foreground">
        {t(`org_templates.${template.key}.description`, template.description)}
      </p>

      {/* Best for tags */}
      {template.bestForTags.length > 0 && (
        <div>
          <div className="text-xs font-medium text-muted-foreground mb-2">
            Best for
          </div>
          <div className="flex flex-wrap gap-1.5">
            {template.bestForTags.map((tag) => (
              <span
                key={tag}
                className="px-2 py-1 text-xs bg-primary/10 text-primary rounded-md"
              >
                {t(`org_templates.tags.${tag}`, tag)}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Org chart preview */}
      <div className="border border-border rounded-lg p-4 bg-background">
        <div className="text-sm font-medium mb-3">{t("org_templates.preview", "Org Chart Preview")}</div>
        <OrgChartPreview nodes={previewTree} />
      </div>

      {/* Agent count note */}
      <p className="text-xs text-muted-foreground">
        {t("org_templates.agent_count_note", { count: template.agents.length, defaultValue: `This template will create ${template.agents.length} agent${template.agents.length !== 1 ? "s" : ""}. CEO and Secretary will use the adapter configuration from the previous step.` })}
      </p>
    </div>
  );
}

// ============================================================================
// Helper Functions
// ============================================================================

const roleLabels = AGENT_ROLE_LABELS as Record<string, string>;

function roleLabel(role: string): string {
  return roleLabels[role] ?? role;
}
