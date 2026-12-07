CREATE TABLE media_assets (
    sha256 TEXT PRIMARY KEY NOT NULL
        CHECK(length(sha256) = 64 AND sha256 NOT GLOB '*[^0-9a-f]*'),
    format TEXT NOT NULL CHECK(format IN ('mp4', 'gif')),
    duration_ms INTEGER NOT NULL CHECK(duration_ms > 0),
    width INTEGER NOT NULL CHECK(width > 0),
    height INTEGER NOT NULL CHECK(height > 0),
    size_bytes INTEGER NOT NULL CHECK(size_bytes > 0)
) STRICT;

CREATE TABLE wallpapers (
    id INTEGER PRIMARY KEY,
    asset_sha256 TEXT NOT NULL UNIQUE REFERENCES media_assets(sha256),
    name TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

PRAGMA user_version = 1;
