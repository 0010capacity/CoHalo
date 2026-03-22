use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

/// Notification settings for scheduled tasks
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct NotificationSettings {
    pub discord: DiscordNotification,
    pub telegram: TelegramNotification,
    pub email: EmailNotification,
    pub document: DocumentNotification,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DiscordNotification {
    pub enabled: bool,
    pub channel_id: Option<String>,
}

impl Default for DiscordNotification {
    fn default() -> Self {
        Self {
            enabled: false,
            channel_id: None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TelegramNotification {
    pub enabled: bool,
    pub chat_id: Option<i64>,
}

impl Default for TelegramNotification {
    fn default() -> Self {
        Self {
            enabled: false,
            chat_id: None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EmailNotification {
    pub enabled: bool,
    pub recipients: Vec<String>,
}

impl Default for EmailNotification {
    fn default() -> Self {
        Self {
            enabled: false,
            recipients: Vec::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DocumentNotification {
    pub enabled: bool,
    pub title_template: Option<String>,
}

impl Default for DocumentNotification {
    fn default() -> Self {
        Self {
            enabled: false,
            title_template: None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScheduledTask {
    pub id: String,
    pub company_id: String,
    pub project_id: Option<String>,
    pub name: String,
    pub cron_expression: String,
    pub prompt: String,
    pub enabled: bool,
    pub agent_id: Option<String>,
    pub task_type: String,
    pub workflow_id: Option<String>,
    pub notifications_json: String,
    pub last_run_at: Option<DateTime<Utc>>,
    pub next_run_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

impl ScheduledTask {
    pub fn from_row(row: &rusqlite::Row) -> rusqlite::Result<Self> {
        Ok(ScheduledTask {
            id: row.get::<_, String>("id")?,
            company_id: row.get::<_, String>("company_id")?,
            project_id: row.get::<_, Option<String>>("project_id")?,
            name: row.get::<_, String>("name")?,
            cron_expression: row.get::<_, String>("cron_expression")?,
            prompt: row.get::<_, String>("prompt")?,
            enabled: row.get::<_, i32>("enabled")? != 0,
            agent_id: row.get::<_, Option<String>>("agent_id")?,
            task_type: row.get::<_, String>("task_type")?,
            workflow_id: row.get::<_, Option<String>>("workflow_id")?,
            notifications_json: row.get::<_, String>("notifications_json")?,
            last_run_at: row
                .get::<_, Option<String>>("last_run_at")?
                .and_then(|s| s.parse().ok()),
            next_run_at: row
                .get::<_, Option<String>>("next_run_at")?
                .and_then(|s| s.parse().ok()),
            created_at: row
                .get::<_, String>("created_at")?
                .parse()
                .unwrap_or_else(|_| Utc::now()),
            updated_at: row
                .get::<_, String>("updated_at")?
                .parse()
                .unwrap_or_else(|_| Utc::now()),
        })
    }

    pub fn get_notifications(&self) -> NotificationSettings {
        serde_json::from_str(&self.notifications_json).unwrap_or_default()
    }

    pub fn set_notifications(&mut self, settings: &NotificationSettings) {
        self.notifications_json = serde_json::to_string(settings).unwrap_or_default();
    }
}
