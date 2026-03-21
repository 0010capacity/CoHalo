use std::sync::Arc;
use tauri::State;
use crate::db::Database;
use crate::error::Result;
use crate::adapters::{AdapterRegistry, AdapterConfig, AdapterSkillInfo, SessionSummary, SessionDetails};

/// List available skills from an adapter
#[tauri::command]
pub async fn list_adapter_skills(
    adapters: State<'_, Arc<AdapterRegistry>>,
    adapter_type: String,
    config: AdapterConfig,
) -> Result<Vec<AdapterSkillInfo>> {
    Ok(adapters.list_adapter_skills(&adapter_type, &config))
}

/// Sync skills from an adapter to the database
#[tauri::command]
pub async fn sync_adapter_skills(
    adapters: State<'_, Arc<AdapterRegistry>>,
    db: State<'_, Database>,
    adapter_type: String,
    config: AdapterConfig,
) -> Result<Vec<AdapterSkillInfo>> {
    adapters.sync_adapter_skills(&db, &adapter_type, &config)
}

/// List sessions for an adapter type
#[tauri::command]
pub async fn list_adapter_sessions(
    adapters: State<'_, Arc<AdapterRegistry>>,
    adapter_type: String,
) -> Result<Vec<SessionSummary>> {
    Ok(adapters.list_adapter_sessions(&adapter_type))
}

/// Get detailed session info
#[tauri::command]
pub async fn get_adapter_session(
    adapters: State<'_, Arc<AdapterRegistry>>,
    adapter_type: String,
    session_id: String,
) -> Result<Option<SessionDetails>> {
    Ok(adapters.get_adapter_session(&adapter_type, &session_id))
}

/// Delete a session
#[tauri::command]
pub async fn delete_adapter_session(
    adapters: State<'_, Arc<AdapterRegistry>>,
    adapter_type: String,
    session_id: String,
) -> Result<bool> {
    Ok(adapters.delete_adapter_session(&adapter_type, &session_id))
}
