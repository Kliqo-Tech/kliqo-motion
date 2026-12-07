use serde::Serialize;
use tauri::Manager;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Capabilities {
    os: &'static str,
    architecture: &'static str,
    desktop_session: &'static str,
    wallpaper_available: bool,
    version: String,
    data_dir: Option<String>,
}

#[tauri::command]
pub fn get_capabilities(app: tauri::AppHandle) -> Capabilities {
    let os = std::env::consts::OS;
    let desktop_session = match os {
        "linux" => linux_session(
            std::env::var("XDG_SESSION_TYPE").ok().as_deref(),
            std::env::var_os("WAYLAND_DISPLAY").is_some_and(|value| !value.is_empty()),
            std::env::var_os("DISPLAY").is_some_and(|value| !value.is_empty()),
        ),
        "macos" => "appkit",
        "windows" => "win32",
        _ => "unknown",
    };

    Capabilities {
        os,
        architecture: std::env::consts::ARCH,
        desktop_session,
        wallpaper_available: crate::native_wallpaper::available(&app),
        version: app.package_info().version.to_string(),
        data_dir: app
            .path()
            .app_data_dir()
            .ok()
            .map(|path| path.display().to_string()),
    }
}

fn linux_session(session_type: Option<&str>, wayland: bool, x11: bool) -> &'static str {
    if session_type == Some("wayland") || wayland {
        "wayland"
    } else if x11 {
        "x11"
    } else {
        "unknown"
    }
}

#[cfg(test)]
mod tests {
    use super::linux_session;

    #[test]
    fn wayland_takes_precedence_over_xwayland() {
        assert_eq!(linux_session(Some("wayland"), false, true), "wayland");
        assert_eq!(linux_session(None, true, true), "wayland");
    }

    #[test]
    fn x11_requires_a_display() {
        assert_eq!(linux_session(Some("x11"), false, false), "unknown");
        assert_eq!(linux_session(None, false, true), "x11");
    }
}
