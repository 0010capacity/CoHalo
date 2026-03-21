use tauri::State;
use uuid::Uuid;
use crate::db::Database;
use crate::error::{AppError, Result};
use crate::models::{Skill, AgentSkill};

#[tauri::command]
pub async fn get_skills(db: State<'_, Database>) -> Result<Vec<Skill>> {
    let conn = db.get_connection()?;
    let mut stmt = conn.prepare(
        "SELECT * FROM skills WHERE is_enabled = 1 ORDER BY name"
    )?;

    let skills = stmt.query_map([], |row| Skill::from_row(row))?
        .collect::<std::result::Result<Vec<_>, _>>()?;

    Ok(skills)
}

#[tauri::command]
pub async fn get_skill(db: State<'_, Database>, id: String) -> Result<Skill> {
    let conn = db.get_connection()?;
    let mut stmt = conn.prepare("SELECT * FROM skills WHERE id = ?")?;

    let skill = stmt.query_row([&id], |row| Skill::from_row(row))
        .map_err(|_| AppError::NotFound(format!("Skill not found: {}", id)))?;

    Ok(skill)
}

#[derive(serde::Deserialize)]
pub struct CreateSkill {
    pub name: String,
    pub display_name: String,
    pub description: String,
    pub category: Option<String>,
    pub emoji: Option<String>,
    pub homepage: Option<String>,
    pub requires_bins: Option<Vec<String>>,
    pub requires_env: Option<Vec<String>>,
    pub content: Option<String>,
}

#[tauri::command]
pub async fn create_skill(db: State<'_, Database>, input: CreateSkill) -> Result<Skill> {
    let conn = db.get_connection()?;
    let id = Uuid::new_v4().to_string();
    let now = chrono::Utc::now().to_rfc3339();
    let category = input.category.unwrap_or_else(|| "other".to_string());
    let requires_bins = serde_json::to_string(&input.requires_bins.unwrap_or_default())?;
    let requires_env = serde_json::to_string(&input.requires_env.unwrap_or_default())?;

    conn.execute(
        "INSERT INTO skills (id, name, display_name, description, category, emoji, homepage, requires_bins, requires_env, content, is_bundled, is_enabled, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?, ?)",
        rusqlite::params![id, input.name, input.display_name, input.description, category, input.emoji, input.homepage, requires_bins, requires_env, input.content, now, now],
    )?;

    let mut stmt = conn.prepare("SELECT * FROM skills WHERE id = ?")?;
    stmt.query_row([&id], |row| Skill::from_row(row))
        .map_err(AppError::from)
}

#[derive(serde::Deserialize)]
pub struct UpdateSkill {
    pub name: Option<String>,
    pub display_name: Option<String>,
    pub description: Option<String>,
    pub category: Option<String>,
    pub emoji: Option<String>,
    pub homepage: Option<String>,
    pub requires_bins: Option<Vec<String>>,
    pub requires_env: Option<Vec<String>>,
    pub content: Option<String>,
    pub is_enabled: Option<bool>,
}

#[tauri::command]
pub async fn update_skill(db: State<'_, Database>, id: String, input: UpdateSkill) -> Result<Skill> {
    let conn = db.get_connection()?;
    let now = chrono::Utc::now().to_rfc3339();

    let mut updates = vec!["updated_at = ?".to_string()];
    let mut params: Vec<Box<dyn rusqlite::ToSql>> = vec![Box::new(now.clone())];

    if let Some(name) = &input.name {
        updates.push("name = ?".to_string());
        params.push(Box::new(name.clone()));
    }
    if let Some(display_name) = &input.display_name {
        updates.push("display_name = ?".to_string());
        params.push(Box::new(display_name.clone()));
    }
    if let Some(description) = &input.description {
        updates.push("description = ?".to_string());
        params.push(Box::new(description.clone()));
    }
    if let Some(category) = &input.category {
        updates.push("category = ?".to_string());
        params.push(Box::new(category.clone()));
    }
    if let Some(emoji) = &input.emoji {
        updates.push("emoji = ?".to_string());
        params.push(Box::new(emoji.clone()));
    }
    if let Some(homepage) = &input.homepage {
        updates.push("homepage = ?".to_string());
        params.push(Box::new(homepage.clone()));
    }
    if let Some(ref bins) = input.requires_bins {
        updates.push("requires_bins = ?".to_string());
        params.push(Box::new(serde_json::to_string(bins)?));
    }
    if let Some(ref env) = input.requires_env {
        updates.push("requires_env = ?".to_string());
        params.push(Box::new(serde_json::to_string(env)?));
    }
    if let Some(content) = &input.content {
        updates.push("content = ?".to_string());
        params.push(Box::new(content.clone()));
    }
    if let Some(is_enabled) = input.is_enabled {
        updates.push("is_enabled = ?".to_string());
        params.push(Box::new(is_enabled));
    }

    params.push(Box::new(id.clone()));
    let sql = format!("UPDATE skills SET {} WHERE id = ?", updates.join(", "));
    conn.execute(&sql, rusqlite::params_from_iter(params.iter().map(|p| p.as_ref())))?;

    let mut stmt = conn.prepare("SELECT * FROM skills WHERE id = ?")?;
    stmt.query_row([&id], |row| Skill::from_row(row))
        .map_err(AppError::from)
}

