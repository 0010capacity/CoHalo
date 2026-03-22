use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use ts_rs::TS;

/// A heartbeat run record
#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct HeartbeatRun {
    pub id: String,
    pub company_id: String,
    pub agent_id: String,
    pub status: String,
    pub invocation_source: Option<String>,
    pub wakeup_request_id: Option<String>,
    pub task_key: Option<String>,
    pub exit_code: Option<i32>,
    pub session_id_before: Option<String>,
    pub session_id_after: Option<String>,
    pub usage_json: Option<String>,
    pub cost_cents: i32,
    pub context_snapshot: Option<String>,
    pub started_at: Option<DateTime<Utc>>,
    pub completed_at: Option<DateTime<Utc>>,
    pub error: Option<String>,
    pub created_at: DateTime<Utc>,
}

/// An event within a heartbeat run
#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct HeartbeatRunEvent {
    pub id: String,
    pub run_id: String,
    pub seq: i32,
    pub event_type: String,
    pub stream: Option<String>,
    pub content: Option<String>,
    pub payload: Option<String>,
    pub created_at: DateTime<Utc>,
}

/// Agent runtime state
#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct AgentRuntimeState {
    pub id: String,
    pub agent_id: String,
    pub company_id: String,
    pub status: String,
    pub current_run_id: Option<String>,
    pub last_run_at: Option<DateTime<Utc>>,
    pub last_run_status: Option<String>,
    pub consecutive_failures: i32,
    pub total_runs: i32,
    pub total_cost_cents: i32,
    pub session_params: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

/// Agent task session for conversation continuity
#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct AgentTaskSession {
    pub id: String,
    pub agent_id: String,
    pub task_key: String,
    pub session_params: String,
    pub display_id: Option<String>,
    pub last_used_at: DateTime<Utc>,
    pub created_at: DateTime<Utc>,
}

/// Input for creating a heartbeat run
#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct CreateHeartbeatRun {
    #[serde(rename = "companyId")]
    pub company_id: String,
    #[serde(rename = "agentId")]
    pub agent_id: String,
    #[serde(rename = "invocationSource")]
    pub invocation_source: Option<String>,
    #[serde(rename = "wakeupRequestId")]
    pub wakeup_request_id: Option<String>,
    #[serde(rename = "taskKey")]
    pub task_key: Option<String>,
    #[serde(rename = "contextSnapshot")]
    pub context_snapshot: Option<String>,
}

/// Input for creating a run event
#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct CreateHeartbeatRunEvent {
    #[serde(rename = "runId")]
    pub run_id: String,
    #[serde(rename = "eventType")]
    pub event_type: String,
    pub stream: Option<String>,
    pub content: Option<String>,
    pub payload: Option<String>,
}

impl HeartbeatRun {
    pub fn from_row(row: &rusqlite::Row) -> rusqlite::Result<Self> {
        Ok(HeartbeatRun {
            id: row.get("id")?,
            company_id: row.get("company_id")?,
            agent_id: row.get("agent_id")?,
            status: row.get("status")?,
            invocation_source: row.get("invocation_source")?,
            wakeup_request_id: row.get("wakeup_request_id")?,
            task_key: row.get("task_key")?,
            exit_code: row.get("exit_code")?,
            session_id_before: row.get("session_id_before")?,
            session_id_after: row.get("session_id_after")?,
            usage_json: row.get("usage_json")?,
            cost_cents: row.get::<_, Option<i32>>("cost_cents")?.unwrap_or(0),
            context_snapshot: row.get("context_snapshot")?,
            started_at: row.get::<_, Option<String>>("started_at")?
                .and_then(|s| s.parse().ok()),
            completed_at: row.get::<_, Option<String>>("completed_at")?
                .and_then(|s| s.parse().ok()),
            error: row.get("error")?,
            created_at: row.get::<_, String>("created_at")?
                .parse()
                .unwrap_or_else(|_| Utc::now()),
        })
    }
}

impl HeartbeatRunEvent {
    pub fn from_row(row: &rusqlite::Row) -> rusqlite::Result<Self> {
        Ok(HeartbeatRunEvent {
            id: row.get("id")?,
            run_id: row.get("run_id")?,
            seq: row.get::<_, Option<i32>>("seq")?.unwrap_or(0),
            event_type: row.get("event_type")?,
            stream: row.get("stream")?,
            content: row.get("content")?,
            payload: row.get("payload")?,
            created_at: row.get::<_, String>("created_at")?
                .parse()
                .unwrap_or_else(|_| Utc::now()),
        })
    }
}

impl AgentRuntimeState {
    pub fn from_row(row: &rusqlite::Row) -> rusqlite::Result<Self> {
        Ok(AgentRuntimeState {
            id: row.get("id")?,
            agent_id: row.get("agent_id")?,
            company_id: row.get("company_id")?,
            status: row.get("status")?,
            current_run_id: row.get("current_run_id")?,
            last_run_at: row.get::<_, Option<String>>("last_run_at")?
                .and_then(|s| s.parse().ok()),
            last_run_status: row.get("last_run_status")?,
            consecutive_failures: row.get::<_, Option<i32>>("consecutive_failures")?.unwrap_or(0),
            total_runs: row.get::<_, Option<i32>>("total_runs")?.unwrap_or(0),
            total_cost_cents: row.get::<_, Option<i32>>("total_cost_cents")?.unwrap_or(0),
            session_params: row.get("session_params")?,
            created_at: row.get::<_, String>("created_at")?
                .parse()
                .unwrap_or_else(|_| Utc::now()),
            updated_at: row.get::<_, String>("updated_at")?
                .parse()
                .unwrap_or_else(|_| Utc::now()),
        })
    }
}

impl AgentTaskSession {
    pub fn from_row(row: &rusqlite::Row) -> rusqlite::Result<Self> {
        Ok(AgentTaskSession {
            id: row.get("id")?,
            agent_id: row.get("agent_id")?,
            task_key: row.get("task_key")?,
            session_params: row.get("session_params")?,
            display_id: row.get("display_id")?,
            last_used_at: row.get::<_, String>("last_used_at")?
                .parse()
                .unwrap_or_else(|_| Utc::now()),
            created_at: row.get::<_, String>("created_at")?
                .parse()
                .unwrap_or_else(|_| Utc::now()),
        })
    }
}
