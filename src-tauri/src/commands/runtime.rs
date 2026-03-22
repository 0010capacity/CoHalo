use std::sync::Arc;
use tauri::State;
use uuid::Uuid;
use crate::db::Database;
use crate::error::Result;
use crate::runtime::{ProcessConfig, ProcessInfo, ProcessRegistry, ProcessResult};

/// Test command to spawn a simple process and get output
#[tauri::command]
pub async fn test_spawn_process(
    registry: State<'_, Arc<ProcessRegistry>>,
    command: String,
    args: Vec<String>,
    cwd: Option<String>,
    timeoutSec: Option<u64>,
) -> Result<ProcessResult> {
    let id = Uuid::new_v4().to_string();
    let config = ProcessConfig {
        command,
        args,
        cwd: cwd.unwrap_or_else(|| ".".to_string()),
        env: std::collections::HashMap::new(),
        timeout_sec: timeoutSec.unwrap_or(60),
        stdin: None,
        max_output_bytes: None,
    };

    // Use placeholder IDs for test runs
    let company_id = "test-company".to_string();
    let agent_id = "test-agent".to_string();

    registry.spawn(id.clone(), company_id, agent_id, config)?;
    registry.wait_with_output(&id, timeoutSec.unwrap_or(60), None)
}

/// Spawn a process for an agent execution
#[tauri::command]
pub async fn spawn_agent_process(
    registry: State<'_, Arc<ProcessRegistry>>,
    db: State<'_, Database>,
    agentId: String,
    config: ProcessConfig,
) -> Result<ProcessInfo> {
    // Fetch agent to get company_id
    let conn = db.get_connection()?;
    let mut stmt = conn.prepare(
        "SELECT company_id FROM agents WHERE id = ?"
    )?;
    let company_id: String = stmt.query_row([&agentId], |row| row.get(0))
        .map_err(|_| crate::error::AppError::NotFound(format!("Agent not found: {}", agentId)))?;

    let id = Uuid::new_v4().to_string();
    registry.spawn(id, company_id, agentId, config)
}

/// Wait for a process to complete and get the result
#[tauri::command]
pub async fn wait_for_process(
    registry: State<'_, Arc<ProcessRegistry>>,
    processId: String,
    timeoutSec: Option<u64>,
) -> Result<ProcessResult> {
    registry.wait_with_output(&processId, timeoutSec.unwrap_or(0), None)
}

/// Cancel a running process
#[tauri::command]
pub async fn cancel_process(
    registry: State<'_, Arc<ProcessRegistry>>,
    processId: String,
) -> Result<()> {
    registry.cancel(&processId)
}

/// Get info about a process
#[tauri::command]
pub async fn get_process_info(
    registry: State<'_, Arc<ProcessRegistry>>,
    processId: String,
) -> Result<Option<ProcessInfo>> {
    Ok(registry.get_info(&processId))
}

/// List active processes for a company
#[tauri::command]
pub async fn list_company_processes(
    registry: State<'_, Arc<ProcessRegistry>>,
    companyId: String,
) -> Result<Vec<ProcessInfo>> {
    Ok(registry.list_by_company(&companyId))
}

/// List active processes for an agent
#[tauri::command]
pub async fn list_agent_processes(
    registry: State<'_, Arc<ProcessRegistry>>,
    agentId: String,
) -> Result<Vec<ProcessInfo>> {
    Ok(registry.list_by_agent(&agentId))
}
