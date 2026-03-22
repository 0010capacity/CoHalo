use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

/// Analysis workflow definition
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AnalysisWorkflow {
    pub id: String,
    pub company_id: String,
    pub name: String,
    pub description: Option<String>,
    pub steps_json: String,
    pub is_enabled: bool,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

/// Analysis run - individual execution record
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AnalysisRun {
    pub id: String,
    pub workflow_id: String,
    pub company_id: String,
    pub status: String,
    pub triggered_by: Option<String>,
    pub trigger_type: String,
    pub started_at: Option<DateTime<Utc>>,
    pub completed_at: Option<DateTime<Utc>>,
    pub error: Option<String>,
    pub created_at: DateTime<Utc>,
}

/// Analysis run step - individual step result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AnalysisRunStep {
    pub id: String,
    pub run_id: String,
    pub step_order: i32,
    pub agent_id: Option<String>,
    pub agent_role: Option<String>,
    pub document_id: Option<String>,
    pub status: String,
    pub prompt: Option<String>,
    pub result: Option<String>,
    pub error: Option<String>,
    pub started_at: Option<DateTime<Utc>>,
    pub completed_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
}

/// Step definition in a workflow
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WorkflowStep {
    pub order: i32,
    pub agent_role: String,
    pub prompt_template: String,
    pub description: String,
}

impl AnalysisWorkflow {
    pub fn from_row(row: &rusqlite::Row) -> rusqlite::Result<Self> {
        Ok(AnalysisWorkflow {
            id: row.get::<_, String>("id")?,
            company_id: row.get::<_, String>("company_id")?,
            name: row.get::<_, String>("name")?,
            description: row.get::<_, Option<String>>("description")?,
            steps_json: row.get::<_, String>("steps_json")?,
            is_enabled: row.get::<_, i32>("is_enabled")? != 0,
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

    pub fn get_steps(&self) -> Vec<WorkflowStep> {
        serde_json::from_str(&self.steps_json).unwrap_or_default()
    }
}

impl AnalysisRun {
    pub fn from_row(row: &rusqlite::Row) -> rusqlite::Result<Self> {
        Ok(AnalysisRun {
            id: row.get::<_, String>("id")?,
            workflow_id: row.get::<_, String>("workflow_id")?,
            company_id: row.get::<_, String>("company_id")?,
            status: row.get::<_, String>("status")?,
            triggered_by: row.get::<_, Option<String>>("triggered_by")?,
            trigger_type: row.get::<_, String>("trigger_type")?,
            started_at: row
                .get::<_, Option<String>>("started_at")?
                .and_then(|s| s.parse().ok()),
            completed_at: row
                .get::<_, Option<String>>("completed_at")?
                .and_then(|s| s.parse().ok()),
            error: row.get::<_, Option<String>>("error")?,
            created_at: row
                .get::<_, String>("created_at")?
                .parse()
                .unwrap_or_else(|_| Utc::now()),
        })
    }
}

impl AnalysisRunStep {
    pub fn from_row(row: &rusqlite::Row) -> rusqlite::Result<Self> {
        Ok(AnalysisRunStep {
            id: row.get::<_, String>("id")?,
            run_id: row.get::<_, String>("run_id")?,
            step_order: row.get::<_, i32>("step_order")?,
            agent_id: row.get::<_, Option<String>>("agent_id")?,
            agent_role: row.get::<_, Option<String>>("agent_role")?,
            document_id: row.get::<_, Option<String>>("document_id")?,
            status: row.get::<_, String>("status")?,
            prompt: row.get::<_, Option<String>>("prompt")?,
            result: row.get::<_, Option<String>>("result")?,
            error: row.get::<_, Option<String>>("error")?,
            started_at: row
                .get::<_, Option<String>>("started_at")?
                .and_then(|s| s.parse().ok()),
            completed_at: row
                .get::<_, Option<String>>("completed_at")?
                .and_then(|s| s.parse().ok()),
            created_at: row
                .get::<_, String>("created_at")?
                .parse()
                .unwrap_or_else(|_| Utc::now()),
        })
    }
}
