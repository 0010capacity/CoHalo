use std::sync::Arc;
use tauri::State;
use uuid::Uuid;
use chrono::Utc;
use crate::db::Database;
use crate::error::{AppError, Result};
use crate::models::{
    HeartbeatRun, HeartbeatRunEvent, AgentRuntimeState, AgentTaskSession,
    CreateHeartbeatRunEvent,
};
use crate::runtime::ProcessRegistry;

/// Run info for an issue (returned by get_heartbeat_runs_for_issue)
#[derive(Debug, Clone, serde::Serialize)]
pub struct RunForIssue {
    pub run_id: String,
    pub status: String,
    pub agent_id: String,
    pub started_at: Option<String>,
    pub finished_at: Option<String>,
    pub created_at: String,
    pub invocation_source: Option<String>,
    pub usage_json: Option<String>,
    pub result_json: Option<String>,
}

/// Issue info for a run (returned by get_issues_for_run)
#[derive(Debug, Clone, serde::Serialize)]
pub struct IssueForRun {
    pub issue_id: String,
    pub identifier: Option<String>,
    pub title: String,
    pub status: String,
    pub priority: String,
}

/// Get heartbeat runs for a company or agent
#[tauri::command]
pub async fn get_heartbeat_runs(
    db: State<'_, Database>,
    company_id: String,
    agent_id: Option<String>,
    limit: Option<i32>,
) -> Result<Vec<HeartbeatRun>> {
    let conn = db.get_connection()?;
    let limit = limit.unwrap_or(50);

    if let Some(aid) = agent_id {
        let mut stmt = conn.prepare(
            "SELECT * FROM heartbeat_runs WHERE company_id = ? AND agent_id = ? ORDER BY created_at DESC LIMIT ?"
        )?;
        let runs = stmt.query_map(rusqlite::params![company_id, aid, limit], |row| HeartbeatRun::from_row(row))?;
        runs.collect::<std::result::Result<Vec<_>, _>>().map_err(AppError::from)
    } else {
        let mut stmt = conn.prepare(
            "SELECT * FROM heartbeat_runs WHERE company_id = ? ORDER BY created_at DESC LIMIT ?"
        )?;
        let runs = stmt.query_map(rusqlite::params![company_id, limit], |row| HeartbeatRun::from_row(row))?;
        runs.collect::<std::result::Result<Vec<_>, _>>().map_err(AppError::from)
    }
}

/// Get a single heartbeat run
#[tauri::command]
pub async fn get_heartbeat_run(
    db: State<'_, Database>,
    id: String,
) -> Result<HeartbeatRun> {
    let conn = db.get_connection()?;
    let mut stmt = conn.prepare("SELECT * FROM heartbeat_runs WHERE id = ?")?;
    stmt.query_row([&id], |row| HeartbeatRun::from_row(row))
        .map_err(|_| AppError::NotFound(format!("Heartbeat run not found: {}", id)))
}

/// Get events for a heartbeat run
#[tauri::command]
pub async fn get_heartbeat_run_events(
    db: State<'_, Database>,
    run_id: String,
    after_seq: Option<i32>,
    limit: Option<i32>,
) -> Result<Vec<HeartbeatRunEvent>> {
    let conn = db.get_connection()?;
    let limit = limit.unwrap_or(100);

    if let Some(seq) = after_seq {
        let mut stmt = conn.prepare(
            "SELECT * FROM heartbeat_run_events WHERE run_id = ? AND seq > ? ORDER BY seq ASC LIMIT ?"
        )?;
        let events = stmt.query_map(rusqlite::params![run_id, seq, limit], |row| HeartbeatRunEvent::from_row(row))?;
        events.collect::<std::result::Result<Vec<_>, _>>().map_err(AppError::from)
    } else {
        let mut stmt = conn.prepare(
            "SELECT * FROM heartbeat_run_events WHERE run_id = ? ORDER BY seq ASC LIMIT ?"
        )?;
        let events = stmt.query_map(rusqlite::params![run_id, limit], |row| HeartbeatRunEvent::from_row(row))?;
        events.collect::<std::result::Result<Vec<_>, _>>().map_err(AppError::from)
    }
}

