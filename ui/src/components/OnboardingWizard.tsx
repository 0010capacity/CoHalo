import { useEffect, useState, useRef, useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useLocation } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { AdapterEnvironmentTestResult } from "@cohalo/shared";
import { ORG_TEMPLATES_V2, type OrgTemplateV2 } from "@cohalo/shared";
import { useDialog } from "../context/DialogContext";
import { useCompany } from "../context/CompanyContext";
import { companiesApi } from "../api/companies";
import { goalsApi } from "../api/goals";
import { agentsApi } from "../api/agents";
import { issuesApi } from "../api/issues";
import { queryKeys } from "../lib/queryKeys";
import {
  companyTemplateConfigs,
  getCompanyTemplateConfigByKey,
  getTemplateLabel,
  getTemplateDescription,
  getTemplateAgentName,
  getTemplateStartupGoal,
  getTemplateFirstTaskTitle,
  getTemplateFirstTaskDescription,
  getHiringOrderPrefix,
  getSeedScopeNote,
  type CompanyTemplateKey,
} from "../lib/company-templates";
import { Dialog, DialogPortal } from "@/components/ui/dialog";
import {
  Popover,
  PopoverContent,
  PopoverTrigger
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { cn } from "../lib/utils";
import { extractModelName, extractProviderIdWithFallback } from "../lib/model-utils";
import { getUIAdapter } from "../adapters";
import { CompanyGenreSelector } from "./CompanyGenreSelector";
import { getGenreGoalTemplate, getSuggestedTemplates, type CompanyGenreKey } from "../lib/company-genres";
import { defaultCreateValues } from "./agent-config-defaults";
import {
  DEFAULT_CODEX_LOCAL_BYPASS_APPROVALS_AND_SANDBOX,
  DEFAULT_CODEX_LOCAL_MODEL
} from "@cohalo/adapter-codex-local";
import { DEFAULT_CURSOR_LOCAL_MODEL } from "@cohalo/adapter-cursor-local";
import { OrgTemplatePreviewCard } from "./OrgTemplatePreview";
import { ChoosePathButton } from "./PathInstructionsModal";
import { HintIcon } from "./agent-config-primitives";
import { OpenCodeLogoIcon } from "./OpenCodeLogoIcon";
import {
  Building2,
  Bot,
  Code,
  ListTodo,
  Rocket,
  ArrowLeft,
  ArrowRight,
  Terminal,
  Sparkles,
  MousePointer2,
  Check,
  Loader2,
  FolderOpen,
  ChevronDown,
  X,
  MessageCircle,
  Users
} from "lucide-react";

type Step = 0 | 1 | 1.5 | 2 | 2.5 | 3 | 4;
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
                : value || (adapterType === "opencode_local" ? "Select model (required)" : "Default")}
            </span>
            <ChevronDown className="h-3 w-3 text-muted-foreground" />
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-1" align="start">
          <input
            className="w-full px-2 py-1.5 text-xs bg-transparent outline-none border-b border-border mb-1 placeholder:text-muted-foreground/50"
            placeholder="Search models..."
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
              Default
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
            <p className="px-2 py-1.5 text-xs text-muted-foreground">No models discovered.</p>
          )}
        </PopoverContent>
      </Popover>
      {(isLoading || isFetching) && (
        <p className="text-[11px] text-muted-foreground mt-1">Loading model catalog...</p>
      )}
      {hasError && (
        <p className="text-[11px] text-destructive mt-1">
          Failed to load model catalog. You can continue with default model.
        </p>
      )}
      <p className="text-[11px] text-muted-foreground mt-1">{helperText}</p>
    </div>
  );
}

