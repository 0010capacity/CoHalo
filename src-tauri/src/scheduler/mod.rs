use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::Duration;

use chrono::{DateTime, Utc};
use cron::Schedule;
use log::{error, info, warn};
use rusqlite::Connection;
use tauri::{AppHandle, Emitter};
use uuid::Uuid;

use crate::adapters::{AdapterConfig, AdapterExecutionContext, AdapterRegistry};
use crate::models::ScheduledTask;
use crate::runtime::{EventEmitter, ProcessRegistry};

/// Compute the next run time from a cron expression
pub fn compute_next_run(cron_expression: &str) -> Result<DateTime<Utc>, String> {
    let schedule: Schedule = cron_expression
        .parse()
        .map_err(|_| "Invalid cron expression".to_string())?;

    schedule
        .upcoming(Utc)
        .next()
        .ok_or_else(|| "Cannot compute next run time".to_string())
}

/// Start the scheduler background thread
pub fn start_scheduler(
    app: AppHandle,
    db_path: PathBuf,
    registry: Arc<ProcessRegistry>,
    adapters: Arc<AdapterRegistry>,
) {
    let running = Arc::new(AtomicBool::new(true));
    let running_clone = running.clone();

    std::thread::spawn(move || {
        // Wait for app to fully initialize
        std::thread::sleep(Duration::from_secs(5));

        info!("Scheduler started");

        while running_clone.load(Ordering::SeqCst) {
            if let Err(e) = run_scheduler_tick(&app, &db_path, &registry, &adapters, &running_clone) {
                error!("Scheduler tick error: {}", e);
            }
            // Check every 30 seconds
            std::thread::sleep(Duration::from_secs(30));
        }

        info!("Scheduler stopped");
    });
}

fn run_scheduler_tick(
    app: &AppHandle,
    db_path: &PathBuf,
    registry: &Arc<ProcessRegistry>,
    adapters: &Arc<AdapterRegistry>,
    running: &Arc<AtomicBool>,
) -> Result<(), String> {
    let conn = Connection::open(db_path).map_err(|e| format!("Failed to open database: {}", e))?;

    // Find due tasks (enabled=1 AND next_run_at <= now)
    let now = Utc::now().to_rfc3339();
    let mut stmt = conn
        .prepare(
            "SELECT id, company_id, name, cron_expression, prompt, enabled, agent_id, task_type, workflow_id, notifications_json, last_run_at, next_run_at, created_at, updated_at \
             FROM scheduled_tasks WHERE enabled = 1 AND next_run_at IS NOT NULL AND next_run_at <= ?",
        )
        .map_err(|e| format!("Failed to prepare statement: {}", e))?;

    let tasks: Vec<ScheduledTask> = stmt
        .query_map([&now], |row| ScheduledTask::from_row(row))
        .map_err(|e| format!("Failed to query tasks: {}", e))?
        .filter_map(|r| r.ok())
        .collect();

    drop(stmt);

    for task in tasks {
        if !running.load(Ordering::SeqCst) {
            break;
        }

        if let Err(e) = execute_scheduled_task(app, db_path, registry, adapters, &task) {
            error!("Failed to execute scheduled task {}: {}", task.id, e);
        }
    }

    Ok(())
}

