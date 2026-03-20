import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useDialog } from "../context/DialogContext";
import { useCompany } from "../context/CompanyContext";
import { issuesApi } from "../api/issues";
import { agentsApi } from "../api/agents";
import { queryKeys } from "../lib/queryKeys";
import { sortAgentsByRecency, getRecentAssigneeIds, trackRecentAssignee } from "../lib/recent-assignees";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { FileText, Loader2 } from "lucide-react";
import { cn } from "../lib/utils";
import { AgentIcon } from "./AgentIconPicker";

export function AssignDocTaskDialog() {
  const { assignDocTaskOpen, assignDocTaskOptions, closeAssignDocTask } = useDialog();
  const { selectedCompanyId } = useCompany();
  const queryClient = useQueryClient();
  const { t } = useTranslation("pages");
  const { t: tCommon } = useTranslation("common");

  const [selectedAgentId, setSelectedAgentId] = useState("");
  const [taskDescription, setTaskDescription] = useState("");

  const { data: agents, isLoading: agentsLoading } = useQuery({
    queryKey: queryKeys.agents.list(selectedCompanyId!),
    queryFn: () => agentsApi.list(selectedCompanyId!),
    enabled: !!selectedCompanyId && assignDocTaskOpen,
  });

  const activeAgents = useMemo(() => {
    const recentIds = getRecentAssigneeIds();
    return sortAgentsByRecency(
      (agents ?? []).filter((agent) => agent.status !== "terminated"),
      recentIds
    );
  }, [agents]);

  const createIssue = useMutation({
    mutationFn: (data: { companyId: string; title: string; description: string; assigneeAgentId: string }) =>
      issuesApi.create(data.companyId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.issues.list(selectedCompanyId!) });
      reset();
      closeAssignDocTask();
    },
  });

  function reset() {
    setSelectedAgentId("");
    setTaskDescription("");
  }

  function handleClose() {
    reset();
    closeAssignDocTask();
  }

  function handleSubmit() {
    if (!selectedCompanyId || !selectedAgentId || !taskDescription.trim()) return;

    const pathInfo = assignDocTaskOptions.documentPath
      ? `\n\n**문서 경로:** ${assignDocTaskOptions.documentPath}`
      : "";

    createIssue.mutate({
      companyId: selectedCompanyId,
      title: `[문서 작성] ${taskDescription.slice(0, 50)}${taskDescription.length > 50 ? "..." : ""}`,
      description: `**작업 유형:** 문서 작성\n\n**요청 내용:**\n${taskDescription}${pathInfo}`,
      assigneeAgentId: selectedAgentId,
    });
  }

  const isLoading = agentsLoading || createIssue.isPending;
  const canSubmit = selectedAgentId && taskDescription.trim().length >= 10;

  return (
    <Dialog open={assignDocTaskOpen} onOpenChange={(open) => !open && handleClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            {t("documents.assign_task_title")}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Agent Selection */}
          <div className="space-y-2">
            <label className="text-sm font-medium">{t("documents.select_agent")}</label>
            {agentsLoading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : activeAgents.length === 0 ? (
              <div className="text-sm text-muted-foreground py-4 text-center">
                {t("documents.no_agents")}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto">
                {activeAgents.map((agent) => (
                  <button
                    key={agent.id}
                    onClick={() => {
                      setSelectedAgentId(agent.id);
                      trackRecentAssignee(agent.id);
                    }}
                    className={cn(
                      "flex items-center gap-2 p-2 rounded-md border text-left transition-colors",
                      selectedAgentId === agent.id
                        ? "border-primary bg-primary/10"
                        : "border-border hover:bg-accent/50"
                    )}
                  >
                    <AgentIcon icon={agent.icon} className="h-8 w-8 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium truncate">{agent.name}</div>
                      <div className="text-xs text-muted-foreground truncate">{agent.role}</div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Task Description */}
          <div className="space-y-2">
            <label className="text-sm font-medium">{t("documents.task_description")}</label>
            <Textarea
              value={taskDescription}
              onChange={(e) => setTaskDescription(e.target.value)}
              placeholder={t("documents.task_description_placeholder")}
              rows={4}
              className="resize-none"
            />
            <p className="text-xs text-muted-foreground">
              {t("documents.task_description_hint")}
            </p>
          </div>

          {/* Document Path (if provided) */}
          {assignDocTaskOptions.documentPath && (
            <div className="rounded-md bg-muted/50 px-3 py-2">
              <span className="text-xs text-muted-foreground">{t("documents.target_path")}:</span>
              <span className="ml-2 text-sm font-mono">{assignDocTaskOptions.documentPath}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={handleClose} disabled={createIssue.isPending}>
            {tCommon("cancel")}
          </Button>
          <Button onClick={handleSubmit} disabled={!canSubmit || createIssue.isPending}>
            {createIssue.isPending ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                {t("documents.assigning")}
              </>
            ) : (
              t("documents.assign_task")
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
