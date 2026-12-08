/*
 * The server of Fair Value: the site and its API in one Node.js process,
 * for a server in Uzbekistan (the personal data of the clients stays in the
 * country). No packages: Node.js 22.13+ (node:sqlite).
 *
 *   npm start                       http://127.0.0.1:8080
 *
 * Settings (environment variables):
 *   PORT=8080  HOST=127.0.0.1       where it listens (behind nginx with HTTPS in production)
 *   FV_DB=server/data/fairvalue.db  the database file
 *   FV_TRUST_PROXY=1                behind nginx: the address and HTTPS come from X-Forwarded-*
 *   FV_ADMIN_EMAIL, FV_ADMIN_PASSWORD   the first administrator (a random password is printed otherwise)
 *   FV_SESSION_IDLE_MINUTES=120  FV_SESSION_MAX_HOURS=12
 *   FV_RATE_PER_MINUTE=600          API requests per address
 *   ANALOG_DOMAINS                  the listing sites the analog search may open
 *   FV_BACKUP_DIR=server/backups  FV_BACKUP_TIME=02:30  FV_BACKUP_KEEP=14  FV_BACKUP_KEY
 *                                   the nightly encrypted backups (server/backup.js)
 *
 * /api/status, /api/page and /api/image are the ones of worker/index.js
 * (the same code), here only for signed-in people.
 */
process.env.TZ = process.env.TZ || 'Asia/Tashkent';

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { db, now, DB_FILE } from './db.js';
import { COOKIE, sessionUser, hashPassword, randomPassword, logEvent } from './auth.js';
import { routes, HttpError } from './api.js';
import worker from '../worker/index.js';
import { saveFile, readStored, removeFile, MAX_FILE } from './files.js';
import { scheduleBackups } from './backup.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || '127.0.0.1';
const TRUST_PROXY = process.env.FV_TRUST_PROXY === '1';
const MAX_BODY = 256 * 1024;

/* ------------------------------------------------------------------ */
/* The first administrator                                             */
/* ------------------------------------------------------------------ */

if (!db.prepare('SELECT COUNT(*) n FROM users').get().n) {
    const email = (process.env.FV_ADMIN_EMAIL || 'admin@fairvalue.uz').toLowerCase();
    const given = process.env.FV_ADMIN_PASSWORD;
    const password = given || randomPassword();
    const t = now();
    db.prepare(`INSERT INTO users (id, name, email, role, position, is_active, password_hash, must_change_password, created_at, updated_at)
        VALUES (1, 'Administrator', ?, 'admin', 'Direktor', 1, ?, 1, ?, ?)`).run(email, await hashPassword(password), t, t);
    logEvent('user_created', { userId: 1, email, detail: { first_admin: true } });
    console.log('\n  The first administrator: ' + email + (given ? ' (password from FV_ADMIN_PASSWORD)' : '\n  Password (shown once, change it at the first sign-in): ' + password) + '\n');
}

/* ------------------------------------------------------------------ */
/* Static files: only the site itself                                  */
/* ------------------------------------------------------------------ */

const PUBLIC = ['index.html', 'favicon.ico', 'css', 'js', 'fonts', 'images'];
const TYPES = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
    '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
    '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf',
    '.map': 'application/json', '.txt': 'text/plain; charset=utf-8'
};

