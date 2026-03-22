use tauri::State;
use uuid::Uuid;
use crate::db::Database;
use crate::error::{AppError, Result};
use crate::models::{MessengerChannel, MessengerSession, InboxMessage};

#[derive(serde::Deserialize)]
pub struct UpsertMessengerChannel {
    pub company_id: String,
    pub channel_type: String,
    pub bot_token: String,
    pub webhook_secret: Option<String>,
    pub is_enabled: Option<bool>,
}

#[derive(serde::Deserialize)]
pub struct CreateMessengerSession {
    pub channel_id: String,
    pub chat_id: String,
    pub session_type: String,
    pub session_key: String,
    pub agent_id: Option<String>,
    pub title: Option<String>,
}

#[derive(serde::Deserialize)]
pub struct UpdateMessengerSession {
    pub agent_id: Option<String>,
    pub title: Option<String>,
    pub is_active: Option<bool>,
}

// ── Messenger Channels ──

#[tauri::command]
pub async fn list_messenger_channels(
    db: State<'_, Database>,
    company_id: String,
) -> Result<Vec<MessengerChannel>> {
    let conn = db.get_connection()?;
    let mut stmt = conn.prepare(
        "SELECT id, company_id, channel_type, is_enabled, created_at, updated_at
         FROM messenger_channels WHERE company_id = ? ORDER BY created_at DESC"
    )?;

    let channels = stmt.query_map([&company_id], |row| {
        MessengerChannel::from_row(row)
    })?.collect::<std::result::Result<Vec<_>, _>>()?;

    Ok(channels)
}

#[tauri::command]
pub async fn get_messenger_channel(
    db: State<'_, Database>,
    id: String,
) -> Result<MessengerChannel> {
    let conn = db.get_connection()?;
    let mut stmt = conn.prepare(
        "SELECT id, company_id, channel_type, is_enabled, created_at, updated_at
         FROM messenger_channels WHERE id = ?"
    )?;
    stmt.query_row([&id], |row| MessengerChannel::from_row(row))
        .map_err(AppError::from)
}

#[tauri::command]
pub async fn upsert_messenger_channel(
    db: State<'_, Database>,
    input: UpsertMessengerChannel,
) -> Result<MessengerChannel> {
    let conn = db.get_connection()?;
    let now = chrono::Utc::now().to_rfc3339();

    // Check if channel already exists for this company and type
    let existing_id: Option<String> = conn.query_row(
        "SELECT id FROM messenger_channels WHERE company_id = ? AND channel_type = ?",
        [&input.company_id, &input.channel_type],
        |row| row.get(0),
    ).ok();

    let (id, _is_enabled) = if let Some(existing) = existing_id {
        let enabled = input.is_enabled.unwrap_or(true) as i32;
        conn.execute(
            "UPDATE messenger_channels SET bot_token = ?, webhook_secret = ?, is_enabled = ?, updated_at = ? WHERE id = ?",
            rusqlite::params![input.bot_token, input.webhook_secret, enabled, now, existing],
        )?;
        (existing, enabled != 0)
    } else {
        let new_id = Uuid::new_v4().to_string();
        let enabled = input.is_enabled.unwrap_or(true) as i32;
        conn.execute(
            "INSERT INTO messenger_channels (id, company_id, channel_type, bot_token, webhook_secret, is_enabled, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            rusqlite::params![new_id, input.company_id, input.channel_type, input.bot_token, input.webhook_secret, enabled, now, now],
        )?;
        (new_id, enabled != 0)
    };

    // Fetch the created/updated channel before dropping conn
    let mut stmt = conn.prepare(
        "SELECT id, company_id, channel_type, is_enabled, created_at, updated_at FROM messenger_channels WHERE id = ?"
    )?;
    let channel = stmt.query_row([&id], |row| {
        let id: String = row.get(0)?;
        let company_id: String = row.get(1)?;
        let channel_type: String = row.get(2)?;
        let is_enabled: bool = row.get::<_, i32>(3)? != 0;
        let created_at: String = row.get(4)?;
        let updated_at: String = row.get(5)?;
        Ok(MessengerChannel {
            id,
            company_id,
            channel_type,
            is_enabled,
            created_at,
            updated_at,
        })
    }).map_err(AppError::from)?;

    Ok(channel)
}

#[tauri::command]
pub async fn delete_messenger_channel(
    db: State<'_, Database>,
    id: String,
) -> Result<()> {
    let conn = db.get_connection()?;
    conn.execute("DELETE FROM messenger_channels WHERE id = ?", [&id])?;
    Ok(())
}

// ── Messenger Sessions ──

