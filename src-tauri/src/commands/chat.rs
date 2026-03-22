use tauri::State;
use uuid::Uuid;
use crate::db::Database;
use crate::error::Result;
use crate::models::ChatMessage;

#[derive(serde::Deserialize)]
pub struct CreateChatMessage {
    #[serde(rename = "companyId")]
    pub company_id: String,
    #[serde(rename = "agentId")]
    pub agent_id: Option<String>,
    pub role: String,
    pub content: String,
    #[serde(rename = "parentId")]
    pub parent_id: Option<String>,
}

#[tauri::command]
pub async fn get_chat_messages(db: State<'_, Database>, company_id: String, limit: Option<i32>) -> Result<Vec<ChatMessage>> {
    let conn = db.get_connection()?;
    let limit = limit.unwrap_or(50);

    let mut stmt = conn.prepare(
        "SELECT * FROM chat_messages WHERE company_id = ? ORDER BY created_at DESC LIMIT ?"
    )?;

    let messages = stmt.query_map(rusqlite::params![company_id, limit], |row| ChatMessage::from_row(row))?
        .collect::<std::result::Result<Vec<_>, _>>()?;

    Ok(messages)
}

#[tauri::command]
pub async fn create_chat_message(db: State<'_, Database>, input: CreateChatMessage) -> Result<ChatMessage> {
    let conn = db.get_connection()?;
    let id = Uuid::new_v4().to_string();
    let now = chrono::Utc::now().to_rfc3339();

    conn.execute(
        "INSERT INTO chat_messages (id, company_id, agent_id, role, content, parent_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)",
        rusqlite::params![id, input.company_id, input.agent_id, input.role, input.content, input.parent_id, now],
    )?;

    let message = conn.query_row(
        "SELECT * FROM chat_messages WHERE id = ?",
        [&id],
        |row| ChatMessage::from_row(row)
    )?;

    Ok(message)
}

#[tauri::command]
pub async fn resolve_chat_action(db: State<'_, Database>, message_id: String, decision: String) -> Result<ChatMessage> {
    let conn = db.get_connection()?;
    let now = chrono::Utc::now().to_rfc3339();

    // Update the message (mark as resolved)
    conn.execute(
        "UPDATE chat_messages SET updated_at = ? WHERE id = ?",
        rusqlite::params![now, message_id],
    )?;

    // Create a system message recording the resolution
    let id = Uuid::new_v4().to_string();
    let company_id: String = conn.query_row(
        "SELECT company_id FROM chat_messages WHERE id = ?",
        [&message_id],
        |row| row.get(0),
    )?;

    let resolution_content = format!("Action {} by user", decision);

    conn.execute(
        "INSERT INTO chat_messages (id, company_id, role, content, created_at) VALUES (?, ?, 'system', ?, ?)",
        rusqlite::params![id, company_id, resolution_content, now],
    )?;

    let message = conn.query_row(
        "SELECT * FROM chat_messages WHERE id = ?",
        [&message_id],
        |row| ChatMessage::from_row(row)
    )?;

    Ok(message)
}

#[tauri::command]
pub async fn clear_chat_messages(db: State<'_, Database>, company_id: String) -> Result<serde_json::Value> {
    let conn = db.get_connection()?;

    let count: i32 = conn.query_row(
        "SELECT COUNT(*) FROM chat_messages WHERE company_id = ?",
        [&company_id],
        |row| row.get(0),
    )?;

    conn.execute("DELETE FROM chat_messages WHERE company_id = ?", [&company_id])?;

    Ok(serde_json::json!({ "ok": true, "deletedCount": count }))
}
