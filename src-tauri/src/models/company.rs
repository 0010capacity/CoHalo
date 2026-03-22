use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Company {
    pub id: String,
    pub name: String,
    pub description: Option<String>,
    pub status: String,
    #[serde(rename = "issuePrefix")]
    pub issue_prefix: String,
    #[serde(rename = "issueCounter")]
    pub issue_counter: i32,
    #[serde(rename = "budgetMonthlyCents")]
    pub budget_monthly_cents: i32,
    #[serde(rename = "spentMonthlyCents")]
    pub spent_monthly_cents: i32,
    #[serde(rename = "requireBoardApprovalForNewAgents")]
    pub require_board_approval_for_new_agents: bool,
    #[serde(rename = "githubConnectionMode")]
    pub github_connection_mode: String,
    #[serde(rename = "githubRepoUrl")]
    pub github_repo_url: Option<String>,
    #[serde(rename = "githubRepoDefaultBranch")]
    pub github_repo_default_branch: Option<String>,
    #[serde(rename = "brandColor")]
    pub brand_color: Option<String>,
    #[serde(rename = "templateKey")]
    pub template_key: String,
    #[serde(rename = "workspacePath")]
    pub workspace_path: Option<String>,
    #[serde(rename = "createdAt")]
    pub created_at: DateTime<Utc>,
    #[serde(rename = "updatedAt")]
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateCompany {
    pub name: String,
    pub description: Option<String>,
    pub issue_prefix: Option<String>,
    pub template_key: Option<String>,
    pub workspace_path: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateCompany {
    pub name: Option<String>,
    pub description: Option<String>,
    pub status: Option<String>,
    pub issue_prefix: Option<String>,
    pub budget_monthly_cents: Option<i32>,
    pub github_connection_mode: Option<String>,
    pub github_repo_url: Option<String>,
    pub github_repo_default_branch: Option<String>,
    pub brand_color: Option<String>,
    pub workspace_path: Option<String>,
    pub require_board_approval_for_new_agents: Option<bool>,
}

impl Company {
    pub fn from_row(row: &rusqlite::Row) -> rusqlite::Result<Self> {
        Ok(Company {
            id: row.get::<_, String>("id")?,
            name: row.get::<_, String>("name")?,
            description: row.get::<_, Option<String>>("description")?,
            status: row.get::<_, String>("status")?,
            issue_prefix: row.get::<_, String>("issue_prefix")?,
            issue_counter: row.get::<_, i32>("issue_counter")?,
            budget_monthly_cents: row.get::<_, i32>("budget_monthly_cents")?,
            spent_monthly_cents: row.get::<_, i32>("spent_monthly_cents")?,
            require_board_approval_for_new_agents: row.get::<_, bool>("require_board_approval_for_new_agents")?,
            github_connection_mode: row.get::<_, String>("github_connection_mode")?,
            github_repo_url: row.get::<_, Option<String>>("github_repo_url")?,
            github_repo_default_branch: row.get::<_, Option<String>>("github_repo_default_branch")?,
            brand_color: row.get::<_, Option<String>>("brand_color")?,
            template_key: row.get::<_, String>("template_key")?,
            workspace_path: row.get::<_, Option<String>>("workspace_path")?,
            created_at: row.get::<_, String>("created_at")?.parse().unwrap_or_else(|_| Utc::now()),
            updated_at: row.get::<_, String>("updated_at")?.parse().unwrap_or_else(|_| Utc::now()),
        })
    }
}
