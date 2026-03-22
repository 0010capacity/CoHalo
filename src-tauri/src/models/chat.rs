use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatMessage {
    pub id: String,
    pub company_id: String,
    pub agent_id: Option<String>,
    pub role: String,
    pub content: String,
    pub parent_id: Option<String>,
    pub created_at: DateTime<Utc>,
}

impl ChatMessage {
    pub fn from_row(row: &rusqlite::Row) -> rusqlite::Result<Self> {
        Ok(ChatMessage {
            id: row.get::<_, String>("id")?,
            company_id: row.get::<_, String>("company_id")?,
            agent_id: row.get::<_, Option<String>>("agent_id")?,
            role: row.get::<_, String>("role")?,
            content: row.get::<_, String>("content")?,
            parent_id: row.get::<_, Option<String>>("parent_id")?,
            created_at: row.get::<_, String>("created_at")?.parse().unwrap_or_else(|_| Utc::now()),
        })
    }
}
