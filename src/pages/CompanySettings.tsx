import { useEffect, useState } from "react";
import { useNavigate } from "@/lib/router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useCompany } from "../context/CompanyContext";
import { useBreadcrumbs } from "../context/BreadcrumbContext";
import { companiesApi } from "../api/companies";
import { accessApi } from "../api/access";
import { oauthApi } from "../api/oauth";
import { queryKeys } from "../lib/queryKeys";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Settings, Check, AlertTriangle } from "lucide-react";
import { CompanyPatternIcon } from "../components/CompanyPatternIcon";
import {
  Field,
  ToggleField,
  HintIcon
} from "../components/agent-config-primitives";
import { MessengerSettings } from "../components/messenger/MessengerSettings";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type AgentSnippetInput = {
  onboardingTextUrl: string;
  connectionCandidates?: string[] | null;
  testResolutionUrl?: string | null;
};

export function CompanySettings() {
  const { t } = useTranslation("pages");
  const navigate = useNavigate();
  const {
    companies,
    selectedCompany,
    selectedCompanyId,
    setSelectedCompanyId
  } = useCompany();
  const { setBreadcrumbs } = useBreadcrumbs();
  const queryClient = useQueryClient();

  // Delete confirmation dialog state
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteConfirmName, setDeleteConfirmName] = useState("");

  // General settings local state
  const [companyName, setCompanyName] = useState("");
  const [description, setDescription] = useState("");
  const [brandColor, setBrandColor] = useState("");

  // Sync local state from selected company
  useEffect(() => {
    if (!selectedCompany) return;
    setCompanyName(selectedCompany.name);
    setDescription(selectedCompany.description ?? "");
    setBrandColor(selectedCompany.brandColor ?? "");
  }, [selectedCompany]);

  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteSnippet, setInviteSnippet] = useState<string | null>(null);
  const [snippetCopied, setSnippetCopied] = useState(false);
  const [snippetCopyDelightId, setSnippetCopyDelightId] = useState(0);
  const [githubMode, setGithubMode] = useState<"repo_url" | "oauth">("repo_url");
  const [githubRepoUrl, setGithubRepoUrl] = useState("");
  const [githubDefaultBranch, setGithubDefaultBranch] = useState("");
  const [githubCliMessage, setGithubCliMessage] = useState<string | null>(null);
  const [githubCliStatus, setGithubCliStatus] = useState<{
    installed: boolean;
    authenticated: boolean;
    account: string | null;
    host: string | null;
  } | null>(null);

  const { data: githubConnection } = useQuery({
    queryKey: ["companies", selectedCompanyId, "github-repo"],
    queryFn: () => companiesApi.getGitHubRepo(selectedCompanyId!),
    enabled: Boolean(selectedCompanyId),
  });

  useEffect(() => {
    if (!githubConnection) return;
    setGithubMode(githubConnection.mode);
    setGithubRepoUrl(githubConnection.repoUrl ?? "");
    setGithubDefaultBranch(githubConnection.defaultBranch ?? "");
  }, [githubConnection]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const oauth = params.get("oauth");
    const oauthError = params.get("oauth_error");
    if (!oauth && !oauthError) return;

    if (selectedCompanyId) {
      void queryClient.invalidateQueries({ queryKey: ["companies", selectedCompanyId, "github-repo"] });
    }

    params.delete("oauth");
    params.delete("oauth_error");
    const next = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ""}${window.location.hash}`;
    window.history.replaceState(window.history.state, "", next);
  }, [queryClient, selectedCompanyId]);

  const generalDirty =
    !!selectedCompany &&
    (companyName !== selectedCompany.name ||
      description !== (selectedCompany.description ?? "") ||
      brandColor !== (selectedCompany.brandColor ?? ""));

  const generalMutation = useMutation({
    mutationFn: (data: {
      name: string;
      description: string | null;
      brandColor: string | null;
    }) => companiesApi.update(selectedCompanyId!, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.companies.all });
    }
  });

  const settingsMutation = useMutation({
    mutationFn: (requireApproval: boolean) =>
      companiesApi.update(selectedCompanyId!, {
        requireBoardApprovalForNewAgents: requireApproval
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.companies.all });
    }
  });

  const inviteMutation = useMutation({
    mutationFn: () =>
      accessApi.createOpenClawInvitePrompt(selectedCompanyId!),
    onSuccess: async (invite) => {
      setInviteError(null);
      const base = window.location.origin.replace(/\/+$/, "");
      const onboardingTextLink =
        invite.onboardingTextUrl ??
        invite.onboardingTextPath ??
        `/api/invites/${invite.token}/onboarding.txt`;
      const absoluteUrl = onboardingTextLink.startsWith("http")
        ? onboardingTextLink
        : `${base}${onboardingTextLink}`;
      setSnippetCopied(false);
      setSnippetCopyDelightId(0);
      let snippet: string;
      try {
        const manifest = await accessApi.getInviteOnboarding(invite.token);
        snippet = buildAgentSnippet({
          onboardingTextUrl: absoluteUrl,
          connectionCandidates:
            manifest.onboarding.connectivity?.connectionCandidates ?? null,
          testResolutionUrl:
            manifest.onboarding.connectivity?.testResolutionEndpoint?.url ??
            null
        });
      } catch {
        snippet = buildAgentSnippet({
          onboardingTextUrl: absoluteUrl,
          connectionCandidates: null,
          testResolutionUrl: null
        });
      }
      setInviteSnippet(snippet);
      try {
        await navigator.clipboard.writeText(snippet);
        setSnippetCopied(true);
        setSnippetCopyDelightId((prev) => prev + 1);
        setTimeout(() => setSnippetCopied(false), 2000);
      } catch {
        /* clipboard may not be available */
      }
      queryClient.invalidateQueries({
        queryKey: queryKeys.sidebarBadges(selectedCompanyId!)
      });
    },
    onError: (err) => {
      setInviteError(
        err instanceof Error ? err.message : "Failed to create invite"
      );
    }
  });

  useEffect(() => {
    setInviteError(null);
    setInviteSnippet(null);
    setSnippetCopied(false);
    setSnippetCopyDelightId(0);
  }, [selectedCompanyId]);
  const archiveMutation = useMutation({
    mutationFn: ({
      companyId,
      nextCompanyId
    }: {
      companyId: string;
      nextCompanyId: string | null;
    }) => companiesApi.archive(companyId).then(() => ({ nextCompanyId })),
    onSuccess: async ({ nextCompanyId }) => {
      if (nextCompanyId) {
        setSelectedCompanyId(nextCompanyId);
      }
      await queryClient.invalidateQueries({
        queryKey: queryKeys.companies.all
      });
      await queryClient.invalidateQueries({
        queryKey: queryKeys.companies.stats
      });
    }
  });

  const connectGithubRepoMutation = useMutation({
    mutationFn: (data: { mode: "repo_url" | "oauth"; repoUrl?: string | null; defaultBranch?: string | null }) =>
      companiesApi.connectGitHubRepo(selectedCompanyId!, data),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["companies", selectedCompanyId, "github-repo"] });
      await queryClient.invalidateQueries({ queryKey: queryKeys.companies.all });
    },
  });

  const githubCliStatusMutation = useMutation({
    mutationFn: () => companiesApi.getGitHubCliStatus(selectedCompanyId!),
    onSuccess: (status) => {
      setGithubCliStatus({
        installed: status.installed,
        authenticated: status.authenticated,
        account: status.account,
        host: status.host,
      });
      if (!status.installed) {
        setGithubCliMessage("gh CLI is not installed on this machine.");
        return;
      }
      if (!status.authenticated) {
        setGithubCliMessage("gh is installed, but you are not logged in. Run: gh auth login");
        return;
      }
      const account = status.account ?? "unknown-account";
      const host = status.host ?? "github.com";
      setGithubCliMessage(`gh is ready: logged in as ${account} on ${host}`);
    },
    onError: (err) => {
      setGithubCliStatus(null);
      setGithubCliMessage(err instanceof Error ? err.message : "Failed to check gh CLI status");
    },
  });

  async function handleConnectGitHub() {
    if (!selectedCompanyId) return;
    if (githubMode === "oauth") {
      await connectGithubRepoMutation.mutateAsync({
        mode: "oauth",
        repoUrl: null,
        defaultBranch: null,
      });
      const redirectTo = `${window.location.pathname}${window.location.search}`;
      window.location.href = oauthApi.startFlow("github-copilot", redirectTo);
      return;
    }

    connectGithubRepoMutation.mutate({
      mode: "repo_url",
      repoUrl: githubRepoUrl.trim() || null,
      defaultBranch: githubDefaultBranch.trim() || null,
    });
  }

  const restoreMutation = useMutation({
    mutationFn: ({ companyId }: { companyId: string }) =>
      companiesApi.restore(companyId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.companies.all
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: ({
      companyId,
      nextCompanyId
    }: {
      companyId: string;
      nextCompanyId: string | null;
    }) => companiesApi.remove(companyId).then(() => ({ nextCompanyId })),
    onSuccess: async ({ nextCompanyId }) => {
      setDeleteDialogOpen(false);
      setDeleteConfirmName("");
      if (nextCompanyId) {
        setSelectedCompanyId(nextCompanyId);
      } else {
        // Last company was deleted, clear selection and go to root
        setSelectedCompanyId(null);
        navigate("/");
      }
      await queryClient.invalidateQueries({
        queryKey: queryKeys.companies.all
      });
      await queryClient.invalidateQueries({
        queryKey: queryKeys.companies.stats
      });
    },
  });

  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState("");

  const resetMutation = useMutation({
    mutationFn: () => companiesApi.resetAll(),
    onSuccess: async () => {
      setResetDialogOpen(false);
      setResetConfirmText("");
      setSelectedCompanyId(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.companies.all });
      await queryClient.invalidateQueries({ queryKey: queryKeys.companies.stats });
      navigate("/");
    },
  });

  useEffect(() => {
    setBreadcrumbs([
      { label: selectedCompany?.name ?? t("settings.company"), href: "/dashboard" },
      { label: t("settings.title") }
    ]);
  }, [setBreadcrumbs, selectedCompany?.name, t]);

  if (!selectedCompany) {
    return (
      <div className="text-sm text-muted-foreground">
        {t("settings.no_company_selected")}
      </div>
    );
  }

  function handleSaveGeneral() {
    generalMutation.mutate({
      name: companyName.trim(),
      description: description.trim() || null,
      brandColor: brandColor || null
    });
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div className="flex items-center gap-2">
        <Settings className="h-5 w-5 text-muted-foreground" />
        <h1 className="text-lg font-semibold">{t("settings.company_settings")}</h1>
      </div>

      {/* General */}
      <div className="space-y-4">
        <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
          {t("settings.general")}
        </div>
        <div className="space-y-3 rounded-md border border-border px-4 py-4">
          <Field label={t("settings.company_name")} hint={t("settings.company_name_hint")}>
            <input
              className="w-full rounded-md border border-border bg-transparent px-2.5 py-1.5 text-sm outline-none"
              type="text"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
            />
          </Field>
          <Field
            label={t("settings.description")}
            hint={t("settings.description_hint")}
          >
            <input
              className="w-full rounded-md border border-border bg-transparent px-2.5 py-1.5 text-sm outline-none"
              type="text"
              value={description}
              placeholder={t("settings.description_placeholder")}
              onChange={(e) => setDescription(e.target.value)}
            />
          </Field>
        </div>
      </div>

      {/* Appearance */}
      <div className="space-y-4">
        <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
          {t("settings.appearance")}
        </div>
        <div className="space-y-3 rounded-md border border-border px-4 py-4">
          <div className="flex items-start gap-4">
            <div className="shrink-0">
              <CompanyPatternIcon
                companyName={companyName || selectedCompany.name}
                brandColor={brandColor || null}
                className="rounded-[14px]"
              />
            </div>
            <div className="flex-1 space-y-2">
              <Field
                label={t("settings.brand_color")}
                hint={t("settings.brand_color_hint")}
              >
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={brandColor || "#6366f1"}
                    onChange={(e) => setBrandColor(e.target.value)}
                    className="h-8 w-8 cursor-pointer rounded border border-border bg-transparent p-0"
                  />
                  <input
                    type="text"
                    value={brandColor}
                    onChange={(e) => {
                      const v = e.target.value;
                      if (v === "" || /^#[0-9a-fA-F]{0,6}$/.test(v)) {
                        setBrandColor(v);
                      }
                    }}
                    placeholder={t("settings.auto")}
                    className="w-28 rounded-md border border-border bg-transparent px-2.5 py-1.5 text-sm font-mono outline-none"
                  />
                  {brandColor && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setBrandColor("")}
                      className="text-xs text-muted-foreground"
                    >
                      {t("settings.clear")}
                    </Button>
                  )}
                </div>
              </Field>
            </div>
          </div>
        </div>
      </div>

      {/* Save button for General + Appearance */}
      {generalDirty && (
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            onClick={handleSaveGeneral}
            disabled={generalMutation.isPending || !companyName.trim()}
          >
            {generalMutation.isPending ? t("settings.saving") : t("settings.save_changes")}
          </Button>
          {generalMutation.isSuccess && (
            <span className="text-xs text-muted-foreground">{t("settings.saved")}</span>
          )}
          {generalMutation.isError && (
            <span className="text-xs text-destructive">
              {generalMutation.error instanceof Error
                ? generalMutation.error.message
                : t("settings.failed_to_save")}
            </span>
          )}
        </div>
      )}

      {/* Hiring */}
      <div className="space-y-4">
        <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
          {t("settings.hiring")}
        </div>
        <div className="rounded-md border border-border px-4 py-3">
          <ToggleField
            label={t("settings.require_board_approval")}
            hint={t("settings.require_board_approval_hint")}
            checked={!!selectedCompany.requireBoardApprovalForNewAgents}
            onChange={(v) => settingsMutation.mutate(v)}
          />
        </div>
      </div>

      {/* Messenger */}
      <div className="space-y-4">
        <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
          {t("settings.messenger")}
        </div>
        <div className="rounded-md border border-border px-4 py-4">
          <MessengerSettings companyId={selectedCompanyId!} />
        </div>
      </div>

      {/* Invites */}
      <div className="space-y-4">
        <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
          {t("settings.invites")}
        </div>
        <div className="space-y-3 rounded-md border border-border px-4 py-4">
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-muted-foreground">
              {t("settings.invite_snippet_desc")}
            </span>
            <HintIcon text={t("settings.invite_hint")} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              onClick={() => inviteMutation.mutate()}
              disabled={inviteMutation.isPending}
            >
              {inviteMutation.isPending
                ? t("settings.generating")
                : t("settings.generate_invite")}
            </Button>
          </div>
          {inviteError && (
            <p className="text-sm text-destructive">{inviteError}</p>
          )}
          {inviteSnippet && (
            <div className="rounded-md border border-border bg-muted/30 p-2">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs text-muted-foreground">
                  {t("settings.invite_prompt")}
                </div>
                {snippetCopied && (
                  <span
                    key={snippetCopyDelightId}
                    className="flex items-center gap-1 text-xs text-green-600 animate-pulse"
                  >
                    <Check className="h-3 w-3" />
                    {t("settings.copied")}
                  </span>
                )}
              </div>
              <div className="mt-1 space-y-1.5">
                <textarea
                  className="h-[28rem] w-full rounded-md border border-border bg-background px-2 py-1.5 font-mono text-xs outline-none"
                  value={inviteSnippet}
                  readOnly
                />
                <div className="flex justify-end">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(inviteSnippet);
                        setSnippetCopied(true);
                        setSnippetCopyDelightId((prev) => prev + 1);
                        setTimeout(() => setSnippetCopied(false), 2000);
                      } catch {
                        /* clipboard may not be available */
                      }
                    }}
                  >
                    {snippetCopied ? t("settings.copied_snippet") : t("settings.copy_snippet")}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="space-y-4">
        <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
          {t("settings.github")}
        </div>
        <div className="space-y-3 rounded-md border border-border px-4 py-4">
          <Field label={t("settings.github_connection_mode")} hint={t("settings.github_connection_mode_hint")}>
            <div className="flex items-center gap-4">
              <label className="inline-flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="github-mode"
                  checked={githubMode === "repo_url"}
                  onChange={() => setGithubMode("repo_url")}
                />
                {t("settings.github_mode_repo_url")}
              </label>
              <label className="inline-flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="github-mode"
                  checked={githubMode === "oauth"}
                  onChange={() => setGithubMode("oauth")}
                />
                {t("settings.github_mode_oauth")}
              </label>
            </div>
          </Field>

          <Field label={t("settings.github_repo_url")} hint={t("settings.github_repo_url_hint")}>
            <input
              className="w-full rounded-md border border-border bg-transparent px-2.5 py-1.5 text-sm outline-none"
              type="url"
              value={githubRepoUrl}
              onChange={(e) => setGithubRepoUrl(e.target.value)}
              placeholder="https://github.com/owner/repo"
            />
          </Field>

          <Field label={t("settings.github_default_branch")} hint={t("settings.github_default_branch_hint")}>
            <input
              className="w-full rounded-md border border-border bg-transparent px-2.5 py-1.5 text-sm outline-none"
              type="text"
              value={githubDefaultBranch}
              onChange={(e) => setGithubDefaultBranch(e.target.value)}
              placeholder="main"
            />
          </Field>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setGithubCliStatus(null);
                setGithubCliMessage(null);
                githubCliStatusMutation.mutate();
              }}
              disabled={!selectedCompanyId || githubCliStatusMutation.isPending}
            >
              {githubCliStatusMutation.isPending ? "Checking gh..." : "Check gh login"}
            </Button>
            <Button
              size="sm"
              onClick={() => {
                void handleConnectGitHub();
              }}
              disabled={connectGithubRepoMutation.isPending || (githubMode === "repo_url" && !githubRepoUrl.trim())}
            >
              {connectGithubRepoMutation.isPending ? t("settings.saving") : t("settings.connect_github_repo")}
            </Button>
            {githubConnection?.oauth.connected && (
              <span className="text-xs text-muted-foreground">{t("settings.github_oauth_connected")}</span>
            )}
            {connectGithubRepoMutation.isError && (
              <span className="text-xs text-destructive">
                {connectGithubRepoMutation.error instanceof Error
                  ? connectGithubRepoMutation.error.message
                  : t("settings.failed_to_save")}
              </span>
            )}
          </div>
          {githubCliMessage && (
            <p className="text-xs text-muted-foreground">{githubCliMessage}</p>
          )}
          {githubCliStatus && (
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={githubCliStatus.installed ? "default" : "secondary"}>
                gh installed: {githubCliStatus.installed ? "Yes" : "No"}
              </Badge>
              <Badge variant={githubCliStatus.authenticated ? "default" : "secondary"}>
                gh authenticated: {githubCliStatus.authenticated ? "Yes" : "No"}
              </Badge>
              {githubCliStatus.account && (
                <Badge variant="outline">account: {githubCliStatus.account}</Badge>
              )}
              {githubCliStatus.host && (
                <Badge variant="outline">host: {githubCliStatus.host}</Badge>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Danger Zone */}
      <div className="space-y-4">
        <div className="text-xs font-medium text-destructive uppercase tracking-wide">
          {t("settings.danger_zone")}
        </div>
        <div className="space-y-3 rounded-md border border-destructive/40 bg-destructive/5 px-4 py-4">
          {selectedCompany.status === "archived" ? (
            <>
              <p className="text-sm text-muted-foreground">
                {t("settings.restore_desc")}
              </p>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={restoreMutation.isPending}
                  onClick={() => {
                    if (!selectedCompanyId) return;
                    const confirmed = window.confirm(
                      t("settings.restore_confirm", { name: selectedCompany.name })
                    );
                    if (!confirmed) return;
                    restoreMutation.mutate({ companyId: selectedCompanyId });
                  }}
                >
                  {restoreMutation.isPending
                    ? t("settings.restoring")
                    : t("settings.restore_company")}
                </Button>
                {restoreMutation.isError && (
                  <span className="text-xs text-destructive">
                    {restoreMutation.error instanceof Error
                      ? restoreMutation.error.message
                      : t("settings.failed_to_restore")}
                  </span>
                )}
              </div>
            </>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">
                {t("settings.archive_desc")}
              </p>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={archiveMutation.isPending}
                  onClick={() => {
                    if (!selectedCompanyId) return;
                    const confirmed = window.confirm(
                      t("settings.archive_confirm", { name: selectedCompany.name })
                    );
                    if (!confirmed) return;
                    const nextCompanyId =
                      companies.find(
                        (company) =>
                          company.id !== selectedCompanyId &&
                          company.status !== "archived"
                      )?.id ?? null;
                    archiveMutation.mutate({
                      companyId: selectedCompanyId,
                      nextCompanyId
                    });
                  }}
                >
                  {archiveMutation.isPending
                    ? t("settings.archiving")
                    : t("settings.archive_company")}
                </Button>
                {archiveMutation.isError && (
                  <span className="text-xs text-destructive">
                    {archiveMutation.error instanceof Error
                      ? archiveMutation.error.message
                      : t("settings.failed_to_archive")}
                  </span>
                )}
              </div>
            </>
          )}
          <div className="border-t border-destructive/20 my-4 pt-3">
            <p className="text-sm text-destructive font-medium">
              {t("settings.permanent_delete")}
            </p>
            <p className="text-xs text-muted-foreground">
              {t("settings.delete_desc")}
            </p>
            <div className="mt-2">
              <Button
                size="sm"
                variant="destructive"
                disabled={deleteMutation.isPending}
                onClick={() => {
                  if (!selectedCompanyId) return;
                  setDeleteDialogOpen(true);
                }}
              >
                {deleteMutation.isPending
                  ? t("settings.deleting")
                  : t("settings.delete_company")}
              </Button>
              {deleteMutation.isError && (
                <span className="text-xs text-destructive ml-2">
                  {deleteMutation.error instanceof Error
                    ? deleteMutation.error.message
                    : t("settings.failed_to_delete")}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Archived Companies */}
      {(() => {
        const archivedCompanies = companies.filter(
          (company) => company.status === "archived"
        );
        if (archivedCompanies.length === 0) return null;
        return (
          <div className="space-y-4">
            <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
              {t("settings.archived_companies")}
            </div>
            <div className="space-y-2 rounded-md border border-border px-4 py-4">
              {archivedCompanies.map((company) => (
                <div
                  key={company.id}
                  className="flex items-center justify-between py-1.5"
                >
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-neutral-400" />
                    <span className="text-sm">{company.name}</span>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={restoreMutation.isPending}
                    onClick={() => {
                      const confirmed = window.confirm(
                        t("settings.restore_confirm", { name: company.name })
                      );
                      if (!confirmed) return;
                      restoreMutation.mutate({ companyId: company.id });
                    }}
                  >
                    {restoreMutation.isPending
                      ? t("settings.restoring")
                      : t("settings.restore")}
                  </Button>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {/* Danger Zone: Reset All Companies */}
      <div className="space-y-4">
        <div className="text-xs font-medium text-destructive uppercase tracking-wide">
          {t("settings.danger_zone")}
        </div>
        <div className="rounded-md border border-destructive/50 px-4 py-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">{t("settings.reset_all_companies")}</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {t("settings.reset_all_desc")}
              </p>
            </div>
            <Button
              size="sm"
              variant="destructive"
              disabled={resetMutation.isPending}
              onClick={() => setResetDialogOpen(true)}
            >
              {resetMutation.isPending ? t("settings.resetting") : t("settings.reset_all")}
            </Button>
          </div>
        </div>
      </div>

      {/* Reset Confirmation Dialog */}
      <Dialog open={resetDialogOpen} onOpenChange={(open) => {
        setResetDialogOpen(open);
        if (!open) setResetConfirmText("");
      }}>
        <DialogContent showCloseButton={!resetMutation.isPending}>
          <DialogHeader>
            <DialogTitle>{t("settings.reset_all_dialog_title")}</DialogTitle>
            <DialogDescription>
              {t("settings.reset_all_dialog_desc")}
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <p className="text-sm text-muted-foreground mb-2">
              {t("settings.reset_all_dialog_confirm_prompt")}
            </p>
            <input
              type="text"
              className="w-full px-3 py-2 text-sm border border-input rounded-md bg-background"
              placeholder="Type 'RESET ALL' to confirm"
              value={resetConfirmText}
              onChange={(e) => setResetConfirmText(e.target.value)}
              disabled={resetMutation.isPending}
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setResetDialogOpen(false);
                setResetConfirmText("");
              }}
              disabled={resetMutation.isPending}
            >
              {t("settings.cancel")}
            </Button>
            <Button
              variant="destructive"
              disabled={resetConfirmText !== "RESET ALL" || resetMutation.isPending}
              onClick={() => resetMutation.mutate()}
            >
              {resetMutation.isPending ? t("settings.resetting") : t("settings.reset_all")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onOpenChange={(open) => {
        setDeleteDialogOpen(open);
        if (!open) setDeleteConfirmName("");
      }}>
        <DialogContent showCloseButton={!deleteMutation.isPending}>
          <DialogHeader>
            <div className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-5 w-5" />
              <DialogTitle>{t("settings.delete_dialog_title")}</DialogTitle>
            </div>
            <DialogDescription className="pt-2">
              {t("settings.delete_dialog_desc", { name: selectedCompany?.name })}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-4">
            <p className="text-sm text-muted-foreground">
              {t("settings.delete_dialog_confirm", { name: selectedCompany?.name })}
            </p>
            <input
              type="text"
              className="w-full rounded-md border border-border bg-transparent px-2.5 py-1.5 text-sm outline-none focus:border-destructive"
              placeholder={selectedCompany?.name}
              value={deleteConfirmName}
              onChange={(e) => setDeleteConfirmName(e.target.value)}
              disabled={deleteMutation.isPending}
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setDeleteDialogOpen(false);
                setDeleteConfirmName("");
              }}
              disabled={deleteMutation.isPending}
            >
              {t("settings.cancel")}
            </Button>
            <Button
              variant="destructive"
              disabled={deleteMutation.isPending || deleteConfirmName !== selectedCompany?.name}
              onClick={() => {
                if (!selectedCompanyId) return;
                const nextCompanyId =
                  companies.find(
                    (company) =>
                      company.id !== selectedCompanyId &&
                      company.status !== "archived"
                  )?.id ?? null;
                deleteMutation.mutate({
                  companyId: selectedCompanyId,
                  nextCompanyId
                });
              }}
            >
              {deleteMutation.isPending
                ? t("settings.deleting")
                : t("settings.delete_company")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function buildAgentSnippet(input: AgentSnippetInput) {
  const candidateUrls = buildCandidateOnboardingUrls(input);
  const resolutionTestUrl = buildResolutionTestUrl(input);

  const candidateList =
    candidateUrls.length > 0
      ? candidateUrls.map((u) => `- ${u}`).join("\n")
      : "- (No candidate URLs available yet.)";

  const connectivityBlock =
    candidateUrls.length === 0
      ? `No candidate URLs are available. Ask your user to configure a reachable hostname in CoHalo, then retry.
