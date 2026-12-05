/* "Valuation plus" (ToolsController): calculators for the three approaches, worked out in the browser as public/js/tools.js does. */
(function () {
    'use strict';

    var FV = window.FV, X = FV.X, e = FV.e;
    function t(k, r) { return FV.t(k, r); }
    function __(k, r) { return FV.__(k, r); }

    /* parseNum() and fmt() of the original admin.js (js/fv/page.js), set by FV.initPage before init() runs. */
    function parse(value) { return FV.parseNum(value); }
    function fmt(n, decimals) { return FV.fmt(n, decimals); }

    function box(key, label) { return '<div class="result-box"><span>' + e(label) + '</span><strong data-out="' + key + '">—</strong></div>'; }
    function field(p) { return X.field(p); }

    function page() {
        var usd = FV.Currency.get('USD');
        var tabs = [['comparative', 'scale', 'Comparative approach'], ['cost', 'hammer', 'Cost approach'], ['income', 'trending-up', 'Income approach'],
            ['final', 'badge-check', 'Reconciliation'], ['currency', 'banknote', 'Converter']];
        var html = '<section class="card"><div class="card-body"><div class="tool-tabs" role="tablist">' + tabs.map(function (tab, i) {
            return '<button type="button" class="' + (i ? 'btn' : 'btn btn-primary') + '" role="tab" data-tool-tab="' + tab[0] + '" aria-selected="' + (i ? 'false' : 'true') + '">' + FV.icon(tab[1], 16) + ' ' + t(tab[2]) + '</button>';
        }).join('') + '</div></div></section>';

        // Comparative approach: sale offers of similar objects adjusted to the subject
        var rows = '';
        for (var i = 1; i <= 5; i++) {
            rows += '<tr data-analog><td class="strong">№' + i + '</td>' +
                '<td><input class="input" data-money data-a="price" inputmode="decimal" aria-label="' + t('Offer price, sum') + '"></td>' +
                '<td><input class="input" data-money data-a="area" inputmode="decimal" aria-label="' + t('Area, m²') + '" style="width: 90px"></td>' +
                '<td><input class="input" data-a="bargain" value="-5" inputmode="decimal" aria-label="' + t('Bargaining, %') + '" style="width: 72px"></td>' +
                '<td><input class="input" data-a="location" value="0" inputmode="decimal" aria-label="' + t('Location, %') + '" style="width: 72px"></td>' +
                '<td><input class="input" data-a="condition" value="0" inputmode="decimal" aria-label="' + t('Condition, %') + '" style="width: 72px"></td>' +
                '<td><input class="input" data-a="other" value="0" inputmode="decimal" aria-label="' + t('Other, %') + '" style="width: 72px"></td>' +
                '<td><input class="input" data-a="weight" value="1" inputmode="decimal" aria-label="' + t('Weight') + '" style="width: 64px"></td>' +
                '<td class="t-right cell-num" data-a-out>—</td></tr>';
        }
        html += '<section class="tool-panel stack" data-tool-panel="comparative">' +
            X.card({ title: __('Comparative approach'), icon: 'scale' },
                '<p class="field-hint" style="margin-bottom: 14px">' + t('Enter offers of similar objects. Adjustments are percentages: positive if the analogue is worse than the object being valued, negative if it is better.') + '</p>' +
                '<div class="form-grid" style="margin-bottom: 16px">' +
                field({ name: 'cmp_area', label: __('Area of the object'), money: true, suffix: __('m²'), span: '3', value: '100', attrs: 'data-calc-input' }) +
                '</div><div class="table-wrap"><table class="table analog-table"><thead><tr>' +
                ['Analogue', 'Offer price, sum', 'Area, m²', 'Bargaining, %', 'Location, %', 'Condition, %', 'Other, %', 'Weight'].map(function (h) { return '<th>' + t(h) + '</th>'; }).join('') +
                '<th class="t-right">' + t('Adjusted price per m²') + '</th></tr></thead><tbody>' + rows + '</tbody></table></div>') +
            '<div class="grid grid-3">' + box('cmp_m2', __('Weighted price per m²')) + box('cmp_value', __('Value by the comparative approach')) + box('cmp_spread', __('Spread of analogues')) + '</div></section>';

        // Cost approach: replacement cost less depreciation plus land
        html += '<section class="tool-panel stack" data-tool-panel="cost" hidden>' +
            X.card({ title: __('Cost approach'), icon: 'hammer' }, '<div class="form-grid">' +
                field({ name: 'cost_area', label: __('Building area'), money: true, suffix: __('m²'), span: '3', value: '100' }) +
                field({ name: 'cost_rate', label: __('Replacement cost per m²'), money: true, suffix: __('sum'), span: '3', value: '6 500 000' }) +
                field({ name: 'cost_extra', label: __('Developer profit, %'), span: '2', value: '10', suffix: '%' }) +
                field({ name: 'cost_age', label: __('Actual age, years'), span: '2', value: '15' }) +
                field({ name: 'cost_life', label: __('Economic life, years'), span: '2', value: '80' }) +
                field({ name: 'cost_func', label: __('Functional obsolescence, %'), span: '3', value: '0', suffix: '%' }) +
                field({ name: 'cost_ext', label: __('External obsolescence, %'), span: '3', value: '0', suffix: '%' }) +
                field({ name: 'cost_land', label: __('Land value (right of use)'), money: true, suffix: __('sum'), span: '3', value: '0' }) +
                '</div>') +
            '<div class="grid grid-3">' + box('cost_new', __('Replacement cost')) + box('cost_phys', __('Physical depreciation')) + box('cost_value', __('Value by the cost approach')) + '</div></section>';

        // Income approach: direct capitalisation of net operating income
        html += '<section class="tool-panel stack" data-tool-panel="income" hidden>' +
            X.card({ title: __('Income approach'), icon: 'trending-up' }, '<div class="form-grid">' +
                field({ name: 'inc_area', label: __('Rentable area'), money: true, suffix: __('m²'), span: '3', value: '100' }) +
                field({ name: 'inc_rent', label: __('Monthly rent per m²'), money: true, suffix: __('sum'), span: '3', value: '120 000' }) +
                field({ name: 'inc_vacancy', label: __('Vacancy and losses, %'), span: '2', value: '10', suffix: '%' }) +
                field({ name: 'inc_opex', label: __('Operating expenses, %'), span: '2', value: '15', suffix: '%' }) +
                field({ name: 'inc_cap', label: __('Capitalisation rate, %'), span: '2', value: '14', suffix: '%' }) +
                '</div>') +
            '<div class="grid grid-3">' + box('inc_pgi', __('Potential gross income per year')) + box('inc_noi', __('Net operating income')) + box('inc_value', __('Value by the income approach')) + '</div></section>';

        // Reconciliation of the results
        html += '<section class="tool-panel stack" data-tool-panel="final" hidden>' +
            X.card({ title: __('Reconciliation of results'), icon: 'badge-check' },
                '<p class="field-hint" style="margin-bottom: 14px">' + t('Results of the other tabs are copied here automatically; you can also type them in. Weights are percentages and should add up to 100.') + '</p>' +
                '<div class="form-grid">' +
                field({ name: 'fin_cmp', label: __('Comparative approach'), money: true, suffix: __('sum'), span: '4' }) +
                field({ name: 'fin_cmp_w', label: __('Weight, %'), span: '2', value: '50', suffix: '%' }) +
                '<div class="span-6"></div>' +
                field({ name: 'fin_cost', label: __('Cost approach'), money: true, suffix: __('sum'), span: '4' }) +
                field({ name: 'fin_cost_w', label: __('Weight, %'), span: '2', value: '30', suffix: '%' }) +
                '<div class="span-6"></div>' +
                field({ name: 'fin_inc', label: __('Income approach'), money: true, suffix: __('sum'), span: '4' }) +
                field({ name: 'fin_inc_w', label: __('Weight, %'), span: '2', value: '20', suffix: '%' }) +
                '</div>') +
            '<div class="grid grid-3">' + box('fin_w', __('Sum of weights')) + box('fin_value', __('Market value')) + box('fin_round', __('Rounded')) + '</div></section>';

        // Currency converter at the Central Bank rate
        html += '<section class="tool-panel stack" data-tool-panel="currency" hidden>' +
            X.card({ title: __('Converter'), icon: 'banknote' }, '<div class="form-grid">' +
                field({ name: 'cur_sum', label: __('Amount in sum'), money: true, suffix: __('sum'), span: '4', value: '1 000 000 000' }) +
                field({ name: 'cur_rate', label: __('USD rate'), money: true, span: '4', value: usd ? Number(usd.rate) : null, hint: __('Central Bank rate; can be changed.') }) +
                '</div>') +
            '<div class="grid grid-3">' + box('cur_usd', __('Amount in US dollars')) + '</div></section>';

        return FV.page({ title: __('Valuation plus'), subtitle: __('Calculators for the three approaches'), nav: 'other.tools', icon: 'calculator', content: html, init: init });
    }

    /** public/js/tools.js */
    function init(app) {
        // The page's own element: a listener on it goes away with the page.
        var root = app.querySelector('[data-tool-tab]').closest('main') || app;
        var $ = function (sel, r) { return (r || root).querySelector(sel); };
        var $$ = function (sel, r) { return Array.prototype.slice.call((r || root).querySelectorAll(sel)); };
        var byName = function (name) { return root.querySelector('[name="' + name + '"]'); };
        var val = function (name) { var el = byName(name); return el ? parse(el.value) : 0; };
        // Fields typed in by hand are no longer overwritten by the other tabs.
        var setVal = function (name, v) { var el = byName(name); if (el && !el.dataset.manual && document.activeElement !== el) el.value = v ? fmt(Math.round(v)) : ''; };
        var out = function (key, text) { var el = $('[data-out="' + key + '"]'); if (el) el.textContent = text; };
        var money = function (v) { return isFinite(v) && v ? fmt(Math.round(v)) : '—'; };

        /* Tabs */
        $$('[data-tool-tab]').forEach(function (tab) {
            tab.addEventListener('click', function () {
                $$('[data-tool-tab]').forEach(function (tb) {
                    var active = tb === tab;
                    tb.classList.toggle('btn-primary', active);
                    tb.setAttribute('aria-selected', active ? 'true' : 'false');
                });
                $$('[data-tool-panel]').forEach(function (p) { p.hidden = p.dataset.toolPanel !== tab.dataset.toolTab; });
            });
        });

        function comparative() {
            var area = val('cmp_area');
            var sum = 0, weights = 0, perM2 = [];
            $$('[data-analog]').forEach(function (row) {
                var get = function (k) { return parse($('[data-a="' + k + '"]', row).value); };
                var price = get('price'), a = get('area'), weight = get('weight');
                var cell = $('[data-a-out]', row);
                if (!price || !a) { cell.textContent = '—'; return; }
                var k = (1 + get('bargain') / 100) * (1 + get('location') / 100) * (1 + get('condition') / 100) * (1 + get('other') / 100);
                var m2 = price / a * k;
                cell.textContent = fmt(Math.round(m2));
                perM2.push(m2);
                sum += m2 * weight;
                weights += weight;
            });
            var avg = weights ? sum / weights : 0;
            out('cmp_m2', money(avg));
            out('cmp_value', money(avg * area));
            if (perM2.length > 1) {
                var min = Math.min.apply(null, perM2), max = Math.max.apply(null, perM2);
                out('cmp_spread', fmt((max - min) / min * 100, 1) + ' %');
            } else {
                out('cmp_spread', '—');
            }
            return avg * area;
        }

        function cost() {
            var replacement = val('cost_area') * val('cost_rate') * (1 + val('cost_extra') / 100);
            var life = val('cost_life');
            var physical = life ? Math.min(1, val('cost_age') / life) : 0;
            var afterPhysical = replacement * (1 - physical);
            var value = afterPhysical * (1 - val('cost_func') / 100) * (1 - val('cost_ext') / 100) + val('cost_land');
            out('cost_new', money(replacement));
            out('cost_phys', fmt(physical * 100, 1) + ' % · ' + money(replacement - afterPhysical));
            out('cost_value', money(value));
            return value;
        }

        function income() {
            var pgi = val('inc_area') * val('inc_rent') * 12;
            var egi = pgi * (1 - val('inc_vacancy') / 100);
            var noi = egi * (1 - val('inc_opex') / 100);
            var cap = val('inc_cap') / 100;
            var value = cap ? noi / cap : 0;
            out('inc_pgi', money(pgi));
            out('inc_noi', money(noi));
            out('inc_value', money(value));
            return value;
        }

        function reconcile(results) {
            setVal('fin_cmp', results.cmp);
            setVal('fin_cost', results.cost);
            setVal('fin_inc', results.inc);
            var parts = [['fin_cmp', 'fin_cmp_w'], ['fin_cost', 'fin_cost_w'], ['fin_inc', 'fin_inc_w']];
            var w = 0, total = 0;
            parts.forEach(function (p) {
                var v = val(p[0]), weight = val(p[1]);
                if (v) { w += weight; total += v * weight / 100; }
            });
            out('fin_w', fmt(w, 0) + ' %');
            out('fin_value', money(w ? total / w * 100 : 0));
            // Round to thousands below a billion, otherwise to millions.
            var value = w ? total / w * 100 : 0;
            var step = value >= 1e9 ? 1e6 : 1e3;
            out('fin_round', money(Math.round(value / step) * step));
        }

        function currency() {
            var rate = val('cur_rate');
            out('cur_usd', rate ? fmt(val('cur_sum') / rate, 2) + ' $' : '—');
        }

        function run() {
            reconcile({ cmp: comparative(), cost: cost(), inc: income() });
            currency();
        }

        ['fin_cmp', 'fin_cost', 'fin_inc'].forEach(function (name) {
            var el = byName(name);
            if (el) el.addEventListener('input', function () { el.dataset.manual = el.value.trim() ? '1' : ''; });
        });

        root.addEventListener('input', run);
        run();
    }

    FV.on('GET', 'admin.tools', function () { return page(); });
})();
