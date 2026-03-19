import { useState, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { useDialog } from "../context/DialogContext";
import { useCompany } from "../context/CompanyContext";
import { useToast } from "../context/ToastContext";
import { agentsApi } from "../api/agents";
import { queryKeys } from "../lib/queryKeys";
import { ORG_TEMPLATES, type OrgTemplate, type OrgTemplateAgent } from "@cohalo/shared";
import { AgentAdapterSelector } from "./agents/AgentAdapterSelector";
import { extractModelName, extractProviderIdWithFallback } from "../lib/model-utils";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Building2, Check, ChevronDown, Loader2, Users, User } from "lucide-react";
import { cn } from "@/lib/utils";

// Build a tree structure for preview
interface PreviewNode {
  agent: OrgTemplateAgent;
  children: PreviewNode[];
}

function buildPreviewTree(agents: OrgTemplateAgent[]): PreviewNode[] {
  const agentMap = new Map<string, OrgTemplateAgent>();
  const nodeMap = new Map<string, PreviewNode>();

  // First pass: create all nodes
  for (const agent of agents) {
    agentMap.set(agent.name, agent);
    nodeMap.set(agent.name, { agent, children: [] });
  }

  // Second pass: build tree
  const roots: PreviewNode[] = [];
  for (const agent of agents) {
    const node = nodeMap.get(agent.name)!;
    if (agent.reportsTo) {
      const parent = nodeMap.get(agent.reportsTo);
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

type AdapterType =
  | "claude_local"
  | "codex_local"
  | "opencode_local"
  | "pi_local"
  | "cursor"
  | "process"
  | "http"
  | "openclaw_gateway";

type AdapterModelOption = { id: string; label: string };

interface AdapterModelSelectorProps {
  label: string;
  adapterType: AdapterType;
  value: string;
  onChange: (nextModel: string) => void;
  models?: AdapterModelOption[];
  isLoading: boolean;
  isFetching: boolean;
  hasError: boolean;
  helperText: string;
}

function AdapterModelSelector({
  label,
  adapterType,
  value,
  onChange,
  models,
  isLoading,
  isFetching,
  hasError,
  helperText,
}: AdapterModelSelectorProps) {
  const { t } = useTranslation("components");
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const selectedModel = (models ?? []).find((entry) => entry.id === value);
  const filteredModels = useMemo(() => {
    const query = search.trim().toLowerCase();
    return (models ?? []).filter((entry) => {
      if (!query) return true;
      const provider = extractProviderIdWithFallback(entry.id, "");
      return (
        entry.id.toLowerCase().includes(query) ||
        entry.label.toLowerCase().includes(query) ||
        provider.toLowerCase().includes(query)
      );
    });
  }, [models, search]);

  const groupedModels = useMemo(() => {
    if (adapterType !== "opencode_local") {
      return [
        {
          provider: "models",
          entries: [...filteredModels].sort((a, b) => a.id.localeCompare(b.id)),
        },
      ];
    }
    const groups = new Map<string, Array<{ id: string; label: string }>>();
    for (const entry of filteredModels) {
      const provider = extractProviderIdWithFallback(entry.id);
      const bucket = groups.get(provider) ?? [];
      bucket.push(entry);
      groups.set(provider, bucket);
    }
    return Array.from(groups.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([provider, entries]) => ({
        provider,
        entries: [...entries].sort((a, b) => a.id.localeCompare(b.id)),
      }));
  }, [filteredModels, adapterType]);

  return (
    <div>
      <label className="text-xs text-muted-foreground mb-1 block">{label}</label>
      <Popover
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setSearch("");
        }}
      >
        <PopoverTrigger asChild>
          <button
            type="button"
            className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-sm hover:bg-accent/50 transition-colors w-full justify-between"
          >
            <span className={cn(!value && "text-muted-foreground")}>
              {selectedModel
                ? selectedModel.label
                : value || (adapterType === "opencode_local" ? t("onboarding.model_select_required") : t("onboarding.model_default"))}
            </span>
            <ChevronDown className="h-3 w-3 text-muted-foreground" />
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-1" align="start">
          <input
            className="w-full px-2 py-1.5 text-xs bg-transparent outline-none border-b border-border mb-1 placeholder:text-muted-foreground/50"
            placeholder={t("onboarding.model_search")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            autoFocus
          />
          {adapterType !== "opencode_local" && (
            <button
              className={cn(
                "flex items-center gap-2 w-full px-2 py-1.5 text-sm rounded hover:bg-accent/50",
                !value && "bg-accent"
              )}
              onClick={() => {
                onChange("");
                setOpen(false);
              }}
            >
              {t("onboarding.model_default")}
            </button>
          )}
          <div className="max-h-[240px] overflow-y-auto">
            {groupedModels.map((group) => (
              <div key={group.provider} className="mb-1 last:mb-0">
                {adapterType === "opencode_local" && (
                  <div className="px-2 py-1 text-[10px] uppercase tracking-wide text-muted-foreground">
                    {group.provider} ({group.entries.length})
                  </div>
                )}
                {group.entries.map((m) => (
                  <button
                    key={m.id}
                    className={cn(
                      "flex items-center w-full px-2 py-1.5 text-sm rounded hover:bg-accent/50",
                      m.id === value && "bg-accent"
                    )}
                    onClick={() => {
                      onChange(m.id);
                      setOpen(false);
                    }}
                  >
                    <span className="block w-full text-left truncate" title={m.id}>
                      {adapterType === "opencode_local" ? extractModelName(m.id) : m.label}
                    </span>
                  </button>
                ))}
              </div>
            ))}
          </div>
          {filteredModels.length === 0 && (
            <p className="px-2 py-1.5 text-xs text-muted-foreground">{t("onboarding.model_no_models")}</p>
          )}
        </PopoverContent>
      </Popover>
      {(isLoading || isFetching) && (
        <p className="text-[11px] text-muted-foreground mt-1">{t("onboarding.model_loading")}</p>
      )}
      {hasError && (
        <p className="text-[11px] text-destructive mt-1">
          {t("onboarding.model_error")}
        </p>
      )}
      <p className="text-[11px] text-muted-foreground mt-1">{helperText}</p>
    </div>
  );
}

function OrgChartPreview({ nodes, depth = 0 }: { nodes: PreviewNode[]; depth?: number }) {
  if (nodes.length === 0) return null;

  return (
    <div className={cn("space-y-1", depth > 0 && "ml-4 border-l border-border pl-3")}>
      {nodes.map((node) => (
        <div key={node.agent.name} className="space-y-1">
          <div className="flex items-center gap-2 py-1">
            <div className="h-6 w-6 rounded-full bg-muted flex items-center justify-center">
              <User className="h-3 w-3 text-muted-foreground" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium truncate">{node.agent.name}</div>
              <div className="text-xs text-muted-foreground truncate">
                {node.agent.title ?? node.agent.role}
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

export function OrgTemplateDialog() {
  const { orgTemplateOpen, closeOrgTemplate, openNewAgent } = useDialog();
  const { selectedCompanyId } = useCompany();
  const { pushToast } = useToast();
  const { t } = useTranslation("pages");
  const queryClient = useQueryClient();
  const [selectedTemplate, setSelectedTemplate] = useState<string | null>(null);
  const [dissolveExisting, setDissolveExisting] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Adapter/model selection state
  const [adapterType, setAdapterType] = useState<string>("claude_local");
  const [model, setModel] = useState<string>("");
  const [adapterConfig, setAdapterConfig] = useState<Record<string, unknown>>({});

  // Fetch agents to find CEO's adapter type for default
  const { data: agents } = useQuery({
    queryKey: queryKeys.agents.list(selectedCompanyId!),
    queryFn: () => agentsApi.list(selectedCompanyId!),
    enabled: !!selectedCompanyId && orgTemplateOpen,
  });

  // Fetch adapter models
  const { data: adapterModels, isLoading: isLoadingModels, isFetching: isFetchingModels, isError: hasModelsError } = useQuery({
    queryKey: queryKeys.agents.adapterModels(selectedCompanyId!, adapterType),
    queryFn: () => agentsApi.adapterModels(selectedCompanyId!, adapterType),
    enabled: !!selectedCompanyId && orgTemplateOpen && !!adapterType,
  });

  const ceoAgent = (agents ?? []).find((a) => a.role === "ceo");

  const selectedTemplateData = useMemo(() => {
    if (!selectedTemplate) return null;
    return ORG_TEMPLATES.find((t) => t.key === selectedTemplate);
  }, [selectedTemplate]);

  const previewTree = useMemo(() => {
    if (!selectedTemplateData) return [];
    return buildPreviewTree(selectedTemplateData.agents);
  }, [selectedTemplateData]);

  const getTemplateName = (template: OrgTemplate) => {
    return t(`org_template.templates.${template.key}.name`, template.key);
  };

  const getTemplateDescription = (template: OrgTemplate) => {
    return t(`org_template.templates.${template.key}.description`, "");
  };

  const handleApply = async () => {
    if (!selectedTemplate || !selectedCompanyId) return;

    if (!ceoAgent) {
      pushToast({
        title: t("org_template.no_ceo"),
        tone: "error",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await agentsApi.applyTemplate(selectedCompanyId, {
        templateKey: selectedTemplate,
        adapterType,
        model: model || undefined,
        adapterConfig,
        dissolveExisting,
      });

      if (result.errors.length > 0) {
        pushToast({
          title: t("org_template.partial_success", { count: result.created.length }),
          tone: "warn",
        });
      } else {
        pushToast({
          title: t("org_template.success", { count: result.created.length }),
          tone: "success",
        });
      }

      await queryClient.invalidateQueries({
        queryKey: queryKeys.agents.list(selectedCompanyId),
      });
      await queryClient.invalidateQueries({
        queryKey: queryKeys.org(selectedCompanyId),
      });

      closeOrgTemplate();
      setSelectedTemplate(null);
      setDissolveExisting(false);
      setAdapterType("claude_local");
      setModel("");
      setAdapterConfig({});
    } catch (error) {
      pushToast({
        title: error instanceof Error ? error.message : t("org_template.error"),
        tone: "error",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      setSelectedTemplate(null);
      setDissolveExisting(false);
      setAdapterType("claude_local");
      setModel("");
      setAdapterConfig({});
      closeOrgTemplate();
    }
  };

  const handleAdapterChange = (type: string, config: Record<string, unknown>) => {
    setAdapterType(type);
    setAdapterConfig(config);
    setModel(""); // Reset model when adapter changes
  };

  return (
    <Dialog open={orgTemplateOpen} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Building2 className="h-5 w-5" />
            {t("org_template.title")}
          </DialogTitle>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-4">
          {/* Template list */}
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">
              {t("org_template.description")}
            </p>
            <ScrollArea className="h-80">
              <div className="space-y-2 pr-4">
                {ORG_TEMPLATES.map((template) => (
                  <button
                    key={template.key}
                    className={cn(
                      "w-full flex items-start gap-3 rounded-md border p-3 text-left transition-colors",
                      selectedTemplate === template.key
                        ? "border-primary bg-primary/5"
                        : "border-border hover:bg-accent/50"
                    )}
                    onClick={() => setSelectedTemplate(template.key)}
                  >
                    <div
                      className={cn(
                        "flex h-10 w-10 shrink-0 items-center justify-center rounded-md",
                        selectedTemplate === template.key
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted"
                      )}
                    >
                      {selectedTemplate === template.key ? (
                        <Check className="h-5 w-5" />
                      ) : (
                        <Users className="h-5 w-5" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-medium">{getTemplateName(template)}</div>
                      <div className="text-sm text-muted-foreground">
                        {getTemplateDescription(template)}
                      </div>
                      <div className="mt-1 text-xs text-muted-foreground">
                        {t("org_template.agents_count", { count: template.agents.length })}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </ScrollArea>
          </div>

          {/* Preview panel */}
          <div className="border border-border rounded-lg p-4">
            <div className="text-sm font-medium mb-3">{t("org_template.preview")}</div>
            {selectedTemplateData ? (
              <ScrollArea className="h-72">
                <OrgChartPreview nodes={previewTree} />
              </ScrollArea>
            ) : (
              <div className="h-72 flex items-center justify-center text-muted-foreground text-sm">
                {t("org_template.select_to_preview")}
              </div>
            )}
          </div>
        </div>

        {/* Adapter Selection Section */}
        <div className="space-y-3 pt-4 border-t border-border">
          <AgentAdapterSelector
            adapterType={adapterType}
            adapterConfig={adapterConfig}
            onChange={handleAdapterChange}
          />
          <AdapterModelSelector
            label={t("org_template.model_label")}
            adapterType={adapterType as AdapterType}
            value={model}
            onChange={setModel}
            models={adapterModels}
            isLoading={isLoadingModels}
            isFetching={isFetchingModels}
            hasError={hasModelsError}
            helperText={t("org_template.model_helper")}
          />
        </div>

        {/* Dissolve option */}
        <div className="flex items-center space-x-2 pt-2 border-t border-border">
          <Checkbox
            id="dissolve-existing"
            checked={dissolveExisting}
            onCheckedChange={(checked) => setDissolveExisting(checked === true)}
          />
          <div className="grid gap-1.5 leading-none">
            <Label
              htmlFor="dissolve-existing"
              className="text-sm font-medium cursor-pointer"
            >
              {t("org_template.dissolve_existing")}
            </Label>
            <p className="text-xs text-muted-foreground">
              {t("org_template.dissolve_existing_hint")}
            </p>
          </div>
        </div>

        <div className="flex justify-between gap-2 pt-2">
          <Button
            variant="ghost"
            onClick={() => {
              closeOrgTemplate();
              openNewAgent();
            }}
          >
            {t("org_template.create_single")}
          </Button>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => handleOpenChange(false)}>
              {t("org_template.cancel")}
            </Button>
            <Button
              onClick={handleApply}
              disabled={!selectedTemplate || isSubmitting || !ceoAgent}
            >
              {isSubmitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {t("org_template.apply")}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
