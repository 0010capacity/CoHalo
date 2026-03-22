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

use crate::models::ScheduledTask;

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
pub fn start_scheduler(app: AppHandle, db_path: PathBuf) {
    let running = Arc::new(AtomicBool::new(true));
    let running_clone = running.clone();

    std::thread::spawn(move || {
        // Wait for app to fully initialize
        std::thread::sleep(Duration::from_secs(5));

        info!("Scheduler started");

        while running_clone.load(Ordering::SeqCst) {
            if let Err(e) = run_scheduler_tick(&app, &db_path, &running_clone) {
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
    running: &Arc<AtomicBool>,
) -> Result<(), String> {
    let conn = Connection::open(db_path).map_err(|e| format!("Failed to open database: {}", e))?;

    // Find due tasks (enabled=1 AND next_run_at <= now)
    let now = Utc::now().to_rfc3339();
    let mut stmt = conn
        .prepare(
            "SELECT id, company_id, name, cron_expression, prompt, enabled, last_run_at, next_run_at, created_at, updated_at \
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

        if let Err(e) = execute_scheduled_task(app, db_path, &task) {
            error!("Failed to execute scheduled task {}: {}", task.id, e);
        }
    }

    Ok(())
}

fn execute_scheduled_task(
    app: &AppHandle,
    db_path: &PathBuf,
    task: &ScheduledTask,
) -> Result<(), String> {
    info!(
        "Executing scheduled task: {} ({}) for company {}",
        task.name, task.id, task.company_id
    );

    let conn = Connection::open(db_path).map_err(|e| format!("Failed to open database: {}", e))?;

    // Find CEO agent for the company
    let ceo_agent: Option<(String, String)> = conn
        .query_row(
            "SELECT a.id, a.company_id FROM agents a \
             WHERE a.company_id = ? AND a.role = 'ceo' LIMIT 1",
            [&task.company_id],
            |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?)),
        )
        .ok();

    let (ceo_agent_id, company_id) = match ceo_agent {
        Some((id, cid)) => (id, cid),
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

    // Create a chat message to notify CEO about the scheduled task
    let msg_id = Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    let content = format!("[Scheduled Task: {}]\n\n{}", task.name, task.prompt);

    conn.execute(
        "INSERT INTO chat_messages (id, company_id, agent_id, role, content, created_at) \
         VALUES (?, ?, ?, 'system', ?, ?)",
        rusqlite::params![msg_id, company_id, ceo_agent_id, content, now],
    )
    .map_err(|e| format!("Failed to create chat message: {}", e))?;

    // Create wakeup request for CEO agent
    let wakeup_id = Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO agent_wakeup_requests \
         (id, company_id, agent_id, source, trigger_detail, reason, status, requested_at) \
         VALUES (?, ?, ?, 'scheduled_task', ?, 'scheduled_execution', 'queued', ?)",
        rusqlite::params![
            wakeup_id,
            company_id,
            ceo_agent_id,
            format!("scheduled_task:{}", task.id),
            now
        ],
    )
    .map_err(|e| format!("Failed to create wakeup request: {}", e))?;

    // Emit event to frontend about scheduled task execution
    let _ = app.emit(
        "scheduled-task-executed",
        serde_json::json!({
            "taskId": task.id,
            "taskName": task.name,
            "companyId": company_id,
            "ceoAgentId": ceo_agent_id,
            "wakeupId": wakeup_id,
            "executedAt": now
        }),
    );

    // Update last_run_at and next_run_at
    update_task_timing(&conn, &task.cron_expression, &task.id)?;

    info!(
        "Scheduled task {} executed. Wakeup request {} created for CEO agent {}",
        task.id, wakeup_id, ceo_agent_id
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
