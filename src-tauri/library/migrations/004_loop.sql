CREATE TABLE wallpaper_settings (
    wallpaper_id INTEGER PRIMARY KEY REFERENCES wallpapers(id) ON DELETE CASCADE,
    loop_start_ms INTEGER NOT NULL CHECK(loop_start_ms >= 0),
    loop_end_ms INTEGER NOT NULL CHECK(loop_end_ms > loop_start_ms)
) STRICT;

PRAGMA user_version = 4;
