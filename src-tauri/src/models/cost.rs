use chrono::{DateTime, Utc};
use rusqlite::Row;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CostEvent {
    pub id: String,
    pub company_id: String,
    pub agent_id: Option<String>,
    pub heartbeat_run_id: Option<String>,
    pub provider: String,
    pub model: String,
    pub billing_type: String,
    pub input_tokens: i32,
    pub output_tokens: i32,
    pub cache_read_tokens: i32,
    pub cache_creation_tokens: i32,
    pub cost_cents: i32,
    pub currency: String,
    pub context_window: Option<i32>,
    pub max_output_tokens: Option<i32>,
    pub created_at: DateTime<Utc>,
}

impl CostEvent {
    pub fn from_row(row: &Row) -> Result<Self, rusqlite::Error> {
        Ok(Self {
            id: row.get("id")?,
            company_id: row.get("company_id")?,
            agent_id: row.get("agent_id")?,
            heartbeat_run_id: row.get("heartbeat_run_id")?,
            provider: row.get("provider")?,
            model: row.get("model")?,
            billing_type: row.get("billing_type")?,
            input_tokens: row.get::<_, i32>("input_tokens").unwrap_or(0),
            output_tokens: row.get::<_, i32>("output_tokens").unwrap_or(0),
            cache_read_tokens: row.get::<_, i32>("cache_read_tokens").unwrap_or(0),
            cache_creation_tokens: row.get::<_, i32>("cache_creation_tokens").unwrap_or(0),
            cost_cents: row.get::<_, i32>("cost_cents").unwrap_or(0),
            currency: row.get("currency").unwrap_or_else(|_| "usd".to_string()),
            context_window: row.get("context_window")?,
            max_output_tokens: row.get("max_output_tokens")?,
            created_at: row
                .get::<_, String>("created_at")
                .map(|s| DateTime::parse_from_rfc3339(&s)
                    .map(|dt| dt.with_timezone(&Utc))
                    .unwrap_or_else(|_| Utc::now()))
                .unwrap_or_else(|_| Utc::now()),
        })
    }
}

/// Cost summary matching frontend CostSummary interface
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct CostSummary {
    pub company_id: String,
    pub spend_cents: i32,
    pub budget_cents: i32,
    pub utilization_percent: f64,
}

/// Cost by agent matching frontend CostByAgent interface
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct CostByAgent {
    pub agent_id: String,
    pub agent_name: Option<String>,
    pub agent_status: Option<String>,
    pub cost_cents: i32,
    pub input_tokens: i32,
    pub output_tokens: i32,
    pub api_run_count: i32,
    pub subscription_run_count: i32,
}

/// Cost by provider breakdown
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct CostByProvider {
    pub provider: String,
    pub model: String,
    pub cost_cents: i32,
    pub input_tokens: i32,
    pub output_tokens: i32,
    pub event_count: i32,
}

/// Cost by project matching frontend CostByProject interface
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct CostByProject {
    pub project_id: String,
    pub project_name: Option<String>,
    pub cost_cents: i32,
    pub input_tokens: i32,
    pub output_tokens: i32,
    pub event_count: i32,
}
