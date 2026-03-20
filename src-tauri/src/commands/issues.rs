use tauri::State;
use uuid::Uuid;
use crate::db::Database;
use crate::error::Result;
use crate::models::{Issue, CreateIssue, UpdateIssue};

fn fetch_issue(conn: &rusqlite::Connection, id: &str) -> Result<Issue> {
    let mut stmt = conn.prepare("SELECT * FROM issues WHERE id = ?")?;
    let issue = stmt.query_row([&id], |row| Issue::from_row(row))
        .map_err(|_| crate::error::AppError::NotFound(format!("Issue not found: {}", id)))?;
    Ok(issue)
}

#[tauri::command]
pub async fn get_issues(db: State<'_, Database>, company_id: String) -> Result<Vec<Issue>> {
    let conn = db.get_connection()?;
    let mut stmt = conn.prepare(
        "SELECT * FROM issues WHERE company_id = ? AND hidden_at IS NULL ORDER BY created_at DESC"
    )?;

    let issues = stmt.query_map([&company_id], |row| Issue::from_row(row))?
        .collect::<std::result::Result<Vec<_>, _>>()?;

    Ok(issues)
}

#[tauri::command]
pub async fn get_issue(db: State<'_, Database>, id: String) -> Result<Issue> {
    let conn = db.get_connection()?;
    fetch_issue(&conn, &id)
}

#[tauri::command]
pub async fn create_issue(db: State<'_, Database>, input: CreateIssue) -> Result<Issue> {
    let conn = db.get_connection()?;
    let id = Uuid::new_v4().to_string();
    let now = chrono::Utc::now().to_rfc3339();
    let priority = input.priority.unwrap_or_else(|| "medium".to_string());

    // Get company to generate issue number and identifier
    let company_prefix: String = conn.query_row(
        "SELECT issue_prefix FROM companies WHERE id = ?",
        [&input.company_id],
        |row| row.get(0)
    ).unwrap_or_else(|_| "PAP".to_string());

    let issue_number: i32 = conn.query_row(
        "UPDATE companies SET issue_counter = issue_counter + 1, updated_at = ? WHERE id = ? RETURNING issue_counter",
        [&now, &input.company_id],
        |row| row.get(0)
    ).unwrap_or(1);

    let identifier = format!("{}-{}", company_prefix, issue_number);

    conn.execute(
        "INSERT INTO issues (id, company_id, project_id, goal_id, parent_id, title, description, priority, assignee_agent_id, billing_code, issue_number, identifier, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        rusqlite::params![
            id, input.company_id, input.project_id, input.goal_id, input.parent_id,
            input.title, input.description, priority, input.assignee_agent_id,
            input.billing_code, issue_number, identifier, now, now
        ],
    )?;

    fetch_issue(&conn, &id)
}

#[tauri::command]
pub async fn update_issue(db: State<'_, Database>, id: String, input: UpdateIssue) -> Result<Issue> {
    let conn = db.get_connection()?;
    let now = chrono::Utc::now().to_rfc3339();

    let mut updates = vec!["updated_at = ?"];
    let mut params: Vec<Box<dyn rusqlite::ToSql>> = vec![Box::new(now.clone())];

    if let Some(title) = &input.title {
        updates.push("title = ?");
        params.push(Box::new(title.clone()));
    }
    if let Some(description) = &input.description {
        updates.push("description = ?");
        params.push(Box::new(description.clone()));
    }
    if let Some(status) = &input.status {
        updates.push("status = ?");
        params.push(Box::new(status.clone()));
    }
    if let Some(priority) = &input.priority {
        updates.push("priority = ?");
        params.push(Box::new(priority.clone()));
    }
    if let Some(project_id) = &input.project_id {
        updates.push("project_id = ?");
        params.push(Box::new(project_id.clone()));
    }
    if let Some(goal_id) = &input.goal_id {
        updates.push("goal_id = ?");
        params.push(Box::new(goal_id.clone()));
    }
    if let Some(assignee_agent_id) = &input.assignee_agent_id {
        updates.push("assignee_agent_id = ?");
        params.push(Box::new(assignee_agent_id.clone()));
    }
    if let Some(billing_code) = &input.billing_code {
        updates.push("billing_code = ?");
        params.push(Box::new(billing_code.clone()));
    }

    params.push(Box::new(id.clone()));

    let sql = format!("UPDATE issues SET {} WHERE id = ?", updates.join(", "));
    conn.execute(&sql, rusqlite::params_from_iter(params.iter().map(|p| p.as_ref())))?;

    fetch_issue(&conn, &id)
}

#[tauri::command]
pub async fn delete_issue(db: State<'_, Database>, id: String) -> Result<()> {
    let conn = db.get_connection()?;
    conn.execute("DELETE FROM issues WHERE id = ?", [&id])?;
    Ok(())
}
