//! System notification implementation for Cohalo desktop app

use tauri::{AppHandle, Runtime};
use tauri_plugin_notification::NotificationExt;

/// Notification types with their default settings
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub enum NotificationType {
    NewIssue,
    IssueAssigned,
    AgentStatusChanged,
    ApprovalRequired,
    ChatMention,
    RunCompleted,
}

impl NotificationType {
    /// Get the notification title for this type
    pub fn title(&self) -> &'static str {
        match self {
            NotificationType::NewIssue => "New Issue",
            NotificationType::IssueAssigned => "Issue Assigned",
            NotificationType::AgentStatusChanged => "Agent Status Changed",
            NotificationType::ApprovalRequired => "Approval Required",
            NotificationType::ChatMention => "New Mention",
            NotificationType::RunCompleted => "Run Completed",
        }
    }
}

/// Send a desktop notification
#[allow(dead_code)]
pub fn send_notification<R: Runtime>(
    app: &AppHandle<R>,
    notification_type: NotificationType,
    body: &str,
    _data: Option<serde_json::Value>,
) -> Result<(), Box<dyn std::error::Error>> {
    app
        .notification()
        .builder()
        .title(notification_type.title())
        .body(body)
        .show()?;

    Ok(())
}

/// Send a notification for a new issue
#[allow(dead_code)]
pub fn notify_new_issue<R: Runtime>(
    app: &AppHandle<R>,
    issue_id: &str,
    issue_title: &str,
    company_prefix: &str,
) -> Result<(), Box<dyn std::error::Error>> {
    send_notification(
        app,
        NotificationType::NewIssue,
        &format!("#{}: {}", issue_id, issue_title),
        Some(serde_json::json!({
            "type": "issue",
            "issueId": issue_id,
            "companyPrefix": company_prefix,
        })),
    )
}

/// Send a notification for issue assignment
#[allow(dead_code)]
pub fn notify_issue_assigned<R: Runtime>(
    app: &AppHandle<R>,
    issue_id: &str,
    issue_title: &str,
    assignee_name: &str,
    company_prefix: &str,
) -> Result<(), Box<dyn std::error::Error>> {
    send_notification(
        app,
        NotificationType::IssueAssigned,
        &format!("#{} assigned to {}: {}", issue_id, assignee_name, issue_title),
        Some(serde_json::json!({
            "type": "issue",
            "issueId": issue_id,
            "companyPrefix": company_prefix,
        })),
    )
}

/// Send a notification for agent status change
#[allow(dead_code)]
pub fn notify_agent_status<R: Runtime>(
    app: &AppHandle<R>,
    agent_name: &str,
    status: &str,
    company_id: &str,
) -> Result<(), Box<dyn std::error::Error>> {
    send_notification(
        app,
        NotificationType::AgentStatusChanged,
        &format!("{} is now {}", agent_name, status),
        Some(serde_json::json!({
            "type": "agent",
            "agentName": agent_name,
            "companyId": company_id,
        })),
    )
}

/// Send a notification for approval request
#[allow(dead_code)]
pub fn notify_approval_required<R: Runtime>(
    app: &AppHandle<R>,
    approval_title: &str,
    agent_name: &str,
    company_prefix: &str,
) -> Result<(), Box<dyn std::error::Error>> {
    send_notification(
        app,
        NotificationType::ApprovalRequired,
        &format!("{} requests: {}", agent_name, approval_title),
        Some(serde_json::json!({
            "type": "approval",
            "companyPrefix": company_prefix,
        })),
    )
}

/// Send a notification for chat mention
#[allow(dead_code)]
pub fn notify_chat_mention<R: Runtime>(
    app: &AppHandle<R>,
    sender_name: &str,
    message_preview: &str,
    company_prefix: &str,
) -> Result<(), Box<dyn std::error::Error>> {
    let preview = if message_preview.len() > 50 {
        format!("{}...", &message_preview[..50])
    } else {
        message_preview.to_string()
    };
    send_notification(
        app,
        NotificationType::ChatMention,
        &format!("{} mentioned you: {}", sender_name, preview),
        Some(serde_json::json!({
            "type": "chat",
            "companyPrefix": company_prefix,
        })),
    )
}

/// Send a notification for completed run
#[allow(dead_code)]
pub fn notify_run_completed<R: Runtime>(
    app: &AppHandle<R>,
    agent_name: &str,
    issue_id: &str,
    success: bool,
    company_prefix: &str,
) -> Result<(), Box<dyn std::error::Error>> {
    let status = if success { "completed successfully" } else { "failed" };
    send_notification(
        app,
        NotificationType::RunCompleted,
        &format!("{} {} for #{}", agent_name, status, issue_id),
        Some(serde_json::json!({
            "type": "run",
            "issueId": issue_id,
            "companyPrefix": company_prefix,
        })),
    )
}
