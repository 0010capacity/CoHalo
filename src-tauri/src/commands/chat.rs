use tauri::State;
use uuid::Uuid;
use crate::db::Database;
use crate::error::Result;
use crate::models::ChatMessage;

#[derive(serde::Deserialize)]
pub struct CreateChatMessage {
    pub company_id: String,
    pub agent_id: Option<String>,
    pub role: String,
    pub content: String,
    pub parent_id: Option<String>,
}

#[tauri::command]
pub async fn get_chat_messages(db: State<'_, Database>, company_id: String) -> Result<Vec<ChatMessage>> {
    let conn = db.get_connection()?;
    let mut stmt = conn.prepare(
        "SELECT * FROM chat_messages WHERE company_id = ? ORDER BY created_at ASC"
    )?;

    let messages = stmt.query_map([&company_id], |row| ChatMessage::from_row(row))?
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
