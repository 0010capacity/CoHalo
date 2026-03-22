import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { agentsApi, type AdapterModel } from "@/api/agents";
import { queryKeys } from "@/lib/queryKeys";
import { InlineEditor } from "./InlineEditor";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { FolderOpen, ChevronDown, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { extractModelName, extractProviderId } from "@/lib/model-utils";
import { useCompany } from "@/context/CompanyContext";
import {
  DraftInput,
  Field,
  help,
} from "./agent-config-primitives";
import { ChoosePathButton } from "./PathInstructionsModal";
import { AGENT_ADAPTER_TYPES, type Agent, type EnvBinding, type AdapterEnvironmentTestResult } from "@/lib/shared";
import { DEFAULT_CODEX_LOCAL_MODEL, DEFAULT_CODEX_LOCAL_BYPASS_APPROVALS_AND_SANDBOX } from "@/lib/adapters/codex-local";
import { DEFAULT_CURSOR_LOCAL_MODEL } from "@/lib/adapters/cursor-local";
import { EnvVarEditor } from "./EnvVarEditor";
import { secretsApi } from "@/api/secrets";
import { OpenCodeLogoIcon } from "./OpenCodeLogoIcon";

interface AgentAdapterFieldsProps {
  agent: Agent;
  companyId?: string;
}

const inputClass = "w-full rounded-md border border-border px-2.5 py-1.5 bg-transparent outline-none text-sm font-mono placeholder:text-muted-foreground/40";

const ENABLED_ADAPTER_TYPES = new Set(["claude_local", "codex_local", "opencode_local", "cursor"]);

const ADAPTER_DISPLAY_LIST: { value: string; label: string; comingSoon: boolean }[] = [
  ...AGENT_ADAPTER_TYPES.map((adapterType) => ({
    value: adapterType,
    label: adapterType,
    comingSoon: !ENABLED_ADAPTER_TYPES.has(adapterType),
  })),
];

const codexThinkingEffortOptions = [
  { id: "", label: "Auto" },
  { id: "minimal", label: "Minimal" },
  { id: "low", label: "Low" },
  { id: "medium", label: "Medium" },
  { id: "high", label: "High" },
] as const;

const openCodeThinkingEffortOptions = [
  { id: "", label: "Auto" },
  { id: "minimal", label: "Minimal" },
  { id: "low", label: "Low" },
  { id: "medium", label: "Medium" },
  { id: "high", label: "High" },
  { id: "max", label: "Max" },
] as const;

const cursorModeOptions = [
  { id: "", label: "Auto" },
  { id: "plan", label: "Plan" },
  { id: "ask", label: "Ask" },
] as const;

const claudeThinkingEffortOptions = [
  { id: "", label: "Auto" },
  { id: "low", label: "Low" },
  { id: "medium", label: "Medium" },
  { id: "high", label: "High" },
] as const;

export function AgentAdapterFields({ agent, companyId }: AgentAdapterFieldsProps) {
  const { t } = useTranslation("pages");
  const queryClient = useQueryClient();
  const { selectedCompanyId } = useCompany();
  const effectiveCompanyId = companyId ?? selectedCompanyId;
  const config = (agent.adapterConfig ?? {}) as Record<string, unknown>;

  const [modelOpen, setModelOpen] = useState(false);
  const [thinkingEffortOpen, setThinkingEffortOpen] = useState(false);

  // Fetch models for this adapter type
  const { data: models = [] } = useQuery({
    queryKey: effectiveCompanyId
      ? queryKeys.agents.adapterModels(effectiveCompanyId, agent.adapterType)
      : ["agents", "none", "adapter-models", agent.adapterType],
    queryFn: () => agentsApi.adapterModels(effectiveCompanyId!, agent.adapterType),
    enabled: Boolean(effectiveCompanyId),
  });

  // Fetch secrets for env var editor
  const { data: availableSecrets = [] } = useQuery({
    queryKey: effectiveCompanyId ? queryKeys.secrets.list(effectiveCompanyId) : ["secrets", "none"],
    queryFn: () => secretsApi.list(effectiveCompanyId!),
    enabled: Boolean(effectiveCompanyId),
  });

  const updateAgent = useMutation({
    mutationFn: (data: Record<string, unknown>) => agentsApi.update(agent.id, data, effectiveCompanyId ?? undefined),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.agents.detail(agent.id) });
      queryClient.invalidateQueries({ queryKey: queryKeys.agents.detail(agent.urlKey) });
      if (effectiveCompanyId) {
        queryClient.invalidateQueries({ queryKey: queryKeys.agents.list(effectiveCompanyId) });
      }
    },
  });

  const testEnvironment = useMutation({
    mutationFn: async () => {
      if (!effectiveCompanyId) throw new Error("No company selected");
      return agentsApi.testEnvironment(effectiveCompanyId, agent.adapterType, {
        adapterConfig: config,
      });
    },
  });

  const isLocal =
    agent.adapterType === "claude_local" ||
    agent.adapterType === "codex_local" ||
    agent.adapterType === "opencode_local" ||
    agent.adapterType === "cursor";

  // Current values
  const currentModelId = String(config.model ?? "");
  const thinkingEffortKey =
    agent.adapterType === "codex_local"
      ? "modelReasoningEffort"
      : agent.adapterType === "cursor"
        ? "mode"
        : agent.adapterType === "opencode_local"
          ? "variant"
          : "effort";
  const thinkingEffortOptions =
    agent.adapterType === "codex_local"
      ? codexThinkingEffortOptions
      : agent.adapterType === "cursor"
        ? cursorModeOptions
        : agent.adapterType === "opencode_local"
          ? openCodeThinkingEffortOptions
          : claudeThinkingEffortOptions;
  const currentThinkingEffort =
    agent.adapterType === "codex_local"
      ? String(config.modelReasoningEffort ?? config.reasoningEffort ?? "")
      : agent.adapterType === "cursor"
        ? String(config.mode ?? "")
        : agent.adapterType === "opencode_local"
          ? String(config.variant ?? "")
          : String(config.effort ?? "");

  const handleUpdateAdapterConfig = (key: string, value: unknown) => {
    updateAgent.mutate({ adapterConfig: { ...config, [key]: value } });
  };

  const handleAdapterTypeChange = (type: string) => {
    const newConfig: Record<string, unknown> = {
      model: type === "codex_local"
        ? DEFAULT_CODEX_LOCAL_MODEL
        : type === "cursor"
          ? DEFAULT_CURSOR_LOCAL_MODEL
          : "",
    };
    if (type === "codex_local") {
      newConfig.dangerouslyBypassApprovalsAndSandbox = DEFAULT_CODEX_LOCAL_BYPASS_APPROVALS_AND_SANDBOX;
    }
    updateAgent.mutate({ adapterType: type, adapterConfig: newConfig });
  };

  return (
    <div className="space-y-4">
      {/* Adapter Type + Test button */}
      <div className="flex items-end gap-2">
        <div className="flex-1 space-y-1">
          <label className="text-xs text-muted-foreground">Adapter type</label>
          <Popover>
            <PopoverTrigger asChild>
              <button className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-sm hover:bg-accent/50 transition-colors w-full justify-between">
                <span className="inline-flex items-center gap-1.5">
                  {agent.adapterType === "opencode_local" && <OpenCodeLogoIcon className="h-3.5 w-3.5" />}
                  <span>{t(`invite.adapter_${agent.adapterType}`) ?? agent.adapterType}</span>
                </span>
                <ChevronDown className="h-3 w-3 text-muted-foreground" />
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-1" align="start">
              {ADAPTER_DISPLAY_LIST.map((item) => (
                <button
                  key={item.value}
                  disabled={item.comingSoon}
                  className={cn(
                    "flex items-center justify-between w-full px-2 py-1.5 text-sm rounded",
                    item.comingSoon
                      ? "opacity-40 cursor-not-allowed"
                      : "hover:bg-accent/50",
                    item.value === agent.adapterType && !item.comingSoon && "bg-accent",
                  )}
                  onClick={() => {
                    if (!item.comingSoon) handleAdapterTypeChange(item.value);
                  }}
                >
                  <span className="inline-flex items-center gap-1.5">
                    {item.value === "opencode_local" && <OpenCodeLogoIcon className="h-3.5 w-3.5" />}
                    <span>{item.label}</span>
                  </span>
                  {item.comingSoon && (
                    <span className="text-[10px] text-muted-foreground">Coming soon</span>
                  )}
                </button>
              ))}
            </PopoverContent>
          </Popover>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-[38px] px-3 text-xs shrink-0"
          onClick={() => testEnvironment.mutate()}
          disabled={testEnvironment.isPending || !effectiveCompanyId}
        >
          {testEnvironment.isPending ? "Testing..." : "Test"}
        </Button>
      </div>

      {/* Test result */}
      {testEnvironment.error && (
        <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {testEnvironment.error instanceof Error
            ? testEnvironment.error.message
            : "Environment test failed"}
        </div>
      )}
      {testEnvironment.data && (
        <AdapterEnvironmentResult result={testEnvironment.data} />
      )}

      {/* Working directory (local adapters only) */}
      {isLocal && (
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">Working directory</label>
          <div className="flex items-center gap-2 rounded-md border border-border px-2.5 py-1.5">
            <FolderOpen className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
            <DraftInput
              value={String(config.cwd ?? "")}
              onCommit={(v) => handleUpdateAdapterConfig("cwd", v || undefined)}
              immediate
              className="w-full bg-transparent outline-none text-sm font-mono placeholder:text-muted-foreground/40"
              placeholder="/path/to/project"
            />
            <ChoosePathButton />
          </div>
        </div>
      )}

      {/* Command (local adapters only) */}
      {isLocal && (
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">Command</label>
          <DraftInput
            value={String(config.command ?? "")}
            onCommit={(v) => handleUpdateAdapterConfig("command", v || undefined)}
            immediate
            className={inputClass}
            placeholder={
              agent.adapterType === "codex_local"
                ? "codex"
                : agent.adapterType === "cursor"
                  ? "agent"
                  : agent.adapterType === "opencode_local"
                    ? "opencode"
                    : "claude"
            }
          />
        </div>
      )}

      {/* Model dropdown */}
      {isLocal && (
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">Model</label>
          <ModelDropdown
            models={models}
            value={currentModelId}
            onChange={(v) => handleUpdateAdapterConfig("model", v || undefined)}
            open={modelOpen}
            onOpenChange={setModelOpen}
            adapterType={agent.adapterType}
          />
        </div>
      )}

      {/* Thinking effort dropdown */}
      {isLocal && (
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">Thinking effort</label>
          <ThinkingEffortDropdown
            value={currentThinkingEffort}
            options={thinkingEffortOptions}
            onChange={(v) => handleUpdateAdapterConfig(thinkingEffortKey, v || undefined)}
            open={thinkingEffortOpen}
            onOpenChange={setThinkingEffortOpen}
          />
        </div>
      )}

      {/* Environment variables */}
      {isLocal && (
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">Environment variables</label>
          <EnvVarEditor
            value={(config.env ?? {}) as Record<string, EnvBinding>}
            secrets={availableSecrets}
            onCreateSecret={async (name, value) => {
              if (!effectiveCompanyId) throw new Error("No company selected");
              const created = await secretsApi.create(effectiveCompanyId, { name, value });
              queryClient.invalidateQueries({ queryKey: queryKeys.secrets.list(effectiveCompanyId) });
              return created;
            }}
            onChange={(env) => handleUpdateAdapterConfig("env", env)}
          />
        </div>
      )}
    </div>
  );
}

