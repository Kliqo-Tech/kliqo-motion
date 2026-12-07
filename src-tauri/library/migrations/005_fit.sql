ALTER TABLE wallpaper_settings ADD COLUMN fit TEXT
    CHECK(fit IN ('inherit', 'cover', 'contain', 'stretch'));

PRAGMA user_version = 5;
