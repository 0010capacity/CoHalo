use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Agent {
    pub id: String,
    pub company_id: String,
    pub name: String,
    pub role: String,
    pub title: Option<String>,
    pub icon: Option<String>,
    pub status: String,
    pub reports_to: Option<String>,
    pub capabilities: Option<String>,
    pub system_prompt: Option<String>,
    pub adapter_type: String,
    pub adapter_config: HashMap<String, serde_json::Value>,
    pub runtime_config: HashMap<String, serde_json::Value>,
    pub budget_monthly_cents: i32,
    pub spent_monthly_cents: i32,
    pub permissions: HashMap<String, serde_json::Value>,
    pub last_heartbeat_at: Option<DateTime<Utc>>,
    pub metadata: Option<HashMap<String, serde_json::Value>>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateAgent {
    pub company_id: String,
    pub name: String,
    pub role: Option<String>,
    pub title: Option<String>,
    pub icon: Option<String>,
    pub adapter_type: Option<String>,
    pub adapter_config: Option<HashMap<String, serde_json::Value>>,
    pub system_prompt: Option<String>,
    pub reports_to: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateAgent {
    pub name: Option<String>,
    pub role: Option<String>,
    pub title: Option<String>,
    pub icon: Option<String>,
    pub status: Option<String>,
    pub capabilities: Option<String>,
    pub system_prompt: Option<String>,
    pub adapter_type: Option<String>,
    pub adapter_config: Option<HashMap<String, serde_json::Value>>,
    pub runtime_config: Option<HashMap<String, serde_json::Value>>,
    pub budget_monthly_cents: Option<i32>,
    pub permissions: Option<HashMap<String, serde_json::Value>>,
    pub reports_to: Option<String>,
}

impl Agent {
    pub fn from_row(row: &rusqlite::Row) -> rusqlite::Result<Self> {
        let adapter_config_str = row.get::<_, String>("adapter_config")?;
        let runtime_config_str = row.get::<_, String>("runtime_config")?;
        let permissions_str = row.get::<_, String>("permissions")?;
        let metadata_str = row.get::<_, Option<String>>("metadata")?;

        Ok(Agent {
            id: row.get::<_, String>("id")?,
            company_id: row.get::<_, String>("company_id")?,
            name: row.get::<_, String>("name")?,
            role: row.get::<_, String>("role")?,
            title: row.get::<_, Option<String>>("title")?,
            icon: row.get::<_, Option<String>>("icon")?,
            status: row.get::<_, String>("status")?,
            reports_to: row.get::<_, Option<String>>("reports_to")?,
            capabilities: row.get::<_, Option<String>>("capabilities")?,
            system_prompt: row.get::<_, Option<String>>("system_prompt")?,
            adapter_type: row.get::<_, String>("adapter_type")?,
            adapter_config: serde_json::from_str(&adapter_config_str).unwrap_or_default(),
            runtime_config: serde_json::from_str(&runtime_config_str).unwrap_or_default(),
            budget_monthly_cents: row.get::<_, i32>("budget_monthly_cents")?,
            spent_monthly_cents: row.get::<_, i32>("spent_monthly_cents")?,
            permissions: serde_json::from_str(&permissions_str).unwrap_or_default(),
            last_heartbeat_at: row.get::<_, Option<String>>("last_heartbeat_at")?
                .and_then(|s| s.parse().ok()),
            metadata: metadata_str.and_then(|s| serde_json::from_str(&s).ok()),
            created_at: row.get::<_, String>("created_at")?.parse().unwrap_or_else(|_| Utc::now()),
            updated_at: row.get::<_, String>("updated_at")?.parse().unwrap_or_else(|_| Utc::now()),
        })
    }
}
