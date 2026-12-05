/*
 * Umumiy sahifalar: ro‘yxat, qo‘shish/tahrirlash, ko‘rish, ma’lumotnoma.
 * Har bir sahifa { title, icon, nav, html, mount(root) } qaytaradi.
 */
(function () {
    'use strict';

    var FV = window.FV;
    var esc = FV.esc, e = FV.e, icon = FV.icon;
    var pages = FV.pages = FV.pages || {};

    /* ---------------- Yordamchilar ---------------- */

    function variantOf(mod, src) {
        if (!mod.variant) return null;
        var v = src && src[mod.variant.param];
        return mod.variant.values[v] ? v : mod.variant.def;
    }
    function vinfo(mod, v) { return mod.variant ? mod.variant.values[v] : null; }
    function navKey(mod, v) { return v ? vinfo(mod, v).nav : (mod.nav || mod.key); }
    function listHash(mod, v) { return '#/' + mod.key + (v ? '?' + mod.variant.param + '=' + v : ''); }
    function singleOf(mod, v) { return v ? vinfo(mod, v).single : mod.single; }

    FV.can = {
        view: function (mod) { return !mod.adminOnly || FV.auth.isAdmin(); },
        edit: function (mod) {
            if (FV.auth.readOnly()) return false;
            if (mod.adminOnly || mod.catalog) return FV.auth.isAdmin();
            return true;
        },
        approve: function () { return FV.auth.isAdmin() && !FV.auth.readOnly(); }
    };

    pages.denied = function () {
        return { title: 'Ruxsat yo‘q', icon: 'lock', html: '<div class="card"><div class="empty">' + icon('lock', 40) + e('Bu bo‘lim faqat administrator uchun.') + '</div></div>' };
    };
    pages.notFound = function () {
        return { title: 'Topilmadi', icon: 'circle-help', html: '<div class="card"><div class="empty">' + icon('file-search', 40) + e('Bunday yozuv topilmadi yoki o‘chirilgan.') + '<p><a class="btn" href="#/">' + e('Bosh sahifaga') + '</a></p></div></div>' };
    };

    function norm(s) { return FV.toLatin(String(s == null ? '' : s)).toLowerCase().replace(/[‘’'ʻ`]/g, ''); }

    /** Filtrlangan va saralangan yozuvlar. */
    function filtered(mod, q, v) {
        var rows = FV.db.all(mod.col);
        if (v) rows = rows.filter(function (r) { return r[mod.variant.param] === v; });
        if (q.q) {
            var words = norm(q.q).split(/\s+/).filter(Boolean);
            rows = rows.filter(function (r) {
                var hay = norm(mod.search.map(function (k) { return r[k]; }).join(' ') + ' ' + r.id + ' ' + (r.owner_id ? FV.ui.clientName(FV.ui.client(r.owner_id)) : ''));
                return words.every(function (w) { return hay.indexOf(w) !== -1; });
            });
        }
        if (q.status) rows = rows.filter(function (r) { return r.status === q.status; });
        if (q.region) rows = rows.filter(function (r) { return r.region === q.region; });
        if (q.district) rows = rows.filter(function (r) { return r.district === q.district; });
        if (q.appraiser) rows = rows.filter(function (r) { return String(r.appraiser_id) === q.appraiser; });
        if (q.category) rows = rows.filter(function (r) { return r.category === q.category; });
        if (q.car_model) rows = rows.filter(function (r) { return String(r.car_model_id) === q.car_model; });
        if (q.operation) rows = rows.filter(function (r) { return r.operation === q.operation; });
        if (q.role) rows = rows.filter(function (r) { return r.role === q.role; });
        if (q.from) rows = rows.filter(function (r) { return (r.created_at || '').slice(0, 10) >= q.from; });
        if (q.to) rows = rows.filter(function (r) { return (r.created_at || '').slice(0, 10) <= q.to; });
        // Eng yangisi birinchi
        return rows.slice().sort(function (a, b) { return a.created_at === b.created_at ? b.id - a.id : (a.created_at < b.created_at ? 1 : -1); });
    }

    function filterControl(name, q, mod) {
        var sel = function (label, options, cur) {
            return '<div class="field"><label for="flt-' + name + '">' + e(label) + '</label><select class="inp" id="flt-' + name + '" name="' + name + '"><option value="">' + e('Barchasi') + '</option>' +
                options.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(cur || '') ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></div>';
        };
        switch (name) {
            case 'q':
                return '<div class="field"><label for="flt-q">' + e('Qidirish') + '</label><div class="search-box">' + icon('search', 15) + '<input class="inp" id="flt-q" name="q" type="search" value="' + esc(q.q || '') + '" placeholder="' + e('Nomi, raqami, egasi...') + '"></div></div>';
            case 'status': return sel('Holati', FV.STATUSES.map(function (s) { return [s[0], FV.t(s[1])]; }), q.status);
            case 'region': return sel('Viloyat', FV.regionNames().map(function (n) { return [n, FV.name(n)]; }), q.region);
            case 'district': return q.region ? sel('Tuman', FV.districtNames(q.region).map(function (n) { return [n, FV.name(n)]; }), q.district) : '';
            case 'appraiser': return sel('Baholovchi', FV.db.all('users').filter(function (u) { return u.role !== 'operator'; }).map(function (u) { return [u.id, u.name]; }), q.appraiser);
            case 'category': return sel('Toifasi', mod.categories.map(function (c) { return [c[0], FV.t(c[1])]; }), q.category);
            case 'car_model': return sel('Avtomobil modeli', FV.db.all('car_models').map(function (m) { return [m.id, m.brand + ' ' + m.model]; }), q.car_model);
            case 'operation': return sel('Amal', FV.OPERATIONS.map(function (o) { return [o[0], FV.t(o[1])]; }), q.operation);
            case 'role': return sel('Roli', FV.ROLES.map(function (o) { return [o[0], FV.t(o[1])]; }), q.role);
            case 'from': return '<div class="field"><label for="flt-from">' + e('Sanadan') + '</label><input class="inp" type="date" id="flt-from" name="from" value="' + esc(q.from || '') + '"></div>';
            case 'to': return '<div class="field"><label for="flt-to">' + e('Sanagacha') + '</label><input class="inp" type="date" id="flt-to" name="to" value="' + esc(q.to || '') + '"></div>';
        }
        return '';
    }

    function pager(total, page, per) {
        var pagesN = Math.max(1, Math.ceil(total / per));
        if (pagesN <= 1) return '';
        var btn = function (p, label, on, dis) { return '<button type="button" data-page="' + p + '"' + (on ? ' class="on" aria-current="page"' : '') + (dis ? ' disabled' : '') + '>' + label + '</button>'; };
        var out = [btn(page - 1, '‹', false, page <= 1)];
        for (var p = 1; p <= pagesN; p++) {
            if (p === 1 || p === pagesN || Math.abs(p - page) <= 2) out.push(btn(p, p, p === page));
            else if (Math.abs(p - page) === 3) out.push('<span class="muted">…</span>');
        }
        out.push(btn(page + 1, '›', false, page >= pagesN));
        return '<nav class="pager" aria-label="' + e('Sahifalar') + '">' + out.join('') + '</nav>';
    }

    /* ---------------- Ro‘yxat ---------------- */

    pages.list = function (mod, query) {
        if (!FV.can.view(mod)) return pages.denied();
        var v = variantOf(mod, query);
        var title = v ? vinfo(mod, v).title : (mod.listTitle || mod.title);
        var rows = filtered(mod, query, v);
        var per = Number(FV.db.settings().per_page) || 20;
        var page = Math.max(1, Math.min(Number(query.page) || 1, Math.ceil(rows.length / per) || 1));
        var shown = rows.slice((page - 1) * per, page * per);
        var cols = mod.columns(v);
        var editable = FV.can.edit(mod);
        var activeFilters = (mod.filters || []).some(function (f) { return query[f]; });

        var filters = mod.filters && mod.filters.length ?
            '<div class="card"><div class="card-body"><form class="filters" data-filters>' + mod.filters.map(function (f) { return filterControl(f, query, mod); }).join('') +
            '<div class="f-actions"><button class="btn btn-primary">' + icon('search', 15) + ' ' + e('Qidirish') + '</button>' +
            (activeFilters ? '<button type="button" class="btn btn-ghost" data-clear>' + icon('x', 15) + ' ' + e('Tozalash') + '</button>' : '') + '</div></form></div></div>' : '';

        var table = shown.length ?
            '<div class="table-wrap"><table class="tbl"><thead><tr>' + cols.map(function (c) { return '<th class="' + c.cls + '">' + e(c.label) + '</th>'; }).join('') + '<th class="right">' + e('Amallar') + '</th></tr></thead><tbody>' +
            shown.map(function (r) {
                return '<tr>' + cols.map(function (c) { return '<td class="' + c.cls + '">' + c.cell(r) + '</td>'; }).join('') +
                    '<td class="right"><span class="acts">' +
                    (mod.catalog || mod.key === 'users' || mod.key === 'organizations' ? '' : '<a class="icon-act" href="#/' + mod.key + '/' + r.id + '" title="' + e('Ko‘rish') + '" aria-label="' + e('Ko‘rish') + '">' + icon('eye', 16) + '</a>') +
                    (editable ? '<a class="icon-act" href="#/' + mod.key + '/' + r.id + '/edit" title="' + e('Tahrirlash') + '" aria-label="' + e('Tahrirlash') + '">' + icon('pencil', 16) + '</a>' +
                        '<button class="icon-act danger" data-del="' + r.id + '" title="' + e('O‘chirish') + '" aria-label="' + e('O‘chirish') + '">' + icon('trash-2', 16) + '</button>' : '') +
                    '</span></td></tr>';
            }).join('') + '</tbody></table></div>'
            : '<div class="empty">' + icon('inbox', 40) + e(activeFilters ? 'Filtr bo‘yicha hech narsa topilmadi.' : 'Hozircha yozuvlar yo‘q.') + '</div>';

        var addHash = '#/' + mod.key + '/new' + (v ? '?' + mod.variant.param + '=' + v : '');
        var html = '<div class="page-bar"><div class="muted">' + e('Jami') + ': <b>' + FV.num(rows.length) + '</b></div><div class="page-actions">' +
            (mod.catalog && editable ? '<button class="btn btn-ghost" data-import>' + icon('upload', 16) + ' ' + e('Import (CSV)') + '</button>' : '') +
            '<button class="btn btn-ghost" data-export>' + icon('file-spreadsheet', 16) + ' ' + e('Excel') + '</button>' +
            (editable ? '<a class="btn btn-add" href="' + addHash + '">' + icon('plus', 16) + ' ' + e('Qo‘shish') + '</a>' : '') +
            '</div></div>' + filters +
            '<div class="card"><div class="card-head"><h2>' + e(title) + '</h2></div><div class="card-body flush">' + table + '</div>' +
            (rows.length > per ? '<div class="card-foot"><span class="muted small">' + FV.num((page - 1) * per + 1) + '–' + FV.num(Math.min(page * per, rows.length)) + ' / ' + FV.num(rows.length) + '</span>' + pager(rows.length, page, per) + '</div>' : '') + '</div>';

        return {
            title: title, icon: mod.icon, nav: navKey(mod, v), html: html,
            mount: function (root) {
                var form = FV.$('[data-filters]', root);
                var apply = function (extra) {
                    var q = {};
                    if (v) q[mod.variant.param] = v;
                    if (form) new FormData(form).forEach(function (val, k) { if (val) q[k] = val; });
                    Object.assign(q, extra || {});
                    if (q.region !== query.region) delete q.district;
                    FV.go('#/' + mod.key + FV.qs(q));
                };
                if (form) {
                    form.addEventListener('submit', function (ev) { ev.preventDefault(); apply(); });
                    form.addEventListener('change', function (ev) { if (ev.target.tagName === 'SELECT' || ev.target.type === 'date') apply(); });
                    var clear = FV.$('[data-clear]', form);
                    if (clear) clear.addEventListener('click', function () { FV.go(listHash(mod, v)); });
                }
                root.addEventListener('click', function (ev) {
                    var pg = ev.target.closest('[data-page]');
                    if (pg && !pg.disabled) { var q = Object.assign({}, query, { page: pg.dataset.page }); FV.go('#/' + mod.key + FV.qs(q)); return; }
                    var del = ev.target.closest('[data-del]');
                    if (del) { removeRecord(mod, Number(del.dataset.del)); return; }
                    if (ev.target.closest('[data-export]')) exportCsv(mod, rows, v);
                    if (ev.target.closest('[data-import]')) importCsv(mod);
                });
            }
        };
    };

    function removeRecord(mod, id, after) {
        var r = FV.db.find(mod.col, id);
        if (!r) return;
        if (mod.col === 'clients' && FV.objectsOfClient(id).length) {
            FV.toast('Bu mijozga bog‘langan baholash obyektlari bor — avval ularni o‘chiring.', 'error');
            return;
        }
        if (mod.col === 'users' && FV.auth.user() && FV.auth.user().id === id) {
            FV.toast('O‘zingizni o‘chira olmaysiz.', 'error');
            return;
        }
        FV.confirm('O‘chirilsinmi?', '«' + FV.titleOf(mod.col, r) + '» butunlay o‘chiriladi.', 'O‘chirish', true).then(function (ok) {
            if (!ok) return;
            FV.db.remove(mod.col, id);
            FV.toast('O‘chirildi.');
            if (after) after(); else FV.render();
        });
    }

    function exportCsv(mod, rows, v) {
        var fields = [];
        mod.sections(v ? (function () { var d = {}; d[mod.variant.param] = v; return d; })() : {}, null).forEach(function (s) {
            (s.fields || []).forEach(function (f) { if (f.type !== 'password') fields.push(f); });
        });
        var head = ['ID'].concat(fields.map(function (f) { return FV.t(f.label); }));
        if (mod.object) head.push(FV.t('Holati'), FV.t('Hisobot raqami'), FV.t('Tekshiruv kodi'));
        head.push(FV.t('Kiritilgan sana'));
        var data = rows.map(function (r) {
            var row = [r.id].concat(fields.map(function (f) { return FV.fields.plain(f, r); }));
            if (mod.object) row.push(FV.t(FV.label(FV.STATUSES, r.status)), r.report_number || '', r.verify_code || '');
            row.push(FV.dateTime(r.created_at));
            return row;
        });
        FV.download(mod.key + '-' + FV.today() + '.csv', FV.csv([head].concat(data)), 'text/csv;charset=utf-8');
        FV.db.log('export', mod.col, null, FV.t(mod.listTitle || mod.title), rows.length + ' ta yozuv');
        FV.db.save();
    }

    /** Katalogni CSV'dan import: ustunlar tartibi mod.csvKeys bo‘yicha (sarlavha qatori bo‘lsa o‘tkaziladi). */
    function importCsv(mod) {
        FV.pickFile('.csv,text/csv').then(function (file) {
            if (!file) return;
            var rows = FV.parseCsv(file.text);
            if (!rows.length) { FV.toast('Fayl bo‘sh.', 'error'); return; }
            var keys = mod.csvKeys;
            var head = rows[0].map(function (h) { return h.trim().toLowerCase(); });
            var byHeader = keys.every(function (k) { return head.indexOf(k) !== -1; });
            var numKey = keys.filter(function (k) { return /price|labor_rate|hours/.test(k); })[0];
            var looksHeader = numKey && rows[0][keys.indexOf(numKey)] !== undefined && !/\d/.test(rows[0][keys.indexOf(numKey)]);
            if (byHeader || looksHeader) rows = rows.slice(1);
            var added = 0;
            rows.forEach(function (r) {
                var rec = {};
                keys.forEach(function (k, i) {
                    var val = byHeader ? r[head.indexOf(k)] : r[i];
                    val = (val || '').trim();
                    rec[k] = /price|labor_rate|hours/.test(k) ? (val ? FV.parseNum(val) : null) : val;
                });
                var nameKey = keys[0];
                if (!rec[nameKey]) return;
                if (rec.unit) { var u = FV.UNITS.find(function (x) { return x[0] === rec.unit || x[1] === rec.unit; }); rec.unit = u ? u[0] : 'pcs'; }
                if (rec.operation) { var o = FV.OPERATIONS.find(function (x) { return x[0] === rec.operation || norm(x[1]) === norm(rec.operation); }); rec.operation = o ? o[0] : 'replace'; }
                FV.db.insert(mod.col, rec, { quiet: true });
                added++;
            });
            FV.db.log('import', mod.col, null, file.name, added + ' ta yozuv');
            FV.db.save();
            FV.toast(added + ' ta yozuv qo‘shildi.');
            FV.render();
        });
    }

    /* ---------------- Forma ---------------- */

    pages.form = function (mod, id, query) {
        if (!FV.can.view(mod)) return pages.denied();
        var existing = id ? FV.db.find(mod.col, id) : null;
        if (id && !existing) return pages.notFound();
        var v = variantOf(mod, existing || query);
        var draft = existing ? JSON.parse(JSON.stringify(existing)) : {};
        if (!existing) {
            if (v) draft[mod.variant.param] = v;
            if (mod.object) {
                draft.status = 'new';
                var me = FV.auth.user();
                if (me && me.role !== 'operator') draft.appraiser_id = me.id;
                if (query.owner) draft.owner_id = Number(query.owner);
            }
        }
        var single = singleOf(mod, v);
        var title = existing ? FV.titleOf(mod.col, existing) + ' — ' + FV.t('tahrirlash') : FV.t(single) + ' — ' + FV.t('qo‘shish');
        var errors = {};

        var sectionsOf = function () { return mod.sections(draft, existing); };
        FV.fields.defaults(sectionsOf(), draft);

        var body = function () {
            if (!FV.can.edit(mod)) {
                return '<div class="note warn">' + icon('lock', 18) + '<span>' + e(FV.auth.readOnly() ? 'Kirish muddatingiz tugagan: tizim faqat ko‘rish uchun ochiq. Administratorga murojaat qiling.' : 'Bu ma’lumotnomani faqat administrator o‘zgartira oladi.') + '</span></div>';
            }
            return '<form data-form novalidate>' + sectionsOf().map(function (s) {
                var inner = s.custom === 'damageLines' ? FV.damage.editor(draft) :
                    '<div class="grid">' + s.fields.map(function (f) { return FV.fields.render(f, draft, errors[f.k]); }).join('') + '</div>';
                return '<div class="card"><div class="card-head"><h2>' + icon(s.icon || 'file-text', 18) + ' ' + e(s.title) + '</h2></div><div class="card-body">' + inner + '</div></div>';
            }).join('') +
                '<div class="form-actions"><a class="btn btn-ghost" href="' + (existing && !mod.catalog && mod.key !== 'users' && mod.key !== 'organizations' ? '#/' + mod.key + '/' + existing.id : listHash(mod, v)) + '">' + e('Bekor qilish') + '</a>' +
                '<button class="btn btn-primary" type="submit">' + icon('check', 16) + ' ' + e('Saqlash') + '</button></div></form>';
        };

        var html = '<div class="page-bar"><a class="back-link" href="' + listHash(mod, v) + '">' + icon('arrow-left', 16) + ' ' + e('Ro‘yxatga qaytish') + '</a>' +
            (mod.object && existing ? ui_status(existing) : '') + '</div><div data-form-wrap>' + body() + '</div>';

        function ui_status(r) { return '<span>' + FV.ui.status(r.status) + (r.report_number ? ' <span class="muted">№ ' + esc(r.report_number) + '</span>' : '') + '</span>'; }

        return {
            title: title, rawTitle: !!existing, icon: mod.icon, nav: navKey(mod, v), html: html,
            mount: function (root) {
                var wrap = FV.$('[data-form-wrap]', root);
                var fieldMap = function () {
                    var m = {};
                    sectionsOf().forEach(function (s) { (s.fields || []).forEach(function (f) { m[f.k] = f; }); });
                    return m;
                };
                var rerender = function (focusName) {
                    var y = window.scrollY;
                    wrap.innerHTML = body();
                    bind();
                    window.scrollTo(0, y);
                    if (focusName) { var el = FV.$('[name="' + focusName + '"]', wrap); if (el) el.focus(); }
                };
                var bind = function () {
                    var form = FV.$('[data-form]', wrap);
                    if (!form) return;
                    FV.$$('[data-landmark]', form).forEach(function (inp) { FV.bindLandmark(inp, draft); });
                    if (mod.damage) FV.damage.bind(form, draft);
                    form.addEventListener('input', function (ev) {
                        var el = ev.target, f = fieldMap()[el.name];
                        if (!f || f.type === 'landmark') return;
                        FV.fields.take(el, f, draft, form);
                        if (f.calc && mod.damage) FV.damage.refresh(form, draft);
                    });
                    form.addEventListener('change', function (ev) {
                        var el = ev.target, f = fieldMap()[el.name];
                        if (!f || f.type === 'landmark') return;
                        FV.fields.take(el, f, draft, form);
                        if (f.cadastral) { draft[f.k] = FV.formatCadastral(draft[f.k]); el.value = draft[f.k]; }
                        if (f.type === 'money' && draft[f.k] !== null) el.value = FV.num(draft[f.k], 2);
                        if (f.type === 'carModel' && mod.damage) FV.damage.pickModel(draft);
                        if (f.rerender || f.type === 'region' || f.type === 'district') rerender(el.name);
                    });
                    var rec = FV.$('[data-reconcile]', form);
                    if (rec) rec.addEventListener('click', function () {
                        var vals = FV.APPROACHES.filter(function (a) { return (draft.approaches || []).indexOf(a[0]) !== -1 && draft[a[2]]; }).map(function (a) { return draft[a[2]]; });
                        if (!vals.length) { FV.toast('Avval yondashuvlar bo‘yicha qiymatlarni kiriting.', 'error'); return; }
                        var avg = vals.reduce(function (s, x) { return s + x; }, 0) / vals.length;
                        draft.market_value = avg >= 1e9 ? Math.round(avg / 1e6) * 1e6 : Math.round(avg / 1e3) * 1e3;
                        FV.$('[name="market_value"]', form).value = FV.num(draft.market_value, 2);
                    });
                    form.addEventListener('submit', function (ev) {
                        ev.preventDefault();
                        save();
                    });
                };
                var save = function () {
                    errors = FV.fields.validate(sectionsOf(), draft);
                    var hookErr = mod.key === 'users' ? userCheck(draft, existing) : null;
                    if (hookErr) errors[hookErr[0]] = hookErr[1];
                    if (mod.damage && !(draft.items || []).some(function (i) { return i.name; })) errors._items = 'Kamida bitta qator kiriting';
                    if (Object.keys(errors).length) {
                        rerender();
                        var first = FV.$('.field.bad, [data-items-error]', wrap);
                        if (first) { first.scrollIntoView({ block: 'center' }); var inp = FV.$('input,select,textarea', first); if (inp) inp.focus(); }
                        FV.toast('Formada xatolar bor — belgilangan maydonlarni tekshiring.', 'error');
                        return;
                    }
                    var rec = Object.assign({}, draft);
                    if (mod.key === 'users') {
                        if (rec.new_password) rec.password = FV.hashPassword(rec.new_password);
                        delete rec.new_password;
                        rec.email = String(rec.email).trim().toLowerCase();
                    }
                    if (mod.object) {
                        if (!rec.verify_code) rec.verify_code = FV.verifyCode();
                        if (mod.damage) {
                            rec.items = (rec.items || []).filter(function (i) { return i.name; });
                            var t = FV.damageTotals(rec);
                            rec.approaches = ['cost'];
                            rec.value_cost = rec.market_value = t.total;
                        }
                    }
                    var saved;
                    if (existing) {
                        delete rec.id;
                        saved = FV.db.update(mod.col, existing.id, rec);
                        FV.toast('O‘zgarishlar saqlandi.');
                    } else {
                        saved = FV.db.insert(mod.col, rec);
                        FV.toast(singleOf(mod, v) + ' ' + FV.t('qo‘shildi.'));
                    }
                    if (mod.key === 'users' && FV.auth.user() && saved.id === FV.auth.user().id) FV.renderShell();
                    FV.go(mod.catalog || mod.key === 'users' || mod.key === 'organizations' ? listHash(mod, v) : '#/' + mod.key + '/' + saved.id);
                };
                bind();
            }
        };
    };

    function userCheck(d, existing) {
        var login = String(d.email || '').trim().toLowerCase();
        var dup = FV.db.all('users').some(function (u) { return u.email.toLowerCase() === login && (!existing || u.id !== existing.id); });
        if (dup) return ['email', 'Bu login band'];
        var me = FV.auth.user();
        if (existing && me && existing.id === me.id && (d.role !== 'admin' || !d.active)) return ['role', 'O‘zingizning administrator huquqingizni olib tashlay olmaysiz'];
        return null;
    }

    /* ---------------- Holat bosqichlari (workflow) ---------------- */

    var FLOW = {
        new: [['in_progress', 'Ishni boshlash', 'btn-primary', 'chevron-right'], ['cancelled', 'Bekor qilish', 'btn-danger', 'x']],
        in_progress: [['review', 'Tasdiqlashga yuborish', 'btn-warn', 'send'], ['cancelled', 'Bekor qilish', 'btn-danger', 'x']],
        review: [['completed', 'Tasdiqlash va yakunlash', 'btn-ok', 'check-check', true], ['in_progress', 'Qayta ishlashga qaytarish', 'btn-ghost', 'undo-2']],
        completed: [['in_progress', 'Qayta ochish', 'btn-ghost', 'rotate-ccw', true]],
        cancelled: [['new', 'Tiklash', 'btn-ghost', 'rotate-ccw']]
    };

    function changeStatus(mod, r, to) {
        if ((to === 'review' || to === 'completed') && !r.market_value) {
            FV.toast('Avval yakuniy bozor qiymatini kiriting.', 'error');
            return;
        }
        var label = FV.label(FV.STATUSES, to);
        FV.confirm('Holat o‘zgartirilsinmi?', '«' + FV.titleOf(mod.col, r) + '» → ' + FV.t(label), 'Ha, o‘zgartirish', to === 'cancelled').then(function (ok) {
            if (!ok) return;
            var patch = { status: to };
            if (to === 'completed') {
                patch.completed_at = FV.now();
                if (!r.report_number) patch.report_number = FV.db.nextReportNumber();
            }
            if (r.status === 'completed' && to !== 'completed') patch.completed_at = null;
            FV.db.update(mod.col, r.id, patch, { action: 'status', details: FV.label(FV.STATUSES, r.status) + ' → ' + label });
            FV.toast(to === 'completed' ? FV.t('Yakunlandi. Hisobot raqami') + ': ' + FV.db.find(mod.col, r.id).report_number : 'Holat o‘zgartirildi.');
            FV.render();
        });
    }

    function workflowCard(mod, r) {
        var order = ['new', 'in_progress', 'review', 'completed'];
        var cur = order.indexOf(r.status);
        var steps = '<ol class="steps">' + order.map(function (s, i) {
            var cls = r.status === 'cancelled' ? (i === 0 ? 'cancel' : '') : i < cur || r.status === 'completed' ? 'done' : i === cur ? 'cur' : '';
            return '<li class="' + cls + '">' + e(FV.label(FV.STATUSES, s)) + '</li>';
        }).join('') + '</ol>';
        var canEdit = FV.can.edit(mod);
        var buttons = canEdit ? (FLOW[r.status] || []).filter(function (b) { return !b[4] || FV.can.approve(); }).map(function (b) {
            return '<button class="btn btn-sm ' + b[2] + '" data-flow="' + b[0] + '">' + icon(b[3], 15) + ' ' + e(b[1]) + '</button>';
        }).join('') : '';
        var waiting = r.status === 'review' && !FV.can.approve() ? '<p class="muted small" style="margin:8px 0 0">' + e('Administrator tasdiqlashini kutmoqda.') + '</p>' : '';
        return '<div class="card"><div class="card-head"><h2>' + icon('list-checks', 18) + ' ' + e('Holati') + '</h2><span class="spacer"></span>' + FV.ui.status(r.status) + '</div><div class="card-body">' + steps +
            (r.status === 'cancelled' ? '<p class="center muted small">' + e('Bekor qilingan') + '</p>' : '') +
            (buttons ? '<div class="page-actions" style="margin-top:14px">' + buttons + '</div>' : '') + waiting + '</div></div>';
    }

    function valueCard(r, mod) {
        var usd = FV.ui.usd(r.market_value);
        var list = FV.APPROACHES.filter(function (a) { return (r.approaches || []).indexOf(a[0]) !== -1; }).map(function (a) {
            return '<div><span class="muted">' + e(a[1]) + '</span><b class="nowrap">' + (r[a[2]] ? FV.money(r[a[2]]) : '<span class="muted">' + e('Hisoblanmagan') + '</span>') + '</b></div>';
        }).join('');
        return '<div class="card"><div class="card-head"><h2>' + icon('banknote', 18) + ' ' + e(mod.damage ? 'Zarar summasi' : 'Bozor qiymati') + '</h2></div><div class="card-body"><div class="value-box"><div class="big">' + (r.market_value ? FV.money(r.market_value) : '—') + '</div>' +
            (usd ? '<div class="muted">≈ ' + FV.num(usd) + ' USD (' + e('MB kursi') + ')</div>' : '') + '</div>' +
            (list ? '<div class="value-list">' + list + '</div>' : '') + '</div></div>';
    }

    function contractCard(r) {
        var vat = Number(FV.db.settings().vat) || 0;
        var withVat = FV.ui.withVat(r.service_fee);
        var debt = Math.max(0, withVat - (Number(r.paid_amount) || 0));
        return '<div class="card"><div class="card-head"><h2>' + icon('file-text', 18) + ' ' + e('Shartnoma va to‘lov') + '</h2><span class="spacer"></span>' + FV.ui.paid(r) + '</div><div class="card-body"><div class="value-list" style="margin:0">' +
            '<div><span class="muted">' + e('Shartnoma') + '</span><b>' + (r.contract_number ? esc(r.contract_number) + ' · ' + FV.date(r.contract_date) : '—') + '</b></div>' +
            '<div><span class="muted">' + e('Xizmat narxi') + '</span><b>' + FV.money(r.service_fee || 0) + '</b></div>' +
            '<div><span class="muted">' + e('QQS bilan') + ' (' + vat + '%)</span><b>' + FV.money(withVat) + '</b></div>' +
            '<div><span class="muted">' + e('To‘langan') + '</span><b>' + FV.money(r.paid_amount || 0) + '</b></div>' +
            (debt ? '<div><span class="muted">' + e('Qarzdorlik') + '</span><b style="color:var(--bad)">' + FV.money(debt) + '</b></div>' : '') +
            '<div><span class="muted">' + e('Hisobot raqami') + '</span><b>' + esc(r.report_number || '—') + '</b></div>' +
            '<div><span class="muted">' + e('Tekshiruv kodi') + '</span><b>' + esc(r.verify_code || '—') + '</b></div>' +
            '</div></div></div>';
    }

    function historyCard(col, id) {
        var acts = FV.db.all('activity').filter(function (a) { return a.subject === col && a.subject_id === id; }).slice(-15).reverse();
        return '<div class="card"><div class="card-head"><h2>' + icon('history', 18) + ' ' + e('Tarixi') + '</h2></div><div class="card-body">' +
            (acts.length ? '<ul class="timeline">' + acts.map(function (a) {
                return '<li><span><b>' + esc(a.user_name) + '</b> — ' + e(FV.label(FV.ACTIONS, a.action).toLowerCase()) + (a.details ? ' <span class="muted">(' + e(a.details) + ')</span>' : '') + '<span class="when" style="display:block">' + FV.dateTime(a.at) + '</span></span></li>';
            }).join('') + '</ul>' : '<p class="muted" style="margin:0">' + e('Hozircha yozuvlar yo‘q.') + '</p>') + '</div></div>';
    }

    function detailsHtml(sections, r, skip) {
        return sections.filter(function (s) { return !s.custom && skip.indexOf(s.title) === -1; }).map(function (s) {
            var rows = s.fields.filter(function (f) { return FV.fields.visible(f, r) && f.type !== 'password'; }).map(function (f) {
                return '<div class="detail' + (f.span ? ' span2' : '') + '"><dt>' + e(f.label) + '</dt><dd>' + FV.fields.display(f, r) + '</dd></div>';
            }).join('');
            return '<div class="card"><div class="card-head"><h2>' + icon(s.icon || 'file-text', 18) + ' ' + e(s.title) + '</h2></div><div class="card-body"><dl class="detail-grid" style="margin:0">' + rows + '</dl></div></div>';
        }).join('');
    }

    /* ---------------- Ko‘rish ---------------- */

    pages.show = function (mod, id) {
        if (!FV.can.view(mod)) return pages.denied();
        var r = FV.db.find(mod.col, id);
        if (!r) return pages.notFound();
        var v = variantOf(mod, r);
        var sections = mod.sections(r, r);
        var editable = FV.can.edit(mod);
        var actions = '<div class="page-actions">' +
            (mod.object ? '<a class="btn btn-ghost" href="#/' + mod.key + '/' + r.id + '/print">' + icon('printer', 16) + ' ' + e('Ma’lumotnoma') + '</a>' : '') +
            (mod.col === 'clients' && editable ? '<div class="dropdown" data-dd><button class="btn btn-add" data-dd-toggle>' + icon('plus', 16) + ' ' + e('Obyekt qo‘shish') + ' ' + icon('chevron-down', 14) + '</button><div class="dropdown-menu" hidden>' +
                [['real-estates?kind=nonresidential', 'Noturar joy'], ['real-estates?kind=residential', 'Turar joy'], ['assets', 'Mol-mulk'], ['vehicles', 'Avtotransport'], ['damage-cases', 'Zarar hisob-kitobi'], ['other-assets', 'Boshqa mol-mulk']].map(function (o) {
                    var parts = o[0].split('?');
                    return '<a class="dropdown-item" href="#/' + parts[0] + '/new?' + (parts[1] ? parts[1] + '&' : '') + 'owner=' + r.id + '">' + e(o[1]) + '</a>';
                }).join('') + '</div></div>' : '') +
            (editable ? '<a class="btn" href="#/' + mod.key + '/' + r.id + '/edit">' + icon('pencil', 16) + ' ' + e('Tahrirlash') + '</a><button class="btn btn-danger" data-delete>' + icon('trash-2', 16) + ' ' + e('O‘chirish') + '</button>' : '') +
            '</div>';
        var bar = '<div class="page-bar"><a class="back-link" href="' + listHash(mod, v) + '">' + icon('arrow-left', 16) + ' ' + e('Ro‘yxatga qaytish') + '</a>' + actions + '</div>';
        var html;

        if (mod.object) {
            var main = detailsHtml(sections, r, ['Shartnoma va to‘lov', 'Baholash']) + (mod.damage ? FV.damage.view(r) : detailsHtml(sections, r, sections.map(function (s) { return s.title; }).filter(function (t) { return t !== 'Baholash'; })));
            var notes = r.notes ? '<div class="card"><div class="card-head"><h2>' + icon('info', 18) + ' ' + e('Izoh') + '</h2></div><div class="card-body">' + esc(r.notes).replace(/\n/g, '<br>') + '</div></div>' : '';
            html = bar + '<div class="two-col"><div>' + main + notes + '</div><div>' + workflowCard(mod, r) + valueCard(r, mod) + contractCard(r) + historyCard(mod.col, r.id) + '</div></div>';
        } else if (mod.col === 'clients') {
            var objs = FV.objectsOfClient(r.id).sort(function (a, b) { return b.created_at < a.created_at ? -1 : 1; });
            var total = objs.reduce(function (s, o) { return s + (o.status === 'completed' ? Number(o.market_value) || 0 : 0); }, 0);
            var objTable = objs.length ? '<div class="table-wrap"><table class="tbl"><thead><tr><th>' + e('Turi') + '</th><th>' + e('Obyekt') + '</th><th>' + e('Roli') + '</th><th>' + e('Holati') + '</th><th class="num">' + e('Bozor qiymati') + '</th><th>' + e('Sana') + '</th></tr></thead><tbody>' +
                objs.map(function (o) {
                    return '<tr><td><span class="nowrap">' + icon(o._m.icon, 15) + ' ' + e(o._m.label) + '</span></td><td><a class="title-cell" href="#/' + o._m.key + '/' + o.id + '">' + esc(FV.titleOf(o._m.col, o)) + '</a></td><td>' + e(o.owner_id === r.id ? 'Mulk egasi' : 'Buyurtmachi') + '</td><td>' + FV.ui.status(o.status) + '</td><td class="num">' + FV.ui.value(o.market_value) + '</td><td>' + FV.date(o.created_at) + '</td></tr>';
                }).join('') + '</tbody></table></div>' : '<div class="empty">' + icon('inbox', 36) + e('Bu mijozning baholash obyektlari yo‘q.') + '</div>';
            html = bar + '<div class="two-col"><div>' + detailsHtml(sections, r, []) + '</div><div>' +
                '<div class="card"><div class="card-body"><div style="display:flex;gap:14px;align-items:center"><span class="avatar" style="width:52px;height:52px;font-size:18px">' + esc(FV.initials(FV.ui.clientName(r))) + '</span><div><b style="font-size:16px">' + esc(FV.ui.clientName(r)) + '</b><div class="muted">' + e(FV.label(FV.CLIENT_TYPES, r.type)) + '</div></div></div>' +
                '<div class="value-list"><div><span class="muted">' + e('Obyektlar soni') + '</span><b>' + objs.length + '</b></div><div><span class="muted">' + e('Yakunlanganlar qiymati') + '</span><b>' + FV.money(total) + '</b></div><div><span class="muted">' + e('Kiritilgan') + '</span><b>' + FV.dateTime(r.created_at) + '</b></div><div><span class="muted">' + e('Kim kiritgan') + '</span><b>' + esc(FV.ui.userName(r.created_by) || '—') + '</b></div></div></div></div>' +
                historyCard('clients', r.id) + '</div></div>' +
                '<div class="card"><div class="card-head"><h2>' + icon('layers', 18) + ' ' + e('Mijozning obyektlari') + ' <span class="muted">(' + objs.length + ')</span></h2></div><div class="card-body flush">' + objTable + '</div></div>';
        } else {
            html = bar + detailsHtml(sections, r, []) + historyCard(mod.col, r.id);
        }

        return {
            title: FV.titleOf(mod.col, r), rawTitle: true, icon: mod.icon, nav: navKey(mod, v), html: html,
            mount: function (root) {
                root.addEventListener('click', function (ev) {
                    var fl = ev.target.closest('[data-flow]');
                    if (fl) { changeStatus(mod, FV.db.find(mod.col, r.id), fl.dataset.flow); return; }
                    if (ev.target.closest('[data-delete]')) removeRecord(mod, r.id, function () { FV.go(listHash(mod, v)); });
                    var dd = ev.target.closest('[data-dd-toggle]');
                    if (dd) { var menu = dd.parentNode.querySelector('.dropdown-menu'); menu.hidden = !menu.hidden; }
                });
            }
        };
    };

    /* ---------------- Ma’lumotnoma (chop etish) ---------------- */

    pages.print = function (mod, id) {
        var r = FV.db.find(mod.col, id);
        if (!r || !mod.object) return pages.notFound();
        var s = FV.db.settings();
        var v = variantOf(mod, r);
        var owner = FV.ui.client(r.owner_id);
        var row = function (k, val) { return '<tr><td>' + e(k) + '</td><td><b>' + val + '</b></td></tr>'; };
        var usd = FV.ui.usd(r.market_value);
        var approaches = FV.APPROACHES.filter(function (a) { return (r.approaches || []).indexOf(a[0]) !== -1; });
        var html = '<div class="page-bar no-print"><a class="back-link" href="#/' + mod.key + '/' + r.id + '">' + icon('arrow-left', 16) + ' ' + e('Obyektga qaytish') + '</a><button class="btn btn-primary" data-print>' + icon('printer', 16) + ' ' + e('Chop etish') + '</button></div>' +
            (r.status !== 'completed' ? '<div class="note warn no-print">' + icon('triangle-alert', 18) + '<span>' + e('Obyekt hali yakunlanmagan — ma’lumotnoma qoralama sifatida chiqadi.') + '</span></div>' : '') +
            '<div class="doc"><div class="head"><div><b>' + esc(s.legal_name) + '</b><br>' + e('STIR') + ': ' + esc(s.inn) + '<br>' + esc(s.address) + '<br>' + esc(s.phone) + ' · ' + esc(s.email) + '</div>' +
            '<div class="right">' + e('Litsenziya') + ': ' + esc(s.license_number) + '<br>' + FV.date(s.license_date) + '</div></div>' +
            '<h2>' + e('Baholash natijalari to‘g‘risida ma’lumotnoma') + '</h2><table>' +
            row('Hisobot raqami', esc(r.report_number || '—')) +
            row('Hisobot sanasi', r.completed_at ? FV.date(r.completed_at) : '—') +
            row('Baholash obyekti', esc(FV.titleOf(mod.col, r)) + ' <span style="font-weight:400">(' + e(v ? vinfo(mod, v).single : mod.single) + ')</span>') +
            (r.cadastral_number ? row('Kadastr raqami', esc(r.cadastral_number)) : '') +
            (r.plate_number ? row('Davlat raqami', esc(r.plate_number)) : '') +
            row('Manzil', FV.ui.address(r) || '—') +
            row('Mulk egasi', esc(owner ? FV.ui.clientName(owner) : '—')) +
            row('Baholash maqsadi', e(FV.label(FV.PURPOSES, r.purpose))) +
            row('Baholash sanasi', FV.date(r.valuation_date)) +
            row('Qo‘llangan yondashuvlar', approaches.map(function (a) { return e(a[1]) + (r[a[2]] ? ': ' + FV.money(r[a[2]]) : ''); }).join('<br>') || '—') +
            row(mod.damage ? 'Yetkazilgan zarar summasi' : 'Yakuniy bozor qiymati', (r.market_value ? FV.money(r.market_value) : '—') + (r.market_value ? '<br><span style="font-weight:400">(' + esc(FV.numberToWords(Math.round(r.market_value))) + ' ' + e('so‘m') + ')</span>' : '') + (usd ? '<br><span style="font-weight:400">≈ ' + FV.num(usd) + ' USD</span>' : '')) +
            row('Baholovchi', esc(FV.ui.userName(r.appraiser_id) || '—')) +
            '</table><div class="sign"><span>' + e('Direktor') + ': ________________ ' + esc(s.director) + '</span><span>' + e('M.O‘.') + '</span></div>' +
            '<p class="code">' + e('Tekshiruv kodi') + ': <b>' + esc(r.verify_code) + '</b></p></div>';
        return {
            title: 'Ma’lumotnoma', icon: 'printer', nav: navKey(mod, v), html: html,
            mount: function (root) {
                FV.$('[data-print]', root).addEventListener('click', function () {
                    FV.db.log('print', mod.col, r.id, FV.titleOf(mod.col, r));
                    FV.db.save();
                    window.print();
                });
            }
        };
    };

    /* ---------------- Raqamni so‘z bilan (ma’lumotnoma uchun) ---------------- */

    FV.numberToWords = function (n) {
        var ones = ['', 'bir', 'ikki', 'uch', 'to‘rt', 'besh', 'olti', 'yetti', 'sakkiz', 'to‘qqiz'];
        var tens = ['', 'o‘n', 'yigirma', 'o‘ttiz', 'qirq', 'ellik', 'oltmish', 'yetmish', 'sakson', 'to‘qson'];
        var scales = ['', 'ming', 'million', 'milliard', 'trillion'];
        if (!n) return 'nol';
        var three = function (x) {
            var h = Math.floor(x / 100), t = Math.floor(x % 100 / 10), o = x % 10, out = [];
            if (h) out.push(ones[h] + ' yuz');
            if (t) out.push(tens[t]);
            if (o) out.push(ones[o]);
            return out.join(' ');
        };
        var parts = [], i = 0;
        while (n > 0) {
            var chunk = n % 1000;
            if (chunk) parts.unshift(three(chunk) + (scales[i] ? ' ' + scales[i] : ''));
            n = Math.floor(n / 1000);
            i++;
        }
        return FV.t(parts.join(' '));
    };
})();
