use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use ts_rs::TS;

/// A wakeup request for an agent
#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct AgentWakeupRequest {
    pub id: String,
    pub company_id: String,
    pub agent_id: String,
    pub source: String,
    pub trigger_detail: Option<String>,
    pub reason: Option<String>,
    pub payload: Option<String>,
    pub status: String,
    pub coalesced_count: i32,
    pub idempotency_key: Option<String>,
    pub run_id: Option<String>,
    pub requested_at: DateTime<Utc>,
    pub claimed_at: Option<DateTime<Utc>>,
    pub finished_at: Option<DateTime<Utc>>,
    pub error: Option<String>,
}

/// Input for creating a wakeup request
#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct CreateWakeupRequest {
    #[serde(rename = "companyId")]
    pub company_id: String,
    #[serde(rename = "agentId")]
    pub agent_id: String,
    pub source: String,
    #[serde(rename = "triggerDetail")]
    pub trigger_detail: Option<String>,
    pub reason: Option<String>,
    pub payload: Option<String>,
    #[serde(rename = "idempotencyKey")]
    pub idempotency_key: Option<String>,
}

/// Result of creating a wakeup request
#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct WakeupRequestResult {
    pub status: String,  // "created", "coalesced", "skipped"
    #[serde(rename = "requestId")]
    pub request_id: Option<String>,
    pub message: Option<String>,
}

/// Result of processing a wakeup request
#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct WakeupProcessResult {
    #[serde(rename = "requestId")]
    pub request_id: String,
    #[serde(rename = "agentId")]
    pub agent_id: String,
    pub status: String,  // "started", "skipped", "failed"
    #[serde(rename = "runId")]
    pub run_id: Option<String>,
    pub error: Option<String>,
}

impl AgentWakeupRequest {
    pub fn from_row(row: &rusqlite::Row) -> rusqlite::Result<Self> {
        Ok(AgentWakeupRequest {
            id: row.get("id")?,
            company_id: row.get("company_id")?,
            agent_id: row.get("agent_id")?,
            source: row.get("source")?,
            trigger_detail: row.get("trigger_detail")?,
            reason: row.get("reason")?,
            payload: row.get("payload")?,
            status: row.get("status")?,
            coalesced_count: row.get::<_, Option<i32>>("coalesced_count")?.unwrap_or(0),
            idempotency_key: row.get("idempotency_key")?,
            run_id: row.get("run_id")?,
            requested_at: row.get::<_, String>("requested_at")?
                .parse()
                .unwrap_or_else(|_| Utc::now()),
            claimed_at: row.get::<_, Option<String>>("claimed_at")?
                .and_then(|s| s.parse().ok()),
            finished_at: row.get::<_, Option<String>>("finished_at")?
                .and_then(|s| s.parse().ok()),
            error: row.get("error")?,
        })
    }
}