Suggested steps:
- choose a hostname that resolves to the CoHalo host from your runtime
- configure the hostname in CoHalo settings
- restart CoHalo
- verify with: curl -fsS http://<host>:3100/api/health
- regenerate this invite snippet`
      : `If none are reachable, ask your user to add a reachable hostname in CoHalo, restart, and retry.
Then verify with: curl -fsS <base-url>/api/health`;

  const resolutionLine = resolutionTestUrl
    ? `\nYou MUST test CoHalo-to-gateway reachability, call: ${resolutionTestUrl}?url=<urlencoded-gateway-url> (using the hostname that worked above). Do not assume your 172.x is necessarily reachable from CoHalo. Test it. `
    : "";

  return `You're invited to join a CoHalo organization.

The URLs you should try are:
${candidateList}

Connectivity guidance:
If you are running on a different machine than CoHalo, CoHalo must be reachable at one of the hostnames used above.
Verify the hostname works from your runtime with: GET <base-url>/api/health

${connectivityBlock}

For your "agentName", just use your own agent name (OpenClaw or whatever your name is) and send it directly.
You also need to send a gateway URL that CoHalo can access. Check your config and include that URL.${resolutionLine}

---

This onboarding flow is for OpenClaw Gateway.
When you submit the join request, use:
- \`adapterType: "openclaw_gateway"\`
- \`agentDefaultsPayload.url\` as your \`ws://\` or \`wss://\` gateway URL
- \`agentDefaultsPayload.headers["x-openclaw-token"]\` with your gateway token
- (legacy accepted) \`agentDefaultsPayload.headers["x-openclaw-auth"]\`
- Keep device auth enabled (recommended). If \`devicePrivateKeyPem\` is omitted, CoHalo will generate and persist one during join so pairing approvals remain stable.
- Only use \`disableDeviceAuth=true\` for special environments where pairing cannot be completed.

Do NOT use \`/v1/responses\` or \`/hooks/*\` in this join flow.

Before you do anything, please respond to your user that you understand the instructions and you're going to work on them. Then do the step above in another session called "cohalo-onboarding" and then tell your user when you're done. Update your user in intermediate steps along the way so they know what's going on.

Then after you've connected to CoHalo (exchanged keys etc.) you MUST review and follow the onboarding instructions in onboarding.txt they give you.

`;
}