#[tauri::command]
pub async fn delete_skill(db: State<'_, Database>, id: String) -> Result<()> {
    let conn = db.get_connection()?;
    conn.execute("DELETE FROM skills WHERE id = ?", [&id])?;
    Ok(())
}

// Agent skill assignments

#[tauri::command]
pub async fn list_agent_skills(db: State<'_, Database>, agent_id: String) -> Result<Vec<AgentSkill>> {
    let conn = db.get_connection()?;
    let mut stmt = conn.prepare(
        "SELECT * FROM agent_skills WHERE agent_id = ? ORDER BY created_at DESC"
    )?;

    let skills = stmt.query_map([&agent_id], |row| AgentSkill::from_row(row))?
        .collect::<std::result::Result<Vec<_>, _>>()?;

    Ok(skills)
}

#[tauri::command]
pub async fn assign_skill(
    db: State<'_, Database>,
    agent_id: String,
    skill_id: String,
    config: Option<serde_json::Value>,
) -> Result<AgentSkill> {
    let conn = db.get_connection()?;
    let id = Uuid::new_v4().to_string();
    let now = chrono::Utc::now().to_rfc3339();
    let config_str = config.map(|c| serde_json::to_string(&c).unwrap_or_default());

    conn.execute(
        "INSERT INTO agent_skills (id, agent_id, skill_id, is_enabled, config, created_at)
         VALUES (?, ?, ?, 1, ?, ?)
         ON CONFLICT(agent_id, skill_id) DO UPDATE SET config = excluded.config",
        rusqlite::params![id, agent_id, skill_id, config_str, now],
    )?;

    let mut stmt = conn.prepare(
        "SELECT * FROM agent_skills WHERE agent_id = ? AND skill_id = ?"
    )?;
    stmt.query_row(rusqlite::params![agent_id, skill_id], |row| AgentSkill::from_row(row))
        .map_err(AppError::from)
}

#[tauri::command]
pub async fn unassign_skill(db: State<'_, Database>, agent_id: String, skill_id: String) -> Result<()> {
    let conn = db.get_connection()?;
    conn.execute(
        "DELETE FROM agent_skills WHERE agent_id = ? AND skill_id = ?",
        rusqlite::params![agent_id, skill_id],
    )?;
    Ok(())
}

#[tauri::command]
pub async fn update_agent_skill_config(
    db: State<'_, Database>,
    agent_id: String,
    skill_id: String,
    config: serde_json::Value,
) -> Result<AgentSkill> {
    let conn = db.get_connection()?;
    let config_str = serde_json::to_string(&config)?;

    conn.execute(
        "UPDATE agent_skills SET config = ? WHERE agent_id = ? AND skill_id = ?",
        rusqlite::params![config_str, agent_id, skill_id],
    )?;

    let mut stmt = conn.prepare(
        "SELECT * FROM agent_skills WHERE agent_id = ? AND skill_id = ?"
    )?;
    stmt.query_row(rusqlite::params![agent_id, skill_id], |row| AgentSkill::from_row(row))
        .map_err(AppError::from)
}
