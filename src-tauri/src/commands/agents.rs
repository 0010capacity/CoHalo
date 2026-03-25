use std::sync::Arc;
use tauri::State;
use uuid::Uuid;
use chrono::Utc;
use crate::db::Database;
use crate::error::{AppError, Result};
use crate::models::{Agent, CreateAgent, UpdateAgent, AgentConfigRevision};
use crate::runtime::ProcessRegistry;
use crate::adapters::{AdapterRegistry, AdapterConfig, AdapterExecutionContext, AdapterEnvironmentTest};
use serde::{Deserialize, Serialize};

/// Adapter model information
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AdapterModel {
    pub id: String,
    pub label: String,
}

/// Result from invoking an agent
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InvokeAgentResult {
    pub run_id: String,
    pub agent_id: String,
    pub company_id: String,
    pub status: String,
    pub output: String,
    pub session_id: Option<String>,
    pub usage: Option<crate::adapters::TokenUsage>,
    pub cost_cents: Option<i32>,
    pub error: Option<String>,
}

/// Handle returned when starting an async invocation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InvocationHandle {
    pub run_id: String,
    pub agent_id: String,
    pub company_id: String,
}

/// Status of an ongoing invocation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InvocationStatus {
    pub run_id: String,
    pub agent_id: String,
    pub status: String,  // "pending", "running", "completed", "failed", "cancelled", "timeout"
    pub started_at: String,
    pub completed_at: Option<String>,
    pub result: Option<InvokeAgentResult>,
}

fn fetch_agent(conn: &rusqlite::Connection, id: &str) -> Result<Agent> {
    let mut stmt = conn.prepare("SELECT * FROM agents WHERE id = ?")?;
    let agent = stmt.query_row([&id], |row| Agent::from_row(row))
        .map_err(|_| crate::error::AppError::NotFound(format!("Agent not found: {}", id)))?;
    Ok(agent)
}

/// Prepared data for agent invocation (shared between sync and async invocations)
pub struct PreparedInvocation {
    pub agent: Agent,
    pub adapter_config: AdapterConfig,
    pub workspace_path: String,
    pub session_params: Option<std::collections::HashMap<String, serde_json::Value>>,
    pub run_id: String,
    pub started_at: String,
}

/// Helper to prepare agent invocation (reads DB, generates run ID)
/// This minimizes DB mutex scope by reading all needed data at once
fn prepare_agent_invocation(
    conn: &rusqlite::Connection,
    agent_id: &str,
    task_key: Option<&str>,
    adapter_registry: &Arc<AdapterRegistry>,
) -> Result<PreparedInvocation> {
    let agent = fetch_agent(conn, agent_id)?;

    // Parse adapter config
    let adapter_config: AdapterConfig = serde_json::from_value(
        serde_json::to_value(&agent.adapter_config).unwrap_or(serde_json::json!({}))
    ).unwrap_or_default();

    // Get workspace path from company
    let workspace_path: String = {
        let mut stmt = conn.prepare("SELECT workspace_path FROM companies WHERE id = ?")?;
        stmt.query_row([&agent.company_id], |row| {
            row.get::<_, Option<String>>(0)
        })?.unwrap_or_else(|| ".".to_string())
    };

    // Load session params from task sessions if task_key is provided
    // Use the adapter's codec to deserialize session params
    let session_params: Option<std::collections::HashMap<String, serde_json::Value>> =
        if let Some(tk) = task_key {
            let mut stmt = conn.prepare(
                "SELECT session_params FROM agent_task_sessions WHERE agent_id = ? AND task_key = ?"
            )?;
            let params: Option<String> = stmt.query_row(rusqlite::params![agent_id, tk], |row| row.get(0)).ok();
            params.and_then(|p| {
                // Use the adapter's codec to deserialize
                if let Some(codec) = adapter_registry.get_session_codec(&agent.adapter_type) {
                    codec.deserialize(&p)
                } else {
                    // Fallback to direct JSON parsing if no codec
                    serde_json::from_str(&p).ok()
                }
            })
        } else {
            None
        };

    Ok(PreparedInvocation {
        agent,
        adapter_config,
        workspace_path,
        session_params,
        run_id: Uuid::new_v4().to_string(),
        started_at: Utc::now().to_rfc3339(),
    })
}

/// Update agent runtime state to running status
fn set_agent_running(conn: &rusqlite::Connection, agent_id: &str, company_id: &str, run_id: &str, now: &str) -> Result<()> {
    let runtime_state_id = Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO agent_runtime_state (id, agent_id, company_id, status, current_run_id, updated_at, created_at)
         VALUES (?, ?, ?, 'running', ?, ?, ?)
         ON CONFLICT(agent_id) DO UPDATE SET status = 'running', current_run_id = ?, updated_at = ?",
        rusqlite::params![
            runtime_state_id,
            agent_id,
            company_id,
            run_id,
            now,
            now,
            run_id,
            now
        ],
    )?;
    Ok(())
}

/// Update agent runtime state after completion
fn update_agent_runtime_state(
    conn: &rusqlite::Connection,
    agent_id: &str,
    success: bool,
    cost_cents: i32,
    finished_at: &str,
) -> Result<()> {
    let (consecutive_failures, total_runs, total_cost): (i32, i32, i32) = {
        let mut stmt = conn.prepare(
            "SELECT consecutive_failures, total_runs, total_cost_cents FROM agent_runtime_state WHERE agent_id = ?"
        )?;
        stmt.query_row([agent_id], |row| Ok((
            row.get(0)?,
            row.get(1)?,
            row.get(2)?
        ))).unwrap_or((0, 0, 0))
    };

    let new_failures = if success { 0 } else { consecutive_failures + 1 };
    let new_total_runs = total_runs + 1;
    let new_total_cost = total_cost + cost_cents;

    conn.execute(
        "UPDATE agent_runtime_state SET status = ?, current_run_id = NULL, last_run_at = ?, last_run_status = ?, consecutive_failures = ?, total_runs = ?, total_cost_cents = ?, updated_at = ? WHERE agent_id = ?",
        rusqlite::params![
            if success { "idle" } else { "error" },
            finished_at,
            if success { "completed" } else { "failed" },
            new_failures,
            new_total_runs,
            new_total_cost,
            finished_at,
            agent_id,
        ],
    )?;
    Ok(())
}

#[tauri::command]
pub async fn get_agents(db: State<'_, Database>, company_id: String) -> Result<Vec<Agent>> {
    let conn = db.get_connection()?;
    let mut stmt = conn.prepare(
        "SELECT * FROM agents WHERE company_id = ? ORDER BY created_at DESC"
    )?;

    let agents = stmt.query_map([&company_id], |row| Agent::from_row(row))?
        .collect::<std::result::Result<Vec<_>, _>>()?;

    Ok(agents)
}

