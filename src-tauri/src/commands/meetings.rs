use tauri::State;
use uuid::Uuid;
use crate::db::Database;
use crate::error::{AppError, Result};
use crate::models::Meeting;

#[derive(serde::Deserialize)]
pub struct CreateMeeting {
    pub company_id: String,
    pub title: String,
}

fn fetch_meeting(conn: &rusqlite::Connection, id: &str) -> Result<Meeting> {
    let mut stmt = conn.prepare("SELECT * FROM meetings WHERE id = ?")?;
    let meeting = stmt.query_row([&id], |row| Meeting::from_row(row))
        .map_err(|_| AppError::NotFound(format!("Meeting not found: {}", id)))?;
    Ok(meeting)
}

#[tauri::command]
pub async fn get_meetings(db: State<'_, Database>, company_id: String) -> Result<Vec<Meeting>> {
    let conn = db.get_connection()?;
    let mut stmt = conn.prepare(
        "SELECT * FROM meetings WHERE company_id = ? ORDER BY created_at DESC"
    )?;

    let meetings = stmt.query_map([&company_id], |row| Meeting::from_row(row))?
        .collect::<std::result::Result<Vec<_>, _>>()?;

    Ok(meetings)
}

#[tauri::command]
pub async fn get_meeting(db: State<'_, Database>, id: String) -> Result<Meeting> {
    let conn = db.get_connection()?;
    fetch_meeting(&conn, &id)
}

#[tauri::command]
pub async fn create_meeting(db: State<'_, Database>, input: CreateMeeting) -> Result<Meeting> {
    let conn = db.get_connection()?;
    let id = Uuid::new_v4().to_string();
    let now = chrono::Utc::now().to_rfc3339();

    conn.execute(
        "INSERT INTO meetings (id, company_id, title, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?)",
        rusqlite::params![id, input.company_id, input.title, now, now],
    )?;

    fetch_meeting(&conn, &id)
}

#[tauri::command]
pub async fn conclude_meeting(db: State<'_, Database>, id: String, summary: String) -> Result<Meeting> {
    let conn = db.get_connection()?;
    let now = chrono::Utc::now().to_rfc3339();

    conn.execute(
        "UPDATE meetings SET status = 'concluded', ended_at = ?, summary = ?, updated_at = ? WHERE id = ?",
        rusqlite::params![now, summary, now, id],
    )?;

    fetch_meeting(&conn, &id)
}

#[tauri::command]
pub async fn cancel_meeting(db: State<'_, Database>, id: String) -> Result<Meeting> {
    let conn = db.get_connection()?;
    let now = chrono::Utc::now().to_rfc3339();

    conn.execute(
        "UPDATE meetings SET status = 'cancelled', ended_at = ?, updated_at = ? WHERE id = ?",
        rusqlite::params![now, now, id],
    )?;

    fetch_meeting(&conn, &id)
}

#[tauri::command]
pub async fn delete_meeting(db: State<'_, Database>, id: String) -> Result<()> {
    let conn = db.get_connection()?;
    conn.execute("DELETE FROM meetings WHERE id = ?", [&id])?;
    Ok(())
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct MeetingMessage {
    pub id: String,
    pub meeting_id: String,
    pub agent_id: Option<String>,
    pub content: String,
    pub created_at: String,
}

#[tauri::command]
pub async fn get_meeting_messages(db: State<'_, Database>, meeting_id: String) -> Result<Vec<MeetingMessage>> {
    let conn = db.get_connection()?;
    let mut stmt = conn.prepare(
        "SELECT id, meeting_id, agent_id, content, created_at FROM meeting_messages WHERE meeting_id = ? ORDER BY created_at ASC"
    )?;

    let messages = stmt.query_map([&meeting_id], |row| {
        Ok(MeetingMessage {
            id: row.get(0)?,
            meeting_id: row.get(1)?,
            agent_id: row.get(2)?,
            content: row.get(3)?,
            created_at: row.get(4)?,
        })
    })?.collect::<std::result::Result<Vec<_>, _>>()?;

    Ok(messages)
}

#[derive(serde::Deserialize)]
pub struct CreateMeetingMessage {
    pub meeting_id: String,
    pub agent_id: Option<String>,
    pub content: String,
}

#[tauri::command]
pub async fn create_meeting_message(db: State<'_, Database>, input: CreateMeetingMessage) -> Result<MeetingMessage> {
    let conn = db.get_connection()?;
    let id = Uuid::new_v4().to_string();
    let now = chrono::Utc::now().to_rfc3339();

    conn.execute(
        "INSERT INTO meeting_messages (id, meeting_id, agent_id, content, created_at) VALUES (?, ?, ?, ?, ?)",
        rusqlite::params![id, input.meeting_id, input.agent_id, input.content, now],
    )?;

    Ok(MeetingMessage {
        id,
        meeting_id: input.meeting_id,
        agent_id: input.agent_id,
        content: input.content,
        created_at: now,
    })
}
