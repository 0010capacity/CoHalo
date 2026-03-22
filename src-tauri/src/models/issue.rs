use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Issue {
    pub id: String,
    pub company_id: String,
    pub project_id: Option<String>,
    pub goal_id: Option<String>,
    pub parent_id: Option<String>,
    pub title: String,
    pub description: Option<String>,
    pub status: String,
    pub priority: String,
    pub assignee_agent_id: Option<String>,
    pub assignee_user_id: Option<String>,
    pub checkout_run_id: Option<String>,
    pub execution_run_id: Option<String>,
    pub execution_agent_name_key: Option<String>,
    pub execution_locked_at: Option<DateTime<Utc>>,
    pub created_by_agent_id: Option<String>,
    pub created_by_user_id: Option<String>,
    pub issue_number: Option<i32>,
    pub identifier: Option<String>,
    pub request_depth: i32,
    pub billing_code: Option<String>,
    pub assignee_adapter_overrides: Option<HashMap<String, serde_json::Value>>,
    pub started_at: Option<DateTime<Utc>>,
    pub completed_at: Option<DateTime<Utc>>,
    pub cancelled_at: Option<DateTime<Utc>>,
    pub hidden_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateIssue {
    pub company_id: String,
    pub project_id: Option<String>,
    pub goal_id: Option<String>,
    pub parent_id: Option<String>,
    pub title: String,
    pub description: Option<String>,
    pub priority: Option<String>,
    pub assignee_agent_id: Option<String>,
    pub billing_code: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateIssue {
    pub title: Option<String>,
    pub description: Option<String>,
    pub status: Option<String>,
    pub priority: Option<String>,
    pub project_id: Option<String>,
    pub goal_id: Option<String>,
    pub assignee_agent_id: Option<String>,
    pub billing_code: Option<String>,
}

impl Issue {
    pub fn from_row(row: &rusqlite::Row) -> rusqlite::Result<Self> {
        let overrides_str = row.get::<_, Option<String>>("assignee_adapter_overrides")?;

        Ok(Issue {
            id: row.get::<_, String>("id")?,
            company_id: row.get::<_, String>("company_id")?,
            project_id: row.get::<_, Option<String>>("project_id")?,
            goal_id: row.get::<_, Option<String>>("goal_id")?,
            parent_id: row.get::<_, Option<String>>("parent_id")?,
            title: row.get::<_, String>("title")?,
            description: row.get::<_, Option<String>>("description")?,
            status: row.get::<_, String>("status")?,
            priority: row.get::<_, String>("priority")?,
            assignee_agent_id: row.get::<_, Option<String>>("assignee_agent_id")?,
            assignee_user_id: row.get::<_, Option<String>>("assignee_user_id")?,
            checkout_run_id: row.get::<_, Option<String>>("checkout_run_id")?,
            execution_run_id: row.get::<_, Option<String>>("execution_run_id")?,
            execution_agent_name_key: row.get::<_, Option<String>>("execution_agent_name_key")?,
            execution_locked_at: row.get::<_, Option<String>>("execution_locked_at")?
                .and_then(|s| s.parse().ok()),
            created_by_agent_id: row.get::<_, Option<String>>("created_by_agent_id")?,
            created_by_user_id: row.get::<_, Option<String>>("created_by_user_id")?,
            issue_number: row.get::<_, Option<i32>>("issue_number")?,
            identifier: row.get::<_, Option<String>>("identifier")?,
            request_depth: row.get::<_, i32>("request_depth")?,
            billing_code: row.get::<_, Option<String>>("billing_code")?,
            assignee_adapter_overrides: overrides_str.and_then(|s| serde_json::from_str(&s).ok()),
            started_at: row.get::<_, Option<String>>("started_at")?.and_then(|s| s.parse().ok()),
            completed_at: row.get::<_, Option<String>>("completed_at")?.and_then(|s| s.parse().ok()),
            cancelled_at: row.get::<_, Option<String>>("cancelled_at")?.and_then(|s| s.parse().ok()),
            hidden_at: row.get::<_, Option<String>>("hidden_at")?.and_then(|s| s.parse().ok()),
            created_at: row.get::<_, String>("created_at")?.parse().unwrap_or_else(|_| Utc::now()),
            updated_at: row.get::<_, String>("updated_at")?.parse().unwrap_or_else(|_| Utc::now()),
        })
    }
}

// Issue sub-feature models

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IssueComment {
    pub id: String,
    pub issue_id: String,
    pub author_type: String,
    pub author_id: String,
    pub body: String,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IssueLabel {
    pub id: String,
    pub company_id: String,
    pub name: String,
    pub color: String,
    pub created_at: String,
    pub updated_at: String,
}

impl IssueComment {
    pub fn from_row(row: &rusqlite::Row) -> rusqlite::Result<Self> {
        Ok(IssueComment {
            id: row.get(0)?,
            issue_id: row.get(1)?,
            author_type: row.get(2)?,
            author_id: row.get(3)?,
            body: row.get(4)?,
            created_at: row.get(5)?,
            updated_at: row.get(6)?,
        })
    }
}

impl IssueLabel {
    pub fn from_row(row: &rusqlite::Row) -> rusqlite::Result<Self> {
        Ok(IssueLabel {
            id: row.get(0)?,
            company_id: row.get(1)?,
            name: row.get(2)?,
            color: row.get(3)?,
            created_at: row.get(4)?,
            updated_at: row.get(5)?,
        })
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IssueAttachment {
    pub id: String,
    pub company_id: String,
    pub issue_id: String,
    pub asset_id: String,
    pub issue_comment_id: Option<String>,
    pub provider: String,
    pub object_key: String,
    pub content_type: String,
    pub byte_size: i64,
    pub sha256: Option<String>,
    pub original_filename: Option<String>,
    pub created_by_agent_id: Option<String>,
    pub created_by_user_id: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

impl IssueAttachment {
    pub fn from_row(row: &rusqlite::Row) -> rusqlite::Result<Self> {
        Ok(IssueAttachment {
            id: row.get(0)?,
            company_id: row.get(1)?,
            issue_id: row.get(2)?,
            asset_id: row.get(3)?,
            issue_comment_id: row.get(4)?,
            provider: row.get(5)?,
            object_key: row.get(6)?,
            content_type: row.get(7)?,
            byte_size: row.get::<_, i64>(8).unwrap_or(0),
            sha256: row.get(9)?,
            original_filename: row.get(10)?,
            created_by_agent_id: row.get(11)?,
            created_by_user_id: row.get(12)?,
            created_at: row.get(13)?,
            updated_at: row.get(14)?,
        })
    }
}