#[tauri::command]
pub async fn get_agent(db: State<'_, Database>, id: String) -> Result<Agent> {
    let conn = db.get_connection()?;
    fetch_agent(&conn, &id)
}

#[tauri::command]
pub async fn create_agent(db: State<'_, Database>, input: CreateAgent) -> Result<Agent> {
    let conn = db.get_connection()?;
    let id = Uuid::new_v4().to_string();
    let now = chrono::Utc::now().to_rfc3339();
    let role = input.role.unwrap_or_else(|| "general".to_string());
    let adapter_type = input.adapter_type.unwrap_or_else(|| "process".to_string());
    let adapter_config = serde_json::to_string(&input.adapter_config.unwrap_or_default())?;
    let runtime_config = "{}".to_string();
    let permissions = "{}".to_string();

    conn.execute(
        "INSERT INTO agents (id, company_id, name, role, title, icon, adapter_type, adapter_config, runtime_config, system_prompt, reports_to, permissions, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        rusqlite::params![
            id,
            input.company_id,
            input.name,
            role,
            input.title,
            input.icon,
            adapter_type,
            adapter_config,
            runtime_config,
            input.system_prompt,
            input.reports_to,
            permissions,
            now,
            now
        ],
    )?;

    fetch_agent(&conn, &id)
}

#[tauri::command]
pub async fn update_agent(db: State<'_, Database>, id: String, input: UpdateAgent) -> Result<Agent> {
    let conn = db.get_connection()?;
    let now = chrono::Utc::now().to_rfc3339();

    let mut updates = vec!["updated_at = ?"];
    let mut params: Vec<Box<dyn rusqlite::ToSql>> = vec![Box::new(now.clone())];

    if let Some(name) = &input.name {
        updates.push("name = ?");
        params.push(Box::new(name.clone()));
    }
    if let Some(role) = &input.role {
        updates.push("role = ?");
        params.push(Box::new(role.clone()));
    }
    if let Some(title) = &input.title {
        updates.push("title = ?");
        params.push(Box::new(title.clone()));
    }
    if let Some(icon) = &input.icon {
        updates.push("icon = ?");
        params.push(Box::new(icon.clone()));
    }
    if let Some(status) = &input.status {
        updates.push("status = ?");
        params.push(Box::new(status.clone()));
    }
    if let Some(capabilities) = &input.capabilities {
        updates.push("capabilities = ?");
        params.push(Box::new(capabilities.clone()));
    }
    if let Some(system_prompt) = &input.system_prompt {
        updates.push("system_prompt = ?");
        params.push(Box::new(system_prompt.clone()));
    }
    if let Some(adapter_type) = &input.adapter_type {
        updates.push("adapter_type = ?");
        params.push(Box::new(adapter_type.clone()));
    }
    if let Some(adapter_config) = &input.adapter_config {
        updates.push("adapter_config = ?");
        params.push(Box::new(serde_json::to_string(adapter_config)?));
    }
    if let Some(runtime_config) = &input.runtime_config {
        updates.push("runtime_config = ?");
        params.push(Box::new(serde_json::to_string(runtime_config)?));
    }
    if let Some(budget) = input.budget_monthly_cents {
        updates.push("budget_monthly_cents = ?");
        params.push(Box::new(budget));
    }
    if let Some(permissions) = &input.permissions {
        updates.push("permissions = ?");
        params.push(Box::new(serde_json::to_string(permissions)?));
    }
    if let Some(reports_to) = &input.reports_to {
        updates.push("reports_to = ?");
        params.push(Box::new(reports_to.clone()));
    }

    params.push(Box::new(id.clone()));

    let sql = format!(
        "UPDATE agents SET {} WHERE id = ?",
        updates.join(", ")
    );

    conn.execute(&sql, rusqlite::params_from_iter(params.iter().map(|p| p.as_ref())))?;

    fetch_agent(&conn, &id)
}

#[tauri::command]
pub async fn delete_agent(db: State<'_, Database>, id: String) -> Result<()> {
    let conn = db.get_connection()?;
    conn.execute("DELETE FROM agents WHERE id = ?", [&id])?;
    Ok(())
}

