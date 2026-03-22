use rusqlite::Connection;
use uuid::Uuid;
use chrono::Utc;
use log::info;

use crate::error::{AppError, Result};
use crate::models::{
    AnalysisWorkflow, AnalysisRun, AnalysisRunStep,
    WorkflowStep,
};

/// Create a new analysis workflow
pub fn create_workflow(
    conn: &Connection,
    company_id: &str,
    name: &str,
    description: Option<&str>,
    steps: &[WorkflowStep],
) -> Result<AnalysisWorkflow> {
    let id = Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    let steps_json = serde_json::to_string(steps)
        .map_err(|e| AppError::Internal(format!("Failed to serialize steps: {}", e)))?;

    conn.execute(
        "INSERT INTO analysis_workflows (id, company_id, name, description, steps_json, is_enabled, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 1, ?, ?)",
        rusqlite::params![id, company_id, name, description, steps_json, now, now],
    ).map_err(AppError::Database)?;

    conn.query_row(
        "SELECT * FROM analysis_workflows WHERE id = ?",
        [&id],
        |row| AnalysisWorkflow::from_row(row),
    ).map_err(|e| AppError::Internal(format!("Failed to fetch workflow: {}", e)))
}

/// Get all workflows for a company
pub fn list_workflows(conn: &Connection, company_id: &str) -> Result<Vec<AnalysisWorkflow>> {
    let mut stmt = conn.prepare(
        "SELECT * FROM analysis_workflows WHERE company_id = ? ORDER BY created_at DESC"
    ).map_err(AppError::Database)?;

    let workflows = stmt.query_map([company_id], |row| AnalysisWorkflow::from_row(row))
        .map_err(AppError::Database)?
        .filter_map(|r| r.ok())
        .collect();

    Ok(workflows)
}

/// Get a workflow by ID
pub fn get_workflow(conn: &Connection, id: &str) -> Result<AnalysisWorkflow> {
    conn.query_row(
        "SELECT * FROM analysis_workflows WHERE id = ?",
        [id],
        |row| AnalysisWorkflow::from_row(row),
    ).map_err(|_| AppError::NotFound("Analysis workflow not found".to_string()))
}

/// Create a new analysis run
pub fn create_run(
    conn: &Connection,
    workflow_id: &str,
    company_id: &str,
    triggered_by: Option<&str>,
    trigger_type: &str,
) -> Result<AnalysisRun> {
    let id = Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();

    conn.execute(
        "INSERT INTO analysis_runs (id, workflow_id, company_id, status, triggered_by, trigger_type, created_at)
         VALUES (?, ?, ?, 'pending', ?, ?, ?)",
        rusqlite::params![id, workflow_id, company_id, triggered_by, trigger_type, now],
    ).map_err(AppError::Database)?;

    conn.query_row(
        "SELECT * FROM analysis_runs WHERE id = ?",
        [&id],
        |row| AnalysisRun::from_row(row),
    ).map_err(|e| AppError::Internal(format!("Failed to fetch run: {}", e)))
}

/// Update run status
pub fn update_run_status(
    conn: &Connection,
    run_id: &str,
    status: &str,
    error: Option<&str>,
) -> Result<()> {
    let now = Utc::now().to_rfc3339();

    let completed_at = if status == "completed" || status == "failed" {
        Some(now.clone())
    } else {
        None
    };

    conn.execute(
        "UPDATE analysis_runs SET status = ?, error = ?, completed_at = ? WHERE id = ?",
        rusqlite::params![status, error, completed_at, run_id],
    ).map_err(AppError::Database)?;

    Ok(())
}

/// Create a run step
pub fn create_run_step(
    conn: &Connection,
    run_id: &str,
    step_order: i32,
    agent_id: Option<&str>,
    agent_role: Option<&str>,
    prompt: Option<&str>,
) -> Result<AnalysisRunStep> {
    let id = Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();

    conn.execute(
        "INSERT INTO analysis_run_steps (id, run_id, step_order, agent_id, agent_role, prompt, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)",
        rusqlite::params![id, run_id, step_order, agent_id, agent_role, prompt, now],
    ).map_err(AppError::Database)?;

    conn.query_row(
        "SELECT * FROM analysis_run_steps WHERE id = ?",
        [&id],
        |row| AnalysisRunStep::from_row(row),
    ).map_err(|e| AppError::Internal(format!("Failed to fetch run step: {}", e)))
}

