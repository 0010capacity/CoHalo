use tauri::State;
use uuid::Uuid;
use crate::db::Database;
use crate::error::Result;
use crate::models::Meeting;

#[derive(serde::Deserialize)]
pub struct CreateMeeting {
    pub company_id: String,
    pub title: String,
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
pub async fn create_meeting(db: State<'_, Database>, input: CreateMeeting) -> Result<Meeting> {
    let conn = db.get_connection()?;
    let id = Uuid::new_v4().to_string();
    let now = chrono::Utc::now().to_rfc3339();

    conn.execute(
        "INSERT INTO meetings (id, company_id, title, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?)",
        rusqlite::params![id, input.company_id, input.title, now, now],
    )?;

    let meeting = conn.query_row(
        "SELECT * FROM meetings WHERE id = ?",
        [&id],
        |row| Meeting::from_row(row)
    )?;

    Ok(meeting)
}
