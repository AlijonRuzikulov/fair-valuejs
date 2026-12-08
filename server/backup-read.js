/*
 * Reading a backup (server/backup.js): decrypting, checking, unpacking.
 * Apart from the rest of the server: restore.js uses it with the server off.
 */
import { createDecipheriv, scryptSync, createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { open } from 'node:fs/promises';
import { createGunzip } from 'node:zlib';
import { pipeline } from 'node:stream/promises';
import { Writable } from 'node:stream';

export const MAGIC = Buffer.from('FVBAK1\n');
export const keyFor = (pass, salt) => scryptSync(pass, salt, 32, { N: 16384, r: 8, p: 1 });

/* ------------------------------------------------------------------ */

/**
 * Reads a backup through: decrypts, checks the tag, unpacks. With onEntry
 * (name, readable) each entry is given out (restore.js writes them);
 * without it they are only counted. Throws on a wrong key or damage.
 */
export async function readBackup(path, pass, onEntry) {
    const fh = await open(path, 'r');
    let size;
    try {
        size = (await fh.stat()).size;
        if (size < MAGIC.length + 1 + 16 + 12 + 16) throw new Error('This is not a Fair Value backup.');
        const head = Buffer.alloc(MAGIC.length + 1 + 16 + 12);
        await fh.read(head, 0, head.length, 0);
        if (!head.subarray(0, MAGIC.length).equals(MAGIC) || head[MAGIC.length] !== 1) throw new Error('This is not a Fair Value backup.');
        const salt = head.subarray(MAGIC.length + 1, MAGIC.length + 17), iv = head.subarray(MAGIC.length + 17);
        const tag = Buffer.alloc(16);
        await fh.read(tag, 0, 16, size - 16);
        const decipher = createDecipheriv('aes-256-gcm', keyFor(pass, salt), iv);
        decipher.setAuthTag(tag);

        let buf = Buffer.alloc(0), current = null, inside = false, left = 0, count = 0, ended = false;
        const hash = createHash('sha256');
        const sink = new Writable({
            async write(chunk, _enc, done) {
                try {
                    buf = Buffer.concat([buf, chunk]);
                    while (buf.length) {
                        if (!inside) {
                            if (ended) throw new Error('Unknown entry in the backup.');
                            if (buf.length < 4) break;
                            const n = buf.readUInt32BE(0);
                            if (buf.length < 4 + n) break;
                            const meta = JSON.parse(buf.subarray(4, 4 + n).toString('utf8'));
                            buf = buf.subarray(4 + n);
                            if (meta.end) { ended = true; continue; }
                            if (!/^(fairvalue\.db|files\/[0-9a-f]{64})$/.test(meta.name) || !Number.isSafeInteger(meta.size) || meta.size < 0) throw new Error('Unknown entry in the backup.');
                            current = onEntry ? await onEntry.open(meta.name, meta.size) : null;
                            left = meta.size; count++; inside = true;
                            if (!left) { if (current) await current.close(); current = null; inside = false; }
                            continue;
                        }
                        const take = buf.subarray(0, left);
                        buf = buf.subarray(take.length);
                        left -= take.length;
                        hash.update(take);
                        if (current) await current.write(take);
                        if (!left) { if (current) await current.close(); current = null; inside = false; }
                    }
                    done();
                } catch (e) { done(e); }
            }
        });
        const body = createReadStream(null, { fd: fh.fd, start: head.length, end: size - 17, autoClose: false });
        await pipeline(body, decipher, createGunzip(), sink);
        if (!ended) throw new Error('The backup is cut short.');
        return { count, sha256: hash.digest('hex') };
    } finally {
        await fh.close();
    }
}