/// Update step result
pub fn update_step_result(
    conn: &Connection,
    step_id: &str,
    status: &str,
    result: Option<&str>,
    document_id: Option<&str>,
    error: Option<&str>,
) -> Result<()> {
    let now = Utc::now().to_rfc3339();

    let completed_at = if status == "completed" || status == "failed" {
        Some(now.clone())
    } else {
        None
    };

    conn.execute(
        "UPDATE analysis_run_steps SET status = ?, result = ?, document_id = ?, error = ?, completed_at = ? WHERE id = ?",
        rusqlite::params![status, result, document_id, error, completed_at, step_id],
    ).map_err(AppError::Database)?;

    Ok(())
}

/// Get steps for a run
pub fn get_run_steps(conn: &Connection, run_id: &str) -> Result<Vec<AnalysisRunStep>> {
    let mut stmt = conn.prepare(
        "SELECT * FROM analysis_run_steps WHERE run_id = ? ORDER BY step_order"
    ).map_err(AppError::Database)?;

    let steps = stmt.query_map([run_id], |row| AnalysisRunStep::from_row(row))
        .map_err(AppError::Database)?
        .filter_map(|r| r.ok())
        .collect();

    Ok(steps)
}

/// Get all runs for a company
pub fn list_runs(conn: &Connection, company_id: &str) -> Result<Vec<AnalysisRun>> {
    let mut stmt = conn.prepare(
        "SELECT * FROM analysis_runs WHERE company_id = ? ORDER BY created_at DESC"
    ).map_err(AppError::Database)?;

    let runs = stmt.query_map([company_id], |row| AnalysisRun::from_row(row))
        .map_err(AppError::Database)?
        .filter_map(|r| r.ok())
        .collect();

    Ok(runs)
}

/// Get a run by ID
pub fn get_run(conn: &Connection, id: &str) -> Result<AnalysisRun> {
    conn.query_row(
        "SELECT * FROM analysis_runs WHERE id = ?",
        [id],
        |row| AnalysisRun::from_row(row),
    ).map_err(|_| AppError::NotFound("Analysis run not found".to_string()))
}

/// Extract issues from report content
pub fn extract_issues_from_report(
    _conn: &Connection,
    _company_id: &str,
    report_content: &str,
    _analysis_run_id: &str,
) -> Result<Vec<(String, String, String)>> {
    // Simple extraction logic - looks for lines starting with - [ ] or similar patterns
    // Returns (title, description, priority) tuples
    let mut issues = Vec::new();
    let lines: Vec<&str> = report_content.lines().collect();

    let mut current_issue_title = String::new();
    let mut current_issue_desc = String::new();
    let mut current_priority = "medium".to_string();
    let mut in_issue = false;

    for line in lines {
        let trimmed = line.trim();

        // Check for issue markers like "- [ ]", "- [x]", "*", etc.
        if trimmed.starts_with("- [ ]") || trimmed.starts_with("- [x]") || trimmed.starts_with("- ") {
            // Save previous issue if exists
            if in_issue && !current_issue_title.is_empty() {
                issues.push((current_issue_title.clone(), current_issue_desc.clone(), current_priority.clone()));
            }

            // Parse new issue
            let title = trimmed
                .trim_start_matches('-')
                .trim_start_matches('[')
                .trim_start_matches(|c| c == ' ' || c == 'x' || c == ']')
                .trim();

            current_issue_title = title.to_string();
            current_issue_desc = String::new();
            current_priority = "medium".to_string();
            in_issue = true;
        } else if trimmed.starts_with("**Priority:**") || trimmed.starts_with("Priority:") {
            // Extract priority
            let parts: Vec<&str> = trimmed.split(':').collect();
            if parts.len() > 1 {
                let priority = parts[1].trim().to_lowercase();
                if priority.contains("critical") || priority.contains("high") {
                    current_priority = priority.split_whitespace().next().unwrap_or("high").to_string();
                }
            }
        } else if in_issue && !trimmed.is_empty() && !trimmed.starts_with('#') {
            // Add to description
            if !current_issue_desc.is_empty() {
                current_issue_desc.push('\n');
            }
            current_issue_desc.push_str(trimmed);
        }
    }

    // Don't forget the last issue
    if in_issue && !current_issue_title.is_empty() {
        issues.push((current_issue_title, current_issue_desc, current_priority));
    }

    info!("Extracted {} potential issues from report", issues.len());
    Ok(issues)
}
