use tauri::State;
use crate::db::Database;
use crate::error::{AppError, Result};
use crate::models::{
    AnalysisWorkflow, AnalysisRun, AnalysisRunStep,
    WorkflowStep,
};
use crate::services::analysis;
use crate::validation::{validate_id_format, validate_required_string};

// ============ Workflow Commands ============

#[derive(serde::Deserialize)]
pub struct CreateWorkflowInput {
    pub company_id: String,
    pub name: String,
    pub description: Option<String>,
    pub steps: Vec<WorkflowStepInput>,
}

#[derive(serde::Deserialize)]
pub struct WorkflowStepInput {
    pub order: i32,
    pub agent_role: String,
    pub prompt_template: String,
    pub description: String,
}

impl From<WorkflowStepInput> for WorkflowStep {
    fn from(input: WorkflowStepInput) -> Self {
        WorkflowStep {
            order: input.order,
            agent_role: input.agent_role,
            prompt_template: input.prompt_template,
            description: input.description,
        }
    }
}

#[tauri::command]
pub async fn list_analysis_workflows(
    db: State<'_, Database>,
    company_id: String,
) -> Result<Vec<AnalysisWorkflow>> {
    let conn = db.get_connection()?;
    analysis::list_workflows(&conn, &company_id)
}

#[tauri::command]
pub async fn get_analysis_workflow(
    db: State<'_, Database>,
    id: String,
) -> Result<AnalysisWorkflow> {
    validate_id_format(&id, "AnalysisWorkflow")?;
    let conn = db.get_connection()?;
    analysis::get_workflow(&conn, &id)
}

#[tauri::command]
pub async fn create_analysis_workflow(
    db: State<'_, Database>,
    input: CreateWorkflowInput,
) -> Result<AnalysisWorkflow> {
    validate_required_string(&input.company_id, "company_id")?;
    validate_required_string(&input.name, "name")?;

    if input.steps.is_empty() {
        return Err(AppError::validation("At least one step is required"));
    }

    let conn = db.get_connection()?;
    let steps: Vec<WorkflowStep> = input.steps.into_iter().map(WorkflowStep::from).collect();
    analysis::create_workflow(
        &conn,
        &input.company_id,
        &input.name,
        input.description.as_deref(),
        &steps,
    )
}

#[tauri::command]
pub async fn delete_analysis_workflow(
    db: State<'_, Database>,
    id: String,
) -> Result<()> {
    validate_id_format(&id, "AnalysisWorkflow")?;
    let conn = db.get_connection()?;

    // Check workflow exists
    let _ = analysis::get_workflow(&conn, &id)
        .map_err(|_| AppError::not_found("Analysis workflow not found"))?;

    conn.execute("DELETE FROM analysis_workflows WHERE id = ?", [&id])
        .map_err(AppError::Database)?;

    Ok(())
}

// ============ Run Commands ============

#[tauri::command]
pub async fn list_analysis_runs(
    db: State<'_, Database>,
    company_id: String,
) -> Result<Vec<AnalysisRun>> {
    let conn = db.get_connection()?;
    analysis::list_runs(&conn, &company_id)
}

#[tauri::command]
pub async fn get_analysis_run(
    db: State<'_, Database>,
    id: String,
) -> Result<AnalysisRun> {
    validate_id_format(&id, "AnalysisRun")?;
    let conn = db.get_connection()?;
    analysis::get_run(&conn, &id)
}

#[tauri::command]
pub async fn get_analysis_run_steps(
    db: State<'_, Database>,
    run_id: String,
) -> Result<Vec<AnalysisRunStep>> {
    validate_id_format(&run_id, "AnalysisRun")?;
    let conn = db.get_connection()?;
    analysis::get_run_steps(&conn, &run_id)
}

#[derive(serde::Deserialize)]
pub struct TriggerAnalysisInput {
    pub workflow_id: String,
    pub company_id: String,
    pub triggered_by: Option<String>,
    pub trigger_type: Option<String>,
}

#[tauri::command]
pub async fn trigger_analysis_run(
    db: State<'_, Database>,
    input: TriggerAnalysisInput,
) -> Result<AnalysisRun> {
    validate_id_format(&input.workflow_id, "Workflow")?;
    validate_required_string(&input.company_id, "company_id")?;

    let conn = db.get_connection()?;

    // Verify workflow exists
    let workflow = analysis::get_workflow(&conn, &input.workflow_id)?;

    if !workflow.is_enabled {
        return Err(AppError::validation("Workflow is disabled"));
    }

    let trigger_type = input.trigger_type.unwrap_or_else(|| "manual".to_string());

    // Create the run
    let run = analysis::create_run(
        &conn,
        &input.workflow_id,
        &input.company_id,
        input.triggered_by.as_deref(),
        &trigger_type,
    )?;

    Ok(run)
}

// ============ Issue Extraction Commands ============

#[derive(serde::Deserialize)]
pub struct ExtractIssuesInput {
    pub company_id: String,
    pub report_content: String,
    pub analysis_run_id: String,
}

#[derive(serde::Serialize)]
pub struct ExtractedIssue {
    pub title: String,
    pub description: String,
    pub priority: String,
}

#[tauri::command]
pub async fn extract_issues_from_report(
    db: State<'_, Database>,
    input: ExtractIssuesInput,
) -> Result<Vec<ExtractedIssue>> {
    validate_required_string(&input.company_id, "company_id")?;
    validate_required_string(&input.report_content, "report_content")?;

    let conn = db.get_connection()?;

    let issues = analysis::extract_issues_from_report(
        &conn,
        &input.company_id,
        &input.report_content,
        &input.analysis_run_id,
    )?;

    Ok(issues
        .into_iter()
        .map(|(title, description, priority)| ExtractedIssue {
            title,
            description,
            priority,
        })
        .collect())
}
