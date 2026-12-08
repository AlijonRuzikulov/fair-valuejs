/*
 * Opens a backup into a new folder (the running data is never touched):
 *
 *   node server/restore.js server/backups/fairvalue-2026-12-08-023000.fvbak [folder]
 *
 * The key: FV_BACKUP_KEY or server/data/backup.key. Then, with the server
 * stopped, the folder takes the place of server/data (or FV_DB / FV_FILES
 * point to it).
 */
import { existsSync, mkdirSync, readFileSync, createWriteStream, renameSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const [, , file, folder] = process.argv;
if (!file) { console.log('node server/restore.js <backup.fvbak> [folder]'); process.exit(1); }
const keyFile = join(here, 'data', 'backup.key');
const pass = process.env.FV_BACKUP_KEY || (existsSync(keyFile) ? readFileSync(keyFile, 'utf8').trim() : null);
if (!pass) { console.error('No key: set FV_BACKUP_KEY.'); process.exit(1); }
const target = resolve(folder || join(here, 'restored-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')));
if (existsSync(target)) { console.error('The folder exists already: ' + target); process.exit(1); }
// Written into "<folder>.part" first: the bytes come out before the end of the file
// proves them whole (the tag of AES-GCM), so the folder appears only after that.
const part = target + '.part';
rmSync(part, { recursive: true, force: true });
mkdirSync(join(part, 'files'), { recursive: true });

const { readBackup } = await import('./backup-read.js'); // without the server's database
const open = [];
let res;
try {
    res = await readBackup(resolve(file), pass, {
        open(name) {
            const out = createWriteStream(join(part, name));
            open.push(out);
            return {
                write: (chunk) => new Promise((ok, fail) => out.write(chunk, (e) => (e ? fail(e) : ok()))),
                close: () => new Promise((ok) => out.end(ok))
            };
        }
    });
} catch (err) {
    for (const out of open) out.destroy();
    rmSync(part, { recursive: true, force: true });
    const msg = /authenticate/.test(String(err && err.message)) ? 'The key is wrong, or the backup is damaged.' : String(err && err.message || err);
    console.error('Not restored: ' + msg);
    process.exit(1);
}
renameSync(part, target);
console.log(`Restored ${res.count} entries into ${target}`);
console.log('Stop the server, then put this folder in the place of server/data (keep the old one until all is checked).');
