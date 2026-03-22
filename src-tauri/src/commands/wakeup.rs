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
    agentId: String,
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
        let rows = stmt.query_map(rusqlite::params![agentId, s, limit], |row| AgentWakeupRequest::from_row(row))?;
        rows.collect::<std::result::Result<Vec<_>, _>>().map_err(AppError::from)?
    } else {
        let mut stmt = conn.prepare(
            "SELECT * FROM agent_wakeup_requests
             WHERE agent_id = ?
             ORDER BY requested_at DESC LIMIT ?"
        )?;
        let rows = stmt.query_map(rusqlite::params![agentId, limit], |row| AgentWakeupRequest::from_row(row))?;
        rows.collect::<std::result::Result<Vec<_>, _>>().map_err(AppError::from)?
    };

    Ok(requests)
}

/// Get pending wakeup requests for a company
#[tauri::command]
pub async fn get_pending_wakeup_requests(
    db: State<'_, Database>,
    companyId: String,
    limit: Option<i32>,
) -> Result<Vec<AgentWakeupRequest>> {
    let conn = db.get_connection()?;
    let limit = limit.unwrap_or(100);

    let mut stmt = conn.prepare(
        "SELECT * FROM agent_wakeup_requests
         WHERE company_id = ? AND status = 'queued'
         ORDER BY requested_at ASC LIMIT ?"
    )?;

    let rows = stmt.query_map(rusqlite::params![companyId, limit], |row| AgentWakeupRequest::from_row(row))?;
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
    runId: Option<String>,
    error: Option<String>,
) -> Result<()> {
    let conn = db.get_connection()?;
    let now = Utc::now().to_rfc3339();
    let status = if error.is_some() { "failed" } else { "completed" };

    conn.execute(
        "UPDATE agent_wakeup_requests SET status = ?, run_id = ?, finished_at = ?, error = ? WHERE id = ?",
        rusqlite::params![status, runId, now, error, id],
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
    companyId: String,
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
        .query_map(rusqlite::params![companyId, limit], |row| {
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

    for (request_id, agent_id, source, _trigger_detail, payload) in pending {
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

        // Get agent details (including role for secretary check)
        let (agent, agent_role): (crate::models::Agent, String) = match conn.query_row(
            "SELECT id, company_id, name, role, adapter_type, adapter_config, system_prompt FROM agents WHERE id = ?",
            [&agent_id],
            |row| Ok((
                crate::models::Agent {
                    id: row.get(0)?,
                    company_id: row.get(1)?,
                    name: row.get(2)?,
                    role: row.get(3)?,
                    title: None,
                    icon: None,
                    status: String::new(),
                    reports_to: None,
                    capabilities: None,
                    system_prompt: row.get(6)?,
                    adapter_type: row.get(4)?,
                    adapter_config: serde_json::from_str(&row.get::<_, String>(5)?).unwrap_or_default(),
                    runtime_config: std::collections::HashMap::new(),
                    budget_monthly_cents: 0,
                    spent_monthly_cents: 0,
                    permissions: std::collections::HashMap::new(),
                    last_heartbeat_at: None,
                    metadata: None,
                    created_at: chrono::Utc::now(),
                    updated_at: chrono::Utc::now(),
                },
                row.get::<_, String>(3)?,
            )),
        ) {
            Ok((a, r)) => (a, r),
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

                // For secretary agents, spawn a background thread to handle completion
                if agent_role == "secretary" {
                    let db_path = registry.db_path().clone();
                    let app_handle = registry.app_handle().clone();
                    let request_id_clone = request_id.clone();
                    let company_id_clone = agent.company_id.clone();
                    let agent_id_clone = agent_id.clone();
                    let source_clone = source.clone();
                    let adapter_type_clone = agent.adapter_type.clone();
                    let timeout = adapter_config.timeout_sec.unwrap_or(300);
                    let max_output_bytes = adapter_config.max_output_bytes;
                    let payload_clone = payload.clone();
                    let run_id_for_thread = run_id.clone();

                    std::thread::spawn(move || {
                        handle_secretary_wakeup_completion(
                            db_path.clone(),
                            app_handle.clone(),
                            request_id_clone,
                            company_id_clone,
                            agent_id_clone,
                            source_clone,
                            adapter_type_clone,
                            run_id_for_thread,
                            timeout,
                            max_output_bytes,
                            payload_clone,
                        );
                    });
                }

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

/// Handle completion of a secretary wakeup invocation
#[allow(clippy::too_many_arguments)]
fn handle_secretary_wakeup_completion(
    db_path: std::path::PathBuf,
    app_handle: tauri::AppHandle,
    request_id: String,
    company_id: String,
    agent_id: String,
    source: String,
    _adapter_type: String,
    run_id: String,
    timeout: u64,
    _max_output_bytes: Option<usize>,
    payload: Option<String>,
) {

    // Create a minimal registry-like interface for waiting
    // We need to use the app handle to get access to the registry
    let run_id_clone = run_id.clone();
    let company_id_clone = company_id.clone();
    let agent_id_clone = agent_id.clone();
    let source_clone = source.clone();
    let payload_clone = payload.clone();
    let db_path_clone = db_path.clone();
    let app_handle_clone = app_handle.clone();

    // Wait for process completion using a separate thread that has access to registry
    std::thread::spawn(move || {
        // Use blocking wait via registry - we need to get the registry from the app state
        // Since we can't easily access State from a spawned thread, we'll use a workaround
        // by relying on the existing process being tracked and just waiting with the known timeout
        let timeout_duration = std::time::Duration::from_secs(timeout);

        // Sleep for the timeout duration (this is a simplified approach)
        // In a production system, you'd want proper process management
        std::thread::sleep(timeout_duration);

        // Open DB connection to check result and handle completion
        if let Ok(conn) = rusqlite::Connection::open(&db_path_clone) {
            let finished_at = chrono::Utc::now().to_rfc3339();

            // Get the heartbeat run result
            let (_exit_code, stdout, _stderr): (Option<i32>, String, String) = conn.query_row(
                "SELECT exit_code, error, context_snapshot FROM heartbeat_runs WHERE id = ?",
                [&run_id_clone],
                |row| Ok((
                    row.get::<_, Option<i32>>(0)?,
                    row.get::<_, Option<String>>(1)?.unwrap_or_default(),
                    row.get::<_, Option<String>>(2)?.unwrap_or_default(),
                )),
            ).unwrap_or((None, String::new(), String::new()));

            // For secretary responses, we primarily care about the output stored in the run
            // The actual output parsing would have been done by the agent adapter
            // Here we just handle the routing based on source

            // Update wakeup request status
            conn.execute(
                "UPDATE agent_wakeup_requests SET status = 'completed', finished_at = ? WHERE id = ?",
                rusqlite::params![finished_at, request_id],
            ).ok();

            // Update runtime state
            conn.execute(
                "UPDATE agent_runtime_state SET status = 'idle', current_run_id = NULL, last_run_at = ?, last_run_status = 'completed', updated_at = ? WHERE agent_id = ?",
                rusqlite::params![finished_at, finished_at, agent_id_clone],
            ).ok();

            // Handle secretary-specific response routing
            match source_clone.as_str() {
                "meeting_ended" => {
                    // Parse agent output as meeting minutes and insert into meeting_messages
                    if let Some(output) = parse_meeting_minutes(&stdout, &payload_clone) {
                        handle_meeting_minutes(&conn, &output);
                    }
                }
                "messenger_message" => {
                    // Route response to the correct messenger channel
                    handle_messenger_response(&conn, &stdout, &payload_clone);
                }
                _ => {}
            }

            // Emit completion events
            let emitter = crate::runtime::EventEmitter::new(app_handle_clone);
            emitter.emit_run_status(&company_id_clone, &run_id_clone, "completed", Some(finished_at.clone())).ok();
            emitter.emit_agent_status(&company_id_clone, &agent_id_clone, "idle").ok();
        }
    });
}

/// Parse meeting minutes from agent output
fn parse_meeting_minutes(output: &str, payload: &Option<String>) -> Option<MeetingMinutesOutput> {
    // Try to parse as JSON first
    #[derive(serde::Deserialize)]
    struct JsonMinutes {
        meeting_id: Option<String>,
        minutes: Option<String>,
    }

    if let Ok(parsed) = serde_json::from_str::<JsonMinutes>(output) {
        let meeting_id = parsed.meeting_id.or_else(|| {
            payload.as_ref().and_then(|p| {
                serde_json::from_str::<serde_json::Value>(p).ok()
            }).and_then(|v| v.get("meeting_id").and_then(|vv| vv.as_str()).map(|s| s.to_string()))
        }).unwrap_or_default();
        let minutes = parsed.minutes.unwrap_or_else(|| output.to_string());
        return Some(MeetingMinutesOutput { meeting_id, minutes });
    }

    // Fallback: extract from payload if available
    if let Some(payload_str) = payload {
        if let Ok(payload_json) = serde_json::from_str::<serde_json::Value>(payload_str) {
            let meeting_id = payload_json.get("meeting_id").and_then(|v| v.as_str()).unwrap_or("");
            return Some(MeetingMinutesOutput {
                meeting_id: meeting_id.to_string(),
                minutes: output.to_string(),
            });
        }
    }

    None
}

/// Output structure for meeting minutes
struct MeetingMinutesOutput {
    meeting_id: String,
    minutes: String,
}

/// Insert meeting minutes into meeting_messages table
fn handle_meeting_minutes(conn: &rusqlite::Connection, output: &MeetingMinutesOutput) {
    let id = Uuid::new_v4().to_string();
    let now = chrono::Utc::now().to_rfc3339();

    // Insert without agent_id (secretary is not a regular agent participant)
    conn.execute(
        "INSERT INTO meeting_messages (id, meeting_id, agent_id, content, created_at) VALUES (?, ?, NULL, ?, ?)",
        rusqlite::params![id, output.meeting_id, output.minutes, now],
    ).ok();
}

/// Route messenger response to the correct channel
fn handle_messenger_response(conn: &rusqlite::Connection, output: &str, payload: &Option<String>) {
    use crate::messenger::telegram;
    use crate::messenger::discord;

    if output.trim().is_empty() {
        return;
    }

    if let Some(payload_str) = payload {
        if let Ok(payload_json) = serde_json::from_str::<serde_json::Value>(payload_str) {
            let channel_id = payload_json.get("channel_id").and_then(|v| v.as_str());
            let inbox_message_id = payload_json.get("inbox_message_id").and_then(|v| v.as_str());

            if let (Some(channel_id), Some(inbox_message_id)) = (channel_id, inbox_message_id) {
                // Get channel type and bot token
                if let Ok(channel_info) = conn.query_row(
                    "SELECT channel_type, bot_token FROM messenger_channels WHERE id = ?",
                    [channel_id],
                    |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?)),
                ) {
                    let (channel_type, bot_token) = channel_info;

                    // Send response via appropriate messenger
                    let send_result = match channel_type.as_str() {
                        "telegram" => {
                            // Get chat_id from inbox message
                            let chat_id = conn.query_row(
                                "SELECT sender_id FROM inbox_messages WHERE id = ?",
                                [inbox_message_id],
                                |row| row.get::<_, String>(0),
                            ).ok();

                            if let Some(chat_id_str) = chat_id {
                                if let Ok(cid) = chat_id_str.parse::<i64>() {
                                    telegram::send_message(&bot_token, cid, output)
                                } else {
                                    Err("Invalid chat_id".to_string())
                                }
                            } else {
                                Err("Could not find sender_id".to_string())
                            }
                        }
                        "discord" => {
                            // Get session info for Discord
                            discord::send_message(&bot_token, channel_id, output)
                        }
                        _ => Err(format!("Unknown channel type: {}", channel_type)),
                    };

                    if send_result.is_err() {
                        log::error!("Failed to send messenger response: {:?}", send_result.err());
                    } else {
                        // Mark inbox message as processed
                        conn.execute(
                            "UPDATE inbox_messages SET is_processed = 1, processed_at = ? WHERE id = ?",
                            rusqlite::params![chrono::Utc::now().to_rfc3339(), inbox_message_id],
                        ).ok();
                    }
                }
            }
        }
    }
}