/// Invoke an agent with optional input
#[tauri::command]
pub async fn invoke_agent(
    db: State<'_, Database>,
    registry: State<'_, Arc<ProcessRegistry>>,
    adapters: State<'_, Arc<AdapterRegistry>>,
    agent_id: String,
    input: Option<String>,
    task_key: Option<String>,
) -> Result<InvokeAgentResult> {
    // Phase 1: Prepare invocation data (brief mutex)
    let prepared = {
        let conn = db.get_connection()?;
        prepare_agent_invocation(&conn, &agent_id, task_key.as_deref(), &*adapters)?
        // Mutex released here
    };

    // Phase 2: Get adapter and build config (no DB access)
    let adapter = adapters.get_adapter(&prepared.agent.adapter_type)
        .ok_or_else(|| AppError::NotFound(format!("Adapter not found: {}", prepared.agent.adapter_type)))?;

    // Build execution context
    let ctx = AdapterExecutionContext {
        agent_id: prepared.agent.id.clone(),
        company_id: prepared.agent.company_id.clone(),
        run_id: prepared.run_id.clone(),
        workspace_path: prepared.workspace_path,
        env: prepared.adapter_config.env.clone().unwrap_or_default(),
        model: prepared.adapter_config.model.clone(),
        system_prompt: prepared.agent.system_prompt.clone(),
        input,
        session_params: prepared.session_params.clone(),
        task_key: task_key.clone(),
    };

    let process_config = adapter.build_config(&ctx, &prepared.adapter_config);

    // Phase 3: Update runtime state before spawn (brief mutex)
    {
        let conn = db.get_connection()?;
        set_agent_running(&conn, &agent_id, &prepared.agent.company_id, &prepared.run_id, &prepared.started_at)?;
        // Mutex released here
    }

    // Phase 4: Spawn and wait for process (no mutex held during wait)
    registry.spawn(
        prepared.run_id.clone(),
        prepared.agent.company_id.clone(),
        prepared.agent.id.clone(),
        process_config,
    )?;

    // This can take a long time - no DB mutex held
    let result = registry.wait_with_output(&prepared.run_id, prepared.adapter_config.timeout_sec.unwrap_or(300), prepared.adapter_config.max_output_bytes)?;

    // Phase 5: Parse output (no DB access needed)
    let adapter_result = adapter.parse_output(
        &result.stdout,
        &result.stderr,
        result.exit_code,
        result.timed_out,
    );

    let finished_at = Utc::now().to_rfc3339();

    // Phase 6: Save results (brief mutex)
    {
        let conn = db.get_connection()?;

        // Create heartbeat run record with full details
        conn.execute(
            "INSERT INTO heartbeat_runs (id, company_id, agent_id, status, task_key, exit_code, session_id_before, session_id_after, usage_json, cost_cents, started_at, completed_at, error, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            rusqlite::params![
                prepared.run_id,
                prepared.agent.company_id,
                prepared.agent.id,
                if adapter_result.success { "completed" } else { "failed" },
                task_key,
                adapter_result.exit_code,
                prepared.session_params.as_ref().and_then(|p| p.get("session_id").and_then(|v| v.as_str()).map(|s| s.to_string())),
                adapter_result.session_id,
                adapter_result.usage.as_ref().map(|u| serde_json::to_string(u).unwrap_or_default()),
                adapter_result.cost_cents.unwrap_or(0),
                prepared.started_at,
                finished_at,
                adapter_result.error.clone(),
                finished_at,
            ],
        )?;

        // Update agent runtime state using helper
        update_agent_runtime_state(
            &conn,
            &agent_id,
            adapter_result.success,
            adapter_result.cost_cents.unwrap_or(0),
            &finished_at,
        )?;

        // Save session to task sessions if we got a new session_id and have a task_key
        // Use the adapter's codec to serialize session params
        if let (Some(ref tk), Some(ref session_id)) = (&task_key, &adapter_result.session_id) {
            let mut session_map = std::collections::HashMap::new();
            session_map.insert("session_id".to_string(), serde_json::json!(session_id));

            // Use the adapter's codec to serialize
            let session_json = if let Some(codec) = adapters.get_session_codec(&prepared.agent.adapter_type) {
                codec.serialize(&session_map)
            } else {
                serde_json::to_string(&session_map).ok()
            };

            if let Some(session_json) = session_json {
                let session_id_for_db = Uuid::new_v4().to_string();
                let display_id = session_id.get(..12.min(session_id.len())).map(|s| format!("{}...", s));
                conn.execute(
                    "INSERT INTO agent_task_sessions (id, agent_id, task_key, session_params, display_id, last_used_at, created_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?)
                     ON CONFLICT(agent_id, task_key) DO UPDATE SET session_params = ?, last_used_at = ?",
                    rusqlite::params![
                        session_id_for_db,
                        agent_id,
                        tk,
                        session_json,
                        display_id,
                        finished_at,
                        finished_at,
                        session_json,
                        finished_at,
                    ],
                )?;
            }
        }

        // Update agent's last_heartbeat_at
        conn.execute(
            "UPDATE agents SET last_heartbeat_at = ?, updated_at = ? WHERE id = ?",
            rusqlite::params![finished_at.clone(), finished_at, prepared.agent.id],
        )?;
        // Mutex released here
    }

    Ok(InvokeAgentResult {
        run_id: prepared.run_id,
        agent_id: prepared.agent.id,
        company_id: prepared.agent.company_id,
        status: if adapter_result.success { "completed".to_string() } else { "failed".to_string() },
        output: adapter_result.output,
        session_id: adapter_result.session_id,
        usage: adapter_result.usage,
        cost_cents: adapter_result.cost_cents,
        error: adapter_result.error,
    })
}

