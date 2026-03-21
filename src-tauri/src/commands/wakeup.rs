use std::sync::Arc;
use tauri::State;
use uuid::Uuid;
use chrono::Utc;
use crate::db::Database;
use crate::error::{AppError, Result};
use crate::models::{AgentWakeupRequest, CreateWakeupRequest, WakeupRequestResult};
use crate::runtime::ProcessRegistry;

/// Request an agent wakeup
#[tauri::command]
pub async fn request_agent_wakeup(
    db: State<'_, Database>,
    input: CreateWakeupRequest,
) -> Result<WakeupRequestResult> {
    let conn = db.get_connection()?;

    // Check for idempotency key match
    if let Some(ref key) = input.idempotency_key {
        let mut stmt = conn.prepare(
            "SELECT id FROM agent_wakeup_requests
             WHERE agent_id = ? AND idempotency_key = ? AND status = 'queued'"
        )?;
        let exists: bool = stmt.exists(rusqlite::params![input.agent_id, key])?;

        if exists {
            return Ok(WakeupRequestResult {
                status: "skipped".to_string(),
                request_id: None,
                message: Some("Duplicate request with matching idempotency key".to_string()),
            });
        }
    }

    // Check for existing queued request for this agent
    let mut stmt = conn.prepare(
        "SELECT id, coalesced_count FROM agent_wakeup_requests
         WHERE agent_id = ? AND status = 'queued'"
    )?;

    let existing = stmt.query_row([&input.agent_id], |row| {
        Ok((row.get::<_, String>(0)?, row.get::<_, i32>(1)?))
    }).ok();

    if let Some((existing_id, count)) = existing {
        // Coalesce: increment count and update
        conn.execute(
            "UPDATE agent_wakeup_requests SET coalesced_count = ? WHERE id = ?",
            rusqlite::params![count + 1, existing_id],
        )?;

        return Ok(WakeupRequestResult {
            status: "coalesced".to_string(),
            request_id: Some(existing_id),
            message: Some(format!("Coalesced with existing request ({} coalesced)", count + 1)),
        });
    }

    // Create new request
    let id = Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();

    conn.execute(
        "INSERT INTO agent_wakeup_requests
         (id, company_id, agent_id, source, trigger_detail, reason, payload, status, idempotency_key, requested_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'queued', ?, ?)",
        rusqlite::params![
            id,
            input.company_id,
            input.agent_id,
            input.source,
            input.trigger_detail,
            input.reason,
            input.payload,
            input.idempotency_key,
            now
        ],
    )?;

    Ok(WakeupRequestResult {
        status: "created".to_string(),
        request_id: Some(id),
        message: None,
    })
}

/// Get wakeup requests for an agent
#[tauri::command]
pub async fn get_wakeup_requests(
    db: State<'_, Database>,
    agent_id: String,
    status: Option<String>,
    limit: Option<i32>,
) -> Result<Vec<AgentWakeupRequest>> {
    let conn = db.get_connection()?;
    let limit = limit.unwrap_or(50);

    let requests = if let Some(s) = status {
        let mut stmt = conn.prepare(
            "SELECT * FROM agent_wakeup_requests
             WHERE agent_id = ? AND status = ?
             ORDER BY requested_at DESC LIMIT ?"
        )?;
        let rows = stmt.query_map(rusqlite::params![agent_id, s, limit], |row| AgentWakeupRequest::from_row(row))?;
        rows.collect::<std::result::Result<Vec<_>, _>>().map_err(AppError::from)?
    } else {
        let mut stmt = conn.prepare(
            "SELECT * FROM agent_wakeup_requests
             WHERE agent_id = ?
             ORDER BY requested_at DESC LIMIT ?"
        )?;
        let rows = stmt.query_map(rusqlite::params![agent_id, limit], |row| AgentWakeupRequest::from_row(row))?;
        rows.collect::<std::result::Result<Vec<_>, _>>().map_err(AppError::from)?
    };

    Ok(requests)
}

/// Get pending wakeup requests for a company
#[tauri::command]
pub async fn get_pending_wakeup_requests(
    db: State<'_, Database>,
    company_id: String,
    limit: Option<i32>,
) -> Result<Vec<AgentWakeupRequest>> {
    let conn = db.get_connection()?;
    let limit = limit.unwrap_or(100);

    let mut stmt = conn.prepare(
        "SELECT * FROM agent_wakeup_requests
         WHERE company_id = ? AND status = 'queued'
         ORDER BY requested_at ASC LIMIT ?"
    )?;

    let rows = stmt.query_map(rusqlite::params![company_id, limit], |row| AgentWakeupRequest::from_row(row))?;
    rows.collect::<std::result::Result<Vec<_>, _>>().map_err(AppError::from)
}

