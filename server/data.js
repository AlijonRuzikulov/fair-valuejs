/*
 * The data of the site on the server: every table of the panel (objects,
 * clients, catalogs, steps, the audit log…), one row a record.
 *
 * The browser gets only what the person may see (their organisation, their
 * role) and sends its changes as operations. Each operation is checked here
 * against the rules of the roles before it is written: a change made with
 * the browser's tools (F12) is refused like any other.
 *
 * The rows are kept in memory too (one process): reading them is quick and
 * the rules can look at the parent of a row.
 */
import { createHash } from 'node:crypto';
import { db, now, transaction } from './db.js';

db.exec(`
CREATE TABLE IF NOT EXISTS records (
    tbl     TEXT NOT NULL,
    pk      TEXT NOT NULL,
    data    TEXT NOT NULL,
    rev     INTEGER NOT NULL,
    deleted INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (tbl, pk)
);
CREATE INDEX IF NOT EXISTS records_rev ON records(rev);
CREATE TABLE IF NOT EXISTS seqs (tbl TEXT PRIMARY KEY, value INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);
`);

/* ------------------------------------------------------------------ */
/* The tables                                                          */
/* ------------------------------------------------------------------ */

export const TABLES = ['organizations', 'regions', 'districts', 'landmarks', 'clients', 'client_object', 'real_estates', 'assets', 'vehicles',
    'other_assets', 'damage_cases', 'damage_case_items', 'car_models', 'spare_parts', 'small_parts', 'repair_norms', 'analogs',
    'valuation_steps', 'attachments', 'leads', 'settings', 'currency_rates', 'activities'];
const OBJECTS = ['real_estates', 'assets', 'vehicles', 'other_assets', 'damage_cases'];
const TENANT = ['clients', ...OBJECTS];
const SHARED = ['regions', 'districts', 'landmarks', 'car_models', 'spare_parts', 'small_parts', 'repair_norms', 'currency_rates', 'settings', 'organizations'];
const CATALOGS = ['car_models', 'spare_parts', 'small_parts', 'repair_norms'];
const SOFT = ['clients', ...OBJECTS];
const MORPH = {
    real_estate: 'real_estates', asset: 'assets', vehicle: 'vehicles', other_asset: 'other_assets', damage_case: 'damage_cases',
    client: 'clients', lead: 'leads', user: 'users', car_model: 'car_models', spare_part: 'spare_parts', small_part: 'small_parts', repair_norm: 'repair_norms'
};
const SIGNED = ['submitted', 'invoiced', 'approved', 'accepted'];
const pkOf = (t, row) => String(t === 'settings' ? row.key : row.id);

/* ------------------------------------------------------------------ */
/* Memory                                                              */
/* ------------------------------------------------------------------ */

const store = new Map(TABLES.map((t) => [t, new Map()]));
for (const r of db.prepare('SELECT tbl, pk, data FROM records WHERE deleted = 0').iterate()) {
    if (store.has(r.tbl)) store.get(r.tbl).set(r.pk, JSON.parse(r.data));
}
const seq = new Map(db.prepare('SELECT tbl, value FROM seqs').all().map((r) => [r.tbl, r.value]));
let revision = Number((db.prepare("SELECT value FROM meta WHERE key = 'rev'").get() || {}).value || 0);

/** Nothing on the server yet: the data of the first browser may come in (once). */
export const isEmpty = () => !db.prepare("SELECT 1 FROM meta WHERE key = 'imported'").get() && TABLES.every((t) => !store.get(t).size);
const find = (t, id) => (t && store.has(t) && id !== null && id !== undefined ? store.get(t).get(String(id)) || null : null);
const setting = (key) => { const r = find('settings', key); return r ? r.value : null; };

/* ------------------------------------------------------------------ */
/* Who sees what                                                       */
/* ------------------------------------------------------------------ */

const isMainAdmin = (u) => u.role === 'admin' && !u.organization_id;
const orgOf = (u) => u.organization_id || null;

