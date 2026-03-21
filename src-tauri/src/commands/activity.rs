use tauri::State;
use crate::db::Database;
use crate::error::Result;

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct ActivityEvent {
    pub id: String,
    pub company_id: String,
    pub agent_id: Option<String>,
    pub action: String,
    pub entity_type: String,
    pub entity_id: Option<String>,
    pub metadata: Option<serde_json::Value>,
    pub created_at: String,
}

fn map_activity_row(row: &rusqlite::Row) -> rusqlite::Result<ActivityEvent> {
    Ok(ActivityEvent {
        id: row.get(0)?,
        company_id: row.get(1)?,
        agent_id: row.get(2)?,
        action: row.get(3)?,
        entity_type: row.get(4)?,
        entity_id: row.get(5)?,
        metadata: row.get::<_, Option<String>>(6)?.and_then(|s| serde_json::from_str(&s).ok()),
        created_at: row.get(7)?,
    })
}

#[tauri::command]
pub async fn list_activities(
    db: State<'_, Database>,
    company_id: String,
    limit: Option<i32>,
    entity_type: Option<String>,
) -> Result<Vec<ActivityEvent>> {
    let conn = db.get_connection()?;
    let limit = limit.unwrap_or(100);

    let sql = if entity_type.is_some() {
        "SELECT id, company_id, agent_id, action, entity_type, entity_id, metadata, created_at
         FROM activity_log WHERE company_id = ? AND entity_type = ?
         ORDER BY created_at DESC LIMIT ?"
    } else {
        "SELECT id, company_id, agent_id, action, entity_type, entity_id, metadata, created_at
         FROM activity_log WHERE company_id = ?
         ORDER BY created_at DESC LIMIT ?"
    };

    let mut stmt = conn.prepare(sql)?;

    let events = if let Some(ref et) = entity_type {
        let rows = stmt.query_map(rusqlite::params![company_id, et, limit], map_activity_row)?;
        rows.collect::<std::result::Result<Vec<_>, _>>()?
    } else {
        let rows = stmt.query_map(rusqlite::params![company_id, limit], map_activity_row)?;
        rows.collect::<std::result::Result<Vec<_>, _>>()?
    };

    Ok(events)
}