/// Claim a wakeup request (mark as processing)
#[tauri::command]
pub async fn claim_wakeup_request(
    db: State<'_, Database>,
    id: String,
) -> Result<AgentWakeupRequest> {
    let conn = db.get_connection()?;
    let now = Utc::now().to_rfc3339();

    let affected = conn.execute(
        "UPDATE agent_wakeup_requests SET status = 'processing', claimed_at = ? WHERE id = ? AND status = 'queued'",
        rusqlite::params![now, id],
    )?;

    if affected == 0 {
        return Err(AppError::NotFound(format!("Wakeup request not found or already claimed: {}", id)));
    }

    let mut stmt = conn.prepare("SELECT * FROM agent_wakeup_requests WHERE id = ?")?;
    stmt.query_row([&id], |row| AgentWakeupRequest::from_row(row))
        .map_err(AppError::from)
}

/// Complete a wakeup request
#[tauri::command]
pub async fn complete_wakeup_request(
    db: State<'_, Database>,
    id: String,
    run_id: Option<String>,
    error: Option<String>,
) -> Result<()> {
    let conn = db.get_connection()?;
    let now = Utc::now().to_rfc3339();
    let status = if error.is_some() { "failed" } else { "completed" };

    conn.execute(
        "UPDATE agent_wakeup_requests SET status = ?, run_id = ?, finished_at = ?, error = ? WHERE id = ?",
        rusqlite::params![status, run_id, now, error, id],
    )?;

    Ok(())
}

/// Cancel a wakeup request
#[tauri::command]
pub async fn cancel_wakeup_request(
    db: State<'_, Database>,
    id: String,
) -> Result<()> {
    let conn = db.get_connection()?;
    let now = Utc::now().to_rfc3339();

    conn.execute(
        "UPDATE agent_wakeup_requests SET status = 'cancelled', finished_at = ? WHERE id = ? AND status = 'queued'",
        rusqlite::params![now, id],
    )?;

    Ok(())
}

/// Result of processing a single wakeup request
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct WakeupProcessResult {
    pub request_id: String,
    pub agent_id: String,
    pub status: String,  // "started", "skipped", "failed"
    pub run_id: Option<String>,
    pub error: Option<String>,
}

