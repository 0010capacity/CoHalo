import { useState, useEffect, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { workflowPacksApi } from "@/api/workflow-packs";
import { useBreadcrumbs } from "@/context/BreadcrumbContext";
import { PageSkeleton } from "@/components/PageSkeleton";
import { EmptyState } from "@/components/EmptyState";
import type { WorkflowPack, WorkflowPackKey } from "@paperclipai/shared";
import { WORKFLOW_PACK_KEYS } from "@paperclipai/shared";
import { Button } from "@/components/ui/button";
import {
  Search,
  Package,
  Zap,
  Clock,
  Coins,
  Tags,
  ChevronRight,
} from "lucide-react";

const packIcons: Record<WorkflowPackKey, string> = {
  development: "💻",
  novel: "📖",
  report: "📊",
  video_preprod: "🎬",
  web_research_report: "🔍",
  roleplay: "🎭",
};

const reasoningLabels: Record<string, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
};

export function WorkflowPacks() {
  const { t } = useTranslation("pages");
  const { setBreadcrumbs } = useBreadcrumbs();
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState("");

  const { data: packs, isLoading } = useQuery({
    queryKey: ["workflow-packs"],
    queryFn: () => workflowPacksApi.list(),
  });

  const initializeMutation = useMutation({
    mutationFn: () => workflowPacksApi.initialize(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["workflow-packs"] });
    },
  });

  useEffect(() => {
    setBreadcrumbs([{ label: t("workflow_packs.title", "Workflow Packs") }]);
  }, [setBreadcrumbs, t]);

  const filteredPacks = useMemo(() => {
    if (!packs) return [];
    if (!searchTerm) return packs;

    const term = searchTerm.toLowerCase();
    return packs.filter(
      (pack) =>
        pack.name.toLowerCase().includes(term) ||
        pack.key.toLowerCase().includes(term) ||
        (pack.description?.toLowerCase().includes(term) ?? false) ||
        pack.routingKeywords.some((kw) => kw.toLowerCase().includes(term))
    );
  }, [packs, searchTerm]);

  // Sort packs by key order
  const sortedPacks = useMemo(() => {
    return [...filteredPacks].sort((a, b) => {
      const aIndex = WORKFLOW_PACK_KEYS.indexOf(a.key as WorkflowPackKey);
      const bIndex = WORKFLOW_PACK_KEYS.indexOf(b.key as WorkflowPackKey);
      if (aIndex === -1 && bIndex === -1) return a.key.localeCompare(b.key);
      if (aIndex === -1) return 1;
      if (bIndex === -1) return -1;
      return aIndex - bIndex;
    });
  }, [filteredPacks]);

  if (isLoading) {
    return <PageSkeleton variant="list" />;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-semibold">{t("workflow_packs.title", "Workflow Packs")}</h1>
        <div className="flex items-center gap-2">
          {packs?.length === 0 && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => initializeMutation.mutate()}
              disabled={initializeMutation.isPending}
            >
              <Zap className="h-3.5 w-3.5 mr-1.5" />
              {t("workflow_packs.initialize", "Initialize Packs")}
            </Button>
          )}
        </div>
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <input
          type="text"
          placeholder={t("workflow_packs.search_placeholder", "Search workflow packs...")}
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full pl-9 pr-3 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
        />
      </div>

      {/* Stats */}
      <div className="flex items-center gap-4 text-sm text-muted-foreground">
        <span>
          {filteredPacks.length} {t("workflow_packs.total_packs", "packs")}
        </span>
        <span>
          {filteredPacks.filter((p) => !p.isBuiltIn).length} {t("workflow_packs.custom_packs", "custom")}
        </span>
      </div>

      {/* Packs list */}
      <div className="grid gap-4">
        {sortedPacks.map((pack) => (
          <PackCard key={pack.id} pack={pack} />
        ))}

        {sortedPacks.length === 0 && (
          <EmptyState
            icon={Package}
            message={t("workflow_packs.no_packs_found", "No workflow packs found")}
          />
        )}
      </div>
    </div>
  );
}