#[tauri::command]
pub async fn list_messenger_sessions(
    db: State<'_, Database>,
    channel_id: String,
) -> Result<Vec<MessengerSession>> {
    let conn = db.get_connection()?;
    let mut stmt = conn.prepare(
        "SELECT id, channel_id, chat_id, session_type, session_key, agent_id, title, is_active, last_message_at, created_at, updated_at
         FROM messenger_sessions WHERE channel_id = ? ORDER BY last_message_at DESC"
    )?;

    let sessions = stmt.query_map([&channel_id], |row| {
        MessengerSession::from_row(row)
    })?.collect::<std::result::Result<Vec<_>, _>>()?;

    Ok(sessions)
}

#[tauri::command]
pub async fn create_messenger_session(
    db: State<'_, Database>,
    input: CreateMessengerSession,
) -> Result<MessengerSession> {
    let conn = db.get_connection()?;
    let id = Uuid::new_v4().to_string();
    let now = chrono::Utc::now().to_rfc3339();

    conn.execute(
        "INSERT INTO messenger_sessions (id, channel_id, chat_id, session_type, session_key, agent_id, title, is_active, last_message_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)",
        rusqlite::params![
            id, input.channel_id, input.chat_id, input.session_type, input.session_key,
            input.agent_id, input.title, now, now, now
        ],
    )?;

    let mut stmt = conn.prepare(
        "SELECT id, channel_id, chat_id, session_type, session_key, agent_id, title, is_active, last_message_at, created_at, updated_at
         FROM messenger_sessions WHERE id = ?"
    )?;
    stmt.query_row([&id], |row| MessengerSession::from_row(row))
        .map_err(AppError::from)
}

#[tauri::command]
pub async fn update_messenger_session(
    db: State<'_, Database>,
    id: String,
    input: UpdateMessengerSession,
) -> Result<MessengerSession> {
    let conn = db.get_connection()?;
    let now = chrono::Utc::now().to_rfc3339();

    let mut updates = vec!["updated_at = ?".to_string()];
    let mut params: Vec<Box<dyn rusqlite::ToSql>> = vec![Box::new(now.clone())];

    if let Some(ref agent_id) = input.agent_id {
        updates.push("agent_id = ?".to_string());
        params.push(Box::new(agent_id.clone()));
    }
    if let Some(ref title) = input.title {
        updates.push("title = ?".to_string());
        params.push(Box::new(title.clone()));
    }
    if let Some(is_active) = input.is_active {
        updates.push("is_active = ?".to_string());
        params.push(Box::new(is_active as i32));
    }

    params.push(Box::new(id.clone()));

    let sql = format!("UPDATE messenger_sessions SET {} WHERE id = ?", updates.join(", "));
    conn.execute(&sql, rusqlite::params_from_iter(params.iter().map(|p| p.as_ref())))?;

    let mut stmt = conn.prepare(
        "SELECT id, channel_id, chat_id, session_type, session_key, agent_id, title, is_active, last_message_at, created_at, updated_at
         FROM messenger_sessions WHERE id = ?"
    )?;
    stmt.query_row([&id], |row| MessengerSession::from_row(row))
        .map_err(AppError::from)
}

#[tauri::command]
pub async fn delete_messenger_session(
    db: State<'_, Database>,
    id: String,
) -> Result<()> {
    let conn = db.get_connection()?;
    conn.execute("DELETE FROM messenger_sessions WHERE id = ?", [&id])?;
    Ok(())
}

// ── Inbox Messages ──

#[tauri::command]
pub async fn get_inbox_messages(
    db: State<'_, Database>,
    company_id: String,
    limit: Option<i32>,
) -> Result<Vec<InboxMessage>> {
    let conn = db.get_connection()?;
    let limit = limit.unwrap_or(50);

    let mut stmt = conn.prepare(&format!(
        "SELECT id, company_id, channel_id, session_id, message_id, sender_id, sender_name,
                content, is_processed, processed_at, created_at
         FROM inbox_messages
         WHERE company_id = ?
         ORDER BY created_at DESC
         LIMIT {}",
        limit
    ))?;

    let messages = stmt.query_map([&company_id], |row| {
        InboxMessage::from_row(row)
    })?.collect::<std::result::Result<Vec<_>, _>>()?;

    Ok(messages)
}

#[tauri::command]
pub async fn mark_inbox_processed(
    db: State<'_, Database>,
    message_id: String,
) -> Result<()> {
    let conn = db.get_connection()?;
    let now = chrono::Utc::now().to_rfc3339();

    conn.execute(
        "UPDATE inbox_messages SET is_processed = 1, processed_at = ? WHERE id = ?",
        rusqlite::params![now, message_id],
    )?;

    Ok(())
}
