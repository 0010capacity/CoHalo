use tauri::State;
use uuid::Uuid;
use crate::db::Database;
use crate::error::{AppError, Result};
use crate::models::{Approval, ApprovalComment};
use chrono::Utc;

#[derive(serde::Deserialize)]
pub struct CreateApproval {
    pub company_id: String,
    pub request_type: String,
    pub request_data: String,
    pub requested_by_agent_id: Option<String>,
}

#[derive(serde::Deserialize)]
pub struct ReviewApproval {
    pub status: String, // "approved" or "rejected"
    pub comment: Option<String>,
    pub reviewed_by: Option<String>,
}

#[derive(serde::Deserialize)]
pub struct CreateApprovalComment {
    pub approval_id: String,
    pub author_type: String,
    pub author_id: String,
    pub body: String,
}

/// List approvals for a company
#[tauri::command]
pub async fn list_approvals(
    db: State<'_, Database>,
    company_id: String,
    status: Option<String>,
) -> Result<Vec<Approval>> {
    let conn = db.get_connection()?;

    let sql = if status.is_some() {
        "SELECT * FROM approvals WHERE company_id = ? AND status = ? ORDER BY created_at DESC"
    } else {
        "SELECT * FROM approvals WHERE company_id = ? ORDER BY created_at DESC"
    };

    let mut stmt = conn.prepare(sql)?;

    let approvals = if let Some(s) = status {
        stmt.query_map(rusqlite::params![company_id, s], |row| Approval::from_row(row))?
            .collect::<std::result::Result<Vec<_>, _>>()?
    } else {
        stmt.query_map([&company_id], |row| Approval::from_row(row))?
            .collect::<std::result::Result<Vec<_>, _>>()?
    };

    Ok(approvals)
}

/// Get a single approval
#[tauri::command]
pub async fn get_approval(
    db: State<'_, Database>,
    id: String,
) -> Result<Approval> {
    let conn = db.get_connection()?;
    let approval = conn.query_row(
        "SELECT * FROM approvals WHERE id = ?",
        [&id],
        |row| Approval::from_row(row),
    ).map_err(|_| AppError::not_found("Approval not found"))?;

    Ok(approval)
}

/// Create a new approval
#[tauri::command]
pub async fn create_approval(
    db: State<'_, Database>,
    input: CreateApproval,
) -> Result<Approval> {
    let conn = db.get_connection()?;
    let id = Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();

    conn.execute(
        "INSERT INTO approvals (id, company_id, request_type, request_data, requested_by_agent_id, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)",
        rusqlite::params![id, input.company_id, input.request_type, input.request_data, input.requested_by_agent_id, now, now],
    )?;

    let approval = conn.query_row(
        "SELECT * FROM approvals WHERE id = ?",
        [&id],
        |row| Approval::from_row(row),
    )?;

    Ok(approval)
}

/// Review (approve/reject) an approval
#[tauri::command]
pub async fn review_approval(
    db: State<'_, Database>,
    id: String,
    input: ReviewApproval,
) -> Result<Approval> {
    let conn = db.get_connection()?;
    let now = Utc::now().to_rfc3339();

    // Validate status
    if input.status != "approved" && input.status != "rejected" {
        return Err(AppError::validation("Status must be 'approved' or 'rejected'".to_string()));
    }

    // Check approval exists
    conn.query_row("SELECT id FROM approvals WHERE id = ?", [&id], |row| row.get::<_, String>(0))
        .map_err(|_| AppError::not_found("Approval not found"))?;

    conn.execute(
        "UPDATE approvals SET status = ?, comment = ?, reviewed_by = ?, reviewed_at = ?, updated_at = ? WHERE id = ?",
        rusqlite::params![input.status, input.comment, input.reviewed_by, now, now, id],
    )?;

    let approval = conn.query_row(
        "SELECT * FROM approvals WHERE id = ?",
        [&id],
        |row| Approval::from_row(row),
    )?;

    Ok(approval)
}

/// Delete an approval
#[tauri::command]
pub async fn delete_approval(
    db: State<'_, Database>,
    id: String,
) -> Result<()> {
    let conn = db.get_connection()?;

    conn.query_row("SELECT id FROM approvals WHERE id = ?", [&id], |row| row.get::<_, String>(0))
        .map_err(|_| AppError::not_found("Approval not found"))?;

    conn.execute("DELETE FROM approvals WHERE id = ?", [&id])?;
    Ok(())
}

// ── Approval Comments ──

/// List comments for an approval
#[tauri::command]
pub async fn list_approval_comments(
    db: State<'_, Database>,
    approval_id: String,
) -> Result<Vec<ApprovalComment>> {
    let conn = db.get_connection()?;
    let mut stmt = conn.prepare(
        "SELECT * FROM approval_comments WHERE approval_id = ? ORDER BY created_at ASC"
    )?;

    let comments = stmt.query_map([&approval_id], |row| ApprovalComment::from_row(row))?
        .collect::<std::result::Result<Vec<_>, _>>()?;

    Ok(comments)
}

/// Add a comment to an approval
#[tauri::command]
pub async fn create_approval_comment(
    db: State<'_, Database>,
    input: CreateApprovalComment,
) -> Result<ApprovalComment> {
    let conn = db.get_connection()?;
    let id = Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();

    // Check approval exists
    conn.query_row("SELECT id FROM approvals WHERE id = ?", [&input.approval_id], |row| row.get::<_, String>(0))
        .map_err(|_| AppError::not_found("Approval not found"))?;

    conn.execute(
        "INSERT INTO approval_comments (id, approval_id, author_type, author_id, body, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)",
        rusqlite::params![id, input.approval_id, input.author_type, input.author_id, input.body, now, now],
    )?;

    let comment = conn.query_row(
        "SELECT * FROM approval_comments WHERE id = ?",
        [&id],
        |row| ApprovalComment::from_row(row),
    )?;

    Ok(comment)
}

/// Update an approval comment
#[tauri::command]
pub async fn update_approval_comment(
    db: State<'_, Database>,
    id: String,
    body: String,
) -> Result<ApprovalComment> {
    let conn = db.get_connection()?;
    let now = Utc::now().to_rfc3339();

    conn.execute(
        "UPDATE approval_comments SET body = ?, updated_at = ? WHERE id = ?",
        rusqlite::params![body, now, id],
    )?;

    let comment = conn.query_row(
        "SELECT * FROM approval_comments WHERE id = ?",
        [&id],
        |row| ApprovalComment::from_row(row),
    )?;

    Ok(comment)
}

/// Delete an approval comment
#[tauri::command]
pub async fn delete_approval_comment(
    db: State<'_, Database>,
    id: String,
) -> Result<()> {
    let conn = db.get_connection()?;

    conn.query_row("SELECT id FROM approval_comments WHERE id = ?", [&id], |row| row.get::<_, String>(0))
        .map_err(|_| AppError::not_found("Approval comment not found"))?;

    conn.execute("DELETE FROM approval_comments WHERE id = ?", [&id])?;
    Ok(())
}
