/*
 * /api/auth/* and /api/users/*: signing in and out, one's own profile and
 * password, and the employees (administrators only). Every rule is checked
 * here again: what the browser checked first is only for convenience.
 *
 * Errors are the English texts of the site (js/lang): the browser shows
 * them translated.
 */
import { db, now, transaction } from './db.js';
import * as data from './data.js';
import { backupStatus, makeBackup } from './backup.js';
import {
    hashPassword, verifyPassword, passwordProblem, createSession, endSession, endSessionsOf,
    lockedFor, recordFailure, clearFailures, logEvent
} from './auth.js';

export class HttpError extends Error {
    constructor(status, message, errors = null) { super(message); this.status = status; this.errors = errors; }
}
const invalid = (errors) => new HttpError(422, 'The given data was invalid.', errors);

const ROLES = ['admin', 'appraiser', 'operator'];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE = /^\d{4}-\d{2}-\d{2}( \d{2}:\d{2}:\d{2})?$/;

/** What the browser is given of an account: never the password hash. */
export function publicUser(u, self = false) {
    if (!u) return null;
    const out = {
        id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role, position: u.position,
        organization_id: u.organization_id, is_active: !!u.is_active, access_until: u.access_until,
        certificate_number: u.certificate_number, certificate_date: u.certificate_date, certificate_issuer: u.certificate_issuer,
        last_login_at: u.last_login_at, created_at: u.created_at, updated_at: u.updated_at,
        has_password: !!u.password_hash
    };
    if (self) out.must_change_password = !!u.must_change_password;
    return out;
}

const text = (v) => (v === undefined || v === null ? null : String(v).trim() || null);

/** The fields of an employee from a form, checked. */
function employeeFields(body, current) {
    const errors = {}, out = {};
    const put = (k, v) => { out[k] = v; };
    const fail = (k, m) => { (errors[k] = errors[k] || []).push(m); };

    const name = text(body.name);
    if (!name) fail('name', 'The name field is required.'); else if (name.length > 255) fail('name', 'The name is too long.'); else put('name', name);

    const email = (text(body.email) || '').toLowerCase();
    if (!email) fail('email', 'The email field is required.');
    else if (!EMAIL.test(email) || email.length > 255) fail('email', 'The email must be a valid email address.');
    else {
        const other = db.prepare('SELECT id FROM users WHERE email = ? AND id <> ?').get(email, current ? current.id : 0);
        if (other) fail('email', 'The email has already been taken.'); else put('email', email);
    }

    const phone = text(body.phone);
    if (phone && phone.length > 30) fail('phone', 'The phone is too long.'); else put('phone', phone);

    if (!ROLES.includes(body.role)) fail('role', 'The selected role is invalid.'); else put('role', body.role);

    for (const [k, max] of [['position', 255], ['certificate_number', 60], ['certificate_issuer', 255]]) {
        const v = text(body[k]);
        if (v && v.length > max) fail(k, 'The ' + k.replace('_', ' ') + ' is too long.'); else put(k, v);
    }
    for (const k of ['access_until', 'certificate_date']) {
        const v = text(body[k]);
        if (v && !DATE.test(v)) fail(k, 'The ' + k.replace('_', ' ') + ' is not a valid date.'); else put(k, v ? v.slice(0, 10) + ' 00:00:00' : null);
    }
    const org = body.organization_id;
    if (org === null || org === undefined || org === '') put('organization_id', null);
    else if (!/^\d+$/.test(String(org))) fail('organization_id', 'The selected organisation is invalid.');
    else put('organization_id', Number(org));

    put('is_active', body.is_active === true || body.is_active === 1 || body.is_active === '1' ? 1 : 0);

    const password = body.password;
    if (password !== undefined && password !== null && password !== '') {
        const problem = passwordProblem(password);
        if (problem) fail('password', problem);
        else if (body.password_confirmation !== undefined && body.password_confirmation !== password) fail('password', 'The password confirmation does not match.');
        else out.password = String(password);
    } else if (!current) fail('password', 'The password field is required.');

    if (Object.keys(errors).length) throw invalid(errors);
    return out;
}

