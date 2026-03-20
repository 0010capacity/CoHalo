use std::path::PathBuf;
use std::sync::Mutex;
use rusqlite::Connection;
use tauri::Manager;
use crate::error::{AppError, Result};
use super::schema::run_migrations;

pub struct Database(Mutex<Connection>);

impl Database {
    pub fn new(app_handle: &tauri::AppHandle) -> Result<Self> {
        let app_data_dir = app_handle.path().app_data_dir()
            .expect("Failed to get app data directory");

        std::fs::create_dir_all(&app_data_dir)
            .expect("Failed to create app data directory");

        let db_path = app_data_dir.join("cohalo.db");
        let conn = Connection::open(&db_path)?;

        // Enable foreign keys
        conn.execute_batch("PRAGMA foreign_keys = ON;")?;

        // Run migrations
        run_migrations(&conn)?;

        Ok(Database(Mutex::new(conn)))
    }

    pub fn get_connection(&self) -> Result<std::sync::MutexGuard<'_, Connection>> {
        self.0.lock().map_err(|e| AppError::Internal(format!("Database lock poisoned: {}", e)))
    }
}

pub fn get_db_path(app_handle: &tauri::AppHandle) -> PathBuf {
    let app_data_dir = app_handle.path().app_data_dir()
        .expect("Failed to get app data directory");
    app_data_dir.join("cohalo.db")
}
