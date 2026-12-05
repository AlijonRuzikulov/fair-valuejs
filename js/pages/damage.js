/*
 * "Yetkazilgan zarar" kalkulyatori (fair-value: App\Models\DamageCase):
 *   Jami = ehtiyot qismlar − eskirish + kichik qismlar + ta’mir ishlari
 *          (normo-soat × narx) + bo‘yoq + boshqa + tovar qiymatining yo‘qotilishi.
 */
(function () {
    'use strict';

    var FV = window.FV;
    var esc = FV.esc, e = FV.e, icon = FV.icon;

    function amount(i) {
        var qty = Number(i.quantity) || 1;
        var price = Number(i.unit_price) || 0;
        return FV.round(i.type === 'labor' ? (Number(i.hours) || 0) * price * qty : qty * price, 2);
    }

    /** Jami summalarni hisoblaydi va yozuvga yozadi. */
    FV.damageTotals = function (r) {
        var sums = { part: 0, small_part: 0, labor: 0, paint: 0, other: 0 };
        (r.items || []).forEach(function (i) {
            if (!i.name) return;
            i.amount = amount(i);
            sums[i.type] = (sums[i.type] || 0) + i.amount;
        });
        var wear = FV.round(sums.part * (Number(r.wear_percent) || 0) / 100, 2);
        var total = FV.round(sums.part - wear + sums.small_part + sums.labor + sums.paint + sums.other + (Number(r.commodity_loss) || 0), 2);
        r.parts_total = sums.part;
        r.wear_total = wear;
        r.small_parts_total = sums.small_part;
        r.labor_total = sums.labor;
        r.paint_total = sums.paint;
        r.other_total = sums.other;
        r.market_value = total;
        return { parts: sums.part, wear: wear, small: sums.small_part, labor: sums.labor, paint: sums.paint, other: sums.other, loss: Number(r.commodity_loss) || 0, total: total };
    };

    function totalsHtml(t, r) {
        var line = function (label, v, minus) { return '<div><span>' + e(label) + '</span><b>' + (minus && v ? '− ' : '') + FV.money(v) + '</b></div>'; };
        return line('Ehtiyot qismlar', t.parts) +
            line('Eskirish (' + FV.num(r.wear_percent || 0, 2) + ' %)', t.wear, true) +
            line('Kichik ehtiyot qismlar', t.small) +
            line('Ta’mirlash ishlari', t.labor) +
            line('Bo‘yoq materiallari', t.paint) +
            line('Boshqa xarajatlar', t.other) +
            line('Tovar qiymatining yo‘qotilishi', t.loss) +
            '<div class="grand"><span>' + e('Jami zarar') + '</span><span>' + FV.money(t.total) + '</span></div>';
    }

    /** Katalogdan nomlar (datalist). */
    function suggestions(type, modelId) {
        var uniq = function (a) { return a.filter(function (x, i) { return x && a.indexOf(x) === i; }); };
        switch (type) {
            case 'part': return uniq(FV.db.all('spare_parts').filter(function (p) { return !modelId || !p.car_model_id || p.car_model_id === modelId; }).map(function (p) { return p.name; }));
            case 'small_part': return uniq(FV.db.all('small_parts').map(function (p) { return p.name; }));
            case 'labor': return uniq(FV.db.all('repair_norms').filter(function (n) { return !modelId || !n.car_model_id || n.car_model_id === modelId; }).map(function (n) { return n.part_name; }));
            default: return [];
        }
    }

    /** Katalogdan narx yoki normo-soat. */
    function autofill(item, d) {
        var modelId = d.car_model_id;
        var best = function (list) { return list.find(function (x) { return x.car_model_id === modelId; }) || list.find(function (x) { return !x.car_model_id; }) || list[0]; };
        if (item.type === 'part') {
            var p = best(FV.db.all('spare_parts').filter(function (x) { return x.name === item.name; }));
            if (p) item.unit_price = p.price;
        } else if (item.type === 'small_part') {
            var s = FV.db.all('small_parts').find(function (x) { return x.name === item.name; });
            if (s) item.unit_price = s.price;
        } else if (item.type === 'labor') {
            var n = best(FV.db.all('repair_norms').filter(function (x) { return x.part_name === item.name && x.operation === (item.operation || 'replace'); }));
            if (n) item.hours = n.hours;
            if (d.labor_rate) item.unit_price = d.labor_rate;
        }
    }

    function rowHtml(i, idx) {
        var typeSel = '<select class="inp" data-i="' + idx + '" data-k="type" aria-label="' + e('Turi') + '">' + FV.DAMAGE_TYPES.map(function (t) {
            return '<option value="' + t[0] + '"' + (i.type === t[0] ? ' selected' : '') + '>' + e(t[1]) + '</option>';
        }).join('') + '</select>';
        var op = i.type === 'labor' ? '<select class="inp" data-i="' + idx + '" data-k="operation" aria-label="' + e('Amal') + '">' + FV.OPERATIONS.map(function (o) {
            return '<option value="' + o[0] + '"' + ((i.operation || 'replace') === o[0] ? ' selected' : '') + '>' + e(o[1]) + '</option>';
        }).join('') + '</select>' : '<span class="muted">—</span>';
        var num = function (k, v, label) { return '<input class="inp" inputmode="decimal" data-i="' + idx + '" data-k="' + k + '" aria-label="' + e(label) + '" value="' + esc(v === null || v === undefined || v === '' ? '' : String(v).replace('.', ',')) + '">'; };
        return '<tr data-row="' + idx + '"><td class="w-type">' + typeSel + '</td>' +
            '<td><input class="inp" list="dl-' + i.type + '" data-i="' + idx + '" data-k="name" aria-label="' + e('Nomi') + '" value="' + esc(i.name || '') + '" placeholder="' + e('Nomini yozing yoki tanlang') + '"></td>' +
            '<td class="w-op">' + op + '</td>' +
            '<td class="w-num">' + num('quantity', i.quantity === undefined ? 1 : i.quantity, 'Miqdori') + '</td>' +
            '<td class="w-num">' + (i.type === 'labor' ? num('hours', i.hours, 'Normo-soat') : '<span class="muted">—</span>') + '</td>' +
            '<td style="width:150px">' + '<input class="inp" inputmode="decimal" data-i="' + idx + '" data-k="unit_price" data-money aria-label="' + e('Narxi') + '" value="' + esc(i.unit_price ? FV.num(i.unit_price, 2) : '') + '">' + '</td>' +
            '<td class="amount" data-amount="' + idx + '">' + FV.money(amount(i)) + '</td>' +
            '<td><button type="button" class="icon-act danger" data-remove="' + idx + '" aria-label="' + e('Qatorni o‘chirish') + '">' + icon('x', 15) + '</button></td></tr>';
    }

    function linesHtml(d) {
        var items = d.items || [];
        var datalists = ['part', 'small_part', 'labor'].map(function (t) {
            return '<datalist id="dl-' + t + '">' + suggestions(t, d.car_model_id).map(function (n) { return '<option value="' + esc(n) + '">'; }).join('') + '</datalist>';
        }).join('');
        var table = items.length ? '<div class="table-wrap"><table class="tbl lines"><thead><tr><th>' + e('Turi') + '</th><th>' + e('Nomi') + '</th><th>' + e('Amal') + '</th><th>' + e('Miqdori') + '</th><th>' + e('Normo-soat') + '</th><th>' + e('Narxi (so‘m)') + '</th><th class="num">' + e('Summa') + '</th><th></th></tr></thead><tbody>' +
            items.map(rowHtml).join('') + '</tbody></table></div>' : '<div class="empty" style="padding:24px">' + e('Hali qatorlar yo‘q — quyidagi tugmalar bilan qo‘shing.') + '</div>';
        var add = '<div class="page-actions" style="margin:12px 0 18px">' + FV.DAMAGE_TYPES.map(function (t) {
            return '<button type="button" class="btn btn-ghost btn-sm" data-add="' + t[0] + '">' + icon('plus', 14) + ' ' + e(t[1]) + '</button>';
        }).join('') + '</div>';
        return datalists + table + add;
    }

    FV.damage = {
        editor: function (d) {
            d.items = d.items || [];
            var t = FV.damageTotals(d);
            return '<div data-lines>' + linesHtml(d) + '</div>' +
                '<div data-items-error class="err" style="color:var(--bad);margin-bottom:8px"' + (d.items.some(function (i) { return i.name; }) ? ' hidden' : '') + '>' + e('Kamida bitta qator kiriting (masalan, ehtiyot qism yoki ta’mir ishi).') + '</div>' +
                '<div class="totals" data-totals>' + totalsHtml(t, d) + '</div>';
        },

        refresh: function (form, d) {
            var t = FV.damageTotals(d);
            (d.items || []).forEach(function (i, idx) {
                var cell = FV.$('[data-amount="' + idx + '"]', form);
                if (cell) cell.textContent = FV.money(amount(i));
            });
            var box = FV.$('[data-totals]', form);
            if (box) box.innerHTML = totalsHtml(t, d);
            var err = FV.$('[data-items-error]', form);
            if (err) err.hidden = (d.items || []).some(function (i) { return i.name; });
        },

        /** Model tanlanganda: nom va normo-soat narxi. */
        pickModel: function (d) {
            var m = FV.db.find('car_models', d.car_model_id);
            if (!m) return;
            if (!d.vehicle_name) d.vehicle_name = m.brand + ' ' + m.model;
            if (m.labor_rate) {
                d.labor_rate = m.labor_rate;
                (d.items || []).forEach(function (i) { if (i.type === 'labor') i.unit_price = m.labor_rate; });
            }
        },

        bind: function (form, d) {
            var wrap = FV.$('[data-lines]', form);
            if (!wrap) return;
            var redraw = function (focus) {
                wrap.innerHTML = linesHtml(d);
                FV.damage.refresh(form, d);
                if (focus) { var el = FV.$(focus, wrap); if (el) el.focus(); }
            };
            wrap.addEventListener('click', function (ev) {
                var add = ev.target.closest('[data-add]');
                if (add) {
                    var item = { type: add.dataset.add, name: '', quantity: 1, unit_price: null };
                    if (item.type === 'labor') { item.operation = 'replace'; item.unit_price = d.labor_rate || null; }
                    d.items.push(item);
                    redraw('[data-i="' + (d.items.length - 1) + '"][data-k="name"]');
                    return;
                }
                var rm = ev.target.closest('[data-remove]');
                if (rm) { d.items.splice(Number(rm.dataset.remove), 1); redraw(); }
            });
            // Kalkulyator maydonlari forma maydonlari emas: hodisa formagacha yetmasin.
            var take = function (ev, final) {
                var el = ev.target;
                if (el.dataset.i === undefined) return;
                ev.stopPropagation();
                var item = d.items[Number(el.dataset.i)], k = el.dataset.k;
                if (!item) return;
                if (k === 'name' || k === 'type' || k === 'operation') item[k] = el.value;
                else item[k] = String(el.value).trim() === '' ? null : FV.parseNum(el.value);
                if (final && (k === 'name' || k === 'operation')) {
                    // Qatorni qayta chizmasdan: fokus keyingi maydonda qolsin.
                    autofill(item, d);
                    var row = el.closest('tr');
                    var put = function (kk, val) { var inp = FV.$('[data-k="' + kk + '"]', row); if (inp && document.activeElement !== inp) inp.value = val; };
                    put('hours', item.hours === null || item.hours === undefined ? '' : String(item.hours).replace('.', ','));
                    put('unit_price', item.unit_price ? FV.num(item.unit_price, 2) : '');
                    FV.damage.refresh(form, d);
                    return;
                }
                if (final && k === 'type') {
                    if (item.type === 'labor') { item.operation = item.operation || 'replace'; if (!item.unit_price) item.unit_price = d.labor_rate || null; }
                    redraw();
                    return;
                }
                if (final && k === 'unit_price' && item.unit_price !== null) el.value = FV.num(item.unit_price, 2);
                FV.damage.refresh(form, d);
            };
            wrap.addEventListener('input', function (ev) { take(ev, false); });
            wrap.addEventListener('change', function (ev) { take(ev, true); });
        },

        /** Ko‘rish sahifasidagi hisob-kitob jadvali. */
        view: function (r) {
            var t = FV.damageTotals(Object.assign({}, r, { items: (r.items || []).map(function (i) { return Object.assign({}, i); }) }));
            var groups = FV.DAMAGE_TYPES.map(function (type) {
                var rows = (r.items || []).filter(function (i) { return i.type === type[0]; });
                if (!rows.length) return '';
                return '<tr><td colspan="5" style="background:#fafafa;font-weight:500;color:var(--accent-ink)">' + e(type[1]) + '</td></tr>' + rows.map(function (i) {
                    return '<tr><td>' + esc(i.name) + (i.type === 'labor' ? '<span class="sub">' + e(FV.label(FV.OPERATIONS, i.operation)) + '</span>' : '') + '</td>' +
                        '<td class="num">' + FV.num(i.quantity || 1, 2) + '</td><td class="num">' + (i.type === 'labor' ? FV.num(i.hours, 2) : '—') + '</td>' +
                        '<td class="num">' + FV.money(i.unit_price) + '</td><td class="num"><b>' + FV.money(amount(i)) + '</b></td></tr>';
                }).join('');
            }).join('');
            return '<div class="card"><div class="card-head"><h2>' + icon('calculator', 18) + ' ' + e('Zarar kalkulyatori') + '</h2></div><div class="card-body flush">' +
                '<div class="table-wrap"><table class="tbl"><thead><tr><th>' + e('Nomi') + '</th><th class="num">' + e('Miqdori') + '</th><th class="num">' + e('Normo-soat') + '</th><th class="num">' + e('Narxi') + '</th><th class="num">' + e('Summa') + '</th></tr></thead><tbody>' + groups + '</tbody></table></div>' +
                '<div class="card-body"><div class="totals">' + totalsHtml(t, r) + '</div></div></div></div>';
        }
    };
})();
