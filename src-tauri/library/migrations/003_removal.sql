ALTER TABLE wallpapers RENAME TO wallpapers_v2;

CREATE TABLE wallpapers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    asset_sha256 TEXT NOT NULL UNIQUE REFERENCES media_assets(sha256),
    name TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    favorite INTEGER NOT NULL DEFAULT 0 CHECK(favorite IN (0, 1))
) STRICT;

INSERT INTO wallpapers (id, asset_sha256, name, created_at, favorite)
SELECT id, asset_sha256, name, created_at, favorite FROM wallpapers_v2;

DROP TABLE wallpapers_v2;

CREATE TABLE pending_media_removals (
    sha256 TEXT PRIMARY KEY NOT NULL
        CHECK(length(sha256) = 64 AND sha256 NOT GLOB '*[^0-9a-f]*'),
    format TEXT NOT NULL CHECK(format IN ('mp4', 'gif'))
) STRICT;

PRAGMA user_version = 3;
