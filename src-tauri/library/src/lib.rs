mod gif_preview;
mod media;

use std::{
    fs::{self, File},
    io::{Read, Write},
    path::{Path, PathBuf},
    time::Duration,
};

use rusqlite::{Connection, OptionalExtension, TransactionBehavior, params};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

const MAX_FILE_SIZE: u64 = 1024 * 1024 * 1024;
const MIGRATIONS: &[&str] = &[
    include_str!("../migrations/001_library.sql"),
    include_str!("../migrations/002_favorites.sql"),
    include_str!("../migrations/003_removal.sql"),
    include_str!("../migrations/004_loop.sql"),
    include_str!("../migrations/005_fit.sql"),
    include_str!("../migrations/006_adjustments.sql"),
];
const SELECT_ENTRIES: &str = "
    SELECT w.id, w.name, a.sha256, a.format, a.duration_ms, a.width, a.height, a.size_bytes, w.favorite,
           s.loop_start_ms, s.loop_end_ms, s.fit, s.adjustments
    FROM wallpapers w JOIN media_assets a ON a.sha256 = w.asset_sha256
    LEFT JOIN wallpaper_settings s ON s.wallpaper_id = w.id";

#[derive(Debug)]
pub enum LibraryError {
    InvalidMedia,
    EntryNotFound,
    InvalidName,
    InvalidLoop,
    InvalidAdjustments,
    SizeLimit,
    IncompatibleDatabase,
    Io(std::io::Error),
    Database(rusqlite::Error),
}

impl LibraryError {
    pub fn code(&self) -> &'static str {
        match self {
            Self::InvalidMedia => "invalid_media",
            Self::EntryNotFound => "entry_not_found",
            Self::InvalidName => "invalid_name",
            Self::InvalidLoop => "invalid_loop",
            Self::InvalidAdjustments => "invalid_adjustments",
            Self::SizeLimit => "media_limit",
            Self::IncompatibleDatabase => "incompatible_database",
            Self::Io(_) => "storage_io",
            Self::Database(_) => "database",
        }
    }

    pub fn message(&self) -> &'static str {
        match self {
            Self::EntryNotFound => "Mídia não encontrada na biblioteca.",
            Self::InvalidAdjustments => "Os ajustes estão fora dos limites permitidos.",
            Self::InvalidLoop => "O início deve ser menor que o fim, dentro da duração da mídia.",
            Self::InvalidName => "Informe um nome de 1 a 120 caracteres, sem quebras de linha.",
            Self::InvalidMedia => "Selecione um MP4 com trilha de vídeo ou um GIF válido.",
            Self::SizeLimit => "A mídia excede os limites de tamanho ou quadros da biblioteca.",
            Self::IncompatibleDatabase => "Este catálogo foi criado por uma versão mais recente.",
            Self::Io(_) => {
                "Falha ao acessar a mídia ou o armazenamento. Confira espaço e permissões."
            }
            Self::Database(_) => "Falha ao acessar o catálogo local.",
        }
    }
}

