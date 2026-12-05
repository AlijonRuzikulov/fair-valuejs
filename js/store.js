/*
 * Ma’lumotlar ombori: hammasi brauzerning localStorage'ida, bitta JSON'da.
 * Laravel'dagi jadvallar o‘rniga to‘plamlar (collections):
 *   users, organizations, clients, real_estates, assets, vehicles,
 *   other_assets, damage_cases, car_models, spare_parts, small_parts,
 *   repair_norms, activity; settings va rates — obyektlar.
 */
(function () {
    'use strict';

    var FV = window.FV;
    var KEY = 'fairvalue-js-db';
    var SESSION = 'fairvalue-js-session';
    var COLLECTIONS = ['users', 'organizations', 'clients', 'real_estates', 'assets', 'vehicles', 'other_assets',
        'damage_cases', 'car_models', 'spare_parts', 'small_parts', 'repair_norms', 'activity'];
    var MAX_ACTIVITY = 2000;

    var data = null;

    function blank() {
        var d = { version: 1, seq: {}, settings: FV.defaultSettings(), rates: FV.defaultRates(), counters: {} };
        COLLECTIONS.forEach(function (c) { d[c] = []; d.seq[c] = 0; });
        return d;
    }

    FV.defaultSettings = function () {
        return {
            name: 'Fair Value',
            legal_name: '«Fair Value» MChJ',
            inn: '309 456 781',
            director: 'Karimov Sardor Baxtiyorovich',
            address: 'Toshkent sh., Yunusobod tumani, Amir Temur ko‘chasi, 108-uy',
            phone: '+998 71 200 00 00',
            email: 'info@fairvalue.uz',
            bank_name: '«Kapitalbank» ATB',
            bank_mfo: '01088',
            bank_account: '2020 8000 1000 0000 0001',
            license_number: 'RR-0123',
            license_date: '2024-02-15',
            insurance: '«Kafolat» SK, polis № 000123',
            accent: 'azure',
            per_page: 20,
            vat: 12
        };
    };

    FV.defaultRates = function () {
        return {
            date: FV.today(),
            source: 'namuna',
            list: [
                { code: 'USD', nominal: 1, rate: 12045.72, diff: 18.4 },
                { code: 'EUR', nominal: 1, rate: 13921.15, diff: -12.06 },
                { code: 'RUB', nominal: 1, rate: 152.31, diff: 0.42 },
                { code: 'GBP', nominal: 1, rate: 15988.4, diff: 21.7 },
                { code: 'CNY', nominal: 1, rate: 1689.02, diff: 1.15 },
                { code: 'KZT', nominal: 1, rate: 23.07, diff: -0.04 }
            ]
        };
    };

    function load() {
        try { data = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { data = null; }
        if (!data || !data.version) {
            data = blank();
            FV.seed(data);
            persist();
        }
        // Yangi to‘plamlar keyingi versiyalarda qo‘shilsa
        COLLECTIONS.forEach(function (c) {
            if (!Array.isArray(data[c])) data[c] = [];
            if (!data.seq[c]) data.seq[c] = data[c].reduce(function (m, r) { return Math.max(m, r.id || 0); }, 0);
        });
        data.settings = Object.assign(FV.defaultSettings(), data.settings || {});
    }

    function persist() {
        try {
            localStorage.setItem(KEY, JSON.stringify(data));
            return true;
        } catch (e) {
            FV.toast('Brauzer xotirasi to‘ldi: ma’lumot saqlanmadi.', 'error');
            return false;
        }
    }

    var db = FV.db = {
        COLLECTIONS: COLLECTIONS,
        get data() { return data; },
        save: persist,

        all: function (col) { return data[col] || []; },
        find: function (col, id) {
            id = Number(id);
            return (data[col] || []).find(function (r) { return r.id === id; }) || null;
        },
        where: function (col, fn) { return (data[col] || []).filter(fn); },

        insert: function (col, rec, opts) {
            var now = FV.now();
            data.seq[col] = (data.seq[col] || 0) + 1;
            var row = Object.assign({}, rec, {
                id: data.seq[col],
                created_at: rec.created_at || now,
                updated_at: rec.updated_at || rec.created_at || now,
                created_by: rec.created_by || (FV.auth.user() ? FV.auth.user().id : null)
            });
            data[col].push(row);
            if (!opts || !opts.quiet) {
                db.log('create', col, row.id, FV.titleOf(col, row));
                persist();
            }
            return row;
        },

        update: function (col, id, patch, opts) {
            var row = db.find(col, id);
            if (!row) return null;
            var changed = Object.keys(patch).filter(function (k) {
                return JSON.stringify(row[k]) !== JSON.stringify(patch[k]);
            });
            Object.assign(row, patch, { updated_at: FV.now() });
            if (!opts || !opts.quiet) {
                db.log(opts && opts.action || 'update', col, row.id, FV.titleOf(col, row), opts && opts.details || (changed.length ? changed.length + ' ta maydon' : ''));
                persist();
            }
            return row;
        },

        remove: function (col, id) {
            var row = db.find(col, id);
            if (!row) return false;
            data[col] = data[col].filter(function (r) { return r !== row; });
            db.log('delete', col, row.id, FV.titleOf(col, row));
            persist();
            return true;
        },

        /** Audit jurnali: kim, qachon, nima qildi. */
        log: function (action, col, id, title, details) {
            var u = FV.auth.user();
            data.seq.activity = (data.seq.activity || 0) + 1;
            data.activity.push({
                id: data.seq.activity,
                at: FV.now(),
                user_id: u ? u.id : null,
                user_name: u ? u.name : (details && details.user) || '—',
                action: action,
                subject: col || '',
                subject_id: id || null,
                title: title || '',
                details: typeof details === 'string' ? details : '',
                agent: navigator.userAgent.replace(/^.*\) /, '').slice(0, 80)
            });
            if (data.activity.length > MAX_ACTIVITY) data.activity.splice(0, data.activity.length - MAX_ACTIVITY);
        },

        settings: function () { return data.settings; },
        saveSettings: function (patch) {
            Object.assign(data.settings, patch);
            db.log('update', 'settings', null, 'Sozlamalar');
            persist();
        },

        /** Hisobot raqami: 2026/0001 — har yili boshidan. */
        nextReportNumber: function () {
            var y = new Date().getFullYear();
            data.counters['report-' + y] = (data.counters['report-' + y] || 0) + 1;
            return y + '/' + String(data.counters['report-' + y]).padStart(4, '0');
        },

        exportJson: function () { return JSON.stringify(data, null, 1); },
        importJson: function (text) {
            var parsed = JSON.parse(text);
            if (!parsed || !parsed.version || !Array.isArray(parsed.users)) throw new Error('Fayl tizim nusxasi emas');
            data = Object.assign(blank(), parsed);
            persist();
            load();
        },
        /** Namuna ma’lumotlar bilan qaytadan boshlash. */
        reset: function (withSamples) {
            var keepUser = FV.auth.user();
            data = blank();
            if (withSamples) FV.seed(data);
            else FV.seedMinimal(data);
            persist();
            if (keepUser && !db.find('users', keepUser.id)) FV.auth.logout(true);
        },
        size: function () {
            try { return (localStorage.getItem(KEY) || '').length * 2; } catch (e) { return 0; }
        }
    };

    /* ---------------- Kirish (sessiya) ---------------- */

    var lock = { fails: 0, until: 0 };

    FV.auth = {
        user: function () {
            if (!data) return null;
            var id;
            try { id = Number(sessionStorage.getItem(SESSION) || localStorage.getItem(SESSION)); } catch (e) { id = 0; }
            var u = id ? db.find('users', id) : null;
            return u && u.active ? u : null;
        },
        locked: function () { return Date.now() < lock.until; },
        login: function (login, password, remember) {
            if (FV.auth.locked()) return { ok: false, error: 'Ko‘p marta noto‘g‘ri kiritildi. 1 daqiqadan keyin qayta urinib ko‘ring.' };
            login = String(login || '').trim().toLowerCase();
            var u = db.all('users').find(function (x) { return x.email.toLowerCase() === login || (x.login || '').toLowerCase() === login; });
            if (!u || u.password !== FV.hashPassword(password)) {
                lock.fails++;
                if (lock.fails >= 5) { lock.until = Date.now() + 60000; lock.fails = 0; }
                db.log('login_failed', 'users', u ? u.id : null, login, { user: login });
                persist();
                return { ok: false, error: 'Login yoki parol noto‘g‘ri.' };
            }
            if (!u.active) return { ok: false, error: 'Bu foydalanuvchi o‘chirib qo‘yilgan. Administratorga murojaat qiling.' };
            lock.fails = 0;
            try {
                sessionStorage.setItem(SESSION, u.id);
                if (remember) localStorage.setItem(SESSION, u.id); else localStorage.removeItem(SESSION);
            } catch (e) { /* xususiy rejim */ }
            u.last_login_at = FV.now();
            db.log('login', 'users', u.id, u.name);
            persist();
            return { ok: true, user: u };
        },
        logout: function (silent) {
            var u = FV.auth.user();
            if (u && !silent) { db.log('logout', 'users', u.id, u.name); persist(); }
            try { sessionStorage.removeItem(SESSION); localStorage.removeItem(SESSION); } catch (e) { /* */ }
        },
        isAdmin: function () { var u = FV.auth.user(); return !!u && u.role === 'admin'; },
        /** Kirish muddati tugagan foydalanuvchi faqat ko‘ra oladi (fair-value: EnsureAccessAllowsChanges). */
        readOnly: function () {
            var u = FV.auth.user();
            return !!u && u.role !== 'admin' && !!u.access_until && u.access_until < FV.today();
        }
    };

    FV.store = { load: load };
})();
