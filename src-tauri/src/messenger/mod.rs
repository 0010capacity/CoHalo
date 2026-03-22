pub mod telegram;
pub mod discord;
pub mod email;

use std::path::PathBuf;
use tauri::AppHandle;
use rusqlite::Connection;
use log::{info, error};

/// Start messenger polling for all enabled Telegram and Discord channels.
/// This spawns background threads that poll each channel's API for new messages.
pub fn start_messenger_polling(app: AppHandle, db_path: PathBuf) {
    let app_clone = app.clone();

    // Spawn a background thread to initialize polling after app setup
    std::thread::spawn(move || {
        // Wait a bit for the app to fully initialize
        std::thread::sleep(std::time::Duration::from_secs(2));

        if let Err(e) = initialize_polling(&app_clone, &db_path) {
            error!("Failed to initialize messenger polling: {}", e);
        }
    });
}

fn initialize_polling(app: &AppHandle, db_path: &PathBuf) -> Result<(), String> {
    // Open database connection
    let conn = Connection::open(db_path)
        .map_err(|e| format!("Failed to open database: {}", e))?;

    // Find all enabled messenger channels
    let mut stmt = conn.prepare(
        "SELECT id, company_id, channel_type, bot_token FROM messenger_channels WHERE is_enabled = 1"
    ).map_err(|e| format!("Failed to prepare statement: {}", e))?;

    let channels: Vec<(String, String, String, String)> = stmt
        .query_map([], |row| {
            Ok((
                row.get::<_, String>(0)?,  // id
                row.get::<_, String>(1)?,  // company_id
                row.get::<_, String>(2)?,  // channel_type
                row.get::<_, String>(3)?,   // bot_token
            ))
        })
        .map_err(|e| format!("Failed to query channels: {}", e))?
        .filter_map(|r| r.ok())
        .collect();

    if channels.is_empty() {
        info!("No enabled messenger channels found, skipping polling initialization");
        return Ok(());
    }

    info!("Starting messenger polling for {} channels", channels.len());

    for (channel_id, company_id, channel_type, bot_token) in channels {
        match channel_type.as_str() {
            "telegram" => {
                let app_clone = app.clone();
                let db_path = db_path.clone();
                let token = bot_token.clone();
                let cid = channel_id.clone();
                let comp_id = company_id.clone();

                std::thread::spawn(move || {
                    telegram::run_telegram_poller(&app_clone, &db_path, &cid, &comp_id, &token);
                });
            }
            "discord" => {
                let app_clone = app.clone();
                let db_path = db_path.clone();
                let token = bot_token.clone();
                let cid = channel_id.clone();
                let comp_id = company_id.clone();

                std::thread::spawn(move || {
                    discord::run_discord_poller(&app_clone, &db_path, &cid, &comp_id, &token);
                });
            }
            _ => {
                info!("Unknown messenger channel type: {}", channel_type);
            }
        }
    }

    Ok(())
}
