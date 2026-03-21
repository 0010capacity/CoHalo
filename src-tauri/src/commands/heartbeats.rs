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
