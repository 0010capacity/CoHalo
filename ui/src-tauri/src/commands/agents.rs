use tauri::State;
use uuid::Uuid;
use crate::db::Database;
use crate::error::Result;
use crate::models::{Agent, CreateAgent, UpdateAgent};

fn fetch_agent(conn: &rusqlite::Connection, id: &str) -> Result<Agent> {
    let mut stmt = conn.prepare("SELECT * FROM agents WHERE id = ?")?;
    let agent = stmt.query_row([&id], |row| Agent::from_row(row))
        .map_err(|_| crate::error::AppError::NotFound(format!("Agent not found: {}", id)))?;
    Ok(agent)
}

#[tauri::command]
pub async fn get_agents(db: State<'_, Database>, company_id: String) -> Result<Vec<Agent>> {
    let conn = db.get_connection();
    let mut stmt = conn.prepare(
        "SELECT * FROM agents WHERE company_id = ? ORDER BY created_at DESC"
    )?;

    let agents = stmt.query_map([&company_id], |row| Agent::from_row(row))?
        .collect::<std::result::Result<Vec<_>, _>>()?;

    Ok(agents)
}

#[tauri::command]
pub async fn get_agent(db: State<'_, Database>, id: String) -> Result<Agent> {
    let conn = db.get_connection();
    fetch_agent(&conn, &id)
}

#[tauri::command]
pub async fn create_agent(db: State<'_, Database>, input: CreateAgent) -> Result<Agent> {
    let conn = db.get_connection();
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
    let conn = db.get_connection();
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
    let conn = db.get_connection();
    conn.execute("DELETE FROM agents WHERE id = ?", [&id])?;
    Ok(())
}
