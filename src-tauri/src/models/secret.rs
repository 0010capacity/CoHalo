use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CompanySecret {
    pub id: String,
    pub company_id: String,
    pub key: String,
    pub provider: String,
    pub external_ref: Option<String>,
    pub latest_version: i32,
    pub description: Option<String>,
    pub created_by_agent_id: Option<String>,
    pub created_by_user_id: Option<String>,
    pub rotated_at: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CompanySecretVersion {
    pub id: String,
    pub company_secret_id: String,
    pub version: i32,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SecretWithMaskedValue {
    pub secret: CompanySecret,
    pub masked_value: String,
}

impl CompanySecret {
    pub fn from_row(row: &rusqlite::Row) -> rusqlite::Result<Self> {
        Ok(CompanySecret {
            id: row.get::<_, String>("id")?,
            company_id: row.get::<_, String>("company_id")?,
            key: row.get::<_, String>("key")?,
            provider: row.get::<_, String>("provider")?,
            external_ref: row.get::<_, Option<String>>("external_ref")?,
            latest_version: row.get::<_, i32>("latest_version")?,
            description: row.get::<_, Option<String>>("description")?,
            created_by_agent_id: row.get::<_, Option<String>>("created_by_agent_id")?,
            created_by_user_id: row.get::<_, Option<String>>("created_by_user_id")?,
            rotated_at: row.get::<_, Option<String>>("rotated_at")?,
            created_at: row.get::<_, String>("created_at")?.parse().unwrap_or_else(|_| Utc::now()),
            updated_at: row.get::<_, String>("updated_at")?.parse().unwrap_or_else(|_| Utc::now()),
        })
    }
}

impl CompanySecretVersion {
    pub fn from_row(row: &rusqlite::Row) -> rusqlite::Result<Self> {
        Ok(CompanySecretVersion {
            id: row.get::<_, String>("id")?,
            company_secret_id: row.get::<_, String>("company_secret_id")?,
            version: row.get::<_, i32>("version")?,
            created_at: row.get::<_, String>("created_at")?.parse().unwrap_or_else(|_| Utc::now()),
        })
    }
}