impl From<std::io::Error> for LibraryError {
    fn from(error: std::io::Error) -> Self {
        Self::Io(error)
    }
}
impl From<rusqlite::Error> for LibraryError {
    fn from(error: rusqlite::Error) -> Self {
        Self::Database(error)
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LoopRange {
    pub start_ms: i64,
    pub end_ms: i64,
}

#[derive(Clone, Copy, Debug, Default, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Fit {
    #[default]
    Inherit,
    Cover,
    Contain,
    Stretch,
}

impl Fit {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Inherit => "inherit",
            Self::Cover => "cover",
            Self::Contain => "contain",
            Self::Stretch => "stretch",
        }
    }

    pub fn resolve(self, default: Self) -> Self {
        match (self, default) {
            (Self::Inherit, Self::Inherit) => Self::Cover,
            (Self::Inherit, mode) => mode,
            (mode, _) => mode,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Adjustments {
    pub speed: f64,
    pub zoom: f64,
    pub offset_x: f64,
    pub offset_y: f64,
    pub brightness: f64,
    pub contrast: f64,
    pub saturation: f64,
}

impl Default for Adjustments {
    fn default() -> Self {
        Self {
            speed: 1.0,
            zoom: 1.0,
            offset_x: 0.0,
            offset_y: 0.0,
            brightness: 1.0,
            contrast: 1.0,
            saturation: 1.0,
        }
    }
}

impl Adjustments {
    fn valid(self) -> bool {
        (0.5..=2.0).contains(&self.speed)
            && (1.0..=3.0).contains(&self.zoom)
            && (-0.5..=0.5).contains(&self.offset_x)
            && (-0.5..=0.5).contains(&self.offset_y)
            && (0.0..=2.0).contains(&self.brightness)
            && (0.0..=2.0).contains(&self.contrast)
            && (0.0..=2.0).contains(&self.saturation)
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Entry {
    pub id: i64,
    pub name: String,
    pub format: String,
    pub duration_ms: i64,
    pub width: u32,
    pub height: u32,
    pub size_bytes: i64,
    pub path: PathBuf,
    pub available: bool,
    pub favorite: bool,
    pub loop_range: Option<LoopRange>,
    pub fit: Fit,
    pub adjustments: Adjustments,
}

#[derive(Serialize)]
pub struct ImportResult {
    pub entry: Entry,
    pub duplicate: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RemovalResult {
    pub cleanup_pending: bool,
}

pub struct Library {
    db: Connection,
    media_dir: PathBuf,
}

impl Library {
    pub fn open(root: &Path) -> Result<Self, LibraryError> {
        let media_dir = root.join("media");
        fs::create_dir_all(&media_dir)?;
        if !fs::symlink_metadata(&media_dir)?.is_dir() {
            return Err(std::io::Error::other("invalid managed media directory").into());
        }
        let mut db = Connection::open(root.join("database.sqlite3"))?;
        db.busy_timeout(Duration::from_secs(5))?;
        db.pragma_update(None, "foreign_keys", true)?;
        let tx = db.transaction_with_behavior(TransactionBehavior::Immediate)?;
        let version: u32 = tx.pragma_query_value(None, "user_version", |row| row.get(0))?;
        let pending = MIGRATIONS
            .get(version as usize..)
            .ok_or(LibraryError::IncompatibleDatabase)?;
        for migration in pending {
            tx.execute_batch(migration)?;
        }
        tx.commit()?;
        let mut library = Self { db, media_dir };
        library.finish_pending_removals()?;
        Ok(library)
    }

    pub fn list(&self) -> Result<Vec<Entry>, LibraryError> {
        let mut query = self
            .db
            .prepare(&format!("{SELECT_ENTRIES} ORDER BY w.id DESC"))?;
        let entries = query.query_map([], |row| read_entry(row, &self.media_dir))?;
        Ok(entries.collect::<Result<_, _>>()?)
    }

    pub fn entry(&self, id: i64) -> Result<Entry, LibraryError> {
        self.db
            .query_row(&format!("{SELECT_ENTRIES} WHERE w.id = ?1"), [id], |row| {
                read_entry(row, &self.media_dir)
            })
            .optional()?
            .ok_or(LibraryError::EntryNotFound)
    }

    pub fn gif_preview(&self, id: i64) -> Result<Vec<u8>, LibraryError> {
        let entry = self
            .db
            .query_row(&format!("{SELECT_ENTRIES} WHERE w.id = ?1"), [id], |row| {
                read_entry(row, &self.media_dir)
            })
            .optional()?
            .ok_or(LibraryError::EntryNotFound)?;
        if entry.format != "gif" || !fs::symlink_metadata(&entry.path)?.is_file() {
            return Err(LibraryError::InvalidMedia);
        }
        let file = File::open(entry.path)?;
        if file.metadata()?.len() > media::GIF_SIZE_LIMIT {
            return Err(LibraryError::SizeLimit);
        }
        gif_preview::encode(file)
    }

    pub fn save_loop(
        &mut self,
        id: i64,
        start_ms: i64,
        end_ms: i64,
    ) -> Result<Entry, LibraryError> {
        self.save_edit(id, start_ms, end_ms, None)
    }

    pub fn save_edit(
        &mut self,
        id: i64,
        start_ms: i64,
        end_ms: i64,
        fit: Option<Fit>,
    ) -> Result<Entry, LibraryError> {
        self.save_settings(id, start_ms, end_ms, fit, None)
    }

    pub fn save_settings(
        &mut self,
        id: i64,
        start_ms: i64,
        end_ms: i64,
        fit: Option<Fit>,
        adjustments: Option<Adjustments>,
    ) -> Result<Entry, LibraryError> {
        let adjustments = adjustments
            .map(|value| {
                if !value.valid() {
                    return Err(LibraryError::InvalidAdjustments);
                }
                serde_json::to_string(&value).map_err(|_| LibraryError::InvalidAdjustments)
            })
            .transpose()?;
        let tx = self
            .db
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        let duration: i64 = tx
            .query_row(
                "SELECT a.duration_ms FROM wallpapers w JOIN media_assets a
             ON a.sha256 = w.asset_sha256 WHERE w.id = ?1",
                [id],
                |row| row.get(0),
            )
            .optional()?
            .ok_or(LibraryError::EntryNotFound)?;
        if start_ms < 0 || end_ms <= start_ms || end_ms > duration {
            return Err(LibraryError::InvalidLoop);
        }
        tx.execute(
            "INSERT INTO wallpaper_settings (wallpaper_id, loop_start_ms, loop_end_ms, fit, adjustments)
             VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(wallpaper_id) DO UPDATE
             SET loop_start_ms = excluded.loop_start_ms, loop_end_ms = excluded.loop_end_ms,
                 fit = COALESCE(excluded.fit, wallpaper_settings.fit),
                 adjustments = COALESCE(excluded.adjustments, wallpaper_settings.adjustments)",
            params![id, start_ms, end_ms, fit.map(Fit::as_str), adjustments],
        )?;
        let entry = tx.query_row(&format!("{SELECT_ENTRIES} WHERE w.id = ?1"), [id], |row| {
            read_entry(row, &self.media_dir)
        })?;
        tx.commit()?;
        Ok(entry)
    }

    pub fn set_favorite(&mut self, id: i64, favorite: bool) -> Result<Entry, LibraryError> {
        let tx = self
            .db
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        let changed = tx.execute(
            "UPDATE wallpapers SET favorite = ?1 WHERE id = ?2",
            params![favorite, id],
        )?;
        if changed == 0 {
            return Err(LibraryError::EntryNotFound);
        }
        let entry = tx.query_row(&format!("{SELECT_ENTRIES} WHERE w.id = ?1"), [id], |row| {
            read_entry(row, &self.media_dir)
        })?;
        tx.commit()?;
        Ok(entry)
    }

    pub fn rename(&mut self, id: i64, name: &str) -> Result<Entry, LibraryError> {
        let name = name.trim();
        if name.is_empty() || name.chars().count() > 120 || name.chars().any(char::is_control) {
            return Err(LibraryError::InvalidName);
        }
        let tx = self
            .db
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        if tx.execute(
            "UPDATE wallpapers SET name = ?1 WHERE id = ?2",
            params![name, id],
        )? == 0
        {
            return Err(LibraryError::EntryNotFound);
        }
        let entry = tx.query_row(&format!("{SELECT_ENTRIES} WHERE w.id = ?1"), [id], |row| {
            read_entry(row, &self.media_dir)
        })?;
        tx.commit()?;
        Ok(entry)
    }

    pub fn remove(&mut self, id: i64) -> Result<RemovalResult, LibraryError> {
        let tx = self
            .db
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        let hash: String = tx
            .query_row(
                "DELETE FROM wallpapers WHERE id = ?1 RETURNING asset_sha256",
                [id],
                |row| row.get(0),
            )
            .optional()?
            .ok_or(LibraryError::EntryNotFound)?;

        tx.execute(
            "INSERT INTO pending_media_removals
             SELECT sha256, format FROM media_assets
             WHERE sha256 = ?1 AND NOT EXISTS (
                 SELECT 1 FROM wallpapers WHERE asset_sha256 = ?1
             )",
            [&hash],
        )?;
        tx.execute(
            "DELETE FROM media_assets WHERE sha256 = ?1
             AND NOT EXISTS (SELECT 1 FROM wallpapers WHERE asset_sha256 = ?1)",
            [&hash],
        )?;
        tx.commit()?;

        // The logical deletion is already committed. A cleanup failure can be retried on open.
        let cleanup_pending = self
            .finish_pending_removals()
            .map_or(true, |pending| pending.contains(&hash));
        Ok(RemovalResult { cleanup_pending })
    }

    fn finish_pending_removals(&mut self) -> Result<Vec<String>, LibraryError> {
        let tx = self
            .db
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        let pending = {
            let mut query = tx.prepare(
                "SELECT p.sha256, p.format, EXISTS (
                     SELECT 1 FROM media_assets a WHERE a.sha256 = p.sha256
                 ) FROM pending_media_removals p",
            )?;
            let rows = query.query_map([], |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, bool>(2)?,
                ))
            })?;
            rows.collect::<Result<Vec<_>, _>>()?
        };
        let mut failed = Vec::new();
        for (hash, format, referenced) in pending {
            if !referenced
                && let Err(error) = fs::remove_file(self.media_dir.join(format!("{hash}.{format}")))
                && error.kind() != std::io::ErrorKind::NotFound
            {
                failed.push(hash);
                continue;
            }
            tx.execute(
                "DELETE FROM pending_media_removals WHERE sha256 = ?1",
                [&hash],
            )?;
        }
        tx.commit()?;
        Ok(failed)
    }

    pub fn import(&mut self, source: &Path) -> Result<ImportResult, LibraryError> {
        if !fs::metadata(source)?.is_file() {
            return Err(LibraryError::InvalidMedia);
        }
        let mut source_file = File::open(source)?;
        let initial_size = source_file.metadata()?.len();
        if initial_size > MAX_FILE_SIZE {
            return Err(LibraryError::SizeLimit);
        }

        let mut staged = tempfile::NamedTempFile::new_in(&self.media_dir)?;
        let mut hash = Sha256::new();
        let mut size = 0_u64;
        let mut buffer = [0; 64 * 1024];
        loop {
            let read = source_file.read(&mut buffer)?;
            if read == 0 {
                break;
            }
            size += read as u64;
            if size > MAX_FILE_SIZE {
                return Err(LibraryError::SizeLimit);
            }
            hash.update(&buffer[..read]);
            staged.write_all(&buffer[..read])?;
        }
        let hash: String = hash
            .finalize()
            .iter()
            .map(|byte| format!("{byte:02x}"))
            .collect();
        let (format, metadata) = media::inspect(staged.as_file_mut(), size)?;
        let name = source
            .file_stem()
            .and_then(|name| name.to_str())
            .unwrap_or("Mídia");
        let destination = self.media_dir.join(format!("{hash}.{format}"));

        let tx = self
            .db
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        let existing = tx
            .query_row(
                &format!("{SELECT_ENTRIES} WHERE a.sha256 = ?1"),
                [&hash],
                |row| read_entry(row, &self.media_dir),
            )
            .optional()?;
        let duplicate = existing.is_some();
        if let Some(entry) = existing.filter(|entry| entry.available) {
            return Ok(ImportResult { entry, duplicate });
        }

        tx.execute(
            "INSERT INTO media_assets VALUES (?1, ?2, ?3, ?4, ?5, ?6)
             ON CONFLICT(sha256) DO NOTHING",
            params![
                hash,
                format,
                metadata.duration_ms,
                metadata.width,
                metadata.height,
                size as i64
            ],
        )?;
        tx.execute(
            "INSERT INTO wallpapers (asset_sha256, name) VALUES (?1, ?2)
             ON CONFLICT(asset_sha256) DO NOTHING",
            params![hash, name],
        )?;
        staged.as_file().sync_all()?;
        staged.persist(&destination).map_err(|error| error.error)?;
        tx.execute(
            "DELETE FROM pending_media_removals WHERE sha256 = ?1",
            [&hash],
        )?;
        let entry = tx.query_row(
            &format!("{SELECT_ENTRIES} WHERE a.sha256 = ?1"),
            [&hash],
            |row| read_entry(row, &self.media_dir),
        )?;
        tx.commit()?;
        Ok(ImportResult { entry, duplicate })
    }
}

fn read_entry(row: &rusqlite::Row<'_>, media_dir: &Path) -> rusqlite::Result<Entry> {
    let hash: String = row.get(2)?;
    let format: String = row.get(3)?;
    let path = media_dir.join(format!("{hash}.{format}"));
    Ok(Entry {
        id: row.get(0)?,
        name: row.get(1)?,
        format,
        duration_ms: row.get(4)?,
        width: row.get(5)?,
        height: row.get(6)?,
        size_bytes: row.get(7)?,
        available: path.is_file(),
        favorite: row.get(8)?,
        loop_range: match (row.get(9)?, row.get(10)?) {
            (Some(start_ms), Some(end_ms)) => Some(LoopRange { start_ms, end_ms }),
            _ => None,
        },
        fit: match row.get::<_, Option<String>>(11)?.as_deref() {
            Some("cover") => Fit::Cover,
            Some("contain") => Fit::Contain,
            Some("stretch") => Fit::Stretch,
            _ => Fit::Inherit,
        },
        adjustments: row
            .get::<_, Option<String>>(12)?
            .and_then(|json| serde_json::from_str::<Adjustments>(&json).ok())
            .filter(|value| value.valid())
            .unwrap_or_default(),
        path,
    })
}