function requireUser(ctx) {
    if (!ctx.user) throw new HttpError(401, 'Unauthenticated.');
    return ctx.user;
}
/** Signed in, and with a password of their own (not the one the administrator gave). */
function requireReady(ctx) {
    const u = requireUser(ctx);
    if (u.must_change_password) throw new HttpError(403, 'Set a password of your own before you start working.');
    return u;
}
function requireAdmin(ctx) {
    const u = requireUser(ctx);
    if (u.role !== 'admin') throw new HttpError(403, 'This action is unauthorized.');
    return u;
}
/** The administrator of the whole system (not of one organization). */
function requireMainAdmin(ctx) {
    const u = requireReady(ctx);
    if (u.role !== 'admin' || u.organization_id) throw new HttpError(403, 'This action is unauthorized.');
    return u;
}
function findUser(id) {
    const u = /^\d+$/.test(String(id)) ? db.prepare('SELECT * FROM users WHERE id = ?').get(Number(id)) : null;
    if (!u) throw new HttpError(404, 'Not Found');
    return u;
}
const meta = (ctx, extra = {}) => ({ ip: ctx.ip, userAgent: ctx.userAgent, ...extra });

/* ------------------------------------------------------------------ */

/** The rules of the data say no: the same answer as any other refusal. */
function guarded(fn) {
    try { return fn(); } catch (err) {
        if (err instanceof data.Problem) throw new HttpError(err.status, err.message);
        throw err;
    }
}

