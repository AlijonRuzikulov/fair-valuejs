/*
 * Boshqaruv sahifalari: viloyat va tumanlar, audit jurnali, tizim holati,
 * sozlamalar, mening profilim.
 */
(function () {
    'use strict';

    var FV = window.FV;
    var esc = FV.esc, e = FV.e, icon = FV.icon;
    var F = FV.F;

    /* ---------------- Viloyat va tumanlar ---------------- */

    FV.pages.regions = function (query) {
        if (!FV.auth.isAdmin()) return FV.pages.denied();
        var objects = FV.allObjects();
        var regions = window.FV_REGIONS || [];
        var open = query.open || '';
        var total = regions.reduce(function (s, r) { return s + r.districts.length; }, 0);
        var html = '<div class="page-bar"><div class="muted">' + e('Hududlar') + ': <b>' + regions.length + '</b> · ' + e('Tumanlar') + ': <b>' + total + '</b></div></div>' +
            '<div class="card"><div class="card-body flush"><div class="table-wrap"><table class="tbl"><thead><tr><th>#</th><th>' + e('Hudud') + '</th><th>' + e('Ruscha') + '</th><th class="center">' + e('Tumanlar') + '</th><th class="center">' + e('Obyektlar') + '</th><th class="center">' + e('Mijozlar') + '</th><th></th></tr></thead><tbody>' +
            regions.map(function (r, i) {
                var objs = objects.filter(function (o) { return o.region === r.name; }).length;
                var cls = FV.db.all('clients').filter(function (c) { return c.region === r.name; }).length;
                var row = '<tr><td>' + (i + 1) + '</td><td><b>' + esc(FV.name(r.name)) + '</b></td><td class="muted">' + esc(r.ru) + '</td><td class="center">' + r.districts.length + '</td><td class="center"><span class="b soft">' + objs + '</span></td><td class="center">' + cls + '</td>' +
                    '<td class="right"><a class="btn btn-ghost btn-sm" href="#/regions' + (open === String(i) ? '' : '?open=' + i) + '">' + icon(open === String(i) ? 'chevron-up' : 'chevron-down', 14) + ' ' + e(open === String(i) ? 'Yopish' : 'Tumanlar') + '</a></td></tr>';
                if (open === String(i)) {
                    row += '<tr><td></td><td colspan="6"><div class="grid three" style="gap:6px 20px;padding:6px 0">' + r.districts.map(function (d) {
                        var n = objects.filter(function (o) { return o.region === r.name && o.district === d.name; }).length;
                        return '<div class="detail" style="grid-template-columns:1fr auto;padding:5px 0"><dt style="color:var(--fg)">' + esc(FV.name(d.name)) + '<span class="sub">' + esc(d.ru) + '</span></dt><dd>' + (n ? '<span class="b soft">' + n + '</span>' : '') + '</dd></div>';
                    }).join('') + '</div></td></tr>';
                }
                return row;
            }).join('') + '</tbody></table></div></div></div>';
        return { title: 'Viloyat va tumanlar', icon: 'map-pin', nav: 'regions', html: html };
    };

    /* ---------------- Audit jurnali ---------------- */

    FV.pages.activity = function (query) {
        if (!FV.auth.isAdmin()) return FV.pages.denied();
        var rows = FV.db.all('activity').slice().reverse();
        if (query.user) rows = rows.filter(function (a) { return String(a.user_id) === query.user; });
        if (query.action) rows = rows.filter(function (a) { return a.action === query.action; });
        if (query.from) rows = rows.filter(function (a) { return a.at.slice(0, 10) >= query.from; });
        if (query.to) rows = rows.filter(function (a) { return a.at.slice(0, 10) <= query.to; });
        var per = 30;
        var page = Math.max(1, Number(query.page) || 1);
        var shown = rows.slice((page - 1) * per, page * per);
        var pagesN = Math.ceil(rows.length / per);
        var opt = function (list, cur) { return list.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(cur || '') ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join(''); };
        var badge = { login: 'ok', logout: 'new', login_failed: 'bad', create: 'info', update: 'in_progress', delete: 'cancelled', status: 'review', export: 'soft', import: 'soft', print: 'soft', backup: 'soft', restore: 'warn' };

        var html = '<div class="note">' + icon('shield-check', 18) + '<span>' + e('Kim, qachon va qaysi qurilmadan: tizimga kirdi, chiqdi, kira olmadi, nimani qo‘shdi, o‘zgartirdi, o‘chirdi, chop etdi, Excel’ga chiqardi.') + '</span></div>' +
            '<div class="card"><div class="card-body"><form class="filters" data-act-filters>' +
            '<div class="field"><label>' + e('Foydalanuvchi') + '</label><select class="inp" name="user"><option value="">' + e('Barchasi') + '</option>' + opt(FV.db.all('users').map(function (u) { return [u.id, u.name]; }), query.user) + '</select></div>' +
            '<div class="field"><label>' + e('Amal') + '</label><select class="inp" name="action"><option value="">' + e('Barchasi') + '</option>' + opt(FV.ACTIONS.map(function (a) { return [a[0], FV.t(a[1])]; }), query.action) + '</select></div>' +
            '<div class="field"><label>' + e('Sanadan') + '</label><input class="inp" type="date" name="from" value="' + esc(query.from || '') + '"></div>' +
            '<div class="field"><label>' + e('Sanagacha') + '</label><input class="inp" type="date" name="to" value="' + esc(query.to || '') + '"></div>' +
            '<div class="f-actions"><button type="button" class="btn btn-ghost" data-act-export>' + icon('file-spreadsheet', 16) + ' Excel</button></div></form></div></div>' +
            '<div class="card"><div class="card-head"><h2>' + e('Audit jurnali') + ' <span class="muted">(' + FV.num(rows.length) + ')</span></h2></div><div class="card-body flush">' +
            (shown.length ? '<div class="table-wrap"><table class="tbl"><thead><tr><th>' + e('Sana') + '</th><th>' + e('Foydalanuvchi') + '</th><th>' + e('Amal') + '</th><th>' + e('Nima') + '</th><th>' + e('Tafsilot') + '</th><th>' + e('Qurilma') + '</th></tr></thead><tbody>' +
                shown.map(function (a) {
                    var route = FV.COL_ROUTE[a.subject];
                    var exists = route && a.subject_id && a.action !== 'delete' && FV.db.find(a.subject, a.subject_id);
                    var subj = a.subject ? '<span class="sub">' + e(FV.SUBJECTS[a.subject] || a.subject) + '</span>' : '';
                    var what = exists && FV.modules[route] && !FV.modules[route].catalog && route !== 'users' && route !== 'organizations' ? '<a href="#/' + route + '/' + a.subject_id + '">' + esc(a.title) + '</a>' : esc(a.title || '—');
                    return '<tr><td class="nowrap">' + FV.dateTime(a.at) + '</td><td>' + esc(a.user_name) + '</td><td><span class="b ' + (badge[a.action] || 'new') + '">' + e(FV.label(FV.ACTIONS, a.action)) + '</span></td><td>' + what + subj + '</td><td class="muted">' + e(a.details || '') + '</td><td class="muted small">' + esc(a.agent || '') + '</td></tr>';
                }).join('') + '</tbody></table></div>' : '<div class="empty">' + icon('history', 36) + e('Yozuvlar yo‘q.') + '</div>') + '</div>' +
            (pagesN > 1 ? '<div class="card-foot"><span class="muted small">' + page + ' / ' + pagesN + '</span><nav class="pager">' +
                '<button type="button" data-page="' + (page - 1) + '"' + (page <= 1 ? ' disabled' : '') + '>‹</button><button class="on" type="button">' + page + '</button><button type="button" data-page="' + (page + 1) + '"' + (page >= pagesN ? ' disabled' : '') + '>›</button></nav></div>' : '') + '</div>';

        return {
            title: 'Audit jurnali', icon: 'history', nav: 'activity', html: html,
            mount: function (root) {
                var form = FV.$('[data-act-filters]', root);
                form.addEventListener('change', function () {
                    var q = {};
                    new FormData(form).forEach(function (v, k) { if (v) q[k] = v; });
                    FV.go('#/activity' + FV.qs(q));
                });
                root.addEventListener('click', function (ev) {
                    var pg = ev.target.closest('[data-page]');
                    if (pg && !pg.disabled) FV.go('#/activity' + FV.qs(Object.assign({}, query, { page: pg.dataset.page })));
                    if (ev.target.closest('[data-act-export]')) {
                        var data = [[FV.t('Sana'), FV.t('Foydalanuvchi'), FV.t('Amal'), FV.t('Nima'), FV.t('Tafsilot'), FV.t('Qurilma')]].concat(rows.map(function (a) {
                            return [FV.dateTime(a.at), a.user_name, FV.t(FV.label(FV.ACTIONS, a.action)), (FV.t(FV.SUBJECTS[a.subject] || '') + ' ' + (a.title || '')).trim(), FV.t(a.details || ''), a.agent || ''];
                        }));
                        FV.download('audit-' + FV.today() + '.csv', FV.csv(data), 'text/csv;charset=utf-8');
                        FV.db.log('export', 'activity', null, FV.t('Audit jurnali'), rows.length + ' ta yozuv');
                        FV.db.save();
                    }
                });
            }
        };
    };

    /* ---------------- Tizim holati ---------------- */

    FV.pages.system = function () {
        if (!FV.auth.isAdmin()) return FV.pages.denied();
        var size = FV.db.size();
        var limit = 5 * 1024 * 1024;
        var pct = Math.min(100, size / limit * 100);
        var counts = [['clients', 'Mijozlar'], ['real_estates', 'Ko‘chmas mulk'], ['assets', 'Mol-mulklar'], ['vehicles', 'Avtotransport'], ['damage_cases', 'Zarar hisob-kitoblari'], ['other_assets', 'Boshqa mol-mulk'],
            ['car_models', 'Avtomobil modellari'], ['spare_parts', 'Ehtiyot qismlar'], ['small_parts', 'Kichik ehtiyot qismlar'], ['repair_norms', 'Ta’mir normalari'], ['users', 'Foydalanuvchilar'], ['organizations', 'Tashkilotlar'], ['activity', 'Jurnal yozuvlari']];
        var fmtSize = function (b) { return b > 1048576 ? FV.num(b / 1048576, 2) + ' MB' : FV.num(b / 1024, 1) + ' KB'; };
        var html = '<div class="two-col"><div>' +
            '<div class="card"><div class="card-head"><h2>' + icon('database', 18) + ' ' + e('Ma’lumotlar') + '</h2></div><div class="card-body flush"><table class="tbl"><tbody>' +
            counts.map(function (c) { return '<tr><td>' + e(c[1]) + '</td><td class="num"><b>' + FV.num(FV.db.all(c[0]).length) + '</b></td></tr>'; }).join('') + '</tbody></table></div></div>' +
            '<div class="card"><div class="card-head"><h2>' + icon('hard-drive', 18) + ' ' + e('Brauzer xotirasi') + '</h2></div><div class="card-body">' +
            '<div class="bar-row"><div class="top"><span>' + e('Band') + ': <b>' + fmtSize(size) + '</b></span><span class="muted">≈ ' + FV.num(pct, 1) + ' % / 5 MB</span></div><div class="bar"><i style="width:' + pct.toFixed(1) + '%' + (pct > 80 ? ';background:var(--bad)' : '') + '"></i></div></div>' +
            '<p class="muted small">' + e('Barcha ma’lumotlar shu brauzerning localStorage xotirasida saqlanadi. Boshqa kompyuter yoki brauzerda ular ko‘rinmaydi — muntazam zaxira nusxa oling.') + '</p></div></div>' +
            '</div><div>' +
            '<div class="card"><div class="card-head"><h2>' + icon('download', 18) + ' ' + e('Zaxira nusxa') + '</h2></div><div class="card-body" style="display:grid;gap:10px">' +
            '<button class="btn btn-primary" data-backup>' + icon('download', 16) + ' ' + e('Nusxani yuklab olish (JSON)') + '</button>' +
            '<button class="btn" data-restore>' + icon('upload', 16) + ' ' + e('Nusxadan tiklash') + '</button>' +
            '<p class="muted small" style="margin:0">' + e('Tiklashda hozirgi ma’lumotlar nusxadagisi bilan almashtiriladi.') + '</p></div></div>' +
            '<div class="card"><div class="card-head"><h2>' + icon('rotate-ccw', 18) + ' ' + e('Qayta boshlash') + '</h2></div><div class="card-body" style="display:grid;gap:10px">' +
            '<button class="btn btn-ghost" data-reset="samples">' + icon('sparkles', 16) + ' ' + e('Namuna ma’lumotlarni tiklash') + '</button>' +
            '<button class="btn btn-danger" data-reset="empty">' + icon('trash-2', 16) + ' ' + e('Hammasini o‘chirish (bo‘sh tizim)') + '</button>' +
            '<p class="muted small" style="margin:0">' + e('Bo‘sh tizimda faqat administrator qoladi: admin / admin12345.') + '</p></div></div>' +
            '<div class="card"><div class="card-head"><h2>' + icon('info', 18) + ' ' + e('Ma’lumot') + '</h2></div><div class="card-body"><div class="value-list" style="margin:0">' +
            '<div><span class="muted">' + e('Versiya') + '</span><b>fair-valuejs 1.0</b></div>' +
            '<div><span class="muted">' + e('Kurslar') + '</span><b>' + FV.date(FV.db.data.rates.date) + (FV.db.data.rates.source === 'cbu' ? ' · cbu.uz' : '') + '</b></div>' +
            '<div><span class="muted">' + e('Til') + '</span><b>' + esc(FV.LANGS[FV.lang].label) + '</b></div>' +
            '</div></div></div></div></div>';

        return {
            title: 'Tizim holati', icon: 'activity', nav: 'system', html: html,
            mount: function (root) {
                root.addEventListener('click', function (ev) {
                    if (ev.target.closest('[data-backup]')) {
                        FV.db.log('backup', 'system', null, FV.t('Zaxira nusxa'));
                        FV.db.save();
                        FV.download('fair-value-nusxa-' + FV.today() + '.json', FV.db.exportJson(), 'application/json');
                    }
                    if (ev.target.closest('[data-restore]')) {
                        FV.pickFile('.json,application/json').then(function (file) {
                            if (!file) return;
                            FV.confirm('Nusxadan tiklansinmi?', 'Hozirgi ma’lumotlar «' + file.name + '» dagilari bilan almashtiriladi.', 'Tiklash', true).then(function (ok) {
                                if (!ok) return;
                                try {
                                    FV.db.importJson(file.text);
                                    FV.db.log('restore', 'system', null, file.name);
                                    FV.db.save();
                                    FV.toast('Ma’lumotlar nusxadan tiklandi.');
                                    if (!FV.auth.user()) { FV.go('#/login'); FV.render(); } else FV.renderShell();
                                } catch (err) {
                                    FV.toast('Faylni o‘qib bo‘lmadi: bu tizim nusxasi emas.', 'error');
                                }
                            });
                        });
                    }
                    var rs = ev.target.closest('[data-reset]');
                    if (rs) {
                        var samples = rs.dataset.reset === 'samples';
                        FV.confirm(samples ? 'Namuna ma’lumotlar tiklansinmi?' : 'Hammasi o‘chirilsinmi?', samples ? 'Hozirgi ma’lumotlar o‘rniga namuna ma’lumotlar yoziladi.' : 'Barcha mijozlar, obyektlar, kataloglar va foydalanuvchilar o‘chiriladi. Buni qaytarib bo‘lmaydi (avval zaxira nusxa oling).', samples ? 'Tiklash' : 'Hammasini o‘chirish', true).then(function (ok) {
                            if (!ok) return;
                            FV.auth.logout(true);
                            FV.db.reset(samples);
                            FV.toast(samples ? 'Namuna ma’lumotlar tiklandi. Qaytadan kiring.' : 'Tizim tozalandi. admin / admin12345 bilan kiring.');
                            FV.go('#/login');
                        });
                    }
                });
            }
        };
    };

    /* ---------------- Sozlamalar ---------------- */

    var SETTINGS = [
        { title: 'Kompaniya', icon: 'building-2', fields: [
            F('name', 'Qisqa nomi (menyuda)', 'text', { req: true }), F('legal_name', 'Yuridik nomi', 'text', { req: true }),
            F('inn', 'STIR'), F('director', 'Direktor'), F('address', 'Manzil', 'text', { span: true }),
            F('phone', 'Telefon', 'tel'), F('email', 'E-mail', 'email')
        ] },
        { title: 'Bank va litsenziya', icon: 'landmark', fields: [
            F('bank_name', 'Bank'), F('bank_mfo', 'MFO'), F('bank_account', 'Hisob raqami', 'text', { span: true }),
            F('license_number', 'Litsenziya raqami'), F('license_date', 'Litsenziya sanasi', 'date'), F('insurance', 'Sug‘urta polisi', 'text', { span: true })
        ] },
        { title: 'Tizim', icon: 'settings', fields: [
            F('accent', 'Ko‘rinish rangi', 'select', { options: [['azure', 'Havorang (klassik)'], ['orange', 'To‘q sariq']] }),
            F('per_page', 'Ro‘yxatda bir sahifadagi qatorlar', 'select', { options: [[10, '10'], [20, '20'], [50, '50'], [100, '100']] }),
            F('vat', 'QQS stavkasi (%)', 'number', { req: true, max: 100 })
        ] }
    ];

    FV.pages.settings = function () {
        if (!FV.auth.isAdmin()) return FV.pages.denied();
        var d = Object.assign({}, FV.db.settings());
        var errors = {};
        var body = function () {
            return '<form data-settings novalidate>' + SETTINGS.map(function (s) {
                return '<div class="card"><div class="card-head"><h2>' + icon(s.icon, 18) + ' ' + e(s.title) + '</h2></div><div class="card-body"><div class="grid">' + s.fields.map(function (f) { return FV.fields.render(f, d, errors[f.k]); }).join('') + '</div></div></div>';
            }).join('') + '<div class="form-actions"><button class="btn btn-primary">' + icon('check', 16) + ' ' + e('Saqlash') + '</button></div></form>';
        };
        return {
            title: 'Sozlamalar', icon: 'settings', nav: 'settings', html: '<div data-wrap>' + body() + '</div>',
            mount: function (root) {
                var wrap = FV.$('[data-wrap]', root);
                var bind = function () {
                    var form = FV.$('form', wrap);
                    var map = {};
                    SETTINGS.forEach(function (s) { s.fields.forEach(function (f) { map[f.k] = f; }); });
                    var take = function (ev) { var f = map[ev.target.name]; if (f) FV.fields.take(ev.target, f, d, form); };
                    form.addEventListener('input', take);
                    form.addEventListener('change', take);
                    form.addEventListener('submit', function (ev) {
                        ev.preventDefault();
                        errors = FV.fields.validate(SETTINGS, d);
                        if (Object.keys(errors).length) { wrap.innerHTML = body(); bind(); FV.toast('Formada xatolar bor.', 'error'); return; }
                        d.per_page = Number(d.per_page) || 20;
                        FV.db.saveSettings(d);
                        FV.toast('Sozlamalar saqlandi.');
                        FV.renderShell();
                    });
                };
                bind();
            }
        };
    };

    /* ---------------- Mening profilim ---------------- */

    FV.pages.profile = function () {
        var u = FV.auth.user();
        var d = { name: u.name, phone: u.phone || '', email: u.email };
        var pw = { current: '', next: '', repeat: '' };
        var html = '<div class="two-col"><div>' +
            '<form class="card" data-profile novalidate><div class="card-head"><h2>' + icon('user', 18) + ' ' + e('Shaxsiy ma’lumotlar') + '</h2></div><div class="card-body"><div class="grid">' +
            FV.fields.render(F('name', 'F.I.Sh.', 'text', { req: true }), d) + FV.fields.render(F('phone', 'Telefon', 'tel'), d) +
            '<div class="field"><label>' + e('Login') + '</label><input class="inp" value="' + esc(u.email) + '" readonly></div>' +
            '<div class="field"><label>' + e('Roli') + '</label><input class="inp" value="' + e(FV.label(FV.ROLES, u.role)) + '" readonly></div>' +
            '</div></div><div class="card-foot"><span class="muted small">' + e('Oxirgi kirish') + ': ' + FV.dateTime(u.last_login_at) + '</span><button class="btn btn-primary">' + icon('check', 16) + ' ' + e('Saqlash') + '</button></div></form>' +
            '</div><div>' +
            '<form class="card" data-password novalidate><div class="card-head"><h2>' + icon('key-round', 18) + ' ' + e('Parolni almashtirish') + '</h2></div><div class="card-body" style="display:grid;gap:14px">' +
            '<div class="field"><label for="pw-cur">' + e('Hozirgi parol') + '</label><input class="inp" type="password" id="pw-cur" name="current" autocomplete="current-password"></div>' +
            '<div class="field"><label for="pw-new">' + e('Yangi parol') + '</label><input class="inp" type="password" id="pw-new" name="next" autocomplete="new-password"><span class="hint">' + e('Kamida 8 ta belgi') + '</span></div>' +
            '<div class="field"><label for="pw-rep">' + e('Yangi parolni takrorlang') + '</label><input class="inp" type="password" id="pw-rep" name="repeat" autocomplete="new-password"></div>' +
            '<p class="err" data-pw-err style="margin:0;color:var(--bad);font-size:13px"></p>' +
            '<button class="btn btn-primary">' + icon('lock', 16) + ' ' + e('Parolni almashtirish') + '</button></div></form>' +
            (u.access_until ? '<div class="note' + (u.access_until < FV.today() ? ' warn' : '') + '">' + icon('clock', 18) + '<span>' + e('Kirish muddati') + ': <b>' + FV.date(u.access_until) + '</b></span></div>' : '') +
            '</div></div>';
        return {
            title: 'Mening profilim', icon: 'user', nav: 'profile', html: html,
            mount: function (root) {
                var pf = FV.$('[data-profile]', root);
                pf.addEventListener('input', function (ev) { if (ev.target.name in d) d[ev.target.name] = ev.target.value; });
                pf.addEventListener('submit', function (ev) {
                    ev.preventDefault();
                    if (!d.name.trim()) { FV.toast('Ismni kiriting.', 'error'); return; }
                    FV.db.update('users', u.id, { name: d.name.trim(), phone: d.phone });
                    FV.toast('Profil saqlandi.');
                    FV.renderShell();
                });
                var pwf = FV.$('[data-password]', root);
                pwf.addEventListener('input', function (ev) { pw[ev.target.name] = ev.target.value; });
                pwf.addEventListener('submit', function (ev) {
                    ev.preventDefault();
                    var err = FV.$('[data-pw-err]', pwf);
                    var me = FV.db.find('users', u.id);
                    if (me.password !== FV.hashPassword(pw.current)) { err.textContent = FV.t('Hozirgi parol noto‘g‘ri.'); return; }
                    if (pw.next.length < 8) { err.textContent = FV.t('Yangi parol kamida 8 ta belgi bo‘lsin.'); return; }
                    if (pw.next !== pw.repeat) { err.textContent = FV.t('Yangi parollar bir xil emas.'); return; }
                    FV.db.update('users', u.id, { password: FV.hashPassword(pw.next) }, { details: 'parol' });
                    pwf.reset();
                    pw = { current: '', next: '', repeat: '' };
                    err.textContent = '';
                    FV.toast('Parol almashtirildi.');
                });
            }
        };
    };
})();
