-- UniFind Sprint 2 - Add user favorites/bookmarks
-- Run after 001_init.sql

-- ───────────── User favorites/bookmarks ─────────────
CREATE TABLE user_favorite (
  user_id       INTEGER NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  university_id INTEGER NOT NULL REFERENCES university(id) ON DELETE CASCADE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, university_id)
);
CREATE INDEX user_favorite_user_idx ON user_favorite (user_id);
CREATE INDEX user_favorite_university_idx ON user_favorite (university_id);