export function OnboardingWizard() {
  const { t } = useTranslation(["components", "company_templates"]);
  const { i18n } = useTranslation();
  const { onboardingOpen, onboardingOptions, closeOnboarding } = useDialog();
  const { selectedCompanyId, companies, setSelectedCompanyId } = useCompany();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const initialStep = onboardingOptions.initialStep ?? 0;
  const existingCompanyId = onboardingOptions.companyId;

  const [step, setStep] = useState<Step>(initialStep);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Step 1
  const [companyName, setCompanyName] = useState("");
  const [companyGoal, setCompanyGoal] = useState("");
  const [selectedGenre, setSelectedGenre] = useState<CompanyGenreKey | null>(null);
  const [isGoalManuallyEdited, setIsGoalManuallyEdited] = useState(false);
  const [companyTemplate, setCompanyTemplate] = useState<CompanyTemplateKey>("balanced_startup");
  const [companyWorkspacePath, setCompanyWorkspacePath] = useState("");

  // Step 1.5 - Org Template Selection
  const [orgTemplateKey, setOrgTemplateKey] = useState<string | null>(null);

  // Step 2
  const [agentName, setAgentName] = useState("CEO");
  const [adapterType, setAdapterType] = useState<AdapterType>("claude_local");
  const [cwd, setCwd] = useState("");
  const [model, setModel] = useState("");
  const [command, setCommand] = useState("");
  const [args, setArgs] = useState("");
  const [url, setUrl] = useState("");
  const [adapterEnvResult, setAdapterEnvResult] =
    useState<AdapterEnvironmentTestResult | null>(null);
  const [adapterEnvError, setAdapterEnvError] = useState<string | null>(null);
  const [adapterEnvLoading, setAdapterEnvLoading] = useState(false);
  const [forceUnsetAnthropicApiKey, setForceUnsetAnthropicApiKey] =
    useState(false);
  const [unsetAnthropicLoading, setUnsetAnthropicLoading] = useState(false);

  // Step 2.5 - Secretary
  const [secretaryName, setSecretaryName] = useState("비서");
  const [secretaryAdapterType, setSecretaryAdapterType] = useState<AdapterType>("claude_local");
  const [secretaryModel, setSecretaryModel] = useState("");
  const [secretaryAdapterEnvResult, setSecretaryAdapterEnvResult] =
    useState<AdapterEnvironmentTestResult | null>(null);

  // Step 3
  const [taskTitle, setTaskTitle] = useState(() => getTemplateFirstTaskTitle(t, "balanced_startup"));
  const [taskDescription, setTaskDescription] = useState(
    () => getTemplateFirstTaskDescription(t, "balanced_startup")
  );

  // Step 0 - Language selection
  const [selectedLanguage, setSelectedLanguage] = useState<"en" | "ko">(() => {
    const saved = localStorage.getItem("cohalo.language");
    if (saved === "en" || saved === "ko") return saved;
    // Default to browser language or English
    const browserLang = navigator.language.split("-")[0];
    return browserLang === "ko" ? "ko" : "en";
  });


  // Auto-grow textarea for task description
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const autoResizeTextarea = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = el.scrollHeight + "px";
  }, []);

  // Created entity IDs — pre-populate from existing company when skipping step 1
  const [createdCompanyId, setCreatedCompanyId] = useState<string | null>(
    existingCompanyId ?? null
  );
  const [createdCompanyPrefix, setCreatedCompanyPrefix] = useState<
    string | null
  >(null);
  const [createdAgentId, setCreatedAgentId] = useState<string | null>(null);
  const [createdSecretaryId, setCreatedSecretaryId] = useState<string | null>(null);
  const [createdIssueRef, setCreatedIssueRef] = useState<string | null>(null);

  const selectedTemplateConfig = useMemo(() => getCompanyTemplateConfigByKey(companyTemplate), [companyTemplate]);

  // Sync step and company when onboarding opens with options.
  // Keep this independent from company-list refreshes so Step 1 completion
  // doesn't get reset after creating a company.
  useEffect(() => {
    if (!onboardingOpen) return;
    const cId = onboardingOptions.companyId ?? null;
    // If initialStep is explicitly set, use it; otherwise start from step 0 (language selection)
    // or step 1 if language is already saved
    const savedLang = localStorage.getItem("cohalo.language");
    const defaultStep = (savedLang === "en" || savedLang === "ko") ? 1 : 0;
    setStep(onboardingOptions.initialStep ?? defaultStep);
    setCreatedCompanyId(cId);
    setCreatedCompanyPrefix(null);
  }, [
    onboardingOpen,
    onboardingOptions.companyId,
    onboardingOptions.initialStep
  ]);

  // Handle browser back button - close modal instead of navigating away
  useEffect(() => {
    if (!onboardingOpen) return;

    // Push a history entry when modal opens
    window.history.pushState({ onboardingModal: true }, "");

    const handlePopState = (e: PopStateEvent) => {
      // If we're in the onboarding modal, close it instead of navigating back
      if (onboardingOpen) {
        e.preventDefault();
        handleClose();
      }
    };

    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, [onboardingOpen]);

  // Backfill issue prefix for an existing company once companies are loaded.
  useEffect(() => {
    if (!onboardingOpen || !createdCompanyId || createdCompanyPrefix) return;
    const company = companies.find((c) => c.id === createdCompanyId);
    if (company) setCreatedCompanyPrefix(company.issuePrefix);
  }, [onboardingOpen, createdCompanyId, createdCompanyPrefix, companies]);

  // Resize textarea when step 3 is shown or description changes
  useEffect(() => {
    if (step === 3) autoResizeTextarea();
  }, [step, taskDescription, autoResizeTextarea]);

  useEffect(() => {
    if (!onboardingOpen || step !== 1) return;
    if (!companyGoal.trim()) setCompanyGoal(getTemplateStartupGoal(t, companyTemplate));
    if (!agentName.trim() || agentName === "CEO") {
      setAgentName(getTemplateAgentName(t, companyTemplate, "ceo"));
    }
    if (!secretaryName.trim() || secretaryName === "비서") {
      setSecretaryName(getTemplateAgentName(t, companyTemplate, "secretary"));
    }
    if (!taskTitle.trim() || taskTitle === "Create your CEO HEARTBEAT.md") {
      setTaskTitle(getTemplateFirstTaskTitle(t, companyTemplate));
    }
    if (!taskDescription.trim()) {
      setTaskDescription(getTemplateFirstTaskDescription(t, companyTemplate));
    }
  }, [
    onboardingOpen,
    step,
    t,
    companyTemplate,
    companyGoal,
    agentName,
    secretaryName,
    taskTitle,
    taskDescription,
  ]);

  const handleGenreChange = useCallback((genreKey: CompanyGenreKey | null) => {
    setSelectedGenre(genreKey);
    if (!genreKey) {
      setCompanyGoal("");
      setIsGoalManuallyEdited(false);
      return;
    }
    
    const goalTemplate = getGenreGoalTemplate(t, genreKey, {
      companyName: companyName || "our company"
    });
    setCompanyGoal(goalTemplate);
    setIsGoalManuallyEdited(false);
    
    const suggestedTemplates = getSuggestedTemplates(genreKey);
    if (suggestedTemplates.length > 0 && companyTemplate === "balanced_startup") {
      setCompanyTemplate(suggestedTemplates[0]);
    }
  }, [t, companyName, companyTemplate]);

  const handleGoalChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setCompanyGoal(e.target.value);
    setIsGoalManuallyEdited(true);
  };

  const handleResetToSuggestion = () => {
    if (selectedGenre) {
      handleGenreChange(selectedGenre);
    }
  };

  const {
    data: adapterModels,
    error: adapterModelsError,
    isLoading: adapterModelsLoading,
    isFetching: adapterModelsFetching,
  } = useQuery({
    queryKey:
      createdCompanyId
        ? queryKeys.agents.adapterModels(createdCompanyId, adapterType)
        : ["agents", "none", "adapter-models", adapterType],
    queryFn: () => agentsApi.adapterModels(createdCompanyId!, adapterType),
    enabled: Boolean(createdCompanyId) && onboardingOpen && step === 2
  });
  const {
    data: secretaryAdapterModels,
    error: secretaryAdapterModelsError,
    isLoading: secretaryAdapterModelsLoading,
    isFetching: secretaryAdapterModelsFetching,
  } = useQuery({
    queryKey:
      createdCompanyId
        ? queryKeys.agents.adapterModels(createdCompanyId, secretaryAdapterType)
        : ["agents", "none", "adapter-models", secretaryAdapterType],
    queryFn: () => agentsApi.adapterModels(createdCompanyId!, secretaryAdapterType),
    enabled: Boolean(createdCompanyId) && onboardingOpen && step === 2.5,
  });
  const isLocalAdapter =
    adapterType === "claude_local" || adapterType === "codex_local" || adapterType === "opencode_local" || adapterType === "cursor";
  const effectiveAdapterCommand =
    command.trim() ||
    (adapterType === "codex_local"
      ? "codex"
      : adapterType === "cursor"
        ? "agent"
        : adapterType === "opencode_local"
          ? "opencode"
          : "claude");

  useEffect(() => {
    if (step !== 2) return;
    setAdapterEnvResult(null);
    setAdapterEnvError(null);
  }, [step, adapterType, cwd, model, command, args, url]);

  const hasAnthropicApiKeyOverrideCheck =
    adapterEnvResult?.checks.some(
      (check) =>
        check.code === "claude_anthropic_api_key_overrides_subscription"
    ) ?? false;
  const shouldSuggestUnsetAnthropicApiKey =
    adapterType === "claude_local" &&
    adapterEnvResult?.status === "fail" &&
    hasAnthropicApiKeyOverrideCheck;

  function reset() {
    setStep(0);
    setLoading(false);
    setError(null);
    setCompanyName("");
    setCompanyGoal("");
    setSelectedGenre(null);
    setIsGoalManuallyEdited(false);
    setCompanyTemplate("balanced_startup");
    setAgentName("CEO");
    setAdapterType("claude_local");
    setCwd("");
    setModel("");
    setCommand("");
    setArgs("");
    setUrl("");
    setAdapterEnvResult(null);
    setAdapterEnvError(null);
    setAdapterEnvLoading(false);
    setForceUnsetAnthropicApiKey(false);
    setUnsetAnthropicLoading(false);
    setSecretaryName(getTemplateAgentName(t, "balanced_startup", "secretary"));
    setSecretaryAdapterType("claude_local");
    setSecretaryModel("");
    setSecretaryAdapterEnvResult(null);
    setTaskTitle(getTemplateFirstTaskTitle(t, "balanced_startup"));
    setTaskDescription(getTemplateFirstTaskDescription(t, "balanced_startup"));
    setCreatedCompanyId(null);
    setCreatedCompanyPrefix(null);
    setCreatedAgentId(null);
    setCreatedSecretaryId(null);
    setCreatedIssueRef(null);
    // Reset language to browser default
    const browserLang = navigator.language.split("-")[0];
    setSelectedLanguage(browserLang === "ko" ? "ko" : "en");
  }

  function handleClose() {
    reset();
    closeOnboarding();
  }

  function buildAdapterConfig(): Record<string, unknown> {
    const adapter = getUIAdapter(adapterType);
    const config = adapter.buildAdapterConfig({
      ...defaultCreateValues,
      adapterType,
      cwd,
      model:
        adapterType === "codex_local"
          ? model || DEFAULT_CODEX_LOCAL_MODEL
          : adapterType === "cursor"
            ? model || DEFAULT_CURSOR_LOCAL_MODEL
          : model,
      command,
      args,
      url,
      dangerouslySkipPermissions: adapterType === "claude_local",
      dangerouslyBypassSandbox:
        adapterType === "codex_local"
          ? DEFAULT_CODEX_LOCAL_BYPASS_APPROVALS_AND_SANDBOX
          : defaultCreateValues.dangerouslyBypassSandbox
    });
    if (adapterType === "claude_local" && forceUnsetAnthropicApiKey) {
      const env =
        typeof config.env === "object" &&
        config.env !== null &&
        !Array.isArray(config.env)
          ? { ...(config.env as Record<string, unknown>) }
          : {};
      env.ANTHROPIC_API_KEY = { type: "plain", value: "" };
      config.env = env;
    }
    return config;
  }

  function buildSecretaryAdapterConfig(): Record<string, unknown> {
    const adapter = getUIAdapter(secretaryAdapterType);
    const config = adapter.buildAdapterConfig({
      ...defaultCreateValues,
      adapterType: secretaryAdapterType,
      cwd: cwd ?? "",
      model: secretaryModel ?? "",
      command: command ?? "",
      args: args ?? "",
      url: url ?? "",
      dangerouslySkipPermissions: secretaryAdapterType === "claude_local",
      dangerouslyBypassSandbox:
        secretaryAdapterType === "codex_local"
          ? DEFAULT_CODEX_LOCAL_BYPASS_APPROVALS_AND_SANDBOX
          : defaultCreateValues.dangerouslyBypassSandbox
    });
    return config;
  }

  async function runAdapterEnvironmentTest(
    adapterConfigOverride?: Record<string, unknown>
  ): Promise<AdapterEnvironmentTestResult | null> {
    if (!createdCompanyId) {
      setAdapterEnvError(
        "Create or select a company before testing adapter environment."
      );
      return null;
    }
    setAdapterEnvLoading(true);
    setAdapterEnvError(null);
    try {
      const result = await agentsApi.testEnvironment(
        createdCompanyId,
        adapterType,
        {
          adapterConfig: adapterConfigOverride ?? buildAdapterConfig()
        }
      );
      setAdapterEnvResult(result);
      return result;
    } catch (err) {
      setAdapterEnvError(
        err instanceof Error ? err.message : "Adapter environment test failed"
      );
      return null;
    } finally {
      setAdapterEnvLoading(false);
    }
  }

  async function handleStep0Next() {
    if (!selectedLanguage) return;
    await i18n.changeLanguage(selectedLanguage);
    setStep(1);
  }

  async function handleStep1Next() {
    if (!companyWorkspacePath.trim()) {
      setError(t("wizard.workspace_path_required", "작업 공간 경로를 필수로 지정해야 합니다."));
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const company = await companiesApi.create({
        name: companyName.trim(),
        description: `Template: ${getTemplateLabel(t, companyTemplate)}`,
        templateKey: companyTemplate,
        workspacePath: companyWorkspacePath.trim() || null,
      });
      setCreatedCompanyId(company.company.id);
      setCreatedCompanyPrefix(company.company.issuePrefix);
      setSelectedCompanyId(company.company.id);
      queryClient.invalidateQueries({ queryKey: queryKeys.companies.all });

      if (companyGoal.trim()) {
        await goalsApi.create(company.company.id, {
          title: companyGoal.trim(),
          level: "company",
          status: "active"
        });
        queryClient.invalidateQueries({
          queryKey: queryKeys.goals.list(company.company.id)
        });
      }

      setStep(1.5);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create company");
    } finally {
      setLoading(false);
    }
  }

  async function handleStep1_5Next() {
    // User can skip org template selection (orgTemplateKey can be null)
    setStep(2);
  }

  async function handleStep2Next() {
    if (!createdCompanyId) return;
    setLoading(true);
    setError(null);
    try {
      if (adapterType === "opencode_local") {
        const selectedModelId = model.trim();
        if (!selectedModelId) {
          setError("OpenCode requires an explicit model in provider/model format.");
          return;
        }
        if (adapterModelsError) {
          setError(
            adapterModelsError instanceof Error
              ? adapterModelsError.message
              : "Failed to load OpenCode models.",
          );
          return;
        }
        if (adapterModelsLoading || adapterModelsFetching) {
          setError("OpenCode models are still loading. Please wait and try again.");
          return;
        }
        const discoveredModels = adapterModels ?? [];
        if (!discoveredModels.some((entry) => entry.id === selectedModelId)) {
          setError(
            discoveredModels.length === 0
              ? "No OpenCode models discovered. Run `opencode models` and authenticate providers."
              : `Configured OpenCode model is unavailable: ${selectedModelId}`,
          );
          return;
        }
      }

      if (isLocalAdapter) {
        const result = adapterEnvResult ?? (await runAdapterEnvironmentTest());
        if (!result) return;
      }

      const agent = await agentsApi.create(createdCompanyId, {
        name: agentName.trim(),
        role: "ceo",
        adapterType,
        adapterConfig: buildAdapterConfig(),
        runtimeConfig: {
          heartbeat: {
            enabled: true,
            intervalSec: 3600,
            wakeOnDemand: true,
            cooldownSec: 10,
            maxConcurrentRuns: 1
          }
        }
      });
      setCreatedAgentId(agent.id);
      queryClient.invalidateQueries({
        queryKey: queryKeys.agents.list(createdCompanyId)
      });
      setStep(2.5);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create agent");
    } finally {
      setLoading(false);
    }
  }

  async function handleStep2_5Next() {
    if (!createdCompanyId) return;
    setLoading(true);
    setError(null);
    try {
      // 비서 에이전트 생성
      const secretary = await agentsApi.create(createdCompanyId, {
        name: secretaryName.trim() || "비서",
        role: "secretary",
        adapterType: secretaryAdapterType,
        adapterConfig: buildSecretaryAdapterConfig(),
        runtimeConfig: {
          heartbeat: {
            enabled: true,
            intervalSec: 3600,
            wakeOnDemand: true,
            cooldownSec: 10,
            maxConcurrentRuns: 1
          }
        }
      });
      setCreatedSecretaryId(secretary.id);
      queryClient.invalidateQueries({
        queryKey: queryKeys.agents.list(createdCompanyId)
      });

      // Apply org template if selected (V2 templates)
      if (orgTemplateKey) {
        try {
          const result = await agentsApi.applyTemplate(createdCompanyId, {
            templateKey: orgTemplateKey,
            adapterType,
            model: model || undefined,
            adapterConfig: buildAdapterConfig(),
            dissolveExisting: false,
          });

          // Log any errors but don't fail the whole onboarding
          if (result.errors.length > 0) {
            console.warn("Some agents from org template failed to create:", result.errors);
          }

          queryClient.invalidateQueries({
            queryKey: queryKeys.agents.list(createdCompanyId)
          });
          queryClient.invalidateQueries({
            queryKey: queryKeys.org(createdCompanyId)
          });
        } catch (templateError) {
          // Don't fail the whole onboarding if template application fails
          console.error("Failed to apply org template:", templateError);
        }
      }

      setStep(3);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create secretary agent");
    } finally {
      setLoading(false);
    }
  }

  async function handleUnsetAnthropicApiKey() {
    if (!createdCompanyId || unsetAnthropicLoading) return;
    setUnsetAnthropicLoading(true);
    setError(null);
    setAdapterEnvError(null);
    setForceUnsetAnthropicApiKey(true);

    const configWithUnset = (() => {
      const config = buildAdapterConfig();
      const env =
        typeof config.env === "object" &&
        config.env !== null &&
        !Array.isArray(config.env)
          ? { ...(config.env as Record<string, unknown>) }
          : {};
      env.ANTHROPIC_API_KEY = { type: "plain", value: "" };
      config.env = env;
      return config;
    })();

    try {
      if (createdAgentId) {
        await agentsApi.update(
          createdAgentId,
          { adapterConfig: configWithUnset },
          createdCompanyId
        );
        queryClient.invalidateQueries({
          queryKey: queryKeys.agents.list(createdCompanyId)
        });
      }

      const result = await runAdapterEnvironmentTest(configWithUnset);
      if (result?.status === "fail") {
        setError(
          "Retried with ANTHROPIC_API_KEY unset in adapter config, but the environment test is still failing."
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to unset ANTHROPIC_API_KEY and retry."
      );
    } finally {
      setUnsetAnthropicLoading(false);
    }
  }

  async function handleStep3Next() {
    if (!createdCompanyId || !createdAgentId) return;
    setLoading(true);
    setError(null);
    try {
      const issue = await issuesApi.create(createdCompanyId, {
        title: taskTitle.trim(),
        ...(taskDescription.trim()
          ? { description: taskDescription.trim() }
          : {}),
        assigneeAgentId:
          getCompanyTemplateConfigByKey(companyTemplate).firstTask.assigneeRole === "secretary" && createdSecretaryId
            ? createdSecretaryId
            : createdAgentId,
        status: "todo"
      });
      setCreatedIssueRef(issue.identifier ?? issue.id);
      queryClient.invalidateQueries({
        queryKey: queryKeys.issues.list(createdCompanyId)
      });
      setStep(4);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create task");
    } finally {
      setLoading(false);
    }
  }

  async function handleLaunch() {
    if (!createdAgentId) return;
    setLoading(true);
    setError(null);
    setLoading(false);
    reset();
    closeOnboarding();
    if (createdCompanyPrefix) {
      navigate(`/${createdCompanyPrefix}/dashboard`);
      return;
    }
    navigate("/dashboard");
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      if (step === 0 && selectedLanguage) handleStep0Next();
      else if (step === 1 && companyName.trim() && companyWorkspacePath.trim()) handleStep1Next();
      else if (step === 2 && agentName.trim()) handleStep2Next();
      else if (step === 3 && taskTitle.trim()) handleStep3Next();
      else if (step === 4) handleLaunch();
    }
  }

  if (!onboardingOpen) return null;

  return (
    <Dialog
      open={onboardingOpen}
      onOpenChange={(open) => {
        if (!open) handleClose();
      }}
    >
      <DialogPortal>
        {/* Simple dark overlay */}
        <div className="fixed inset-0 z-50 bg-background/95" />
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onKeyDown={handleKeyDown}>
          {/* Modal Container */}
          <div className="relative w-full max-w-xl bg-card border border-border rounded-lg shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
            {/* Close button */}
            <button
              onClick={handleClose}
              className="absolute top-4 right-4 z-10 rounded-sm p-1.5 text-muted-foreground/60 hover:text-foreground transition-colors"
            >
              <X className="h-5 w-5" />
              <span className="sr-only">{t("wizard.close")}</span>
            </button>

            {/* Header with progress */}
            {step !== 0 && (
              <div className="pl-6 pr-12 py-4 border-b border-border shrink-0">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-primary" />
                    <span className="text-sm font-medium">{t("wizard.get_started")}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4].map((s) => (
                      <div
                        key={s}
                        className={cn(
                          "h-1.5 w-6 rounded-full transition-colors",
                          s < Math.ceil(step)
                            ? "bg-primary"
                            : s === Math.ceil(step)
                              ? "bg-primary/50"
                              : "bg-muted"
                        )}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Content */}
            <div className="px-6 py-5 overflow-y-auto flex-1">
              {/* Step 0 - Language Selection */}
              {step === 0 && (
                <div className="flex flex-col items-center justify-center min-h-[300px]">
                  <div className="text-center space-y-3 mb-8">
                    <h2 className="text-2xl font-semibold">{t("wizard.welcome_title")}</h2>
                    <p className="text-sm text-muted-foreground">{t("wizard.welcome_subtitle")}</p>
                  </div>
                  <div className="w-full max-w-[200px]">
                    <label className="text-xs text-muted-foreground mb-1.5 block text-center">
                      {t("wizard.language")}
                    </label>
                    <select
                      className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-ring text-center"
                      value={selectedLanguage}
                      onChange={(e) => setSelectedLanguage(e.target.value as "en" | "ko")}
                    >
                      <option value="en">{t("wizard.language_en")}</option>
                      <option value="ko">{t("wizard.language_ko")}</option>
                    </select>
                  </div>
                </div>
              )}

              {/* Step 1 - Company */}
              {step === 1 && (
                <div className="space-y-4">
                  <div className="flex items-center gap-2.5 mb-2">
                    <div className="bg-muted/50 p-1.5 rounded">
                      <Building2 className="h-4 w-4 text-muted-foreground" />
                    </div>
                    <div>
                      <h3 className="text-sm font-medium">{t("wizard.company_title")}</h3>
                      <p className="text-xs text-muted-foreground">
                        {t("wizard.company_desc")}
                      </p>
                    </div>
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">
                      {t("wizard.company_name")}
                    </label>
                    <input
                      className="w-full rounded-md border border-border bg-transparent px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-ring placeholder:text-muted-foreground/50"
                      placeholder={t("wizard.company_name_placeholder")}
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      autoFocus
                    />
                  </div>

                  <div>
                    <label className="text-xs text-muted-foreground mb-2 block">
                      회사 도메인 (선택)
                    </label>
                    <CompanyGenreSelector 
                      value={selectedGenre} 
                      onChange={handleGenreChange}
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs text-muted-foreground">
                        {t("wizard.company_goal")}
                      </label>
                      {isGoalManuallyEdited && selectedGenre && (
                        <button
                          type="button"
                          onClick={handleResetToSuggestion}
                          className="text-[10px] text-primary hover:underline"
                        >
                          추천 목표로 되돌리기
                        </button>
                      )}
                    </div>
                    <textarea
                      className="w-full rounded-md border border-border bg-transparent px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-ring placeholder:text-muted-foreground/50 resize-none min-h-[60px]"
                      placeholder={t("wizard.company_goal_placeholder")}
                      value={companyGoal}
                      onChange={handleGoalChange}
                    />
                    {selectedGenre && !isGoalManuallyEdited && (
                      <p className="text-[11px] text-muted-foreground mt-1">
                        ✨ 장르에 맞춰 목표가 자동 생성되었습니다. 필요에 따라 수정하세요.
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">
                      <span className="text-destructive mr-1">*</span>{t("wizard.workspace_path")}
                    </label>
                    <div className="flex gap-2">
                      <input
                        className="flex-1 rounded-md border border-border bg-transparent px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-ring placeholder:text-muted-foreground/50"
                        placeholder={t("wizard.workspace_path_placeholder")}
                        value={companyWorkspacePath}
                        onChange={(e) => setCompanyWorkspacePath(e.target.value)}
                      />
                      <ChoosePathButton />
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-1">
                      {t("wizard.workspace_path_desc")}
                    </p>
                  </div>
                </div>
              )}

              {/* Step 1.5 - Org Template Selection */}
              {step === 1.5 && (
                <div className="space-y-5">
                  <div className="flex items-center gap-3 mb-1">
                    <div className="bg-muted/50 p-2">
                      <Users className="h-5 w-5 text-muted-foreground" />
                    </div>
                    <div>
                      <h3 className="font-medium">{t("wizard.org_template_title")}</h3>
                      <p className="text-xs text-muted-foreground">
                        {t("wizard.org_template_desc")}
                      </p>
                    </div>
                  </div>

                  {/* Skip option */}
                  <p className="text-xs text-muted-foreground">
                    {t("wizard.org_template_optional")}
                  </p>

                  {/* Template grid */}
                  <div className="grid grid-cols-1 gap-3 max-h-[400px] overflow-y-auto pr-2">
                    {ORG_TEMPLATES_V2.map((template) => (
                      <OrgTemplatePreviewCard
                        key={template.key}
                        template={template}
                        selected={orgTemplateKey === template.key}
                        recommendedFor={selectedGenre}
                        onClick={() => {
                          setOrgTemplateKey(orgTemplateKey === template.key ? null : template.key);
                        }}
                      />
                    ))}
                  </div>

                  {/* Selected template info */}
                  {orgTemplateKey && (
                    <div className="text-xs text-muted-foreground bg-muted/30 rounded-md p-2">
                      {t("wizard.org_template_selected_hint")}
                    </div>
                  )}
                </div>
              )}

              {step === 2 && (
                <div className="space-y-5">
                  <div className="flex items-center gap-3 mb-1">
                    <div className="bg-muted/50 p-2">
                      <Bot className="h-5 w-5 text-muted-foreground" />
                    </div>
                    <div>
                      <h3 className="font-medium">{t("wizard.agent_title")}</h3>
                      <p className="text-xs text-muted-foreground">
                        {t("wizard.agent_desc")}
                      </p>
                    </div>
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">
                      {t("wizard.agent_name")}
                    </label>
                    <input
                      className="w-full rounded-md border border-border bg-transparent px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-ring placeholder:text-muted-foreground/50"
                      placeholder="CEO"
                      value={agentName}
                      onChange={(e) => setAgentName(e.target.value)}
                      autoFocus
                    />
                  </div>

                  {/* Adapter type radio cards */}
                  <div>
                    <label className="text-xs text-muted-foreground mb-2 block">
                      {t("wizard.adapter_type")}
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        {
                          value: "claude_local" as const,
                          label: "Claude Code",
                          icon: Sparkles,
                          desc: t("wizard.adapter_claude_desc"),
                          recommended: true
                        },
                        {
                          value: "codex_local" as const,
                          label: "Codex",
                          icon: Code,
                          desc: t("wizard.adapter_codex_desc"),
                          recommended: true
                        },
                        {
                          value: "opencode_local" as const,
                          label: "OpenCode",
                          icon: OpenCodeLogoIcon,
                          desc: t("wizard.adapter_opencode_desc")
                        },
                        {
                          value: "pi_local" as const,
                          label: "Pi",
                          icon: Terminal,
                          desc: t("wizard.adapter_pi_desc")
                        },
                        {
                          value: "openclaw_gateway" as const,
                          label: "OpenClaw Gateway",
                          icon: Bot,
                          desc: t("wizard.adapter_openclaw_desc"),
                          comingSoon: true,
                          disabledLabel: t("wizard.adapter_openclaw_disabled")
                        },
                        {
                          value: "cursor" as const,
                          label: "Cursor",
                          icon: MousePointer2,
                          desc: t("wizard.adapter_cursor_desc")
                        }
                      ].map((opt) => (
                        <button
                          key={opt.value}
                          disabled={!!opt.comingSoon}
                          className={cn(
                            "flex flex-col items-center gap-1.5 rounded-md border p-3 text-xs transition-colors relative",
                            opt.comingSoon
                              ? "border-border opacity-40 cursor-not-allowed"
                              : adapterType === opt.value
                                ? "border-foreground bg-accent"
                                : "border-border hover:bg-accent/50"
                          )}
                          onClick={() => {
                            if (opt.comingSoon) return;
                            const nextType = opt.value as AdapterType;
                            setAdapterType(nextType);
                            if (nextType === "codex_local" && !model) {
                              setModel(DEFAULT_CODEX_LOCAL_MODEL);
                            } else if (nextType === "cursor" && !model) {
                              setModel(DEFAULT_CURSOR_LOCAL_MODEL);
                            }
                            if (nextType === "opencode_local") {
                              if (!model.includes("/")) {
                                setModel("");
                              }
                              return;
                            }
                            setModel("");
                          }}
                        >
                          {opt.recommended && (
                            <span className="absolute -top-1.5 right-1.5 bg-green-500 text-white text-[9px] font-semibold px-1.5 py-0.5 rounded-full leading-none">
                              {t("wizard.recommended")}
                            </span>
                          )}
                          <opt.icon className="h-4 w-4" />
                          <span className="font-medium">{opt.label}</span>
                          <span className="text-muted-foreground text-[10px]">
                            {opt.comingSoon
                              ? (opt as { disabledLabel?: string }).disabledLabel ?? t("wizard.coming_soon")
                              : opt.desc}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Conditional adapter fields */}
                  {(adapterType === "claude_local" ||
                    adapterType === "codex_local" ||
                    adapterType === "opencode_local" ||
                    adapterType === "pi_local" ||
                    adapterType === "cursor") && (
                    <div className="space-y-3">
                      <div>
                        <div className="flex items-center gap-1.5 mb-1">
                          <label className="text-xs text-muted-foreground">
                            {t("wizard.working_directory")}
                          </label>
                          <HintIcon text={t("wizard.working_directory_hint")} />
                        </div>
                        <div className="flex items-center gap-2 rounded-md border border-border px-2.5 py-1.5">
                          <FolderOpen className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                          <input
                            className="w-full bg-transparent outline-none text-sm font-mono placeholder:text-muted-foreground/50"
                            placeholder="/path/to/project"
                            value={cwd}
                            onChange={(e) => setCwd(e.target.value)}
                          />
                          <ChoosePathButton />
                        </div>
                      </div>
                      <div>
                        <AdapterModelSelector
                          label={t("wizard.model")}
                          adapterType={adapterType}
                          value={model}
                          onChange={setModel}
                          models={adapterModels}
                          isLoading={adapterModelsLoading}
                          isFetching={adapterModelsFetching}
                          hasError={Boolean(adapterModelsError)}
                          helperText={t("wizard.model_helper")}
                        />
                      </div>
                    </div>
                  )}

                  {isLocalAdapter && (
                    <div className="space-y-2 rounded-md border border-border p-3">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-medium">
                            {t("wizard.env_check_title")}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {t("wizard.env_check_desc")}
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2.5 text-xs"
                          disabled={adapterEnvLoading}
                          onClick={() => void runAdapterEnvironmentTest()}
                        >
                          {adapterEnvLoading ? t("wizard.env_check_testing") : t("wizard.env_check_test")}
                        </Button>
                      </div>

                      {adapterEnvError && (
                        <div className="rounded-md border border-destructive/30 bg-destructive/10 px-2.5 py-2 text-[11px] text-destructive">
                          {adapterEnvError}
                        </div>
                      )}

                      {adapterEnvResult && (
                        <AdapterEnvironmentResult result={adapterEnvResult} />
                      )}

                      {shouldSuggestUnsetAnthropicApiKey && (
                        <div className="rounded-md border border-amber-300/60 bg-amber-50/40 px-2.5 py-2 space-y-2">
                          <p className="text-[11px] text-amber-900/90 leading-relaxed">
                            {t("wizard.anthropic_key_hint")}
                          </p>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2.5 text-xs"
                            disabled={adapterEnvLoading || unsetAnthropicLoading}
                            onClick={() => void handleUnsetAnthropicApiKey()}
                          >
                            {unsetAnthropicLoading ? t("wizard.retrying") : t("wizard.unset_anthropic_key")}
                          </Button>
                        </div>
                      )}

                      <div className="rounded-md border border-border/70 bg-muted/20 px-2.5 py-2 text-[11px] space-y-1.5">
                        <p className="font-medium">{t("wizard.manual_debug")}</p>
                        <p className="text-muted-foreground font-mono break-all">
                          {adapterType === "cursor"
                            ? `${effectiveAdapterCommand} -p --mode ask --output-format json \"Respond with hello.\"`
                            : adapterType === "codex_local"
                            ? `${effectiveAdapterCommand} exec --json -`
                            : adapterType === "opencode_local"
                              ? `${effectiveAdapterCommand} run --format json "Respond with hello."`
                            : `${effectiveAdapterCommand} --print - --output-format stream-json --verbose`}
                        </p>
                        <p className="text-muted-foreground">
                          {t("wizard.prompt")}:{" "}
                          <span className="font-mono">Respond with hello.</span>
                        </p>
                        {adapterType === "cursor" || adapterType === "codex_local" || adapterType === "opencode_local" ? (
                          <p className="text-muted-foreground">
                            {t("wizard.auth_fails_hint")}{" "}
                            <span className="font-mono">
                              {adapterType === "cursor" ? "CURSOR_API_KEY" : "OPENAI_API_KEY"}
                            </span>{" "}
                            {t("wizard.in_env_or_run")}{" "}
                            <span className="font-mono">
                              {adapterType === "cursor"
                                ? "agent login"
                                : adapterType === "codex_local"
                                  ? "codex login"
                                  : "opencode auth login"}
                            </span>.
                          </p>
                        ) : (
                          <p className="text-muted-foreground">
                            {t("wizard.login_required_hint")}{" "}
                            <span className="font-mono">claude login</span> {t("wizard.and_retry")}.
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  {adapterType === "process" && (
                    <div className="space-y-3">
                      <div>
                        <label className="text-xs text-muted-foreground mb-1 block">
                          {t("wizard.command")}
                        </label>
                        <input
                          className="w-full rounded-md border border-border bg-transparent px-3 py-2 text-sm font-mono outline-none focus:ring-1 focus:ring-ring placeholder:text-muted-foreground/50"
                          placeholder="e.g. node, python"
                          value={command}
                          onChange={(e) => setCommand(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="text-xs text-muted-foreground mb-1 block">
                          {t("wizard.args")}
                        </label>
                        <input
                          className="w-full rounded-md border border-border bg-transparent px-3 py-2 text-sm font-mono outline-none focus:ring-1 focus:ring-ring placeholder:text-muted-foreground/50"
                          placeholder="e.g. script.js, --flag"
                          value={args}
                          onChange={(e) => setArgs(e.target.value)}
                        />
                      </div>
                    </div>
                  )}

                  {(adapterType === "http" || adapterType === "openclaw_gateway") && (
                    <div>
                      <label className="text-xs text-muted-foreground mb-1 block">
                        {adapterType === "openclaw_gateway" ? t("wizard.gateway_url") : t("wizard.webhook_url")}
                      </label>
                      <input
                        className="w-full rounded-md border border-border bg-transparent px-3 py-2 text-sm font-mono outline-none focus:ring-1 focus:ring-ring placeholder:text-muted-foreground/50"
                        placeholder={adapterType === "openclaw_gateway" ? "ws://127.0.0.1:18789" : "https://..."}
                        value={url}
                        onChange={(e) => setUrl(e.target.value)}
                      />
                    </div>
                  )}
                </div>
              )}

              {step === 2.5 && (
                <div className="space-y-5">
                  <div className="flex items-center gap-3 mb-1">
                    <div className="bg-muted/50 p-2">
                      <MessageCircle className="h-5 w-5 text-muted-foreground" />
                    </div>
                    <div>
                      <h3 className="font-medium">{t("wizard.secretary_title")}</h3>
                      <p className="text-xs text-muted-foreground">
                        {t("wizard.secretary_desc")}
                      </p>
                    </div>
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">
                      {t("wizard.secretary_name")}
                    </label>
                    <input
                      className="w-full rounded-md border border-border bg-transparent px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-ring placeholder:text-muted-foreground/50"
                      placeholder={t("wizard.secretary_name_placeholder")}
                      value={secretaryName}
                      onChange={(e) => setSecretaryName(e.target.value)}
                      autoFocus
                    />
                  </div>

                  {/* Adapter type cards - same style as NewAgentDialog */}
                  <div>
                    <label className="text-xs text-muted-foreground mb-2 block">
                      {t("wizard.adapter_type")}
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        {
                          value: "claude_local" as const,
                          label: "Claude Code",
                          icon: Sparkles,
                          desc: t("wizard.adapter_claude_desc"),
                          recommended: true,
                        },
                        {
                          value: "codex_local" as const,
                          label: "Codex",
                          icon: Code,
                          desc: t("wizard.adapter_codex_desc"),
                          recommended: true,
                        },
                        {
                          value: "opencode_local" as const,
                          label: "OpenCode",
                          icon: OpenCodeLogoIcon,
                          desc: t("wizard.adapter_opencode_desc"),
                        },
                        {
                          value: "pi_local" as const,
                          label: "Pi",
                          icon: Terminal,
                          desc: t("wizard.adapter_pi_desc"),
                        },
                        {
                          value: "cursor" as const,
                          label: "Cursor",
                          icon: MousePointer2,
                          desc: t("wizard.adapter_cursor_desc"),
                        },
                        {
                          value: "openclaw_gateway" as const,
                          label: "OpenClaw",
                          icon: Bot,
                          desc: t("wizard.adapter_openclaw_desc"),
                        },
                      ].map((option) => (
                        <button
                          key={option.value}
                          type="button"
                          className={cn(
                            "flex flex-col items-center gap-1.5 rounded-md border border-border p-3 text-xs transition-colors hover:bg-accent/50 relative",
                            secretaryAdapterType === option.value && "border-primary bg-primary/5"
                          )}
                          onClick={() => setSecretaryAdapterType(option.value)}
                        >
                          {option.recommended && (
                            <span className="absolute -top-1.5 right-1.5 bg-green-500 text-white text-[9px] font-semibold px-1.5 py-0.5 rounded-full leading-none">
                              {t("wizard.recommended")}
                            </span>
                          )}
                          <option.icon className="h-4 w-4" />
                          <span className="font-medium">{option.label}</span>
                          <span className="text-muted-foreground text-[10px]">
                            {option.desc}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Model selection for local adapters */}
                  {(secretaryAdapterType === "claude_local" ||
                    secretaryAdapterType === "codex_local" ||
                    secretaryAdapterType === "cursor" ||
                    secretaryAdapterType === "opencode_local" ||
                    secretaryAdapterType === "pi_local") && (
                    <AdapterModelSelector
                      label={t("wizard.model_optional")}
                      adapterType={secretaryAdapterType}
                      value={secretaryModel}
                      onChange={setSecretaryModel}
                      models={secretaryAdapterModels}
                      isLoading={secretaryAdapterModelsLoading}
                      isFetching={secretaryAdapterModelsFetching}
                      hasError={Boolean(secretaryAdapterModelsError)}
                      helperText={t("wizard.model_helper")}
                    />
                  )}
                </div>
              )}

              {step === 3 && (
                <div className="space-y-5">
                  <div className="flex items-center gap-3 mb-1">
                    <div className="bg-muted/50 p-2">
                      <ListTodo className="h-5 w-5 text-muted-foreground" />
                    </div>
                    <div>
                      <h3 className="font-medium">{t("wizard.task_title")}</h3>
                      <p className="text-xs text-muted-foreground">
                        {t("wizard.task_desc")}
                      </p>
                    </div>
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">
                      {t("wizard.task_title_label")}
                    </label>
                    <input
                      className="w-full rounded-md border border-border bg-transparent px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-ring placeholder:text-muted-foreground/50"
                      placeholder={t("wizard.task_title_placeholder")}
                      value={taskTitle}
                      onChange={(e) => setTaskTitle(e.target.value)}
                      autoFocus
                    />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">
                      {t("wizard.task_description")}
                    </label>
                    <textarea
                      ref={textareaRef}
                      className="w-full rounded-md border border-border bg-transparent px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-ring placeholder:text-muted-foreground/50 resize-none min-h-[120px] max-h-[300px] overflow-y-auto"
                      placeholder={t("wizard.task_description_placeholder")}
                      value={taskDescription}
                      onChange={(e) => setTaskDescription(e.target.value)}
                    />
                  </div>
                </div>
              )}

              {step === 4 && (
                <div className="space-y-5">
                  <div className="flex items-center gap-3 mb-1">
                    <div className="bg-muted/50 p-2">
                      <Rocket className="h-5 w-5 text-muted-foreground" />
                    </div>
                    <div>
                      <h3 className="font-medium">{t("wizard.ready_title")}</h3>
                      <p className="text-xs text-muted-foreground">
                        {t("wizard.ready_desc")}
                      </p>
                    </div>
                  </div>
                  <div className="border border-border divide-y divide-border">
                    <div className="flex items-center gap-3 px-3 py-2.5">
                      <Building2 className="h-4 w-4 text-muted-foreground shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">
                          {companyName}
                        </p>
                        <p className="text-xs text-muted-foreground">{t("wizard.summary_company")}</p>
                      </div>
                      <Check className="h-4 w-4 text-green-500 shrink-0" />
                    </div>
                    <div className="flex items-center gap-3 px-3 py-2.5">
                      <Bot className="h-4 w-4 text-muted-foreground shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">
                          {agentName}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {getUIAdapter(adapterType).label}
                        </p>
                      </div>
                      <Check className="h-4 w-4 text-green-500 shrink-0" />
                    </div>
                    <div className="flex items-center gap-3 px-3 py-2.5">
                      <MessageCircle className="h-4 w-4 text-muted-foreground shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{secretaryName}</p>
                        <p className="text-xs text-muted-foreground">{t("wizard.summary_secretary")}</p>
                      </div>
                      <Check className="h-4 w-4 text-green-500 shrink-0" />
                    </div>
                    <div className="flex items-center gap-3 px-3 py-2.5">
                      <ListTodo className="h-4 w-4 text-muted-foreground shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">
                          {taskTitle}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {t("wizard.summary_task_assignee", { role: getCompanyTemplateConfigByKey(companyTemplate).firstTask.assigneeRole === "secretary" ? t("wizard.secretary") : "CEO" })}
                        </p>
                      </div>
                      <Check className="h-4 w-4 text-green-500 shrink-0" />
                    </div>
                    <div className="px-3 py-2.5 border-t border-border/70 text-[11px] text-muted-foreground">
                      {t("wizard.summary_hiring_note")}
                    </div>
                  </div>
                </div>
              )}

              {/* Error */}
              {error && (
                <div className="mt-3">
                  <p className="text-xs text-destructive">{error}</p>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-border flex items-center justify-between shrink-0">
              <div>
                {step > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setStep((step === 1 ? 0 : step === 1.5 ? 1 : step === 2.5 ? 2 : step - 1) as Step)}
                    disabled={loading}
                  >
                    <ArrowLeft className="h-3.5 w-3.5 mr-1" />
                    {t("wizard.back")}
                  </Button>
                )}
              </div>
              <div>
                {step === 0 && (
                  <Button
                    size="sm"
                    onClick={handleStep0Next}
                  >
                    <ArrowRight className="h-3.5 w-3.5 mr-1" />
                    {t("wizard.continue")}
                  </Button>
                )}
                {step === 1 && (
                  <Button
                    size="sm"
                    disabled={!companyName.trim() || loading}
                    onClick={handleStep1Next}
                  >
                    {loading ? (
                      <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                    ) : (
                      <ArrowRight className="h-3.5 w-3.5 mr-1" />
                    )}
                    {loading ? t("wizard.creating") : t("wizard.continue")}
                  </Button>
                )}
                {step === 1.5 && (
                  <Button
                    size="sm"
                    disabled={loading}
                    onClick={handleStep1_5Next}
                  >
                    <ArrowRight className="h-3.5 w-3.5 mr-1" />
                    {orgTemplateKey ? t("wizard.continue_with_template") : t("wizard.skip_template")}
                  </Button>
                )}
                {step === 2 && (
                  <Button
                    size="sm"
                    disabled={
                      !agentName.trim() || loading || adapterEnvLoading
                    }
                    onClick={handleStep2Next}
                  >
                    {loading ? (
                      <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                    ) : (
                      <ArrowRight className="h-3.5 w-3.5 mr-1" />
                    )}
                    {loading ? t("wizard.creating") : t("wizard.continue")}
                  </Button>
                )}
                {step === 2.5 && (
                  <Button
                    size="sm"
                    disabled={!secretaryName.trim() || loading}
                    onClick={handleStep2_5Next}
                  >
                    {loading ? (
                      <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                    ) : (
                      <ArrowRight className="h-3.5 w-3.5 mr-1" />
                    )}
                    {loading ? t("wizard.creating") : t("wizard.continue")}
                  </Button>
                )}
                {step === 3 && (
                  <Button
                    size="sm"
                    disabled={!taskTitle.trim() || loading}
                    onClick={handleStep3Next}
                  >
                    {loading ? (
                      <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                    ) : (
                      <ArrowRight className="h-3.5 w-3.5 mr-1" />
                    )}
                    {loading ? t("wizard.creating") : t("wizard.continue")}
                  </Button>
                )}
                {step === 4 && (
                  <Button size="sm" disabled={loading} onClick={handleLaunch}>
                    {loading ? (
                      <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                    ) : (
                      <Rocket className="h-3.5 w-3.5 mr-1" />
                    )}
                    {loading ? t("wizard.opening") : t("wizard.launch")}
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      </DialogPortal>
    </Dialog>
  );
}

function AdapterEnvironmentResult({
  result
}: {
  result: AdapterEnvironmentTestResult;
}) {
  const { t } = useTranslation("components");
  const statusLabel =
    result.status === "pass"
      ? t("wizard.env_check_passed")
      : result.status === "warn"
        ? t("wizard.env_check_warnings")
        : t("wizard.env_check_failed");
  const statusClass =
    result.status === "pass"
      ? "text-green-700 dark:text-green-300 border-green-300 dark:border-green-500/40 bg-green-50 dark:bg-green-500/10"
      : result.status === "warn"
        ? "text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/10"
        : "text-red-700 dark:text-red-300 border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-500/10";

  return (
    <div className={`rounded-md border px-2.5 py-2 text-[11px] ${statusClass}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium">{statusLabel}</span>
        <span className="opacity-80">
          {new Date(result.testedAt).toLocaleTimeString()}
        </span>
      </div>
      <div className="mt-1.5 space-y-1">
        {result.checks.map((check, idx) => (
          <div
            key={`${check.code}-${idx}`}
            className="leading-relaxed break-words"
          >
            <span className="font-medium uppercase tracking-wide opacity-80">
              {check.level}
            </span>
            <span className="mx-1 opacity-60">·</span>
            <span>{check.message}</span>
            {check.detail && (
              <span className="block opacity-75 break-all">
                ({check.detail})
              </span>
            )}
            {check.hint && (
              <span className="block opacity-90 break-words">
                {t("wizard.hint")}: {check.hint}
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