/// Start an agent invocation without waiting for completion
/// Returns immediately with a handle that can be used to check status
#[tauri::command]
pub async fn start_agent_invocation(
    db: State<'_, Database>,
    registry: State<'_, Arc<ProcessRegistry>>,
    adapters: State<'_, Arc<AdapterRegistry>>,
    agent_id: String,
    input: Option<String>,
    task_key: Option<String>,
) -> Result<InvocationHandle> {
    // Phase 1: Prepare invocation data (brief mutex)
    let prepared = {
        let conn = db.get_connection()?;
        prepare_agent_invocation(&conn, &agent_id, task_key.as_deref(), &*adapters)?
        // Mutex released here
    };

    // Phase 2: Get adapter and build config (no DB access)
    let adapter = adapters.get_adapter(&prepared.agent.adapter_type)
        .ok_or_else(|| AppError::NotFound(format!("Adapter not found: {}", prepared.agent.adapter_type)))?;

    // Build execution context
    let ctx = AdapterExecutionContext {
        agent_id: prepared.agent.id.clone(),
        company_id: prepared.agent.company_id.clone(),
        run_id: prepared.run_id.clone(),
        workspace_path: prepared.workspace_path,
        env: prepared.adapter_config.env.clone().unwrap_or_default(),
        model: prepared.adapter_config.model.clone(),
        system_prompt: prepared.agent.system_prompt.clone(),
        input,
        session_params: prepared.session_params.clone(),
        task_key: task_key.clone(),
    };

    let process_config = adapter.build_config(&ctx, &prepared.adapter_config);

    // Phase 3: Update DB state before spawn (brief mutex)
    {
        let conn = db.get_connection()?;
        set_agent_running(&conn, &agent_id, &prepared.agent.company_id, &prepared.run_id, &prepared.started_at)?;

        // Create heartbeat run record with pending status
        conn.execute(
            "INSERT INTO heartbeat_runs (id, company_id, agent_id, status, task_key, session_id_before, started_at, created_at)
             VALUES (?, ?, ?, 'running', ?, ?, ?, ?)",
            rusqlite::params![
                prepared.run_id,
                prepared.agent.company_id,
                prepared.agent.id,
                task_key,
                prepared.session_params.as_ref().and_then(|p| p.get("session_id").and_then(|v| v.as_str()).map(|s| s.to_string())),
                prepared.started_at,
                prepared.started_at,
            ],
        )?;
        // Mutex released here
    }

    // Phase 4: Spawn process (non-blocking, no mutex)
    registry.spawn(
        prepared.run_id.clone(),
        prepared.agent.company_id.clone(),
        prepared.agent.id.clone(),
        process_config,
    )?;

    // Phase 5: Spawn background thread to wait for completion and update DB
    // This is needed because the process stdout/stderr pipes will deadlock if not drained
    let registry_clone = Arc::clone(&registry);
    let adapters_clone = Arc::clone(&adapters);
    let db_path = registry.db_path().clone();
    let run_id = prepared.run_id.clone();
    let agent_id = prepared.agent.id.clone();
    let company_id = prepared.agent.company_id.clone();
    let adapter_type = prepared.agent.adapter_type.clone();
    let timeout = prepared.adapter_config.timeout_sec.unwrap_or(300);
    let max_output_bytes = prepared.adapter_config.max_output_bytes;
    let task_key_clone = task_key.clone();

    std::thread::spawn(move || {
        // Wait for process completion
        let result = registry_clone.wait_with_output(&run_id, timeout, max_output_bytes);

        // Get adapter for parsing
        let adapter = adapters_clone.get_adapter(&adapter_type);

        if let (Ok(result), Some(adapter)) = (result, adapter) {
            // Parse output
            let adapter_result = adapter.parse_output(
                &result.stdout,
                &result.stderr,
                result.exit_code,
                result.timed_out,
            );

            let finished_at = chrono::Utc::now().to_rfc3339();

            // Open a new DB connection for updates (rusqlite::Connection is not Send)
            if let Ok(conn) = rusqlite::Connection::open(&db_path) {
                // Update heartbeat_runs with completion info
                let _ = conn.execute(
                    "UPDATE heartbeat_runs SET status = ?, exit_code = ?, session_id_after = ?, usage_json = ?, cost_cents = ?, completed_at = ?, error = ? WHERE id = ?",
                    rusqlite::params![
                        if adapter_result.success { "completed" } else { "failed" },
                        adapter_result.exit_code,
                        adapter_result.session_id,
                        adapter_result.usage.as_ref().map(|u| serde_json::to_string(u).unwrap_or_default()),
                        adapter_result.cost_cents.unwrap_or(0),
                        finished_at,
                        adapter_result.error.clone(),
                        run_id,
                    ],
                );

                // Update agent_runtime_state
                let (consecutive_failures, total_runs, total_cost): (i32, i32, i32) = {
                    let stmt = conn.prepare(
                        "SELECT consecutive_failures, total_runs, total_cost_cents FROM agent_runtime_state WHERE agent_id = ?"
                    ).and_then(|mut s| s.query_row([&agent_id], |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?))));
                    stmt.unwrap_or((0, 0, 0))
                };

                let new_failures = if adapter_result.success { 0 } else { consecutive_failures + 1 };
                let new_total_runs = total_runs + 1;
                let new_total_cost = total_cost + adapter_result.cost_cents.unwrap_or(0);

                let _ = conn.execute(
                    "UPDATE agent_runtime_state SET status = ?, current_run_id = NULL, last_run_at = ?, last_run_status = ?, consecutive_failures = ?, total_runs = ?, total_cost_cents = ?, updated_at = ? WHERE agent_id = ?",
                    rusqlite::params![
                        if adapter_result.success { "idle" } else { "error" },
                        finished_at,
                        if adapter_result.success { "completed" } else { "failed" },
                        new_failures,
                        new_total_runs,
                        new_total_cost,
                        finished_at,
                        agent_id,
                    ],
                );

                // Update agent's last_heartbeat_at
                let _ = conn.execute(
                    "UPDATE agents SET last_heartbeat_at = ?, updated_at = ? WHERE id = ?",
                    rusqlite::params![finished_at.clone(), finished_at, agent_id],
                );

                // Save session to task sessions if we got a new session_id and have a task_key
                // Use the adapter's codec to serialize session params
                if let (Some(ref tk), Some(ref session_id)) = (&task_key_clone, &adapter_result.session_id) {
                    let mut session_map = std::collections::HashMap::new();
                    session_map.insert("session_id".to_string(), serde_json::json!(session_id));

                    // Use the adapter's codec to serialize
                    let session_json = if let Some(codec) = adapters_clone.get_session_codec(&adapter_type) {
                        codec.serialize(&session_map)
                    } else {
                        serde_json::to_string(&session_map).ok()
                    };

                    if let Some(session_json) = session_json {
                        let session_id_for_db = uuid::Uuid::new_v4().to_string();
                        let display_id = session_id.get(..12.min(session_id.len())).map(|s| format!("{}...", s));
                        let _ = conn.execute(
                            "INSERT INTO agent_task_sessions (id, agent_id, task_key, session_params, display_id, last_used_at, created_at)
                             VALUES (?, ?, ?, ?, ?, ?, ?)
                             ON CONFLICT(agent_id, task_key) DO UPDATE SET session_params = ?, last_used_at = ?",
                            rusqlite::params![
                                session_id_for_db,
                                agent_id,
                                tk,
                                session_json,
                                display_id,
                                finished_at,
                                finished_at,
                                session_json,
                                finished_at,
                            ],
                        );
                    }
                }
            }

            // Emit completion event
            let emitter = crate::runtime::EventEmitter::new(registry_clone.app_handle().clone());
            let final_status = if adapter_result.success { "completed" } else { "failed" };
            let _ = emitter.emit_run_status(&company_id, &run_id, final_status, Some(finished_at));
            let _ = emitter.emit_agent_status(&company_id, &agent_id, "idle");
        }
    });

    Ok(InvocationHandle {
        run_id: prepared.run_id,
        agent_id: prepared.agent.id,
        company_id: prepared.agent.company_id,
    })
}

/// Get the status of an ongoing invocation
/// If still running, returns status with result = None
/// If completed, returns status with result populated
#[tauri::command]
pub async fn get_invocation_status(
    db: State<'_, Database>,
    registry: State<'_, Arc<ProcessRegistry>>,
    adapters: State<'_, Arc<AdapterRegistry>>,
    run_id: String,
) -> Result<InvocationStatus> {
    // Check if process is still in registry (running)
    let process_info = registry.get_info(&run_id);

    // Get heartbeat run record
    let conn = db.get_connection()?;
    let mut stmt = conn.prepare(
        "SELECT id, agent_id, company_id, status, started_at, completed_at, error FROM heartbeat_runs WHERE id = ?"
    )?;

    let (agent_id, company_id, status, started_at, completed_at, error): (String, String, String, Option<String>, Option<String>, Option<String>) =
        stmt.query_row([&run_id], |row| Ok((
            row.get(0)?,
            row.get(1)?,
            row.get(2)?,
            row.get(3)?,
            row.get(4)?,
            row.get(5)?,
        ))).map_err(|_| AppError::NotFound(format!("Run not found: {}", run_id)))?;

    // If process is still running in registry
    if let Some(info) = process_info {
        return Ok(InvocationStatus {
            run_id: run_id.clone(),
            agent_id: info.agent_id,
            status: "running".to_string(),
            started_at: info.started_at.to_rfc3339(),
            completed_at: None,
            result: None,
        });
    }

    // If completed_at is set, the run has finished
    if completed_at.is_some() {
        // Get the full result
        let mut stmt = conn.prepare(
            "SELECT id, agent_id, company_id, status, session_id_after, usage_json, cost_cents, error
             FROM heartbeat_runs WHERE id = ?"
        )?;

        let result_data = stmt.query_row([&run_id], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
                row.get::<_, String>(3)?,
                row.get::<_, Option<String>>(4)?,
                row.get::<_, Option<String>>(5)?,
                row.get::<_, Option<i32>>(6)?,
                row.get::<_, Option<String>>(7)?,
            ))
        })?;

        let usage = result_data.5.and_then(|u| serde_json::from_str(&u).ok());

        let invoke_result = InvokeAgentResult {
            run_id: result_data.0.clone(),
            agent_id: result_data.1,
            company_id: result_data.2,
            status: result_data.3.clone(),
            output: String::new(), // Output would need to be stored separately or retrieved
            session_id: result_data.4,
            usage,
            cost_cents: result_data.6,
            error: result_data.7.or(error),
        };

        Ok(InvocationStatus {
            run_id,
            agent_id: result_data.0,
            status: result_data.3,
            started_at: started_at.unwrap_or_default(),
            completed_at,
            result: Some(invoke_result),
        })
    } else {
        // Run exists but process not in registry and not completed - may be pending
        Ok(InvocationStatus {
            run_id,
            agent_id,
            status: status.clone(),
            started_at: started_at.unwrap_or_default(),
            completed_at: None,
            result: None,
        })
    }
}

