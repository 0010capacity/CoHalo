use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Goal {
    pub id: String,
    pub company_id: String,
    pub name: String,
    pub description: Option<String>,
    pub status: String,
    pub target_date: Option<String>,
    pub parent_id: Option<String>,
    pub progress_percent: i32,
    pub progress_note: Option<String>,
    pub status_reason: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

impl Goal {
    pub fn from_row(row: &rusqlite::Row) -> rusqlite::Result<Self> {
        Ok(Goal {
            id: row.get::<_, String>("id")?,
            company_id: row.get::<_, String>("company_id")?,
            name: row.get::<_, String>("name")?,
            description: row.get::<_, Option<String>>("description")?,
            status: row.get::<_, String>("status")?,
            target_date: row.get::<_, Option<String>>("target_date")?,
            parent_id: row.get::<_, Option<String>>("parent_id").unwrap_or(None),
            progress_percent: row.get::<_, Option<i32>>("progress_percent").unwrap_or(Some(0)).unwrap_or(0),
            progress_note: row.get::<_, Option<String>>("progress_note").unwrap_or(None),
            status_reason: row.get::<_, Option<String>>("status_reason").unwrap_or(None),
            created_at: row.get::<_, String>("created_at")?.parse().unwrap_or_else(|_| Utc::now()),
            updated_at: row.get::<_, String>("updated_at")?.parse().unwrap_or_else(|_| Utc::now()),
        })
    }
}
