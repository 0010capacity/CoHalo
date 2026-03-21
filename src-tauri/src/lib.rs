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
            // Goals
            commands::get_goals,
            commands::get_goal,
            commands::create_goal,
            commands::update_goal,
            commands::delete_goal,
            // Meetings
            commands::get_meetings,
            commands::create_meeting,
            // Chat
            commands::get_chat_messages,
            commands::create_chat_message,
            // Documents
            commands::get_documents,
            commands::create_document,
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
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