/// Complete an invocation (internal use - called when process finishes)
/// This should be called after wait_with_output to persist results
#[tauri::command]
pub async fn complete_invocation(
    db: State<'_, Database>,
    run_id: String,
    result: InvokeAgentResult,
) -> Result<()> {
    let conn = db.get_connection()?;
    let finished_at = Utc::now().to_rfc3339();

    // Update heartbeat run
    conn.execute(
        "UPDATE heartbeat_runs SET
            status = ?,
            session_id_after = ?,
            usage_json = ?,
            cost_cents = ?,
            completed_at = ?,
            error = ?
         WHERE id = ?",
        rusqlite::params![
            result.status.clone(),
            result.session_id,
            result.usage.as_ref().map(|u| serde_json::to_string(u).unwrap_or_default()),
            result.cost_cents.unwrap_or(0),
            finished_at.clone(),
            result.error.clone(),
            run_id,
        ],
    )?;

    // Get agent_id for this run
    let agent_id: String = conn.query_row(
        "SELECT agent_id FROM heartbeat_runs WHERE id = ?",
        [&run_id],
        |row| row.get(0),
    )?;

    let success = result.status == "completed";

    // Update agent runtime state using helper
    update_agent_runtime_state(
        &conn,
        &agent_id,
        success,
        result.cost_cents.unwrap_or(0),
        &finished_at,
    )?;

    // Update agent's last_heartbeat_at
    conn.execute(
        "UPDATE agents SET last_heartbeat_at = ?, updated_at = ? WHERE id = ?",
        rusqlite::params![finished_at, finished_at, agent_id],
    )?;

    Ok(())
}

/// Get available models for an adapter type
#[tauri::command]
pub async fn get_adapter_models(adapter_type: String) -> Result<Vec<AdapterModel>> {
    log::info!("[adapter-models] Fetching models for adapter_type={}", adapter_type);

    let models = match adapter_type.as_str() {
        "claude_local" => get_claude_models().await,
        "codex_local" => get_codex_models().await,
        "opencode_local" => get_opencode_models().await,
        "cursor" => get_cursor_models().await,
        "pi_local" => get_pi_models().await,
        _ => {
            log::warn!("[adapter-models] Unknown adapter type: {}", adapter_type);
            Ok(vec![])
        }
    };

    match &models {
        Ok(m) => log::info!("[adapter-models] Returning {} models for {}", m.len(), adapter_type),
        Err(e) => log::error!("[adapter-models] Error fetching models: {:?}", e),
    }

    models
}

/// Get Claude models
/// Claude CLI doesn't have a models listing command, so we use static list
async fn get_claude_models() -> Result<Vec<AdapterModel>> {
    log::info!("[claude-models] Using STATIC model list (Claude CLI has no models command)");
    Ok(vec![
        AdapterModel { id: "opus".to_string(), label: "Claude Opus".to_string() },
        AdapterModel { id: "sonnet".to_string(), label: "Claude Sonnet".to_string() },
        AdapterModel { id: "haiku".to_string(), label: "Claude Haiku".to_string() },
    ])
}

/// Get Codex models by running `codex models` CLI command
async fn get_codex_models() -> Result<Vec<AdapterModel>> {
    use std::process::Command;

    log::info!("[codex-models] Running CLI command: codex models");

    let output = Command::new("codex")
        .arg("models")
        .output();

    match output {
        Ok(cmd_output) => {
            log::info!("[codex-models] CLI exit status: {:?}", cmd_output.status.code());
            if cmd_output.status.success() {
                let stdout = String::from_utf8_lossy(&cmd_output.stdout);
                log::debug!("[codex-models] stdout: {}", stdout.lines().take(5).collect::<Vec<_>>().join("\n"));
                let models: Vec<AdapterModel> = stdout
                    .lines()
                    .filter_map(|line| {
                        let id = line.trim();
                        if id.is_empty() || id.starts_with('#') { return None; }
                        Some(AdapterModel { id: id.to_string(), label: id.to_string() })
                    })
                    .collect();

                if !models.is_empty() {
                    log::info!("[codex-models] Found {} models from CLI", models.len());
                    return Ok(models);
                }
                log::warn!("[codex-models] CLI succeeded but returned empty model list");
            } else {
                let stderr = String::from_utf8_lossy(&cmd_output.stderr);
                log::warn!("[codex-models] CLI failed: {}", stderr.lines().next().unwrap_or(""));
            }
            Ok(vec![])
        }
        Err(e) => {
            log::warn!("[codex-models] CLI not available: {}", e);
            Ok(vec![])
        }
    }
}

