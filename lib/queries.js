'use strict';
/**
 * queries.js — SEMUA SQL Langs Clip di satu tempat.
 *
 * Dipakai oleh api/index.js (lewat lib/db.js, driver Neon) dan oleh
 * scripts/migrate.js. File ini TIDAK mengimpor driver database apa
 * pun, jadi SQL-nya bisa diuji dengan Postgres apa saja tanpa
 * kredensial Neon.
 *
 * Aturan: semua nilai lewat placeholder $1, $2, ... — JANGAN pernah
 * menempelkan input user ke string SQL.
 *
 * Kolom `words` disimpan sebagai TEXT berisi JSON (bukan JSONB)
 * supaya migrasi tetap jalan di semua Postgres.
 */
const MIGRATION_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  status TEXT NOT NULL DEFAULT 'aktif' CHECK (status IN ('aktif', 'nonaktif')),
  fav_category TEXT NOT NULL DEFAULT 'podcast',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS clips (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source_url TEXT NOT NULL,
  category TEXT NOT NULL,
  layout TEXT NOT NULL DEFAULT 'full',
  subtitle TEXT NOT NULL DEFAULT 'karaoke',
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  tags TEXT NOT NULL DEFAULT '',
  caption TEXT NOT NULL DEFAULT '',
  words TEXT NOT NULL DEFAULT '[]',
  start_at TEXT NOT NULL DEFAULT '',
  score INTEGER NOT NULL,
  duration_sec INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS schedules (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  clip_id TEXT REFERENCES clips(id) ON DELETE CASCADE,
  platform TEXT NOT NULL,
  scheduled_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_clips_user ON clips(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_schedules_user ON schedules(user_id, scheduled_at ASC);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);
`;

function splitStatements(sql) {
  return sql
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

const CATEGORIES = ['podcast', 'gaming', 'edukasi', 'komedi', 'bisnis', 'musik'];
const LAYOUTS = ['full', 'split', 'blur'];
const SUBTITLES = ['karaoke', 'bold', 'pop', 'minimal'];
const DURATIONS = ['30', '60', '90'];
const PLATFORMS = ['TikTok', 'Instagram Reels', 'YouTube Shorts'];

module.exports = {
  MIGRATION_SQL,
  splitStatements,
  CATEGORIES,
  LAYOUTS,
  SUBTITLES,
  DURATIONS,
  PLATFORMS,
};