function ModelDropdown({
  models,
  value,
  onChange,
  open,
  onOpenChange,
  adapterType,
}: {
  models: AdapterModel[];
  value: string;
  onChange: (id: string) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  adapterType: string;
}) {
  const [modelSearch, setModelSearch] = useState("");
  const selected = models.find((m) => m.id === value);
  const filteredModels = useMemo(() => {
    return models.filter((m) => {
      if (!modelSearch.trim()) return true;
      const q = modelSearch.toLowerCase();
      const provider = extractProviderId(m.id) ?? "";
      return (
        m.id.toLowerCase().includes(q) ||
        m.label.toLowerCase().includes(q) ||
        provider.toLowerCase().includes(q)
      );
    });
  }, [models, modelSearch]);

  const groupByProvider = adapterType === "opencode_local";
  const groupedModels = useMemo(() => {
    if (!groupByProvider) {
      return [
        {
          provider: "models",
          entries: [...filteredModels].sort((a, b) => a.id.localeCompare(b.id)),
        },
      ];
    }
    const map = new Map<string, AdapterModel[]>();
    for (const model of filteredModels) {
      const provider = extractProviderId(model.id) ?? "other";
      const group = map.get(provider) ?? [];
      group.push(model);
      map.set(provider, group);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([provider, entries]) => ({
        provider,
        entries: [...entries].sort((a, b) => a.id.localeCompare(b.id)),
      }));
  }, [filteredModels, groupByProvider]);

  const allowDefault = adapterType !== "opencode_local";
  const required = adapterType === "opencode_local";

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        onOpenChange(nextOpen);
        if (!nextOpen) setModelSearch("");
      }}
    >
      <PopoverTrigger asChild>
        <button className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-sm hover:bg-accent/50 transition-colors w-full justify-between">
          <span className={cn(!value && "text-muted-foreground")}>
            {selected
              ? selected.label
              : value || (allowDefault ? "Default" : required ? "Select model (required)" : "Select model")}
          </span>
          <ChevronDown className="h-3 w-3 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-1" align="start">
        <input
          className="w-full px-2 py-1.5 text-xs bg-transparent outline-none border-b border-border mb-1 placeholder:text-muted-foreground/50"
          placeholder="Search models..."
          value={modelSearch}
          onChange={(e) => setModelSearch(e.target.value)}
          autoFocus
        />
        <div className="max-h-[240px] overflow-y-auto">
          {allowDefault && (
            <button
              className={cn(
                "flex items-center gap-2 w-full px-2 py-1.5 text-sm rounded hover:bg-accent/50",
                !value && "bg-accent",
              )}
              onClick={() => {
                onChange("");
                onOpenChange(false);
              }}
            >
              Default
            </button>
          )}
          {groupedModels.map((group) => (
            <div key={group.provider} className="mb-1 last:mb-0">
              {groupByProvider && (
                <div className="px-2 py-1 text-[10px] uppercase tracking-wide text-muted-foreground">
                  {group.provider} ({group.entries.length})
                </div>
              )}
              {group.entries.map((m) => (
                <button
                  key={m.id}
                  className={cn(
                    "flex items-center w-full px-2 py-1.5 text-sm rounded hover:bg-accent/50",
                    m.id === value && "bg-accent",
                  )}
                  onClick={() => {
                    onChange(m.id);
                    onOpenChange(false);
                  }}
                >
                  <span className="block w-full text-left truncate" title={m.id}>
                    {groupByProvider ? extractModelName(m.id) : m.label}
                  </span>
                </button>
              ))}
            </div>
          ))}
          {filteredModels.length === 0 && (
            <p className="px-2 py-1.5 text-xs text-muted-foreground">No models found.</p>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function ThinkingEffortDropdown({
  value,
  options,
  onChange,
  open,
  onOpenChange,
}: {
  value: string;
  options: ReadonlyArray<{ id: string; label: string }>;
  onChange: (id: string) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const selected = options.find((option) => option.id === value) ?? options[0];

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <button className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-sm hover:bg-accent/50 transition-colors w-full justify-between">
          <span className={cn(!value && "text-muted-foreground")}>{selected?.label ?? "Auto"}</span>
          <ChevronDown className="h-3 w-3 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-1" align="start">
        {options.map((option) => (
          <button
            key={option.id || "auto"}
            className={cn(
              "flex items-center justify-between w-full px-2 py-1.5 text-sm rounded hover:bg-accent/50",
              option.id === value && "bg-accent",
            )}
            onClick={() => {
              onChange(option.id);
              onOpenChange(false);
            }}
          >
            <span>{option.label}</span>
            {option.id ? <span className="text-xs text-muted-foreground font-mono">{option.id}</span> : null}
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
}

function AdapterEnvironmentResult({ result }: { result: AdapterEnvironmentTestResult }) {
  const statusLabel =
    result.status === "pass" ? "Passed" : result.status === "warn" ? "Warnings" : "Failed";
  const statusClass =
    result.status === "pass"
      ? "text-green-700 dark:text-green-300 border-green-300 dark:border-green-500/40 bg-green-50 dark:bg-green-500/10"
      : result.status === "warn"
        ? "text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/10"
        : "text-red-700 dark:text-red-300 border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-500/10";

  return (
    <div className={`rounded-md border px-3 py-2 text-xs ${statusClass}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium">{statusLabel}</span>
        <span className="text-[11px] opacity-80">
          {new Date(result.testedAt).toLocaleTimeString()}
        </span>
      </div>
      <div className="mt-2 space-y-1.5">
        {result.checks.map((check, idx) => (
          <div key={`${check.code}-${idx}`} className="text-[11px] leading-relaxed break-words">
            <span className="font-medium uppercase tracking-wide opacity-80">
              {check.level}
            </span>
            <span className="mx-1 opacity-60">·</span>
            <span>{check.message}</span>
            {check.detail && <span className="block opacity-75 break-all">({check.detail})</span>}
            {check.hint && <span className="block opacity-90 break-words">Hint: {check.hint}</span>}
          </div>
        ))}
      </div>
    </div>
  );
}