async function serveStatic(req, res, pathname) {
    let rel;
    try { rel = decodeURIComponent(pathname); } catch { return send(res, 400, 'Bad Request'); }
    if (rel === '/' || rel === '') rel = '/index.html';
    const clean = normalize(rel).replace(/^[/\\]+/, '');
    const top = clean.split(/[/\\]/)[0];
    const file = join(ROOT, clean);
    if (!PUBLIC.includes(top) || clean.includes('\0') || !file.startsWith(ROOT + sep)) return send(res, 404, 'Not Found');
    try {
        const info = await stat(file);
        if (!info.isFile()) return send(res, 404, 'Not Found');
        // Always asked again (a new version is seen at once), answered "not modified" when it is the same.
        const modified = new Date(Math.floor(info.mtimeMs / 1000) * 1000);
        const since = Date.parse(req.headers['if-modified-since'] || '');
        if (since && since >= modified.getTime()) {
            res.writeHead(304, { 'Cache-Control': 'no-cache', 'Last-Modified': modified.toUTCString() });
            return res.end();
        }
        const body = await readFile(file);
        res.writeHead(200, {
            'Content-Type': TYPES[extname(file).toLowerCase()] || 'application/octet-stream',
            'Content-Length': body.length,
            'Cache-Control': 'no-cache',
            'Last-Modified': modified.toUTCString()
        });
        res.end(req.method === 'HEAD' ? undefined : body);
    } catch {
        send(res, 404, 'Not Found');
    }
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function send(res, status, text) {
    res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(text);
}
function json(res, status, data, headers = {}) {
    const body = JSON.stringify(data);
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
    res.end(body);
}
function cookies(req) {
    const out = {};
    for (const part of String(req.headers.cookie || '').split(';')) {
        const i = part.indexOf('=');
        if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
    }
    return out;
}
function clientIp(req) {
    if (TRUST_PROXY) {
        const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
        if (fwd) return fwd.slice(0, 64);
    }
    return String(req.socket.remoteAddress || '').replace(/^::ffff:/, '');
}
function isHttps(req) {
    return TRUST_PROXY ? String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https' : !!req.socket.encrypted;
}
/** Too large: answered at once, the rest is not read (the connection is closed after the answer). */
function tooLarge() {
    const err = new HttpError(413, 'Payload Too Large');
    err.headers = { Connection: 'close' };
    return err;
}
function readBody(req, limit = MAX_BODY) {
    return new Promise((resolve, reject) => {
        if (Number(req.headers['content-length']) > limit) return reject(tooLarge());
        let size = 0, over = false; const chunks = [];
        req.on('data', (c) => {
            if (over) return;
            size += c.length;
            if (size > limit) { over = true; chunks.length = 0; reject(tooLarge()); return; }
            chunks.push(c);
        });
        req.on('end', () => resolve(Buffer.concat(chunks)));
        req.on('error', reject);
    });
}
function match(method, pathname) {
    for (const key of Object.keys(routes)) {
        const [m, pattern] = key.split(' ');
        if (m !== method) continue;
        const names = [];
        const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, n) => { names.push(n); return '([^/]+)'; }) + '$');
        const found = re.exec(pathname);
        if (found) return { handler: routes[key], params: Object.fromEntries(names.map((n, i) => [n, found[i + 1]])) };
    }
    return null;
}

/*
 * What the pages may load and run: only the scripts of this site (no inline
 * scripts, no eval), so an injected <script> or onclick="" does nothing.
 * Outside: the exchange rates (cbu.uz), the map (openstreetmap.org) and
 * E-IMZO on the person's own computer (127.0.0.1).
 */
const CSP = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://tile.openstreetmap.org",
    "font-src 'self' data:",
    "connect-src 'self' https://cbu.uz https://nominatim.openstreetmap.org ws://127.0.0.1:64646 wss://127.0.0.1:64443",
    "media-src 'self' blob:",
    "frame-src 'self' blob:",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'"
].join('; ');

const SECURITY_HEADERS = {
    'Content-Security-Policy': CSP,
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'same-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(self)',
    'Cross-Origin-Opener-Policy': 'same-origin'
};

/*
 * Requests to the API per address: FV_RATE_PER_MINUTE (600) on average, as
 * many at once. Enough for an office behind one address; a script that
 * hammers the server gets 429. (Sign-in has its own, stricter limit.)
 */
const RATE = Math.max(60, Number(process.env.FV_RATE_PER_MINUTE || 600));
const buckets = new Map();
function allowed(ip) {
    const t = Date.now();
    let b = buckets.get(ip);
    if (!b) { b = { tokens: RATE, at: t }; buckets.set(ip, b); }
    b.tokens = Math.min(RATE, b.tokens + (t - b.at) * RATE / 60_000);
    b.at = t;
    if (b.tokens < 1) return false;
    b.tokens -= 1;
    return true;
}
setInterval(() => {
    const old = Date.now() - 120_000;
    for (const [ip, b] of buckets) if (b.at < old) buckets.delete(ip);
}, 60_000).unref();

/* ------------------------------------------------------------------ */
/* The API                                                             */
/* ------------------------------------------------------------------ */

