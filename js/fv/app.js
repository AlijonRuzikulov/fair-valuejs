/*
 * The runtime that stands in for Laravel: the signed-in user and the gates,
 * the session (flash messages, old input, validation errors), the router of
 * hash URLs that mirror the original ones, forms sent to "controllers",
 * fetch() calls answered locally, and the drawing of the pages.
 */
(function () {
    'use strict';

    var FV = window.FV;

    /* ------------------------------------------------------------------ */
    /* Session                                                             */
    /* ------------------------------------------------------------------ */

    var SKEY = 'fairvalue-session';
    function readSession() {
        try { return JSON.parse(sessionStorage.getItem(SKEY) || localStorage.getItem(SKEY) || '{}') || {}; } catch (e) { return {}; }
    }
    var session = readSession();
    function writeSession() {
        try {
            sessionStorage.setItem(SKEY, JSON.stringify(session));
            if (session.remember) localStorage.setItem(SKEY, JSON.stringify(session)); else localStorage.removeItem(SKEY);
        } catch (e) { /* storage unavailable */ }
    }

    FV.Session = {
        get: function (k, d) { return session[k] === undefined ? (d === undefined ? null : d) : session[k]; },
        put: function (k, v) { session[k] = v; writeSession(); },
        forget: function (k) { delete session[k]; writeSession(); },
        flush: function () { session = {}; writeSession(); }
    };

    /* ------------------------------------------------------------------ */
    /* Auth and gates                                                      */
    /* ------------------------------------------------------------------ */

    FV.Auth = {
        user: function () {
            var id = session.user_id;
            if (!id || !FV.DB.data) return null;
            var u = FV.DB.find('users', id);
            return u && u.is_active !== false ? u : null;
        },
        id: function () { var u = FV.Auth.user(); return u ? u.id : null; },
        check: function () { return !!FV.Auth.user(); },
        attempt: function (email, password, remember) {
            var u = FV.DB.all('users').filter(function (x) { return String(x.email).toLowerCase() === email; })[0];
            if (!u || u.is_active === false || !FV.Auth.checkPassword(password, u.password)) return false;
            return FV.Auth.signIn(u, remember);
        },
        /** The person signed in (the password already checked: here, or by the server). */
        signIn: function (u, remember) {
            if (!u) return false;
            // session()->regenerate(): a new id for the signed-in session.
            session = { user_id: u.id, remember: !!remember, sid: newSessionId(), pw: u.password };
            writeSession();
            saveSessionRow(u.id);
            return u;
        },
        checkPassword: function (plain, hash) { return !!hash && FV.hashPassword(plain) === hash; },
        logout: function () {
            dropSessionRow(session.sid);
            FV.Session.flush();
            try { localStorage.removeItem(SKEY); } catch (e) { /* */ }
        },
        /** session()->getId() */
        sessionId: function () { return session.sid || null; },
        /**
         * The session of each request (SESSION_DRIVER=database): a row that an administrator can end,
         * that expires after SESSION_LIFETIME minutes, and EnsureUserIsActive for a deactivated account.
         */
        touch: function () {
            if (!session.user_id || !FV.DB.data) return;
            var now = Math.floor(Date.now() / 1000);
            var row = session.sid ? sessionRow(session.sid) : null;
            if (session.sid && (!row || row.last_activity < now - LIFETIME * 60)) {
                // Ended on another device or expired: the request has a fresh, signed-out session.
                var remember = session.remember, uid = session.user_id;
                dropSessionRow(session.sid);
                session = {};
                writeSession();
                try { localStorage.removeItem(SKEY); } catch (e) { /* */ }
                // The "remember me" cookie signs the employee in again (SessionGuard::user() via the recaller).
                var again = remember ? FV.DB.find('users', uid) : null;
                if (again && again.is_active !== false) {
                    session = { user_id: uid, remember: true, sid: newSessionId(), pw: again.password };
                    writeSession();
                    saveSessionRow(uid);
                    FV.Activity.record('login', 'users', again, { remember: true }, again.name, again);
                }
                return;
            }
            var u = FV.DB.find('users', session.user_id);
            // auth.session: the password was changed elsewhere, so this device is signed out.
            if (u && session.pw && u.password !== session.pw) {
                FV.Activity.record('session_ended', 'users', u, { reason: 'password_changed' }, u.name, u);
                dropSessionRow(session.sid);
                session = {};
                writeSession();
                try { localStorage.removeItem(SKEY); } catch (e) { /* */ }
                return;
            }
            if (u && u.is_active === false) {
                FV.Activity.record('session_ended', 'users', u, { reason: 'deactivated' }, u.name, u);
                dropSessionRow(session.sid);
                session = {};
                writeSession();
                try { localStorage.removeItem(SKEY); } catch (e) { /* */ }
                flashNext.errors = { email: [FV.__('Your account has been deactivated.')] };
                return;
            }
            if (!session.sid) { session.sid = newSessionId(); writeSession(); }
            if (u && !session.pw) { session.pw = u.password; writeSession(); }
            // The session is written when the request is over: the page still shows the previous action.
            if (!row || now - row.last_activity >= 5) { var uid2 = session.user_id; setTimeout(function () { if (session.user_id === uid2) saveSessionRow(uid2); }, 0); }
        },
        /** AuthenticateSession::storePasswordHashInSession() after the response: a password changed on this device keeps it signed in. */
        storePasswordHash: function () {
            if (!session.user_id || !FV.DB.data) return;
            var u = FV.DB.find('users', session.user_id);
            if (u && session.pw !== u.password) { session.pw = u.password; writeSession(); }
        }
    };

    var LIFETIME = 120;
    /** Str::random(40) */
    function newSessionId() {
        var chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789', out = '';
        var bytes = new Uint32Array(40);
        (window.crypto || window.msCrypto).getRandomValues(bytes);
        for (var i = 0; i < 40; i++) out += chars.charAt(bytes[i] % 62);
        return out;
    }
    function sessionRow(id) { return FV.DB.data ? FV.DB.table('sessions').filter(function (r) { return r.id === id; })[0] || null : null; }
    function saveSessionRow(userId) {
        if (!session.sid || !FV.DB.data) return;
        var row = sessionRow(session.sid);
        if (!row) { row = { id: session.sid }; FV.DB.table('sessions').push(row); }
        row.user_id = userId;
        row.ip_address = '127.0.0.1';
        row.user_agent = navigator.userAgent;
        row.payload = '';
        row.last_activity = Math.floor(Date.now() / 1000);
        FV.DB.save();
    }
    function dropSessionRow(id) {
        if (!id || !FV.DB.data) return;
        var rows = FV.DB.table('sessions'), row = sessionRow(id);
        if (row) { rows.splice(rows.indexOf(row), 1); FV.DB.save(); }
    }

    var GATES = {
        admin: function (u) { return FV.User.isMainAdmin(u); },
        'main-workspace': function (u) { return !u.organization_id; },
        'delete-records': function (u) { return u.role !== 'operator'; },
        'manage-catalogs': function (u) { return u.role !== 'operator' && !u.organization_id; },
        'finalize-valuations': function (u) { return u.role !== 'operator'; },
        'approve-valuations': function (u) { return u.role === 'admin'; },
        'edit-valuation': function (u, item) { return !item || item.status !== 'completed' || u.role !== 'operator'; }
    };
    /** Gate::allows() / @can */
    FV.can = function (ability, item) {
        var u = FV.Auth.user();
        if (!u || !GATES[ability]) return false;
        // After the day written on the account nothing can be changed (Access).
        if (ability !== 'admin' && ability !== 'main-workspace' && !FV.Access.allowsChanges()) return false;
        return GATES[ability](u, item);
    };

    /** App\Support\Access: the day the access of an employee of an organisation ends. */
    FV.Access = {
        until: function (u) {
            u = u === undefined ? FV.Auth.user() : u;
            if (!u || FV.User.isMainAdmin(u) || !u.access_until) return null;
            var d = FV.date.parse(u.access_until);
            d.setHours(23, 59, 59, 0);
            return d;
        },
        ended: function (u) { var d = FV.Access.until(u); return !!d && d < FV.date.clock(); },
        allowsChanges: function (u) { return !FV.Access.ended(u); },
        daysLeft: function (u) {
            var d = FV.Access.until(u);
            if (!d) return null;
            var a = FV.date.today(), b = new Date(d.getFullYear(), d.getMonth(), d.getDate());
            return Math.max(0, Math.round((b - a) / 86400000));
        },
        endsSoon: function (u) { var n = FV.Access.daysLeft(u); return !FV.Access.ended(u) && n !== null && n <= 30; },
        lockedMessage: function (u) { return FV.__('Your access ended on :date: the system is open for viewing only.', { date: FV.Format.date(FV.Access.until(u)) }); }
    };

    /* ------------------------------------------------------------------ */
    /* Flash data, old input, errors                                       */
    /* ------------------------------------------------------------------ */

    var flashNext = {};
    FV.current = { flash: {}, errors: {}, old: null };

    /** session('status') */
    FV.session = function (key) { return FV.current.flash[key] === undefined ? null : FV.current.flash[key]; };
    FV.flash = function (key, value) { flashNext[key] = value; };

    function dig(obj, key) {
        if (!obj) return undefined;
        var parts = String(key).split('.');
        for (var i = 0; i < parts.length; i++) {
            if (obj === null || obj === undefined || typeof obj !== 'object') return undefined;
            obj = obj[parts[i]];
        }
        return obj;
    }
    FV.dig = dig;

    /** old('name', default) */
    /** session()->hasOldInput() */
    FV.hasOldInput = function () { return !!FV.current.old && Object.keys(FV.current.old).length > 0; };
    FV.old = function (key, def) {
        if (FV.current.old) {
            var v = dig(FV.current.old, key);
            if (v !== undefined) return v;
        }
        return def === undefined ? null : def;
    };
    FV.hasOld = function () { return !!FV.current.old; };

    /** $errors */
    /** The keys of the errors a name stands for: itself, or with "*" any one part ('documents.photo.*' → documents.photo.0, …). */
    function errorKeys(k) {
        var errs = FV.current.errors;
        if (String(k).indexOf('*') < 0) return errs[k] && errs[k].length ? [k] : [];
        var re = new RegExp('^' + String(k).split('*').map(function (s) { return s.replace(/[.+?^${}()|[\]\\]/g, '\\$&'); }).join('[^.]+') + '$');
        return Object.keys(errs).filter(function (x) { return re.test(x) && errs[x].length; });
    }
    FV.errors = {
        has: function (k) { return errorKeys(k).length > 0; },
        first: function (k) {
            if (k === undefined) { var ks = Object.keys(FV.current.errors); return ks.length ? FV.current.errors[ks[0]][0] : null; }
            var found = errorKeys(k);
            return found.length ? FV.current.errors[found[0]][0] : null;
        },
        any: function () { return Object.keys(FV.current.errors).length > 0; },
        all: function () { var out = []; Object.keys(FV.current.errors).forEach(function (k) { out = out.concat(FV.current.errors[k]); }); return out; },
        /** $errors->has('a.*') */
        hasPrefix: function (p) { return Object.keys(FV.current.errors).some(function (k) { return k === p || k.indexOf(p + '.') === 0; }); }
    };
    /** @error('x')<p class="field-error">…</p>@enderror */
    FV.errorP = function (key) {
        return FV.errors.has(key) ? '<p class="field-error">' + FV.e(FV.errors.first(key)) + '</p>' : '';
    };

    /* ------------------------------------------------------------------ */
    /* Responses                                                           */
    /* ------------------------------------------------------------------ */

    function Redirect(url) { this.redirect = url; this.flash = {}; }
    Redirect.prototype.with = function (k, v) { if (typeof k === 'object') Object.assign(this.flash, k); else this.flash[k] = v; return this; };
    Redirect.prototype.withErrors = function (errors) {
        var e = this.flash.errors = this.flash.errors || {};
        Object.keys(errors).forEach(function (k) { e[k] = Array.isArray(errors[k]) ? errors[k] : [errors[k]]; });
        return this;
    };
    Redirect.prototype.withInput = function (input) { this.flash.old = input || flashable(FV._input); return this; };
    Redirect.prototype.withFragment = function (f) { this.fragment = f; return this; };

    FV.redirect = function (url) { return new Redirect(url); };
    /** redirect()->back() */
    var STAY = {};
    /** The answer of a download: no page of its own (streamDownload). */
    FV.stay = function () { return STAY; };
    FV.back = function () { return new Redirect(FV.request.full.split('#').slice(0, 2).join('#')); };
    FV.isRedirect = function (x) { return x instanceof Redirect; };

    /** A failed validation: back with the messages and the input (ValidationException). */
    // ValidationException::withMessages(): every message becomes a list of messages.
    function ValidationError(errors) {
        var out = {};
        Object.keys(errors || {}).forEach(function (k) { out[k] = Array.isArray(errors[k]) ? errors[k] : [errors[k]]; });
        this.errors = out;
    }
    FV.ValidationError = ValidationError;
    FV.fail = function (errors) { throw new ValidationError(errors); };

    /** abort(403) / abort(404) */
    function HttpError(status) { this.status = status; }
    FV.abort = function (status) { throw new HttpError(status); };
    FV.abortUnless = function (cond, status) { if (!cond) FV.abort(status || 403); };
    /** Gate::authorize() */
    FV.authorize = function (ability, item) { if (!FV.can(ability, item)) FV.abort(403); };
    /**
     * ThrottleRequests: every limit [key, max, seconds] is checked first, then each is hit; a count starts
     * again when its time is over. onBlocked runs before the 429 (a named limiter's response()).
     */
    FV.rateLimit = function (limits, onBlocked) {
        var c = FV.DB.data.cache = FV.DB.data.cache || {}, now = Date.now();
        Object.keys(c).forEach(function (k) { if (k.indexOf('throttle:') === 0 && c[k] && c[k].reset <= now) delete c[k]; });
        limits.forEach(function (l) {
            var h = c['throttle:' + l[0]];
            if (h && h.hits >= l[1]) { if (onBlocked) onBlocked(l); FV.DB.save(); FV.abort(429); }
        });
        limits.forEach(function (l) {
            var key = 'throttle:' + l[0];
            var h = c[key] || (c[key] = { hits: 0, reset: now + l[2] * 1000 });
            h.hits++;
        });
        FV.DB.save();
    };
    /** The throttle:max,minutes,name middleware: a count per employee (or address). */
    FV.throttle = function (name, max, minutes) {
        var u = FV.Auth.user();
        FV.rateLimit([[name + ':' + (u ? u.id : '127.0.0.1'), max, minutes * 60]]);
    };

    /* ------------------------------------------------------------------ */
    /* Validation (the rules the controllers use)                          */
    /* ------------------------------------------------------------------ */

    function vline(key) {
        var L = (window.FV_LANG || {})[FV.currentLocale()] || {};
        return dig(L.php && L.php.validation, key);
    }
    /** A line of lang/xx/validation.php with its replacements. */
    FV.validationMessage = function (rule, repl) { return FV.__(vline(rule) || ('validation.' + rule), repl || {}); };

    FV.attributeName = function (field, names) { return attrName(field, names); };
    function attrName(field, names) {
        if (names && names[field]) return names[field];
        field = String(field).replace(/\.\*/g, '');
        if (names && names[field]) return names[field];
        var a = vline('attributes.' + field);
        if (a) return a;
        return String(field).replace(/\.\d+(\.|$)/g, ' ').replace(/_/g, ' ').trim();
    }

    /**
     * FV.validate(input, {email: 'required|email', price: ['nullable', 'numeric', 'min:0']}, names, messages)
     * Returns the validated data, throws ValidationError otherwise.
     */
    FV.validate = function (input, rules, names, messages) {
        var errors = {}, out = {};
        Object.keys(rules).forEach(function (field) {
            var list = Array.isArray(rules[field]) ? rules[field] : String(rules[field]).split('|');
            var wild = field.indexOf('.*') >= 0;
            var keys = wild ? expandWild(input, field) : [field];
            keys.forEach(function (key) {
                var value = dig(input, key);
                var nullable = list.indexOf('nullable') >= 0;
                var type = list.indexOf('numeric') >= 0 || list.indexOf('integer') >= 0 ? 'numeric' : list.indexOf('array') >= 0 ? 'array' : list.indexOf('file') >= 0 || list.indexOf('image') >= 0 ? 'file' : 'string';
                var empty = value === undefined || value === null || value === '' || (Array.isArray(value) && !value.length);
                var sometimes = list.indexOf('sometimes') >= 0;
                if (sometimes && value === undefined) return;
                for (var i = 0; i < list.length; i++) {
                    var rule = list[i];
                    if (typeof rule === 'function') {
                        var msg = null;
                        rule(key, value, function (m) { msg = m === undefined ? message('exists') : m; }, input);
                        if (msg) { add(key, msg); break; }
                        continue;
                    }
                    var name = String(rule).split(':')[0], arg = String(rule).indexOf(':') >= 0 ? String(rule).slice(name.length + 1) : '';
                    var params = arg ? arg.split(',') : [];
                    if (name === 'required') { if (empty) { add(key, message('required')); break; } continue; }
                    if (name === 'required_if') { if (empty && String(dig(input, params[0])) === params[1]) { add(key, message('required_if', { other: attrName(params[0], names), value: params[1] })); break; } continue; }
                    if (name === 'required_with') { if (empty && FV.filled(dig(input, params[0]))) { add(key, message('required_with', { values: attrName(params[0], names) })); break; } continue; }
                    if (name === 'accepted') { if (['1', 'on', 'yes', 'true', true, 1].indexOf(value) < 0) { add(key, message('accepted')); break; } continue; }
                    if (empty) { if (nullable || true) continue; }
                    var bad = null;
                    switch (name) {
                        case 'string': if (typeof value !== 'string') bad = message('string'); break;
                        case 'email': if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value))) bad = message('email'); break;
                        case 'numeric': if (!FV.isNumeric(normNum(value))) bad = message('numeric'); break;
                        case 'integer': if (!/^-?\d+$/.test(String(normNum(value)))) bad = message('integer'); break;
                        case 'boolean': if (['0', '1', 0, 1, true, false].indexOf(value) < 0) bad = message('boolean'); break;
                        case 'array': if (!Array.isArray(value) && typeof value !== 'object') bad = message('array'); break;
                        case 'date': if (isNaN(FV.date.parse(value))) bad = message('date'); break;
                        case 'in': if (params.indexOf(String(value)) < 0) bad = message('in'); break;
                        case 'regex': if (!new RegExp(arg.replace(/^\/|\/[a-z]*$/g, ''), (arg.match(/\/([a-z]*)$/) || [])[1] || '').test(String(value))) bad = message('regex'); break;
                        case 'digits': if (!/^\d+$/.test(String(value)) || String(value).length !== +params[0]) bad = message('digits', { digits: params[0] }); break;
                        case 'size': if (sizeOf(value, type) !== +params[0]) bad = message('size.' + type, { size: params[0] }); break;
                        case 'min': if (sizeOf(value, type) < +params[0]) bad = message('min.' + type, { min: params[0] }); break;
                        case 'max': if (sizeOf(value, type) > +params[0]) bad = message('max.' + type, { max: params[0] }); break;
                        case 'between': if (sizeOf(value, type) < +params[0] || sizeOf(value, type) > +params[1]) bad = message('between.' + type, { min: params[0], max: params[1] }); break;
                        case 'gt': if (!(sizeOf(value, type) > +params[0])) bad = message('gt.' + type, { value: params[0] }); break;
                        case 'gte': if (!(sizeOf(value, type) >= +params[0])) bad = message('gte.' + type, { value: params[0] }); break;
                        case 'confirmed': if (value !== dig(input, key + '_confirmation')) bad = message('confirmed'); break;
                        case 'after_or_equal': if (FV.date.parse(value) < dateArg(params[0])) bad = message('after_or_equal', { date: params[0] }); break;
                        case 'before_or_equal': if (FV.date.parse(value) > dateArg(params[0])) bad = message('before_or_equal', { date: params[0] }); break;
                        case 'after': if (!(FV.date.parse(value) > dateArg(params[0]))) bad = message('after', { date: params[0] }); break;
                        case 'before': if (!(FV.date.parse(value) < dateArg(params[0]))) bad = message('before', { date: params[0] }); break;
                        case 'exists': if (!FV.DB.find(params[0], value)) bad = message('exists'); break;
                        case 'unique': (function () {
                            var t = params[0], col = params[1] || key, ignore = params[2];
                            var hit = FV.DB.all(t).some(function (r) { return String(r[col]).toLowerCase() === String(value).toLowerCase() && String(r.id) !== String(ignore); });
                            if (hit) bad = message('unique');
                        })(); break;
                        case 'file': if (!(value instanceof File)) bad = message('file'); break;
                        case 'mimes': (function () {
                            if (!(value instanceof File)) { bad = message('mimes', { values: params.join(', ') }); return; }
                            var allowed = params.slice();
                            if (allowed.indexOf('jpg') >= 0 || allowed.indexOf('jpeg') >= 0) allowed.push('jpg', 'jpeg');
                            if (allowed.indexOf(value._guessed) < 0) bad = message('mimes', { values: params.join(', ') });
                        })(); break;
                        case 'image': if (!(value instanceof File) || ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'svg', 'webp'].indexOf(value._guessed) < 0) bad = message('image'); break;
                        case 'nullable': case 'sometimes': case 'present': case 'filled': case 'distinct': break;
                    }
                    if (bad) { add(key, bad); break; }
                }
                if (value !== undefined) setDeep(out, key, value);
            });
            /** The other date of before/after: "today", "tomorrow", another field or a date. */
            function dateArg(arg) {
                if (arg === 'today') return FV.date.parse(FV.date.today());
                if (arg === 'tomorrow') return FV.date.addDays(FV.date.today(), 1);
                return FV.date.parse(dig(input, arg) || arg);
            }
            function message(rule, repl) {
                var custom = messages && (messages[field + '.' + rule.split('.')[0]] || messages[rule.split('.')[0]]);
                var line = custom || vline(rule) || ('validation.' + rule);
                return FV.__(line, Object.assign({ attribute: attrName(field, names) }, repl || {}));
            }
        });
        function add(k, m) { (errors[k] = errors[k] || []).push(m); }
        if (Object.keys(errors).length) throw new ValidationError(errors);
        return out;
    };
    function normNum(v) { return typeof v === 'string' ? v.replace(/[\s  ]/g, '').replace(',', '.') : v; }
    function sizeOf(v, type) {
        if (type === 'numeric') return Number(normNum(v));
        if (type === 'array') return Array.isArray(v) ? v.length : Object.keys(v || {}).length;
        if (type === 'file') return v && v.size ? v.size / 1024 : 0;
        return String(v).length;
    }
    function expandWild(input, field) {
        var at = field.indexOf('.*');
        if (at < 0) return [field];
        var head = field.slice(0, at), tail = field.slice(at + 2);
        var arr = dig(input, head);
        if (!arr || typeof arr !== 'object') return [];
        var out = [];
        Object.keys(arr).forEach(function (i) { out = out.concat(expandWild(input, head + '.' + i + tail)); });
        return out;
    }
    function setDeep(obj, key, value) {
        var parts = key.split('.');
        for (var i = 0; i < parts.length - 1; i++) { obj = obj[parts[i]] = obj[parts[i]] || (/^\d+$/.test(parts[i + 1]) ? [] : {}); }
        obj[parts[parts.length - 1]] = value;
    }

    /* ------------------------------------------------------------------ */
    /* Form input as Laravel reads it                                      */
    /* ------------------------------------------------------------------ */

    /** "persons[0][role]" → ['persons', '0', 'role'] */
    function nameParts(name) {
        var m = name.match(/^([^\[]+)(.*)$/);
        if (!m) return [name];
        var parts = [m[1]];
        m[2].replace(/\[([^\]]*)\]/g, function (x, p) { parts.push(p); });
        return parts;
    }
    function assign(obj, parts, value) {
        for (var i = 0; i < parts.length; i++) {
            var p = parts[i], last = i === parts.length - 1;
            if (p === '') {
                // name[] → push
                if (!Array.isArray(obj)) return;
                if (last) { obj.push(value); return; }
                var o = {}; obj.push(o); obj = o; continue;
            }
            if (last) { obj[p] = value; return; }
            if (obj[p] === undefined || typeof obj[p] !== 'object') obj[p] = parts[i + 1] === '' ? [] : {};
            obj = obj[p];
        }
    }
    /** The form's fields (and the button that sent it) as one object; files as File objects. */
    FV.formInput = function (form, submitter) {
        var input = {};
        var fd;
        try { fd = new FormData(form, submitter || undefined); } catch (e) {
            fd = new FormData(form);
            if (submitter && submitter.name) fd.append(submitter.name, submitter.value);
        }
        fd.forEach(function (value, name) {
            if (value instanceof File && !value.name && !value.size) return; // an empty file box
            assign(input, nameParts(name), value);
        });
        return input;
    };
    /** request()->boolean() */
    FV.bool = function (v) { return v === true || v === 1 || ['1', 'on', 'yes', 'true'].indexOf(String(v)) >= 0; };
    /** Money boxes: "1 250 000,50" → 1250000.5 (the original's NormalizesMoney). */
    FV.money = function (v) {
        if (v === null || v === undefined || String(v).trim() === '') return null;
        var n = FV.parseNumber(v);
        return n === null || isNaN(n) ? null : n;
    };

    /* ------------------------------------------------------------------ */
    /* Routes                                                              */
    /* ------------------------------------------------------------------ */

    var routes = [];
    function compile(uri) {
        var keys = [];
        var re = '^' + uri.replace(/[.+^$()|[\]\\]/g, '\\$&').replace(/\/\{(\w+)(\?)?\}/g, function (m, k, opt) { keys.push(k); return opt ? '(?:/([^/]+))?' : '/([^/]+)'; }) + '/?$';
        return { re: new RegExp(re), keys: keys };
    }
    /** FV.on('GET', 'admin.clients.index', handler) — the URI comes from routes.js. */
    FV.on = function (methods, nameOrUri, handler, opts) {
        var uri = nameOrUri.charAt(0) === '/' ? nameOrUri : (window.FV_ROUTES || {})[nameOrUri];
        if (!uri) { console.warn('No URI for route', nameOrUri); return; }
        var c = compile(uri);
        String(methods).split('|').forEach(function (m) {
            routes.push({ method: m.toUpperCase(), uri: uri, re: c.re, keys: c.keys, handler: handler, opts: opts || {}, name: nameOrUri });
        });
    };
    function match(method, path) {
        for (var i = 0; i < routes.length; i++) {
            var r = routes[i];
            if (r.method !== method) continue;
            var m = r.re.exec(path);
            if (!m) continue;
            var params = {};
            r.keys.forEach(function (k, j) { params[k] = m[j + 1] === undefined ? null : decodeURIComponent(m[j + 1]); });
            return { route: r, params: params };
        }
        return null;
    }
    FV.routeIs = function (pattern) {
        var m = match('GET', FV.request.path);
        return !!m && new RegExp('^' + pattern.replace(/\./g, '\\.').replace(/\*/g, '.*') + '$').test(m.route.name);
    };

    /* ------------------------------------------------------------------ */
    /* Local answers to fetch()                                            */
    /* ------------------------------------------------------------------ */

    var apis = [];
    /** FV.api('/admin/districts', function (query, init) { return [...]; }) */
    FV.api = function (uri, handler) { var c = compile(uri); apis.push({ re: c.re, keys: c.keys, handler: handler }); };
    FV.fetch = function (url, init) {
        url = String(url);
        var path = url.indexOf('#/') >= 0 ? url.slice(url.indexOf('#/') + 1) : url.replace(/^https?:\/\/[^/]+/, '');
        var i = path.indexOf('?'), query = FV.parseQuery(i < 0 ? '' : path.slice(i + 1));
        path = i < 0 ? path : path.slice(0, i);
        for (var k = 0; k < apis.length; k++) {
            var m = apis[k].re.exec(path);
            if (!m) continue;
            var params = {};
            apis[k].keys.forEach(function (key, j) { params[key] = m[j + 1] ? decodeURIComponent(m[j + 1]) : null; });
            var sent = [];
            if (init && typeof FormData !== 'undefined' && init.body instanceof FormData) init.body.forEach(function (v) { if (v instanceof File) sent.push(v); });
            return Promise.all(sent.map(FV.sniffFile)).then(function () { return apis[k].handler(query, init || {}, params); }).then(function (data) {
                if (data instanceof Response) return data;
                var html = typeof data === 'string';
                return new Response(html ? data : JSON.stringify(data), { status: 200, headers: { 'Content-Type': html ? 'text/html' : 'application/json' } });
            }, function (err) {
                console.error(err);
                return new Response(JSON.stringify({ message: String(err && err.message || err) }), { status: err && err.status || 500, headers: { 'Content-Type': 'application/json' } });
            });
        }
        // A form sent with fetch() (a picture turned in the act window): its handler runs; a redirect is followed as a page would be.
        var verb = String((init && init.method) || 'GET').toUpperCase();
        if (verb !== 'GET' && verb !== 'HEAD') {
            var body = {};
            if (init && typeof FormData !== 'undefined' && init.body instanceof FormData) init.body.forEach(function (v, n) { assign(body, nameParts(n), v); });
            body = laravelInput(body);
            if (body._method) verb = String(body._method).toUpperCase();
            delete body._method; delete body._token;
            var sent2 = match(verb, path);
            if (sent2) {
                var line = FV.requestLine;
                return Promise.resolve().then(function () {
                    FV.requestLine = verb + ' ' + path;
                    return sent2.route.handler(sent2.params, body, { ajax: true });
                }).then(function () {
                    FV.requestLine = line;
                    FV.DB.save();
                    return new Response('', { status: 200, headers: { 'Content-Type': 'text/html' } });
                }, function (err) {
                    FV.requestLine = line;
                    return new Response(JSON.stringify({ message: String(err && err.message || err) }), { status: err && err.status || 500, headers: { 'Content-Type': 'application/json' } });
                });
            }
        }
        // A page of the panel asked as a fragment (the act window): drawn without the layout.
        var hit = match('GET', path);
        if (hit) {
            return Promise.resolve().then(function () {
                var saved = FV.request.full;
                var res = hit.route.handler(Object.assign({}, hit.params), query, { partial: true });
                return Promise.resolve(res).then(function (view) {
                    var html = typeof view === 'string' ? view : (view && (view.partial || view.content || view.document)) || '';
                    FV.request.full = saved;
                    return new Response(html, { status: 200, headers: { 'Content-Type': 'text/html' } });
                });
            });
        }
        return window.fetch(url, init);
    };

    /* ------------------------------------------------------------------ */
    /* Listeners of a page, removed before the next one is drawn           */
    /* ------------------------------------------------------------------ */

    var pageListeners = [];
    FV.docOn = function (type, fn, opts) { document.addEventListener(type, fn, opts); pageListeners.push([document, type, fn, opts]); };
    FV.winOn = function (type, fn, opts) { window.addEventListener(type, fn, opts); pageListeners.push([window, type, fn, opts]); };
    var pageTimers = [];
    FV.pageTimeout = function (fn, ms) { var t = setTimeout(fn, ms); pageTimers.push(t); return t; };
    function teardown() {
        pageListeners.forEach(function (l) { l[0].removeEventListener(l[1], l[2], l[3]); });
        pageListeners = [];
        pageTimers.forEach(clearTimeout);
        pageTimers = [];
        if (FV.onTeardown) { FV.onTeardown.forEach(function (fn) { try { fn(); } catch (e) { console.error(e); } }); }
        FV.onTeardown = [];
    }
    FV.onTeardown = [];

    /* ------------------------------------------------------------------ */
    /* Drawing                                                             */
    /* ------------------------------------------------------------------ */

    var lastPage = null;      // path + query of the page on the screen
    var previous = null;      // the page before it (redirect()->back() after /lang/xx)

    FV.fragment = function () {
        var h = location.hash, i = h.indexOf('#', 1);
        return i < 0 ? '' : h.slice(i + 1);
    };

    function splitHash(hash) {
        hash = (hash || '').replace(/^#/, '');
        var i = hash.indexOf('#');
        return { page: i < 0 ? hash : hash.slice(0, i), fragment: i < 0 ? '' : hash.slice(i + 1) };
    }

    /** Goes to a page; when the page is already shown it is drawn again. */
    FV.go = function (url, replace) {
        url = String(url);
        if (url.charAt(0) !== '#') url = '#' + url;
        if (location.hash === url || (location.hash === '' && url === '#/')) { FV.render(true); return; }
        if (replace) { history.replaceState(null, '', url); FV.render(true); } else { pendingForce = true; location.hash = url; }
    };
    var pendingForce = false;
    FV.reload = function () { FV.render(true); };

    function follow(res) {
        if (FV.isRedirect(res)) {
            flashNext = Object.assign({}, flashNext, res.flash);
            var to = res.redirect;
            if (res.fragment) to += '#' + res.fragment;
            FV.go(to, false);
            return true;
        }
        return false;
    }

    function handleError(err) {
        if (err instanceof ValidationError) {
            flashNext = Object.assign({}, flashNext, { errors: err.errors, old: flashable(FV._input) });
            FV.go(lastPageHash() || '#/', true);
            return;
        }
        if (err instanceof HttpError) { showError(err.status); return; }
        console.error(err);
        if (FV.Monitor) FV.Monitor.recordError(err);
        showError(500, err);
    }
    function lastPageHash() { return lastPage ? '#' + lastPage : null; }

    function showError(status, err) {
        FV._forcedLocale = null; // only the sign-in page itself is drawn in Latin
        var titles = { 403: 'This action is unauthorized.', 404: 'Not Found', 419: 'Page Expired', 429: 'Too Many Requests', 500: 'Server Error' };
        document.title = status + ' — ' + FV.Setting.get('name');
        var title = FV.__(titles[status] || 'Server Error');
        var body = '<section class="card"><div class="card-body"><div class="empty"><span class="empty-icon">' + FV.icon('triangle-alert', 26) + '</span>' +
            '<p class="empty-title">' + status + ' · ' + FV.e(title) + '</p>' +
            (err ? '<p class="empty-text">' + FV.e(String(err && err.message || err)) + '</p>' : '') +
            '<a class="btn" href="' + FV.route('admin.dashboard') + '">' + FV.icon('arrow-left', 16) + ' ' + FV.t('Back') + '</a></div></div></section>';
        if (FV.Auth.check() && FV.layouts && FV.layouts.admin) paint(FV.layouts.admin({ title: title, icon: 'triangle-alert', content: body }), 'admin');
        else { document.getElementById('app').innerHTML = '<main style="padding:40px">' + body + '</main>'; }
    }

    function paint(html, bodyClass) {
        teardown();
        var app = document.getElementById('app');
        document.body.className = bodyClass || '';
        app.innerHTML = html;
        document.documentElement.lang = (FV.LOCALES[FV.currentLocale()] || {}).html || FV.currentLocale();
        var hm = document.querySelector('meta[name="history-url"]');
        if (hm) hm.dataset.title = FV.__('Valued before in another organisation:');
    }

    /**
     * Draws the page of the hash. force: draw even when only the part after
     * the second # changed (it otherwise only scrolls to a section).
     */
    FV.render = function (force) {
        var h = splitHash(location.hash);
        var page = h.page || '/';
        if (!force && !pendingForce && page === lastPage) return; // a section of the same page (#survey): admin.js unfolds it
        pendingForce = false;
        FV.request.set(page);
        FV.requestLine = 'GET ' + FV.request.full.replace(/^#/, '');
        FV._input = null;
        FV._forcedLocale = null;
        FV.current = { flash: flashNext, errors: flashNext.errors || {}, old: flashNext.old || null };
        flashNext = {};

        FV.Auth.touch();
        var m = match('GET', FV.request.path);
        if (!m) { lastPage = page; showError(404); return; }

        var r = m.route;
        // Middleware: auth for the panel, guest for the sign-in page.
        if (r.opts.auth !== false && !FV.Auth.check()) {
            FV.Session.put('url_intended', page);
            FV.go(FV.route('login'), true);
            return;
        }
        if (r.opts.guest && FV.Auth.check()) { FV.go(FV.route('admin.dashboard'), true); return; }
        // A password given by the administrator (or the first one) is changed before anything else.
        if (r.opts.auth !== false && FV.Account && FV.Account.mustChangePassword() && !/^admin\.profile\./.test(r.name)) {
            FV.go(FV.route('admin.profile.edit'), true);
            return;
        }
        // EnsureAccessAllowsChanges: once the access has ended a form (create / edit) does not open:
        // back where the person was, with the message (not to the form itself again).
        if (r.opts.auth !== false && r.opts.readonlyOk !== true && /\.(create|edit)$/.test(r.name) && !FV.Access.allowsChanges()) {
            flashNext.error = FV.Access.lockedMessage();
            FV.go(lastPage && lastPage !== page ? '#' + lastPage : FV.route('admin.dashboard'), true);
            return;
        }

        var samePath = lastPage && lastPage.split('?')[0] === FV.request.path;
        var before = lastPage, beforePrevious = previous;
        if (lastPage !== page) previous = lastPage;
        lastPage = page;

        var res;
        try {
            res = r.handler(m.params, FV.request.query, {});
        } catch (err) { handleError(err); return; }
        Promise.resolve(res).then(function (view) {
            // A download (an export): the browser stays on the page it was on.
            if (view === STAY) {
                if (!before) { FV.go(FV.route('admin.dashboard'), true); return; }
                history.replaceState(null, '', '#' + before);
                FV.request.set(before);
                lastPage = before;
                previous = beforePrevious;
                return;
            }
            if (follow(view)) return;
            if (view === undefined || view === null) return;
            draw(view);
            if (!samePath) window.scrollTo(0, 0);
            if (h.fragment) {
                var target = document.getElementById(h.fragment);
                if (target) target.scrollIntoView();
            }
        }).catch(handleError);
    };

    function draw(view) {
        if (typeof view === 'string') view = { layout: 'bare', content: view };
        if (view.document) { writeDocument(view); return; }
        var layout = view.layout || 'admin';
        var html = layout === 'bare' ? view.content : FV.layouts[layout](view);
        paint(html, view.bodyClass || (layout === 'admin' ? FV.cls('admin', { 'theme-classic': FV.Theme.classic(), 'accent-orange': FV.Theme.classic() && FV.Theme.orange() }) : ''));
        document.title = view.documentTitle || ((view.title || '') + ' — ' + FV.Setting.get('name'));
        try { if (FV.initPage) FV.initPage(); } catch (e) { console.error(e); }
        if (view.init) { try { view.init(document.getElementById('app')); } catch (e) { console.error(e); } }
    }

    /**
     * A page that is a document of its own (the certificate, the contract,
     * the report): its whole HTML, with its own styles, replaces the panel.
     * The panel is drawn again (a reload) when a link leads back to it.
     */
    function writeDocument(view) {
        // While index.html is still parsed, document.open() would only add to it: wait for its end.
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', function () { setTimeout(function () { writeDocument(view); }, 0); }, { once: true });
            return;
        }
        teardown();
        document.open();
        document.write(view.document);
        document.close();
        window.addEventListener('hashchange', function () { location.reload(); });
        Array.prototype.forEach.call(document.querySelectorAll('[data-print]'), function (btn) {
            btn.addEventListener('click', function () { window.print(); });
        });
        if (typeof window.qrcode === 'function') {
            Array.prototype.forEach.call(document.querySelectorAll('[data-qr]'), function (el) {
                var qr = window.qrcode(0, 'M');
                qr.addData(el.dataset.qr);
                qr.make();
                el.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
            });
        }
        if (view.init) { try { view.init(document); } catch (e) { console.error(e); } }
    }
    FV.writeDocument = writeDocument;

    /** App\Support\AdminTheme */
    FV.Theme = {
        classic: function () { return FV.Setting.get('admin_theme') !== 'modern'; },
        orange: function () { return FV.Setting.get('admin_color') === 'orange'; }
    };

    /* ------------------------------------------------------------------ */
    /* Forms                                                               */
    /* ------------------------------------------------------------------ */

    /** Sends a form to its "controller". */
    FV.submitForm = function (form, submitter) {
        var method = ((submitter && submitter.getAttribute('formmethod')) || form.getAttribute('method') || 'get').toUpperCase();
        var action = (submitter && submitter.getAttribute('formaction')) || form.getAttribute('action') || ('#' + (lastPage || '/'));
        action = action.replace(/^https?:\/\/[^#]*/, '');
        if (action.charAt(0) !== '#') action = '#' + action;
        var a = splitHash(action);
        var path = a.page, i = path.indexOf('?');
        var query = FV.parseQuery(i < 0 ? '' : path.slice(i + 1));
        path = i < 0 ? path : path.slice(0, i);

        if (method === 'GET') {
            var parts = [];
            var fd = new FormData(form);
            if (submitter && submitter.name) fd.append(submitter.name, submitter.value);
            fd.forEach(function (v, k) { if (typeof v === 'string') parts.push(encodeURIComponent(k) + '=' + encodeURIComponent(v)); });
            FV.go('#' + path + (parts.length ? '?' + parts.join('&') : ''));
            return;
        }

        var input = laravelInput(FV.formInput(form, submitter));
        if (input._method) { method = String(input._method).toUpperCase(); }
        delete input._method;
        delete input._token;
        // The request's input as the handler leaves it: what it merges ($request->merge) is flashed with it.
        FV._input = input;

        // The rules mimes/image look at what a file holds, as PHP's finfo does: read its first bytes first.
        var files = filesOf(input);
        if (files.length) {
            Promise.all(files.map(FV.sniffFile)).then(function () { dispatch(method, path, query, input, form, submitter); });
            return;
        }
        dispatch(method, path, query, input, form, submitter);
    };

    function filesOf(o, out) {
        out = out || [];
        if (o instanceof File) out.push(o);
        else if (o && typeof o === 'object') Object.keys(o).forEach(function (k) { filesOf(o[k], out); });
        return out;
    }

    /** The extension a file's content says it is ($file->guessExtension()); kept as file._guessed. */
    FV.sniffFile = function (file) {
        if (file._guessed !== undefined) return Promise.resolve(file._guessed);
        return file.slice(0, 512).arrayBuffer().then(function (buf) {
            var b = new Uint8Array(buf), ext = (String(file.name).match(/\.([^.]+)$/) || [])[1];
            ext = ext ? ext.toLowerCase() : '';
            function at(i, bytes) { for (var j = 0; j < bytes.length; j++) if (b[i + j] !== bytes[j]) return false; return true; }
            function ascii(i, str) { return at(i, str.split('').map(function (c) { return c.charCodeAt(0); })); }
            var guess = null;
            if (at(0, [0xFF, 0xD8, 0xFF])) guess = 'jpg';
            else if (at(0, [0x89, 0x50, 0x4E, 0x47])) guess = 'png';
            else if (ascii(0, 'GIF8')) guess = 'gif';
            else if (ascii(0, 'RIFF') && ascii(8, 'WEBP')) guess = 'webp';
            else if (ascii(0, 'BM')) guess = 'bmp';
            else if (ascii(0, '%PDF')) guess = 'pdf';
            else if (at(0, [0x50, 0x4B, 0x03, 0x04])) guess = ['docx', 'xlsx', 'pptx', 'odt', 'ods'].indexOf(ext) >= 0 ? ext : 'zip';
            else if (at(0, [0xD0, 0xCF, 0x11, 0xE0])) guess = ['doc', 'xls', 'ppt'].indexOf(ext) >= 0 ? ext : 'doc';
            else if (!b.length) guess = null;
            else {
                var text = true;
                for (var i = 0; i < b.length; i++) { if (b[i] < 9 || (b[i] > 13 && b[i] < 32 && b[i] !== 27)) { text = false; break; } }
                if (text) {
                    var head = new TextDecoder().decode(b).trim().toLowerCase();
                    guess = head.indexOf('<svg') >= 0 || (head.indexOf('<?xml') === 0 && head.indexOf('<svg') >= 0) ? 'svg' : ext === 'csv' ? 'csv' : 'txt';
                }
            }
            try { file._guessed = guess; } catch (e) { /* frozen */ }
            return guess;
        });
    };

    /** The extension of an uploaded file as Laravel guesses it from the content (the name when it was not read). */
    FV.fileExt = function (file) {
        if (file && file._guessed !== undefined) return file._guessed;
        return String(((file && file.name || '').match(/\.([^.]+)$/) || [])[1] || '').toLowerCase();
    };

    function dispatch(method, path, query, input, form, submitter) {
        var qs = FV.buildQuery ? FV.buildQuery(query) : '';
        FV.requestLine = method + ' ' + path + (qs ? '?' + qs : '');
        FV.Auth.touch();
        var m = match(method, path);
        if (!m) { showError(404); return; }
        if (m.route.opts.auth !== false && !FV.Auth.check()) { FV.go(FV.route('login')); return; }
        if (m.route.opts.auth !== false && FV.Account && FV.Account.mustChangePassword() && !/^admin\.profile\./.test(m.route.name) && path !== '/logout') {
            FV.go(FV.route('admin.profile.edit'), true);
            return;
        }
        if (m.route.opts.auth !== false && m.route.opts.readonlyOk !== true && !FV.Access.allowsChanges() && path !== '/logout') {
            flashNext.error = FV.Access.lockedMessage();
            FV.go(lastPageHash() || '#/', true);
            return;
        }
        var res;
        try { res = m.route.handler(m.params, input, { query: query, form: form, submitter: submitter }); } catch (err) { handleError(err); return; }
        FV.Auth.storePasswordHash();
        // On the server the changes of the action are written (or refused) before the next page.
        Promise.resolve(res).then(function (r) { return FV.Sync ? FV.Sync.settle(r) : r; }).then(function (r) {
            if (follow(r)) return;
            if (r && (r.content || typeof r === 'string')) { draw(r); window.scrollTo(0, 0); return; }
            FV.go(lastPageHash() || '#/', true);
        }).catch(handleError);
    }

    /** The TrimStrings and ConvertEmptyStringsToNull middleware of Laravel. */
    var UNTRIMMED = ['password', 'password_confirmation', 'current_password'];
    function laravelInput(o, key) {
        if (typeof o === 'string') {
            var v = UNTRIMMED.indexOf(key) >= 0 ? o : o.trim();
            return v === '' ? null : v;
        }
        if (o instanceof File) return o;
        if (Array.isArray(o)) return o.map(function (x) { return laravelInput(x); });
        if (o && typeof o === 'object') { var out = {}; Object.keys(o).forEach(function (k) { out[k] = laravelInput(o[k], k); }); return out; }
        return o;
    }
    FV.laravelInput = laravelInput;

    /** The old input of a redirect: $request->input() without the files and the passwords (Handler::$dontFlash). */
    var DONT_FLASH = ['current_password', 'password', 'password_confirmation'];
    function flashable(input) {
        var out = withoutFiles(input || {}) || {};
        DONT_FLASH.forEach(function (k) { delete out[k]; });
        return out;
    }
    function withoutFiles(o) {
        if (o instanceof File) return undefined;
        if (Array.isArray(o)) return o.map(withoutFiles);
        if (o && typeof o === 'object') { var out = {}; Object.keys(o).forEach(function (k) { var v = withoutFiles(o[k]); if (v !== undefined) out[k] = v; }); return out; }
        return o;
    }

    // A link to a section of the page (#survey) keeps the page in the address: #/admin/…#survey.
    document.addEventListener('click', function (e) {
        var a = e.target.closest && e.target.closest('a[href^="#"]');
        if (!a || e.defaultPrevented) return;
        var href = a.getAttribute('href');
        if (href === '#' || href.charAt(1) === '/') return;
        e.preventDefault();
        location.hash = '#' + (lastPage || '/') + href;
    });

    // Every form of the panel is handled here (after the confirmations of admin.js).
    document.addEventListener('submit', function (e) {
        var form = e.target;
        if (e.defaultPrevented || !form || form.hasAttribute('data-native')) return;
        e.preventDefault();
        FV.submitForm(form, e.submitter);
    });
    // form.submit() sends no submit event.
    var nativeSubmit = HTMLFormElement.prototype.submit;
    HTMLFormElement.prototype.submit = function () {
        if (this.hasAttribute('data-native')) return nativeSubmit.call(this);
        FV.submitForm(this, null);
    };

    /* ------------------------------------------------------------------ */
    /* Pagination (LengthAwarePaginator, 3 links on each side)             */
    /* ------------------------------------------------------------------ */

    FV.paginate = function (list, perPage, pageName) {
        pageName = pageName || 'page';
        var total = list.length;
        var last = Math.max(1, Math.ceil(total / perPage));
        var page = Math.max(1, parseInt(FV.request.query[pageName], 10) || 1);
        var items = list.slice((page - 1) * perPage, page * perPage);
        var p = {
            items: items, total: total, perPage: perPage, currentPage: page, lastPage: last, pageName: pageName,
            firstItem: items.length ? (page - 1) * perPage + 1 : null,
            lastItem: items.length ? (page - 1) * perPage + items.length : null,
            hasPages: function () { return page !== 1 || page < last; },
            onFirstPage: function () { return page <= 1; },
            hasMorePages: function () { return page < last; },
            url: function (n) { var q = {}; q[pageName] = n; return FV.urlWith(q); }
        };
        p.hasPages = last > 1 || page > 1;
        p.elements = (function () {
            var each = 3, win = each * 2;
            function range(a, b) { var o = {}; for (var x = a; x <= b; x++) o[x] = p.url(x); return o; }
            if (last < win + 8) return [range(1, last)];
            if (page <= win) return [range(1, win + 2), '...', range(last - 1, last)];
            if (page > last - win) return [range(1, 2), '...', range(last - (win + 2), last)];
            return [range(1, 2), '...', range(page - each, page + each), '...', range(last - 1, last)];
        })();
        return p;
    };

    /* ------------------------------------------------------------------ */
    /* Start                                                               */
    /* ------------------------------------------------------------------ */

    FV.previousUrl = function () { return previous ? '#' + previous : FV.route('admin.dashboard'); };

    FV.start = function () {
        FV.DB.load();
        var sprite = document.createElement('div');
        sprite.style.display = 'none';
        sprite.setAttribute('aria-hidden', 'true');
        sprite.innerHTML = window.FV_ICONS || '';
        document.body.insertBefore(sprite, document.body.firstChild);
        if (FV.boot) FV.boot.forEach(function (fn) { try { fn(); } catch (e) { console.error(e); } });
        window.addEventListener('hashchange', function () { FV.render(false); });
        if (!location.hash || location.hash === '#' || location.hash === '#/') history.replaceState(null, '', '#/admin');
        FV.render(true);
    };
    FV.boot = [];
})();
