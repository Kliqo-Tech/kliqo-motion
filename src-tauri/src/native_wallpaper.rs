use std::{
    ffi::OsString,
    io::{BufRead, BufReader, Write},
    path::PathBuf,
    process::{Child, Command, Stdio},
    sync::{Mutex, mpsc},
    time::Duration,
};

use kliqo_library::Fit;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, ipc::Response};

use crate::library_commands::{CommandError, CommandResult, with_library, work};

#[derive(Default)]
pub struct WallpaperState(Mutex<Vec<Session>>);

#[derive(Clone, Serialize)]
pub struct WallpaperSession {
    id: i64,
    paused: bool,
    monitor: Option<u32>,
}

struct Session {
    child: Child,
    status: WallpaperSession,
    executable: PathBuf,
    args: Vec<OsString>,
    recovered: bool,
}

#[derive(Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopPolicy {
    monitor: Option<u32>,
    profile: Profile,
    pause_on_battery: bool,
    pause_on_full_screen: bool,
    pause_on_lock: bool,
    #[serde(skip_deserializing)]
    start_paused: bool,
}

#[derive(Default, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
enum Profile {
    Economy,
    #[default]
    Balanced,
    Performance,
}

fn error(code: &'static str, message: &'static str) -> CommandError {
    CommandError { code, message }
}

fn unavailable() -> CommandError {
    error(
        "desktop_unavailable",
        "O motor de desktop ainda não está disponível neste ambiente.",
    )
}

fn session_error() -> CommandError {
    error(
        "desktop_session",
        "Não foi possível controlar o wallpaper ativo.",
    )
}

fn helper(app: &AppHandle) -> Option<PathBuf> {
    if !cfg!(target_os = "macos") {
        return None;
    }
    let path = app.path().resource_dir().ok()?.join("kliqo-native");
    path.is_file().then_some(path)
}

pub(crate) fn available(app: &AppHandle) -> bool {
    helper(app).is_some()
}

impl Session {
    fn send(&mut self, command: &[u8]) -> CommandResult<()> {
        self.child
            .stdin
            .as_mut()
            .ok_or_else(session_error)?
            .write_all(command)
            .map_err(|_| session_error())
    }
}

