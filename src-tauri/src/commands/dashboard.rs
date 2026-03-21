use tauri::State;
use crate::db::Database;
use crate::error::Result;

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct DashboardSummary {
    pub total_agents: i32,
    pub active_agents: i32,
    pub total_issues: i32,
    pub open_issues: i32,
    pub total_projects: i32,
    pub active_projects: i32,
    pub total_goals: i32,
    pub completed_goals: i32,
    pub total_runs: i32,
    pub recent_runs: i32,
    pub total_cost_cents: i32,
    pub pending_approvals: i32,
}

#[tauri::command]
pub async fn get_dashboard_summary(db: State<'_, Database>, company_id: String) -> Result<DashboardSummary> {
    let conn = db.get_connection()?;

    let total_agents: i32 = conn.query_row(
        "SELECT COUNT(*) FROM agents WHERE company_id = ?",
        [&company_id], |row| row.get(0),
    ).unwrap_or(0);

    let active_agents: i32 = conn.query_row(
        "SELECT COUNT(*) FROM agents WHERE company_id = ? AND status IN ('idle', 'running')",
        [&company_id], |row| row.get(0),
    ).unwrap_or(0);

    let total_issues: i32 = conn.query_row(
        "SELECT COUNT(*) FROM issues WHERE company_id = ? AND hidden_at IS NULL",
        [&company_id], |row| row.get(0),
    ).unwrap_or(0);

    let open_issues: i32 = conn.query_row(
        "SELECT COUNT(*) FROM issues WHERE company_id = ? AND status IN ('backlog', 'todo', 'in_progress') AND hidden_at IS NULL",
        [&company_id], |row| row.get(0),
    ).unwrap_or(0);

    let total_projects: i32 = conn.query_row(
        "SELECT COUNT(*) FROM projects WHERE company_id = ? AND archived_at IS NULL",
        [&company_id], |row| row.get(0),
    ).unwrap_or(0);

    let active_projects: i32 = conn.query_row(
        "SELECT COUNT(*) FROM projects WHERE company_id = ? AND status = 'active' AND archived_at IS NULL",
        [&company_id], |row| row.get(0),
    ).unwrap_or(0);

    let total_goals: i32 = conn.query_row(
        "SELECT COUNT(*) FROM goals WHERE company_id = ?",
        [&company_id], |row| row.get(0),
    ).unwrap_or(0);

    let completed_goals: i32 = conn.query_row(
        "SELECT COUNT(*) FROM goals WHERE company_id = ? AND status = 'completed'",
        [&company_id], |row| row.get(0),
    ).unwrap_or(0);

    let total_runs: i32 = conn.query_row(
        "SELECT COUNT(*) FROM heartbeat_runs WHERE company_id = ?",
        [&company_id], |row| row.get(0),
    ).unwrap_or(0);

    let recent_runs: i32 = conn.query_row(
        "SELECT COUNT(*) FROM heartbeat_runs WHERE company_id = ? AND created_at > datetime('now', '-7 days')",
        [&company_id], |row| row.get(0),
    ).unwrap_or(0);

    let total_cost_cents: i32 = conn.query_row(
        "SELECT COALESCE(SUM(cost_cents), 0) FROM heartbeat_runs WHERE company_id = ?",
        [&company_id], |row| row.get(0),
    ).unwrap_or(0);

    let pending_approvals: i32 = conn.query_row(
        "SELECT COUNT(*) FROM approvals WHERE company_id = ? AND status = 'pending'",
        [&company_id], |row| row.get(0),
    ).unwrap_or(0);

    Ok(DashboardSummary {
        total_agents,
        active_agents,
        total_issues,
        open_issues,
        total_projects,
        active_projects,
        total_goals,
        completed_goals,
        total_runs,
        recent_runs,
        total_cost_cents,
        pending_approvals,
    })
}