fn execute_scheduled_task(
    app: &AppHandle,
    db_path: &PathBuf,
    registry: &Arc<ProcessRegistry>,
    adapters: &Arc<AdapterRegistry>,
    task: &ScheduledTask,
) -> Result<(), String> {
    info!(
        "Executing scheduled task: {} ({}) for company {}",
        task.name, task.id, task.company_id
    );

    let conn = Connection::open(db_path).map_err(|e| format!("Failed to open database: {}", e))?;

    // Find the agent for this task - use task.agent_id if set, otherwise fallback to CEO
    let agent: Option<(String, String, String, String, String)> = if let Some(ref agent_id) = task.agent_id {
        // Use the specific agent assigned to this task
        conn.query_row(
            "SELECT a.id, a.company_id, a.adapter_type, a.adapter_config, COALESCE(a.system_prompt, '') \
             FROM agents a WHERE a.id = ? LIMIT 1",
            [agent_id],
            |row| Ok((
                row.get::<_, String>(0)?,  // id
                row.get::<_, String>(1)?,  // company_id
                row.get::<_, String>(2)?,  // adapter_type
                row.get::<_, String>(3)?,  // adapter_config
                row.get::<_, String>(4)?,  // system_prompt
            )),
        )
        .ok()
    } else {
        // Fallback to CEO agent for the company
        conn.query_row(
            "SELECT a.id, a.company_id, a.adapter_type, a.adapter_config, COALESCE(a.system_prompt, '') \
             FROM agents a WHERE a.company_id = ? AND a.role = 'ceo' LIMIT 1",
            [&task.company_id],
            |row| Ok((
                row.get::<_, String>(0)?,  // id
                row.get::<_, String>(1)?,  // company_id
                row.get::<_, String>(2)?,  // adapter_type
                row.get::<_, String>(3)?,  // adapter_config
                row.get::<_, String>(4)?,  // system_prompt
            )),
        )
        .ok()
    };

    let (ceo_agent_id, company_id, adapter_type, adapter_config_json, system_prompt) = match agent {
        Some(agent) => agent,
        None => {
            warn!(
                "No CEO agent found for company {}, skipping scheduled task {}",
                task.company_id, task.id
            );
            // Still update next_run_at so we don't keep retrying
            update_task_timing(&conn, &task.cron_expression, &task.id)?;
            return Ok(());
        }
    };

    let now = Utc::now().to_rfc3339();

    // Get workspace path from company
    let workspace_path: String = {
        let mut stmt = conn
            .prepare("SELECT workspace_path FROM companies WHERE id = ?")
            .map_err(|e| format!("Failed to prepare: {}", e))?;
        stmt.query_row([&company_id], |row| {
            row.get::<_, Option<String>>(0)
        })
        .map_err(|e| format!("Failed to query: {}", e))?
        .unwrap_or_else(|| ".".to_string())
    };

    // Parse adapter config
    let adapter_config: AdapterConfig = serde_json::from_str(&adapter_config_json)
        .unwrap_or_default();

    // Create heartbeat_runs record
    let run_id = Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO heartbeat_runs \
         (id, company_id, agent_id, status, invocation_source, task_key, started_at, created_at) \
         VALUES (?, ?, ?, 'running', 'scheduled_task', ?, ?, ?)",
        rusqlite::params![run_id, company_id, ceo_agent_id, task.id.clone(), now, now],
    )
    .map_err(|e| format!("Failed to create heartbeat run: {}", e))?;

    // Build execution context
    let ctx = AdapterExecutionContext {
        agent_id: ceo_agent_id.clone(),
        company_id: company_id.clone(),
        run_id: run_id.clone(),
        workspace_path,
        env: adapter_config.env.clone().unwrap_or_default(),
        model: adapter_config.model.clone(),
        system_prompt: Some(system_prompt),
        input: Some(task.prompt.clone()),
        session_params: None,
        task_key: Some(task.id.clone()),
    };

    // Get adapter and build config
    let adapter = adapters
        .get_adapter(&adapter_type)
        .ok_or_else(|| format!("Adapter not found: {}", adapter_type))?;

    let process_config = adapter.build_config(&ctx, &adapter_config);

    // Set agent runtime state to running
    let runtime_state_id = Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO agent_runtime_state (id, agent_id, company_id, status, current_run_id, updated_at, created_at)
         VALUES (?, ?, ?, 'running', ?, ?, ?)
         ON CONFLICT(agent_id) DO UPDATE SET status = 'running', current_run_id = ?, updated_at = ?",
        rusqlite::params![
            runtime_state_id,
            ceo_agent_id,
            company_id,
            run_id,
            now,
            now,
            run_id,
            now
        ],
    )
    .map_err(|e| format!("Failed to set agent running: {}", e))?;

    // Spawn the process
    registry
        .spawn(
            run_id.clone(),
            company_id.clone(),
            ceo_agent_id.clone(),
            process_config,
        )
        .map_err(|e| format!("Failed to spawn process: {}", e))?;

    // Spawn background thread to wait for completion and update DB
    let registry_clone = Arc::clone(registry);
    let adapters_clone = Arc::clone(adapters);
    let db_path_clone = db_path.clone();
    let run_id_clone = run_id.clone();
    let ceo_agent_id_clone = ceo_agent_id.clone();
    let company_id_clone = company_id.clone();
    let adapter_type_clone = adapter_type.clone();
    let task_id_clone = task.id.clone();
    let cron_expr_clone = task.cron_expression.clone();
    let timeout = adapter_config.timeout_sec.unwrap_or(300);
    let max_output_bytes = adapter_config.max_output_bytes;

    std::thread::spawn(move || {
        // Wait for process completion
        let result = registry_clone.wait_with_output(&run_id_clone, timeout, max_output_bytes);

        // Get adapter for parsing
        let adapter = adapters_clone.get_adapter(&adapter_type_clone);

        if let (Ok(result), Some(adapter)) = (result, adapter) {
            // Parse output
            let adapter_result = adapter.parse_output(
                &result.stdout,
                &result.stderr,
                result.exit_code,
                result.timed_out,
            );

            let finished_at = chrono::Utc::now().to_rfc3339();

            // Open a new DB connection for updates
            if let Ok(conn) = rusqlite::Connection::open(&db_path_clone) {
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
                        run_id_clone,
                    ],
                );

                // Update agent_runtime_state
                let (consecutive_failures, total_runs, total_cost): (i32, i32, i32) = {
                    let stmt = conn.prepare(
                        "SELECT consecutive_failures, total_runs, total_cost_cents FROM agent_runtime_state WHERE agent_id = ?"
                    ).and_then(|mut s| s.query_row([&ceo_agent_id_clone], |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?))));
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
                        ceo_agent_id_clone,
                    ],
                );

                // Update scheduled task timing
                if let Ok(next_run) = compute_next_run(&cron_expr_clone) {
                    let next_run_at = next_run.to_rfc3339();
                    let _ = conn.execute(
                        "UPDATE scheduled_tasks SET last_run_at = ?, next_run_at = ?, updated_at = ? WHERE id = ?",
                        rusqlite::params![finished_at, next_run_at, finished_at, task_id_clone],
                    );
                }

                // Update agent's last_heartbeat_at
                let _ = conn.execute(
                    "UPDATE agents SET last_heartbeat_at = ?, updated_at = ? WHERE id = ?",
                    rusqlite::params![finished_at.clone(), finished_at, ceo_agent_id_clone],
                );
            }

            // Emit completion event
            let emitter = EventEmitter::new(registry_clone.app_handle().clone());
            let final_status = if adapter_result.success { "completed" } else { "failed" };
            let _ = emitter.emit_run_status(&company_id_clone, &run_id_clone, final_status, Some(finished_at));
            let _ = emitter.emit_agent_status(&company_id_clone, &ceo_agent_id_clone, "idle");
        }
    });

    // Emit event to frontend about scheduled task execution
    let _ = app.emit(
        "scheduled-task-executed",
        serde_json::json!({
            "taskId": task.id,
            "taskName": task.name,
            "companyId": company_id,
            "ceoAgentId": ceo_agent_id,
            "runId": run_id,
            "executedAt": now
        }),
    );

    info!(
        "Scheduled task {} started. Run {} for CEO agent {}",
        task.id, run_id, ceo_agent_id
    );

    Ok(())
}

fn update_task_timing(
    conn: &Connection,
    cron_expression: &str,
    task_id: &str,
) -> Result<(), String> {
    let now = Utc::now().to_rfc3339();

    // Compute next run time
    let next_run = compute_next_run(cron_expression)?;
    let next_run_at = next_run.to_rfc3339();

    conn.execute(
        "UPDATE scheduled_tasks SET last_run_at = ?, next_run_at = ?, updated_at = ? WHERE id = ?",
        rusqlite::params![now, next_run_at, now, task_id],
    )
    .map_err(|e| format!("Failed to update task timing: {}", e))?;

    info!("Task {} next run scheduled for: {}", task_id, next_run_at);

    Ok(())
}
