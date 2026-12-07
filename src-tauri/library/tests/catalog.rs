use std::fs;

use kliqo_library::{Adjustments, Fit, Library, LibraryError};

const GIF: &[u8] = b"GIF89a\x01\x00\x01\x00\x80\x00\x00\x00\x00\x00\xff\xff\xff\x2c\x00\x00\x00\x00\x01\x00\x01\x00\x00\x02\x02\x44\x01\x00\x3b";

#[test]
fn persists_deduplicates_and_restores_a_missing_copy() {
    let parent = tempfile::tempdir().unwrap();
    let root = parent.path().join("library");
    let original = parent.path().join("original.gif");
    let duplicate = parent.path().join("outro nome.gif");
    fs::write(&original, GIF).unwrap();
    fs::write(&duplicate, GIF).unwrap();

    let imported = Library::open(&root).unwrap().import(&original).unwrap();
    assert!(!imported.duplicate);
    let mut reopened = Library::open(&root).unwrap();
    let second = reopened.import(&duplicate).unwrap();
    assert!(second.duplicate);
    assert_eq!(second.entry.id, imported.entry.id);
    assert_eq!(second.entry.name, "original");
    assert_eq!(second.entry.duration_ms, 100);
    assert_eq!(second.entry.width, 1);
    assert_eq!(fs::read(&second.entry.path).unwrap(), GIF);
    assert_eq!(reopened.list().unwrap().len(), 1);

    fs::remove_file(&second.entry.path).unwrap();
    assert!(!reopened.list().unwrap()[0].available);
    let restored = reopened.import(&original).unwrap();
    assert_eq!(restored.entry.id, imported.entry.id);
    assert!(restored.entry.available);
    assert_eq!(fs::read(original).unwrap(), GIF);
}

#[test]
fn rejects_invalid_input_without_committing_a_file_or_record() {
    let parent = tempfile::tempdir().unwrap();
    let root = parent.path().join("library");
    let invalid = parent.path().join("corrompido.gif");
    fs::write(&invalid, &GIF[..GIF.len() - 1]).unwrap();
    let mut library = Library::open(&root).unwrap();
    assert!(matches!(
        library.import(&invalid),
        Err(LibraryError::InvalidMedia)
    ));
    assert!(library.list().unwrap().is_empty());
    assert_eq!(fs::read_dir(root.join("media")).unwrap().count(), 0);
}

#[test]
fn concurrent_imports_share_one_record_and_managed_file() {
    let parent = tempfile::tempdir().unwrap();
    let root = parent.path().join("library");
    let source = parent.path().join("original.gif");
    fs::write(&source, GIF).unwrap();

    std::thread::scope(|scope| {
        let import = || Library::open(&root).unwrap().import(&source).unwrap();
        let a = scope.spawn(import);
        let b = scope.spawn(import);
        let a = a.join().unwrap();
        let b = b.join().unwrap();
        assert_eq!(a.entry.id, b.entry.id);
        assert_ne!(a.duplicate, b.duplicate);
    });
    assert_eq!(Library::open(&root).unwrap().list().unwrap().len(), 1);
    assert_eq!(fs::read_dir(root.join("media")).unwrap().count(), 1);
}

#[test]
fn migrates_an_existing_catalog_and_persists_favorite_changes() {
    let parent = tempfile::tempdir().unwrap();
    let root = parent.path();
    let connection = rusqlite::Connection::open(root.join("database.sqlite3")).unwrap();
    connection
        .execute_batch(include_str!("../migrations/001_library.sql"))
        .unwrap();
    let hash = "a".repeat(64);
    connection
        .execute(
            "INSERT INTO media_assets VALUES (?1, 'gif', 100, 1, 1, 29)",
            [&hash],
        )
        .unwrap();
    connection
        .execute(
            "INSERT INTO wallpapers (id, asset_sha256, name) VALUES (7, ?1, 'Mídia antiga')",
            [&hash],
        )
        .unwrap();
    drop(connection);

    let mut library = Library::open(root).unwrap();
    let initial = library.list().unwrap();
    assert_eq!(initial[0].id, 7);
    assert_eq!(initial[0].name, "Mídia antiga");
    assert!(!initial[0].favorite);
    assert!(library.set_favorite(7, true).unwrap().favorite);
    assert!(matches!(
        library.set_favorite(999, true),
        Err(LibraryError::EntryNotFound)
    ));
    let mut reopened = Library::open(root).unwrap();
    assert!(reopened.list().unwrap()[0].favorite);
    assert!(!reopened.set_favorite(7, false).unwrap().favorite);
    assert!(!Library::open(root).unwrap().list().unwrap()[0].favorite);
}

