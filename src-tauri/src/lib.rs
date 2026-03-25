mod error;
pub mod validation;
pub mod db;
pub mod models;
pub mod commands;
pub mod runtime;
pub mod adapters;
pub mod messenger;
pub mod scheduler;
pub mod services;
pub mod tray;
pub mod shortcuts;
pub mod notifications;

use std::sync::Arc;
use tauri::Manager;
use db::Database;
use runtime::{ProcessRegistry, EventEmitter};
use adapters::AdapterRegistry;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_log::Builder::default().build())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_store::Builder::new().build())
        .setup(|app| {
            // Initialize database
            let db = Database::new(&app.handle())?;
            app.manage(db);

            // Initialize process registry (wrapped in Arc for background thread access)
            let registry = Arc::new(ProcessRegistry::new(app.handle().clone()));
            app.manage(registry.clone());

            // Initialize adapter registry
            let adapters = Arc::new(AdapterRegistry::new());
            app.manage(adapters.clone());

            // Initialize event emitter for frontend notifications
            let emitter = EventEmitter::new(app.handle().clone());
            app.manage(emitter);

            // Initialize messenger polling (Telegram/Discord)
            let app_for_messenger = app.handle().clone();
            let db_path = app_for_messenger.path().app_data_dir()
                .expect("Failed to get app data dir");
            let db_path_copy = db_path.join("cohalo.db");
            messenger::start_messenger_polling(app_for_messenger.clone(), db_path_copy.clone());

            // Initialize scheduled tasks scheduler
            let app_for_scheduler = app.handle().clone();
            scheduler::start_scheduler(app_for_scheduler, db_path_copy, registry.clone(), adapters.clone());

            // Setup system tray
            tray::setup_tray(app.handle())?;

            // Setup global shortcuts
            shortcuts::setup_shortcuts(app.handle())?;

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            // Companies
            commands::get_companies,
            commands::get_company,
            commands::create_company,
            commands::update_company,
            commands::delete_company,
            commands::reset_all_companies,
            // Agents
            commands::get_agents,
            commands::get_agent,
            commands::create_agent,
            commands::update_agent,
            commands::delete_agent,
            commands::invoke_agent,
            commands::start_agent_invocation,
            commands::get_invocation_status,
            commands::complete_invocation,
            // Projects
            commands::get_projects,
            commands::get_project,
            commands::create_project,
            commands::update_project,
            commands::delete_project,
            commands::archive_project,
            // Issues
            commands::get_issues,
            commands::get_issue,
            commands::create_issue,
            commands::update_issue,
            commands::delete_issue,
            // Issue comments
            commands::list_issue_comments,
            commands::create_issue_comment,
            commands::update_issue_comment,
            commands::delete_issue_comment,
            // Labels
            commands::list_labels,
            commands::create_label,
            commands::delete_label,
            commands::set_issue_labels,
            commands::get_issue_labels,
            // Issue read states
            commands::mark_issue_read,
            commands::mark_all_issues_read,
            commands::get_unread_issue_count,
            // Skills
            commands::get_skills,
            commands::get_skill,
            commands::create_skill,
            commands::update_skill,
            commands::delete_skill,
            commands::list_agent_skills,
            commands::assign_skill,
            commands::unassign_skill,
            commands::update_agent_skill_config,
            // Goals
            commands::get_goals,
            commands::get_goal,
            commands::create_goal,
            commands::update_goal,
            commands::delete_goal,
            // Meetings
            commands::get_meetings,
            commands::get_meeting,
            commands::create_meeting,
            commands::conclude_meeting,
            commands::cancel_meeting,
            commands::delete_meeting,
            commands::get_meeting_messages,
            commands::create_meeting_message,
            // Chat
            commands::get_chat_messages,
            commands::create_chat_message,
            commands::resolve_chat_action,
            commands::clear_chat_messages,
            // Documents
            commands::get_documents,
            commands::get_document,
            commands::create_document,
            commands::update_document,
            commands::delete_document,
            commands::get_document_versions,
            commands::get_document_version,
            commands::restore_document_version,
            // Personas
            commands::write_persona_file,
            // Runtime
            commands::test_spawn_process,
            commands::spawn_agent_process,
            commands::wait_for_process,
            commands::cancel_process,
            commands::get_process_info,
            commands::list_company_processes,
            commands::list_agent_processes,
            // Heartbeats
            commands::get_heartbeat_runs,
            commands::get_heartbeat_run,
            commands::get_heartbeat_run_events,
            commands::get_heartbeat_runs_for_issue,
            commands::get_issues_for_run,
            commands::cancel_heartbeat_run,
            commands::get_agent_runtime_state,
            commands::reset_agent_session,
            commands::get_agent_task_sessions,
            commands::set_agent_task_session,
            commands::create_heartbeat_run_event,
            commands::get_live_runs_for_issue,
            commands::get_active_run_for_issue,
            commands::get_live_runs_for_company,
            // Wakeup
            commands::request_agent_wakeup,
            commands::get_wakeup_requests,
            commands::get_pending_wakeup_requests,
            commands::claim_wakeup_request,
            commands::complete_wakeup_request,
            commands::cancel_wakeup_request,
            commands::process_wakeup_queue,
            // Adapter models
            commands::get_adapter_models,
            commands::test_adapter_environment,
            // Agent config revisions
            commands::list_agent_config_revisions,
            commands::get_agent_config_revision,
            commands::create_agent_config_revision,
            commands::restore_agent_config_revision,
            // Secretary
            commands::update_secretary_settings,
            // Apply template
            commands::apply_template,
            // Activity
            commands::list_activities,
            // Dashboard
            commands::get_dashboard_summary,
            // Sidebar badges
            commands::get_sidebar_badges,
            // Costs
            commands::list_cost_events,
            commands::get_cost_summary,
            commands::get_cost_by_agent,
            commands::get_cost_by_provider_model,
            commands::get_cost_by_project,
            commands::get_window_spend,
            commands::create_cost_event,
            // Approvals
            commands::list_approvals,
            commands::get_approval,
            commands::create_approval,
            commands::review_approval,
            commands::delete_approval,
            commands::list_approval_comments,
            commands::create_approval_comment,
            commands::update_approval_comment,
            commands::delete_approval_comment,
            // Issue attachments
            commands::list_issue_attachments,
            commands::create_issue_attachment,
            commands::delete_issue_attachment,
            // Messenger
            commands::list_messenger_channels,
            commands::get_messenger_channel,
            commands::upsert_messenger_channel,
            commands::delete_messenger_channel,
            commands::list_messenger_sessions,
            commands::create_messenger_session,
            commands::update_messenger_session,
            commands::delete_messenger_session,
            commands::get_inbox_messages,
            commands::mark_inbox_processed,
            // Secrets
            commands::list_secrets,
            commands::get_secret,
            commands::get_secret_value,
            commands::create_secret,
            commands::update_secret,
            commands::rotate_secret,
            commands::delete_secret,
            commands::list_secret_versions,
            // Adapter management
            commands::list_adapter_skills,
            commands::sync_adapter_skills,
            commands::list_adapter_sessions,
            commands::get_adapter_session,
            commands::delete_adapter_session,
            // Quota management
            commands::get_quota_windows,
            commands::create_quota_window,
            commands::update_quota_window,
            commands::delete_quota_window,
            commands::check_quota_limit,
            // Scheduled tasks
            commands::list_scheduled_tasks,
            commands::get_scheduled_task,
            commands::create_scheduled_task,
            commands::update_scheduled_task,
            commands::delete_scheduled_task,
            commands::toggle_scheduled_task,
            // Prompt helper
            commands::refine_schedule_prompt,
            // Analysis workflows
            commands::list_analysis_workflows,
            commands::get_analysis_workflow,
            commands::create_analysis_workflow,
            commands::delete_analysis_workflow,
            commands::list_analysis_runs,
            commands::get_analysis_run,
            commands::get_analysis_run_steps,
            commands::trigger_analysis_run,
            commands::extract_issues_from_report,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
