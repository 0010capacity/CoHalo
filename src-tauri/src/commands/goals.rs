use tauri::State;
use uuid::Uuid;
use crate::db::Database;
use crate::error::{AppError, Result};
use crate::models::Goal;
use crate::validation::{validate_id_format, validate_required_string, validate_optional_string, validate_percent};

#[derive(serde::Deserialize)]
pub struct CreateGoal {
    pub company_id: String,
    pub name: String,
    pub description: Option<String>,
    pub target_date: Option<String>,
    pub parent_id: Option<String>,
}

#[derive(serde::Deserialize)]
pub struct UpdateGoal {
    pub name: Option<String>,
    pub description: Option<String>,
    pub status: Option<String>,
    pub target_date: Option<String>,
    pub parent_id: Option<String>,
    pub progress_percent: Option<i32>,
    pub progress_note: Option<String>,
    pub status_reason: Option<String>,
}

#[tauri::command]
pub async fn get_goals(db: State<'_, Database>, company_id: String) -> Result<Vec<Goal>> {
    let conn = db.get_connection()?;
    let mut stmt = conn.prepare(
        "SELECT * FROM goals WHERE company_id = ? ORDER BY created_at DESC"
    )?;

    let goals = stmt.query_map([&company_id], |row| Goal::from_row(row))?
        .collect::<std::result::Result<Vec<_>, _>>()?;

    Ok(goals)
}

#[tauri::command]
pub async fn get_goal(db: State<'_, Database>, id: String) -> Result<Goal> {
    validate_id_format(&id, "Goal")?;

    let conn = db.get_connection()?;
    let goal = conn.query_row(
        "SELECT * FROM goals WHERE id = ?",
        [&id],
        |row| Goal::from_row(row),
    ).map_err(|_| AppError::not_found("Goal not found"))?;

    Ok(goal)
}

#[tauri::command]
pub async fn create_goal(db: State<'_, Database>, input: CreateGoal) -> Result<Goal> {
    validate_required_string(&input.company_id, "company_id")?;
    validate_required_string(&input.name, "name")?;
    validate_optional_string(input.description.as_ref(), "description")?;
    validate_optional_string(input.target_date.as_ref(), "target_date")?;

    let conn = db.get_connection()?;
    let id = Uuid::new_v4().to_string();
    let now = chrono::Utc::now().to_rfc3339();

    conn.execute(
        "INSERT INTO goals (id, company_id, name, description, target_date, parent_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        rusqlite::params![id, input.company_id, input.name, input.description, input.target_date, input.parent_id, now, now],
    )?;

    let goal = conn.query_row(
        "SELECT * FROM goals WHERE id = ?",
        [&id],
        |row| Goal::from_row(row)
    )?;

    Ok(goal)
}

#[tauri::command]
pub async fn update_goal(db: State<'_, Database>, id: String, input: UpdateGoal) -> Result<Goal> {
    validate_id_format(&id, "Goal")?;

    // Validate input fields if present
    if let Some(ref name) = input.name {
        validate_required_string(name, "name")?;
    }
    validate_optional_string(input.description.as_ref(), "description")?;
    validate_optional_string(input.status.as_ref(), "status")?;
    validate_optional_string(input.target_date.as_ref(), "target_date")?;
    if let Some(progress) = input.progress_percent {
        validate_percent(progress, "progress_percent")?;
    }

    let conn = db.get_connection()?;

    // Check goal exists
    conn.query_row("SELECT id FROM goals WHERE id = ?", [&id], |row| row.get::<_, String>(0))
        .map_err(|_| AppError::not_found("Goal not found"))?;

    // Build dynamic UPDATE
    let mut set_clauses: Vec<String> = Vec::new();
    let mut params: Vec<Box<dyn rusqlite::types::ToSql>> = Vec::new();

    if let Some(ref name) = input.name {
        set_clauses.push("name = ?".to_string());
        params.push(Box::new(name.clone()));
    }
    if let Some(ref description) = input.description {
        set_clauses.push("description = ?".to_string());
        params.push(Box::new(description.clone()));
    }
    if let Some(ref status) = input.status {
        set_clauses.push("status = ?".to_string());
        params.push(Box::new(status.clone()));
    }
    if let Some(ref target_date) = input.target_date {
        set_clauses.push("target_date = ?".to_string());
        params.push(Box::new(target_date.clone()));
    }
    if let Some(ref parent_id) = input.parent_id {
        set_clauses.push("parent_id = ?".to_string());
        params.push(Box::new(parent_id.clone()));
    }
    if let Some(progress_percent) = input.progress_percent {
        set_clauses.push("progress_percent = ?".to_string());
        params.push(Box::new(progress_percent));
    }
    if let Some(ref progress_note) = input.progress_note {
        set_clauses.push("progress_note = ?".to_string());
        params.push(Box::new(progress_note.clone()));
    }
    if let Some(ref status_reason) = input.status_reason {
        set_clauses.push("status_reason = ?".to_string());
        params.push(Box::new(status_reason.clone()));
    }

    if set_clauses.is_empty() {
        // Nothing to update, return existing goal
        let goal = conn.query_row(
            "SELECT * FROM goals WHERE id = ?",
            [&id],
            |row| Goal::from_row(row),
        )?;
        return Ok(goal);
    }

    set_clauses.push("updated_at = ?".to_string());
    params.push(Box::new(chrono::Utc::now().to_rfc3339()));

    let sql = format!(
        "UPDATE goals SET {} WHERE id = ?",
        set_clauses.join(", ")
    );
    params.push(Box::new(id.clone()));

    let param_refs: Vec<&dyn rusqlite::types::ToSql> = params.iter().map(|p| p.as_ref()).collect();
    conn.execute(&sql, param_refs.as_slice())?;

    let goal = conn.query_row(
        "SELECT * FROM goals WHERE id = ?",
        [&id],
        |row| Goal::from_row(row),
    )?;

    Ok(goal)
}

#[tauri::command]
pub async fn delete_goal(db: State<'_, Database>, id: String) -> Result<()> {
    validate_id_format(&id, "Goal")?;

    let conn = db.get_connection()?;

    // Check goal exists
    conn.query_row("SELECT id FROM goals WHERE id = ?", [&id], |row| row.get::<_, String>(0))
        .map_err(|_| AppError::not_found("Goal not found"))?;

    conn.execute("DELETE FROM goals WHERE id = ?", [&id])?;

    Ok(())
}