#[test]
fn renames_and_removes_only_the_managed_copy() {
    let parent = tempfile::tempdir().unwrap();
    let root = parent.path().join("data");
    let source = parent.path().join("original.gif");
    fs::write(&source, GIF).unwrap();
    let mut library = Library::open(&root).unwrap();
    let original_entry = library.import(&source).unwrap().entry;
    library.set_favorite(original_entry.id, true).unwrap();
    for invalid in ["", "   ", "a\nb", &"ç".repeat(121)] {
        assert!(matches!(
            library.rename(original_entry.id, invalid),
            Err(LibraryError::InvalidName)
        ));
    }
    let renamed = library
        .rename(original_entry.id, "  Minha animação  ")
        .unwrap();
    assert_eq!(renamed.name, "Minha animação");
    assert_eq!(renamed.path, original_entry.path);
    assert!(renamed.favorite);
    assert_eq!(
        Library::open(&root).unwrap().list().unwrap()[0].name,
        renamed.name
    );
    assert!(!library.remove(renamed.id).unwrap().cleanup_pending);
    assert!(!renamed.path.exists());
    assert_eq!(fs::read(&source).unwrap(), GIF);
    assert!(library.list().unwrap().is_empty());
    let replacement = library.import(&source).unwrap().entry;
    assert_ne!(replacement.id, renamed.id);
    assert!(matches!(
        library.remove(renamed.id),
        Err(LibraryError::EntryNotFound)
    ));
    assert!(replacement.path.is_file());
}

#[test]
fn retries_cleanup_without_removing_an_unexpected_directory() {
    let parent = tempfile::tempdir().unwrap();
    let root = parent.path().join("data");
    let source = parent.path().join("original.gif");
    fs::write(&source, GIF).unwrap();
    let mut library = Library::open(&root).unwrap();
    let entry = library.import(&source).unwrap().entry;
    fs::remove_file(&entry.path).unwrap();
    fs::create_dir(&entry.path).unwrap();
    let protected = entry.path.join("protegido.txt");
    fs::write(&protected, b"preservar").unwrap();
    assert!(library.remove(entry.id).unwrap().cleanup_pending);
    assert!(Library::open(&root).unwrap().list().unwrap().is_empty());
    assert_eq!(fs::read(&protected).unwrap(), b"preservar");
    fs::remove_file(protected).unwrap();
    fs::remove_dir(&entry.path).unwrap();
    fs::write(&entry.path, GIF).unwrap();
    assert!(Library::open(&root).unwrap().list().unwrap().is_empty());
    assert!(!entry.path.exists());
    assert_eq!(fs::read(source).unwrap(), GIF);
}

#[test]
fn migration_from_v2_preserves_favorites_and_ids() {
    let parent = tempfile::tempdir().unwrap();
    let root = parent.path();
    let connection = rusqlite::Connection::open(root.join("database.sqlite3")).unwrap();
    connection
        .execute_batch(include_str!("../migrations/001_library.sql"))
        .unwrap();
    connection
        .execute_batch(include_str!("../migrations/002_favorites.sql"))
        .unwrap();
    let hash = "b".repeat(64);
    connection
        .execute(
            "INSERT INTO media_assets VALUES (?1, 'gif', 100, 1, 1, 29)",
            [&hash],
        )
        .unwrap();
    connection.execute(
        "INSERT INTO wallpapers (id, asset_sha256, name, favorite) VALUES (12, ?1, 'Favorito', 1)", [&hash],
    ).unwrap();
    drop(connection);
    let entry = Library::open(root).unwrap().list().unwrap().pop().unwrap();
    assert_eq!(entry.id, 12);
    assert_eq!(entry.name, "Favorito");
    assert!(entry.favorite);
}

