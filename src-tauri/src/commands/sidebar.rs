use tauri::State;
use crate::db::Database;
use crate::error::Result;

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct SidebarBadges {
    pub unread_chat: i32,
    pub open_issues: i32,
    pub pending_approvals: i32,
    pub active_agents: i32,
    pub running_agents: i32,
}

#[tauri::command]
pub async fn get_sidebar_badges(db: State<'_, Database>, company_id: String) -> Result<SidebarBadges> {
    let conn = db.get_connection()?;

    let open_issues: i32 = conn.query_row(
        "SELECT COUNT(*) FROM issues WHERE company_id = ? AND status IN ('backlog', 'todo', 'in_progress') AND hidden_at IS NULL",
        [&company_id], |row| row.get(0),
    ).unwrap_or(0);

    let pending_approvals: i32 = conn.query_row(
        "SELECT COUNT(*) FROM approvals WHERE company_id = ? AND status = 'pending'",
        [&company_id], |row| row.get(0),
    ).unwrap_or(0);

    let active_agents: i32 = conn.query_row(
        "SELECT COUNT(*) FROM agents WHERE company_id = ? AND status = 'idle'",
        [&company_id], |row| row.get(0),
    ).unwrap_or(0);

    let running_agents: i32 = conn.query_row(
        "SELECT COUNT(*) FROM agents WHERE company_id = ? AND status = 'running'",
        [&company_id], |row| row.get(0),
    ).unwrap_or(0);

    // Count unread chat (messages not yet read - for now, count all messages as proxy)
    let unread_chat: i32 = conn.query_row(
        "SELECT COUNT(*) FROM chat_messages WHERE company_id = ?",
        [&company_id], |row| row.get(0),
    ).unwrap_or(0);

    Ok(SidebarBadges {
        unread_chat,
        open_issues,
        pending_approvals,
        active_agents,
        running_agents,
    })
}
