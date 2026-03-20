mod error;
mod db;
mod models;
mod commands;

use tauri::Manager;
use db::Database;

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
            commands::create_goal,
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
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
