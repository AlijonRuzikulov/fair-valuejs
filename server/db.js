/*
 * The database of the server: one SQLite file (node:sqlite, no packages).
 * Default place: server/data/fairvalue.db (FV_DB to change it). The file is
 * kept out of git and out of the published site.
 */
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const DB_FILE = resolve(process.env.FV_DB || resolve(here, 'data', 'fairvalue.db'));

mkdirSync(dirname(DB_FILE), { recursive: true });
export const db = new DatabaseSync(DB_FILE);

db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;

CREATE TABLE IF NOT EXISTS users (
    id                   INTEGER PRIMARY KEY,
    name                 TEXT NOT NULL,
    email                TEXT NOT NULL UNIQUE COLLATE NOCASE,
    phone                TEXT,
    role                 TEXT NOT NULL DEFAULT 'operator',
    position             TEXT,
    organization_id      INTEGER,
    is_active            INTEGER NOT NULL DEFAULT 1,
    access_until         TEXT,
    certificate_number   TEXT,
    certificate_date     TEXT,
    certificate_issuer   TEXT,
    password_hash        TEXT,
    must_change_password INTEGER NOT NULL DEFAULT 0,
    password_changed_at  TEXT,
    last_login_at        TEXT,
    created_at           TEXT NOT NULL,
    updated_at           TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
    id_hash     TEXT PRIMARY KEY,
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at  INTEGER NOT NULL,
    last_seen   INTEGER NOT NULL,
    expires_at  INTEGER NOT NULL,
    ip          TEXT,
    user_agent  TEXT
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS login_failures (
    key TEXT NOT NULL,
    at  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS login_failures_key ON login_failures(key, at);

CREATE TABLE IF NOT EXISTS auth_events (
    id         INTEGER PRIMARY KEY,
    at         TEXT NOT NULL,
    event      TEXT NOT NULL,
    user_id    INTEGER,
    email      TEXT,
    ip         TEXT,
    user_agent TEXT,
    detail     TEXT
);
`);

/** "2026-12-08 14:05:09" in the time of the server (TZ, Asia/Tashkent by default), as the site keeps dates. */
export function now() {
    const d = new Date(), p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

/** Several statements as one: all or nothing. */
export function transaction(fn) {
    db.exec('BEGIN IMMEDIATE');
    try { const out = fn(); db.exec('COMMIT'); return out; } catch (e) { db.exec('ROLLBACK'); throw e; }
}