/** The row a row belongs to (the object of a step, the client of a link…). */
function parentOf(t, row) {
    switch (t) {
        case 'client_object': return ['clients', find('clients', row.client_id)];
        case 'analogs': return [MORPH[row.object_type], find(MORPH[row.object_type], row.object_id)];
        case 'attachments': return [MORPH[row.attachable_type], find(MORPH[row.attachable_type], row.attachable_id)];
        case 'valuation_steps': return [MORPH[row.stepable_type], find(MORPH[row.stepable_type], row.stepable_id)];
        case 'damage_case_items': return ['damage_cases', find('damage_cases', row.damage_case_id)];
        default: return [null, null];
    }
}

export function visible(u, t, row) {
    if (isMainAdmin(u)) return true;
    if (SHARED.includes(t)) return true;
    if (t === 'leads') return !u.organization_id;
    if (t === 'activities') return false;
    if (TENANT.includes(t)) return (row.organization_id || null) === orgOf(u);
    const [pt, parent] = parentOf(t, row);
    return !!parent && pt !== 'leads' && pt !== 'users' && visible(u, pt, parent);
}

/** What the browser of a person gets: their rows, and where the numbering is. */
export function snapshot(u) {
    const tables = {};
    for (const t of TABLES) tables[t] = [...store.get(t).values()].filter((row) => visible(u, t, row));
    return { tables, seq: Object.fromEntries(TABLES.map((t) => [t, seq.get(t) || 0])), rev: revision };
}

/** The changes since a revision (others' work), as far as the person may see them. */
export function changesSince(u, since) {
    const rows = db.prepare('SELECT tbl, pk, data, deleted, rev FROM records WHERE rev > ? ORDER BY rev LIMIT 5000').all(Number(since) || 0);
    const out = [];
    for (const r of rows) {
        const data = JSON.parse(r.data);
        if (!visible(u, r.tbl, data)) continue;
        out.push({ t: r.tbl, pk: r.pk, row: r.deleted ? null : data });
    }
    return { rev: rows.length ? rows[rows.length - 1].rev : revision, rows: out, more: rows.length === 5000 };
}

/** Numbers for new rows: a block of each table is given out, no two people get the same one. */
export function reserve(t, n) {
    if (!TABLES.includes(t) || t === 'settings') throw new Problem('Unknown table.');
    n = Math.max(1, Math.min(200, Number(n) || 20));
    const from = (seq.get(t) || 0) + 1, to = from + n - 1;
    seq.set(t, to);
    db.prepare('INSERT INTO seqs (tbl, value) VALUES (?, ?) ON CONFLICT(tbl) DO UPDATE SET value = excluded.value').run(t, to);
    return { from, to };
}

/* ------------------------------------------------------------------ */
/* The rules of the roles                                              */
/* ------------------------------------------------------------------ */

export class Problem extends Error { constructor(message, status = 403) { super(message); this.status = status; } }
const deny = (m) => { throw new Problem(m || 'This action is unauthorized.'); };

function accessEnded(u) {
    if (isMainAdmin(u) || !u.access_until) return false;
    return String(u.access_until).slice(0, 10) < now().slice(0, 10);
}

function approvalRequired(u) {
    const org = u.organization_id ? find('organizations', u.organization_id) : null;
    const v = org && org.settings && org.settings.require_approval !== undefined && org.settings.require_approval !== null && org.settings.require_approval !== ''
        ? org.settings.require_approval : setting('require_approval');
    return String(v ?? '0') === '1';
}

/** The PKCS#7 of E-IMZO holds the bytes of the signed text (the certificate is checked in the next stage). */
function holds(pkcs7, text) {
    try {
        const raw = Buffer.from(String(pkcs7 || '').replace(/\s+/g, ''), 'base64');
        const bytes = Buffer.from(String(text), 'utf8');
        return bytes.length > 0 && raw.indexOf(bytes) >= 0;
    } catch { return false; }
}

