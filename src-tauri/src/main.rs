#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod desktop_system;
mod library_commands;
mod native_wallpaper;
mod platform;

fn main() {
    tauri::Builder::default()
        .manage(native_wallpaper::WallpaperState::default())
        .manage(desktop_system::SystemState::default())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .setup(|app| {
            if let Err(error) = desktop_system::configure_tray(app) {
                eprintln!("Barra de sistema indisponível: {error}");
            }
            native_wallpaper::supervise(app.handle().clone());
            Ok(())
        })
        .on_window_event(desktop_system::window_event)
        .invoke_handler(tauri::generate_handler![
            platform::get_capabilities,
            desktop_system::autostart_enabled,
            desktop_system::set_autostart,
            desktop_system::set_keep_running,
            native_wallpaper::wallpaper_displays,
            library_commands::list_wallpapers,
            library_commands::import_wallpaper,
            library_commands::import_wallpaper_samples,
            library_commands::rename_wallpaper,
            library_commands::set_wallpaper_favorite,
            library_commands::remove_wallpaper,
            library_commands::save_wallpaper_loop,
            library_commands::prepare_gif_preview,
            native_wallpaper::apply_wallpaper,
            native_wallpaper::pause_wallpaper,
            native_wallpaper::stop_wallpaper,
            native_wallpaper::wallpaper_session,
            native_wallpaper::wallpaper_thumbnail,
        ])
        .run(tauri::generate_context!())
        .expect("falha ao iniciar Kliqo Motion");
}
