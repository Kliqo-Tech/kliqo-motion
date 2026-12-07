use std::path::PathBuf;

use kliqo_library::{Adjustments, Entry, Fit, ImportResult, Library, LibraryError, RemovalResult};
use serde::Serialize;
use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::DialogExt;

#[derive(Debug, Serialize)]
pub struct CommandError {
    pub(crate) code: &'static str,
    pub(crate) message: &'static str,
}

pub(crate) type CommandResult<T> = Result<T, CommandError>;

impl From<LibraryError> for CommandError {
    fn from(error: LibraryError) -> Self {
        Self {
            code: error.code(),
            message: error.message(),
        }
    }
}

fn storage_root(app: &AppHandle) -> CommandResult<PathBuf> {
    app.path().app_data_dir().map_err(|_| CommandError {
        code: "storage_path",
        message: "Não foi possível localizar a pasta da biblioteca.",
    })
}

pub(crate) async fn work<T: Send + 'static>(
    operation: impl FnOnce() -> CommandResult<T> + Send + 'static,
) -> CommandResult<T> {
    tauri::async_runtime::spawn_blocking(operation)
        .await
        .map_err(|_| CommandError {
            code: "library_task",
            message: "Não foi possível concluir a operação na biblioteca.",
        })?
}

pub(crate) async fn with_library<T: Send + 'static>(
    app: AppHandle,
    operation: impl FnOnce(&mut Library) -> Result<T, LibraryError> + Send + 'static,
) -> CommandResult<T> {
    let root = storage_root(&app)?;
    work(move || Ok(operation(&mut Library::open(&root)?)?)).await
}

#[tauri::command]
pub async fn list_wallpapers(app: AppHandle) -> CommandResult<Vec<Entry>> {
    with_library(app, |library| library.list()).await
}

#[tauri::command]
pub async fn import_wallpaper(app: AppHandle) -> CommandResult<Option<ImportResult>> {
    let root = storage_root(&app)?;
    work(move || {
        let selected = app
            .dialog()
            .file()
            .set_title("Importar MP4 ou GIF")
            .add_filter("MP4 e GIF", &["mp4", "gif"])
            .blocking_pick_file();
        let Some(selected) = selected else {
            return Ok(None);
        };
        let source = selected.into_path().map_err(|_| CommandError {
            code: "invalid_path",
            message: "Selecione um arquivo local.",
        })?;
        Ok(Some(Library::open(&root)?.import(&source)?))
    })
    .await
}

#[tauri::command]
pub async fn rename_wallpaper(app: AppHandle, id: i64, name: String) -> CommandResult<Entry> {
    with_library(app, move |library| library.rename(id, &name)).await
}

#[tauri::command]
pub async fn set_wallpaper_favorite(
    app: AppHandle,
    id: i64,
    favorite: bool,
) -> CommandResult<Entry> {
    with_library(app, move |library| library.set_favorite(id, favorite)).await
}

#[tauri::command]
pub async fn remove_wallpaper(app: AppHandle, id: i64) -> CommandResult<RemovalResult> {
    with_library(app, move |library| library.remove(id)).await
}

#[tauri::command]
pub async fn save_wallpaper_loop(
    app: AppHandle,
    id: i64,
    start_ms: i64,
    end_ms: i64,
    fit: Option<Fit>,
    adjustments: Option<Adjustments>,
) -> CommandResult<Entry> {
    with_library(app, move |library| {
        library.save_settings(id, start_ms, end_ms, fit, adjustments)
    })
    .await
}

#[tauri::command]
pub async fn prepare_gif_preview(app: AppHandle, id: i64) -> CommandResult<tauri::ipc::Response> {
    with_library(app, move |library| library.gif_preview(id))
        .await
        .map(tauri::ipc::Response::new)
}

#[tauri::command]
pub async fn import_wallpaper_samples(app: AppHandle) -> CommandResult<Vec<Entry>> {
    let root = app.path().resource_dir().map_err(|_| CommandError {
        code: "samples_unavailable",
        message: "As amostras estão disponíveis no preview empacotado.",
    })?;
    let paths = [root.join("Amostra.mp4"), root.join("Amostra.gif")];
    if !paths.iter().all(|path| path.is_file()) {
        return Err(CommandError {
            code: "samples_unavailable",
            message: "As amostras estão disponíveis no preview empacotado.",
        });
    }
    with_library(app, move |library| {
        for path in paths {
            library.import(&path)?;
        }
        library.list()
    })
    .await
}
