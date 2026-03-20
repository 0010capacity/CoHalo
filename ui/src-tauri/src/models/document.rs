use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CompanyDocument {
    pub id: String,
    pub company_id: String,
    pub title: String,
    pub slug: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DocumentVersion {
    pub id: String,
    pub document_id: String,
    pub content: String,
    pub version: i32,
    pub created_at: DateTime<Utc>,
}

impl CompanyDocument {
    pub fn from_row(row: &rusqlite::Row) -> rusqlite::Result<Self> {
        Ok(CompanyDocument {
            id: row.get::<_, String>("id")?,
            company_id: row.get::<_, String>("company_id")?,
            title: row.get::<_, String>("title")?,
            slug: row.get::<_, Option<String>>("slug")?,
            created_at: row.get::<_, String>("created_at")?.parse().unwrap_or_else(|_| Utc::now()),
            updated_at: row.get::<_, String>("updated_at")?.parse().unwrap_or_else(|_| Utc::now()),
        })
    }
}