function buildCandidateOnboardingUrls(input: AgentSnippetInput): string[] {
  const candidates = (input.connectionCandidates ?? [])
    .map((candidate) => candidate.trim())
    .filter(Boolean);
  const urls = new Set<string>();
  let onboardingUrl: URL | null = null;

  try {
    onboardingUrl = new URL(input.onboardingTextUrl);
    urls.add(onboardingUrl.toString());
  } catch {
    const trimmed = input.onboardingTextUrl.trim();
    if (trimmed) {
      urls.add(trimmed);
    }
  }

  if (!onboardingUrl) {
    for (const candidate of candidates) {
      urls.add(candidate);
    }
    return Array.from(urls);
  }

  const onboardingPath = `${onboardingUrl.pathname}${onboardingUrl.search}`;
  for (const candidate of candidates) {
    try {
      const base = new URL(candidate);
      urls.add(`${base.origin}${onboardingPath}`);
    } catch {
      urls.add(candidate);
    }
  }

  return Array.from(urls);
}

function buildResolutionTestUrl(input: AgentSnippetInput): string | null {
  const explicit = input.testResolutionUrl?.trim();
  if (explicit) return explicit;

  try {
    const onboardingUrl = new URL(input.onboardingTextUrl);
    const testPath = onboardingUrl.pathname.replace(
      /\/onboarding\.txt$/,
      "/test-resolution"
    );
    return `${onboardingUrl.origin}${testPath}`;
  } catch {
    return null;
  }
}