async function api(req, res, url) {
    if (!allowed(clientIp(req))) return json(res, 429, { message: 'Too Many Requests' }, { 'Retry-After': '10' });
    const https = isHttps(req);
    const token = cookies(req)[COOKIE] || null;
    const current = sessionUser(token, req.headers['x-fv-background'] !== '1');
    const write = !['GET', 'HEAD'].includes(req.method);

    // Changes come only from the pages of this site: the header a form of another site cannot send, and the same origin.
    if (write) {
        const origin = req.headers.origin;
        const host = req.headers['x-forwarded-host'] && TRUST_PROXY ? req.headers['x-forwarded-host'] : req.headers.host;
        if (req.headers['x-fv-request'] !== '1' || (origin && origin !== (https ? 'https://' : 'http://') + host)) {
            return json(res, 403, { message: 'This action is unauthorized.' });
        }
    }

    // The listing pages and photos (worker/index.js): signed-in people only; /api/status tells what the server can do.
    if (['/api/status', '/api/page', '/api/image'].includes(url.pathname)) {
        if (url.pathname !== '/api/status' && !current) return json(res, 401, { error: 'token', message: 'Unauthenticated.' });
        const env = { ANALOG_DOMAINS: process.env.ANALOG_DOMAINS };
        const response = await worker.fetch(new Request(url.href, { method: req.method, headers: { 'User-Agent': String(req.headers['user-agent'] || '') } }), env);
        const headers = Object.fromEntries(response.headers);
        const body = Buffer.from(await response.arrayBuffer());
        res.writeHead(response.status, headers);
        return res.end(body);
    }

    // The files: the bytes themselves, not JSON.
    if (url.pathname === '/api/files') {
        if (!current) return json(res, 401, { message: 'Unauthenticated.' });
        const u = current.user, key = String(url.searchParams.get('key') || '').slice(0, 200);
        if (u.must_change_password) return json(res, 403, { message: 'Set a password of your own before you start working.' });
        try {
            if (req.method === 'GET') {
                const out = await readStored(u, key);
                if (out.status !== 200) return json(res, 404, { message: 'Not Found' });
                res.writeHead(200, out.headers);
                return res.end(out.body);
            }
            if (req.method === 'PUT') return json(res, 200, await saveFile(u, key, req.headers['content-type'], await readBody(req, MAX_FILE)));
            if (req.method === 'DELETE') { await removeFile(u, key); return json(res, 200, { ok: true }); }
            return json(res, 405, { message: 'Method Not Allowed' });
        } catch (err) {
            if (err.status) return json(res, err.status, { message: err.message }, err.headers || {});
            throw err;
        }
    }

    const route = match(req.method, url.pathname);
    if (!route) return json(res, 404, { message: 'Not Found' });

    let body = {};
    if (write) {
        const raw = (await readBody(req, url.pathname === '/api/data/import' ? 40 * 1024 * 1024 : url.pathname === '/api/data/commit' ? 8 * 1024 * 1024 : MAX_BODY)).toString('utf8');
        if (raw) {
            if (!/^application\/json\b/.test(String(req.headers['content-type'] || ''))) return json(res, 415, { message: 'Unsupported Media Type' });
            try { body = JSON.parse(raw); } catch { return json(res, 400, { message: 'Bad Request' }); }
            if (!body || typeof body !== 'object' || Array.isArray(body)) body = {};
        }
    }

    const setCookies = [];
    const ctx = {
        req, body, params: route.params, query: Object.fromEntries(url.searchParams),
        token, user: current ? current.user : null, sessionHash: current ? current.sessionHash : null, expiresAt: current ? current.expiresAt : null,
        ip: clientIp(req), userAgent: req.headers['user-agent'] || '',
        setSession(value) {
            const flags = 'Path=/; HttpOnly; SameSite=Strict' + (https ? '; Secure' : '');
            setCookies.push(value ? `${COOKIE}=${value}; ${flags}` : `${COOKIE}=; ${flags}; Max-Age=0`);
        }
    };
    try {
        const data = await route.handler(ctx);
        json(res, 200, data, setCookies.length ? { 'Set-Cookie': setCookies } : {});
    } catch (err) {
        if (err instanceof HttpError) return json(res, err.status, { message: err.message, errors: err.errors || undefined }, err.headers || {});
        console.error(err);
        json(res, 500, { message: 'Server Error' });
    }
}

/* ------------------------------------------------------------------ */

// Slow clients (headers sent a byte at a time) are cut off: checked every 5 s, not every 30 s.
// A whole request may take 5 minutes (a 25 MB file over a slow line).
const server = createServer({ headersTimeout: 15_000, requestTimeout: 300_000, connectionsCheckingInterval: 5_000 }, async (req, res) => {
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.setHeader(k, v);
    if (isHttps(req)) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
    let url;
    try { url = new URL(req.url, 'http://' + (req.headers.host || 'localhost')); } catch { return send(res, 400, 'Bad Request'); }
    try {
        if (url.pathname.startsWith('/api/')) return await api(req, res, url);
        if (!['GET', 'HEAD'].includes(req.method)) return send(res, 405, 'Method Not Allowed');
        return await serveStatic(req, res, url.pathname);
    } catch (err) {
        if (err instanceof HttpError) return json(res, err.status, { message: err.message }, err.headers || {});
        console.error(err);
        if (!res.headersSent) json(res, 500, { message: 'Server Error' });
    }
});
server.listen(PORT, HOST, () => console.log(`Fair Value: http://${HOST}:${PORT}  (database ${DB_FILE})`));
scheduleBackups();