/// Cancel a running heartbeat run
#[tauri::command]
pub async fn cancel_heartbeat_run(
    db: State<'_, Database>,
    registry: State<'_, Arc<ProcessRegistry>>,
    id: String,
) -> Result<()> {
    let conn = db.get_connection()?;

    // Get the run
    let mut stmt = conn.prepare("SELECT status FROM heartbeat_runs WHERE id = ?")?;
    let status: String = stmt.query_row([&id], |row| row.get(0))
        .map_err(|_| AppError::NotFound(format!("Heartbeat run not found: {}", id)))?;

    if status != "running" && status != "pending" {
        return Err(AppError::validation(format!("Cannot cancel run with status: {}", status)));
    }

    // Try to cancel the process if it's running
    let _ = registry.cancel(&id);

    // Update status
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "UPDATE heartbeat_runs SET status = 'cancelled', completed_at = ? WHERE id = ?",
        rusqlite::params![now, id],
    )?;

    Ok(())
}

/// Get agent runtime state
#[tauri::command]
pub async fn get_agent_runtime_state(
    db: State<'_, Database>,
    agent_id: String,
) -> Result<Option<AgentRuntimeState>> {
    let conn = db.get_connection()?;
    let mut stmt = conn.prepare("SELECT * FROM agent_runtime_state WHERE agent_id = ?")?;

    match stmt.query_row([&agent_id], |row| AgentRuntimeState::from_row(row)) {
        Ok(state) => Ok(Some(state)),
        Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
        Err(e) => Err(AppError::from(e)),
    }
}

/// Reset agent session
#[tauri::command]
pub async fn reset_agent_session(
    db: State<'_, Database>,
    agent_id: String,
    task_key: Option<String>,
) -> Result<()> {
    let conn = db.get_connection()?;

    if let Some(tk) = task_key {
        // Delete specific task session
        conn.execute(
            "DELETE FROM agent_task_sessions WHERE agent_id = ? AND task_key = ?",
            rusqlite::params![agent_id, tk],
        )?;
    } else {
        // Delete all task sessions for agent
        conn.execute(
            "DELETE FROM agent_task_sessions WHERE agent_id = ?",
            [&agent_id],
        )?;

        // Clear runtime state session params
        conn.execute(
            "UPDATE agent_runtime_state SET session_params = NULL, updated_at = ? WHERE agent_id = ?",
            rusqlite::params![Utc::now().to_rfc3339(), agent_id],
        )?;
    }

    Ok(())
}

/// Get agent task sessions
#[tauri::command]
pub async fn get_agent_task_sessions(
    db: State<'_, Database>,
    agent_id: String,
) -> Result<Vec<AgentTaskSession>> {
    let conn = db.get_connection()?;
    let mut stmt = conn.prepare(
        "SELECT * FROM agent_task_sessions WHERE agent_id = ? ORDER BY last_used_at DESC"
    )?;

    let sessions = stmt.query_map([&agent_id], |row| AgentTaskSession::from_row(row))?;
    sessions.collect::<std::result::Result<Vec<_>, _>>()
        .map_err(AppError::from)
}

/// Set agent task session
#[tauri::command]
pub async fn set_agent_task_session(
    db: State<'_, Database>,
    agent_id: String,
    task_key: String,
    session_params: String,
    display_id: Option<String>,
) -> Result<AgentTaskSession> {
    let conn = db.get_connection()?;
    let id = Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();

    conn.execute(
        "INSERT INTO agent_task_sessions (id, agent_id, task_key, session_params, display_id, last_used_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(agent_id, task_key) DO UPDATE SET
           session_params = excluded.session_params,
           display_id = excluded.display_id,
           last_used_at = excluded.last_used_at",
        rusqlite::params![id, agent_id, task_key, session_params, display_id, now, now],
    )?;

    // Fetch the session
    let mut stmt = conn.prepare(
        "SELECT * FROM agent_task_sessions WHERE agent_id = ? AND task_key = ?"
    )?;
    stmt.query_row(rusqlite::params![agent_id, task_key], |row| AgentTaskSession::from_row(row))
        .map_err(AppError::from)
}

