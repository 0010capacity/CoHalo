use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Skill {
    pub id: String,
    pub name: String,
    pub display_name: String,
    pub description: String,
    pub category: String,
    pub emoji: Option<String>,
    pub homepage: Option<String>,
    pub requires_bins: Vec<String>,
    pub requires_env: Vec<String>,
    pub content: Option<String>,
    pub installed_providers: Vec<String>,
    pub is_bundled: bool,
    pub is_enabled: bool,
    pub metadata: Option<HashMap<String, serde_json::Value>>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentSkill {
    pub id: String,
    pub agent_id: String,
    pub skill_id: String,
    pub is_enabled: bool,
    pub config: Option<HashMap<String, serde_json::Value>>,
    pub created_at: DateTime<Utc>,
}

impl Skill {
    pub fn from_row(row: &rusqlite::Row) -> rusqlite::Result<Self> {
        let requires_bins_str = row.get::<_, String>("requires_bins")?;
        let requires_env_str = row.get::<_, String>("requires_env")?;
        let installed_providers_str = row.get::<_, String>("installed_providers")?;
        let metadata_str = row.get::<_, Option<String>>("metadata")?;

        Ok(Skill {
            id: row.get::<_, String>("id")?,
            name: row.get::<_, String>("name")?,
            display_name: row.get::<_, String>("display_name")?,
            description: row.get::<_, String>("description")?,
            category: row.get::<_, String>("category")?,
            emoji: row.get::<_, Option<String>>("emoji")?,
            homepage: row.get::<_, Option<String>>("homepage")?,
            requires_bins: serde_json::from_str(&requires_bins_str).unwrap_or_default(),
            requires_env: serde_json::from_str(&requires_env_str).unwrap_or_default(),
            content: row.get::<_, Option<String>>("content")?,
            installed_providers: serde_json::from_str(&installed_providers_str).unwrap_or_default(),
            is_bundled: row.get::<_, bool>("is_bundled")?,
            is_enabled: row.get::<_, bool>("is_enabled")?,
            metadata: metadata_str.and_then(|s| serde_json::from_str(&s).ok()),
            created_at: row.get::<_, String>("created_at")?.parse().unwrap_or_else(|_| Utc::now()),
            updated_at: row.get::<_, String>("updated_at")?.parse().unwrap_or_else(|_| Utc::now()),
        })
    }
}

impl AgentSkill {
    pub fn from_row(row: &rusqlite::Row) -> rusqlite::Result<Self> {
        let config_str = row.get::<_, Option<String>>("config")?;

        Ok(AgentSkill {
            id: row.get::<_, String>("id")?,
            agent_id: row.get::<_, String>("agent_id")?,
            skill_id: row.get::<_, String>("skill_id")?,
            is_enabled: row.get::<_, bool>("is_enabled")?,
            config: config_str.and_then(|s| serde_json::from_str(&s).ok()),
            created_at: row.get::<_, String>("created_at")?.parse().unwrap_or_else(|_| Utc::now()),
        })
    }
}