export const routes = {
    /* The data of the panel (server/data.js) ---------------------------------- */

    'GET /api/data/public': () => ({ settings: data.publicSettings() }),

    'GET /api/data': (ctx) => {
        const u = requireReady(ctx);
        return { ...data.snapshot(u), empty: data.isEmpty() };
    },

    'GET /api/data/changes': (ctx) => data.changesSince(requireReady(ctx), ctx.query.since),

    'POST /api/data/ids': (ctx) => {
        requireReady(ctx);
        return guarded(() => data.reserve(String(ctx.body.t || ''), ctx.body.n));
    },

    'POST /api/data/commit': (ctx) => {
        const u = requireReady(ctx);
        return guarded(() => data.commit(u, ctx.body.ops, ctx));
    },

    'POST /api/data/import': (ctx) => {
        const u = requireReady(ctx);
        const out = guarded(() => data.importAll(u, ctx.body.tables, ctx.body.seq));
        logEvent('data_imported', meta(ctx, { userId: u.id, email: u.email, detail: { rows: out.count } }));
        return out;
    },

    /* Signing in ------------------------------------------------------------- */

    /** Who is signed in (also: "this site has a server"). */
    'GET /api/auth/me': (ctx) => ({ server: 'fairvalue', user: publicUser(ctx.user, true), expires_at: ctx.expiresAt || null }),

    'POST /api/auth/login': async (ctx) => {
        const email = String(ctx.body.email ?? '').trim().toLowerCase().slice(0, 255);
        const password = String(ctx.body.password ?? '');
        if (!email || !password) throw invalid({ email: ['Incorrect e-mail or password.'] });

        const wait = lockedFor(email, ctx.ip);
        if (wait > 0) {
            logEvent('login_locked', meta(ctx, { email }));
            const err = new HttpError(429, 'Too many login attempts. Please try again in :minutes minutes.', { email: ['Too many login attempts. Please try again in :minutes minutes.'] });
            err.headers = { 'Retry-After': String(wait) };
            throw err;
        }
        const u = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
        const ok = await verifyPassword(password, u && u.is_active ? u.password_hash : null);
        if (!u || !u.is_active || !ok) {
            recordFailure(email, ctx.ip);
            logEvent('login_failed', meta(ctx, { userId: u ? u.id : null, email, detail: { reason: !u ? 'unknown_email' : !u.is_active ? 'inactive' : 'wrong_password' } }));
            throw invalid({ email: ['Incorrect e-mail or password.'] });
        }
        clearFailures(email, ctx.ip);
        db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').run(now(), u.id);
        ctx.setSession(createSession(u.id, ctx.ip, ctx.userAgent));
        logEvent('login', meta(ctx, { userId: u.id, email }));
        return { user: publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(u.id), true) };
    },

    'POST /api/auth/logout': (ctx) => {
        if (ctx.user) logEvent('logout', meta(ctx, { userId: ctx.user.id, email: ctx.user.email }));
        endSession(ctx.token);
        ctx.setSession(null);
        return { ok: true };
    },

    /** One's own name, e-mail, phone and password; the e-mail and the password only with the current password. */
    'PUT /api/auth/profile': async (ctx) => {
        const u = requireUser(ctx), b = ctx.body, errors = {};
        const fail = (k, m) => { (errors[k] = errors[k] || []).push(m); };
        const name = text(b.name), email = (text(b.email) || '').toLowerCase(), phone = text(b.phone);
        const password = b.password === undefined || b.password === null || b.password === '' ? null : String(b.password);
        if (!name || name.length > 255) fail('name', 'The name field is required.');
        if (!EMAIL.test(email) || email.length > 255) fail('email', 'The email must be a valid email address.');
        else if (db.prepare('SELECT id FROM users WHERE email = ? AND id <> ?').get(email, u.id)) fail('email', 'The email has already been taken.');
        if (phone && phone.length > 30) fail('phone', 'The phone is too long.');
        if (password) {
            const problem = passwordProblem(password);
            if (problem) fail('password', problem);
            else if (b.password_confirmation !== password) fail('password', 'The password confirmation does not match.');
        }
        const needsCurrent = !!password || email !== u.email.toLowerCase();
        if (needsCurrent) {
            if (!b.current_password) fail('current_password', 'The current password field is required.');
            else if (!(await verifyPassword(String(b.current_password), u.password_hash))) fail('current_password', 'The password is incorrect.');
        }
        if (password && u.password_hash && await verifyPassword(password, u.password_hash)) fail('password', 'The new password must be different from the current one.');
        if (Object.keys(errors).length) throw invalid(errors);

        const t = now();
        if (password) {
            const hash = await hashPassword(password);
            db.prepare('UPDATE users SET name = ?, email = ?, phone = ?, password_hash = ?, must_change_password = 0, password_changed_at = ?, updated_at = ? WHERE id = ?')
                .run(name, email, phone, hash, t, t, u.id);
            endSessionsOf(u.id, ctx.sessionHash); // signed out everywhere else
            logEvent('password_changed', meta(ctx, { userId: u.id, email }));
        } else {
            db.prepare('UPDATE users SET name = ?, email = ?, phone = ?, updated_at = ? WHERE id = ?').run(name, email, phone, t, u.id);
        }
        if (email !== u.email) logEvent('email_changed', meta(ctx, { userId: u.id, email, detail: { old: u.email } }));
        return { user: publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(u.id), true) };
    },

    /** The employees: every signed-in person sees the list (names of the appraisers and so on). */
    'GET /api/users': (ctx) => {
        const u = requireUser(ctx);
        // The main administrator: everyone; the others: the employees of their own organisation.
        const all = db.prepare('SELECT * FROM users ORDER BY id').all();
        const mine = u.role === 'admin' && !u.organization_id ? all : all.filter((x) => (x.organization_id || null) === (u.organization_id || null));
        return { users: mine.map((x) => publicUser(x)) };
    },

    'POST /api/users': async (ctx) => {
        const admin = requireAdmin(ctx);
        const f = employeeFields(ctx.body, null), t = now();
        const hash = await hashPassword(f.password);
        const { lastInsertRowid } = db.prepare(`INSERT INTO users (name, email, phone, role, position, organization_id, is_active, access_until,
            certificate_number, certificate_date, certificate_issuer, password_hash, must_change_password, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`)
            .run(f.name, f.email, f.phone, f.role, f.position, f.organization_id, f.is_active, f.access_until,
                f.certificate_number, f.certificate_date, f.certificate_issuer, hash, t, t);
        logEvent('user_created', meta(ctx, { userId: Number(lastInsertRowid), email: f.email, detail: { by: admin.id, role: f.role } }));
        return { user: publicUser(findUser(lastInsertRowid)) };
    },

    'PUT /api/users/:id': async (ctx) => {
        const admin = requireAdmin(ctx);
        const u = findUser(ctx.params.id);
        const f = employeeFields(ctx.body, u);
        // An administrator cannot lock themselves out.
        if (u.id === admin.id) Object.assign(f, { role: 'admin', is_active: 1, access_until: null, organization_id: null });
        // The last active administrator stays one.
        if (u.role === 'admin' && (f.role !== 'admin' || !f.is_active)) {
            const others = db.prepare("SELECT COUNT(*) n FROM users WHERE role = 'admin' AND is_active = 1 AND id <> ?").get(u.id).n;
            if (!others) throw invalid({ role: ['At least one active administrator must remain.'] });
        }
        const t = now();
        transaction(() => {
            db.prepare(`UPDATE users SET name = ?, email = ?, phone = ?, role = ?, position = ?, organization_id = ?, is_active = ?, access_until = ?,
                certificate_number = ?, certificate_date = ?, certificate_issuer = ?, updated_at = ? WHERE id = ?`)
                .run(f.name, f.email, f.phone, f.role, f.position, f.organization_id, f.is_active, f.access_until,
                    f.certificate_number, f.certificate_date, f.certificate_issuer, t, u.id);
        });
        if (f.password) {
            // A password set by the administrator is changed by the person at the next sign-in.
            db.prepare('UPDATE users SET password_hash = ?, must_change_password = ?, password_changed_at = ? WHERE id = ?')
                .run(await hashPassword(f.password), u.id === admin.id ? 0 : 1, t, u.id);
            endSessionsOf(u.id, u.id === admin.id ? ctx.sessionHash : null);
            logEvent('password_reset', meta(ctx, { userId: u.id, email: f.email, detail: { by: admin.id } }));
        }
        if (!f.is_active) endSessionsOf(u.id);
        if (f.role !== u.role || !!f.is_active !== !!u.is_active) {
            logEvent('user_changed', meta(ctx, { userId: u.id, email: f.email, detail: { by: admin.id, role: [u.role, f.role], active: [!!u.is_active, !!f.is_active] } }));
        }
        return { user: publicUser(findUser(u.id)) };
    },

    /** Employees are deactivated, not deleted: the history keeps them. */
    'DELETE /api/users/:id': (ctx) => {
        const admin = requireAdmin(ctx);
        const u = findUser(ctx.params.id);
        if (u.id === admin.id) throw new HttpError(422, 'You cannot delete your own account.');
        db.prepare('UPDATE users SET is_active = 0, updated_at = ? WHERE id = ?').run(now(), u.id);
        endSessionsOf(u.id);
        logEvent('user_deactivated', meta(ctx, { userId: u.id, email: u.email, detail: { by: admin.id } }));
        return { user: publicUser(findUser(u.id)) };
    },

    /**
     * The employees this browser had before the server: added with the same
     * numbers (the objects refer to them), without a password: the
     * administrator gives each one a password before they can sign in.
     */
    'POST /api/users/import': (ctx) => {
        const admin = requireAdmin(ctx);
        const list = Array.isArray(ctx.body.users) ? ctx.body.users.slice(0, 500) : [];
        const added = [];
        transaction(() => {
            for (const x of list) {
                const id = Number(x && x.id), email = String(x && x.email || '').trim().toLowerCase();
                if (!Number.isInteger(id) || id < 1 || !EMAIL.test(email) || email.length > 255) continue;
                if (db.prepare('SELECT 1 FROM users WHERE id = ? OR email = ?').get(id, email)) continue;
                const s = (v, max) => (v === null || v === undefined || v === '' ? null : String(v).slice(0, max));
                const t = now();
                db.prepare(`INSERT INTO users (id, name, email, phone, role, position, organization_id, is_active, access_until,
                    certificate_number, certificate_date, certificate_issuer, password_hash, must_change_password, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 1, ?, ?)`)
                    .run(id, s(x.name, 255) || email, email, s(x.phone, 30), ROLES.includes(x.role) ? x.role : 'operator', s(x.position, 255),
                        Number.isInteger(x.organization_id) ? x.organization_id : null, x.is_active === false ? 0 : 1,
                        x.access_until && DATE.test(x.access_until) ? x.access_until : null, s(x.certificate_number, 60),
                        x.certificate_date && DATE.test(x.certificate_date) ? x.certificate_date : null, s(x.certificate_issuer, 255),
                        s(x.created_at, 19) || t, t);
                added.push(id);
            }
        });
        if (added.length) logEvent('users_imported', meta(ctx, { userId: admin.id, email: admin.email, detail: { ids: added } }));
        return { added, users: db.prepare('SELECT * FROM users ORDER BY id').all().map((x) => publicUser(x)) };
    },

    /* The backups (server/backup.js): the main administrator only ------------- */

    'GET /api/system/backups': async (ctx) => { requireMainAdmin(ctx); return backupStatus(); },

    'POST /api/system/backup': async (ctx) => {
        const admin = requireMainAdmin(ctx);
        let made;
        try { made = await makeBackup('manual'); } catch (err) {
            logEvent('backup_failed', meta(ctx, { userId: admin.id, email: admin.email, detail: { error: String(err.message || err) } }));
            throw new HttpError(500, 'The backup could not be made.');
        }
        logEvent('backup_made', meta(ctx, { userId: admin.id, email: admin.email, detail: { file: made.file } }));
        return { made, status: await backupStatus() };
    }
};