/// Create a heartbeat run event
#[tauri::command]
pub async fn create_heartbeat_run_event(
    db: State<'_, Database>,
    input: CreateHeartbeatRunEvent,
) -> Result<HeartbeatRunEvent> {
    let conn = db.get_connection()?;
    let id = Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();

    // Get next seq number
    let seq: i32 = conn.query_row(
        "SELECT COALESCE(MAX(seq), 0) + 1 FROM heartbeat_run_events WHERE run_id = ?",
        [&input.run_id],
        |row| row.get(0),
    )?;

    conn.execute(
        "INSERT INTO heartbeat_run_events (id, run_id, seq, event_type, stream, content, payload, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        rusqlite::params![
            id,
            input.run_id,
            seq,
            input.event_type,
            input.stream,
            input.content,
            input.payload,
            now
        ],
    )?;

    Ok(HeartbeatRunEvent {
        id,
        run_id: input.run_id,
        seq,
        event_type: input.event_type,
        stream: input.stream,
        content: input.content,
        payload: input.payload,
        created_at: Utc::now(),
    })
}

/// Get heartbeat runs for an issue via its checkout_run_id and execution_run_id
#[tauri::command]
pub async fn get_heartbeat_runs_for_issue(
    db: State<'_, Database>,
    issue_id: String,
) -> Result<Vec<RunForIssue>> {
    let conn = db.get_connection()?;

    // First get the issue to find its run IDs
    let issue: Option<(Option<String>, Option<String>)> = conn.query_row(
        "SELECT checkout_run_id, execution_run_id FROM issues WHERE id = ?",
        [&issue_id],
        |row| Ok((row.get(0)?, row.get(1)?)),
    ).ok();

    let mut runs: Vec<RunForIssue> = Vec::new();

    if let Some((Some(checkout_rid), execution_rid)) = issue {
        // Get checkout run if exists
        if let Ok(run) = get_run_for_id(&conn, &checkout_rid) {
            runs.push(run);
        }
        // Get execution run if exists and different from checkout
        if let Some(ref exec_rid) = execution_rid {
            if exec_rid != &checkout_rid {
                if let Ok(run) = get_run_for_id(&conn, exec_rid) {
                    runs.push(run);
                }
            }
        }
    } else if let Some((None, execution_rid)) = issue {
        // Only execution run exists
        if let Some(ref exec_rid) = execution_rid {
            if let Ok(run) = get_run_for_id(&conn, exec_rid) {
                runs.push(run);
            }
        }
    }

    Ok(runs)
}

fn get_run_for_id(conn: &rusqlite::Connection, run_id: &str) -> Result<RunForIssue> {
    let mut stmt = conn.prepare(
        "SELECT id, status, agent_id, started_at, finished_at, created_at,
                invocation_source, usage_json, result_json
         FROM heartbeat_runs WHERE id = ?"
    )?;

    stmt.query_row([run_id], |row| {
        Ok(RunForIssue {
            run_id: row.get(0)?,
            status: row.get(1)?,
            agent_id: row.get(2)?,
            started_at: row.get(3)?,
            finished_at: row.get(4)?,
            created_at: row.get(5)?,
            invocation_source: row.get(6)?,
            usage_json: row.get(7)?,
            result_json: row.get(8)?,
        })
    }).map_err(AppError::from)
}

/// Get issues associated with a heartbeat run (via checkout_run_id or execution_run_id)
#[tauri::command]
pub async fn get_issues_for_run(
    db: State<'_, Database>,
    run_id: String,
) -> Result<Vec<IssueForRun>> {
    let conn = db.get_connection()?;

    let mut stmt = conn.prepare(
        "SELECT id, identifier, title, status, priority
         FROM issues
         WHERE checkout_run_id = ? OR execution_run_id = ?
         ORDER BY created_at DESC"
    )?;

    let issues = stmt.query_map(rusqlite::params![&run_id, &run_id], |row| {
        Ok(IssueForRun {
            issue_id: row.get(0)?,
            identifier: row.get(1)?,
            title: row.get(2)?,
            status: row.get(3)?,
            priority: row.get(4)?,
        })
    })?.collect::<std::result::Result<Vec<_>, _>>()?;

    Ok(issues)
}

/// Live run info for an issue (returned by get_live_runs_for_issue)
#[derive(Debug, Clone, serde::Serialize)]
pub struct LiveRunForIssue {
    pub id: String,
    pub status: String,
    #[serde(rename = "invocationSource")]
    pub invocation_source: Option<String>,
    #[serde(rename = "triggerDetail")]
    pub trigger_detail: Option<String>,
    #[serde(rename = "startedAt")]
    pub started_at: Option<String>,
    #[serde(rename = "finishedAt")]
    pub finished_at: Option<String>,
    #[serde(rename = "createdAt")]
    pub created_at: String,
    #[serde(rename = "agentId")]
    pub agent_id: String,
    #[serde(rename = "agentName")]
    pub agent_name: String,
    #[serde(rename = "adapterType")]
    pub adapter_type: String,
    #[serde(rename = "issueId")]
    pub issue_id: Option<String>,
}

