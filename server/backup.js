/*
 * Backups of the server's data: the database and the uploaded files in one
 * encrypted file, every night (and on request of the main administrator).
 *
 *   server/backups/fairvalue-2026-12-08-023000.fvbak
 *
 * Each backup is read back after it was written (decrypted, unpacked,
 * counted) before it counts as made. The last FV_BACKUP_KEEP (14) are kept.
 * Copy them to another place in Uzbekistan too (another server or disk):
 * a backup on the same disk does not survive the disk.
 *
 * The key: FV_BACKUP_KEY, or one made at the first start in
 * server/data/backup.key and printed once — keep it apart from the backups,
 * without it a backup cannot be opened. Restoring: server/restore.js.
 *
 * Format: "FVBAK1\n", 1 byte (1 = encrypted), salt 16, iv 12, then
 * AES-256-GCM of gzip of entries [4 bytes length][JSON {name,size}][bytes]…,
 * the last entry {end: true}; then the tag 16.
 */
import { createCipheriv, randomBytes } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, writeFileSync, statSync, statfsSync } from 'node:fs';
import { readdir, rename, stat, unlink } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { createGzip } from 'node:zlib';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { db, now, DB_FILE } from './db.js';
import { FILES_DIR } from './files.js';
import { MAGIC, keyFor, readBackup } from './backup-read.js';

const here = dirname(fileURLToPath(import.meta.url));
export const BACKUP_DIR = resolve(process.env.FV_BACKUP_DIR || join(here, 'backups'));
const KEEP = Math.max(1, Number(process.env.FV_BACKUP_KEEP || 14));
const AT = /^(\d{1,2}):(\d{2})$/.exec(process.env.FV_BACKUP_TIME || '02:30') || [null, '2', '30'];
mkdirSync(BACKUP_DIR, { recursive: true });

/* ------------------------------------------------------------------ */
/* The key                                                             */
/* ------------------------------------------------------------------ */

const KEY_FILE = join(dirname(DB_FILE), 'backup.key');
function passphrase() {
    if (process.env.FV_BACKUP_KEY) return process.env.FV_BACKUP_KEY;
    if (!existsSync(KEY_FILE)) {
        const key = randomBytes(24).toString('base64url');
        writeFileSync(KEY_FILE, key + '\n', { mode: 0o600 });
        console.log('\n  The key of the backups (also in ' + KEY_FILE + '):\n  ' + key +
            '\n  Keep it in a safe place apart from the backups: without it they cannot be opened.\n');
    }
    return readFileSync(KEY_FILE, 'utf8').trim();
}

/* ------------------------------------------------------------------ */
/* Writing                                                             */
/* ------------------------------------------------------------------ */

async function* entries(dbCopy) {
    const head = (o) => { const j = Buffer.from(JSON.stringify(o)); const n = Buffer.alloc(4); n.writeUInt32BE(j.length); return Buffer.concat([n, j]); };
    const one = async function* (name, path) {
        const size = statSync(path).size;
        yield head({ name, size });
        for await (const chunk of createReadStream(path)) yield chunk;
    };
    yield* one('fairvalue.db', dbCopy);
    for (const f of (await readdir(FILES_DIR)).filter((n) => /^[0-9a-f]{64}$/.test(n)).sort()) yield* one('files/' + f, join(FILES_DIR, f));
    yield head({ end: true });
}

let running = null;

/** A backup now; resolves with {file, size, entries}. One at a time. */
export function makeBackup(reason = 'scheduled') {
    if (running) return running;
    running = (async () => {
        const stamp = now().replace(' ', '-').replace(/:/g, ''); // 2026-12-08-023000
        const name = 'fairvalue-' + stamp + '.fvbak', file = join(BACKUP_DIR, name), part = file + '.part';
        const dbCopy = join(BACKUP_DIR, '.db-copy-' + process.pid);
        try {
            try { await unlink(dbCopy); } catch { /* none */ }
            db.exec(`VACUUM INTO '${dbCopy.replace(/'/g, "''")}'`); // a consistent copy while the server runs
            const salt = randomBytes(16), iv = randomBytes(12);
            const cipher = createCipheriv('aes-256-gcm', keyFor(passphrase(), salt), iv);
            const out = createWriteStream(part);
            out.write(Buffer.concat([MAGIC, Buffer.from([1]), salt, iv]));
            await pipeline(Readable.from(entries(dbCopy)), createGzip({ level: 6 }), cipher, out, { end: false });
            await new Promise((ok, fail) => out.end(cipher.getAuthTag(), (e) => (e ? fail(e) : ok())));
            const check = await readBackup(part, passphrase(), null).catch((e) => {
                throw new Error(/authenticate/.test(e.message) ? 'The backup does not read back (damaged on the disk?).' : e.message);
            });
            await rename(part, file);
            const size = (await stat(file)).size;
            db.prepare("INSERT INTO meta (key, value) VALUES ('backup', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
                .run(JSON.stringify({ at: now(), file: name, size, entries: check.count, ok: true, reason }));
            await prune();
            return { file: name, size, entries: check.count };
        } catch (err) {
            db.prepare("INSERT INTO meta (key, value) VALUES ('backup_error', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
                .run(JSON.stringify({ at: now(), error: String(err && err.message || err) }));
            try { await unlink(part); } catch { /* none */ }
            throw err;
        } finally {
            try { await unlink(dbCopy); } catch { /* none */ }
            running = null;
        }
    })();
    return running;
}

async function prune() {
    const list = (await readdir(BACKUP_DIR)).filter((n) => /^fairvalue-.*\.fvbak$/.test(n)).sort();
    for (const n of list.slice(0, Math.max(0, list.length - KEEP))) await unlink(join(BACKUP_DIR, n));
}

/* ------------------------------------------------------------------ */
/* What the System page shows; the nightly run                         */
/* ------------------------------------------------------------------ */

export async function backupStatus() {
    const get = (k) => { const r = db.prepare('SELECT value FROM meta WHERE key = ?').get(k); return r ? JSON.parse(r.value) : null; };
    const files = (await readdir(BACKUP_DIR)).filter((n) => /^fairvalue-.*\.fvbak$/.test(n)).sort().reverse();
    let free = null;
    try { const s = statfsSync(BACKUP_DIR); free = s.bavail * s.bsize; } catch { /* unknown */ }
    return {
        last: get('backup'), error: get('backup_error'), dir: BACKUP_DIR, keep: KEEP, time: AT[1].padStart(2, '0') + ':' + AT[2],
        encrypted: true, free, node: process.version,
        list: await Promise.all(files.map(async (n) => ({ file: n, size: (await stat(join(BACKUP_DIR, n))).size })))
    };
}

export function scheduleBackups() {
    passphrase(); // the key exists (and is shown) from the first start
    const next = () => {
        const t = new Date();
        const at = new Date(t.getFullYear(), t.getMonth(), t.getDate(), Number(AT[1]), Number(AT[2]), 0);
        if (at <= t) at.setDate(at.getDate() + 1);
        return at - t;
    };
    const run = () => makeBackup('scheduled').then((r) => console.log('Backup made: ' + r.file), (e) => console.error('Backup failed:', e.message));
    const loop = () => setTimeout(() => { run().finally(loop); }, next());
    loop();
    // No backup for more than a day (the server was off at night): one now.
    const last = db.prepare("SELECT value FROM meta WHERE key = 'backup'").get();
    const lastAt = last ? new Date(JSON.parse(last.value).at.replace(' ', 'T')) : null;
    if (!lastAt || Date.now() - lastAt.getTime() > 26 * 3600_000) setTimeout(run, 10_000);
}
