//! System tray implementation for Cohalo desktop app

use tauri::{
    image::Image,
    menu::{Menu, MenuItem},
    tray::{TrayIcon, TrayIconBuilder},
    AppHandle, Emitter, Manager, Runtime,
};

/// Setup the system tray with menu items
#[allow(deprecated)]
pub fn setup_tray<R: Runtime>(app: &AppHandle<R>) -> Result<TrayIcon<R>, Box<dyn std::error::Error>> {
    // Create menu items
    let dashboard = MenuItem::with_id(app, "dashboard", "Open Dashboard", true, None::<&str>)?;
    let new_issue = MenuItem::with_id(app, "new_issue", "New Issue", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;

    // Build the menu
    let menu = Menu::with_items(app, &[&dashboard, &new_issue, &quit])?;

    // Build the tray icon
    let tray = TrayIconBuilder::new()
        .icon(get_tray_icon()?)
        .menu(&menu)
        .show_menu_on_left_click(true)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "dashboard" => {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.show();
                    let _ = window.set_focus();
                }
            }
            "new_issue" => {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.show();
                    let _ = window.set_focus();
                    // Emit event to frontend to open new issue dialog
                    let _ = window.emit("tray:new-issue", ());
                }
            }
            "quit" => {
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            // Double-click to show window
            if let tauri::tray::TrayIconEvent::Click {
                button: tauri::tray::MouseButton::Left,
                button_state: tauri::tray::MouseButtonState::Up,
                ..
            } = event {
                let app = tray.app_handle();
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.show();
                    let _ = window.set_focus();
                }
            }
        })
        .build(app)?;

    Ok(tray)
}

/// Get the tray icon - uses bundled icon or default
fn get_tray_icon() -> Result<Image<'static>, Box<dyn std::error::Error>> {
    // Try to load the app icon - use PNG format
    #[cfg(target_os = "macos")]
    {
        let bytes = include_bytes!("../icons/128x128.png");
        let img = image::load_from_memory(bytes)?;
        let rgba = img.to_rgba8();
        let (width, height) = rgba.dimensions();
        Ok(Image::new_owned(rgba.into_raw(), width, height))
    }

    #[cfg(not(target_os = "macos"))]
    {
        let bytes = include_bytes!("../icons/32x32.png");
        let img = image::load_from_memory(bytes)?;
        let rgba = img.to_rgba8();
        let (width, height) = rgba.dimensions();
        Ok(Image::new_owned(rgba.into_raw(), width, height))
    }
}
