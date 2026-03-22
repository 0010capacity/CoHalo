import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useCompany } from "../context/CompanyContext";
import { useBreadcrumbs } from "../context/BreadcrumbContext";
import { analysisApi, type AnalysisWorkflow, type AnalysisRun, type AnalysisRunStep, type ExtractedIssue } from "../api/analysis";
import { analysisKeys } from "../lib/queryKeys";
import { PageSkeleton } from "../components/PageSkeleton";
import { EmptyState } from "../components/EmptyState";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FileText, Play, Trash2, AlertCircle, CheckCircle, Clock, XCircle, Lightbulb, Plus } from "lucide-react";

function statusIcon(status: string) {
  switch (status) {
    case "completed":
      return <CheckCircle className="h-4 w-4 text-green-500" />;
    case "failed":
      return <XCircle className="h-4 w-4 text-red-500" />;
    case "running":
      return <Clock className="h-4 w-4 text-blue-500 animate-pulse" />;
    case "pending":
      return <Clock className="h-4 w-4 text-yellow-500" />;
    default:
      return <AlertCircle className="h-4 w-4 text-gray-400" />;
  }
}

function statusBadge(status: string) {
  const variants: Record<string, string> = {
    completed: "bg-green-500/10 text-green-500 border-green-500/20",
    failed: "bg-red-500/10 text-red-500 border-red-500/20",
    running: "bg-blue-500/10 text-blue-500 border-blue-500/20",
    pending: "bg-yellow-500/10 text-yellow-500 border-yellow-500/20",
  };
  return (
    <Badge variant="outline" className={variants[status] || "bg-gray-500/10 text-gray-500"}>
      {status}
    </Badge>
  );
}

