ALTER TABLE wallpapers ADD COLUMN favorite INTEGER NOT NULL DEFAULT 0
    CHECK(favorite IN (0, 1));

PRAGMA user_version = 2;
