use tauri::State;
use uuid::Uuid;
use crate::db::Database;
use crate::error::{AppError, Result};
use crate::models::ScheduledTask;
use crate::validation::{validate_id_format, validate_required_string};
use crate::scheduler::compute_next_run;

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateScheduledTask {
    pub company_id: String,
    pub project_id: Option<String>,
    pub name: String,
    pub cron_expression: String,
    pub prompt: String,
    pub agent_id: Option<String>,
    pub task_type: Option<String>,
    pub workflow_id: Option<String>,
    pub notifications_json: Option<String>,
}

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateScheduledTask {
    pub name: Option<String>,
    pub cron_expression: Option<String>,
    pub prompt: Option<String>,
    pub enabled: Option<bool>,
    pub project_id: Option<String>,
    pub agent_id: Option<String>,
    pub task_type: Option<String>,
    pub workflow_id: Option<String>,
    pub notifications_json: Option<String>,
}

#[tauri::command]
pub async fn list_scheduled_tasks(db: State<'_, Database>, company_id: String) -> Result<Vec<ScheduledTask>> {
    let conn = db.get_connection()?;
    let mut stmt = conn.prepare(
        "SELECT * FROM scheduled_tasks WHERE company_id = ? ORDER BY created_at DESC"
    )?;

    let tasks = stmt.query_map([&company_id], |row| ScheduledTask::from_row(row))?
        .collect::<std::result::Result<Vec<_>, _>>()?;

    Ok(tasks)
}

#[tauri::command]
pub async fn get_scheduled_task(db: State<'_, Database>, id: String) -> Result<ScheduledTask> {
    validate_id_format(&id, "ScheduledTask")?;

    let conn = db.get_connection()?;
    let task = conn.query_row(
        "SELECT * FROM scheduled_tasks WHERE id = ?",
        [&id],
        |row| ScheduledTask::from_row(row),
    ).map_err(|_| AppError::not_found("Scheduled task not found"))?;

    Ok(task)
}

#[tauri::command]
pub async fn create_scheduled_task(db: State<'_, Database>, input: CreateScheduledTask) -> Result<ScheduledTask> {
    validate_required_string(&input.company_id, "company_id")?;
    validate_required_string(&input.name, "name")?;
    validate_required_string(&input.cron_expression, "cron_expression")?;
    validate_required_string(&input.prompt, "prompt")?;

    // Validate cron expression and compute next_run_at
    let next_run = compute_next_run(&input.cron_expression)
        .map_err(|e| AppError::validation(e))?;
    let next_run_at = next_run.to_rfc3339();

    let task_type = input.task_type.unwrap_or_else(|| "simple".to_string());
    let notifications_json = input.notifications_json.unwrap_or_else(|| "{}".to_string());

    let conn = db.get_connection()?;
    let id = Uuid::new_v4().to_string();
    let now = chrono::Utc::now().to_rfc3339();

    conn.execute(
        "INSERT INTO scheduled_tasks (id, company_id, project_id, name, cron_expression, prompt, agent_id, task_type, workflow_id, notifications_json, enabled, next_run_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)",
        rusqlite::params![id, input.company_id, input.project_id, input.name, input.cron_expression, input.prompt, input.agent_id, task_type, input.workflow_id, notifications_json, next_run_at, now, now],
    )?;

    let task = conn.query_row(
        "SELECT * FROM scheduled_tasks WHERE id = ?",
        [&id],
        |row| ScheduledTask::from_row(row)
    )?;

    Ok(task)
}

