"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.openDb = openDb;
exports.migrate = migrate;
exports.getSetting = getSetting;
exports.setSetting = setSetting;
const better_sqlite3_1 = __importDefault(require("better-sqlite3"));
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const MIGRATIONS = [
    {
        id: 1,
        name: 'initial_schema',
        sql: `
CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  username TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin','user')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended')),
  avatar TEXT,
  preferences TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_seen_at TEXT
);
CREATE TABLE categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT 'Package',
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE software (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  publisher TEXT NOT NULL DEFAULT '',
  short_desc TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  icon_url TEXT,
  screenshots TEXT NOT NULL DEFAULT '[]',
  website_url TEXT,
  os_support TEXT NOT NULL DEFAULT 'Windows 10, Windows 11',
  requirements TEXT NOT NULL DEFAULT '',
  license TEXT NOT NULL DEFAULT 'Free',
  is_featured INTEGER NOT NULL DEFAULT 0,
  is_office INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','discontinued')),
  download_count INTEGER NOT NULL DEFAULT 0,
  view_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_software_category ON software(category_id);
CREATE INDEX idx_software_name ON software(name COLLATE NOCASE);
CREATE INDEX idx_software_downloads ON software(download_count DESC);
CREATE TABLE software_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  software_id INTEGER NOT NULL REFERENCES software(id) ON DELETE CASCADE,
  version TEXT NOT NULL,
  release_date TEXT,
  release_notes TEXT NOT NULL DEFAULT '',
  file_size INTEGER,
  system_requirements TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  sha256 TEXT CHECK (sha256 IS NULL OR length(sha256) = 64),
  is_latest INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (software_id, version)
);
CREATE INDEX idx_versions_software ON software_versions(software_id);
CREATE TABLE download_links (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  version_id INTEGER NOT NULL REFERENCES software_versions(id) ON DELETE CASCADE,
  label TEXT NOT NULL DEFAULT 'Official download',
  url TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'page' CHECK (kind IN ('direct','page')),
  official_site TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  last_checked_at TEXT,
  last_status TEXT CHECK (last_status IS NULL OR last_status IN ('ok','broken','unchecked')),
  last_http_code INTEGER
);
CREATE INDEX idx_links_version ON download_links(version_id);
CREATE TABLE downloads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  software_id INTEGER NOT NULL REFERENCES software(id) ON DELETE CASCADE,
  version_id INTEGER REFERENCES software_versions(id) ON DELETE SET NULL,
  link_id INTEGER REFERENCES download_links(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'initiated' CHECK (status IN ('initiated','completed','failed','cancelled')),
  bytes INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at TEXT
);
CREATE INDEX idx_downloads_user ON downloads(user_id, created_at);
CREATE INDEX idx_downloads_software ON downloads(software_id, status);
CREATE INDEX idx_downloads_created ON downloads(created_at);
CREATE TABLE favorites (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  software_id INTEGER NOT NULL REFERENCES software(id) ON DELETE CASCADE,
  pinned INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, software_id)
);
CREATE TABLE ratings (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  software_id INTEGER NOT NULL REFERENCES software(id) ON DELETE CASCADE,
  stars INTEGER NOT NULL CHECK (stars BETWEEN 1 AND 5),
  comment TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, software_id)
);
CREATE TABLE notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  software_id INTEGER REFERENCES software(id) ON DELETE SET NULL,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_notif_user ON notifications(user_id, is_read, created_at);
CREATE TABLE collections (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  rule TEXT CHECK (rule IS NULL OR rule IN ('new_this_month','most_popular')),
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE collection_items (
  collection_id INTEGER NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
  software_id INTEGER NOT NULL REFERENCES software(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (collection_id, software_id)
);
CREATE TABLE user_sessions (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device_id TEXT,
  app_version TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
  revoked INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_sessions_user ON user_sessions(user_id);
CREATE TABLE analytics_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  device_id TEXT,
  type TEXT NOT NULL,
  software_id INTEGER REFERENCES software(id) ON DELETE SET NULL,
  meta TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_events_type_time ON analytics_events(type, created_at);
CREATE INDEX idx_events_user ON analytics_events(user_id, created_at);
CREATE TABLE application_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE admin_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  admin_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  target TEXT,
  details TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE password_resets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_hash TEXT,
  requested_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT,
  used INTEGER NOT NULL DEFAULT 0
);
`
    }
];
function openDb(file) {
    if (file !== ':memory:')
        fs_1.default.mkdirSync(path_1.default.dirname(file), { recursive: true });
    const db = new better_sqlite3_1.default(file);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    migrate(db);
    return db;
}
function migrate(db) {
    db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (id INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL DEFAULT (datetime('now')))`);
    const done = new Set(db.prepare('SELECT id FROM schema_migrations').all().map((r) => r.id));
    for (const m of MIGRATIONS) {
        if (done.has(m.id))
            continue;
        db.transaction(() => {
            db.exec(m.sql);
            db.prepare('INSERT INTO schema_migrations (id, name) VALUES (?, ?)').run(m.id, m.name);
        })();
    }
}
function getSetting(db, key, fallback = '') {
    const r = db.prepare('SELECT value FROM application_settings WHERE key = ?').get(key);
    return r ? r.value : fallback;
}
function setSetting(db, key, value) {
    db.prepare(`INSERT INTO application_settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`).run(key, value);
}