/// Get OpenCode models by running `opencode models` CLI command
async fn get_opencode_models() -> Result<Vec<AdapterModel>> {
    use std::process::Command;

    log::info!("[opencode-models] Running CLI command: opencode models");

    let output = Command::new("opencode")
        .arg("models")
        .output();

    match output {
        Ok(cmd_output) => {
            log::info!("[opencode-models] CLI exit status: {:?}", cmd_output.status.code());
            if cmd_output.status.success() {
                let stdout = String::from_utf8_lossy(&cmd_output.stdout);
                log::debug!("[opencode-models] stdout: {}", stdout.lines().take(5).collect::<Vec<_>>().join("\n"));
                let models: Vec<AdapterModel> = stdout
                    .lines()
                    .filter_map(|line| {
                        let id = line.trim();
                        if id.is_empty() || id.starts_with('#') { return None; }
                        // Extract label from provider/model format
                        let label = id.split('/').last().unwrap_or(id).to_string();
                        Some(AdapterModel { id: id.to_string(), label })
                    })
                    .collect();

                if !models.is_empty() {
                    log::info!("[opencode-models] Found {} models from CLI", models.len());
                    return Ok(models);
                }
                log::warn!("[opencode-models] CLI succeeded but returned empty model list");
            } else {
                let stderr = String::from_utf8_lossy(&cmd_output.stderr);
                log::warn!("[opencode-models] CLI failed: {}", stderr.lines().next().unwrap_or(""));
            }
            Ok(vec![])
        }
        Err(e) => {
            log::warn!("[opencode-models] CLI not available: {}", e);
            Ok(vec![])
        }
    }
}

/// Get Cursor models by running `cursor agent models` or `agent models` CLI command
async fn get_cursor_models() -> Result<Vec<AdapterModel>> {
    use std::process::Command;

    log::info!("[cursor-models] Running CLI command: agent models --json");

    // Try `agent models` first (Cursor's agent CLI)
    let output = Command::new("agent")
        .args(["models", "--json"])
        .output();

    match output {
        Ok(cmd_output) => {
            log::info!("[cursor-models] CLI exit status: {:?}", cmd_output.status.code());
            if cmd_output.status.success() {
                let stdout = String::from_utf8_lossy(&cmd_output.stdout);
                log::debug!("[cursor-models] stdout: {}", stdout.chars().take(200).collect::<String>());
                // Try to parse JSON output
                if let Ok(parsed) = serde_json::from_str::<serde_json::Value>(&stdout) {
                    let models = parse_cursor_models_json(&parsed);
                    if !models.is_empty() {
                        log::info!("[cursor-models] Found {} models from CLI (JSON parsed)", models.len());
                        return Ok(models);
                    }
                }
                // Fallback to line parsing
                let models: Vec<AdapterModel> = stdout
                    .lines()
                    .filter_map(|line| {
                        let id = line.trim();
                        if id.is_empty() || id.starts_with('#') || id.starts_with('{') { return None; }
                        Some(AdapterModel { id: id.to_string(), label: id.to_string() })
                    })
                    .collect();

                if !models.is_empty() {
                    log::info!("[cursor-models] Found {} models from CLI (line parsed)", models.len());
                    return Ok(models);
                }
                log::warn!("[cursor-models] CLI succeeded but returned empty model list");
            } else {
                let stderr = String::from_utf8_lossy(&cmd_output.stderr);
                log::warn!("[cursor-models] CLI failed: {}", stderr.lines().next().unwrap_or(""));
            }
            Ok(vec![])
        }
        Err(e) => {
            log::warn!("[cursor-models] CLI not available: {}", e);
            Ok(vec![])
        }
    }
}

/// Parse Cursor models JSON output
fn parse_cursor_models_json(value: &serde_json::Value) -> Vec<AdapterModel> {
    let mut models = Vec::new();

    fn extract_models(v: &serde_json::Value, target: &mut Vec<AdapterModel>) {
        match v {
            serde_json::Value::Array(arr) => {
                for item in arr {
                    if let serde_json::Value::String(s) = item {
                        let id = s.trim();
                        if !id.is_empty() {
                            target.push(AdapterModel { id: id.to_string(), label: id.to_string() });
                        }
                    } else if let serde_json::Value::Object(obj) = item {
                        if let Some(serde_json::Value::String(id)) = obj.get("id") {
                            let id = id.trim();
                            if !id.is_empty() {
                                target.push(AdapterModel { id: id.to_string(), label: id.to_string() });
                            }
                        }
                    }
                }
            }
            serde_json::Value::Object(obj) => {
                if let Some(models_arr) = obj.get("models") {
                    extract_models(models_arr, target);
                }
                if let Some(data_arr) = obj.get("data") {
                    extract_models(data_arr, target);
                }
            }
            _ => {}
        }
    }

    extract_models(value, &mut models);
    models
}

/// Get Pi models by running `pi models` CLI command
async fn get_pi_models() -> Result<Vec<AdapterModel>> {
    use std::process::Command;

    log::info!("[pi-models] Running CLI command: pi models");

    let output = Command::new("pi")
        .arg("models")
        .output();

    match output {
        Ok(cmd_output) => {
            log::info!("[pi-models] CLI exit status: {:?}", cmd_output.status.code());
            if cmd_output.status.success() {
                let stdout = String::from_utf8_lossy(&cmd_output.stdout);
                log::debug!("[pi-models] stdout: {}", stdout.lines().take(5).collect::<Vec<_>>().join("\n"));
                let models: Vec<AdapterModel> = stdout
                    .lines()
                    .filter_map(|line| {
                        let id = line.trim();
                        if id.is_empty() || id.starts_with('#') { return None; }
                        Some(AdapterModel { id: id.to_string(), label: id.to_string() })
                    })
                    .collect();

                if !models.is_empty() {
                    log::info!("[pi-models] Found {} models from CLI", models.len());
                    return Ok(models);
                }
                log::warn!("[pi-models] CLI succeeded but returned empty model list");
            } else {
                let stderr = String::from_utf8_lossy(&cmd_output.stderr);
                log::warn!("[pi-models] CLI failed: {}", stderr.lines().next().unwrap_or(""));
            }
            Ok(vec![])
        }
        Err(e) => {
            log::warn!("[pi-models] CLI not available: {}", e);
            Ok(vec![])
        }
    }
}

/// Test if an adapter's environment is properly configured
#[tauri::command]
pub async fn test_adapter_environment(
    adapters: State<'_, Arc<AdapterRegistry>>,
    adapter_type: String,
    config: AdapterConfig,
) -> Result<AdapterEnvironmentTest> {
    log::info!("[adapter-env] Testing environment for adapter_type={}", adapter_type);

    match adapters.test_environment(&adapter_type, &config) {
        Some(result) => {
            log::info!(
                "[adapter-env] Result for {}: valid={}, cli_found={}, api_key_found={}",
                adapter_type, result.valid, result.cli_found, result.api_key_found
            );
            Ok(result)
        }
        None => {
            log::warn!("[adapter-env] Unknown adapter type: {}", adapter_type);
            Err(AppError::NotFound(format!("Unknown adapter type: {}", adapter_type)))
        }
    }
}

// ============== Agent Config Revisions ==============

#[derive(Debug, Deserialize)]
pub struct CreateConfigRevisionInput {
    pub agent_id: String,
    pub config_json: String,
    pub revision_note: Option<String>,
    pub created_by: Option<String>,
}

