use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Meeting {
    pub id: String,
    pub company_id: String,
    pub title: String,
    pub status: String,
    pub started_at: Option<DateTime<Utc>>,
    pub ended_at: Option<DateTime<Utc>>,
    pub summary: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MeetingParticipant {
    pub id: String,
    pub meeting_id: String,
    pub agent_id: String,
    pub joined_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MeetingMessage {
    pub id: String,
    pub meeting_id: String,
    pub agent_id: Option<String>,
    pub content: String,
    pub created_at: DateTime<Utc>,
}

impl Meeting {
    pub fn from_row(row: &rusqlite::Row) -> rusqlite::Result<Self> {
        Ok(Meeting {
            id: row.get::<_, String>("id")?,
            company_id: row.get::<_, String>("company_id")?,
            title: row.get::<_, String>("title")?,
            status: row.get::<_, String>("status")?,
            started_at: row.get::<_, Option<String>>("started_at")?.and_then(|s| s.parse().ok()),
            ended_at: row.get::<_, Option<String>>("ended_at")?.and_then(|s| s.parse().ok()),
            summary: row.get::<_, Option<String>>("summary")?,
            created_at: row.get::<_, String>("created_at")?.parse().unwrap_or_else(|_| Utc::now()),
            updated_at: row.get::<_, String>("updated_at")?.parse().unwrap_or_else(|_| Utc::now()),
        })
    }
}
