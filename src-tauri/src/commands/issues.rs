use tauri::State;
use uuid::Uuid;
use crate::db::Database;
use crate::error::{AppError, Result};
use crate::models::{Issue, CreateIssue, UpdateIssue, IssueComment, IssueLabel};

fn fetch_issue(conn: &rusqlite::Connection, id: &str) -> Result<Issue> {
    let mut stmt = conn.prepare("SELECT * FROM issues WHERE id = ?")?;
    let issue = stmt.query_row([&id], |row| Issue::from_row(row))
        .map_err(|_| AppError::NotFound(format!("Issue not found: {}", id)))?;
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
    ).map_err(|_| AppError::NotFound(format!("Company not found: {}", input.company_id)))?;

    let issue_number: i32 = conn.query_row(
        "UPDATE companies SET issue_counter = issue_counter + 1, updated_at = ? WHERE id = ? RETURNING issue_counter",
        [&now, &input.company_id],
        |row| row.get(0)
    ).map_err(|_| AppError::NotFound(format!("Failed to increment issue counter for company: {}", input.company_id)))?;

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

// ── Issue Comments ──

#[derive(serde::Deserialize)]
pub struct CreateIssueComment {
    pub issue_id: String,
    pub author_type: String,
    pub author_id: String,
    pub body: String,
}

#[tauri::command]
pub async fn list_issue_comments(db: State<'_, Database>, issue_id: String) -> Result<Vec<IssueComment>> {
    let conn = db.get_connection()?;
    let mut stmt = conn.prepare(
        "SELECT id, issue_id, author_type, author_id, body, created_at, updated_at
         FROM issue_comments WHERE issue_id = ? ORDER BY created_at ASC"
    )?;

    let comments = stmt.query_map([&issue_id], |row| IssueComment::from_row(row))?
        .collect::<std::result::Result<Vec<_>, _>>()?;

    Ok(comments)
}

#[tauri::command]
pub async fn create_issue_comment(db: State<'_, Database>, input: CreateIssueComment) -> Result<IssueComment> {
    let conn = db.get_connection()?;
    let id = Uuid::new_v4().to_string();
    let now = chrono::Utc::now().to_rfc3339();

    conn.execute(
        "INSERT INTO issue_comments (id, issue_id, author_type, author_id, body, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)",
        rusqlite::params![id, input.issue_id, input.author_type, input.author_id, input.body, now, now],
    )?;

    let mut stmt = conn.prepare(
        "SELECT id, issue_id, author_type, author_id, body, created_at, updated_at
         FROM issue_comments WHERE id = ?"
    )?;
    stmt.query_row([&id], |row| IssueComment::from_row(row))
        .map_err(AppError::from)
}

#[tauri::command]
pub async fn update_issue_comment(db: State<'_, Database>, id: String, body: String) -> Result<IssueComment> {
    let conn = db.get_connection()?;
    let now = chrono::Utc::now().to_rfc3339();

    conn.execute(
        "UPDATE issue_comments SET body = ?, updated_at = ? WHERE id = ?",
        rusqlite::params![body, now, id],
    )?;

    let mut stmt = conn.prepare(
        "SELECT id, issue_id, author_type, author_id, body, created_at, updated_at
         FROM issue_comments WHERE id = ?"
    )?;
    stmt.query_row([&id], |row| IssueComment::from_row(row))
        .map_err(AppError::from)
}

#[tauri::command]
pub async fn delete_issue_comment(db: State<'_, Database>, id: String) -> Result<()> {
    let conn = db.get_connection()?;
    conn.execute("DELETE FROM issue_comments WHERE id = ?", [&id])?;
    Ok(())
}

// ── Labels ──

#[derive(serde::Deserialize)]
pub struct CreateLabel {
    pub company_id: String,
    pub name: String,
    pub color: Option<String>,
}

#[tauri::command]
pub async fn list_labels(db: State<'_, Database>, company_id: String) -> Result<Vec<IssueLabel>> {
    let conn = db.get_connection()?;
    let mut stmt = conn.prepare(
        "SELECT id, company_id, name, color, created_at, updated_at
         FROM labels WHERE company_id = ? ORDER BY name ASC"
    )?;

    let labels = stmt.query_map([&company_id], |row| IssueLabel::from_row(row))?
        .collect::<std::result::Result<Vec<_>, _>>()?;

    Ok(labels)
}