function PackCard({ pack }: { pack: WorkflowPack }) {
  const [expanded, setExpanded] = useState(false);
  const icon = packIcons[pack.key as WorkflowPackKey] ?? "📦";

  return (
    <div className="border border-border rounded-lg overflow-hidden">
      {/* Header */}
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center justify-between px-4 py-3 hover:bg-muted/50 transition-colors"
      >
        <div className="flex items-center gap-3">
          <span className="text-xl">{icon}</span>
          <div className="text-left">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium">{pack.name}</span>
              {!pack.isBuiltIn && (
                <span className="text-[10px] px-1.5 py-0.5 bg-muted rounded text-muted-foreground">
                  Custom
                </span>
              )}
              {!pack.isEnabled && (
                <span className="text-[10px] px-1.5 py-0.5 bg-muted rounded text-muted-foreground">
                  Disabled
                </span>
              )}
            </div>
            <div className="text-xs text-muted-foreground mt-0.5">
              {pack.description ?? `Key: ${pack.key}`}
            </div>
          </div>
        </div>
        <ChevronRight
          className={`h-4 w-4 text-muted-foreground transition-transform ${expanded ? "rotate-90" : ""}`}
        />
      </button>

      {/* Expanded content */}
      {expanded && (
        <div className="px-4 py-3 bg-muted/30 border-t border-border space-y-4">
          {/* Cost Profile */}
          <div className="flex items-start gap-2">
            <Coins className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
            <div className="text-sm">
              <div className="font-medium mb-1">Cost Profile</div>
              <div className="text-xs text-muted-foreground space-y-0.5">
                <div>Max Input Tokens: {pack.costProfile.maxInputTokens.toLocaleString()}</div>
                <div>Max Output Tokens: {pack.costProfile.maxOutputTokens.toLocaleString()}</div>
                <div>Max Rounds: {pack.costProfile.maxRounds}</div>
                {pack.costProfile.defaultReasoning && (
                  <div>
                    Default Reasoning: {reasoningLabels[pack.costProfile.defaultReasoning] ?? pack.costProfile.defaultReasoning}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Input Schema */}
          <div className="flex items-start gap-2">
            <Zap className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
            <div className="text-sm">
              <div className="font-medium mb-1">Input Schema</div>
              <div className="text-xs text-muted-foreground">
                <span className="text-green-600 dark:text-green-400">Required:</span>{" "}
                {pack.inputSchema.required.join(", ") || "None"}
                <br />
                <span className="text-blue-600 dark:text-blue-400">Optional:</span>{" "}
                {pack.inputSchema.optional.join(", ") || "None"}
              </div>
            </div>
          </div>

          {/* Output Template */}
          <div className="flex items-start gap-2">
            <Clock className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
            <div className="text-sm">
              <div className="font-medium mb-1">Output Sections</div>
              <div className="text-xs text-muted-foreground">
                {pack.outputTemplate.sections.join(" → ")}
              </div>
            </div>
          </div>

          {/* Routing Keywords */}
          <div className="flex items-start gap-2">
            <Tags className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
            <div className="text-sm">
              <div className="font-medium mb-1">Routing Keywords</div>
              <div className="flex flex-wrap gap-1 mt-1">
                {pack.routingKeywords.map((kw, i) => (
                  <span
                    key={i}
                    className="text-[10px] px-1.5 py-0.5 bg-muted rounded text-muted-foreground"
                  >
                    {kw}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* QA Rules */}
          <div className="text-sm">
            <div className="font-medium mb-1">QA Rules</div>
            <pre className="text-xs text-muted-foreground bg-muted/50 p-2 rounded overflow-x-auto">
              {JSON.stringify(pack.qaRules, null, 2)}
            </pre>
          </div>

          {/* Prompt Preset */}
          <div className="text-sm">
            <div className="font-medium mb-1">Prompt Preset</div>
            <pre className="text-xs text-muted-foreground bg-muted/50 p-2 rounded overflow-x-auto">
              {JSON.stringify(pack.promptPreset, null, 2)}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