export function Reports() {
  const { t } = useTranslation("pages");
  const { selectedCompanyId } = useCompany();
  const { setBreadcrumbs } = useBreadcrumbs();
  const queryClient = useQueryClient();

  const [selectedWorkflow, setSelectedWorkflow] = useState<AnalysisWorkflow | null>(null);
  const [selectedRun, setSelectedRun] = useState<AnalysisRun | null>(null);
  const [showExtractedIssues, setShowExtractedIssues] = useState(false);
  const [extractedIssues, setExtractedIssues] = useState<ExtractedIssue[]>([]);

  useEffect(() => {
    setBreadcrumbs([{ label: t("reports.title") }]);
  }, [setBreadcrumbs, t]);

  const { data: workflows, isLoading: workflowsLoading } = useQuery({
    queryKey: analysisKeys.workflows.list(selectedCompanyId!),
    queryFn: () => analysisApi.listWorkflows(selectedCompanyId!),
    enabled: !!selectedCompanyId,
  });

  const { data: runs, isLoading: runsLoading } = useQuery({
    queryKey: analysisKeys.runs.list(selectedCompanyId!),
    queryFn: () => analysisApi.listRuns(selectedCompanyId!),
    enabled: !!selectedCompanyId,
  });

  const { data: runSteps, isLoading: runStepsLoading } = useQuery({
    queryKey: analysisKeys.runs.steps(selectedRun?.id || ""),
    queryFn: () => analysisApi.getRunSteps(selectedRun!.id),
    enabled: !!selectedRun?.id,
  });

  const triggerMutation = useMutation({
    mutationFn: (workflowId: string) =>
      analysisApi.triggerRun({
        workflow_id: workflowId,
        company_id: selectedCompanyId!,
        trigger_type: "manual",
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: analysisKeys.runs.list(selectedCompanyId!) });
    },
  });

  const deleteWorkflowMutation = useMutation({
    mutationFn: (id: string) => analysisApi.deleteWorkflow(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: analysisKeys.workflows.list(selectedCompanyId!) });
      if (selectedWorkflow?.id === workflows) {
        setSelectedWorkflow(null);
      }
    },
  });

  const extractIssuesMutation = useMutation({
    mutationFn: () => {
      if (!selectedRun || !selectedCompanyId) throw new Error("Missing data");
      const content = runSteps?.map((s) => s.result).join("\n\n") || "";
      return analysisApi.extractIssues({
        company_id: selectedCompanyId,
        report_content: content,
        analysis_run_id: selectedRun.id,
      });
    },
    onSuccess: (issues) => {
      setExtractedIssues(issues);
      setShowExtractedIssues(true);
    },
  });

  if (!selectedCompanyId) {
    return <EmptyState icon={FileText} message={t("reports.select_company")} />;
  }

  if (workflowsLoading || runsLoading) {
    return <PageSkeleton variant="list" />;
  }

  const handleRunWorkflow = (workflow: AnalysisWorkflow) => {
    if (window.confirm(`Run analysis workflow "${workflow.name}"?`)) {
      triggerMutation.mutate(workflow.id);
    }
  };

  const handleDeleteWorkflow = (workflow: AnalysisWorkflow) => {
    if (window.confirm(`Delete workflow "${workflow.name}"?`)) {
      deleteWorkflowMutation.mutate(workflow.id);
    }
  };

  const handleExtractIssues = () => {
    if (window.confirm("Extract potential issues from this report?")) {
      extractIssuesMutation.mutate();
    }
  };

  return (
    <div className="flex h-[calc(100vh-4rem)] gap-4">
      {/* Left sidebar: Workflows and Runs */}
      <div className="w-80 shrink-0 border-r border-border bg-card/30 overflow-hidden flex flex-col">
        <Tabs defaultValue="workflows" className="flex-1 flex flex-col">
          <TabsList className="w-full grid grid-cols-2">
            <TabsTrigger value="workflows">Workflows</TabsTrigger>
            <TabsTrigger value="runs">Runs</TabsTrigger>
          </TabsList>

          <TabsContent value="workflows" className="flex-1 overflow-y-auto p-3 space-y-2">
            {(!workflows || workflows.length === 0) ? (
              <div className="text-sm text-muted-foreground text-center py-8">
                No analysis workflows yet
              </div>
            ) : (
              workflows.map((workflow) => (
                <Card
                  key={workflow.id}
                  className={`cursor-pointer hover:bg-accent transition-colors ${
                    selectedWorkflow?.id === workflow.id ? "bg-accent" : ""
                  }`}
                  onClick={() => {
                    setSelectedWorkflow(workflow);
                    setSelectedRun(null);
                    setShowExtractedIssues(false);
                  }}
                >
                  <CardHeader className="p-3 pb-2">
                    <CardTitle className="text-sm">{workflow.name}</CardTitle>
                    {workflow.description && (
                      <CardDescription className="text-xs line-clamp-2">
                        {workflow.description}
                      </CardDescription>
                    )}
                  </CardHeader>
                  <CardContent className="p-3 pt-0 flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRunWorkflow(workflow);
                      }}
                      disabled={triggerMutation.isPending}
                    >
                      <Play className="h-3 w-3 mr-1" />
                      Run
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteWorkflow(workflow);
                      }}
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </CardContent>
                </Card>
              ))
            )}
          </TabsContent>

          <TabsContent value="runs" className="flex-1 overflow-y-auto p-3 space-y-2">
            {(!runs || runs.length === 0) ? (
              <div className="text-sm text-muted-foreground text-center py-8">
                No analysis runs yet
              </div>
            ) : (
              runs.map((run) => (
                <Card
                  key={run.id}
                  className={`cursor-pointer hover:bg-accent transition-colors ${
                    selectedRun?.id === run.id ? "bg-accent" : ""
                  }`}
                  onClick={() => {
                    setSelectedRun(run);
                    setShowExtractedIssues(false);
                  }}
                >
                  <CardContent className="p-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        {statusIcon(run.status)}
                        <span className="text-sm font-medium">{run.status}</span>
                      </div>
                      {statusBadge(run.status)}
                    </div>
                    <div className="mt-2 text-xs text-muted-foreground">
                      {run.trigger_type === "manual" ? "Manual trigger" : `Scheduled: ${run.triggered_by || ""}`}
                    </div>
                    <div className="mt-1 text-xs text-muted-foreground">
                      {new Date(run.created_at).toLocaleString()}
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </TabsContent>
        </Tabs>
      </div>

      {/* Main content area */}
      <div className="flex-1 min-w-0 overflow-y-auto">
        {selectedRun ? (
          <div className="p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold">Analysis Run</h2>
                <p className="text-sm text-muted-foreground">
                  {selectedRun.trigger_type === "manual" ? "Manually triggered" : `Triggered by ${selectedRun.triggered_by}`}
                  {" · "}
                  {new Date(selectedRun.created_at).toLocaleString()}
                </p>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  onClick={handleExtractIssues}
                  disabled={extractIssuesMutation.isPending}
                >
                  <Lightbulb className="h-4 w-4 mr-2" />
                  Extract Issues
                </Button>
                {statusBadge(selectedRun.status)}
              </div>
            </div>

            {selectedRun.error && (
              <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-4">
                <div className="flex items-center gap-2 text-red-500 font-medium">
                  <AlertCircle className="h-4 w-4" />
                  Error
                </div>
                <p className="text-sm text-red-400 mt-1">{selectedRun.error}</p>
              </div>
            )}

            {showExtractedIssues && extractedIssues.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Extracted Issues</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {extractedIssues.map((issue, i) => (
                      <div key={i} className="border rounded-lg p-3">
                        <div className="flex items-center justify-between">
                          <span className="font-medium">{issue.title}</span>
                          <Badge variant="outline">{issue.priority}</Badge>
                        </div>
                        {issue.description && (
                          <p className="text-sm text-muted-foreground mt-1">{issue.description}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            <div className="space-y-4">
              {runStepsLoading ? (
                <PageSkeleton variant="list" />
              ) : runSteps && runSteps.length > 0 ? (
                runSteps.map((step, index) => (
                  <Card key={step.id}>
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between">
                        <CardTitle className="text-sm">
                          Step {step.step_order}: {step.agent_role || "Unknown Agent"}
                        </CardTitle>
                        <div className="flex items-center gap-2">
                          {statusIcon(step.status)}
                          {statusBadge(step.status)}
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent>
                      {step.prompt && (
                        <div className="mb-3">
                          <div className="text-xs font-medium text-muted-foreground mb-1">Prompt:</div>
                          <div className="text-sm bg-muted/50 rounded p-2">{step.prompt}</div>
                        </div>
                      )}
                      {step.result && (
                        <div>
                          <div className="text-xs font-medium text-muted-foreground mb-1">Result:</div>
                          <div className="text-sm bg-muted/50 rounded p-2 whitespace-pre-wrap">
                            {step.result}
                          </div>
                        </div>
                      )}
                      {step.error && (
                        <div className="text-sm text-red-500 mt-2">{step.error}</div>
                      )}
                    </CardContent>
                  </Card>
                ))
              ) : (
                <div className="text-center text-muted-foreground py-8">No steps in this run yet</div>
              )}
            </div>
          </div>
        ) : selectedWorkflow ? (
          <div className="p-6 space-y-4">
            <div>
              <h2 className="text-lg font-semibold">{selectedWorkflow.name}</h2>
              {selectedWorkflow.description && (
                <p className="text-sm text-muted-foreground mt-1">{selectedWorkflow.description}</p>
              )}
            </div>

            <div>
              <h3 className="text-sm font-medium mb-2">Workflow Steps</h3>
              <div className="space-y-2">
                {analysisApi.getSteps(selectedWorkflow).map((step, index) => (
                  <Card key={index}>
                    <CardContent className="p-3">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-sm">Step {step.order}: {step.agent_role}</span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">{step.description}</p>
                      <div className="mt-2 text-xs bg-muted/50 rounded p-2">
                        {step.prompt_template}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>

            <div className="flex gap-2">
              <Button onClick={() => handleRunWorkflow(selectedWorkflow)} disabled={triggerMutation.isPending}>
                <Play className="h-4 w-4 mr-2" />
                Run This Workflow
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
            <FileText className="h-12 w-12 mb-3 opacity-50" />
            <p className="text-sm">Select a workflow or run to view details</p>
          </div>
        )}
      </div>
    </div>
  );
}
