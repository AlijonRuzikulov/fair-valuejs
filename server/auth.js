/*
 * Passwords, sessions, the limit on password guessing and the log of
 * sign-ins. Everything that decides who is signed in happens here, on the
 * server: the browser only carries a random session cookie it cannot read.
 */
import { scrypt, randomBytes, timingSafeEqual, createHash } from 'node:crypto';
import { db, now } from './db.js';

/* ------------------------------------------------------------------ */
/* Passwords: scrypt with a salt of its own for each password          */
/* ------------------------------------------------------------------ */

const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };

function derive(password, salt, { N, r, p, keylen }) {
    return new Promise((resolve, reject) => {
        scrypt(String(password).normalize('NFC'), salt, keylen, { N, r, p, maxmem: 64 * 1024 * 1024 }, (err, key) => (err ? reject(err) : resolve(key)));
    });
}

/** "scrypt$16384$8$1$<salt>$<hash>" */
export async function hashPassword(password) {
    const salt = randomBytes(16);
    const key = await derive(password, salt, SCRYPT);
    return ['scrypt', SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString('base64'), key.toString('base64')].join('$');
}

// Checked when there is no such account, so that the answer takes as long.
const DUMMY = 'scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$' + Buffer.alloc(64).toString('base64');

export async function verifyPassword(password, stored) {
    const parts = String(stored || DUMMY).split('$');
    if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
    const [, N, r, p, salt, hash] = parts;
    const expected = Buffer.from(hash, 'base64');
    const key = await derive(password, Buffer.from(salt, 'base64'), { N: +N, r: +r, p: +p, keylen: expected.length });
    return !!stored && key.length === expected.length && timingSafeEqual(key, expected);
}

/** Password::min(10)->letters()->numbers(), as the site checks it. Returns an error text or null. */
export function passwordProblem(password) {
    const v = String(password ?? '');
    if (Array.from(v).length < 10) return 'The password must be at least 10 characters.';
    if (Array.from(v).length > 200) return 'The password is too long.';
    if (!/\p{L}/u.test(v)) return 'The password must contain at least one letter.';
    if (!/\p{N}/u.test(v)) return 'The password must contain at least one number.';
    return null;
}

/** A password for the first administrator: 16 letters and digits. */
export function randomPassword() {
    const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = '';
    while (!(/\d/.test(out) && /[a-z]/i.test(out)) || out.length < 16) {
        out = Array.from(randomBytes(16), (b) => chars[b % chars.length]).join('');
    }
    return out;
}

/* ------------------------------------------------------------------ */
/* Sessions                                                            */
/* ------------------------------------------------------------------ */

export const COOKIE = 'fv_session';
const IDLE = Number(process.env.FV_SESSION_IDLE_MINUTES || 120) * 60_000;      // without a request
const ABSOLUTE = Number(process.env.FV_SESSION_MAX_HOURS || 12) * 3_600_000;  // at most, whatever happens

const sha = (s) => createHash('sha256').update(s).digest('hex');

/** A new session: the cookie gets the token, the database only its hash. */
export function createSession(userId, ip, userAgent) {
    const token = randomBytes(32).toString('base64url');
    const t = Date.now();
    db.prepare('DELETE FROM sessions WHERE expires_at < ? OR last_seen < ?').run(t, t - IDLE);
    db.prepare('INSERT INTO sessions (id_hash, user_id, created_at, last_seen, expires_at, ip, user_agent) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(sha(token), userId, t, t, t + ABSOLUTE, ip, String(userAgent || '').slice(0, 300));
    return token;
}

/** The signed-in user of a request, or null. A valid session is kept alive. */
/**
 * The person of a session token. touch = false for what the page asks by
 * itself (is the session alive, the changes of others): only what the person
 * does keeps the session from ending after FV_SESSION_IDLE_MINUTES.
 */
export function sessionUser(token, touch = true) {
    if (!token || token.length > 100) return null;
    const t = Date.now();
    const row = db.prepare('SELECT * FROM sessions WHERE id_hash = ?').get(sha(token));
    if (!row) return null;
    if (row.expires_at < t || row.last_seen < t - IDLE) {
        db.prepare('DELETE FROM sessions WHERE id_hash = ?').run(row.id_hash);
        return null;
    }
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(row.user_id);
    if (!user || !user.is_active) {
        db.prepare('DELETE FROM sessions WHERE user_id = ?').run(row.user_id);
        return null;
    }
    if (touch && t - row.last_seen > Math.min(60_000, IDLE / 10)) db.prepare('UPDATE sessions SET last_seen = ? WHERE id_hash = ?').run(t, row.id_hash);
    return { user, sessionHash: row.id_hash, expiresAt: Math.min(row.expires_at, (touch ? t : row.last_seen) + IDLE) };
}

export function endSession(token) {
    if (token) db.prepare('DELETE FROM sessions WHERE id_hash = ?').run(sha(token));
}

/** Every session of a person (deactivated), or every other one (a new password). */
export function endSessionsOf(userId, exceptHash = null) {
    if (exceptHash) db.prepare('DELETE FROM sessions WHERE user_id = ? AND id_hash <> ?').run(userId, exceptHash);
    else db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
}

/* ------------------------------------------------------------------ */
/* The limit on password guessing                                      */
/* ------------------------------------------------------------------ */

const WINDOW = 15 * 60_000;
const LIMITS = [
    (email, ip) => ['acct-ip:' + email + '|' + ip, 5],   // one account from one address
    (email) => ['acct:' + email, 30],                    // one account from anywhere
    (email, ip) => ['ip:' + ip, 30]                      // one address, any account
];

/** Seconds to wait before the next try, or 0. */
export function lockedFor(email, ip) {
    const t = Date.now();
    db.prepare('DELETE FROM login_failures WHERE at < ?').run(t - WINDOW);
    let wait = 0;
    for (const rule of LIMITS) {
        const [key, max] = rule(email, ip);
        const rows = db.prepare('SELECT at FROM login_failures WHERE key = ? ORDER BY at DESC LIMIT ?').all(key, max);
        if (rows.length >= max) wait = Math.max(wait, Math.ceil((rows[rows.length - 1].at + WINDOW - t) / 1000));
    }
    return wait;
}

export function recordFailure(email, ip) {
    const t = Date.now(), add = db.prepare('INSERT INTO login_failures (key, at) VALUES (?, ?)');
    for (const rule of LIMITS) add.run(rule(email, ip)[0], t);
}

export function clearFailures(email, ip) {
    db.prepare('DELETE FROM login_failures WHERE key = ?').run(LIMITS[0](email, ip)[0]);
}

/* ------------------------------------------------------------------ */
/* The log of sign-ins                                                 */
/* ------------------------------------------------------------------ */

export function logEvent(event, { userId = null, email = null, ip = null, userAgent = null, detail = null } = {}) {
    db.prepare('INSERT INTO auth_events (at, event, user_id, email, ip, user_agent, detail) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(now(), event, userId, email ? String(email).slice(0, 255) : null, ip, userAgent ? String(userAgent).slice(0, 300) : null,
            detail ? JSON.stringify(detail) : null);
}
