use tauri::State;
use uuid::Uuid;
use crate::db::Database;
use crate::error::{AppError, Result};
use crate::models::IssueAttachment;

#[derive(serde::Deserialize)]
pub struct CreateIssueAttachment {
    pub company_id: String,
    pub issue_id: String,
    pub asset_id: String,
    pub issue_comment_id: Option<String>,
    pub provider: Option<String>,
    pub object_key: String,
    pub content_type: Option<String>,
    pub byte_size: Option<i64>,
    pub sha256: Option<String>,
    pub original_filename: Option<String>,
    pub created_by_agent_id: Option<String>,
    pub created_by_user_id: Option<String>,
}

#[tauri::command]
pub async fn list_issue_attachments(
    db: State<'_, Database>,
    issue_id: String,
) -> Result<Vec<IssueAttachment>> {
    let conn = db.get_connection()?;
    let mut stmt = conn.prepare(
        "SELECT id, company_id, issue_id, asset_id, issue_comment_id, provider, object_key,
                content_type, byte_size, sha256, original_filename,
                created_by_agent_id, created_by_user_id, created_at, updated_at
         FROM issue_attachments
         WHERE issue_id = ? AND issue_comment_id IS NULL
         ORDER BY created_at DESC"
    )?;

    let attachments = stmt.query_map([&issue_id], |row| {
        IssueAttachment::from_row(row)
    })?.collect::<std::result::Result<Vec<_>, _>>()?;

    Ok(attachments)
}

#[tauri::command]
pub async fn create_issue_attachment(
    db: State<'_, Database>,
    input: CreateIssueAttachment,
) -> Result<IssueAttachment> {
    let conn = db.get_connection()?;
    let id = Uuid::new_v4().to_string();
    let now = chrono::Utc::now().to_rfc3339();

    let provider = input.provider.unwrap_or_else(|| "local".to_string());
    let content_type = input.content_type.unwrap_or_else(|| "application/octet-stream".to_string());
    let byte_size = input.byte_size.unwrap_or(0);

    conn.execute(
        "INSERT INTO issue_attachments (id, company_id, issue_id, asset_id, issue_comment_id,
         provider, object_key, content_type, byte_size, sha256, original_filename,
         created_by_agent_id, created_by_user_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        rusqlite::params![
            id,
            input.company_id,
            input.issue_id,
            input.asset_id,
            input.issue_comment_id,
            provider,
            input.object_key,
            content_type,
            byte_size,
            input.sha256,
            input.original_filename,
            input.created_by_agent_id,
            input.created_by_user_id,
            now,
            now,
        ],
    )?;

    let mut stmt = conn.prepare(
        "SELECT id, company_id, issue_id, asset_id, issue_comment_id, provider, object_key,
                content_type, byte_size, sha256, original_filename,
                created_by_agent_id, created_by_user_id, created_at, updated_at
         FROM issue_attachments WHERE id = ?"
    )?;
    stmt.query_row([&id], |row| IssueAttachment::from_row(row))
        .map_err(AppError::from)
}

#[tauri::command]
pub async fn delete_issue_attachment(
    db: State<'_, Database>,
    id: String,
) -> Result<()> {
    let conn = db.get_connection()?;
    conn.execute("DELETE FROM issue_attachments WHERE id = ?", [&id])?;
    Ok(())
}