#[tauri::command]
pub async fn list_agent_config_revisions(
    db: State<'_, Database>,
    agent_id: String,
) -> Result<Vec<AgentConfigRevision>> {
    let conn = db.get_connection()?;
    let mut stmt = conn.prepare(
        "SELECT * FROM agent_config_revisions WHERE agent_id = ? ORDER BY created_at DESC"
    )?;

    let revisions = stmt.query_map([&agent_id], |row| AgentConfigRevision::from_row(row))?
        .collect::<std::result::Result<Vec<_>, _>>()?;

    Ok(revisions)
}

#[tauri::command]
pub async fn get_agent_config_revision(
    db: State<'_, Database>,
    id: String,
) -> Result<AgentConfigRevision> {
    let conn = db.get_connection()?;
    let revision = conn.query_row(
        "SELECT * FROM agent_config_revisions WHERE id = ?",
        [&id],
        |row| AgentConfigRevision::from_row(row),
    ).map_err(|_| AppError::NotFound(format!("Config revision not found: {}", id)))?;

    Ok(revision)
}

#[tauri::command]
pub async fn create_agent_config_revision(
    db: State<'_, Database>,
    input: CreateConfigRevisionInput,
) -> Result<AgentConfigRevision> {
    let conn = db.get_connection()?;
    let id = Uuid::new_v4().to_string();
    let now = chrono::Utc::now().to_rfc3339();

    conn.execute(
        "INSERT INTO agent_config_revisions (id, agent_id, config_json, revision_note, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?)",
        rusqlite::params![
            id,
            input.agent_id,
            input.config_json,
            input.revision_note,
            input.created_by,
            now,
        ],
    )?;

    conn.query_row(
        "SELECT * FROM agent_config_revisions WHERE id = ?",
        [&id],
        |row| AgentConfigRevision::from_row(row),
    ).map_err(|_| AppError::NotFound(format!("Config revision not found: {}", id)))
}

#[tauri::command]
pub async fn restore_agent_config_revision(
    db: State<'_, Database>,
    id: String,
) -> Result<Agent> {
    let conn = db.get_connection()?;

    // Get the revision
    let revision: AgentConfigRevision = conn.query_row(
        "SELECT * FROM agent_config_revisions WHERE id = ?",
        [&id],
        |row| AgentConfigRevision::from_row(row),
    ).map_err(|_| AppError::NotFound(format!("Config revision not found: {}", id)))?;

    // Update the agent's adapter_config with the revision's config_json
    let now = chrono::Utc::now().to_rfc3339();
    conn.execute(
        "UPDATE agents SET adapter_config = ?, updated_at = ? WHERE id = ?",
        rusqlite::params![revision.config_json, now, revision.agent_id],
    )?;

    // Return the updated agent
    fetch_agent(&conn, &revision.agent_id)
}

// ============== Secretary Settings ==============

#[derive(Debug, Deserialize)]
pub struct UpdateSecretarySettingsInput {
    pub name: Option<String>,
    pub tone: Option<String>,       // "friendly" | "neutral" | "formal"
    pub language: Option<String>,    // ISO language code
}

#[tauri::command]
pub async fn update_secretary_settings(
    db: State<'_, Database>,
    id: String,
    input: UpdateSecretarySettingsInput,
) -> Result<Agent> {
    let conn = db.get_connection()?;

    // Verify the agent is a secretary
    let role: String = conn.query_row(
        "SELECT role FROM agents WHERE id = ?",
        [&id],
        |row| row.get(0),
    ).map_err(|_| AppError::NotFound(format!("Agent not found: {}", id)))?;

    if role != "secretary" {
        return Err(AppError::validation("Agent is not a secretary"));
    }

    let now = chrono::Utc::now().to_rfc3339();

    // Get existing metadata
    let existing_metadata: Option<String> = conn.query_row(
        "SELECT metadata FROM agents WHERE id = ?",
        [&id],
        |row| row.get(0),
    ).ok().flatten();

    // Parse existing metadata or create new
    let mut metadata: serde_json::Map<String, serde_json::Value> = existing_metadata
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default();

    // Validate tone if provided
    if let Some(ref tone) = input.tone {
        if !["friendly", "neutral", "formal"].contains(&tone.as_str()) {
            return Err(AppError::validation("Invalid tone. Must be friendly, neutral, or formal"));
        }
    }

    // Build secretary settings object
    let mut secretary_settings = serde_json::Map::new();

    // Get existing secretary settings if they exist
    if let Some(existing) = metadata.get("secretary").and_then(|v| v.as_object()) {
        for (key, value) in existing {
            secretary_settings.insert(key.clone(), value.clone());
        }
    }

    // Update with new values
    if let Some(tone) = &input.tone {
        secretary_settings.insert("tone".to_string(), serde_json::json!(tone));
    }

    if let Some(language) = &input.language {
        secretary_settings.insert("language".to_string(), serde_json::json!(language));
    }

    if let Some(name) = &input.name {
        secretary_settings.insert("name".to_string(), serde_json::json!(name));
    }

    // Update metadata
    metadata.insert("secretary".to_string(), serde_json::json!(secretary_settings));

    // Build update query
    let mut updates = vec!["metadata = ?", "updated_at = ?"];
    let mut params: Vec<Box<dyn rusqlite::ToSql>> = vec![
        Box::new(serde_json::to_string(&metadata).unwrap_or_default()),
        Box::new(now.clone()),
    ];

    if let Some(name) = &input.name {
        updates.push("name = ?");
        params.push(Box::new(name.clone()));
    }

    params.push(Box::new(id.clone()));

    let sql = format!("UPDATE agents SET {} WHERE id = ?", updates.join(", "));

    conn.execute(&sql, rusqlite::params_from_iter(params.iter().map(|p| p.as_ref())))?;

    fetch_agent(&conn, &id)
}

// ============== Apply Org Template ==============

#[derive(Debug, Deserialize)]
pub struct ApplyTemplateInput {
    pub template_key: String,
    pub adapter_type: Option<String>,
    pub adapter_config: Option<serde_json::Value>,
}

#[derive(Debug, Serialize)]
pub struct ApplyTemplateResult {
    pub created: Vec<Agent>,
    pub errors: Vec<String>,
}

/// Template agent definition (mirrors TypeScript OrgTemplateV2Agent)
#[derive(Debug, Clone)]
struct TemplateAgent {
    key: String,
    name: String,
    role: String,
    title: Option<String>,
    capabilities: Option<String>,
    reports_to_key: Option<String>,
}