/** A status of an object changed: allowed with the step of the workflow sent with it, by the role it needs. */
function checkStatus(u, before, after, step) {
    const from = before ? before.status || 'new' : 'new', to = after.status || 'new';
    if (from === to) return;
    const operator = u.role === 'operator', admin = u.role === 'admin';
    const action = step ? step.action : null;
    const need = (ok) => { if (!ok) deny('This step is not possible in the present state of the valuation.'); };
    if (to === 'completed') {
        need(!operator);
        if (action === 'approved') return need(admin && from === 'review');
        return need(!approvalRequired(u) || admin);
    }
    if (from === 'completed') {
        need(!operator);
        if (action === 'reopened') return need(admin);
        return need(admin || !approvalRequired(u));
    }
    if (to === 'review') return need(!operator);
    if (to === 'cancelled') return need(!operator);
    if (from === 'review' && action === 'returned') return need(admin);
    if (['new', 'in_progress'].includes(from) && ['new', 'in_progress'].includes(to)) return;
    if (from === 'review' || from === 'cancelled') return need(!operator);
}

function checkStep(u, step, object) {
    const admin = u.role === 'admin', operator = u.role === 'operator';
    const roles = { submitted: !operator, invoiced: admin, approved: admin, returned: admin, reopened: admin, cancelled: !operator, accepted: !operator };
    if (!(step.action in roles)) deny('The selected action is invalid.');
    if (!roles[step.action]) deny();
    if (!object) deny();
    if (setting('eimzo_signing') === '1' && SIGNED.includes(step.action)) {
        if (!step.signature || !step.signed_document || !holds(step.signature, step.signed_document)) deny('This step is signed with E-IMZO: sign it with your key.');
    }
}

/** May this person write this row (before → after)? Throws when not. */
function check(u, t, before, after, ctx) {
    if (accessEnded(u)) deny('Your access has ended: the system is open for viewing only.');
    const row = after || before;
    if (before && !visible(u, t, before)) deny();
    if (t === 'activities') { if (before || !after) deny(); return; }
    if (t === 'valuation_steps') {
        if (before || !after) deny();
        const [, object] = parentOf(t, after);
        if (!object || !visible(u, MORPH[after.stepable_type], object)) deny();
        checkStep(u, after, object);
        return;
    }
    if (t === 'settings' || t === 'organizations' || t === 'regions') { if (!isMainAdmin(u)) deny(); return; }
    if (t === 'districts') {
        if (isMainAdmin(u)) return;
        // Anyone: the moment the landmarks of a district were fetched.
        if (!before || !after) deny();
        const changed = Object.keys({ ...before, ...after }).filter((k) => JSON.stringify(before[k] ?? null) !== JSON.stringify(after[k] ?? null));
        if (changed.some((k) => !['landmarks_fetched_at', 'updated_at'].includes(k))) deny();
        return;
    }
    if (t === 'landmarks' || t === 'currency_rates') return;
    if (CATALOGS.includes(t)) { if (u.role === 'operator' || u.organization_id) deny(); return; }
    if (t === 'leads') { if (u.organization_id) deny(); if (!after && u.role === 'operator') deny(); return; }

    if (TENANT.includes(t)) {
        if (after && !isMainAdmin(u) && (after.organization_id || null) !== orgOf(u)) deny();
        if (!before) return;
        if (!after) { if (u.role === 'operator') deny(); return; }
        // Moved to the bin and back: not by an operator.
        if ((before.deleted_at || null) !== (after.deleted_at || null) && u.role === 'operator') deny();
        if (OBJECTS.includes(t)) {
            if (before.status === 'completed' && u.role === 'operator') deny();
            const step = ctx.steps.find((s) => MORPH[s.stepable_type] === t && Number(s.stepable_id) === Number(after.id)) || null;
            checkStatus(u, before, after, step);
        }
        return;
    }
    // The rows of an object or a client: as the object itself.
    const [pt, parent] = parentOf(t, row);
    if (!parent || !visible(u, pt, parent)) deny();
    if (OBJECTS.includes(pt) && parent.status === 'completed' && u.role === 'operator') deny();
}

/* ------------------------------------------------------------------ */
/* The audit log: its chain is made here                               */
/* ------------------------------------------------------------------ */

