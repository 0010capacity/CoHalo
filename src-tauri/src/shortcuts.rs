//! Global shortcut implementation for Cohalo desktop app

use tauri::{AppHandle, Emitter, Manager, Runtime};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut};

/// Default keyboard shortcuts
pub const SHORTCUT_COMMAND_PALETTE: &str = "CommandOrControl+K";
pub const SHORTCUT_NEW_ISSUE: &str = "CommandOrControl+N";
pub const SHORTCUT_SETTINGS: &str = "CommandOrControl+,";
pub const SHORTCUT_NEW_AGENT: &str = "CommandOrControl+Shift+A";

/// Setup global shortcuts
///
/// Returns Ok even if some shortcuts fail to register (e.g., if another app
/// has claimed them). Shortcuts are best-effort and shouldn't crash the app.
pub fn setup_shortcuts<R: Runtime>(app: &AppHandle<R>) -> Result<(), Box<dyn std::error::Error>> {
    // Command Palette: Cmd/Ctrl + K
    let cmd_k = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SUPER), Code::KeyK);
    let app_handle = app.clone();
    if let Err(e) = app.global_shortcut().on_shortcut(cmd_k, move |_app, _shortcut, _event| {
        if let Some(window) = app_handle.get_webview_window("main") {
            let _ = window.emit("shortcut:command-palette", ());
        }
    }) {
        eprintln!("Warning: Failed to register Cmd+K shortcut handler: {}", e);
    }

    // New Issue: Cmd/Ctrl + N
    let cmd_n = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SUPER), Code::KeyN);
    let app_handle = app.clone();
    if let Err(e) = app.global_shortcut().on_shortcut(cmd_n, move |_app, _shortcut, _event| {
        if let Some(window) = app_handle.get_webview_window("main") {
            let _ = window.show();
            let _ = window.set_focus();
            let _ = window.emit("shortcut:new-issue", ());
        }
    }) {
        eprintln!("Warning: Failed to register Cmd+N shortcut handler: {}", e);
    }

    // Settings: Cmd/Ctrl + ,
    let cmd_comma = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SUPER), Code::Comma);
    let app_handle = app.clone();
    if let Err(e) = app.global_shortcut().on_shortcut(cmd_comma, move |_app, _shortcut, _event| {
        if let Some(window) = app_handle.get_webview_window("main") {
            let _ = window.show();
            let _ = window.set_focus();
            let _ = window.emit("shortcut:settings", ());
        }
    }) {
        eprintln!("Warning: Failed to register Cmd+, shortcut handler: {}", e);
    }

    // New Agent: Cmd/Ctrl + Shift + A
    let cmd_shift_a = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SUPER | Modifiers::SHIFT), Code::KeyA);
    let app_handle = app.clone();
    if let Err(e) = app.global_shortcut().on_shortcut(cmd_shift_a, move |_app, _shortcut, _event| {
        if let Some(window) = app_handle.get_webview_window("main") {
            let _ = window.show();
            let _ = window.set_focus();
            let _ = window.emit("shortcut:new-agent", ());
        }
    }) {
        eprintln!("Warning: Failed to register Cmd+Shift+A shortcut handler: {}", e);
    }

    // Register all shortcuts (best-effort - don't fail if already claimed by another app)
    if let Err(e) = app.global_shortcut().register(cmd_k) {
        eprintln!("Warning: Could not register Cmd+K shortcut (may be claimed by another app): {}", e);
    }
    if let Err(e) = app.global_shortcut().register(cmd_n) {
        eprintln!("Warning: Could not register Cmd+N shortcut (may be claimed by another app): {}", e);
    }
    if let Err(e) = app.global_shortcut().register(cmd_comma) {
        eprintln!("Warning: Could not register Cmd+, shortcut (may be claimed by another app): {}", e);
    }
    if let Err(e) = app.global_shortcut().register(cmd_shift_a) {
        eprintln!("Warning: Could not register Cmd+Shift+A shortcut (may be claimed by another app): {}", e);
    }

    Ok(())
}

/// Get list of all registered shortcuts with their descriptions
#[allow(dead_code)]
pub fn get_shortcut_list() -> Vec<(String, String)> {
    vec![
        (SHORTCUT_COMMAND_PALETTE.to_string(), "Command Palette".to_string()),
        (SHORTCUT_NEW_ISSUE.to_string(), "New Issue".to_string()),
        (SHORTCUT_SETTINGS.to_string(), "Settings".to_string()),
        (SHORTCUT_NEW_AGENT.to_string(), "New Agent".to_string()),
    ]
}
