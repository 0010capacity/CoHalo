use tauri::State;
use crate::db::Database;
use crate::error::Result;

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct DashboardSummary {
    #[serde(rename = "companyId")]
    pub company_id: String,
    pub agents: AgentSummary,
    pub tasks: TaskSummary,
    pub costs: CostSummary,
    pub pendingApprovals: i32,
    pub staleTasks: i32,
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct AgentSummary {
    pub active: i32,
    pub running: i32,
    pub paused: i32,
    pub error: i32,
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct TaskSummary {
    pub open: i32,
    pub inProgress: i32,
    pub blocked: i32,
    pub done: i32,
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct CostSummary {
    pub monthSpendCents: i32,
    pub monthBudgetCents: i32,
    pub monthUtilizationPercent: i32,
}

#[tauri::command]
pub async fn get_dashboard_summary(db: State<'_, Database>, company_id: String) -> Result<DashboardSummary> {
    let conn = db.get_connection()?;

    // Agents summary
    let agents_idle: i32 = conn.query_row(
        "SELECT COUNT(*) FROM agents WHERE company_id = ? AND status = 'idle'",
        [&company_id], |row| row.get(0),
    ).unwrap_or(0);

    let agents_running: i32 = conn.query_row(
        "SELECT COUNT(*) FROM agents WHERE company_id = ? AND status = 'running'",
        [&company_id], |row| row.get(0),
    ).unwrap_or(0);

    let agents_paused: i32 = conn.query_row(
        "SELECT COUNT(*) FROM agents WHERE company_id = ? AND status = 'paused'",
        [&company_id], |row| row.get(0),
    ).unwrap_or(0);

    let agents_error: i32 = conn.query_row(
        "SELECT COUNT(*) FROM agents WHERE company_id = ? AND status = 'error'",
        [&company_id], |row| row.get(0),
    ).unwrap_or(0);

    // Tasks summary
    let tasks_open: i32 = conn.query_row(
        "SELECT COUNT(*) FROM issues WHERE company_id = ? AND status IN ('backlog', 'todo') AND hidden_at IS NULL",
        [&company_id], |row| row.get(0),
    ).unwrap_or(0);

    let tasks_in_progress: i32 = conn.query_row(
        "SELECT COUNT(*) FROM issues WHERE company_id = ? AND status = 'in_progress' AND hidden_at IS NULL",
        [&company_id], |row| row.get(0),
    ).unwrap_or(0);

    let tasks_blocked: i32 = conn.query_row(
        "SELECT COUNT(*) FROM issues WHERE company_id = ? AND status = 'blocked' AND hidden_at IS NULL",
        [&company_id], |row| row.get(0),
    ).unwrap_or(0);

    let tasks_done: i32 = conn.query_row(
        "SELECT COUNT(*) FROM issues WHERE company_id = ? AND status = 'done' AND hidden_at IS NULL",
        [&company_id], |row| row.get(0),
    ).unwrap_or(0);

    // Costs summary
    let month_spend_cents: i32 = conn.query_row(
        "SELECT COALESCE(SUM(cost_cents), 0) FROM heartbeat_runs WHERE company_id = ? AND created_at > datetime('now', '-30 days')",
        [&company_id], |row| row.get(0),
    ).unwrap_or(0);

    let pending_approvals: i32 = conn.query_row(
        "SELECT COUNT(*) FROM approvals WHERE company_id = ? AND status = 'pending'",
        [&company_id], |row| row.get(0),
    ).unwrap_or(0);

    Ok(DashboardSummary {
        company_id,
        agents: AgentSummary {
            active: agents_idle + agents_running,
            running: agents_running,
            paused: agents_paused,
            error: agents_error,
        },
        tasks: TaskSummary {
            open: tasks_open,
            inProgress: tasks_in_progress,
            blocked: tasks_blocked,
            done: tasks_done,
        },
        costs: CostSummary {
            monthSpendCents: month_spend_cents,
            monthBudgetCents: 0, // Not implemented yet
            monthUtilizationPercent: 0, // Not implemented yet
        },
        pendingApprovals: pending_approvals,
        staleTasks: 0, // Not implemented yet
    })
}
