use std::sync::atomic::{AtomicBool, Ordering};

use tauri::{
    App, AppHandle, Manager, State, WindowEvent,
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
};
use tauri_plugin_autostart::ManagerExt;

use crate::{
    library_commands::{CommandError, CommandResult, work},
    native_wallpaper::WallpaperState,
};

#[derive(Default)]
pub struct SystemState {
    keep_running: AtomicBool,
    tray_available: AtomicBool,
}

#[tauri::command]
pub fn set_keep_running(state: State<'_, SystemState>, enabled: bool) -> bool {
    let effective = enabled && state.tray_available.load(Ordering::Relaxed);
    state.keep_running.store(effective, Ordering::Relaxed);
    state.tray_available.load(Ordering::Relaxed)
}

fn login_error() -> CommandError {
    CommandError {
        code: "autostart",
        message: "Não foi possível consultar ou alterar o início de sessão.",
    }
}

#[tauri::command]
pub async fn autostart_enabled(app: AppHandle) -> CommandResult<bool> {
    work(move || app.autolaunch().is_enabled().map_err(|_| login_error())).await
}

#[tauri::command]
pub async fn set_autostart(app: AppHandle, enabled: bool) -> CommandResult<bool> {
    work(move || {
        let launch = app.autolaunch();
        if enabled {
            launch.enable()
        } else {
            launch.disable()
        }
        .map_err(|_| login_error())?;
        launch.is_enabled().map_err(|_| login_error())
    })
    .await
}

fn show_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

pub fn configure_tray(app: &App) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, "show", "Abrir Kliqo Motion", true, None::<&str>)?;
    let pause = MenuItem::with_id(app, "pause", "Pausar / retomar", true, None::<&str>)?;
    let stop = MenuItem::with_id(app, "stop", "Remover wallpapers", true, None::<&str>)?;
    let exit = MenuItem::with_id(app, "quit", "Sair do Kliqo Motion", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &pause, &stop, &exit])?;
    let mut tray = TrayIconBuilder::with_id("kliqo-motion")
        .menu(&menu)
        .tooltip("Kliqo Motion")
        .show_menu_on_left_click(false)
        .show_menu_on_right_click(true)
        .on_tray_icon_event(|tray, event| {
            if matches!(
                event,
                TrayIconEvent::Click {
                    button: MouseButton::Left,
                    button_state: MouseButtonState::Up,
                    ..
                }
            ) {
                show_main_window(tray.app_handle());
            }
        })
        .on_menu_event(|app, event| {
            let id = event.id().as_ref();
            if id == "show" {
                show_main_window(app);
                return;
            }
            let app = app.clone();
            let id = id.to_owned();
            tauri::async_runtime::spawn_blocking(move || {
                let state = app.state::<WallpaperState>();
                match id.as_str() {
                    "pause" => {
                        let _ = state.pause(None);
                    }
                    "stop" => {
                        let _ = state.stop(None, None);
                    }
                    "quit" => {
                        let _ = state.stop(None, None);
                        app.exit(0);
                    }
                    _ => {}
                }
            });
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    app.state::<SystemState>()
        .tray_available
        .store(true, Ordering::Relaxed);
    Ok(())
}

pub fn window_event(window: &tauri::Window, event: &WindowEvent) {
    let state = window.state::<SystemState>();
    if let WindowEvent::CloseRequested { api, .. } = event
        && window.label() == "main"
        && state.keep_running.load(Ordering::Relaxed)
        && window.hide().is_ok()
    {
        api.prevent_close();
    }
}