/// Get template agents by template key
fn get_template_agents(template_key: &str) -> Option<Vec<TemplateAgent>> {
    match template_key {
        "solo_founder" => Some(vec![
            TemplateAgent {
                key: "ceo".to_string(),
                name: "CEO".to_string(),
                role: "ceo".to_string(),
                title: Some("Chief Executive Officer".to_string()),
                capabilities: Some("Strategic leadership, company vision, decision making, resource allocation".to_string()),
                reports_to_key: None,
            },
            TemplateAgent {
                key: "secretary".to_string(),
                name: "Secretary".to_string(),
                role: "secretary".to_string(),
                title: Some("Executive Secretary".to_string()),
                capabilities: Some("Administrative support, scheduling, coordination, documentation".to_string()),
                reports_to_key: Some("ceo".to_string()),
            },
        ]),
        "lean_product_team" => Some(vec![
            TemplateAgent {
                key: "ceo".to_string(),
                name: "CEO".to_string(),
                role: "ceo".to_string(),
                title: Some("Chief Executive Officer".to_string()),
                capabilities: Some("Strategic leadership, product vision, stakeholder management".to_string()),
                reports_to_key: None,
            },
            TemplateAgent {
                key: "pm".to_string(),
                name: "PM".to_string(),
                role: "pm".to_string(),
                title: Some("Product Manager".to_string()),
                capabilities: Some("Feature specification, sprint planning, user research, roadmap management".to_string()),
                reports_to_key: Some("ceo".to_string()),
            },
            TemplateAgent {
                key: "engineer".to_string(),
                name: "Engineer".to_string(),
                role: "engineer".to_string(),
                title: Some("Software Engineer".to_string()),
                capabilities: Some("Full-stack development, feature implementation, bug fixing".to_string()),
                reports_to_key: Some("pm".to_string()),
            },
            TemplateAgent {
                key: "designer".to_string(),
                name: "Designer".to_string(),
                role: "designer".to_string(),
                title: Some("Product Designer".to_string()),
                capabilities: Some("UI/UX design, prototyping, user research, design systems".to_string()),
                reports_to_key: Some("pm".to_string()),
            },
        ]),
        "engineering_core" => Some(vec![
            TemplateAgent {
                key: "ceo".to_string(),
                name: "CEO".to_string(),
                role: "ceo".to_string(),
                title: Some("Chief Executive Officer".to_string()),
                capabilities: Some("Strategic leadership, company vision, resource allocation".to_string()),
                reports_to_key: None,
            },
            TemplateAgent {
                key: "cto".to_string(),
                name: "CTO".to_string(),
                role: "cto".to_string(),
                title: Some("Chief Technology Officer".to_string()),
                capabilities: Some("Technical leadership, architecture decisions, code review, technology strategy".to_string()),
                reports_to_key: Some("ceo".to_string()),
            },
            TemplateAgent {
                key: "senior_engineer".to_string(),
                name: "Senior Engineer".to_string(),
                role: "engineer".to_string(),
                title: Some("Senior Software Engineer".to_string()),
                capabilities: Some("Full-stack development, code review, mentoring, technical design".to_string()),
                reports_to_key: Some("cto".to_string()),
            },
            TemplateAgent {
                key: "engineer".to_string(),
                name: "Engineer".to_string(),
                role: "engineer".to_string(),
                title: Some("Software Engineer".to_string()),
                capabilities: Some("Software development, bug fixing, feature implementation, testing".to_string()),
                reports_to_key: Some("senior_engineer".to_string()),
            },
            TemplateAgent {
                key: "qa".to_string(),
                name: "QA".to_string(),
                role: "qa".to_string(),
                title: Some("QA Engineer".to_string()),
                capabilities: Some("Test planning, automated testing, bug reporting, quality assurance".to_string()),
                reports_to_key: Some("cto".to_string()),
            },
            TemplateAgent {
                key: "devops".to_string(),
                name: "DevOps".to_string(),
                role: "devops".to_string(),
                title: Some("DevOps Engineer".to_string()),
                capabilities: Some("CI/CD pipelines, infrastructure, deployment, monitoring".to_string()),
                reports_to_key: Some("cto".to_string()),
            },
        ]),
        _ => None,
    }
}

#[tauri::command]
pub async fn apply_template(
    db: State<'_, Database>,
    company_id: String,
    input: ApplyTemplateInput,
) -> Result<ApplyTemplateResult> {
    let conn = db.get_connection()?;

    let template_agents = match get_template_agents(&input.template_key) {
        Some(agents) => agents,
        None => {
            return Ok(ApplyTemplateResult {
                created: vec![],
                errors: vec![format!("Unknown template: {}", input.template_key)],
            });
        }
    };

    let now = chrono::Utc::now().to_rfc3339();
    let adapter_type = input.adapter_type.unwrap_or_else(|| "process".to_string());
    let adapter_config_str = serde_json::to_string(
        &input.adapter_config.unwrap_or_else(|| serde_json::json!({}))
    ).unwrap_or_else(|_| "{}".to_string());
    let runtime_config = "{}".to_string();
    let permissions = "{}".to_string();

    // First, collect all agents to create and their IDs
    let mut agent_keys_to_ids: std::collections::HashMap<String, String> = std::collections::HashMap::new();
    for agent in &template_agents {
        agent_keys_to_ids.insert(agent.key.clone(), Uuid::new_v4().to_string());
    }

    let mut created_agents: Vec<Agent> = vec![];
    let mut errors: Vec<String> = vec![];

    // Create each agent
    for template_agent in &template_agents {
        let agent_id = agent_keys_to_ids.get(&template_agent.key).cloned().unwrap_or_else(|| Uuid::new_v4().to_string());
        let reports_to = template_agent.reports_to_key
            .as_ref()
            .and_then(|k| agent_keys_to_ids.get(k))
            .cloned();

        let result = conn.execute(
            "INSERT INTO agents (id, company_id, name, role, title, icon, adapter_type, adapter_config, runtime_config, permissions, reports_to, capabilities, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            rusqlite::params![
                agent_id,
                company_id,
                template_agent.name,
                template_agent.role,
                template_agent.title,
                None::<String>,
                adapter_type,
                adapter_config_str,
                runtime_config,
                permissions,
                reports_to,
                template_agent.capabilities,
                now,
                now
            ],
        );

        match result {
            Ok(_) => {
                if let Ok(agent) = fetch_agent(&conn, &agent_id) {
                    created_agents.push(agent);
                }
            }
            Err(e) => {
                errors.push(format!("Failed to create agent {}: {}", template_agent.name, e));
            }
        }
    }

    Ok(ApplyTemplateResult {
        created: created_agents,
        errors,
    })
}

