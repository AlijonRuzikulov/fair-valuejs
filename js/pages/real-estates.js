/*
 * The page of real estate in the classic look (RealEstateController with
 * admin/real-estates/portal and its parts), the cost and income approaches
 * (ApproachController, CostApproach, IncomeApproach) and the reconciliation.
 */
(function () {
    'use strict';

    var FV = window.FV, e = FV.e, t = FV.t, X = FV.X, F = FV.Format, O = FV.ObjectPages, R = FV.RealEstateReport;
    var mod = FV.Modules['real-estates'];
    var TABLE = 'real_estates';
    var Approach = FV.Enum.ValuationApproach;

    var REPORT_FIELDS = ['property_type', 'architecture', 'function', 'repair', 'completion', 'light', 'detached', 'identification',
        'letter_number', 'value_type', 'ownership_form', 'land_rights', 'amenities'];
    var REPORT_EXTRA = ['value_kind', 'use_index', 'market_index'];
    var REPORT_KEYS = REPORT_FIELDS.concat(REPORT_EXTRA);
    var ACT_FIELDS = ['function', 'architecture', 'amenities', 'repair', 'completion', 'ownership_form', 'land_rights'];
    var MAIN_FIELDS = ['owner_id', 'persons', 'persons.*.client_id', 'persons.*.role', 'approaches', 'approaches.*', 'purpose',
        'name', 'cadastral_number', 'features', 'features.*', 'amenities', 'amenities.*', 'appraiser_id', 'service_fee', 'paid_amount',
        'latitude', 'longitude', 'cadastral_value', 'region_id', 'district_id', 'landmark', 'address',
        'contract_number', 'contract_date', 'report_number', 'land_area', 'built_up_area', 'useful_area', 'total_area',
        'living_area', 'rooms', 'wall_material', 'condition', 'floors_total', 'floor', 'year_built',
        'valuation_date', 'inspection_date', 'notes'].concat(REPORT_EXTRA, REPORT_FIELDS);
    var MONEY_FIELDS = ['value_cost', 'value_comparative', 'value_income', 'market_value', 'service_fee', 'paid_amount'];
    var NUMERIC_FIELDS = ['total_area', 'useful_area', 'living_area', 'land_area', 'built_up_area', 'cadastral_value', 'latitude', 'longitude', 'market_index'];
    /** Columns kept as numbers (the casts of the model). */
    var NUMBER_COLUMNS = MONEY_FIELDS.concat(['total_area', 'useful_area', 'living_area', 'land_area', 'built_up_area', 'cadastral_value', 'latitude', 'longitude',
        'floors_total', 'floor', 'rooms', 'year_built', 'region_id', 'district_id', 'appraiser_id']);

    /* ------------------------------------------------------------------ */
    /* Small helpers                                                       */
    /* ------------------------------------------------------------------ */

    function has(v) { return v !== null && v !== undefined && v !== ''; }
    function own(o, k) { return !!o && Object.prototype.hasOwnProperty.call(o, k); }
    /** The truth of a form value as PHP sees it ("0" is false). */
    function truthy(v) { return !!v && v !== '0'; }
    function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
    /** PHP round() */
    function round(v, p) {
        p = p || 0;
        if (p < 0) { var d = Math.pow(10, -p); return Math.round(v / d) * d; }
        return FV.round(v, p);
    }
    /** NumberInput::normalize */
    function normalize(v) {
        if (typeof v !== 'string') return v;
        var clean = v.trim().replace(/[   ']/g, '');
        if (clean === '') return null;
        return clean.indexOf('.') >= 0 ? clean.replace(/,/g, '') : clean.replace(/,/g, '.');
    }
    function only(o, keys) { var r = {}; keys.forEach(function (k) { if (own(o, k)) r[k] = o[k]; }); return r; }
    function except(o, keys) { var r = {}; Object.keys(o).forEach(function (k) { if (keys.indexOf(k) < 0) r[k] = o[k]; }); return r; }
    function cast(attrs) {
        NUMBER_COLUMNS.forEach(function (k) { if (own(attrs, k)) attrs[k] = has(attrs[k]) && FV.isNumeric(attrs[k]) ? Number(attrs[k]) : null; });
        return attrs;
    }
    function valuationYear(item) {
        var d = item.valuation_date ? FV.date.parse(item.valuation_date) : null;
        return d && !isNaN(d) ? d.getFullYear() : FV.date.clock().getFullYear();
    }
    /** $num of _approaches: "144,90" → "144,9", empty for nothing. */
    function trimmed(v, d) {
        if (v === null || v === undefined || v === '') return '';
        var s = FV.number_format(Number(v), d === undefined ? 2 : d, ',', ' ');
        return s.indexOf(',') >= 0 ? s.replace(/0+$/, '').replace(/,$/, '') : s;
    }
    function dis(canEdit) { return canEdit ? '' : ' disabled'; }
    function looseEqual(a, b) {
        if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every(function (x, i) { return looseEqual(x, b[i]); });
        if (a && b && typeof a === 'object' && typeof b === 'object') {
            var ka = Object.keys(a), kb = Object.keys(b);
            return ka.length === kb.length && ka.every(function (k) { return own(b, k) && looseEqual(a[k], b[k]); });
        }
        return a == b; // eslint-disable-line eqeqeq
    }

    /* ------------------------------------------------------------------ */
    /* CostApproach, IncomeApproach                                        */
    /* ------------------------------------------------------------------ */

    var Cost = FV.CostApproach = {
        LIFE: 80, LIGHT_LIFE: 40, MAX_WEAR: 80,
        calculate: function (input, year) {
            input = input || {};
            var profit = num(input.profit || 0), rows = [];
            (Array.isArray(input.buildings) ? input.buildings : Object.values(input.buildings || {})).forEach(function (b) {
                b = b || {};
                var quantity = num(b.quantity || 0), rate = num(b.rate || 0);
                if (quantity <= 0 || rate <= 0) return;
                var light = !!b.light && b.light !== '0';
                var life = parseInt(b.life, 10) || (light ? Cost.LIGHT_LIFE : Cost.LIFE);
                var built = parseInt(b.year_built, 10) || 0;
                var age = built > 0 ? Math.max(0, year - built) : null;
                var replacement = quantity * rate * (1 + profit / 100);
                var physical = has(b.wear) ? num(b.wear) : (age !== null ? Math.min(Cost.MAX_WEAR, age / life * 100) : 0);
                var functional = num(b.functional || 0), external = num(b.external || 0);
                var total = (1 - (1 - physical / 100) * (1 - functional / 100) * (1 - external / 100)) * 100;
                rows.push({
                    name: String(b.name || ''), unit: b.unit === 'm3' ? 'm3' : 'm2', quantity: quantity, rate: rate, light: light,
                    year_built: built || null, age: age, life: life, replacement: round(replacement, 2), physical: round(physical, 2),
                    functional: functional, external: external, depreciation: round(total, 2), value: round(replacement * (1 - total / 100), 2)
                });
            });
            var buildings = rows.reduce(function (s, r) { return s + r.value; }, 0);
            var land = num(input.land || 0);
            return { rows: rows, buildings: round(buildings, 2), land: land, profit: profit, value: !rows.length && land <= 0 ? null : round(buildings + land, -3) };
        }
    };

    var Income = FV.IncomeApproach = {
        calculate: function (input) {
            input = input || {};
            var area = num(input.area || 0), rent = num(input.rent || 0), vacancy = num(input.vacancy || 0), opex = num(input.opex || 0), cap = num(input.cap || 0);
            var pgi = area * rent * 12, egi = pgi * (1 - vacancy / 100), noi = egi * (1 - opex / 100);
            return {
                area: area, rent: rent, vacancy: vacancy, opex: opex, cap: cap,
                pgi: round(pgi, 2), egi: round(egi, 2), noi: round(noi, 2),
                value: noi > 0 && cap > 0 ? round(noi / (cap / 100), -3) : null
            };
        }
    };

    /** The value of the comparative approach worked out from the analogues (analogs.js). */
    function comparativeValue(item) {
        return FV.Comparative && FV.Comparative.valueOf ? FV.Comparative.valueOf(TABLE, item) : (has(item.value_comparative) ? item.value_comparative : null);
    }

    /* ------------------------------------------------------------------ */
    /* real-estates/_approaches                                            */
    /* ------------------------------------------------------------------ */

    function approaches(item, onlyOne) {
        var applied = FV.Obj.approachList(item);
        var report = item.report || {};
        var canEdit = FV.can('edit-valuation', item);
        var html = '';

        if (applied.indexOf('cost') >= 0 && (onlyOne || 'cost') === 'cost') {
            var costInput = report.cost || {
                buildings: [{ name: item.name, unit: 'm2', quantity: item.total_area, rate: null, year_built: item.year_built, light: !!report.light }],
                profit: 10, land: 0
            };
            var cost = Cost.calculate(costInput, valuationYear(item));
            var buildings = (Array.isArray(costInput.buildings) ? costInput.buildings : Object.values(costInput.buildings || {})).slice();
            var rows = buildings.concat(canEdit ? [{}] : []);
            var lightTitle = t('Light structural element: economic life 40 years');
            var body = '<form method="post" action="' + FV.route('admin.real-estates.approaches.cost', item.id) + '">' + X.method('PUT') +
                '<p class="field-hint" style="margin-bottom: 10px">' + t('Buildings to be valued: the cost of replacing each one (area or volume × cost per unit, with the developer\'s profit), less physical wear (by age and economic life, or as assessed), functional and external obsolescence; plus the value of the land.') + '</p>' +
                '<div class="table-wrap"><table class="table cost-table" data-rows><thead><tr>' +
                '<th>' + t('Building') + '</th><th>' + t('Area or volume') + '</th><th>' + t('Unit') + '</th><th>' + t('Replacement cost per unit') + '</th>' +
                '<th>' + t('Year built') + '</th><th>' + t('Life, years') + '</th><th>' + t('Physical wear, %') + '</th><th>' + t('Functional, %') + '</th><th>' + t('External, %') + '</th>' +
                '<th title="' + lightTitle + '">' + t('Light') + '</th><th></th></tr></thead><tbody>' +
                rows.map(function (b, i) {
                    var n = 'buildings[' + i + ']', d = dis(canEdit);
                    return '<tr data-row>' +
                        '<td><input class="input" name="' + n + '[name]" value="' + e(b.name || '') + '" placeholder="' + t('e.g. Main building') + '"' + d + '></td>' +
                        '<td><input class="input w-90" name="' + n + '[quantity]" value="' + e(trimmed(b.quantity)) + '" inputmode="decimal"' + d + '></td>' +
                        '<td><select class="input w-80" name="' + n + '[unit]"' + d + '><option value="m2"' + ((b.unit || 'm2') === 'm2' ? ' selected' : '') + '>' + t('m²') + '</option><option value="m3"' + (b.unit === 'm3' ? ' selected' : '') + '>' + t('m³') + '</option></select></td>' +
                        '<td><input class="input w-140" name="' + n + '[rate]" value="' + e(trimmed(b.rate)) + '" inputmode="decimal"' + d + '></td>' +
                        '<td><input class="input w-80" name="' + n + '[year_built]" value="' + e(has(b.year_built) ? b.year_built : '') + '" inputmode="numeric"' + d + '></td>' +
                        '<td><input class="input w-70" name="' + n + '[life]" value="' + e(has(b.life) ? b.life : '') + '" inputmode="numeric" placeholder="' + (b.light ? Cost.LIGHT_LIFE : Cost.LIFE) + '"' + d + '></td>' +
                        '<td><input class="input w-70" name="' + n + '[wear]" value="' + e(trimmed(b.wear)) + '" inputmode="decimal" placeholder="' + t('by age') + '"' + d + '></td>' +
                        '<td><input class="input w-70" name="' + n + '[functional]" value="' + e(trimmed(b.functional)) + '" inputmode="decimal" placeholder="0"' + d + '></td>' +
                        '<td><input class="input w-70" name="' + n + '[external]" value="' + e(trimmed(b.external)) + '" inputmode="decimal" placeholder="0"' + d + '></td>' +
                        '<td class="c"><input type="checkbox" name="' + n + '[light]" value="1"' + (b.light ? ' checked' : '') + d + ' aria-label="' + lightTitle + '"></td>' +
                        '<td>' + (canEdit ? '<button type="button" class="btn btn-sm btn-icon btn-ghost" data-row-remove title="' + t('Delete') + '" aria-label="' + t('Delete') + '">' + FV.icon('x', 14) + '</button>' : '') + '</td></tr>';
                }).join('') + '</tbody></table></div>';
            Object.keys(FV.current.errors).filter(function (k) { return k.indexOf('buildings.') === 0; }).forEach(function (k) {
                body += '<p class="field-error">' + e(FV.current.errors[k][0]) + '</p>';
            });
            var actWear = FV.InspectionAct.build(R.values(item)).wear;
            if (actWear !== null) {
                body += '<p class="field-hint" style="margin-top: 8px">' + FV.icon('clipboard-check', 14) + ' ' + t('Physical wear by the inspection act: :wear %. It can be written into "Physical wear, %" instead of the wear by age.', { wear: F.number(actWear, 1) }) + '</p>';
            }
            body += '<div class="form-grid" style="margin-top: 12px">' +
                X.field({ name: 'profit', label: FV.__('Developer profit, %'), value: has(costInput.profit) ? costInput.profit : 0, span: 3, suffix: '%', attrs: canEdit ? '' : 'disabled' }) +
                X.field({ name: 'land', label: FV.__('Land value (right of use)'), value: has(costInput.land) ? costInput.land : 0, money: true, suffix: FV.__('sum'), span: 5, attrs: canEdit ? '' : 'disabled' }) +
                (canEdit ? '<div class="field span-4 approach-buttons"><button type="button" class="btn btn-sm" data-row-add>' + FV.icon('plus', 14) + ' ' + t('Add a building') + '</button>' +
                    '<button class="btn btn-primary btn-sm" type="submit">' + FV.icon('refresh-cw', 14) + ' ' + t('Save and recalculate') + '</button></div>' : '') +
                '</div></form>';
            if (cost.rows.length) {
                body += '<div class="table-wrap" style="margin-top: 14px"><table class="table table-compact"><thead><tr><th>' + t('Building') + '</th><th class="num">' + t('Replacement cost') + '</th><th class="num">' + t('Physical wear, %') + '</th><th class="num">' + t('Total depreciation, %') + '</th><th class="num">' + t('Value') + '</th></tr></thead><tbody>' +
                    cost.rows.map(function (r) {
                        return '<tr><td>' + e(r.name || '—') + '</td><td class="num">' + e(F.money(r.replacement)) + '</td><td class="num">' + e(trimmed(r.physical)) + '</td><td class="num">' + e(trimmed(r.depreciation)) + '</td><td class="num"><strong>' + e(F.money(r.value)) + '</strong></td></tr>';
                    }).join('') +
                    (cost.land > 0 ? '<tr><td>' + t('Land value (right of use)') + '</td><td colspan="3"></td><td class="num">' + e(F.money(cost.land)) + '</td></tr>' : '') +
                    '<tr class="total"><td colspan="4">' + t('Value by the cost approach') + '</td><td class="num"><strong>' + e(F.money(cost.value)) + '</strong></td></tr></tbody></table></div>';
            }
            html += X.card({ title: FV.__('Cost approach'), icon: 'hammer', attrs: 'id="cost-approach"', actions: cost.value ? '<span class="badge badge-brand">' + e(F.money(cost.value)) + '</span>' : '' }, body);
        }

        if (applied.indexOf('income') >= 0 && (onlyOne || 'income') === 'income') {
            var inc = report.income || { area: has(item.useful_area) ? item.useful_area : item.total_area, rent: null, vacancy: 10, opex: 15, cap: 14 };
            var income = Income.calculate(inc);
            var a = canEdit ? '' : 'disabled';
            var ib = '<form method="post" action="' + FV.route('admin.real-estates.approaches.income', item.id) + '">' + X.method('PUT') +
                '<div class="form-grid">' +
                X.field({ name: 'area', label: FV.__('Rentable area'), value: inc.area, money: true, suffix: FV.__('m²'), span: 3, attrs: a }) +
                X.field({ name: 'rent', label: FV.__('Monthly rent per m²'), value: inc.rent, money: true, suffix: FV.__('sum'), span: 3, attrs: a }) +
                X.field({ name: 'vacancy', label: FV.__('Vacancy and losses, %'), value: inc.vacancy, span: 2, suffix: '%', attrs: a }) +
                X.field({ name: 'opex', label: FV.__('Operating expenses, %'), value: inc.opex, span: 2, suffix: '%', attrs: a }) +
                X.field({ name: 'cap', label: FV.__('Capitalisation rate, %'), value: inc.cap, span: 2, suffix: '%', attrs: a }) +
                '</div>' +
                (canEdit ? '<div class="approach-buttons" style="margin-top: 10px"><button class="btn btn-primary btn-sm" type="submit">' + FV.icon('refresh-cw', 14) + ' ' + t('Save and recalculate') + '</button></div>' : '') +
                '</form>';
            if (income.pgi > 0) {
                ib += '<div class="grid grid-4 approach-results">' +
                    '<div class="result-box"><span>' + t('Potential gross income per year') + '</span><strong>' + e(F.money(income.pgi)) + '</strong></div>' +
                    '<div class="result-box"><span>' + t('Effective gross income') + '</span><strong>' + e(F.money(income.egi)) + '</strong></div>' +
                    '<div class="result-box"><span>' + t('Net operating income') + '</span><strong>' + e(F.money(income.noi)) + '</strong></div>' +
                    '<div class="result-box"><span>' + t('Value by the income approach') + '</span><strong>' + (income.value ? e(F.money(income.value)) : '—') + '</strong></div></div>';
            }
            html += X.card({ title: FV.__('Income approach'), icon: 'trending-up', attrs: 'id="income-approach"', actions: income.value ? '<span class="badge badge-brand">' + e(F.money(income.value)) + '</span>' : '' }, ib);
        }
        return html;
    }
    FV.RealEstateApproaches = approaches;

    /* ------------------------------------------------------------------ */
    /* The portal page                                                     */
    /* ------------------------------------------------------------------ */

    /** Storeys 1–60, as on the portal (a value saved before stays in the list). */
    function storeys(current) {
        var list = [];
        for (var n = 1; n <= 60; n++) list.push(n);
        if (has(current) && (parseInt(current, 10) < 1 || parseInt(current, 10) > 60)) list.unshift(parseInt(current, 10));
        return list.map(function (n) { return [n, FV.__(':n storey', { n: n })]; });
    }

    /** Landmarks typed before, the most used first, in the alphabet of the language. */
    function landmarks() {
        var groups = FV.groupBy(FV.Obj.visible(TABLE).filter(function (r) { return FV.filled(r.landmark); }), 'landmark');
        var seen = {}, out = [];
        Object.keys(groups).sort(function (a, b) { return groups[b].length - groups[a].length; }).slice(0, 300).forEach(function (n) {
            var name = FV.forLocale(n), k = name.toLowerCase();
            if (!seen[k]) { seen[k] = true; out.push(name); }
        });
        return out;
    }

    function portalTop(item, rv) {
        var residential = item.kind === 'residential';
        var exists = !!item.id;
        var choices = function (key, list) { return R.choices(key, rv[key], list); };
        var appliedOld = FV.old('approaches', item.approaches || []);
        appliedOld = (Array.isArray(appliedOld) ? appliedOld : Object.values(appliedOld || {})).filter(FV.filled).map(String);
        var purpose = FV.old('purpose', item.purpose || (exists ? null : 'collateral'));

        var cad = FV.old('cadastral_number', item.cadastral_number);
        var left = X.select({ name: 'property_type', label: FV.__('Type of the property'), options: choices('property_type'), value: rv.property_type, span: 12, required: true }) +
            O.owner(O.personRows(mod, item)) +
            '<fieldset class="field span-12 portal-ticks"><legend>' + t('Approach methods') + '<span class="req">*</span></legend>' +
            '<input type="hidden" name="approaches[]" value=""><div class="tick-row">' +
            ['cost', 'income', 'comparative'].map(function (a) {
                return '<label class="tick"><input type="checkbox" name="approaches[]" value="' + a + '"' + (appliedOld.indexOf(a) >= 0 ? ' checked' : '') + '> <span>' + e(Approach.label(a)) + '</span></label>';
            }).join('') + '</div>' +
            (FV.errors.has('approaches') ? '<p class="field-error">' + e(FV.errors.first('approaches')) + '</p>' : '') + '</fieldset>' +
            X.select({ name: 'purpose', label: FV.__('Purpose of valuation'), options: FV.Enum.ValuationPurpose.portalOptions(purpose), value: purpose, span: 12, required: true }) +
            X.field({ name: 'name', label: FV.__('Object'), value: item.name, span: 12, required: true }) +
            '<div class="field span-12"><label for="f-cadastral_number">' + t('Cadastral number of the real estate') + '<span class="req">*</span><span class="label-alert">(' + t('Press the button to get the cadastral data!') + ')</span></label>' +
            '<div class="input-row joined"><input id="f-cadastral_number" name="cadastral_number" data-history="cadastral" data-cadastral autocomplete="off" placeholder="10:01:05:01:02:0123" value="' + e(cad) + '" class="' + FV.cls('input', { 'is-invalid': FV.errors.has('cadastral_number') }) + '">' +
            '<button type="button" class="btn btn-info" data-reveal="cadastre-note">' + t('Get the data') + '</button></div>' +
            FV.errorP('cadastral_number') +
            '<p class="field-hint" id="cadastre-note" hidden>' + t('There is no direct connection to the cadastre system. Upload the cadastral extract under "Documents": the data is read from it.') + '</p></div>' +
            X.select({ name: 'amenities[]', label: FV.__('Special amenities'), options: R.choicesOf('amenities', rv.amenities || []), value: rv.amenities || [], span: 12, required: true, placeholder: '' }) +
            X.select({ name: 'architecture', label: FV.__('Architectural style (facade)'), options: choices('architecture'), value: rv.architecture, span: 12, required: true });

        var right = X.select({ name: 'function', label: FV.__('Purpose of use'), options: choices('function', R.OPTIONS[residential ? 'function_residential' : 'function_nonresidential']), value: rv['function'], span: 12, required: true }) +
            X.select({ name: 'repair', label: FV.__('Repair condition'), options: choices('repair'), value: rv.repair, placeholder: '', span: 12, required: true }) +
            X.field({ name: 'completion', type: 'number', label: FV.__('Construction completed (%)'), value: num(rv.completion).toFixed(2), span: 12, required: true, attrs: 'min="0" max="100"' }) +
            X.select({ name: 'appraiser_id', label: FV.__('Appraiser'), options: appraiserOptions(item), value: item.appraiser_id, placeholder: '', span: 12 }) +
            '<div class="field span-12"><input type="hidden" name="light" value="0">' +
            '<label class="tick"><input type="checkbox" name="light" value="1"' + (truthy(FV.old('light', rv.light || false)) ? ' checked' : '') + '> <span>' + t('Light structural element') + '</span></label></div>' +
            O.contract(item) +
            X.textarea({ name: 'identification', label: FV.__('Opinion of the appraiser on the identification'), value: rv.identification, span: 12, rows: 2 }) +
            '<div class="field span-12 portal-map"><label>' + t('Where it is located') + '</label><div class="form-grid">' + O.mapPicker(item, true) + '</div></div>';

        return '<div class="portal-cols"><div class="portal-col form-grid">' + left + '</div><div class="portal-col form-grid">' + right + '</div></div>';
    }

    /** User::appraisers(), with the one already assigned. */
    function appraiserOptions(item) {
        var list = FV.User.appraiserOptions();
        if (item && item.appraiser_id && !list.some(function (o) { return String(o[0]) === String(item.appraiser_id); })) {
            var u = FV.DB.find('users', item.appraiser_id);
            if (u) list.push([u.id, u.name]);
        }
        // The person signed in is marked, as in the original: "NAME (Ўзим)".
        var me = FV.Auth.id();
        return list.map(function (o) { return String(o[0]) === String(me) ? [o[0], o[1] + ' (' + FV.__('Myself') + ')'] : o; });
    }

    function mainFields(item, rv) {
        var market = FV.old('value_kind', rv.value_type === R.MARKET_VALUE ? 'market' : 'other') === 'market';
        var otherTypes = R.OPTIONS.value_type.filter(function (v) { return v !== R.MARKET_VALUE; });
        var otherValue = FV.old('value_type', market ? null : rv.value_type);
        var index = rv.market_index;
        var useIndex = truthy(FV.old('use_index', has(index) ? '1' : ''));
        var regionId = FV.old('region_id', item.region_id);
        var total = item.total_area;

        var left = X.field({ name: 'cadastral_value', label: FV.__('Cadastral or book value'), value: item.cadastral_value, money: true, span: 12, required: true }) +
            X.select({ name: 'region_id', label: FV.__('Select the region'), options: FV.Region.options(), value: item.region_id, placeholder: '', span: 12, required: true, attrs: 'data-region-select="data-region-select"' }) +
            X.select({ name: 'district_id', label: FV.__('Select the district'), options: O.districtOptions(regionId), value: item.district_id, placeholder: '', span: 12, required: true, attrs: 'data-district-select="data-district-select"' }) +
            X.field({
                name: 'landmark', label: FV.__('Select the landmark'), value: FV.forLocale(item.landmark), span: 12, required: true, 'class': 'input-select',
                attrs: 'list="landmarks" data-landmarks-url="' + FV.path('admin.landmarks') + '" data-loading="' + t('The landmarks of the district are being loaded…') + '"' +
                    ' data-count="' + t(':count landmarks of the district: choose one from the list or type it.') + '" data-failed="' + t('The list of landmarks could not be taken from the map now: type the landmark.') + '"' +
                    ' data-none="' + t('No landmarks of this district were found on the map: type the landmark.') + '" data-nothing="' + t('No such landmark in the list: it can be typed as it is.') + '"' +
                    ' data-landmark-find="data-landmark-find" data-found="' + t('Marked on the map: :place') + '" data-not-found="' + t('The landmark was not found on the map: mark the point on the map yourself.') + '" autocomplete="off"'
            }) +
            X.field({ name: 'address', label: FV.__('Address of the real estate'), value: item.address, span: 12, required: true }) +
            '<div class="field span-12 number-box"><p><span>' + t('Letter №') + ':</span> ' + e(rv.letter_number || '') + '</p>' +
            (item.id
                ? '<p><span>' + t('Contract №') + ':</span> ' + e(item.contract_number || '') + (item.contract_date ? ' · ' + e(F.date(item.contract_date)) : '') + '</p>'
                : '<p><span>' + t('Contract №') + ':</span> <span class="number-next" title="' + t('Leave empty to get the next number.') + '">' + e(FV.DocumentNumber.next('contract', null, true)) + '</span></p>') +
            '<p><span>' + t('Report №') + ':</span> ' + e(item.report_number || '') + '</p></div>';

        var right = X.field({ name: 'land_area', label: FV.__('Total land area of the real estate (m²)'), value: item.land_area, money: true, span: 12, required: true }) +
            X.field({ name: 'built_up_area', label: FV.__('Total built-up area of the real estate (m²)'), value: item.built_up_area, money: true, span: 12, required: true }) +
            X.field({ name: 'useful_area', label: FV.__('Total useful area of the real estate (m²)'), value: item.useful_area, money: true, span: 12, required: true }) +
            '<div class="field span-12"><label for="f-total_area">' + t('Total area of the real estate (m²)') + '</label><div class="total-area-row">' +
            '<input id="f-total_area" name="total_area" type="text" inputmode="decimal" data-money autocomplete="off" class="' + FV.cls('input', { 'is-invalid': FV.errors.has('total_area') }) + '"' +
            ' value="' + e(FV.old('total_area', has(total) ? F.number(total, Number(total) % 1 ? 2 : 0) : '')) + '">' +
            '<label class="tick tick-caps area-copy"><input type="checkbox" data-area-copy> <span>' + t('Calculate from the total area') + '</span></label></div>' +
            FV.errorP('total_area') + '</div>' +
            X.select({ name: 'wall_material', label: FV.__('Type of construction'), options: R.choices('construction', item.wall_material), value: item.wall_material, placeholder: '', span: 12, required: true }) +
            '<div class="field span-12"><input type="hidden" name="detached" value="0">' +
            '<label class="tick"><input type="checkbox" name="detached" value="1" data-detached' + (truthy(FV.old('detached', rv.detached || false)) ? ' checked' : '') + '> <span>' + t('Detached building') + '</span></label></div>' +
            X.select({ name: 'floors_total', label: FV.__('Number of storeys'), options: storeys(item.floors_total), value: item.id ? item.floors_total : 1, placeholder: '', span: 12 }) +
            // A detached building has storeys of its own, not a storey in a block: the storey goes away.
            '<div class="span-12" data-floor-field' + (truthy(FV.old('detached', rv.detached || false)) ? ' hidden' : '') + '>' +
            X.select({ name: 'floor', label: FV.__('Storey'), options: storeys(item.floor), value: item.id ? item.floor : 1, placeholder: '', span: 12 }) + '</div>' +
            X.field({ name: 'year_built', type: 'number', label: FV.__('Year built'), value: item.year_built, span: 12, attrs: 'min="1800"' }) +
            '<fieldset class="field span-12 portal-ticks" data-value-kind><legend>' + t('Choose the type of value being determined for the real estate') + '<span class="req">*</span></legend>' +
            '<div class="tick-row"><label class="tick"><input type="radio" name="value_kind" value="market"' + (market ? ' checked' : '') + '> <span>' + t('Market value') + '</span></label>' +
            '<label class="tick"><input type="radio" name="value_kind" value="other"' + (!market ? ' checked' : '') + '> <span>' + t('Other than the market value') + '</span></label>' +
            '<select class="' + FV.cls('input input-sm', { 'is-invalid': FV.errors.has('value_type') }) + '" name="value_type" aria-label="' + t('Type of value') + '" data-value-other' + (market ? ' hidden disabled' : '') + '>' +
            '<option value="">—</option>' + R.choices('value_type', otherValue, otherTypes).map(function (o) {
                return '<option value="' + e(o[0]) + '"' + (otherValue === o[0] ? ' selected' : '') + '>' + e(o[1]) + '</option>';
            }).join('') + '</select></div>' + FV.errorP('value_type') + '</fieldset>' +
            X.select({ name: 'ownership_form', label: FV.__('Form of ownership'), options: R.choices('ownership_form', rv.ownership_form), value: rv.ownership_form, span: 12, required: true }) +
            X.select({ name: 'land_rights', label: FV.__('Ownership right to the land plot'), options: R.choices('land_rights', rv.land_rights), value: rv.land_rights, span: 12, required: true }) +
            '<div class="field span-12 portal-index" data-index><input type="hidden" name="use_index" value="0">' +
            '<label class="tick"><input type="checkbox" name="use_index" value="1"' + (useIndex ? ' checked' : '') + ' data-index-toggle> <span>' + t('Adjust the comparative approach by the index') + '</span></label>' +
            '<span class="portal-index-value"' + (useIndex ? '' : ' hidden') + ' data-index-value><label for="f-portal-index">' + t('Price index, % per month') + '</label>' +
            '<input id="f-portal-index" name="market_index" inputmode="decimal" class="' + FV.cls('input input-sm', { 'is-invalid': FV.errors.has('market_index') }) + '"' +
            ' value="' + e(FV.old('market_index', has(index) ? num(index).toFixed(2).replace(/0+$/, '').replace(/\.$/, '') : '')) + '"' + (useIndex ? '' : ' disabled') + '></span>' +
            FV.errorP('market_index') + '</div>' +
            (item.id ? '<div class="field span-12"><div class="btn-group">' +
                '<a class="btn btn-success" href="' + FV.route('admin.real-estates.act', item.id) + '" data-act-open>' + FV.icon('list', 16) + ' ' + t('Enter the data of the act') + '</a>' +
                '<a class="btn btn-info" href="' + FV.route('admin.real-estates.survey', item.id) + '" data-act-open>' + FV.icon('list', 16) + ' ' + t('Questionnaire data') + '</a></div></div>' : '');

        return '<div class="portal-cols"><div class="portal-col form-grid">' + left + '</div><div class="portal-col form-grid">' + right + '</div></div>' +
            '<datalist id="landmarks">' + landmarks().map(function (l) { return '<option value="' + e(l) + '">'; }).join('') + '</datalist>';
    }

    /** _portal-approach: the data and value of an approach, or the reason it was refused. */
    function portalApproach(item, approach, applied, rv, canEdit) {
        var isApplied = applied.indexOf(approach) >= 0;
        var analogs = function () { return O.analogs ? O.analogs(mod, item) : ''; };
        var toggle = FV.route('admin.real-estates.approaches.toggle', { id: item.id, approach: approach });
        var html = '';
        if (isApplied) {
            html += approach === 'comparative' ? analogs() : approaches(item, approach);
            if (canEdit) {
                html += '<form method="post" action="' + toggle + '" class="portal-refuse">' + X.method('PUT') + '<input type="hidden" name="applied" value="0">' +
                    '<input class="input input-sm" name="reason" maxlength="2000" placeholder="' + t('Why the approach is not applied (printed in the report)') + '" aria-label="' + t('Reason') + '">' +
                    '<button class="btn btn-sm btn-danger" type="submit">' + FV.icon('circle-x', 14) + ' ' + t('Refuse the approach') + '</button></form>';
            }
        } else {
            html += '<p class="portal-reason-text">' + e(rv['reason_' + approach]) + '</p>';
            if (canEdit) {
                html += '<form method="post" action="' + toggle + '">' + X.method('PUT') + '<input type="hidden" name="applied" value="1">' +
                    '<button class="btn btn-sm btn-success" type="submit">' + FV.icon('check', 14) + ' ' + t('Apply the approach') + '</button></form>';
            }
            if (approach === 'comparative') html += analogs();
        }
        return html;
    }

    function reconciliationBody(item, rv, recon, applied, canEdit) {
        var by = recon.scores || {};
        var first = ['cost', 'comparative', 'income'], second = ['cost', 'income', 'comparative'];
        var short = { cost: FV.__('Cost approach (Kxar)'), comparative: FV.__('Comparative approach (Kqiyos)'), income: FV.__('Income approach (Kdar)') };
        var sum = function (a) { return (by[a] || []).reduce(function (s, x) { return s + x; }, 0); };
        var factors = R.RECONCILIATION_FACTORS;
        var html = '<div class="recon-box"><h3 class="recon-title">' + e(item.name) + '</h3><div class="table-wrap"><table class="table portal-table recon-table"><thead><tr>' +
            '<th>' + t('In finding the shares the appraiser is to analyse the following main factors') + '</th>' +
            first.map(function (a) { return '<th class="c">' + e(short[a]) + '</th>'; }).join('') + '</tr></thead><tbody>' +
            factors.map(function (factor, i) {
                return '<tr><td>' + t(factor) + '</td>' + first.map(function (a) {
                    if (canEdit && applied.indexOf(a) >= 0) {
                        var v = FV.old('scores.' + i + '.' + a, parseInt(((rv.scores || [])[i] || {})[a] || 0, 10) || 0);
                        return '<td class="c"><input class="input recon-score" form="reconciliation-form" name="scores[' + i + '][' + a + ']" value="' + e(v) + '" type="number" min="0" max="10" step="1" inputmode="numeric" aria-label="' + t(factor) + ' — ' + e(Approach.label(a)) + '"></td>';
                    }
                    return '<td class="c">' + e(F.number((by[a] || [])[i] || 0, 2)) + '</td>';
                }).join('') + '</tr>';
            }).join('') +
            '<tr><td>' + t('Total of the comparative measures') + '</td>' + first.map(function (a) { return '<td class="c">' + e(F.number(sum(a), 2)) + '</td>'; }).join('') + '</tr>' +
            '<tr><td>' + t('Total of the comparative measures (arithmetic mean)') + '</td>' + first.map(function (a) { return '<td class="c">' + e(F.number(sum(a) / Math.max(1, factors.length), 4)) + '</td>'; }).join('') + '</tr>' +
            '</tbody></table></div>' +
            '<div class="table-wrap"><table class="table portal-table recon-table"><thead><tr class="recon-group"><th></th><th class="c" colspan="3">' + t('Buildings and structures') + '</th></tr>' +
            '<tr><th>' + t('Approaches') + '</th>' + second.map(function (a) { return '<th class="c">' + e(Approach.label(a)) + '</th>'; }).join('') + '</tr></thead><tbody>' +
            '<tr><td>' + t('Value found') + '</td>' + second.map(function (a) {
                var isApplied = applied.indexOf(a) >= 0, v = isApplied ? item['value_' + a] : null;
                return '<td class="' + FV.cls('c', { 'recon-missing': isApplied && !has(v) }) + '">' + (has(v) ? e(F.number(v, 2)) : (isApplied ? t('Not calculated yet') : t('Not applied'))) + '</td>';
            }).join('') + '</tr>' +
            '<tr><td>' + t('Coefficients of the comparative measures') + '</td>' + second.map(function (a) { return '<td class="c">' + e(F.number(recon.weights[a] || 0, 5)) + '</td>'; }).join('') + '</tr>' +
            '<tr><td>' + t('Measure values') + '</td>' + second.map(function (a) { return '<td class="c">' + e(F.number((recon.weights[a] || 0) * num(item['value_' + a] || 0), 2)) + '</td>'; }).join('') + '</tr>' +
            '<tr><td>' + t('Formula of the final amount:') + '</td><td class="c" colspan="3">' + t('Kyak = Kxar * C1 + Kdar * C2 + Kqiyos * C3') + '</td></tr>' +
            '<tr class="recon-total"><td>' + t('Final amount of the object of valuation:') + '</td><td class="c" colspan="3">' + (recon.reconciled > 0 ? e(F.number(recon.reconciled, 2)) : '—') + '</td></tr>' +
            '</tbody></table></div></div>';

        var usd = FV.Currency.toUsd(item.market_value);
        html += '<form method="post" action="' + FV.route('admin.real-estates.value', item.id) + '" class="portal-value" id="reconciliation-form">' + X.method('PUT') +
            '<fieldset class="form-grid"' + dis(canEdit) + '>' +
            X.field({ name: 'market_value', label: FV.__('Market value (final)'), value: item.market_value, money: true, suffix: FV.__('sum'), span: 4, hint: usd ? '≈ ' + F.number(usd) + ' USD · ' + FV.__('at the Central Bank rate') : null }) +
            '<div class="field span-8 portal-value-actions">' +
            (canEdit ? '<button class="btn btn-success" type="submit">' + FV.icon('check', 16) + ' ' + t('Save') + '</button>' +
                (recon.reconciled > 0 && (item.report || {}).final_typed ? '<button class="btn btn-info" type="submit" name="reconciled" value="1">' + FV.icon('calculator', 16) + ' ' + t('Use the reconciled value') + '</button>' : '') +
                '<a class="btn" href="' + FV.route('admin.real-estates.report.edit', item.id) + '#step-approaches">' + FV.icon('sliders-horizontal', 16) + ' ' + t('Scores of the approaches') + '</a>' : '') +
            '</div></fieldset></form>';
        return html;
    }

    function portal(item, query) {
        var exists = !!item.id;
        var kind = item.kind || 'nonresidential';
        mod.resolveKind(query || {}, item);
        var canEdit = !exists || FV.can('edit-valuation', item);
        var applied = exists ? FV.Obj.approachList(item) : [];
        var rv = R.values(item);
        var recon = exists ? R.reconciliation(item, rv.scores) : { weights: {}, reconciled: 0 };
        var back = FV.route(mod.routeName('index'), mod.routeParams(item));
        var kindLabel = FV.Enum.RealEstateKind.label(kind);
        var later = '<p class="muted">' + t('The approaches are calculated after the object is saved.') + '</p>';

        var html = '<div class="portal">';
        if (FV.errors.any()) html += '<div class="toast toast-error" role="alert">' + FV.icon('triangle-alert', 18) + ' ' + t('Please correct the highlighted fields.') + '</div>';
        html += O.steps(mod, item);

        html += '<section class="card portal-card"><header class="portal-card-head"><h2>' + t('Enter the real estate data (:kind)', { kind: kindLabel }) + '</h2>' +
            '<details class="mobile-pop"><summary class="btn btn-success">' + FV.icon('file-text', 16) + ' ' + t('Get the data through the mobile application') + '</summary>' +
            '<div class="mobile-pop-body"><div class="qr" data-qr="' + e(location.href.split('#')[0] + (exists ? FV.route('admin.real-estates.show', item.id) : '#' + FV.request.full)) + '" role="img" aria-label="QR"></div>' +
            '<p>' + t('Scan the code with the phone: the page opens there, photos and documents are taken with its camera.') + '</p></div></details></header>';

        html += '<form method="post" id="object-form" class="portal-form portal-card-body" data-object-form action="' + (exists ? FV.route('admin.real-estates.main', item.id) : FV.route(mod.routeName('store'))) + '">' +
            (exists ? X.method('PUT') : '<input type="hidden" name="kind" value="' + e(kind) + '">') +
            '<fieldset class="portal-fields"' + dis(canEdit) + '>' + portalTop(item, rv) + '</fieldset>' +
            '<details class="portal-fold" id="main" open><summary>' + t('Main data of the real estate') + '</summary>' +
            '<fieldset class="portal-fields"' + dis(canEdit) + '>' + mainFields(item, rv) + '</fieldset></details></form>';

        // A new object: its files can be chosen before the fields above are filled; they are saved with it (Save below).
        html += '<div class="portal-card-body portal-folds">' +
            '<details class="portal-fold" id="documents-section"' + (exists ? '' : ' open') + '><summary>' + t('Documents submitted for the valuation of the real estate') + '</summary>' +
            '<div class="portal-body portal-cards-flat">' + (exists ? O.documents(TABLE, item) : newDocuments(canEdit)) + '</div></details>';

        ['comparative', 'income'].forEach(function (approach) {
            var value = exists ? item['value_' + approach] : null;
            html += '<details class="portal-fold" id="approach-' + approach + '" data-remember><summary>' +
                (approach === 'comparative' ? t('Comparative approach') : t('Income approach')) +
                (exists && applied.indexOf(approach) < 0 ? '<span class="portal-refused">(' + t('refused') + ')</span>' : '') +
                (has(value) && applied.indexOf(approach) >= 0 ? '<span class="portal-sum">' + e(F.money(value)) + '</span>' : '') +
                '</summary><div class="portal-body portal-cards-flat">' + (exists ? portalApproach(item, approach, applied, rv, canEdit) : later) + '</div></details>';
        });

        html += '<details class="portal-fold" id="reconciliation"><summary>' + t('Reconciliation step') +
            (has(item.market_value) ? '<span class="portal-sum">' + e(F.money(item.market_value)) + '</span>' : '') + '</summary>' +
            '<div class="portal-body">' + (exists ? reconciliationBody(item, rv, recon, applied, canEdit) : later) + '</div></details></div>';

        html += '<div class="portal-card-body portal-card-end">';
        if (exists) {
            var withQr = FV.PublicSite && FV.PublicSite.enabled();
            html += '<div class="portal-files pdf-buttons">' +
                (withQr ? '<a class="btn" href="' + FV.route('admin.real-estates.report.pdf', { id: item.id, qr: 1 }) + '" data-pdf>' + FV.icon('qr-code', 14) + ' ' + t('Report PDF QR Code') + '</a>' : '') +
                '<a class="btn" href="' + FV.route('admin.real-estates.report.pdf', { id: item.id, qr: 0 }) + '" data-pdf>' + FV.icon('file-text', 14) + ' ' + t('Report PDF') + '</a>' +
                (withQr ? '<a class="btn" href="' + FV.route(mod.routeName('contract.pdf'), { id: item.id, qr: 1 }) + '" data-pdf>' + FV.icon('qr-code', 14) + ' ' + t('Contract PDF QR Code') + '</a>' : '') +
                '<a class="btn" href="' + FV.route(mod.routeName('contract.pdf'), item.id) + '" data-pdf>' + FV.icon('file-pen-line', 14) + ' ' + t('Contract PDF') + '</a>' +
                '<a class="btn" href="' + FV.route('admin.real-estates.report', item.id) + '" target="_blank">' + FV.icon('scroll-text', 14) + ' ' + t('Valuation report') + '</a>' +
                '<a class="btn" href="' + FV.route(mod.routeName('print'), item.id) + '" target="_blank">' + FV.icon('printer', 14) + ' ' + t('Certificate') + '</a>' +
                (canEdit ? '<a class="btn" href="' + FV.route('admin.real-estates.report.edit', item.id) + '">' + FV.icon('list-checks', 14) + ' ' + t('Prepare the report') + '</a>' : '') +
                '</div>';
        }
        html += '<details class="portal-fold" id="approach-cost"><summary>' + t('Enter the buildings to be valued') +
            (exists && applied.indexOf('cost') < 0 ? '<span class="portal-refused">' + t('Cost approach') + ' (' + t('refused') + ')</span>'
                : has(item.value_cost) ? '<span class="portal-sum">' + e(F.money(item.value_cost)) + '</span>' : '') +
            '</summary><div class="portal-body portal-cards-flat">' + (exists ? portalApproach(item, 'cost', applied, rv, canEdit) : later) + '</div></details>';

        html += O.status(mod, item);

        html += '<div class="portal-actions portal-bottom">' +
            (!exists ? '<a class="btn btn-fill-danger" href="' + back + '">' + t('Cancel') + '</a>' : '') +
            O.reasons(mod, item) +
            (canEdit ? '<button class="btn btn-success" type="submit" form="object-form">' + t('Save') + '</button>' : '') +
            (exists && FV.can('delete-records') ? '<form method="post" action="' + FV.route(mod.routeName('destroy'), item.id) + '" class="portal-delete" data-confirm="' + t('Delete this record? It can be restored by an administrator.') + '">' + X.method('DELETE') +
                '<button class="btn btn-danger btn-icon" type="submit" title="' + t('Delete') + '" aria-label="' + t('Delete') + '">' + FV.icon('trash-2', 16) + '</button></form>' : '') +
            '</div>';
        if (exists) html += '<p class="portal-notice" data-eimzo-status>' + FV.icon('triangle-alert', 16) + ' <strong>' + t('E-IMZO is not connected!') + '</strong></p>';
        html += '</div></section></div>';

        return {
            title: FV.__('Valuation of real estate (:kind)', { kind: kindLabel }),
            nav: 'realestate.' + kind,
            icon: mod.icon(),
            content: html,
            init: exists ? null : restoreChosen
        };
    }
    FV.RealEstatePortal = portal;

    /*
     * The files of a new object, chosen in its boxes before it is saved. When
     * the saving is refused (a field above is wrong) the page is drawn again:
     * the files chosen are put back in their boxes, nobody chooses them twice.
     */
    var chosen = null;
    function newDocuments(canEdit) {
        var K = FV.DocumentKind;
        return '<p class="muted">' + t('The files are saved together with the object: choose them now, fill in the fields when you like, then press Save.') + '</p>' +
            '<div class="portal-docs">' + K.slotsFor('real_estate').map(function (kind) {
                var label = K.portalLabel(kind);
                return '<div class="field portal-doc"><span class="portal-doc-label">' + e(label) + '</span>' +
                    '<label class="portal-drop" data-portal-drop><input type="file" form="object-form" name="documents[' + kind + '][]" multiple' +
                    ' accept="' + (kind === 'photo' ? 'image/*' : FV.Attachment.ACCEPT) + '" data-portal-drop-input data-new-docs="' + kind + '" aria-label="' + e(label) + '"' + (canEdit ? '' : ' disabled') + '>' +
                    '<span data-portal-drop-text>' + t('Click here to upload the file!') + '</span></label>' +
                    FV.errorP('documents.' + kind + '.*') + '</div>';
            }).join('') + '</div>';
    }
    function restoreChosen(root) {
        if (!chosen || typeof DataTransfer !== 'function') return;
        FV.$$('[data-new-docs]', root).forEach(function (input) {
            var files = chosen[input.dataset.newDocs];
            if (!files || !files.length) return;
            var dt = new DataTransfer();
            files.forEach(function (f) { dt.items.add(f); });
            input.files = dt.files;
            input.dispatchEvent(new Event('change'));
        });
    }
    // Another page than the new object: what was chosen there is let go.
    window.addEventListener('hashchange', function () {
        if (chosen && !/^#\/admin\/real-estates\/create\b/.test(location.hash)) chosen = null;
    });

    /* ------------------------------------------------------------------ */
    /* Validation (ValuationController + RealEstateController)             */
    /* ------------------------------------------------------------------ */

    function inRule(E) { return 'in:' + E.cases.join(','); }

    /** Rule::exists('districts')->where('region_id', region_id) */
    function districtRule(input) {
        return function (key, value, fail) {
            if (!has(value)) return;
            var d = FV.DB.find('districts', value);
            if (!d || String(d.region_id) !== String(input.region_id)) fail();
        };
    }
    /** Tenant::exists('clients') */
    function clientRule(key, value, fail) {
        if (!has(value)) return;
        var c = FV.DB.find('clients', value);
        if (!c || !FV.Tenant.owns(c)) fail();
    }
    /** An active appraiser or administrator of the workspace (or the one already assigned). */
    function appraiserRule(item) {
        return function (key, value, fail) {
            if (!has(value)) return;
            if (item && String(item.appraiser_id) === String(value)) return;
            var u = FV.DB.find('users', value);
            if (!u || !u.is_active || ['admin', 'appraiser'].indexOf(u.role) < 0 || (u.organization_id || null) !== FV.Tenant.id()) fail();
        };
    }

    function baseRules(input, item) {
        var money = ['nullable', 'numeric', 'min:0', 'max:9999999999999999'];
        return {
            region_id: ['nullable', 'integer', 'exists:regions'],
            district_id: ['nullable', 'integer', districtRule(input)],
            address: ['nullable', 'string', 'max:255'],
            purpose: ['nullable', inRule(FV.Enum.ValuationPurpose)],
            approaches: ['nullable', 'array'],
            'approaches.*': [inRule(Approach)],
            value_cost: money, value_comparative: money, value_income: money, market_value: money,
            valuation_date: ['nullable', 'date'],
            inspection_date: ['nullable', 'date'],
            contract_number: ['nullable', 'string', 'max:60'],
            contract_date: ['nullable', 'date'],
            service_fee: ['nullable', 'numeric', 'min:0', 'max:999999999999'],
            paid_amount: ['nullable', 'numeric', 'min:0', 'max:999999999999'],
            report_number: ['nullable', 'string', 'max:60'],
            status: ['required', inRule(FV.Enum.ValuationStatus)],
            appraiser_id: ['nullable', 'integer', appraiserRule(item)],
            notes: ['nullable', 'string', 'max:5000'],
            persons: ['nullable', 'array', 'max:20'],
            'persons.*.client_id': ['nullable', 'integer', clientRule],
            'persons.*.role': ['nullable', inRule(FV.Enum.PersonRole)],
            owner_id: ['sometimes', 'required', 'integer', clientRule]
        };
    }

    function rules(input) {
        var area = ['nullable', 'numeric', 'min:0', 'max:9999999999'], s150 = ['nullable', 'string', 'max:150'];
        var r = {
            kind: ['required', inRule(FV.Enum.RealEstateKind)],
            name: ['required', 'string', 'max:255'],
            cadastral_number: ['nullable', 'string', 'max:60'],
            total_area: area, useful_area: area, living_area: area, land_area: area, built_up_area: area,
            cadastral_value: ['nullable', 'numeric', 'min:0', 'max:9999999999999999'],
            landmark: ['nullable', 'string', 'max:150'],
            latitude: ['nullable', 'numeric', 'between:-90,90', 'required_with:longitude'],
            longitude: ['nullable', 'numeric', 'between:-180,180', 'required_with:latitude'],
            floors_total: ['nullable', 'integer', 'min:0', 'max:200'],
            floor: ['nullable', 'integer', 'min:-5', 'max:200'],
            rooms: ['nullable', 'integer', 'min:0', 'max:1000'],
            year_built: ['nullable', 'integer', 'min:1800', 'max:' + (FV.date.clock().getFullYear() + 5)],
            wall_material: ['nullable', 'string', 'max:255'],
            condition: ['nullable', 'string', 'max:255'],
            features: ['nullable', 'array'],
            'features.*': [inRule(FV.Enum.RealEstateFeature)],
            amenities: ['nullable', 'array', 'max:1'],
            'amenities.*': ['string', 'max:150'],
            owner_id: ['sometimes', 'required', 'integer', clientRule],
            property_type: s150, architecture: s150, repair: s150,
            completion: ['nullable', 'numeric', 'min:0', 'max:100'],
            light: ['nullable', 'boolean'], detached: ['nullable', 'boolean'], use_index: ['nullable', 'boolean'],
            market_index: ['nullable', 'numeric', 'between:-20,20', 'required_if:use_index,1'],
            identification: ['nullable', 'string', 'max:5000'],
            letter_number: ['nullable', 'string', 'max:60'],
            value_kind: ['nullable', 'in:market,other'],
            value_type: ['nullable', 'required_if:value_kind,other', 'string', 'max:150'],
            'function': s150, ownership_form: s150, land_rights: s150
        };
        // The page of the classic look asks for what the valuation portal asks for.
        if (own(input, 'owner_id')) {
            r.approaches = ['required', 'array', 'min:1'];
            r.purpose = ['required', inRule(FV.Enum.ValuationPurpose)];
            r.region_id = ['required', 'integer', 'exists:regions'];
            r.district_id = ['required', 'integer', districtRule(input)];
            r.address = ['required', 'string', 'max:255'];
            ['cadastral_number', 'amenities', 'property_type', 'architecture', 'function', 'repair', 'completion',
                'cadastral_value', 'landmark', 'land_area', 'built_up_area', 'useful_area', 'wall_material', 'ownership_form', 'land_rights'].forEach(function (k) {
                r[k] = ['required'].concat(r[k].filter(function (x) { return x !== 'nullable'; }));
            });
        }
        return r;
    }

    function attributeNames() {
        return {
            district_id: FV.__('District'), market_value: FV.__('Market value'), status: FV.__('Status'), owner_id: FV.__('Owner of the property'),
            purpose: FV.__('Purpose of valuation'), appraiser_id: FV.__('Appraiser'), 'documents.*.*': FV.__('File'),
            name: FV.__('Object name'), total_area: FV.__('Total area'), approaches: FV.__('Approach methods'),
            cadastral_number: FV.__('Cadastral number'), features: FV.__('Utilities'), amenities: FV.__('Special amenities'), property_type: FV.__('Type of the property'),
            architecture: FV.__('Architectural style (facade)'), 'function': FV.__('Purpose of use'), repair: FV.__('Repair condition'),
            completion: FV.__('Construction completed (%)'), ownership_form: FV.__('Form of ownership'), land_rights: FV.__('Ownership right to the land plot')
        };
    }

    function normalizeNumbers(input) {
        MONEY_FIELDS.concat(NUMERIC_FIELDS).forEach(function (k) { if (own(input, k)) input[k] = normalize(input[k]); });
    }
    /** Lists sent with an empty first value lose it. */
    function prepare(input) {
        ['approaches', 'features', 'amenities'].forEach(function (k) {
            if (own(input, k)) {
                var v = input[k];
                input[k] = (Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v) : [v]).filter(FV.filled);
            }
        });
    }
    /** The owner chosen on its own becomes the first person; the others follow. */
    function prepareOwner(input) {
        if (!own(input, 'owner_id')) return;
        var list = input.persons;
        list = (Array.isArray(list) ? list : list && typeof list === 'object' ? Object.values(list) : []).filter(function (p) { return p && typeof p === 'object' && FV.filled(p.client_id); });
        input.persons = (FV.filled(input.owner_id) ? [{ client_id: input.owner_id, role: 'owner' }] : []).concat(list);
    }

    function validated(input, item) {
        prepare(input);
        if (!own(input, 'status')) input.status = (item && item.status) || 'new';
        normalizeNumbers(input);
        prepareOwner(input);
        var all = Object.assign(baseRules(input, item), rules(input));
        if (own(input, 'documents')) {
            all.documents = ['nullable', 'array'];
            all['documents.*'] = ['array', 'max:20'];
            all['documents.*.*'] = [FV.Attachment.fileRule];
        }
        return FV.validate(input, all, Object.assign(attributeNames(), { 'documents.*.*': FV.__('File') }));
    }

    /** Report fields of the form go to the report data; an emptied one takes its default again. */
    function keepReportFields(item, data, input) {
        var present = REPORT_FIELDS.filter(function (k) { return own(input, k) || (k === 'value_type' && own(input, 'value_kind')); });
        if (!present.length && !own(input, 'use_index')) return;
        if (data.value_kind === 'market') data.value_type = R.MARKET_VALUE;
        ['light', 'detached'].forEach(function (f) { data[f] = truthy(data[f]) ? true : null; });
        var report = Object.assign({}, item.report && typeof item.report === 'object' ? item.report : {});
        present.forEach(function (k) { if (FV.filled(data[k])) report[k] = data[k]; else delete report[k]; });
        if (own(input, 'use_index')) {
            if (truthy(data.use_index) && FV.isNumeric(data.market_index)) report.market_index = Number(data.market_index);
            else delete report.market_index;
        }
        FV.DB.update(TABLE, item, { report: report });
    }

    /** ValuationController::persist with RealEstateController's part. */
    function persist(item, data, input) {
        if (!item && own(input, 'owner_id') && !has(data.valuation_date)) data.valuation_date = FV.date.str(FV.date.today());
        var attrs = except(data, REPORT_KEYS.concat(['owner_id']));
        var persons = attrs.persons || [];
        delete attrs.persons; delete attrs.owner_id; delete attrs.documents;
        // A detached building has no storey in a block.
        if (own(input, 'detached') && truthy(input.detached)) attrs.floor = null;
        attrs.approaches = (attrs.approaches || []).slice();
        Approach.cases.forEach(function (a) { if (attrs.approaches.indexOf(a) < 0) attrs['value_' + a] = null; });
        if (!item && !has(attrs.contract_number)) {
            attrs.contract_number = FV.DocumentNumber.next('contract');
            if (!has(attrs.contract_date)) attrs.contract_date = FV.date.str(FV.date.today());
        }
        cast(attrs);
        if (item) FV.DB.update(TABLE, item, attrs); else item = FV.DB.insert(TABLE, attrs);
        FV.Obj.syncPersons(TABLE, item, persons);
        keepReportFields(item, only(data, REPORT_KEYS), input);
        return item;
    }

    function newItem(query) {
        var u = FV.Auth.user();
        return {
            status: 'new', valuation_date: FV.date.str(FV.date.today()),
            appraiser_id: u && u.role === 'appraiser' ? u.id : null,
            kind: FV.Enum.RealEstateKind.has(query.kind) ? query.kind : 'nonresidential',
            approaches: [], report: null
        };
    }

    function find(id) { return O.find(mod, id); }
    function object(id) { var item = find(id); FV.authorize('edit-valuation', item); return item; }
    function showUrl(item, fragment) { return FV.route('admin.real-estates.show', item.id) + (fragment ? '#' + fragment : ''); }

    /* ------------------------------------------------------------------ */
    /* Routes                                                              */
    /* ------------------------------------------------------------------ */

    FV.on('GET', 'admin.real-estates.create', function (p, query) {
        if (!mod.usesPortal()) return FV.Pages.objectForm ? FV.Pages.objectForm(mod, newItem(query), query) : FV.abort(404);
        return portal(newItem(query), query);
    });

    FV.on('POST', 'admin.real-estates.store', function (p, input) {
        chosen = FV.Attachment.chosen(input);
        input.documents = chosen || {};
        var data = validated(input, null);
        var files = chosen;
        var item = persist(null, data, input);
        chosen = null;
        if (!files) return FV.redirect(showUrl(item, null)).with('status', FV.__('Saved.'));
        // The files chosen before: kept for the object; the page opens at its documents.
        return FV.Attachment.keepChosen(TABLE, item, files).then(function (n) {
            return FV.redirect(showUrl(item, 'documents-section')).with('status', FV.__('Saved.') + ' ' + FV.trans_choice('{1} File uploaded.|[2,*] :count files uploaded.', n));
        }, function () {
            return FV.redirect(showUrl(item, 'documents-section')).with('error', FV.__('The object is saved, but not all the files were uploaded: add them again here.'));
        });
    });

    FV.on('GET', 'admin.real-estates.edit', function (p, query) {
        var item = find(p.id);
        FV.authorize('edit-valuation', item);
        if (!mod.usesPortal() && FV.Pages.objectForm) return FV.Pages.objectForm(mod, item, query);
        return show(item, query);
    });

    function show(item, query) {
        FV.Activity.recordView(TABLE, item);
        if (!mod.usesPortal() && FV.Pages.objectShow) return FV.Pages.objectShow(mod, item, query);
        return portal(item, query);
    }
    FV.on('GET', 'admin.real-estates.show', function (p, query) {
        var item = find(p.id);
        // The comparative approach reads the dollar rate of the valuation date.
        return FV.Currency.ensure(item.valuation_date || FV.date.clock(), 4000).then(function () { return show(item, query); });
    });

    FV.on('PUT', 'admin.real-estates.update', function (p, input) {
        var item = find(p.id);
        FV.authorize('edit-valuation', item);
        persist(item, validated(input, item), input);
        return FV.redirect(showUrl(item)).with('status', FV.__('Changes saved.'));
    });

    /** Saves what is typed on the object page; what the page does not send stays as it is. */
    FV.on('PUT', 'admin.real-estates.main', function (p, input) {
        var item = find(p.id);
        FV.authorize('edit-valuation', item);
        normalizeNumbers(input);
        prepare(input);
        prepareOwner(input);
        var data = FV.validate(input, only(Object.assign(baseRules(input, item), rules(input)), MAIN_FIELDS), attributeNames());
        var attrs = except(data, REPORT_KEYS.concat(['owner_id', 'persons', 'approaches']));
        if (own(input, 'approaches')) {
            attrs.approaches = data.approaches || [];
            Approach.cases.forEach(function (a) { if (attrs.approaches.indexOf(a) < 0) attrs['value_' + a] = null; });
        }
        if (own(input, 'detached') && truthy(input.detached)) attrs.floor = null;
        cast(attrs);
        FV.DB.update(TABLE, item, attrs);
        if (own(input, 'persons')) FV.Obj.syncPersons(TABLE, item, data.persons || []);
        keepReportFields(item, only(data, REPORT_KEYS), input);
        return FV.redirect(showUrl(item)).with('status', FV.__('Changes saved.'));
    });

    /* ApproachController ------------------------------------------------- */

    function saveApproach(item, key, data, approach, value) {
        var report = Object.assign({}, item.report || {});
        report[key] = data;
        var attrs = { report: report };
        if (FV.Obj.approachList(item).indexOf(approach) >= 0) attrs['value_' + approach] = value;
        FV.DB.update(TABLE, item, attrs);
    }

    FV.on('PUT', 'admin.real-estates.approaches.cost', function (p, input) {
        var item = object(p.id);
        var list = input.buildings;
        list = Array.isArray(list) ? list : list && typeof list === 'object' ? Object.values(list) : [];
        var rowsIn = list.filter(function (r) { return r && typeof r === 'object'; }).map(function (r) {
            return {
                name: String(r.name || '').trim().slice(0, 120), unit: r.unit === 'm3' ? 'm3' : 'm2',
                quantity: normalize(r.quantity), rate: normalize(r.rate), year_built: normalize(r.year_built), life: normalize(r.life),
                wear: normalize(r.wear), functional: normalize(r.functional), external: normalize(r.external), light: truthy(r.light)
            };
        }).filter(function (r) { return r.quantity !== null && r.quantity !== undefined || r.rate !== null && r.rate !== undefined || r.name !== ''; });
        input.buildings = rowsIn;
        input.profit = normalize(input.profit);
        input.land = normalize(input.land);
        var data = FV.validate(input, {
            buildings: ['array', 'max:20'],
            'buildings.*.quantity': ['required', 'numeric', 'gt:0', 'max:99999999'],
            'buildings.*.rate': ['required', 'numeric', 'gt:0', 'max:999999999999'],
            'buildings.*.year_built': ['nullable', 'integer', 'min:1800', 'max:' + FV.date.clock().getFullYear()],
            'buildings.*.life': ['nullable', 'integer', 'min:5', 'max:200'],
            'buildings.*.wear': ['nullable', 'numeric', 'min:0', 'max:100'],
            'buildings.*.functional': ['nullable', 'numeric', 'min:0', 'max:100'],
            'buildings.*.external': ['nullable', 'numeric', 'min:0', 'max:100'],
            profit: ['nullable', 'numeric', 'min:0', 'max:100'],
            land: ['nullable', 'numeric', 'min:0', 'max:9999999999999999']
        }, {
            'buildings.*.quantity': FV.__('Area or volume'), 'buildings.*.rate': FV.__('Replacement cost per unit'),
            'buildings.*.year_built': FV.__('Year built'), land: FV.__('Land value (right of use)')
        });
        var costInput = { buildings: rowsIn, profit: num(data.profit || 0), land: num(data.land || 0) };
        var result = Cost.calculate(costInput, valuationYear(item));
        saveApproach(item, 'cost', costInput, 'cost', result.value);
        return FV.redirect(showUrl(item, 'cost-approach')).with('status', FV.__('Changes saved.'));
    });

    FV.on('PUT', 'admin.real-estates.approaches.income', function (p, input) {
        var item = object(p.id);
        var fields = ['area', 'rent', 'vacancy', 'opex', 'cap'];
        fields.forEach(function (k) { if (own(input, k)) input[k] = normalize(input[k]); });
        var data = FV.validate(input, {
            area: ['required', 'numeric', 'gt:0', 'max:99999999'],
            rent: ['required', 'numeric', 'gt:0', 'max:999999999999'],
            vacancy: ['nullable', 'numeric', 'min:0', 'max:100'],
            opex: ['nullable', 'numeric', 'min:0', 'max:100'],
            cap: ['required', 'numeric', 'gt:0', 'max:100']
        }, { area: FV.__('Rentable area'), rent: FV.__('Monthly rent per m²'), cap: FV.__('Capitalisation rate, %') });
        var inc = {};
        fields.forEach(function (k) { inc[k] = num(data[k] || 0); });
        saveApproach(item, 'income', inc, 'income', Income.calculate(inc).value);
        return FV.redirect(showUrl(item, 'income-approach')).with('status', FV.__('Changes saved.'));
    });

    /** An approach applied, or refused with the reason printed in the report. */
    FV.on('PUT', 'admin.real-estates.approaches.toggle', function (p, input) {
        var item = object(p.id);
        var approach = p.approach;
        if (!Approach.has(approach)) FV.abort(404);
        var data = FV.validate(input, { applied: ['required', 'boolean'], reason: ['nullable', 'string', 'max:2000'] }, { reason: FV.__('Reason') });
        var on = FV.bool(data.applied);
        var report = Object.assign({}, item.report || {});
        var applied = FV.Obj.approachList(item).slice();
        var attrs = {};
        if (on) {
            applied.push(approach);
            attrs['value_' + approach] = approach === 'cost' ? (report.cost ? Cost.calculate(report.cost, valuationYear(item)).value : null)
                : approach === 'income' ? (report.income ? Income.calculate(report.income).value : null)
                    : comparativeValue(item);
        } else {
            applied = applied.filter(function (a) { return a !== approach; });
            attrs['value_' + approach] = null;
        }
        if (!on && FV.filled(data.reason)) report['reason_' + approach] = data.reason;
        else delete report['reason_' + approach];
        attrs.approaches = Approach.cases.filter(function (a) { return applied.indexOf(a) >= 0; });
        attrs.report = report;
        FV.DB.update(TABLE, item, attrs);
        return FV.redirect(showUrl(item, 'approach-' + approach)).with('status', on ? FV.__('The approach is applied.') : FV.__('The approach is refused.'));
    });

    /** The reconciliation: the scores of the approaches and the final value. */
    FV.on('PUT', 'admin.real-estates.value', function (p, input) {
        var item = object(p.id);
        var report = Object.assign({}, item.report || {});
        if (input.scores && typeof input.scores === 'object') {
            FV.validate(input, { 'scores.*.*': ['nullable', 'integer', 'min:0', 'max:10'] }, { 'scores.*.*': FV.__('Score') });
            var applied = FV.Obj.approachList(item);
            var scores = JSON.parse(JSON.stringify(R.values(item).scores || []));
            R.CRITERIA.forEach(function (c, i) {
                applied.forEach(function (a) {
                    var v = FV.dig(input, 'scores.' + i + '.' + a);
                    if (v !== undefined) { scores[i] = Object.assign({}, scores[i] || {}); scores[i][a] = parseInt(v, 10) || 0; }
                });
            });
            if (looseEqual(scores, R.defaultScores(applied))) delete report.scores; else report.scores = scores;
        }
        if (FV.bool(input.reconciled)) {
            var reconciled = R.reconciliation(Object.assign({}, item, { report: report })).reconciled;
            if (reconciled <= 0) return FV.back().with('error', FV.__('Enter the values of the applied approaches first.'));
            FV.DB.update(TABLE, item, { report: report, market_value: round(reconciled, -3) });
        } else {
            input.market_value = normalize(input.market_value);
            var data = FV.validate(input, { market_value: ['nullable', 'numeric', 'min:0', 'max:9999999999999999'] }, { market_value: FV.__('Market value') });
            FV.DB.update(TABLE, item, { report: report, market_value: has(data.market_value) ? Number(data.market_value) : null });
        }
        return FV.redirect(showUrl(item, 'reconciliation')).with('status', FV.__('Changes saved.'));
    });

    FV.RealEstate = {
        TABLE: TABLE, ACT_FIELDS: ACT_FIELDS, REPORT_FIELDS: REPORT_FIELDS, find: find, object: object, showUrl: showUrl,
        prepare: prepare, normalize: normalize, truthy: truthy, attributeNames: attributeNames, inRule: inRule, clientRule: clientRule
    };
})();