function canonical(v) {
    if (v === null || typeof v !== 'object') return v;
    if (Array.isArray(v)) return v.map(canonical);
    return Object.fromEntries(Object.keys(v).sort().map((k) => [k, canonical(v[k])]));
}
function activityHash(a) {
    const fields = {};
    for (const k of ['created_at', 'user_id', 'user_email', 'event', 'category', 'subject_type', 'subject_id', 'subject_label', 'ip_address', 'user_agent', 'url']) {
        const v = a[k];
        fields[k] = v === null || v === undefined || v === '' ? null : String(v);
    }
    fields.changes = canonical(a.changes === undefined ? null : a.changes);
    return createHash('sha256').update((a.prev_hash || '') + '|' + JSON.stringify(fields), 'utf8').digest('hex');
}
let lastHash = (() => {
    const r = db.prepare("SELECT data FROM records WHERE tbl = 'activities' ORDER BY CAST(pk AS INTEGER) DESC LIMIT 1").get();
    return r ? JSON.parse(r.data).hash || null : null;
})();

/** Who did it, from where and when: the server's word, not the browser's. */
function sealActivity(u, a, ctx) {
    Object.assign(a, {
        created_at: now(), user_id: u.id, user_email: u.email, ip_address: ctx.ip,
        user_agent: String(ctx.userAgent || '').slice(0, 255), organization_id: u.organization_id || null, prev_hash: lastHash
    });
    a.hash = activityHash(a);
    lastHash = a.hash;
}

/* ------------------------------------------------------------------ */
/* Writing                                                             */
/* ------------------------------------------------------------------ */