#[test]
fn loop_is_validated_persisted_and_removed_with_the_item() {
    let parent = tempfile::tempdir().unwrap();
    let root = parent.path().join("data");
    let source = parent.path().join("original.gif");
    fs::write(&source, GIF).unwrap();
    let mut library = Library::open(&root).unwrap();
    let entry = library.import(&source).unwrap().entry;
    assert!(entry.loop_range.is_none());
    assert_eq!(entry.fit.resolve(Fit::Cover), Fit::Cover);

    for (start, end) in [(-1, 10), (10, 10), (15, 10), (0, 101)] {
        assert!(matches!(
            library.save_loop(entry.id, start, end),
            Err(LibraryError::InvalidLoop)
        ));
    }
    assert!(matches!(
        library.save_loop(entry.id + 1, 0, 10),
        Err(LibraryError::EntryNotFound)
    ));
    let saved = library
        .save_loop(entry.id, 10, 90)
        .unwrap()
        .loop_range
        .unwrap();
    assert_eq!((saved.start_ms, saved.end_ms), (10, 90));

    drop(library);
    let db = rusqlite::Connection::open(root.join("database.sqlite3")).unwrap();
    db.execute_batch("ALTER TABLE wallpaper_settings DROP COLUMN adjustments; ALTER TABLE wallpaper_settings DROP COLUMN fit; PRAGMA user_version = 4;")
        .unwrap();
    drop(db);

    let mut reopened = Library::open(&root).unwrap();
    let mut migrated = reopened.entry(entry.id).unwrap();
    assert_eq!(migrated.fit, Fit::Inherit);
    let saved = migrated.loop_range.take().unwrap();
    assert_eq!((saved.start_ms, saved.end_ms), (10, 90));
    let updated = reopened
        .save_edit(entry.id, 0, 100, Some(Fit::Stretch))
        .unwrap();
    let restored = updated.loop_range.unwrap();
    assert_eq!((restored.start_ms, restored.end_ms), (0, 100));
    let mut restarted = Library::open(&root).unwrap();
    assert_eq!(
        restarted.entry(entry.id).unwrap().fit.resolve(Fit::Cover),
        Fit::Stretch
    );
    assert_eq!(
        restarted.save_loop(entry.id, 5, 90).unwrap().fit,
        Fit::Stretch
    );
    assert_eq!(
        restarted
            .save_edit(entry.id, 5, 90, Some(Fit::Inherit))
            .unwrap()
            .fit
            .resolve(Fit::Contain),
        Fit::Contain
    );
    let adjustments = Adjustments {
        speed: 1.5,
        zoom: 2.0,
        offset_x: 0.25,
        offset_y: -0.25,
        brightness: 0.8,
        contrast: 1.2,
        saturation: 0.0,
    };
    for invalid in [
        Adjustments {
            speed: f64::NAN,
            ..adjustments
        },
        Adjustments {
            contrast: 2.5,
            ..adjustments
        },
        Adjustments {
            offset_y: 0.75,
            ..adjustments
        },
    ] {
        assert!(matches!(
            reopened.save_settings(entry.id, 10, 80, None, Some(invalid)),
            Err(LibraryError::InvalidAdjustments)
        ));
    }
    assert_eq!(
        reopened.entry(entry.id).unwrap().adjustments,
        Adjustments::default()
    );
    reopened
        .save_settings(entry.id, 10, 80, None, Some(adjustments))
        .unwrap();
    let mut restarted = Library::open(&root).unwrap();
    assert_eq!(restarted.entry(entry.id).unwrap().adjustments, adjustments);
    assert_eq!(
        restarted.save_loop(entry.id, 5, 90).unwrap().adjustments,
        adjustments
    );
    reopened.remove(entry.id).unwrap();
    assert!(reopened.import(&source).unwrap().entry.loop_range.is_none());
    assert_eq!(fs::read(source).unwrap(), GIF);
}

#[test]
fn gif_preview_composes_partial_frames_and_keeps_variable_delays() {
    use gif::{DisposalMethod, Encoder, Frame};

    let parent = tempfile::tempdir().unwrap();
    let root = parent.path().join("data");
    let source = parent.path().join("quatro.gif");
    let mut bytes = Vec::new();
    {
        let mut encoder = Encoder::new(&mut bytes, 2, 1, &[255, 0, 0, 0, 0, 255, 0, 0, 0]).unwrap();
        for (left, colors, delay, dispose, transparent) in [
            (0, vec![0, 0], 3, DisposalMethod::Keep, None),
            (1, vec![1], 7, DisposalMethod::Previous, None),
            (0, vec![2], 0, DisposalMethod::Background, Some(2)),
            (1, vec![1], 10, DisposalMethod::Keep, None),
        ] {
            encoder
                .write_frame(&Frame {
                    left,
                    width: colors.len() as u16,
                    height: 1,
                    delay,
                    dispose,
                    transparent,
                    buffer: colors.into(),
                    ..Frame::default()
                })
                .unwrap();
        }
    }
    fs::write(&source, &bytes).unwrap();
    let mut library = Library::open(&root).unwrap();
    let entry = library.import(&source).unwrap().entry;
    let packet = library.gif_preview(entry.id).unwrap();
    assert_eq!(&packet[..12], &[2, 0, 0, 0, 1, 0, 0, 0, 4, 0, 0, 0]);
    let mut delays = Vec::new();
    let mut frames = Vec::new();
    let (frames_data, remainder) = packet[12..].as_chunks::<12>();
    assert!(remainder.is_empty());
    for frame in frames_data {
        delays.push(u32::from_le_bytes(frame[..4].try_into().unwrap()));
        frames.push(&frame[4..]);
    }
    assert_eq!(delays, [30, 70, 100, 100]);
    assert_eq!(entry.duration_ms, 300);
    let (red, blue, clear) = ([255, 0, 0, 255], [0, 0, 255, 255], [0, 0, 0, 0]);
    assert_eq!(frames[0], [red, red].concat());
    assert_eq!(frames[1], [red, blue].concat());
    assert_eq!(frames[2], [red, red].concat());
    assert_eq!(frames[3], [clear, blue].concat());
    assert_eq!(fs::read(&source).unwrap(), bytes);
}
