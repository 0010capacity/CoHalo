mod error;
pub mod validation;
pub mod db;
pub mod models;
pub mod commands;
pub mod runtime;
pub mod adapters;

use tauri::Manager;
use db::Database;
use runtime::ProcessRegistry;
use adapters::AdapterRegistry;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_shell::init())
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }

            // Initialize database
            let db = Database::new(&app.handle())?;
            app.manage(db);

            // Initialize process registry
            let registry = ProcessRegistry::new(app.handle().clone());
            app.manage(registry);

            // Initialize adapter registry
            let adapters = AdapterRegistry::new();
            app.manage(std::sync::Arc::new(adapters));

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            // Companies
            commands::get_companies,
            commands::get_company,
            commands::create_company,
            commands::update_company,
            commands::delete_company,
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
            commands::cancel_heartbeat_run,
            commands::get_agent_runtime_state,
            commands::reset_agent_session,
            commands::get_agent_task_sessions,
            commands::set_agent_task_session,
            commands::create_heartbeat_run_event,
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
            // Activity
            commands::list_activities,
            // Dashboard
            commands::get_dashboard_summary,
            // Sidebar badges
            commands::get_sidebar_badges,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
