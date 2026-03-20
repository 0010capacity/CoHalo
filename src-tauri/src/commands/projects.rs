use tauri::State;
use uuid::Uuid;
use crate::db::Database;
use crate::error::Result;
use crate::models::{Project, CreateProject, UpdateProject};

fn fetch_project(conn: &rusqlite::Connection, id: &str) -> Result<Project> {
    let mut stmt = conn.prepare("SELECT * FROM projects WHERE id = ?")?;
    let project = stmt.query_row([&id], |row| Project::from_row(row))
        .map_err(|_| crate::error::AppError::NotFound(format!("Project not found: {}", id)))?;
    Ok(project)
}

#[tauri::command]
pub async fn get_projects(db: State<'_, Database>, company_id: String) -> Result<Vec<Project>> {
    let conn = db.get_connection()?;
    let mut stmt = conn.prepare(
        "SELECT * FROM projects WHERE company_id = ? AND archived_at IS NULL ORDER BY created_at DESC"
    )?;

    let projects = stmt.query_map([&company_id], |row| Project::from_row(row))?
        .collect::<std::result::Result<Vec<_>, _>>()?;

    Ok(projects)
}

#[tauri::command]
pub async fn get_project(db: State<'_, Database>, id: String) -> Result<Project> {
    let conn = db.get_connection()?;
    fetch_project(&conn, &id)
}

#[tauri::command]
pub async fn create_project(db: State<'_, Database>, input: CreateProject) -> Result<Project> {
    let conn = db.get_connection()?;
    let id = Uuid::new_v4().to_string();
    let now = chrono::Utc::now().to_rfc3339();

    conn.execute(
        "INSERT INTO projects (id, company_id, name, description, goal_id, lead_agent_id, target_date, color, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        rusqlite::params![
            id, input.company_id, input.name, input.description,
            input.goal_id, input.lead_agent_id, input.target_date, input.color, now, now
        ],
    )?;

    fetch_project(&conn, &id)
}

#[tauri::command]
pub async fn update_project(db: State<'_, Database>, id: String, input: UpdateProject) -> Result<Project> {
    let conn = db.get_connection()?;
    let now = chrono::Utc::now().to_rfc3339();

    let mut updates = vec!["updated_at = ?"];
    let mut params: Vec<Box<dyn rusqlite::ToSql>> = vec![Box::new(now.clone())];

    if let Some(name) = &input.name {
        updates.push("name = ?");
        params.push(Box::new(name.clone()));
    }
    if let Some(description) = &input.description {
        updates.push("description = ?");
        params.push(Box::new(description.clone()));
    }
    if let Some(status) = &input.status {
        updates.push("status = ?");
        params.push(Box::new(status.clone()));
    }
    if let Some(goal_id) = &input.goal_id {
        updates.push("goal_id = ?");
        params.push(Box::new(goal_id.clone()));
    }
    if let Some(lead_agent_id) = &input.lead_agent_id {
        updates.push("lead_agent_id = ?");
        params.push(Box::new(lead_agent_id.clone()));
    }
    if let Some(target_date) = &input.target_date {
        updates.push("target_date = ?");
        params.push(Box::new(target_date.clone()));
    }
    if let Some(color) = &input.color {
        updates.push("color = ?");
        params.push(Box::new(color.clone()));
    }

    params.push(Box::new(id.clone()));

    let sql = format!("UPDATE projects SET {} WHERE id = ?", updates.join(", "));
    conn.execute(&sql, rusqlite::params_from_iter(params.iter().map(|p| p.as_ref())))?;

    fetch_project(&conn, &id)
}

#[tauri::command]
pub async fn delete_project(db: State<'_, Database>, id: String) -> Result<()> {
    let conn = db.get_connection()?;
    conn.execute("DELETE FROM projects WHERE id = ?", [&id])?;
    Ok(())
}

#[tauri::command]
pub async fn archive_project(db: State<'_, Database>, id: String) -> Result<Project> {
    let conn = db.get_connection()?;
    let now = chrono::Utc::now().to_rfc3339();
    conn.execute("UPDATE projects SET archived_at = ?, updated_at = ? WHERE id = ?", [&now, &now, &id])?;
    fetch_project(&conn, &id)
}
