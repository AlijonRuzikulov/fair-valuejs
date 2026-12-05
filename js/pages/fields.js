/*
 * Forma maydonlari: chizish, qiymatni o‘qish, tekshirish va ko‘rsatish.
 * Maydon ta’rifi (FV.F): { k, label, type, req, options, span, hint, ph, def,
 *   min, max, maxlength, pattern, upper, lower, show(draft), rerender }.
 */
(function () {
    'use strict';

    var FV = window.FV;
    var esc = FV.esc, e = FV.e;

    /* ---------------- Ro‘yxatlar ---------------- */

    function opts(f, d) {
        var list = typeof f.options === 'function' ? f.options(d) : (f.options || []);
        return list.map(function (o) { return Array.isArray(o) ? o : [o, o]; });
    }

    FV.regionNames = function () { return (window.FV_REGIONS || []).map(function (r) { return r.name; }); };
    FV.districtNames = function (region) {
        var r = (window.FV_REGIONS || []).find(function (x) { return x.name === region; });
        return r ? r.districts.map(function (d) { return d.name; }) : [];
    };

    function dynamicOptions(f, d) {
        switch (f.type) {
            case 'region': return FV.regionNames().map(function (n) { return [n, FV.name(n)]; });
            case 'district': return FV.districtNames(d.region).map(function (n) { return [n, FV.name(n)]; });
            case 'appraiser':
                return FV.db.all('users').filter(function (u) { return (u.active && u.role !== 'operator') || u.id === d[f.k]; })
                    .map(function (u) { return [u.id, u.name + ' — ' + FV.t(FV.label(FV.ROLES, u.role))]; });
            case 'organization':
                return FV.db.all('organizations').filter(function (o) { return o.active || o.id === d[f.k]; }).map(function (o) { return [o.id, o.name]; });
            case 'carModel':
                return FV.db.all('car_models').slice().sort(function (a, b) { return (a.brand + a.model).localeCompare(b.brand + b.model); })
                    .map(function (m) { return [m.id, m.brand + ' ' + m.model + (m.years ? ' (' + m.years + ')' : '')]; });
            default: return opts(f, d).map(function (o) { return [o[0], FV.t(o[1])]; });
        }
    }

    function clientSelect(f, d) {
        var all = FV.db.all('clients').slice().sort(function (a, b) { return FV.ui.clientName(a).localeCompare(FV.ui.clientName(b)); });
        var group = function (type, label) {
            var items = all.filter(function (c) { return c.type === type; });
            if (!items.length) return '';
            return '<optgroup label="' + e(label) + '">' + items.map(function (c) {
                var extra = type === 'legal' ? (c.inn ? ' · ' + FV.t('STIR') + ' ' + c.inn : '') : (c.passport_series ? ' · ' + c.passport_series + ' ' + (c.passport_number || '') : '');
                return '<option value="' + c.id + '"' + (Number(d[f.k]) === c.id ? ' selected' : '') + '>' + esc(FV.ui.clientName(c) + extra) + '</option>';
            }).join('') + '</optgroup>';
        };
        return '<select class="inp" id="f-' + f.k + '" name="' + f.k + '"><option value="">' + e('— Tanlang —') + '</option>' +
            group('individual', 'Jismoniy shaxslar') + group('legal', 'Yuridik shaxslar') + '</select>';
    }

    /* ---------------- Formatlash ---------------- */

    /** Kadastr raqami: 10:01:05:01:02:0123 (guruhlar 2-2-2-2-2-4-4-3), 19 raqam — yer uchastkasi …:FFFFF/ZZZZ. */
    FV.formatCadastral = function (v) {
        var digits = String(v || '').replace(/\D/g, '');
        if (!digits) return '';
        if (digits.length === 19) {
            var head = digits.slice(0, 10).match(/.{1,2}/g).join(':');
            return head + ':' + digits.slice(10, 15) + '/' + digits.slice(15);
        }
        var groups = [2, 2, 2, 2, 2, 4, 4, 3], out = [], at = 0;
        for (var g = 0; g < groups.length && at < digits.length; g++) { out.push(digits.substr(at, groups[g])); at += groups[g]; }
        return out.join(':');
    };

    var moneyText = function (v) { return v === null || v === undefined || v === '' ? '' : FV.num(v, 2); };

    /* ---------------- Chizish ---------------- */

    function control(f, d) {
        var v = d[f.k];
        var id = 'f-' + f.k;
        var base = ' class="inp" id="' + id + '" name="' + f.k + '"';
        var attrs = (f.ph ? ' placeholder="' + e(f.ph) + '"' : '') + (f.maxlength ? ' maxlength="' + f.maxlength + '"' : '') + (f.req ? ' aria-required="true"' : '');
        switch (f.type) {
            case 'textarea':
                return '<textarea' + base + attrs + ' rows="3">' + esc(v) + '</textarea>';
            case 'date':
                return '<input type="date"' + base + ' value="' + esc(v || '') + '">';
            case 'number': case 'int':
                return '<input type="text" inputmode="' + (f.type === 'int' ? 'numeric' : 'decimal') + '"' + base + attrs + ' value="' + esc(v === null || v === undefined ? '' : String(v).replace('.', ',')) + '">';
            case 'money':
                return '<div class="input-group"><input type="text" inputmode="decimal" data-money' + base + attrs + ' value="' + esc(moneyText(v)) + '"><span class="addon">' + e('so‘m') + '</span></div>';
            case 'password':
                return '<input type="password" autocomplete="new-password"' + base + attrs + ' value="' + esc(v || '') + '">';
            case 'check':
                return '<label class="chk"><input type="checkbox" id="' + id + '" name="' + f.k + '"' + (v ? ' checked' : '') + '> ' + e(f.label) + '</label>';
            case 'checks':
                var arr = Array.isArray(v) ? v : [];
                return '<div class="checks" role="group" aria-labelledby="l-' + f.k + '">' + opts(f, d).map(function (o) {
                    return '<label class="chk"><input type="checkbox" name="' + f.k + '" value="' + esc(o[0]) + '"' + (arr.indexOf(o[0]) !== -1 ? ' checked' : '') + '> ' + e(o[1]) + '</label>';
                }).join('') + '</div>';
            case 'client':
                return clientSelect(f, d);
            case 'landmark':
                return '<div class="combo"><input type="text"' + base + ' autocomplete="off" role="combobox" aria-expanded="false" aria-autocomplete="list" data-landmark value="' + esc(v ? FV.name(v) : '') + '" placeholder="' + e(d.district ? 'Mo‘ljalni yozing yoki ro‘yxatdan tanlang' : 'Avval tumanni tanlang') + '"><ul class="combo-list" role="listbox" hidden></ul></div>';
            case 'select': case 'region': case 'district': case 'appraiser': case 'organization': case 'carModel':
                var list = dynamicOptions(f, d);
                var cur = v === null || v === undefined ? '' : String(v);
                return '<select' + base + (f.type === 'district' && !d.region ? ' disabled' : '') + '><option value="">' + e(f.type === 'district' && !d.region ? 'Avval viloyatni tanlang' : '— Tanlang —') + '</option>' +
                    list.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(o[0]) === cur ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select>';
            default:
                var type = f.type === 'email' ? 'email' : f.type === 'tel' ? 'tel' : 'text';
                return '<input type="' + type + '"' + base + attrs + (f.cadastral ? ' data-cadastral' : '') + ' value="' + esc(v || '') + '">';
        }
    }

    FV.fields = {
        visible: function (f, d) { return !f.show || f.show(d); },

        render: function (f, d, err) {
            if (!FV.fields.visible(f, d)) return '';
            var label = f.type === 'check' ? '' : '<label id="l-' + f.k + '" for="f-' + f.k + '">' + e(f.label) + (f.req ? ' <span class="req">*</span>' : '') + '</label>';
            var extra = '';
            if (f.reconcile) extra = '<button type="button" class="btn btn-ghost btn-sm" data-reconcile style="justify-self:start">' + FV.icon('scale', 14) + ' ' + e('Yondashuvlar o‘rtachasini olish') + '</button>';
            return '<div class="field' + (f.span ? ' span2' : '') + (err ? ' bad' : '') + '" data-field="' + f.k + '">' + label + control(f, d) +
                (err ? '<span class="err">' + e(err) + '</span>' : f.hint ? '<span class="hint">' + e(f.hint) + '</span>' : '') + extra + '</div>';
        },

        defaults: function (sections, d) {
            sections.forEach(function (s) {
                (s.fields || []).forEach(function (f) {
                    if (d[f.k] === undefined && f.def !== undefined) d[f.k] = typeof f.def === 'function' ? f.def() : f.def;
                });
            });
            return d;
        },

        /** Maydondagi qiymatni draft'ga yozadi. */
        take: function (el, f, d, form) {
            var raw = el.value;
            switch (f.type) {
                case 'checks':
                    d[f.k] = FV.$$('input[name="' + f.k + '"]:checked', form).map(function (x) { return x.value; });
                    break;
                case 'check': d[f.k] = el.checked; break;
                case 'number': case 'money':
                    d[f.k] = String(raw).trim() === '' ? null : FV.parseNum(raw); break;
                case 'int':
                    d[f.k] = String(raw).trim() === '' ? null : Math.round(FV.parseNum(raw)); break;
                case 'client': case 'appraiser': case 'organization': case 'carModel':
                    d[f.k] = raw ? Number(raw) : null; break;
                case 'region':
                    if (d.region !== raw) { d.district = ''; d.landmark = ''; }
                    d[f.k] = raw; break;
                case 'district':
                    if (d.district !== raw) d.landmark = '';
                    d[f.k] = raw; break;
                default:
                    if (f.upper) { raw = raw.toUpperCase(); if (el.value !== raw) el.value = raw; }
                    if (f.lower) raw = raw.toLowerCase();
                    d[f.k] = raw;
            }
        },

        validate: function (sections, d) {
            var errors = {};
            sections.forEach(function (s) {
                (s.fields || []).forEach(function (f) {
                    if (!FV.fields.visible(f, d)) return;
                    var v = d[f.k];
                    var empty = v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length);
                    if (f.req && empty) { errors[f.k] = 'To‘ldirilishi shart'; return; }
                    if (empty) return;
                    if (f.type === 'email' && !/^\S+@\S+\.\S+$/.test(v)) errors[f.k] = 'E-mail noto‘g‘ri';
                    else if (f.pattern && !new RegExp('^' + f.pattern + '$').test(String(v).replace(/\s/g, ''))) errors[f.k] = 'Format noto‘g‘ri' + (f.hint ? ' (' + f.hint + ')' : '');
                    else if ((f.type === 'number' || f.type === 'int' || f.type === 'money') && v < 0) errors[f.k] = 'Manfiy bo‘lmasin';
                    else if (f.max !== undefined && (f.type === 'number' || f.type === 'int') && v > f.max) errors[f.k] = 'Ko‘pi bilan ' + f.max;
                    else if (f.min !== undefined && (f.type === 'number' || f.type === 'int') && v < f.min) errors[f.k] = 'Kamida ' + f.min;
                    else if (f.type === 'password' && String(v).length < 8) errors[f.k] = 'Kamida 8 ta belgi';
                });
            });
            return errors;
        },

        /** Ko‘rish sahifasi uchun qiymat (HTML). */
        display: function (f, r) {
            var v = r[f.k];
            var dash = '<span class="muted">—</span>';
            if (v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length)) return f.type === 'check' ? e('Yo‘q') : dash;
            switch (f.type) {
                case 'money': return FV.money(v);
                case 'number': return FV.num(v, 2);
                case 'int': return /year/.test(f.k) ? esc(v) : FV.num(v);
                case 'date': return FV.date(v);
                case 'check': return v ? e('Ha') : e('Yo‘q');
                case 'checks': return opts(f, r).filter(function (o) { return v.indexOf(o[0]) !== -1; }).map(function (o) { return e(o[1]); }).join(', ');
                case 'select': return e(FV.label(opts(f, r), v));
                case 'client': return FV.ui.clientLink(v);
                case 'appraiser': return esc(FV.ui.userName(v)) || dash;
                case 'organization': var o = FV.db.find('organizations', v); return o ? esc(o.name) : dash;
                case 'carModel': return esc(FV.ui.carModelName(v)) || dash;
                case 'region': case 'district': case 'landmark': return esc(FV.name(v));
                case 'password': return '••••••••';
                case 'textarea': return esc(v).replace(/\n/g, '<br>');
                default: return esc(v);
            }
        },

        /** CSV uchun oddiy matn. */
        plain: function (f, r) {
            var v = r[f.k];
            if (v === null || v === undefined) return '';
            switch (f.type) {
                case 'checks': return opts(f, r).filter(function (o) { return (v || []).indexOf(o[0]) !== -1; }).map(function (o) { return FV.t(o[1]); }).join(', ');
                case 'select': return FV.t(FV.label(opts(f, r), v));
                case 'client': return FV.ui.clientName(FV.ui.client(v));
                case 'appraiser': return FV.ui.userName(v);
                case 'organization': var o = FV.db.find('organizations', v); return o ? o.name : '';
                case 'carModel': return FV.ui.carModelName(v);
                case 'date': return FV.date(v);
                case 'check': return v ? FV.t('Ha') : FV.t('Yo‘q');
                case 'password': return '';
                case 'money': case 'number': return String(v).replace('.', ',');
                default: return String(v);
            }
        }
    };

    /* ---------------- Mo‘ljallar (combobox) ---------------- */

    var lmPromise = null;
    FV.loadLandmarks = function () {
        if (window.FV_LANDMARKS) return Promise.resolve(window.FV_LANDMARKS);
        if (!lmPromise) {
            lmPromise = new Promise(function (resolve) {
                var s = document.createElement('script');
                s.src = 'js/data/landmarks.js';
                s.onload = function () { resolve(window.FV_LANDMARKS || {}); };
                s.onerror = function () { resolve({}); };
                document.head.appendChild(s);
            });
        }
        return lmPromise;
    };

    /** Mo‘ljal maydonini jonlantiradi: yozilganda ro‘yxat toraytiriladi (lotin/kirill), ↑↓ Enter Esc. */
    FV.bindLandmark = function (input, d) {
        var list = input.parentNode.querySelector('.combo-list');
        var items = [], hi = -1;
        var norm = function (s) { return FV.toLatin(String(s)).toLowerCase().replace(/[‘’'ʻ`]/g, ''); };
        var all = function () {
            var lm = window.FV_LANDMARKS || {};
            return (lm[d.region] && lm[d.region][d.district]) || [];
        };
        var draw = function () {
            var q = norm(input.value.trim());
            var src = all();
            items = (q ? src.filter(function (n) { return norm(n).indexOf(q) !== -1; }) : src).slice(0, 200);
            hi = -1;
            list.innerHTML = items.length ? items.map(function (n, i) { return '<li role="option" data-i="' + i + '">' + esc(FV.name(n)) + '</li>'; }).join('')
                : '<li class="none">' + e(src.length ? 'Mos mo‘ljal topilmadi — yozganingiz saqlanadi' : (d.district ? 'Bu tuman uchun ro‘yxat yo‘q — o‘zingiz yozing' : 'Avval tumanni tanlang')) + '</li>';
            list.hidden = false;
            input.setAttribute('aria-expanded', 'true');
        };
        var close = function () { list.hidden = true; input.setAttribute('aria-expanded', 'false'); };
        var choose = function (i) {
            if (items[i] === undefined) return;
            d.landmark = items[i];
            input.value = FV.name(items[i]);
            close();
        };
        var move = function (dir) {
            if (!items.length) return;
            hi = (hi + dir + items.length) % items.length;
            FV.$$('li', list).forEach(function (li, i) { li.classList.toggle('hi', i === hi); });
            var li = list.children[hi];
            if (li) li.scrollIntoView({ block: 'nearest' });
        };
        input.addEventListener('focus', function () { FV.loadLandmarks().then(draw); });
        input.addEventListener('input', function () { d.landmark = input.value; FV.loadLandmarks().then(draw); });
        input.addEventListener('keydown', function (ev) {
            if (ev.key === 'ArrowDown') { ev.preventDefault(); if (list.hidden) draw(); else move(1); }
            else if (ev.key === 'ArrowUp') { ev.preventDefault(); move(-1); }
            else if (ev.key === 'Enter' && !list.hidden && hi >= 0) { ev.preventDefault(); choose(hi); }
            else if (ev.key === 'Escape') close();
        });
        input.addEventListener('blur', function () { setTimeout(close, 150); });
        list.addEventListener('mousedown', function (ev) {
            var li = ev.target.closest('li[data-i]');
            if (li) { ev.preventDefault(); choose(Number(li.dataset.i)); }
        });
    };
})();