impl Drop for Session {
    fn drop(&mut self) {
        let _ = self.send(b"stop\n");
        self.child.stdin.take();
        for _ in 0..20 {
            if matches!(self.child.try_wait(), Ok(Some(_))) {
                return;
            }
            std::thread::sleep(Duration::from_millis(20));
        }
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

impl Session {
    fn start(
        executable: PathBuf,
        args: Vec<OsString>,
        status: WallpaperSession,
    ) -> CommandResult<Self> {
        let child = Command::new(&executable)
            .args(&args)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .spawn()
            .map_err(|_| session_error())?;
        let mut session = Self {
            child,
            status,
            executable,
            args,
            recovered: false,
        };
        let output = session.child.stdout.take().ok_or_else(session_error)?;
        let (send, receive) = mpsc::sync_channel(1);
        std::thread::spawn(move || {
            let mut line = String::new();
            let read = BufReader::new(output).read_line(&mut line).is_ok();
            let _ = send.send(read && line.trim_end() == "ready");
        });
        if receive.recv_timeout(Duration::from_secs(16)) != Ok(true) {
            return Err(error(
                "desktop_start",
                "Não foi possível iniciar o wallpaper no monitor escolhido.",
            ));
        }
        if session.status.paused {
            session.send(b"pause\n")?;
        }
        Ok(session)
    }
}

impl WallpaperState {
    fn snapshot(&self) -> CommandResult<Vec<WallpaperSession>> {
        let sessions = self.0.lock().map_err(|_| session_error())?;
        Ok(sessions
            .iter()
            .map(|session| session.status.clone())
            .collect())
    }

    pub(crate) fn pause(&self, desired: Option<bool>) -> CommandResult<Vec<WallpaperSession>> {
        let mut sessions = self.0.lock().map_err(|_| session_error())?;
        let paused =
            desired.unwrap_or_else(|| sessions.iter().any(|session| !session.status.paused));
        for session in sessions.iter_mut() {
            // Keep intent even if the process is between failure and recovery.
            session.status.paused = paused;
            let _ = session.send(if paused { b"pause\n" } else { b"resume\n" });
        }
        Ok(sessions
            .iter()
            .map(|session| session.status.clone())
            .collect())
    }

    pub(crate) fn stop(
        &self,
        id: Option<i64>,
        monitor: Option<u32>,
    ) -> CommandResult<Vec<WallpaperSession>> {
        let removed = {
            let mut sessions = self.0.lock().map_err(|_| session_error())?;
            let mut removed = Vec::new();
            let mut index = 0;
            while index < sessions.len() {
                if selected(&sessions[index].status, id, monitor) {
                    removed.push(sessions.remove(index));
                } else {
                    index += 1;
                }
            }
            removed
        };
        drop(removed);
        self.snapshot()
    }

    fn recover(&self) {
        let Ok(mut sessions) = self.0.lock() else {
            return;
        };
        sessions.retain_mut(|session| {
            if matches!(session.child.try_wait(), Ok(None)) {
                return true;
            }
            if session.recovered {
                return false;
            }
            let mut args = session.args.clone();
            if let Some(last) = args.last_mut()
                && let Ok(mut options) =
                    serde_json::from_str::<serde_json::Value>(&last.to_string_lossy())
            {
                options["startPaused"] = session.status.paused.into();
                *last = options.to_string().into();
            }
            if let Ok(mut restored) =
                Session::start(session.executable.clone(), args, session.status.clone())
            {
                restored.recovered = true;
                *session = restored;
                true
            } else {
                false
            }
        });
    }
}

pub(crate) fn supervise(app: AppHandle) {
    std::thread::spawn(move || {
        loop {
            std::thread::sleep(Duration::from_secs(2));
            app.state::<WallpaperState>().recover();
        }
    });
}

#[tauri::command]
pub async fn wallpaper_session(app: AppHandle) -> CommandResult<Vec<WallpaperSession>> {
    work(move || app.state::<WallpaperState>().snapshot()).await
}

#[tauri::command]
pub async fn apply_wallpaper(
    app: AppHandle,
    id: i64,
    fit: Fit,
    policy: Option<DesktopPolicy>,
) -> CommandResult<Vec<WallpaperSession>> {
    let helper = helper(&app).ok_or_else(unavailable)?;
    let entry = with_library(app.clone(), move |library| library.entry(id)).await?;
    if !entry.available {
        return Err(error(
            "missing_media",
            "Arquivo ausente. Importe o original novamente.",
        ));
    }
    let policy = policy.unwrap_or(DesktopPolicy {
        pause_on_lock: true,
        ..DesktopPolicy::default()
    });
    work(move || {
        let state = app.state::<WallpaperState>();
        let mut sessions = state.0.lock().map_err(|_| session_error())?;
        let (start, end) = entry
            .loop_range
            .map_or((0, 0), |range| (range.start_ms, range.end_ms));
        let adjustments = serde_json::to_string(&entry.adjustments).map_err(|_| session_error())?;
        let monitor = policy.monitor;
        let paused = sessions
            .iter()
            .any(|session| conflicts(monitor, session.status.monitor) && session.status.paused);
        let options = serde_json::to_string(&DesktopPolicy {
            start_paused: paused,
            ..policy
        })
        .map_err(|_| session_error())?;
        let args = vec![
            "managed-desktop".into(),
            entry.path.into_os_string(),
            entry.fit.resolve(fit).as_str().into(),
            start.to_string().into(),
            end.to_string().into(),
            adjustments.into(),
            options.into(),
        ];
        let session = Session::start(
            helper,
            args,
            WallpaperSession {
                id,
                paused,
                monitor,
            },
        )?;
        sessions.retain(|previous| !conflicts(monitor, previous.status.monitor));
        sessions.push(session);
        Ok(sessions
            .iter()
            .map(|session| session.status.clone())
            .collect())
    })
    .await
}

fn conflicts(target: Option<u32>, previous: Option<u32>) -> bool {
    target.is_none() || previous.is_none() || target == previous
}

#[tauri::command]
pub async fn pause_wallpaper(app: AppHandle, paused: bool) -> CommandResult<Vec<WallpaperSession>> {
    work(move || app.state::<WallpaperState>().pause(Some(paused))).await
}

#[tauri::command]
pub async fn stop_wallpaper(
    app: AppHandle,
    id: Option<i64>,
    monitor: Option<u32>,
) -> CommandResult<Vec<WallpaperSession>> {
    work(move || app.state::<WallpaperState>().stop(id, monitor)).await
}

fn selected(session: &WallpaperSession, id: Option<i64>, monitor: Option<u32>) -> bool {
    id.is_none_or(|value| value == session.id)
        && monitor.is_none_or(|value| session.monitor == Some(value))
}

#[derive(Deserialize, Serialize)]
pub struct Display {
    id: u32,
    name: String,
    x: i32,
    y: i32,
    width: u32,
    height: u32,
    scale: f64,
}

#[tauri::command]
pub async fn wallpaper_displays(app: AppHandle) -> CommandResult<Vec<Display>> {
    let Some(helper) = helper(&app) else {
        return Ok(Vec::new());
    };
    work(move || {
        let result = Command::new(helper)
            .arg("displays")
            .stdin(Stdio::null())
            .output()
            .map_err(|_| session_error())?;
        if !result.status.success() {
            return Err(session_error());
        }
        serde_json::from_slice(&result.stdout).map_err(|_| session_error())
    })
    .await
}

#[tauri::command]
pub async fn wallpaper_thumbnail(app: AppHandle, id: i64) -> CommandResult<Response> {
    let helper = helper(&app).ok_or_else(unavailable)?;
    let entry = with_library(app, move |library| library.entry(id)).await?;
    work(move || {
        let output = Command::new(helper)
            .arg("thumbnail")
            .arg(entry.path)
            .stdin(Stdio::null())
            .stderr(Stdio::null())
            .output()
            .map_err(|_| session_error())?;
        if !output.status.success() || output.stdout.is_empty() || output.stdout.len() > 1024 * 1024
        {
            return Err(error(
                "thumbnail_failed",
                "Não foi possível gerar a miniatura.",
            ));
        }
        Ok(Response::new(output.stdout))
    })
    .await
}

#[cfg(test)]
mod tests {
    use super::conflicts;

    #[test]
    fn replaces_overlapping_monitors_only() {
        assert!(!conflicts(Some(1), Some(2)));
        assert!(conflicts(Some(1), Some(1)));
        assert!(conflicts(Some(1), None));
        assert!(conflicts(None, Some(1)));
    }

    #[test]
    fn stops_one_monitor_even_when_media_is_repeated() {
        use super::{WallpaperSession, selected};

        let session = WallpaperSession {
            id: 7,
            paused: false,
            monitor: Some(10),
        };
        assert!(selected(&session, None, None));
        assert!(selected(&session, None, Some(10)));
        assert!(!selected(&session, None, Some(20)));
        assert!(selected(&session, Some(7), None));
        assert!(!selected(&session, Some(8), Some(10)));
    }

    #[cfg(unix)]
    #[test]
    fn restarts_once_and_preserves_manual_pause_after_player_failure() {
        use super::{Session, WallpaperSession, WallpaperState};
        use std::path::PathBuf;

        // Fixed fixture: mimics the helper's ready line and stdin lifecycle.
        let script =
            r#"printf 'ready\n'; while read -r cmd; do [ "$cmd" != stop ] || exit 0; done"#;
        let status = WallpaperSession {
            id: 7,
            paused: false,
            monitor: Some(10),
        };
        let args = vec!["-c".into(), script.into(), "fixture".into(), "{}".into()];
        let state = WallpaperState::default();
        let child = Session::start(PathBuf::from("/bin/sh"), args, status).unwrap();
        let first_pid = child.child.id();
        state.0.lock().unwrap().push(child);
        assert!(state.pause(Some(true)).unwrap()[0].paused);

        {
            let mut sessions = state.0.lock().unwrap();
            let child = &mut sessions[0].child;
            child.kill().unwrap();
            child.wait().unwrap();
        }
        state.recover();
        assert!(state.snapshot().unwrap()[0].paused);
        {
            let mut sessions = state.0.lock().unwrap();
            let child = &mut sessions[0].child;
            assert_ne!(first_pid, child.id());
            child.kill().unwrap();
            child.wait().unwrap();
        }
        state.recover();
        assert!(state.snapshot().unwrap().is_empty());
    }
}
