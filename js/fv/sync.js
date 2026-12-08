/*
 * The data of the panel from the server (server/data.js), when the site
 * runs on it.
 *
 * After signing in the browser gets the rows the person may see. They are
 * kept in memory only (not in localStorage: nothing stays on the computer).
 * After each action the rows that changed are found and sent to the server,
 * which checks them against the rules of the roles and writes them, or
 * refuses: then the page shows the server's data again. The work of the
 * others comes in every 20 seconds.
 *
 * Without the server nothing here is on and FV.DB works with localStorage.
 */
(function () {
    'use strict';

    var FV = window.FV, DB = FV.DB;
    var KEY = 'fairvalue-db-v3';
    var TABLES = ['organizations', 'regions', 'districts', 'landmarks', 'clients', 'client_object', 'real_estates', 'assets', 'vehicles',
        'other_assets', 'damage_cases', 'damage_case_items', 'car_models', 'spare_parts', 'small_parts', 'repair_norms', 'analogs',
        'valuation_steps', 'attachments', 'leads', 'settings', 'currency_rates', 'activities'];
    var LOCAL = ['users', 'sessions'];             // the users come from /api/users; the sessions are this browser's
    var APPEND = ['activities', 'valuation_steps']; // rows that are never changed: only the new ones are looked at

    var on = false, loaded = null, rev = 0;
    var base = {};      // table → { pk → JSON } as the server has it
    var pools = {};     // table → [numbers given out to this browser]
    var queue = Promise.resolve(), pending = null, failed = null;

    var pk = function (t, row) { return String(t === 'settings' ? row.key : row.id); };
    var problem = function (status, message) { var e = new Error(message); e.status = status; return e; };

    /* ------------------------------------------------------------------ */
    /* Talking to the server                                               */
    /* ------------------------------------------------------------------ */

    /** background: asked by the page itself, not by the person (the session is not kept alive by it). */
    function call(method, path, body, background) {
        var init = { method: method, credentials: 'same-origin', cache: 'no-store', headers: { 'X-FV-Request': '1' } };
        if (background) init.headers['X-FV-Background'] = '1';
        if (body !== undefined) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(body); }
        return fetch('api/' + path, init).then(function (r) {
            return r.json().catch(function () { return {}; }).then(function (data) {
                if (r.ok) return data;
                if (r.status === 401 && FV.Account) FV.Account.signedOutElsewhere();
                throw problem(r.status, FV.__(data.message || 'Server Error'));
            });
        }, function () { throw problem(0, FV.__('The server does not answer. Check the connection and try again.')); });
    }

    /** Numbers for new rows: a few are taken from the server ahead; when none is left, one is asked for at once. */
    function take(t) {
        var pool = pools[t] = pools[t] || [];
        if (!pool.length) {
            var x = new XMLHttpRequest();
            x.open('POST', 'api/data/ids', false); // the action needs the number now
            x.setRequestHeader('Content-Type', 'application/json');
            x.setRequestHeader('X-FV-Request', '1');
            x.send(JSON.stringify({ t: t, n: 10 }));
            if (x.status !== 200) throw problem(x.status, FV.__('The server does not answer. Check the connection and try again.'));
            var got = JSON.parse(x.responseText);
            for (var i = got.from; i <= got.to; i++) pool.push(i);
        } else if (pool.length < 4 && !pool.asking) {
            pool.asking = true;
            call('POST', 'data/ids', { t: t, n: 20 }).then(function (got) {
                for (var i = got.from; i <= got.to; i++) pool.push(i);
            }).catch(function () { /* asked again when needed */ }).then(function () { pool.asking = false; });
        }
        return pool.shift();
    }

    /* ------------------------------------------------------------------ */
    /* The data in memory                                                  */
    /* ------------------------------------------------------------------ */

    /** The tables of the browser from a snapshot of the server. */
    function install(snap) {
        var keep = DB.data || {};
        var d = { version: 2, tables: {}, seq: {}, cache: keep.cache || {} };
        TABLES.forEach(function (t) { d.tables[t] = (snap.tables && snap.tables[t]) || []; d.seq[t] = 0; });
        LOCAL.forEach(function (t) { d.tables[t] = (keep.tables && keep.tables[t]) || []; d.seq[t] = (keep.seq && keep.seq[t]) || 0; });
        DB.data = d;
        rev = snap.rev || 0;
        base = {};
        TABLES.forEach(function (t) {
            var m = base[t] = {};
            d.tables[t].forEach(function (row) { m[pk(t, row)] = JSON.stringify(row); });
        });
    }

    /** What changed since the server's copy: the operations of one action. */
    function diff() {
        var ops = [];
        TABLES.forEach(function (t) {
            var was = base[t] || (base[t] = {}), seen = {};
            DB.table(t).forEach(function (row) {
                var k = pk(t, row);
                seen[k] = true;
                if (!(k in was)) { ops.push({ op: 'insert', t: t, row: JSON.parse(JSON.stringify(row)) }); return; }
                if (APPEND.indexOf(t) >= 0) return;
                var now = JSON.stringify(row);
                if (now === was[k]) return;
                var old = JSON.parse(was[k]), set = {}, unset = [];
                Object.keys(row).forEach(function (f) { if (JSON.stringify(row[f]) !== JSON.stringify(old[f])) set[f] = row[f] === undefined ? null : row[f]; });
                Object.keys(old).forEach(function (f) { if (!(f in row)) unset.push(f); });
                ops.push({ op: 'update', t: t, pk: k, set: JSON.parse(JSON.stringify(set)), unset: unset });
            });
            if (APPEND.indexOf(t) < 0) Object.keys(was).forEach(function (k) { if (!seen[k]) ops.push({ op: 'delete', t: t, pk: k }); });
        });
        return ops;
    }

    /** The answer of the server: the rows as it wrote them (the server fills some fields). */
    function accept(rows) {
        (rows || []).forEach(function (w) {
            var list = DB.table(w.t), k = String(w.pk);
            var i = list.findIndex(function (r) { return pk(w.t, r) === k; });
            if (!w.row) { if (i >= 0) list.splice(i, 1); delete base[w.t][k]; return; }
            if (i >= 0) Object.keys(w.row).forEach(function (f) { list[i][f] = w.row[f]; });
            base[w.t][k] = JSON.stringify(i >= 0 ? list[i] : w.row);
        });
    }

    /** The changes of this browser to the server, one action after the other. */
    function flush() {
        if (!on || !loaded) return Promise.resolve();
        if (pending) return pending;
        var step = pending = queue.then(function () {
            pending = null;
            var ops = diff();
            if (!ops.length) return;
            // Taken as the server's at once: the next action is compared with this one.
            ops.forEach(function (o) {
                if (o.op === 'delete') delete base[o.t][o.pk];
                else {
                    var k = o.op === 'insert' ? pk(o.t, o.row) : o.pk;
                    var row = DB.table(o.t).filter(function (r) { return pk(o.t, r) === k; })[0];
                    base[o.t][k] = JSON.stringify(row);
                }
            });
            return call('POST', 'data/commit', { ops: ops }).then(function (res) {
                accept(res.rows);
                rev = Math.max(rev, res.rev || 0);
            }, function (err) {
                failed = err;
                // The server said no: its data again, as it is.
                return reload().then(function () { throw err; }, function () { throw err; });
            });
        });
        queue = step.catch(function () { /* the next action goes on */ });
        return step;
    }

    function reload() {
        return call('GET', 'data').then(function (snap) {
            install(snap);
            if (FV.Account) FV.Account.mirror([FV.Account.me()].filter(Boolean));
            return FV.Account ? FV.Account.syncUsers() : null;
        });
    }

    /** The work of the others since the last look. */
    function pull() {
        if (!on || !loaded || loaded.anonymous || pending || !FV.Auth.check()) return Promise.resolve();
        return queue = queue.then(function () {
            return call('GET', 'data/changes?since=' + rev, undefined, true).then(function (res) {
                (res.rows || []).forEach(function (w) {
                    var list = DB.table(w.t), k = String(w.pk);
                    var i = list.findIndex(function (r) { return pk(w.t, r) === k; });
                    if (!w.row) { if (i >= 0) list.splice(i, 1); delete base[w.t][k]; return; }
                    if (i >= 0) list[i] = w.row; else list.push(w.row);
                    base[w.t][k] = JSON.stringify(w.row);
                });
                rev = Math.max(rev, res.rev || 0);
                if (res.more) return pull();
            }).catch(function () { /* next time */ });
        });
    }

    /* ------------------------------------------------------------------ */
    /* The data of the browser before the server: sent once                */
    /* ------------------------------------------------------------------ */

    function localCopy() {
        var raw = null;
        try { raw = localStorage.getItem(KEY); } catch (e) { /* no storage */ }
        if (raw) { try { return JSON.parse(raw); } catch (e) { /* broken */ } }
        // Nothing here: a fresh copy (the regions and districts of the directory).
        var keep = DB.data, save = DB.save;
        DB.save = function () {};
        try { DB.reset(); return DB.data; } finally { DB.data = keep; DB.save = save; }
    }

    function importLocal() {
        var copy = localCopy(), tables = {};
        TABLES.forEach(function (t) { tables[t] = (copy.tables && copy.tables[t]) || []; });
        return call('POST', 'data/import', { tables: tables, seq: copy.seq || {} }).then(function () {
            try { localStorage.setItem('fairvalue-files-to-send', '1'); } catch (e) { /* storage */ }
            // Kept under another name until someone removes it (System page): nothing is lost.
            try {
                var raw = localStorage.getItem(KEY);
                if (raw) { localStorage.setItem(KEY + '-sent-to-server', raw); localStorage.removeItem(KEY); }
            } catch (e) { /* storage */ }
        });
    }

    /* ------------------------------------------------------------------ */

    var S = FV.Sync = {
        enabled: function () { return on; },

        /** Before the first page: the data of the signed-in person, or the few settings of the sign-in page. */
        load: function () {
            if (!FV.Account || !FV.Account.enabled()) return Promise.resolve();
            on = true;
            var me = FV.Account.me();
            // The password the administrator gave is changed first: no data before that.
            if (me && me.must_change_password) { loaded = { tables: {}, rev: 0, anonymous: true }; return Promise.resolve(); }
            var ask = me ? call('GET', 'data').then(function (snap) {
                if (snap.empty && me.role === 'admin' && !me.organization_id) return importLocal().then(function () { return call('GET', 'data'); });
                return snap;
            }) : call('GET', 'data/public').then(function (p) { return { tables: { settings: p.settings || [] }, rev: 0, anonymous: true }; });
            return ask.then(function (snap) { loaded = snap; if (!snap.anonymous) setTimeout(sendOldFiles, 1500); }, function (err) {
                console.error(err);
                loaded = { tables: {}, rev: 0, anonymous: true };
            });
        },

        /** After signing in: this person's data. */
        afterLogin: function () {
            if (!on) return Promise.resolve();
            var me = FV.Account.me();
            if (me.must_change_password) { loaded = { tables: {}, rev: 0, anonymous: true }; install(loaded); return Promise.resolve(); }
            return call('GET', 'data').then(function (snap) {
                if (snap.empty && me.role === 'admin' && !me.organization_id) return importLocal().then(function () { return call('GET', 'data'); });
                return snap;
            }).then(function (snap) { loaded = snap; install(snap); setTimeout(sendOldFiles, 1500); });
        },

        /** Signed out: nothing of the data stays in the page. */
        clear: function () {
            if (!on) return;
            pools = {};
            loaded = { tables: {}, rev: 0, anonymous: true };
            install({ tables: { settings: (DB.table('settings') || []).filter(function (s) { return ['name', 'phone', 'admin_theme', 'admin_color'].indexOf(s.key) >= 0; }) }, rev: 0 });
            DB.data.tables.users = [];
        },

        /** After an action: its changes are on the server (or the action is undone). */
        settle: function (result) {
            if (!on) return Promise.resolve(result);
            failed = null;
            return flush().then(function () { return result; }, function (err) {
                if (err && err.status === 401) return FV.redirect(FV.route('login'));
                return FV.back().with('error', err && err.message ? err.message : FV.__('Server Error'));
            });
        },
        flush: flush,
        pull: pull
    };

    /* ------------------------------------------------------------------ */
    /* FV.DB on the server                                                  */
    /* ------------------------------------------------------------------ */

    var localLoad = DB.load, localSave = DB.save, localNext = DB.nextId;
    DB.load = function () {
        if (!on) return localLoad();
        install(loaded || { tables: {}, rev: 0 });
    };
    DB.save = function () {
        if (!on) return localSave();
        if (!loaded || loaded.anonymous || !FV.Auth.check()) return;
        setTimeout(function () { flush().catch(function (err) { console.warn(err); if (FV.Monitor) FV.Monitor.recordError(err); }); }, 0);
    };
    DB.nextId = function (t) {
        // Signed out (a sign-in attempt logged here): nothing goes to the server, any number will do.
        if (!on || LOCAL.indexOf(t) >= 0 || !loaded || loaded.anonymous || !FV.Auth.check()) return localNext(t);
        return take(t);
    };
    DB.size = (function (size) {
        return function () { return on ? JSON.stringify(DB.data || {}).length * 2 : size(); };
    })(DB.size);

    /* ------------------------------------------------------------------ */
    /* FV.Files on the server: the files are uploaded and fetched there     */
    /* ------------------------------------------------------------------ */

    var Files = FV.Files, local = { put: Files.put, get: Files.get, remove: Files.remove };
    var fileUrl = function (key) { return 'api/files?key=' + encodeURIComponent(key); };

    Files.put = function (key, blob) {
        if (!on) return local.put(key, blob);
        // The row of the file goes first: the server lets a file in only for a row it has.
        return flush().then(function () {
            return fetch(fileUrl(key), {
                method: 'PUT', credentials: 'same-origin', cache: 'no-store', body: blob,
                headers: { 'X-FV-Request': '1', 'Content-Type': (blob && blob.type) || 'application/octet-stream' }
            });
        }).then(function (r) {
            return r.json().catch(function () { return {}; }).then(function (data) {
                if (!r.ok) throw problem(r.status, FV.__(data.message || 'Server Error'));
                if (Files.urls[key]) { URL.revokeObjectURL(Files.urls[key]); delete Files.urls[key]; }
                return data;
            });
        });
    };
    Files.get = function (key) {
        if (!on) return local.get(key);
        return fetch(fileUrl(key), { credentials: 'same-origin', cache: 'no-store' }).then(function (r) {
            if (!r.ok) return null;
            var type = r.headers.get('X-FV-Mime') || r.headers.get('Content-Type') || '';
            return r.arrayBuffer().then(function (buf) { return new Blob([buf], { type: type }); });
        }, function () { return null; });
    };
    Files.remove = function (key) {
        if (!on) return local.remove(key);
        if (Files.urls[key]) { URL.revokeObjectURL(Files.urls[key]); delete Files.urls[key]; }
        // Removed with its row already (the server removes the file then): nothing more to do.
        return flush().catch(function () {}).then(function () {
            return fetch(fileUrl(key), { method: 'DELETE', credentials: 'same-origin', headers: { 'X-FV-Request': '1' } });
        }).then(function () {}, function () {});
    };

    /**
     * The files of this browser from before the server (IndexedDB), sent once
     * after its data was moved: each one is removed here only when the server
     * has the same bytes. Only in the browser whose data went to the server
     * (another browser's old files could carry the same numbers).
     */
    var SEND = 'fairvalue-files-to-send';
    function sha256(blob) {
        return blob.arrayBuffer().then(function (buf) { return crypto.subtle.digest('SHA-256', buf); }).then(function (h) {
            return Array.from(new Uint8Array(h)).map(function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
        });
    }
    function sendOldFiles() {
        try { if (localStorage.getItem(SEND) !== '1') return Promise.resolve(); } catch (e) { return Promise.resolve(); }
        if (!window.indexedDB || !window.crypto || !crypto.subtle) return Promise.resolve();
        return new Promise(function (resolve) {
            var req = indexedDB.open('fairvalue-files', 1);
            req.onupgradeneeded = function () { req.result.createObjectStore('files'); };
            req.onerror = function () { resolve(null); };
            req.onsuccess = function () { resolve(req.result); };
        }).then(function (idb) {
            if (!idb) return;
            var keys = function () {
                return new Promise(function (res) { var r = idb.transaction('files').objectStore('files').getAllKeys(); r.onsuccess = function () { res(r.result || []); }; r.onerror = function () { res([]); }; });
            };
            var one = function (key) {
                return new Promise(function (res) { var r = idb.transaction('files').objectStore('files').get(key); r.onsuccess = function () { res(r.result || null); }; r.onerror = function () { res(null); }; });
            };
            var drop = function (key) {
                return new Promise(function (res) { var tx = idb.transaction('files', 'readwrite'); tx.objectStore('files').delete(key); tx.oncomplete = res; tx.onerror = res; });
            };
            return keys().then(function (list) {
                var left = 0;
                return list.reduce(function (chain, key) {
                    return chain.then(function () {
                        return one(key).then(function (blob) {
                            if (!blob) return drop(key);
                            return Promise.all([Files.put(String(key), blob), sha256(blob)]).then(function (both) {
                                if (both[0] && both[0].sha256 === both[1]) return drop(key);
                                left++;
                            }, function (err) { left++; console.warn('file not sent', key, err && err.message); });
                        });
                    });
                }, Promise.resolve()).then(function () {
                    if (!left) try { localStorage.removeItem(SEND); } catch (e) { /* */ }
                    if (list.length) console.info('Files sent to the server: ' + (list.length - left) + ' of ' + list.length);
                });
            });
        }).catch(function (err) { console.warn(err); });
    }
    S.sendOldFiles = sendOldFiles;

    setInterval(pull, 20000);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') pull(); });
})();
