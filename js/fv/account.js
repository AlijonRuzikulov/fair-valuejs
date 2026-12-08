/*
 * Signing in through the server (server/index.js), when the site runs on it.
 *
 * The server decides who is signed in: the password is checked there
 * (scrypt), the session is a cookie the page cannot read, password guessing
 * is limited and every sign-in is logged. The employees are kept there; the
 * table "users" of this browser is only a copy of them, without passwords.
 *
 * Without the server (a copy on Cloudflare or opened from files) nothing
 * here is on: FV.Account.enabled is false and the site works as before.
 */
(function () {
    'use strict';

    var FV = window.FV;
    var me = null, enabled = false;

    function ServerProblem(status, message) { this.name = 'ServerProblem'; this.status = status; this.message = message; }
    ServerProblem.prototype = Object.create(Error.prototype);

    /** The fields of an employee this browser keeps (no password). */
    var FIELDS = ['name', 'email', 'phone', 'role', 'position', 'organization_id', 'is_active', 'access_until',
        'certificate_number', 'certificate_date', 'certificate_issuer', 'last_login_at', 'created_at', 'updated_at'];

    var A = FV.Account = {
        /** Is the site on its own server? Asked once, before the first page. */
        load: function () {
            var timer = new Promise(function (resolve) { setTimeout(resolve, 3000); });
            var ask = fetch('api/auth/me', { cache: 'no-store', credentials: 'same-origin' }).then(function (r) {
                if (!r.ok || !/json/.test(r.headers.get('Content-Type') || '')) return;
                return r.json().then(function (data) {
                    if (!data || data.server !== 'fairvalue') return;
                    enabled = true;
                    me = data.user || null;
                });
            }).catch(function () { /* no server: the site works by itself */ });
            return Promise.race([ask, timer]);
        },
        enabled: function () { return enabled; },
        me: function () { return me; },
        mustChangePassword: function () { return enabled && !!(me && me.must_change_password); },

        /** A call to the server. A rejected form comes back as a ValidationError (the messages under the fields). */
        request: function (method, path, body) {
            var init = { method: method, credentials: 'same-origin', cache: 'no-store', headers: { 'X-FV-Request': '1' } };
            if (body !== undefined) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(body); }
            return fetch('api/' + path, init).then(function (r) {
                return r.json().catch(function () { return {}; }).then(function (data) {
                    if (r.ok) return data;
                    if (r.status === 401 && path !== 'auth/login') { A.signedOutElsewhere(); throw new ServerProblem(401, FV.__('Your session has ended. Sign in again.')); }
                    if ((r.status === 422 || r.status === 429) && data.errors) {
                        var errors = {}, wait = Number(r.headers.get('Retry-After')) || 0;
                        Object.keys(data.errors).forEach(function (k) {
                            errors[k] = [].concat(data.errors[k]).map(function (m) { return FV.__(String(m), { seconds: wait, minutes: Math.ceil(wait / 60) }); });
                        });
                        throw new FV.ValidationError(errors);
                    }
                    throw new ServerProblem(r.status, FV.__(data.message || 'Server Error'));
                });
            }, function () { throw new ServerProblem(0, FV.__('The server does not answer. Check the connection and try again.')); });
        },

        /** The server's employees into this browser: the same numbers, no passwords. */
        mirror: function (list) {
            if (!FV.DB.data) return;
            var table = FV.DB.table('users'), changed = false;
            [].concat(list || []).forEach(function (s) {
                if (!s || !s.id) return;
                // The same e-mail under another number here: that old copy steps aside.
                table.forEach(function (row) {
                    if (row.id !== s.id && String(row.email).toLowerCase() === String(s.email).toLowerCase()) {
                        row.email = row.email + '#' + row.id; row.is_active = false; changed = true;
                    }
                });
                var row = FV.DB.find('users', s.id);
                if (!row) { row = { id: s.id, email_verified_at: null, remember_token: null }; table.push(row); }
                FIELDS.forEach(function (k) { if (s[k] !== undefined) row[k] = s[k]; });
                row.password = null;
                changed = true;
            });
            if (!changed) return;
            FV.DB.data.seq.users = Math.max(FV.DB.data.seq.users || 0, table.reduce(function (m, r) { return Math.max(m, r.id); }, 0));
            FV.DB.save();
        },

        /** All the employees, from the server. An administrator first sends the ones only this browser knew. */
        syncUsers: function () {
            if (!enabled || !me) return Promise.resolve();
            var send = Promise.resolve();
            if (me.role === 'admin' && FV.DB.data) {
                send = A.request('GET', 'users').then(function (data) {
                    var known = {}, emails = {};
                    (data.users || []).forEach(function (u) { known[u.id] = true; emails[String(u.email).toLowerCase()] = true; });
                    var only = FV.DB.all('users').filter(function (u) { return !known[u.id] && !emails[String(u.email).toLowerCase()] && !/#\d+$/.test(u.email); });
                    if (!only.length) return data;
                    return A.request('POST', 'users/import', { users: only.map(function (u) {
                        var o = { id: u.id };
                        FIELDS.forEach(function (k) { o[k] = u[k] === undefined ? null : u[k]; });
                        return o;
                    }) });
                });
            } else {
                send = A.request('GET', 'users');
            }
            return send.then(function (data) { if (data && data.users) A.mirror(data.users); }).catch(function (err) { console.warn('users', err); });
        },

        /** POST /api/auth/login: the person of the server signed in here too. */
        login: function (email, password) {
            return A.request('POST', 'auth/login', { email: email, password: password }).then(function (data) {
                me = data.user;
                return FV.Sync ? FV.Sync.afterLogin() : null;
            }).then(function () {
                A.mirror([me]);
                FV.Auth.signIn(FV.DB.find('users', me.id), false);
                FV.Session.put('initial_password', !!me.must_change_password);
                return A.syncUsers().then(function () { return FV.DB.find('users', me.id); });
            });
        },

        logout: function () {
            me = null;
            return A.request('POST', 'auth/logout', {}).catch(function () { /* signed out here anyway */ }).then(function () {
                if (FV.Sync) FV.Sync.clear();
            });
        },

        /** The session ended on the server (expired, password changed elsewhere, deactivated): here too. */
        signedOutElsewhere: function () {
            me = null;
            if (!FV.Auth.check()) return;
            FV.Auth.logout();
            if (FV.Sync) FV.Sync.clear();
            FV.flash('errors', { email: [FV.__('Your session has ended. Sign in again.')] });
            FV.go(FV.route('login'), true);
        },

        /** After one's own profile was saved on the server. */
        update: function (user) {
            var wasLocked = !!(me && me.must_change_password);
            me = Object.assign({}, me || {}, user);
            A.mirror([user]);
            if (!user.must_change_password) FV.Session.forget('initial_password');
            // The own password is set: now the data comes.
            if (wasLocked && !me.must_change_password && FV.Sync && FV.Sync.enabled()) {
                return FV.Sync.afterLogin().then(function () { A.mirror([me]); return A.syncUsers(); });
            }
            return Promise.resolve();
        }
    };

    // Before the first page: this browser follows the server's session.
    FV.boot.push(function () {
        if (!enabled) return;
        var local = FV.Auth.user();
        if (!me) {
            if (local) FV.Auth.logout();
            return;
        }
        if (!local || local.id !== me.id) {
            if (local) FV.Auth.logout();
            A.mirror([me]);
            FV.Auth.signIn(FV.DB.find('users', me.id), false);
        } else {
            A.mirror([me]);
        }
        FV.Session.put('initial_password', !!me.must_change_password);
        A.syncUsers();
    });

    // Every minute, and when the tab comes back: is the session still alive on the server?
    // The pages are drawn here without the server, so this also tells it that the person
    // works (clicked, typed) since the last minute; without that the session ends after
    // FV_SESSION_IDLE_MINUTES of nothing done, even with the tab left open.
    var active = false;
    ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(function (ev) {
        document.addEventListener(ev, function () { active = true; }, { capture: true, passive: true });
    });
    function check() {
        if (!enabled || !FV.Auth.check()) return;
        var headers = active ? {} : { 'X-FV-Background': '1' };
        active = false;
        fetch('api/auth/me', { cache: 'no-store', credentials: 'same-origin', headers: headers }).then(function (r) { return r.ok ? r.json() : null; }).then(function (data) {
            if (data && data.server === 'fairvalue' && !data.user) A.signedOutElsewhere();
            else if (data && data.user) me = data.user;
        }).catch(function () { /* offline for a moment */ });
    }
    setInterval(check, 60000);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') check(); });
})();
