use chrono::{DateTime, Utc};
use rusqlite::Row;
use serde::{Deserialize, Serialize};

/// Quota window for tracking usage limits
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct QuotaWindow {
    pub id: String,
    pub company_id: String,
    pub agent_id: Option<String>,
    pub provider: Option<String>,
    pub model: Option<String>,
    pub window_type: String,
    pub window_days: Option<i32>,
    pub window_start: DateTime<Utc>,
    pub window_end: DateTime<Utc>,
    pub limit_cents: i32,
    pub limit_tokens: Option<i32>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

impl QuotaWindow {
    pub fn from_row(row: &Row) -> Result<Self, rusqlite::Error> {
        Ok(Self {
            id: row.get("id")?,
            company_id: row.get("company_id")?,
            agent_id: row.get("agent_id")?,
            provider: row.get("provider")?,
            model: row.get("model")?,
            window_type: row.get("window_type").unwrap_or_else(|_| "daily".to_string()),
            window_days: row.get("window_days")?,
            window_start: row
                .get::<_, String>("window_start")
                .map(|s| DateTime::parse_from_rfc3339(&s)
                    .map(|dt| dt.with_timezone(&Utc))
                    .unwrap_or_else(|_| Utc::now()))
                .unwrap_or_else(|_| Utc::now()),
            window_end: row
                .get::<_, String>("window_end")
                .map(|s| DateTime::parse_from_rfc3339(&s)
                    .map(|dt| dt.with_timezone(&Utc))
                    .unwrap_or_else(|_| Utc::now()))
                .unwrap_or_else(|_| Utc::now()),
            limit_cents: row.get::<_, i32>("limit_cents").unwrap_or(0),
            limit_tokens: row.get("limit_tokens")?,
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

/// Result of checking quota limits
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct QuotaCheckResult {
    pub within_limit: bool,
    pub current_spend_cents: i32,
    pub limit_cents: i32,
    pub current_tokens: Option<i32>,
    pub limit_tokens: Option<i32>,
    pub window_start: String,
    pub window_end: String,
}