/// Get live (non-terminal) runs for an issue
#[tauri::command]
pub async fn get_live_runs_for_issue(
    db: State<'_, Database>,
    issue_id: String,
) -> Result<Vec<LiveRunForIssue>> {
    let conn = db.get_connection()?;

    let mut stmt = conn.prepare(
        "SELECT hr.id, hr.status, hr.invocation_source, hr.started_at, hr.finished_at, hr.created_at,
                hr.agent_id, a.name, a.adapter_type
         FROM heartbeat_runs hr
         INNER JOIN agents a ON hr.agent_id = a.id
         INNER JOIN issues i ON i.checkout_run_id = hr.id OR i.execution_run_id = hr.id
         WHERE i.id = ? AND hr.status IN ('running', 'pending')
         ORDER BY hr.created_at DESC"
    )?;

    let runs = stmt.query_map([&issue_id], |row| {
        Ok(LiveRunForIssue {
            id: row.get(0)?,
            status: row.get(1)?,
            invocation_source: row.get(2)?,
            trigger_detail: None,
            started_at: row.get(3)?,
            finished_at: row.get(4)?,
            created_at: row.get(5)?,
            agent_id: row.get(6)?,
            agent_name: row.get(7)?,
            adapter_type: row.get(8)?,
            issue_id: Some(issue_id.clone()),
        })
    })?.collect::<std::result::Result<Vec<_>, _>>()?;

    Ok(runs)
}

/// Active run for an issue (single running run)
#[tauri::command]
pub async fn get_active_run_for_issue(
    db: State<'_, Database>,
    issue_id: String,
) -> Result<Option<LiveRunForIssue>> {
    let conn = db.get_connection()?;

    let mut stmt = conn.prepare(
        "SELECT hr.id, hr.status, hr.invocation_source, hr.started_at, hr.finished_at, hr.created_at,
                hr.agent_id, a.name, a.adapter_type
         FROM heartbeat_runs hr
         INNER JOIN agents a ON hr.agent_id = a.id
         INNER JOIN issues i ON i.checkout_run_id = hr.id OR i.execution_run_id = hr.id
         WHERE i.id = ? AND hr.status = 'running'
         ORDER BY hr.created_at DESC
         LIMIT 1"
    )?;

    let run = stmt.query_row([&issue_id], |row| {
        Ok(LiveRunForIssue {
            id: row.get(0)?,
            status: row.get(1)?,
            invocation_source: row.get(2)?,
            trigger_detail: None,
            started_at: row.get(3)?,
            finished_at: row.get(4)?,
            created_at: row.get(5)?,
            agent_id: row.get(6)?,
            agent_name: row.get(7)?,
            adapter_type: row.get(8)?,
            issue_id: Some(issue_id.clone()),
        })
    }).ok();

    Ok(run)
}

/// Get live runs for a company
#[tauri::command]
pub async fn get_live_runs_for_company(
    db: State<'_, Database>,
    company_id: String,
    _min_count: Option<i32>,
) -> Result<Vec<LiveRunForIssue>> {
    let conn = db.get_connection()?;

    let mut stmt = conn.prepare(
        "SELECT hr.id, hr.status, hr.invocation_source, hr.started_at, hr.finished_at, hr.created_at,
                hr.agent_id, a.name, a.adapter_type
         FROM heartbeat_runs hr
         INNER JOIN agents a ON hr.agent_id = a.id
         WHERE hr.company_id = ? AND hr.status IN ('running', 'pending')
         ORDER BY hr.created_at DESC
         LIMIT 50"
    )?;

    let runs = stmt.query_map([&company_id], |row| {
        Ok(LiveRunForIssue {
            id: row.get(0)?,
            status: row.get(1)?,
            invocation_source: row.get(2)?,
            trigger_detail: None,
            started_at: row.get(3)?,
            finished_at: row.get(4)?,
            created_at: row.get(5)?,
            agent_id: row.get(6)?,
            agent_name: row.get(7)?,
            adapter_type: row.get(8)?,
            issue_id: None,
        })
    })?.collect::<std::result::Result<Vec<_>, _>>()?;

    Ok(runs)
}