/// Process the wakeup queue for a company
/// This will claim and start processing pending wakeup requests
/// Returns results for each request processed
#[tauri::command]
pub async fn process_wakeup_queue(
    db: State<'_, Database>,
    registry: State<'_, Arc<ProcessRegistry>>,
    adapters: State<'_, std::sync::Arc<crate::adapters::AdapterRegistry>>,
    company_id: String,
    limit: Option<i32>,
) -> Result<Vec<WakeupProcessResult>> {
    let conn = db.get_connection()?;
    let limit = limit.unwrap_or(10);
    let mut results = Vec::new();

    // Get pending requests
    let mut stmt = conn.prepare(
        "SELECT id, agent_id, source, trigger_detail, payload FROM agent_wakeup_requests
         WHERE company_id = ? AND status = 'queued'
         ORDER BY requested_at ASC LIMIT ?"
    )?;

    let pending: Vec<(String, String, String, Option<String>, Option<String>)> = stmt
        .query_map(rusqlite::params![company_id, limit], |row| {
            Ok((
                row.get(0)?,
                row.get(1)?,
                row.get(2)?,
                row.get(3)?,
                row.get(4)?,
            ))
        })?
        .collect::<std::result::Result<Vec<_>, _>>()?;

    // Drop the statement to release the connection borrow
    drop(stmt);

    for (request_id, agent_id, _source, _trigger_detail, payload) in pending {
        // Try to claim the request
        let now = Utc::now().to_rfc3339();
        let affected = conn.execute(
            "UPDATE agent_wakeup_requests SET status = 'processing', claimed_at = ? WHERE id = ? AND status = 'queued'",
            rusqlite::params![now, request_id],
        )?;

        if affected == 0 {
            // Already claimed by another process
            results.push(WakeupProcessResult {
                request_id,
                agent_id,
                status: "skipped".to_string(),
                run_id: None,
                error: Some("Already claimed".to_string()),
            });
            continue;
        }

        // Check if agent is already running
        let agent_status: Option<String> = {
            let mut stmt = conn.prepare(
                "SELECT status FROM agent_runtime_state WHERE agent_id = ?"
            )?;
            stmt.query_row([&agent_id], |row| row.get(0)).ok()
        };

        if let Some(ref status) = agent_status {
            if status == "running" {
                // Put request back in queue
                conn.execute(
                    "UPDATE agent_wakeup_requests SET status = 'queued', claimed_at = NULL WHERE id = ?",
                    [&request_id],
                )?;
                results.push(WakeupProcessResult {
                    request_id,
                    agent_id,
                    status: "skipped".to_string(),
                    run_id: None,
                    error: Some("Agent already running".to_string()),
                });
                continue;
            }
        }

        // Get agent details
        let agent = match conn.query_row(
            "SELECT id, company_id, name, adapter_type, adapter_config, system_prompt FROM agents WHERE id = ?",
            [&agent_id],
            |row| Ok(crate::models::Agent {
                id: row.get(0)?,
                company_id: row.get(1)?,
                name: row.get(2)?,
                role: String::new(),
                title: None,
                icon: None,
                status: String::new(),
                reports_to: None,
                capabilities: None,
                system_prompt: row.get(5)?,
                adapter_type: row.get(3)?,
                adapter_config: serde_json::from_str(&row.get::<_, String>(4)?).unwrap_or_default(),
                runtime_config: std::collections::HashMap::new(),
                budget_monthly_cents: 0,
                spent_monthly_cents: 0,
                permissions: std::collections::HashMap::new(),
                last_heartbeat_at: None,
                metadata: None,
                created_at: chrono::Utc::now(),
                updated_at: chrono::Utc::now(),
            }),
        ) {
            Ok(a) => a,
            Err(e) => {
                conn.execute(
                    "UPDATE agent_wakeup_requests SET status = 'failed', finished_at = ?, error = ? WHERE id = ?",
                    rusqlite::params![now, format!("Agent not found: {}", e), request_id],
                )?;
                results.push(WakeupProcessResult {
                    request_id,
                    agent_id,
                    status: "failed".to_string(),
                    run_id: None,
                    error: Some(format!("Agent not found: {}", e)),
                });
                continue;
            }
        };

        // Get adapter
        let adapter = match adapters.get_adapter(&agent.adapter_type) {
            Some(a) => a,
            None => {
                conn.execute(
                    "UPDATE agent_wakeup_requests SET status = 'failed', finished_at = ?, error = ? WHERE id = ?",
                    rusqlite::params![now, format!("Adapter not found: {}", agent.adapter_type), request_id],
                )?;
                results.push(WakeupProcessResult {
                    request_id,
                    agent_id,
                    status: "failed".to_string(),
                    run_id: None,
                    error: Some(format!("Adapter not found: {}", agent.adapter_type)),
                });
                continue;
            }
        };

        // Parse adapter config
        let adapter_config: crate::adapters::AdapterConfig = serde_json::from_value(
            serde_json::to_value(&agent.adapter_config).unwrap_or(serde_json::json!({}))
        ).unwrap_or_default();

        // Get workspace path
        let workspace_path: String = conn.query_row(
            "SELECT workspace_path FROM companies WHERE id = ?",
            [&agent.company_id],
            |row| Ok(row.get::<_, Option<String>>(0)?.unwrap_or_else(|| ".".to_string())),
        ).unwrap_or_else(|_| ".".to_string());

        // Generate run ID
        let run_id = Uuid::new_v4().to_string();

        // Update runtime state
        let runtime_state_id = Uuid::new_v4().to_string();
        conn.execute(
            "INSERT INTO agent_runtime_state (id, agent_id, company_id, status, current_run_id, updated_at, created_at)
             VALUES (?, ?, ?, 'running', ?, ?, ?)
             ON CONFLICT(agent_id) DO UPDATE SET status = 'running', current_run_id = ?, updated_at = ?",
            rusqlite::params![
                runtime_state_id,
                agent_id,
                agent.company_id,
                run_id,
                now,
                now,
                run_id,
                now
            ],
        )?;

        // Build execution context
        let input = payload.clone();
        let ctx = crate::adapters::AdapterExecutionContext {
            agent_id: agent.id.clone(),
            company_id: agent.company_id.clone(),
            run_id: run_id.clone(),
            workspace_path,
            env: adapter_config.env.clone().unwrap_or_default(),
            model: adapter_config.model.clone(),
            system_prompt: agent.system_prompt.clone(),
            input,
            session_params: None,
            task_key: None,
        };

        // Build process config
        let process_config = adapter.build_config(&ctx, &adapter_config);

        // Spawn the process
        match registry.spawn(
            run_id.clone(),
            agent.company_id.clone(),
            agent.id.clone(),
            process_config,
        ) {
            Ok(_) => {
                // Create heartbeat run record
                conn.execute(
                    "INSERT INTO heartbeat_runs (id, company_id, agent_id, status, invocation_source, wakeup_request_id, started_at, created_at)
                     VALUES (?, ?, ?, 'running', 'wakeup', ?, ?, ?)",
                    rusqlite::params![run_id, agent.company_id, agent.id, request_id, now, now],
                )?;

                // Update wakeup request with run_id
                conn.execute(
                    "UPDATE agent_wakeup_requests SET run_id = ? WHERE id = ?",
                    rusqlite::params![run_id, request_id],
                )?;

                results.push(WakeupProcessResult {
                    request_id,
                    agent_id,
                    status: "started".to_string(),
                    run_id: Some(run_id),
                    error: None,
                });
            }
            Err(e) => {
                conn.execute(
                    "UPDATE agent_wakeup_requests SET status = 'failed', finished_at = ?, error = ? WHERE id = ?",
                    rusqlite::params![now, e.to_string(), request_id],
                )?;
                conn.execute(
                    "UPDATE agent_runtime_state SET status = 'idle', current_run_id = NULL WHERE agent_id = ?",
                    [&agent_id],
                )?;
                results.push(WakeupProcessResult {
                    request_id,
                    agent_id,
                    status: "failed".to_string(),
                    run_id: None,
                    error: Some(e.to_string()),
                });
            }
        }
    }

    Ok(results)
}
