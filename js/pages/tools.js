/*
 * "Baholash plyus" — uch yondashuv kalkulyatorlari, natijalarni kelishtirish
 * va valyuta konvertori (fair-value: admin/tools.blade.php + public/js/tools.js).
 */
(function () {
    'use strict';

    var FV = window.FV;
    var e = FV.e, esc = FV.esc, icon = FV.icon;

    var TABS = [['comparative', 'Qiyosiy yondashuv', 'scale'], ['cost', 'Xarajat yondashuvi', 'hammer'], ['income', 'Daromad yondashuvi', 'building'], ['final', 'Kelishtirish', 'check-check'], ['currency', 'Konvertor', 'banknote']];
    var tab = 'comparative';

    var input = function (name, label, val, addon, hint) {
        return '<div class="field"><label for="t-' + name + '">' + e(label) + '</label>' + (addon ? '<div class="input-group">' : '') +
            '<input class="inp" id="t-' + name + '" name="' + name + '" inputmode="decimal" value="' + esc(val) + '">' + (addon ? '<span class="addon">' + e(addon) + '</span></div>' : '') +
            (hint ? '<span class="hint">' + e(hint) + '</span>' : '') + '</div>';
    };
    var out = function (key, label, big) {
        return big ? '<div class="result-big"><span class="small muted" style="display:block;font-weight:400">' + e(label) + '</span><span data-out="' + key + '">—</span></div>'
            : '<div class="result-line"><span>' + e(label) + '</span><strong data-out="' + key + '">—</strong></div>';
    };

    function analogRow(i, price, area) {
        var cell = function (k, v) { return '<td><input class="inp" inputmode="decimal" data-a="' + k + '" value="' + esc(v) + '" aria-label="' + e(k) + '"></td>'; };
        return '<tr data-analog><td><b>' + e('Analog') + ' ' + i + '</b></td>' + cell('price', price) + cell('area', area) + cell('bargain', '-5') + cell('location', '0') + cell('condition', '0') + cell('other', '0') + cell('weight', '1') + '<td class="num" data-a-out>—</td></tr>';
    }

    FV.pages.tools = function () {
        var usd = (FV.db.data.rates.list || []).find(function (r) { return r.code === 'USD'; });
        var panels = {
            comparative: '<p class="muted" style="margin-top:0">' + e('O‘xshash obyektlar takliflarini kiriting. Tuzatishlar foizda: analog baholanayotgan obyektdan yomonroq bo‘lsa musbat, yaxshiroq bo‘lsa manfiy.') + '</p>' +
                '<div class="grid three">' + input('cmp_area', 'Obyekt maydoni', '100', 'm²') + '</div>' +
                '<div class="table-wrap mt"><table class="tbl lines"><thead><tr><th>' + e('Analog') + '</th><th>' + e('Taklif narxi, so‘m') + '</th><th>' + e('Maydoni, m²') + '</th><th>' + e('Savdolashish, %') + '</th><th>' + e('Joylashuv, %') + '</th><th>' + e('Holati, %') + '</th><th>' + e('Boshqa, %') + '</th><th>' + e('Vazni') + '</th><th class="num">' + e('Tuzatilgan 1 m² narxi') + '</th></tr></thead><tbody>' +
                analogRow(1, '1 150 000 000', '95') + analogRow(2, '1 280 000 000', '110') + analogRow(3, '990 000 000', '88') + '</tbody></table></div>' +
                '<button type="button" class="btn btn-ghost btn-sm mt" data-add-analog>' + icon('plus', 14) + ' ' + e('Analog qo‘shish') + '</button>' +
                '<div class="mt" style="max-width:520px">' + out('cmp_m2', 'Vaznli 1 m² narxi') + out('cmp_spread', 'Analoglar tarqoqligi') + out('cmp_value', 'Qiyosiy yondashuv bo‘yicha qiymat', true) + '</div>',
            cost: '<div class="grid three">' + input('cost_area', 'Bino maydoni', '100', 'm²') + input('cost_rate', 'Tiklash qiymati (1 m²)', '6 500 000', 'so‘m') + input('cost_extra', 'Quruvchi foydasi, %', '10', '%') +
                input('cost_age', 'Haqiqiy yoshi, yil', '15') + input('cost_life', 'Iqtisodiy xizmat muddati, yil', '80') + input('cost_func', 'Funksional eskirish, %', '0', '%') +
                input('cost_ext', 'Tashqi (iqtisodiy) eskirish, %', '0', '%') + input('cost_land', 'Yer qiymati (foydalanish huquqi)', '0', 'so‘m') + '</div>' +
                '<div class="mt" style="max-width:520px">' + out('cost_new', 'Tiklash qiymati') + out('cost_phys', 'Jismoniy eskirish') + out('cost_value', 'Xarajat yondashuvi bo‘yicha qiymat', true) + '</div>',
            income: '<div class="grid three">' + input('inc_area', 'Ijaraga beriladigan maydon', '100', 'm²') + input('inc_rent', 'Oylik ijara (1 m²)', '120 000', 'so‘m') + input('inc_vacancy', 'Bo‘sh turish va yo‘qotishlar, %', '10', '%') +
                input('inc_opex', 'Ekspluatatsiya xarajatlari, %', '15', '%') + input('inc_cap', 'Kapitallashtirish stavkasi, %', '12', '%') + '</div>' +
                '<div class="mt" style="max-width:520px">' + out('inc_pgi', 'Potensial yalpi daromad (yillik)') + out('inc_noi', 'Sof operatsion daromad (yillik)') + out('inc_value', 'Daromad yondashuvi bo‘yicha qiymat', true) + '</div>',
            final: '<p class="muted" style="margin-top:0">' + e('Qiymatlar boshqa yorliqlardan o‘zi olinadi; qo‘lda yozilgani o‘zgarmaydi. Vaznlar foizda.') + '</p>' +
                '<div class="grid">' + input('fin_cmp', 'Qiyosiy yondashuv qiymati', '', 'so‘m') + input('fin_cmp_w', 'Vazni, %', '50', '%') +
                input('fin_cost', 'Xarajat yondashuvi qiymati', '', 'so‘m') + input('fin_cost_w', 'Vazni, %', '30', '%') +
                input('fin_inc', 'Daromad yondashuvi qiymati', '', 'so‘m') + input('fin_inc_w', 'Vazni, %', '20', '%') + '</div>' +
                '<div class="mt" style="max-width:520px">' + out('fin_w', 'Vaznlar yig‘indisi') + out('fin_value', 'Kelishtirilgan qiymat') + out('fin_round', 'Yaxlitlangan bozor qiymati', true) + '</div>',
            currency: '<div class="grid three">' + input('cur_sum', 'Summa', '1 000 000 000', 'so‘m') + input('cur_rate', '1 USD kursi', usd ? FV.num(usd.rate, 2) : '', 'so‘m', 'Markaziy bank kursi: ' + FV.date(FV.db.data.rates.date)) + '</div>' +
                '<div class="mt" style="max-width:520px">' + out('cur_usd', 'AQSh dollarida', true) + '</div>'
        };

        var html = '<div class="page-bar"><p class="muted" style="margin:0">' + e('Uch yondashuv kalkulyatorlari, natijalarni kelishtirish va valyuta konvertori.') + '</p></div>' +
            '<div class="tabs" role="tablist">' + TABS.map(function (t) {
                return '<button type="button" role="tab" class="btn ' + (t[0] === tab ? 'btn-primary' : 'btn-ghost') + '" aria-selected="' + (t[0] === tab) + '" data-tab="' + t[0] + '">' + icon(t[2], 16) + ' ' + e(t[1]) + '</button>';
            }).join('') + '</div>' +
            '<form class="card" data-tools onsubmit="return false"><div class="card-body">' + TABS.map(function (t) {
                return '<div data-panel="' + t[0] + '"' + (t[0] === tab ? '' : ' hidden') + '>' + panels[t[0]] + '</div>';
            }).join('') + '</div></form>';

        return {
            title: 'Baholash plyus', icon: 'calculator', nav: 'other.tools', html: html,
            mount: function (root) {
                var form = FV.$('[data-tools]', root);
                var parse = FV.parseNum, fmt = FV.num;
                var val = function (n) { var el = form.elements[n]; return el ? parse(el.value) : 0; };
                var setVal = function (n, v) { var el = form.elements[n]; if (el && !el.dataset.manual && document.activeElement !== el) el.value = v ? fmt(Math.round(v)) : ''; };
                var put = function (k, text) { var el = FV.$('[data-out="' + k + '"]', root); if (el) el.textContent = text; };
                var money = function (v) { return isFinite(v) && v ? fmt(Math.round(v)) + ' ' + FV.t('so‘m') : '—'; };

                function comparative() {
                    var area = val('cmp_area'), sum = 0, weights = 0, perM2 = [];
                    FV.$$('[data-analog]', root).forEach(function (row) {
                        var get = function (k) { return parse(FV.$('[data-a="' + k + '"]', row).value); };
                        var price = get('price'), a = get('area'), w = get('weight');
                        var cell = FV.$('[data-a-out]', row);
                        if (!price || !a) { cell.textContent = '—'; return; }
                        var k = (1 + get('bargain') / 100) * (1 + get('location') / 100) * (1 + get('condition') / 100) * (1 + get('other') / 100);
                        var m2 = price / a * k;
                        cell.textContent = fmt(Math.round(m2));
                        perM2.push(m2);
                        sum += m2 * w;
                        weights += w;
                    });
                    var avg = weights ? sum / weights : 0;
                    put('cmp_m2', money(avg));
                    put('cmp_value', money(avg * area));
                    if (perM2.length > 1) {
                        var min = Math.min.apply(null, perM2), max = Math.max.apply(null, perM2);
                        put('cmp_spread', fmt((max - min) / min * 100, 1) + ' %');
                    } else put('cmp_spread', '—');
                    return avg * area;
                }
                function cost() {
                    var replacement = val('cost_area') * val('cost_rate') * (1 + val('cost_extra') / 100);
                    var life = val('cost_life');
                    var physical = life ? Math.min(1, val('cost_age') / life) : 0;
                    var afterPhysical = replacement * (1 - physical);
                    var value = afterPhysical * (1 - val('cost_func') / 100) * (1 - val('cost_ext') / 100) + val('cost_land');
                    put('cost_new', money(replacement));
                    put('cost_phys', fmt(physical * 100, 1) + ' % · ' + money(replacement - afterPhysical));
                    put('cost_value', money(value));
                    return value;
                }
                function income() {
                    var pgi = val('inc_area') * val('inc_rent') * 12;
                    var egi = pgi * (1 - val('inc_vacancy') / 100);
                    var noi = egi * (1 - val('inc_opex') / 100);
                    var cap = val('inc_cap') / 100;
                    var value = cap ? noi / cap : 0;
                    put('inc_pgi', money(pgi));
                    put('inc_noi', money(noi));
                    put('inc_value', money(value));
                    return value;
                }
                function reconcile(r) {
                    setVal('fin_cmp', r.cmp);
                    setVal('fin_cost', r.cost);
                    setVal('fin_inc', r.inc);
                    var w = 0, total = 0;
                    [['fin_cmp', 'fin_cmp_w'], ['fin_cost', 'fin_cost_w'], ['fin_inc', 'fin_inc_w']].forEach(function (p) {
                        var v = val(p[0]), weight = val(p[1]);
                        if (v) { w += weight; total += v * weight / 100; }
                    });
                    var value = w ? total / w * 100 : 0;
                    put('fin_w', fmt(w, 0) + ' %' + (w && w !== 100 ? ' ⚠' : ''));
                    put('fin_value', money(value));
                    // Milliarddan kichik — mingtagacha, katta — milliongacha yaxlitlanadi.
                    var step = value >= 1e9 ? 1e6 : 1e3;
                    put('fin_round', money(Math.round(value / step) * step));
                }
                function currency() {
                    var rate = val('cur_rate');
                    put('cur_usd', rate ? fmt(val('cur_sum') / rate, 2) + ' $' : '—');
                }
                function run() { reconcile({ cmp: comparative(), cost: cost(), inc: income() }); currency(); }

                ['fin_cmp', 'fin_cost', 'fin_inc'].forEach(function (n) {
                    form.elements[n].addEventListener('input', function () { form.elements[n].dataset.manual = form.elements[n].value.trim() ? '1' : ''; });
                });
                form.addEventListener('input', run);
                root.addEventListener('click', function (ev) {
                    var t = ev.target.closest('[data-tab]');
                    if (t) {
                        tab = t.dataset.tab;
                        FV.$$('[data-tab]', root).forEach(function (b) { var on = b === t; b.className = 'btn ' + (on ? 'btn-primary' : 'btn-ghost'); b.setAttribute('aria-selected', on); });
                        FV.$$('[data-panel]', root).forEach(function (p) { p.hidden = p.dataset.panel !== tab; });
                    }
                    if (ev.target.closest('[data-add-analog]')) {
                        var body = FV.$('[data-analog]', root).parentNode;
                        body.insertAdjacentHTML('beforeend', analogRow(body.children.length + 1, '', ''));
                        run();
                    }
                });
                run();
            }
        };
    };
})();