#[tauri::command]
pub async fn create_label(db: State<'_, Database>, input: CreateLabel) -> Result<IssueLabel> {
    let conn = db.get_connection()?;
    let id = Uuid::new_v4().to_string();
    let now = chrono::Utc::now().to_rfc3339();
    let color = input.color.unwrap_or_else(|| "#6366f1".to_string());

    conn.execute(
        "INSERT INTO labels (id, company_id, name, color, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)",
        rusqlite::params![id, input.company_id, input.name, color, now, now],
    )?;

    let mut stmt = conn.prepare(
        "SELECT id, company_id, name, color, created_at, updated_at FROM labels WHERE id = ?"
    )?;
    stmt.query_row([&id], |row| IssueLabel::from_row(row))
        .map_err(AppError::from)
}

#[tauri::command]
pub async fn delete_label(db: State<'_, Database>, id: String) -> Result<()> {
    let conn = db.get_connection()?;
    conn.execute("DELETE FROM labels WHERE id = ?", [&id])?;
    Ok(())
}

// ── Issue-Label Assignment ──

#[tauri::command]
pub async fn set_issue_labels(db: State<'_, Database>, issue_id: String, label_ids: Vec<String>) -> Result<Vec<IssueLabel>> {
    let conn = db.get_connection()?;

    // Replace all labels for this issue
    conn.execute("DELETE FROM issue_labels WHERE issue_id = ?", [&issue_id])?;

    for label_id in &label_ids {
        conn.execute(
            "INSERT OR IGNORE INTO issue_labels (issue_id, label_id) VALUES (?, ?)",
            rusqlite::params![issue_id, label_id],
        )?;
    }

    // Return the updated labels
    let mut stmt = conn.prepare(
        "SELECT l.id, l.company_id, l.name, l.color, l.created_at, l.updated_at
         FROM labels l INNER JOIN issue_labels il ON l.id = il.label_id
         WHERE il.issue_id = ? ORDER BY l.name"
    )?;

    let rows = stmt.query_map([&issue_id], |row| IssueLabel::from_row(row))?;
    rows.collect::<std::result::Result<Vec<_>, _>>()
        .map_err(AppError::from)
}

#[tauri::command]
pub async fn get_issue_labels(db: State<'_, Database>, issue_id: String) -> Result<Vec<IssueLabel>> {
    let conn = db.get_connection()?;
    let mut stmt = conn.prepare(
        "SELECT l.id, l.company_id, l.name, l.color, l.created_at, l.updated_at
         FROM labels l INNER JOIN issue_labels il ON l.id = il.label_id
         WHERE il.issue_id = ? ORDER BY l.name"
    )?;

    let rows = stmt.query_map([&issue_id], |row| IssueLabel::from_row(row))?;
    rows.collect::<std::result::Result<Vec<_>, _>>()
        .map_err(AppError::from)
}

// ── Issue Read States ──

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct IssueReadState {
    pub issue_id: String,
    pub read_at: String,
}

#[tauri::command]
pub async fn mark_issue_read(db: State<'_, Database>, issue_id: String) -> Result<IssueReadState> {
    let conn = db.get_connection()?;
    let now = chrono::Utc::now().to_rfc3339();

    conn.execute(
        "INSERT INTO issue_read_states (issue_id, read_at) VALUES (?, ?)
         ON CONFLICT(issue_id) DO UPDATE SET read_at = excluded.read_at",
        rusqlite::params![issue_id, now],
    )?;

    Ok(IssueReadState { issue_id, read_at: now })
}

#[tauri::command]
pub async fn mark_all_issues_read(db: State<'_, Database>, company_id: String) -> Result<i32> {
    let conn = db.get_connection()?;
    let now = chrono::Utc::now().to_rfc3339();

    // Mark all non-hidden issues in this company as read
    let affected = conn.execute(
        "INSERT INTO issue_read_states (issue_id, read_at)
         SELECT id, ? FROM issues WHERE company_id = ? AND hidden_at IS NULL
         ON CONFLICT(issue_id) DO UPDATE SET read_at = excluded.read_at",
        rusqlite::params![now, company_id],
    )?;

    Ok(affected as i32)
}

#[tauri::command]
pub async fn get_unread_issue_count(db: State<'_, Database>, company_id: String) -> Result<i32> {
    let conn = db.get_connection()?;

    let count: i32 = conn.query_row(
        "SELECT COUNT(*) FROM issues
         WHERE company_id = ? AND hidden_at IS NULL
         AND id NOT IN (SELECT issue_id FROM issue_read_states)",
        [&company_id],
        |row| row.get(0),
    ).unwrap_or(0);

    Ok(count)
}