#[tauri::command]
pub async fn update_scheduled_task(
    db: State<'_, Database>,
    id: String,
    input: UpdateScheduledTask,
) -> Result<ScheduledTask> {
    validate_id_format(&id, "ScheduledTask")?;

    // Validate input fields if present
    if let Some(ref name) = input.name {
        validate_required_string(name, "name")?;
    }
    if let Some(ref cron_expression) = input.cron_expression {
        validate_required_string(cron_expression, "cron_expression")?;
        // Validate and compute next_run_at
        let _ = compute_next_run(cron_expression)
            .map_err(|e| AppError::validation(e))?;
    }
    if let Some(ref prompt) = input.prompt {
        validate_required_string(prompt, "prompt")?;
    }

    let conn = db.get_connection()?;

    // Check task exists and get current cron_expression
    let current_cron: String = conn.query_row(
        "SELECT cron_expression FROM scheduled_tasks WHERE id = ?",
        [&id],
        |row| row.get(0),
    ).map_err(|_| AppError::not_found("Scheduled task not found"))?;

    // Build dynamic UPDATE
    let mut set_clauses: Vec<String> = Vec::new();
    let mut params: Vec<Box<dyn rusqlite::types::ToSql>> = Vec::new();

    if let Some(ref name) = input.name {
        set_clauses.push("name = ?".to_string());
        params.push(Box::new(name.clone()));
    }
    if let Some(ref cron_expression) = input.cron_expression {
        set_clauses.push("cron_expression = ?".to_string());
        params.push(Box::new(cron_expression.clone()));
        // Recalculate next_run_at when cron changes
        let next_run = compute_next_run(cron_expression)
            .map_err(|e| AppError::validation(e))?;
        let next_run_at = next_run.to_rfc3339();
        set_clauses.push("next_run_at = ?".to_string());
        params.push(Box::new(next_run_at));
    }
    if let Some(ref prompt) = input.prompt {
        set_clauses.push("prompt = ?".to_string());
        params.push(Box::new(prompt.clone()));
    }
    if let Some(enabled) = input.enabled {
        set_clauses.push("enabled = ?".to_string());
        params.push(Box::new(if enabled { 1 } else { 0 }));
        // Recalculate next_run_at when enabling
        if enabled {
            let cron_expr = input.cron_expression.as_ref().unwrap_or(&current_cron);
            let next_run = compute_next_run(cron_expr)
                .map_err(|e| AppError::validation(e))?;
            let next_run_at = next_run.to_rfc3339();
            set_clauses.push("next_run_at = ?".to_string());
            params.push(Box::new(next_run_at));
        }
    }
    if let Some(ref agent_id) = input.agent_id {
        set_clauses.push("agent_id = ?".to_string());
        params.push(Box::new(agent_id.clone()));
    }
    if let Some(ref project_id) = input.project_id {
        set_clauses.push("project_id = ?".to_string());
        params.push(Box::new(project_id.clone()));
    }
    if let Some(ref task_type) = input.task_type {
        set_clauses.push("task_type = ?".to_string());
        params.push(Box::new(task_type.clone()));
    }
    if let Some(ref workflow_id) = input.workflow_id {
        set_clauses.push("workflow_id = ?".to_string());
        params.push(Box::new(workflow_id.clone()));
    }
    if let Some(ref notifications_json) = input.notifications_json {
        set_clauses.push("notifications_json = ?".to_string());
        params.push(Box::new(notifications_json.clone()));
    }

    if set_clauses.is_empty() {
        // Nothing to update, return existing task
        let task = conn.query_row(
            "SELECT * FROM scheduled_tasks WHERE id = ?",
            [&id],
            |row| ScheduledTask::from_row(row),
        )?;
        return Ok(task);
    }

    set_clauses.push("updated_at = ?".to_string());
    params.push(Box::new(chrono::Utc::now().to_rfc3339()));

    let sql = format!(
        "UPDATE scheduled_tasks SET {} WHERE id = ?",
        set_clauses.join(", ")
    );
    params.push(Box::new(id.clone()));

    let param_refs: Vec<&dyn rusqlite::types::ToSql> = params.iter().map(|p| p.as_ref()).collect();
    conn.execute(&sql, param_refs.as_slice())?;

    let task = conn.query_row(
        "SELECT * FROM scheduled_tasks WHERE id = ?",
        [&id],
        |row| ScheduledTask::from_row(row),
    )?;

    Ok(task)
}

#[tauri::command]
pub async fn delete_scheduled_task(db: State<'_, Database>, id: String) -> Result<()> {
    validate_id_format(&id, "ScheduledTask")?;

    let conn = db.get_connection()?;

    // Check task exists
    conn.query_row("SELECT id FROM scheduled_tasks WHERE id = ?", [&id], |row| row.get::<_, String>(0))
        .map_err(|_| AppError::not_found("Scheduled task not found"))?;

    conn.execute("DELETE FROM scheduled_tasks WHERE id = ?", [&id])?;

    Ok(())
}

#[tauri::command]
pub async fn toggle_scheduled_task(
    db: State<'_, Database>,
    id: String,
    enabled: bool,
) -> Result<ScheduledTask> {
    validate_id_format(&id, "ScheduledTask")?;

    let conn = db.get_connection()?;

    // Check task exists and get cron_expression
    let cron_expression: String = conn.query_row(
        "SELECT cron_expression FROM scheduled_tasks WHERE id = ?",
        [&id],
        |row| row.get(0),
    ).map_err(|_| AppError::not_found("Scheduled task not found"))?;

    let now = chrono::Utc::now().to_rfc3339();

    // When enabling, recalculate next_run_at
    if enabled {
        let next_run = compute_next_run(&cron_expression)
            .map_err(|e| AppError::validation(e))?;
        let next_run_at = next_run.to_rfc3339();
        conn.execute(
            "UPDATE scheduled_tasks SET enabled = 1, next_run_at = ?, updated_at = ? WHERE id = ?",
            rusqlite::params![next_run_at, now, id],
        )?;
    } else {
        conn.execute(
            "UPDATE scheduled_tasks SET enabled = 0, updated_at = ? WHERE id = ?",
            rusqlite::params![now, id],
        )?;
    }

    let task = conn.query_row(
        "SELECT * FROM scheduled_tasks WHERE id = ?",
        [&id],
        |row| ScheduledTask::from_row(row),
    )?;

    Ok(task)
}
