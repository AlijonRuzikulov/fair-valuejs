/*
 * The uploaded files (documents of the objects, photos of the analogs, the
 * company's documents): on the server's disk, next to the database, given
 * only to the people who may see the row they belong to.
 *
 *   server/data/files/<sha256 of the key>   the bytes
 *   table files                              key, type, size, checksum, who, when
 */
import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { readFile, writeFile, rename, unlink } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { db, now, DB_FILE } from './db.js';
import { mayReadFile, checkFileWrite, onRemoved } from './data.js';

export const FILES_DIR = process.env.FV_FILES || join(dirname(DB_FILE), 'files');
mkdirSync(FILES_DIR, { recursive: true });

db.exec(`
CREATE TABLE IF NOT EXISTS files (
    key        TEXT PRIMARY KEY,
    mime       TEXT NOT NULL,
    size       INTEGER NOT NULL,
    sha256     TEXT NOT NULL,
    created_by INTEGER,
    created_at TEXT NOT NULL
);
`);

export const MAX_FILE = 25 * 1024 * 1024;

// Shown in the page: pictures and PDF. Everything else is only downloaded (an HTML or SVG file never runs here).
const INLINE = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf'];
const MIME = /^[a-z0-9.+-]+\/[a-z0-9.+-]+$/i;

const diskName = (key) => join(FILES_DIR, createHash('sha256').update(key).digest('hex'));

export async function saveFile(u, key, mime, bytes) {
    checkFileWrite(u, key);
    if (!bytes.length) throw Object.assign(new Error('The file is empty.'), { status: 422 });
    const type = MIME.test(String(mime || '')) ? String(mime).toLowerCase().slice(0, 100) : 'application/octet-stream';
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    const path = diskName(key), tmp = path + '.part';
    await writeFile(tmp, bytes);
    await rename(tmp, path); // whole or nothing
    db.prepare(`INSERT INTO files (key, mime, size, sha256, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(key) DO UPDATE SET mime = excluded.mime, size = excluded.size, sha256 = excluded.sha256, created_by = excluded.created_by, created_at = excluded.created_at`)
        .run(key, type, bytes.length, sha256, u.id, now());
    return { key, size: bytes.length, sha256 };
}

/** {status, headers, body} of a file for this person. */
export async function readStored(u, key) {
    if (!mayReadFile(u, key)) return { status: 404 };
    const meta = db.prepare('SELECT * FROM files WHERE key = ?').get(key);
    if (!meta) return { status: 404 };
    let body;
    try { body = await readFile(diskName(key)); } catch { return { status: 404 }; }
    const inline = INLINE.includes(meta.mime);
    return {
        status: 200,
        body,
        headers: {
            'Content-Type': inline ? meta.mime : 'application/octet-stream',
            'Content-Length': body.length,
            'Content-Disposition': inline ? 'inline' : 'attachment',
            'Content-Security-Policy': "sandbox; default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'",
            'Cache-Control': 'private, no-store',
            'X-FV-Mime': meta.mime
        }
    };
}

export async function removeFile(u, key) {
    checkFileWrite(u, key);
    await drop(key);
}

async function drop(key) {
    db.prepare('DELETE FROM files WHERE key = ?').run(key);
    try { await unlink(diskName(key)); } catch { /* already gone */ }
}

// A document or a photo removed with its row: the file goes too.
onRemoved.push((t, pk) => {
    if (t === 'attachments') drop('attachment-' + pk);
    if (t === 'analogs') drop('analog-photo-' + pk);
});
