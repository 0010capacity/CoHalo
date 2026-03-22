use chrono::{DateTime, Utc};
use rusqlite::Row;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Approval {
    pub id: String,
    pub company_id: String,
    pub request_type: String,
    pub request_data: String,
    pub status: String,
    pub requested_by_agent_id: Option<String>,
    pub reviewed_by: Option<String>,
    pub reviewed_at: Option<String>,
    pub comment: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

impl Approval {
    pub fn from_row(row: &Row) -> Result<Self, rusqlite::Error> {
        Ok(Self {
            id: row.get("id")?,
            company_id: row.get("company_id")?,
            request_type: row.get("request_type")?,
            request_data: row.get("request_data")?,
            status: row.get("status")?,
            requested_by_agent_id: row.get("requested_by_agent_id")?,
            reviewed_by: row.get("reviewed_by")?,
            reviewed_at: row.get("reviewed_at")?,
            comment: row.get("comment")?,
            created_at: row
                .get::<_, String>("created_at")
                .map(|s| DateTime::parse_from_rfc3339(&s)
                    .map(|dt| dt.with_timezone(&Utc))
                    .unwrap_or_else(|_| Utc::now()))
                .unwrap_or_else(|_| Utc::now()),
            updated_at: row
                .get::<_, String>("updated_at")
                .map(|s| DateTime::parse_from_rfc3339(&s)
                    .map(|dt| dt.with_timezone(&Utc))
                    .unwrap_or_else(|_| Utc::now()))
                .unwrap_or_else(|_| Utc::now()),
        })
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ApprovalComment {
    pub id: String,
    pub approval_id: String,
    pub author_type: String,
    pub author_id: String,
    pub body: String,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

impl ApprovalComment {
    pub fn from_row(row: &Row) -> Result<Self, rusqlite::Error> {
        Ok(Self {
            id: row.get("id")?,
            approval_id: row.get("approval_id")?,
            author_type: row.get("author_type")?,
            author_id: row.get("author_id")?,
            body: row.get("body")?,
            created_at: row
                .get::<_, String>("created_at")
                .map(|s| DateTime::parse_from_rfc3339(&s)
                    .map(|dt| dt.with_timezone(&Utc))
                    .unwrap_or_else(|_| Utc::now()))
                .unwrap_or_else(|_| Utc::now()),
            updated_at: row
                .get::<_, String>("updated_at")
                .map(|s| DateTime::parse_from_rfc3339(&s)
                    .map(|dt| dt.with_timezone(&Utc))
                    .unwrap_or_else(|_| Utc::now()))
                .unwrap_or_else(|_| Utc::now()),
        })
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentConfigRevision {
    pub id: String,
    pub agent_id: String,
    pub config_json: String,
    pub revision_note: Option<String>,
    pub created_by: Option<String>,
    pub created_at: DateTime<Utc>,
}

impl AgentConfigRevision {
    pub fn from_row(row: &Row) -> Result<Self, rusqlite::Error> {
        Ok(Self {
            id: row.get("id")?,
            agent_id: row.get("agent_id")?,
            config_json: row.get("config_json")?,
            revision_note: row.get("revision_note")?,
            created_by: row.get("created_by")?,
            created_at: row
                .get::<_, String>("created_at")
                .map(|s| DateTime::parse_from_rfc3339(&s)
                    .map(|dt| dt.with_timezone(&Utc))
                    .unwrap_or_else(|_| Utc::now()))
                .unwrap_or_else(|_| Utc::now()),
        })
    }
}
