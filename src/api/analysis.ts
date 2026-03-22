import { invoke } from "@tauri-apps/api/core";
import { isTauri } from "@/lib/utils";

export interface WorkflowStep {
  order: number;
  agent_role: string;
  prompt_template: string;
  description: string;
}

export interface AnalysisWorkflow {
  id: string;
  company_id: string;
  name: string;
  description: string | null;
  steps_json: string;
  is_enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface AnalysisRun {
  id: string;
  workflow_id: string;
  company_id: string;
  status: string;
  triggered_by: string | null;
  trigger_type: string;
  started_at: string | null;
  completed_at: string | null;
  error: string | null;
  created_at: string;
}

export interface AnalysisRunStep {
  id: string;
  run_id: string;
  step_order: number;
  agent_id: string | null;
  agent_role: string | null;
  document_id: string | null;
  status: string;
  prompt: string | null;
  result: string | null;
  error: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface CreateWorkflowInput {
  company_id: string;
  name: string;
  description?: string;
  steps: WorkflowStep[];
}

export interface TriggerAnalysisInput {
  workflow_id: string;
  company_id: string;
  triggered_by?: string;
  trigger_type?: string;
}

export interface ExtractedIssue {
  title: string;
  description: string;
  priority: string;
}

export interface ExtractIssuesInput {
  company_id: string;
  report_content: string;
  analysis_run_id: string;
}

function getSteps(workflow: AnalysisWorkflow): WorkflowStep[] {
  try {
    return JSON.parse(workflow.steps_json);
  } catch {
    return [];
  }
}

export const analysisApi = {
  // Workflows
  listWorkflows: (companyId: string): Promise<AnalysisWorkflow[]> => {
    if (isTauri()) {
      return invoke<AnalysisWorkflow[]>("list_analysis_workflows", { companyId });
    }
    throw new Error("HTTP API not implemented for analysis");
  },

  getWorkflow: (id: string): Promise<AnalysisWorkflow> => {
    if (isTauri()) {
      return invoke<AnalysisWorkflow>("get_analysis_workflow", { id });
    }
    throw new Error("HTTP API not implemented for analysis");
  },

  createWorkflow: (input: CreateWorkflowInput): Promise<AnalysisWorkflow> => {
    if (isTauri()) {
      return invoke<AnalysisWorkflow>("create_analysis_workflow", { input });
    }
    throw new Error("HTTP API not implemented for analysis");
  },

  deleteWorkflow: (id: string): Promise<void> => {
    if (isTauri()) {
      return invoke<void>("delete_analysis_workflow", { id });
    }
    throw new Error("HTTP API not implemented for analysis");
  },

  // Runs
  listRuns: (companyId: string): Promise<AnalysisRun[]> => {
    if (isTauri()) {
      return invoke<AnalysisRun[]>("list_analysis_runs", { companyId });
    }
    throw new Error("HTTP API not implemented for analysis");
  },

  getRun: (id: string): Promise<AnalysisRun> => {
    if (isTauri()) {
      return invoke<AnalysisRun>("get_analysis_run", { id });
    }
    throw new Error("HTTP API not implemented for analysis");
  },

  getRunSteps: (runId: string): Promise<AnalysisRunStep[]> => {
    if (isTauri()) {
      return invoke<AnalysisRunStep[]>("get_analysis_run_steps", { runId });
    }
    throw new Error("HTTP API not implemented for analysis");
  },

  triggerRun: (input: TriggerAnalysisInput): Promise<AnalysisRun> => {
    if (isTauri()) {
      return invoke<AnalysisRun>("trigger_analysis_run", { input });
    }
    throw new Error("HTTP API not implemented for analysis");
  },

  // Issue extraction
  extractIssues: (input: ExtractIssuesInput): Promise<ExtractedIssue[]> => {
    if (isTauri()) {
      return invoke<ExtractedIssue[]>("extract_issues_from_report", { input });
    }
    throw new Error("HTTP API not implemented for analysis");
  },

  // Helpers
  getSteps,
};