function write(t, pk, row, deleted) {
    revision += 1;
    db.prepare(`INSERT INTO records (tbl, pk, data, rev, deleted) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(tbl, pk) DO UPDATE SET data = excluded.data, rev = excluded.rev, deleted = excluded.deleted`)
        .run(t, pk, JSON.stringify(row), revision, deleted ? 1 : 0);
    if (deleted) store.get(t).delete(pk); else store.get(t).set(pk, row);
}
function saveRevision() {
    db.prepare("INSERT INTO meta (key, value) VALUES ('rev', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(String(revision));
}

const plain = (v) => v && typeof v === 'object' && !Array.isArray(v);

/**
 * The operations of one action of the browser, all or none:
 *   {op: 'insert', t, row}  {op: 'update', t, pk, set: {…}, unset: [...]}  {op: 'delete', t, pk}
 * Returns the rows as written (the server may have filled some fields).
 */
export function commit(u, ops, ctx) {
    if (!Array.isArray(ops) || ops.length > 2000) throw new Problem('Too many changes at once.', 413);
    // The steps sent with the changes: a status changes only with its step.
    const steps = ops.filter((o) => o && o.op === 'insert' && o.t === 'valuation_steps' && plain(o.row)).map((o) => o.row);
    const written = [];
    const backup = new Map();
    const lastHashBefore = lastHash, revBefore = revision;
    try {
        transaction(() => {
            for (const o of ops) {
                if (!o || !TABLES.includes(o.t)) throw new Problem('Unknown table.', 422);
                const t = o.t;
                let before, after, pk;
                if (o.op === 'insert') {
                    if (!plain(o.row)) throw new Problem('Bad row.', 422);
                    after = { ...o.row };
                    pk = pkOf(t, after);
                    if (t !== 'settings') {
                        const id = Number(after.id);
                        if (!Number.isInteger(id) || id < 1 || id > (seq.get(t) || 0)) throw new Problem('This number was not given out.', 409);
                    }
                    before = find(t, pk);
                    if (before && t !== 'settings') throw new Problem('This row already exists.', 409);
                    if (before && t === 'settings') { after = { ...before, ...after }; }
                    if (t === 'valuation_steps') { after.user_id = u.id; after.created_at = now(); }
                    if (TENANT.includes(t) && !before) {
                        if (!isMainAdmin(u)) after.organization_id = orgOf(u);
                        after.created_by = u.id;
                    }
                } else if (o.op === 'update') {
                    pk = String(o.pk);
                    before = find(t, pk);
                    if (!before) throw new Problem('This row no longer exists. Open the page again.', 409);
                    after = { ...before, ...(plain(o.set) ? o.set : {}) };
                    for (const k of Array.isArray(o.unset) ? o.unset : []) delete after[k];
                    after.id = before.id;
                    if (t === 'settings') after.key = before.key;
                    for (const k of ['created_by', 'created_at']) if (k in before) after[k] = before[k];
                } else if (o.op === 'delete') {
                    pk = String(o.pk);
                    before = find(t, pk);
                    if (!before) continue;
                    after = null;
                } else {
                    throw new Problem('Bad operation.', 422);
                }
                check(u, t, before, after, { steps });
                if (t === 'activities') sealActivity(u, after, ctx);
                if (!backup.has(t + ':' + pk)) backup.set(t + ':' + pk, [t, pk, before]);
                write(t, pk, after || before, !after);
                written.push({ t, pk, row: after });
            }
            saveRevision();
        });
    } catch (err) {
        // The memory as it was: the database rolled back by itself.
        for (const [t, pk, row] of backup.values()) { if (row) store.get(t).set(pk, row); else store.get(t).delete(pk); }
        lastHash = lastHashBefore;
        revision = revBefore;
        throw err;
    }
    for (const w of written) if (!w.row) for (const fn of onRemoved) { try { fn(w.t, w.pk); } catch (e) { console.error(e); } }
    return { rev: revision, rows: written };
}

/**
 * The data this browser had before the server, sent once by the main
 * administrator into an empty server: the same numbers, so the links stay.
 */
export function importAll(u, tables, seqIn) {
    if (!isMainAdmin(u)) deny();
    if (!isEmpty()) throw new Problem('The server already has data: nothing was imported.', 409);
    let count = 0;
    transaction(() => {
        for (const t of TABLES) {
            const rows = Array.isArray(tables && tables[t]) ? tables[t] : [];
            let max = 0;
            for (const row of rows) {
                if (!plain(row)) continue;
                const pk = pkOf(t, row);
                if (!pk || pk === 'undefined') continue;
                if (t !== 'settings') max = Math.max(max, Number(row.id) || 0);
                write(t, pk, row, false);
                count++;
            }
            const s = Math.max(max, Number(seqIn && seqIn[t]) || 0, seq.get(t) || 0);
            seq.set(t, s);
            db.prepare('INSERT INTO seqs (tbl, value) VALUES (?, ?) ON CONFLICT(tbl) DO UPDATE SET value = excluded.value').run(t, s);
        }
        saveRevision();
        db.prepare("INSERT INTO meta (key, value) VALUES ('imported', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(now());
    });
    const last = [...store.get('activities').values()].sort((a, b) => b.id - a.id)[0];
    lastHash = last ? last.hash || null : lastHash;
    return { count, rev: revision };
}

/** The settings the sign-in page shows (no one is signed in yet). */
export function publicSettings() {
    return ['name', 'phone', 'admin_theme', 'admin_color'].map((k) => find('settings', k)).filter(Boolean);
}

/* ------------------------------------------------------------------ */
/* Files: who may open, upload or remove a file (server/files.js)      */
/* ------------------------------------------------------------------ */

/** The row a file belongs to: "attachment-12", "analog-photo-7", "company/<uuid>.jpg" (the company's documents). */
export function fileOwner(key) {
    let m = /^attachment-(\d+)$/.exec(key);
    if (m) return { t: 'attachments', row: find('attachments', m[1]) };
    m = /^analog-photo-(\d+)$/.exec(key);
    if (m) return { t: 'analogs', row: find('analogs', m[1]) };
    if (/^company\/[0-9a-f-]{36}\.(jpg|png|webp)$/.test(key)) return { t: 'settings', row: null, company: true };
    return null;
}

export function mayReadFile(u, key) {
    const o = fileOwner(key);
    if (!o) return false;
    if (o.company) return true; // in the reports of everyone
    return !!o.row && visible(u, o.t, o.row);
}

/** Uploading or removing: as changing the row the file belongs to. Throws when not allowed. */
export function checkFileWrite(u, key) {
    const o = fileOwner(key);
    if (!o) deny();
    if (o.company) { if (accessEnded(u) || !isMainAdmin(u)) deny(); return; }
    if (!o.row) throw new Problem('This row no longer exists. Open the page again.', 409);
    check(u, o.t, o.row, o.row, { steps: [] });
}

/** Told when rows go: their files go too. */
export const onRemoved = [];
