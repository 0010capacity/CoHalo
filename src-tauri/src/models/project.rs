use chrono::{DateTime, Utc, NaiveDate};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Project {
    pub id: String,
    pub company_id: String,
    pub goal_id: Option<String>,
    pub name: String,
    pub description: Option<String>,
    pub status: String,
    pub lead_agent_id: Option<String>,
    pub target_date: Option<NaiveDate>,
    pub color: Option<String>,
    pub archived_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateProject {
    pub company_id: String,
    pub name: String,
    pub description: Option<String>,
    pub goal_id: Option<String>,
    pub lead_agent_id: Option<String>,
    pub target_date: Option<String>,
    pub color: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateProject {
    pub name: Option<String>,
    pub description: Option<String>,
    pub status: Option<String>,
    pub goal_id: Option<String>,
    pub lead_agent_id: Option<String>,
    pub target_date: Option<String>,
    pub color: Option<String>,
}

impl Project {
    pub fn from_row(row: &rusqlite::Row) -> rusqlite::Result<Self> {
        Ok(Project {
            id: row.get::<_, String>("id")?,
            company_id: row.get::<_, String>("company_id")?,
            goal_id: row.get::<_, Option<String>>("goal_id")?,
            name: row.get::<_, String>("name")?,
            description: row.get::<_, Option<String>>("description")?,
            status: row.get::<_, String>("status")?,
            lead_agent_id: row.get::<_, Option<String>>("lead_agent_id")?,
            target_date: row.get::<_, Option<String>>("target_date")?
                .and_then(|s| NaiveDate::parse_from_str(&s, "%Y-%m-%d").ok()),
            color: row.get::<_, Option<String>>("color")?,
            archived_at: row.get::<_, Option<String>>("archived_at")?
                .and_then(|s| s.parse().ok()),
            created_at: row.get::<_, String>("created_at")?.parse().unwrap_or_else(|_| Utc::now()),
            updated_at: row.get::<_, String>("updated_at")?.parse().unwrap_or_else(|_| Utc::now()),
        })
    }
}
