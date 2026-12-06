/*
 * Analogues of the comparative approach (AnalogController, the Analog model,
 * ComparativeCalculator, objects/_analogs and _analog-grid). Listing sites
 * cannot be read from the browser, so a pasted link is kept for the
 * appraiser to paste the text of the listing or to type its price and area,
 * as the original does with the links of other sites.
 */
(function () {
    'use strict';

    var FV = window.FV, e = FV.e, t = FV.t, X = FV.X, F = FV.Format, O = FV.ObjectPages, R = FV.RealEstateReport;

    var CFG = {
        maxLinks: 10, searchResults: 8, bargain: -5.0,
        sizeCoefficients: [[100, 0.31], [null, 0.26]], communicationStep: 1.0, outlier: 0.35, maxPerObject: 30
    };
    var OBJECTS = { 'real-estates': 'real_estates' };
    var PENDING = 'pending', READY = 'ready', FAILED = 'failed';

    function has(v) { return v !== null && v !== undefined && v !== ''; }
    function num(v) { return v !== null && v !== undefined && v !== '' && FV.isNumeric(v) ? Number(v) : null; }
    function round(v, p) { return FV.round(v, p || 0); }
    function normalize(v) { return FV.RealEstate.normalize(v); }

    /* ------------------------------------------------------------------ */
    /* Analog                                                              */
    /* ------------------------------------------------------------------ */

    var A = FV.Analog = {
        isPending: function (a) { return a.status === PENDING; },
        isUsable: function (a) { return a.status === READY && Number(a.price_uzs) > 0 && Number(a.area) > 0; },
        pricePerSquareMeter: function (a) { return A.isUsable(a) ? round(Number(a.price_uzs) / Number(a.area), 2) : null; },
        adjustment: function (a, key) { return Number((a.adjustments || {})[key] || 0) || 0; },
        host: function (a) {
            if (!a.url) return null;
            try { return new URL(a.url).hostname.replace(/^(www|m)\./, ''); } catch (err) { return null; }
        },
        objectOf: function (a) {
            var table = Object.keys(FV.MORPH).filter(function (tb) { return FV.MORPH[tb] === a.object_type; })[0];
            return table ? FV.DB.find(table, a.object_id) : null;
        }
    };

    /* ------------------------------------------------------------------ */
    /* ComparativeCalculator                                               */
    /* ------------------------------------------------------------------ */

    var WEAR = { excellent: 5.0, good: 15.0, satisfactory: 30.0, poor: 40.0 };
    var C = FV.Comparative = {
        ADJUSTMENTS: ['rights', 'financing', 'bargain', 'market', 'location', 'area', 'material', 'architecture', 'condition', 'function', 'land', 'completion', 'amenities', 'other'],
        MANUAL: ['rights', 'financing', 'bargain', 'location', 'material', 'architecture', 'function', 'other'],
        WEIGHTING: ['count', 'count10', 'size'],
        BARGAIN: CFG.bargain,

        suggest: function () {
            var r = {};
            C.MANUAL.forEach(function (k) { r[k] = 0.0; });
            r.bargain = CFG.bargain;
            return r;
        },
        sizeCoefficient: function (area) {
            area = Number(area);
            if (!area || area <= 0) return null;
            for (var i = 0; i < CFG.sizeCoefficients.length; i++) {
                var c = CFG.sizeCoefficients[i];
                if (c[0] === null || area < c[0]) return c[1];
            }
            return null;
        },
        amenities: function (subject, analog) {
            if (analog === null || analog === undefined || !subject.length) return 0.0;
            var uniq = function (l) { return l.filter(function (x, i) { return l.indexOf(x) === i; }).length; };
            return round((uniq(subject) - uniq(analog)) * CFG.communicationStep, 2);
        },
        wear: function (condition) {
            var text = String(condition || '').replace(/[‘’ʻʼ`]/g, "'").toLowerCase();
            if (text.trim() === '') return null;
            var patterns = [
                ['poor', /avariya|аварий|ta'mir\s*talab|ремонт\s*треб|требует\s*ремонт|needs\s*repair|qoniqarsiz|plox|плох|без\s*ремонт|ta'mirsiz|qora\s*suvoq|черн|қониқарсиз/u],
                ['excellent', /juda\s*yaxshi|жуда\s*яхши|a'lo|отличн|excellent|evro|euro|евро|dizayn|дизайн|yangi\s*ta'mir|свеж|аъло/u],
                ['satisfactory', /qoniqarli|o'rtacha|удовлетвор|средн|satisf|average|kosmetik|космет|қониқарли/u],
                ['good', /yaxshi|хорош|good|ta'mirlangan|с\s*ремонт|яхши/u]
            ];
            for (var i = 0; i < patterns.length; i++) if (patterns[i][1].test(text)) return WEAR[patterns[i][0]];
            return null;
        },
        months: function (from, to) {
            var a = FV.date.parse(from), b = FV.date.parse(to);
            var d = Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 86400000);
            return round(d / 30.4375, 2);
        },
        subject: function (area, s) {
            s = s || {};
            return {
                area: area > 0 ? area : null,
                size_coef: num(s.size_coef) !== null ? num(s.size_coef) : C.sizeCoefficient(area),
                land_area: num(s.land_area),
                land_coef: num(s.land_coef),
                land_price: Math.max(0, num(s.land_price) || 0),
                wear: C.wear(s.condition),
                completion: num(s.completion),
                communications: (s.communications || []).slice()
            };
        },
        analogData: function (a) {
            var typed = a.adjustments || {};
            return {
                size_coef: num(typed.size_coef) !== null ? num(typed.size_coef) : C.sizeCoefficient(Number(a.area)),
                land_area: num(typed.land_area),
                land_coef: num(typed.land_coef),
                completion: num(typed.completion),
                wear: C.wear(a.condition),
                rate: Number(a.usd_rate) > 0 ? Number(a.usd_rate) : null
            };
        },
        adjustment: function (a, key, subject, usdRate, index, date) {
            var d = C.analogData(a);
            switch (key) {
                case 'market':
                    return round((((usdRate > 0 && d.rate) ? usdRate / d.rate : 1.0) *
                        (index !== null && index !== undefined && date && a.listed_at ? Math.pow(1 + index / 100, C.months(a.listed_at, date)) : 1.0) - 1) * 100, 4);
                case 'area': return subject.size_coef !== null && d.size_coef !== null ? round((subject.size_coef - d.size_coef) * 100, 4) : 0.0;
                case 'condition': return subject.wear !== null && d.wear !== null ? round(-(subject.wear - d.wear), 4) : 0.0;
                case 'land': return subject.land_coef !== null && d.land_coef !== null ? round((subject.land_coef - d.land_coef) * 100, 4) : 0.0;
                case 'completion': return subject.completion !== null && d.completion !== null ? round(subject.completion - d.completion, 4) : 0.0;
                case 'amenities': return C.amenities(subject.communications, a.communications);
                default: return A.adjustment(a, key);
            }
        },
        calculate: function (subjectArea, analogs, options) {
            options = options || {};
            var weighting = C.WEIGHTING.indexOf(options.weighting) >= 0 ? options.weighting : 'count';
            var usdRate = has(options.usd_rate) ? Number(options.usd_rate) : null;
            var index = has(options.index) && FV.isNumeric(options.index) ? Number(options.index) : null;
            var date = options.valuation_date ? FV.date.parse(options.valuation_date) : null;
            var subject = C.subject(subjectArea, options.subject || {});
            var landPrice = subject.land_price;
            var rows = {}, order = [];
            analogs.forEach(function (a) {
                if (!a.included || !A.isUsable(a)) return;
                var data = C.analogData(a), priceM2 = A.pricePerSquareMeter(a), value = priceM2;
                var steps = {}, count = 0, gross = 0, land = { sum: 0.0, after: landPrice, taken: false };
                C.ADJUSTMENTS.forEach(function (key) {
                    var percent = C.adjustment(a, key, subject, usdRate, index, date);
                    if (key === 'land') {
                        land.sum = round(landPrice * percent / 100, 2);
                        land.after = round(landPrice - land.sum, 2);
                        if (landPrice > 0 && subject.land_area > 0 && data.land_area > subject.land_area) { value -= land.after; land.taken = true; }
                    } else {
                        value *= 1 + percent / 100;
                    }
                    steps[key] = { percent: percent, value: round(value, 2) };
                    gross += Math.abs(percent);
                    if (key === 'location' || Math.abs(percent) >= 0.005) count++;
                });
                rows[a.id] = {
                    price_m2: priceM2,
                    usd: a.currency === 'USD' ? Number(a.price) : (data.rate ? round(Number(a.price_uzs) / data.rate, 2) : null),
                    rate: data.rate, data: data, land: land, steps: steps,
                    adjusted_m2: round(value, 2), total: round((value / priceM2 - 1) * 100, 2), count: count, gross: round(gross, 2),
                    raw_weight: weighting === 'size' ? 1 / (1 + gross / 100) : 1 / Math.max(1, count)
                };
                order.push(a.id);
            });
            var landArea = subject.land_area;
            var landValue = landPrice > 0 && landArea > 0 ? round(landPrice * landArea, 2) : 0.0;
            if (!order.length) {
                return { rows: {}, count: 0, price_m2: null, building: null, land_price: landPrice, land_area: landArea, land_value: landValue, value: null, min: null, max: null, variation: null, weighting: weighting, subject: subject };
            }
            var weightSum = order.reduce(function (s, id) { return s + rows[id].raw_weight; }, 0);
            var weights = {};
            order.forEach(function (id) { weights[id] = rows[id].raw_weight / weightSum; });
            if (weighting === 'count10') weights = C.roundWeights(weights, order);
            var priceM2 = 0;
            order.forEach(function (id) {
                rows[id].weight = weights[id];
                rows[id].weighted = round(rows[id].adjusted_m2 * weights[id], 2);
                priceM2 += rows[id].adjusted_m2 * weights[id];
                delete rows[id].raw_weight;
            });
            var adjusted = order.map(function (id) { return rows[id].adjusted_m2; });
            var mean = adjusted.reduce(function (s, v) { return s + v; }, 0) / adjusted.length;
            var variance = adjusted.reduce(function (s, v) { return s + Math.pow(v - mean, 2); }, 0) / adjusted.length;
            var building = subjectArea > 0 ? round(priceM2 * subjectArea, 2) : null;
            return {
                rows: rows, count: order.length, price_m2: round(priceM2, 2), building: building, land_price: landPrice, land_area: landArea, land_value: landValue,
                value: building !== null ? round(building + landValue, 2) : null,
                min: Math.min.apply(null, adjusted), max: Math.max.apply(null, adjusted),
                variation: mean > 0 ? round(Math.sqrt(variance) / mean * 100, 1) : null, weighting: weighting, subject: subject
            };
        },
        roundWeights: function (weights, order) {
            var step = order.length > 5 ? 5 : 10, units = Math.floor(100 / step);
            if (order.length > units) return weights;
            var exact = order.map(function (id) { return weights[id] * units; });
            var whole = exact.map(function (u) { return Math.max(1, Math.floor(u)); });
            var rem = exact.map(function (u, i) { return u - whole[i]; });
            var sum = function () { return whole.reduce(function (s, v) { return s + v; }, 0); };
            while (sum() < units) {
                var best = rem.indexOf(Math.max.apply(null, rem));
                whole[best]++;
                rem[best] = -Infinity;
            }
            while (sum() > units) {
                var largest = whole.indexOf(Math.max.apply(null, whole));
                whole[largest]--;
            }
            var out = {};
            order.forEach(function (id, i) { out[id] = whole[i] * step / 100; });
            return out;
        },

        /** RealEstate::comparedArea */
        comparedArea: function (item) {
            var list = [item.total_area, item.useful_area, item.living_area];
            for (var i = 0; i < list.length; i++) if (Number(list[i]) > 0) return Number(list[i]);
            return null;
        },
        /** AnalogFinder::communications */
        communications: function (item) {
            var feats = item.features || [];
            return FV.Enum.RealEstateFeature.communications().filter(function (k) { return feats.indexOf(k) >= 0; });
        },
        /** RealEstateReport::comparativeOptions */
        options: function (item) {
            var report = item.report || {}, typed = report.comparative || {};
            return {
                usd_rate: FV.Currency.rateOn('USD', item.valuation_date || FV.date.clock()),
                weighting: report.weighting || 'count',
                index: has(report.market_index) && FV.isNumeric(report.market_index) ? Number(report.market_index) : null,
                valuation_date: item.valuation_date || FV.date.now(),
                subject: {
                    size_coef: has(typed.size_coef) ? typed.size_coef : null, land_coef: has(typed.land_coef) ? typed.land_coef : null,
                    land_price: has(typed.land_price) ? typed.land_price : null,
                    land_area: has(item.land_area) ? Number(item.land_area) : null,
                    condition: report.repair || item.condition,
                    completion: has(report.completion) ? report.completion : 100,
                    communications: C.communications(item)
                }
            };
        },
        result: function (table, item) { return C.calculate(C.comparedArea(item), FV.Obj.analogs(table, item), C.options(item)); },
        valueOf: function (table, item) { return C.result(table, item).value; },
        /** AnalogFinder::syncValue */
        syncValue: function (table, item) {
            if (table !== 'real_estates' || (item.approaches || []).indexOf('comparative') < 0) return;
            var analogs = FV.Obj.analogs(table, item);
            var result = C.result(table, item);
            var value = result.value !== null ? result.value : (analogs.length ? item.value_comparative : null);
            var saved = has(item.value_comparative) ? Number(item.value_comparative) : null;
            var changed = value === null || saved === null ? value !== saved : Number(value) !== saved;
            if (changed) FV.DB.update(table, item, { value_comparative: value === null ? null : Number(value) });
        }
    };

    /* ------------------------------------------------------------------ */
    /* objects/_analogs                                                    */
    /* ------------------------------------------------------------------ */

    O.analogs = function (mod, item) {
        var type = mod.slug, table = mod.table;
        var analogs = FV.Obj.analogs(table, item);
        var options = C.options(item);
        var result = C.calculate(C.comparedArea(item), analogs, options);
        var canEdit = FV.can('edit-valuation', item);
        var sites = FV.Server.domains().join(', ');
        var ai = FV.Server.ai();
        var pending = analogs.filter(A.isPending);
        var store = FV.route('admin.analogs.store', { type: type, id: item.id });
        var html = '';

        if (canEdit) {
            html += '<div class="analog-tools">' +
                '<form method="post" action="' + store + '" class="analog-tool"' + (FV.session('find_analogs') ? ' data-auto-submit' : '') + '>' + X.hidden('mode', 'search') +
                '<p class="analog-tool-title">' + FV.icon('sparkles', 18) + ' ' + t('Find automatically') + '</p>' +
                '<p class="field-hint">' + (ai
                    ? t('AI looks for offers similar to this object (type, area, rooms, district) on :sites and reads them. It takes up to a minute.', { sites: sites })
                    : t('Needs an AI key: ANTHROPIC_API_KEY in the .env file. Until then, paste links to listings.')) + '</p>' +
                '<button class="btn btn-primary" type="submit"' + (ai ? '' : ' disabled') + ' data-busy="' + t('Searching…') + '">' + FV.icon('search', 16) + ' ' + t('Find analogues') + '</button></form>' +
                '<form method="post" action="' + store + '" class="analog-tool">' + X.hidden('mode', 'links') +
                '<label class="analog-tool-title" for="analog-links">' + FV.icon('external-link', 18) + ' ' + t('Add by links') + '</label>' +
                '<textarea id="analog-links" class="input" name="links" rows="3" placeholder="https://www.olx.uz/d/obyavlenie/…" required></textarea>' +
                '<p class="field-hint">' + t('Links to listings or to a page of search results with your filters (:sites), one per line.', { sites: sites }) + ' ' + t('Links to other sites are added too: paste the text of the listing under them.') + '</p>' +
                '<button class="btn" type="submit">' + FV.icon('plus', 16) + ' ' + t('Add links') + '</button></form></div>';
            var manualOpen = ['title', 'price', 'area', 'currency'].some(function (k) { return FV.errors.has(k); });
            html += '<details class="analog-manual"' + (manualOpen ? ' open' : '') + '><summary>' + FV.icon('pencil', 16) + ' ' + t('Add an offer by hand') + '</summary>' +
                '<form method="post" action="' + store + '" class="form-grid">' + X.hidden('mode', 'manual') +
                X.field({ name: 'title', label: FV.__('Name'), span: 6, required: true, attrs: 'placeholder="' + t('2-room flat, Chilonzor') + '"' }) +
                X.field({ name: 'url', type: 'url', label: FV.__('Link'), span: 6, attrs: 'placeholder="https://"' }) +
                X.field({ name: 'price', label: FV.__('Price'), money: true, span: 3, required: true }) +
                X.select({ name: 'currency', label: FV.__('Currency'), options: [['UZS', FV.__('sum')], ['USD', 'USD']], value: 'USD', span: 2 }) +
                X.field({ name: 'area', label: FV.__('Area, m²'), money: true, span: 2, required: true }) +
                X.field({ name: 'rooms', type: 'number', label: FV.__('Rooms'), span: 1 }) +
                X.field({ name: 'floor', type: 'number', label: FV.__('Floor'), span: 2 }) +
                X.field({ name: 'floors_total', type: 'number', label: FV.__('Floors'), span: 2 }) +
                X.field({ name: 'location', label: FV.__('Location'), span: 9 }) +
                '<div class="field span-3" style="justify-content: flex-end"><button class="btn btn-primary" type="submit">' + FV.icon('plus', 16) + ' ' + t('Add') + '</button></div>' +
                '</form></details>';
        }

        if (pending.length) {
            html += '<div class="analog-progress" role="status" data-analog-fill=\'' + FV.bladeJson(pending.map(function (a) { return FV.route('admin.analogs.fill', a.id); })) + '\' data-failed="' + t('Some pages could not be read. Refresh the page to see the result.') + '">' +
                '<span class="spinner" aria-hidden="true"></span>\n            ' + t('Reading listings') + ': <strong><span data-progress>0</span> / ' + pending.length + '</strong></div>';
        }

        if (!analogs.length) {
            html += X.empty({ icon: 'scale', title: FV.__('No analogues yet'), text: FV.__('Similar offers are compared with this object element by element; their adjusted prices per m² are averaged with weights.') });
        } else {
            html += '<form method="post" action="' + FV.route('admin.analogs.update', { type: type, id: item.id }) + '" id="analogs-form">' + X.method('PUT') +
                grid(item, analogs, result, options, canEdit);
            if (canEdit) {
                var idx = options.index;
                html += '<div class="analog-actions"><label class="adj-field analog-weighting"><span>' + t('Weights of the analogues') + '</span><select class="input" name="weighting">' +
                    [['count', 'By the number of adjustments'], ['count10', 'By the number of adjustments, in whole tens of percent'], ['size', 'By the size of adjustments']].map(function (o) {
                        return '<option value="' + o[0] + '"' + (result.weighting === o[0] ? ' selected' : '') + '>' + t(o[1]) + '</option>';
                    }).join('') + '</select></label>' +
                    '<label class="adj-field analog-index" title="' + t('Market conditions follow the prices from the offer date to the valuation date: (1 + index)^months. Empty — not used.') + '"><span>' + t('Price index, % per month') + '</span>' +
                    '<input class="input" name="market_index" value="' + (idx !== null ? e(Number(idx).toFixed(2).replace(/0+$/, '').replace(/\.$/, '')) : '') + '" inputmode="decimal" placeholder="—"></label>' +
                    '<button class="btn btn-success" type="submit">' + FV.icon('refresh-cw', 16) + ' ' + t('Save and recalculate') + '</button></div>';
            }
            html += '</form>';
            analogs.forEach(function (a) {
                html += '<form method="post" action="' + FV.route('admin.analogs.destroy', a.id) + '" id="analog-delete-' + a.id + '" data-confirm="' + t('Delete this analogue?') + '" hidden>' + X.method('DELETE') + '</form>' +
                    '<form method="post" action="' + FV.route('admin.analogs.photo.store', a.id) + '" id="analog-photo-' + a.id + '" enctype="multipart/form-data" hidden></form>' +
                    '<form method="post" action="' + FV.route('admin.analogs.text', a.id) + '" id="analog-text-' + a.id + '" hidden></form>' +
                    (a.photo_path ? '<form method="post" action="' + FV.route('admin.analogs.photo.destroy', a.id) + '" id="analog-photo-delete-' + a.id + '" hidden>' + X.method('DELETE') + '</form>' : '');
            });
            if (canEdit && result.value !== null) {
                html += '<form method="post" action="' + FV.route('admin.analogs.apply', { type: type, id: item.id }) + '" class="analog-apply">' +
                    '<span class="muted">' + t('Now in the object') + ': <strong>' + (has(item.value_comparative) ? e(F.money(item.value_comparative)) : '—') + '</strong></span>' +
                    '<button class="btn btn-primary" type="submit">' + FV.icon('check', 16) + ' ' + t('Save as the comparative value') + '</button></form>';
            }
        }

        return X.card({ title: FV.__('Comparative approach — analogues'), icon: 'scale', attrs: 'id="analogs"', actions: result.value !== null ? '<span class="badge badge-brand">' + e(F.money(result.value)) + '</span>' : '' }, html);
    };

    /* ------------------------------------------------------------------ */
    /* objects/_analog-grid                                                */
    /* ------------------------------------------------------------------ */

    function grid(item, analogs, result, options, canEdit) {
        var f = R.values(item);
        var subject = result.subject;
        var typedSubject = (item.report || {}).comparative || {};
        var n2 = function (v, d) { return v === null || v === undefined ? '—' : F.number(v, d === undefined ? 2 : d); };
        var typed = function (v, d) { return v === null || v === undefined || v === '' ? '' : Number(v).toFixed(d === undefined ? 4 : d).replace(/0+$/, '').replace(/\.$/, ''); };
        var row = function (a) { return result.rows[a.id] || null; };
        var after = function (a, key) { var r = row(a); return r ? n2(r.steps[key].value) : '—'; };
        var pct = function (a, key) { var r = row(a); return r ? F.number(r.steps[key].percent, 2) + ' %' : '—'; };
        var comms = FV.Enum.RealEstateFeature.communications();
        var commList = function (list) { return list === null || list === undefined ? FV.__('No information') : (list.map(function (k) { return FV.Enum.RealEstateFeature.label(k); }).join(', ') || '—'); };
        var dis = !canEdit;
        var off = function (cond) { return cond ? ' disabled' : ''; };
        var wearOf = function (text) { var w = C.wear(text); return w === null ? '—' : F.number(w, 0) + ' %'; };
        var span = analogs.length + 3;
        var cells = function (fn) { return analogs.map(fn).join(''); };
        var typeLabel = FV.Enum.RealEstateKind.label(item.kind) || FV.__('Real estate');

        function element(title, sub, subjectText, text, key, previous) {
            return '<tr class="g-element-row"><td>' + e(title) + '</td><td class="g-sub">' + e(sub) + '</td><td>' + e(subjectText) + '</td>' + cells(function () { return '<td>' + e(text) + '</td>'; }) + '</tr>' +
                '<tr class="g-adj"><td>' + t('Adjustment') + (key ? ', %' : '') + '</td><td></td><td></td>' + cells(function (a) {
                    return key ? '<td><input class="input g-num" name="analogs[' + a.id + '][adjustments][' + key + ']" value="' + e(typed(A.adjustment(a, key), 4) || '0') + '" inputmode="decimal" aria-label="' + e(title) + ', %"' + off(dis) + '></td>' : '<td class="num">1</td>';
                }) + '</tr>' +
                '<tr class="g-after"><td>' + t('Value per 1 m² after the adjustment') + '</td><td></td><td></td>' + cells(function (a) {
                    var r = row(a);
                    return '<td class="num">' + (r ? e(F.number(r.steps[key || previous].value, 2)) : '—') + '</td>';
                }) + '</tr>';
        }
        function adjRow(label, key, aria) {
            return '<tr class="g-adj"><td>' + label + '</td><td></td><td></td>' + cells(function (a) {
                return '<td><input class="input g-num" name="analogs[' + a.id + '][adjustments][' + key + ']" value="' + e(typed(A.adjustment(a, key))) + '" inputmode="decimal" aria-label="' + aria + '"' + off(dis) + '></td>';
            }) + '</tr>';
        }
        function afterRow(key) {
            return '<tr class="g-after"><td>' + t('Value per 1 m² after the adjustment') + '</td><td></td><td></td>' + cells(function (a) { return '<td class="num">' + e(after(a, key)) + '</td>'; }) + '</tr>';
        }

        var plain = [
            [FV.__('Encumbrances of the object by lease contracts'), FV.__('Presence'), FV.__('No information')],
            [FV.__('Servitudes and additional social encumbrances'), FV.__('Presence'), FV.__('none')]
        ];
        var vdate = item.valuation_date ? FV.date.format(FV.date.parse(item.valuation_date), 'd/m/Y') : FV.date.format(FV.date.clock(), 'd/m/Y');
        var today = FV.date.today();

        var h = '<div class="table-wrap analog-grid-wrap"><table class="table analog-grid"><thead><tr>' +
            '<th class="g-element">' + t('Elements of comparison') + '</th><th class="g-sub"></th><th class="g-subject">' + t('Object of valuation') + '</th>' +
            analogs.map(function (a, i) {
                var link = a.url ? '<a href="' + e(a.url) + '" target="_blank" rel="noopener noreferrer nofollow">' + e(a.title || A.host(a)) + '</a>' : e(a.title || '—');
                return '<th class="' + FV.cls('g-analog', { 'is-off': !row(a) }) + '"><span class="g-no">' + t('analogue :n', { n: i + 1 }) + '</span>' +
                    '<span class="g-title">' + link + '</span>' +
                    (A.isPending(a) ? '<span class="badge badge-info">' + t('Reading…') + '</span>' : a.status === FAILED ? '<span class="badge badge-warning">' + t('Not read') + '</span>' : '') +
                    (a.note ? '<span class="analog-note">' + e(a.note) + '</span>' : '') +
                    '<span class="g-tools"><label class="g-use" title="' + t('Used in the calculation') + '"><input type="checkbox" name="analogs[' + a.id + '][included]" value="1"' + (a.included ? ' checked' : '') + off(dis || A.isPending(a)) + '> ' + t('used') + '</label>' +
                    (canEdit ? '<label class="btn btn-sm btn-icon" title="' + (a.photo_path ? t('Replace photo') : t('Add photo')) + '">' + FV.icon('image', 14) +
                        '<input type="file" name="photo" form="analog-photo-' + a.id + '" accept="image/jpeg,image/png,image/webp" hidden data-submit-on-change></label>' +
                        '<button class="btn btn-sm btn-icon" type="submit" form="analog-delete-' + a.id + '" title="' + t('Delete') + '" aria-label="' + t('Delete') + '">' + FV.icon('trash-2', 14) + '</button>' : '') +
                    '</span>' +
                    (a.photo_path ? '<a class="g-photo" href="' + FV.route('admin.analogs.photo', a.id) + '" target="_blank" data-analog-photo-link="' + a.id + '"><img data-analog-photo="' + a.id + '" alt="' + t('Photo') + '" loading="lazy"></a>' : '') +
                    (canEdit && !A.isPending(a) && a.url ? '<details class="analog-paste"' + (a.status === FAILED ? ' open' : '') + '><summary>' + t('Paste the text of the listing') + '</summary>' +
                        '<textarea class="input" name="text" rows="4" form="analog-text-' + a.id + '" maxlength="60000" required aria-label="' + t('Paste the text of the listing') + '"></textarea>' +
                        '<button class="btn btn-sm btn-primary" type="submit" form="analog-text-' + a.id + '">' + t('Read the text') + '</button></details>' : '') +
                    '</th>';
            }).join('') + '</tr></thead><tbody>';

        h += '<tr><td>' + t('Sale price') + '</td><td class="g-sub">' + t('Value in US dollars') + '</td><td></td>' + cells(function (a) {
            var r = row(a);
            return '<td><div class="g-price"><input class="input" name="analogs[' + a.id + '][price]" value="' + (has(a.price) ? e(typed(a.price, 2)) : '') + '" inputmode="decimal" aria-label="' + t('Price') + '"' + off(dis || A.isPending(a)) + '>' +
                '<select class="input" name="analogs[' + a.id + '][currency]" aria-label="' + t('Currency') + '"' + off(dis || A.isPending(a)) + '><option value="USD"' + (a.currency === 'USD' ? ' selected' : '') + '>USD</option>' +
                '<option value="UZS"' + (a.currency !== 'USD' ? ' selected' : '') + '>' + t('sum') + '</option></select></div>' +
                (a.currency !== 'USD' && r && r.usd ? '<span class="g-note">≈ ' + e(n2(r.usd)) + ' USD</span>' : '') + '</td>';
        }) + '</tr>';
        h += '<tr><td>' + t('Exchange rate (US dollar) of the Central Bank on the date of listing or sale') + '</td><td></td><td></td>' + cells(function (a) { return '<td class="num">' + e(n2(num(a.usd_rate))) + '</td>'; }) + '</tr>';
        h += '<tr><td>' + t('Price in Uzbek sum') + '</td><td></td><td></td>' + cells(function (a) { return '<td class="num">' + e(n2(num(a.price_uzs))) + '</td>'; }) + '</tr>';
        h += '<tr><td>' + t('Source of the information used') + '</td><td class="g-sub">' + t('Source') + '</td><td></td>' + cells(function (a) { return '<td>' + e(A.host(a) || FV.__('Other')) + '</td>'; }) + '</tr>';
        h += '<tr><td>' + t('Link kept in the database') + '</td><td></td><td></td>' + cells(function (a) {
            return '<td class="g-link">' + (a.url ? '<a href="' + e(a.url) + '" target="_blank" rel="noopener noreferrer nofollow">' + e(a.url.length > 60 ? a.url.slice(0, 60) + '...' : a.url) + '</a>' : '—') + '</td>';
        }) + '</tr>';
        h += '<tr><td>' + t('Total land area') + '</td><td></td><td class="num">' + e(n2(num(item.land_area))) + '</td>' + cells(function (a) {
            return '<td><input class="input g-num" name="analogs[' + a.id + '][land_area]" value="' + e(typed((a.adjustments || {}).land_area, 2)) + '" inputmode="decimal" aria-label="' + t('Total land area') + '"' + off(dis) + '></td>';
        }) + '</tr>';
        h += '<tr><td>' + t('Total area') + '</td><td></td><td class="num">' + e(n2(C.comparedArea(item))) + '</td>' + cells(function (a) {
            return '<td><input class="input g-num" name="analogs[' + a.id + '][area]" value="' + e(typed(a.area, 2)) + '" inputmode="decimal" aria-label="' + t('Total area') + '"' + off(dis || A.isPending(a)) + '></td>';
        }) + '</tr>';
        h += '<tr class="g-price-row"><td>' + t('Price per 1 m²') + '</td><td></td><td></td>' + cells(function (a) { return '<td class="num">' + e(n2(A.pricePerSquareMeter(a))) + '</td>'; }) + '</tr>';

        h += element(FV.__('Property rights transferred'), FV.__('Type of right'), FV.__('Ownership'), FV.__('Ownership'), 'rights');
        plain.forEach(function (p) { h += element(p[0], p[1], p[2], p[2], null, 'rights'); });
        h += element(FV.__('Rights to the land plot of the object'), FV.__('Type of right'), f.land_rights || '—', f.land_rights || '—', null, 'rights');
        h += element(FV.__('Financing conditions'), FV.__('Type of payment'), FV.__('Prepayment'), FV.__('Prepayment'), 'financing');
        h += element(FV.__('Form of payment'), FV.__('Payment form'), FV.__('Cash or transfer (sum, c.u.…)'), FV.__('Cash or transfer (sum, c.u.…)'), null, 'financing');

        h += '<tr class="g-element-row"><td>' + t('Sale conditions') + '</td><td class="g-sub">' + t('State') + '</td><td></td>' + cells(function (a) {
            var b = A.adjustment(a, 'bargain');
            return '<td><select class="input" name="analogs[' + a.id + '][adjustments][bargain]" aria-label="' + t('Sale conditions') + '"' + off(dis) + '>' +
                '<option value="' + CFG.bargain + '"' + (Math.abs(b - CFG.bargain) < 0.0001 ? ' selected' : '') + '>' + t('Asking price') + '</option>' +
                '<option value="0"' + (Math.abs(b) < 0.0001 ? ' selected' : '') + '>' + t('Closed deal') + '</option>' +
                (Math.abs(b) >= 0.0001 && Math.abs(b - CFG.bargain) >= 0.0001 ? '<option value="' + b + '" selected>' + e(F.number(b, 2)) + ' %</option>' : '') + '</select></td>';
        }) + '</tr>';
        h += '<tr class="g-adj"><td>' + t('Adjustment to the source') + '</td><td></td><td></td>' + cells(function (a) { return '<td class="num">' + e(F.number(1 + A.adjustment(a, 'bargain') / 100, 2)) + '</td>'; }) + '</tr>';
        h += afterRow('bargain');
        h += '<tr><td>' + t('Non-market relation of the sale price to the rent rate') + '</td><td></td><td>' + t('None') + '</td>' + cells(function () { return '<td>' + t('None') + '</td>'; }) + '</tr>';
        h += element(FV.__('Subsidies or privileges for development'), '', FV.__('None'), FV.__('None'), null, 'bargain');
        h += element(FV.__('Costs after the purchase'), FV.__('Costs of dismantling part of a building or a house, of removing the pollution of the land plot'), FV.__('None'), FV.__('None'), null, 'bargain');

        h += '<tr class="g-element-row"><td>' + t('Market conditions') + '</td><td class="g-sub">' + t('Date of listing or sale') + '</td><td>' + e(vdate) + '</td>' + cells(function (a) {
            return '<td><input class="input" type="date" name="analogs[' + a.id + '][listed_at]" value="' + e(a.listed_at ? String(a.listed_at).slice(0, 10) : '') + '" max="' + today + '" aria-label="' + t('Date of listing or sale') + '"' + off(dis) + '></td>';
        }) + '</tr>';
        h += '<tr><td></td><td class="g-sub">' + t('Exchange rate') + '</td><td class="num">' + e(n2(options.usd_rate)) + '</td>' + cells(function (a) { return '<td class="num">' + e(n2(num(a.usd_rate))) + '</td>'; }) + '</tr>';
        h += '<tr class="g-adj"><td>' + t('Adjustment') + '</td><td></td><td></td>' + cells(function (a) { var r = row(a); return '<td class="num">' + (r ? e(F.number(1 + r.steps.market.percent / 100, 4)) : '—') + '</td>'; }) + '</tr>';
        h += afterRow('market');

        h += '<tr class="g-element-row"><td>' + t('Location of the object') + '</td><td class="g-sub">' + t('District where the object is') + '</td><td>' + e(FV.Obj.locationLine(item) || '—') + '</td>' + cells(function (a) {
            return '<td><input class="input" name="analogs[' + a.id + '][location]" value="' + e(a.location || '') + '" maxlength="250" aria-label="' + t('District where the object is') + '"' + off(dis) + '></td>';
        }) + '</tr>';
        h += adjRow(t('Adjustment') + ', %', 'location', t('Location') + ', %');
        h += afterRow('location');

        h += '<tr class="g-element-row"><td>' + t('Adjustment by the difference of the physical description (size of the building)') + '</td><td class="g-sub">' + t('Total useful area') + '</td>' +
            '<td class="num">' + e(n2(num(has(item.useful_area) ? item.useful_area : item.total_area))) + '</td>' + cells(function (a) { return '<td class="num">' + e(n2(num(a.area))) + '</td>'; }) + '</tr>';
        h += '<tr><td></td><td class="g-sub">' + t('Adjustment coefficient') + '</td>' +
            '<td><input class="input g-num" name="comparative[size_coef]" value="' + e(typed(typedSubject.size_coef)) + '" placeholder="' + e(typed(C.sizeCoefficient(C.comparedArea(item)))) + '" inputmode="decimal" aria-label="' + t('Adjustment coefficient') + '"' + off(dis) + '></td>' +
            cells(function (a) {
                return '<td><input class="input g-num" name="analogs[' + a.id + '][size_coef]" value="' + e(typed((a.adjustments || {}).size_coef)) + '" placeholder="' + e(typed(C.sizeCoefficient(Number(a.area)))) + '" inputmode="decimal" aria-label="' + t('Adjustment coefficient') + '"' + off(dis) + '></td>';
            }) + '</tr>';
        h += '<tr class="g-adj"><td>' + t('Adjustment for the size') + '</td><td></td><td></td>' + cells(function (a) { var r = row(a); return '<td class="num">' + (r ? e(F.number(r.steps.area.percent / 100, 2)) : '—') + '</td>'; }) + '</tr>';
        h += afterRow('area');

        h += '<tr class="g-element-row"><td>' + t('Building materials') + '</td><td class="g-sub">' + t('Walls') + '</td><td>' + e(f.walls || item.wall_material || '—') + '</td>' + cells(function (a) {
            return '<td><input class="input" name="analogs[' + a.id + '][wall_material]" value="' + e(a.wall_material || '') + '" maxlength="250" aria-label="' + t('Walls') + '"' + off(dis) + '></td>';
        }) + '</tr>';
        h += adjRow(t('Adjustment') + ', %', 'material', t('Walls') + ', %');
        h += afterRow('material');
        h += '<tr class="g-element-row"><td>' + t('Architectural style') + '</td><td class="g-sub">' + t('Architectural style') + '</td><td>' + e(f.architecture || '—') + '</td>' + cells(function () { return '<td>' + e(f.architecture || '—') + '</td>'; }) + '</tr>';
        h += adjRow(t('Adjustment') + ', %', 'architecture', t('Architectural style') + ', %');
        h += afterRow('architecture');

        h += '<tr class="g-element-row"><td>' + t('By the condition of the building') + '</td><td class="g-sub">' + t('Repair state') + '</td><td>' + e(f.repair || '—') + '</td>' + cells(function (a) {
            return '<td><input class="input" name="analogs[' + a.id + '][condition]" value="' + e(a.condition || '') + '" list="analog-repair" maxlength="250" aria-label="' + t('Repair state') + '"' + off(dis) + '></td>';
        }) + '</tr>';
        h += '<tr><td></td><td></td><td class="num">' + e(wearOf(f.repair)) + '</td>' + cells(function (a) { return '<td class="num">' + e(wearOf(a.condition)) + '</td>'; }) + '</tr>';
        h += '<tr class="g-adj"><td>' + t('Adjustment') + '</td><td></td><td></td>' + cells(function (a) { var r = row(a); return '<td class="num">' + (r ? e(F.number(1 + r.steps.condition.percent / 100, 3)) : '—') + '</td>'; }) + '</tr>';
        h += afterRow('condition');

        h += '<tr class="g-element-row"><td>' + t('Functional usefulness') + '</td><td class="g-sub">' + t('Name of the object') + '</td><td>' + e(typeLabel) + '</td>' + cells(function () { return '<td>' + e(typeLabel) + '</td>'; }) + '</tr>';
        h += adjRow(t('Adjustment') + ', %', 'function', t('Functional usefulness') + ', %');
        h += afterRow('function');

        h += '<tr class="g-element-row"><td>' + t('Size of the land plot and the area of the buildings on it') + '</td><td class="g-sub">' + t('Price of 1 m² of land') + '</td>' +
            '<td><input class="input g-num" name="comparative[land_price]" value="' + (subject.land_price > 0 ? e(typed(subject.land_price, 2)) : '') + '" inputmode="decimal" aria-label="' + t('Price of 1 m² of land') + '"' + off(dis) + '></td>' +
            cells(function () { return '<td class="num">' + (subject.land_price > 0 ? e(n2(subject.land_price)) : '—') + '</td>'; }) + '</tr>';
        h += '<tr><td></td><td class="g-sub">' + t('Total land area, m²') + '</td><td class="num">' + e(n2(num(item.land_area))) + '</td>' + cells(function (a) { return '<td class="num">' + e(n2(num((a.adjustments || {}).land_area))) + '</td>'; }) + '</tr>';
        h += '<tr><td></td><td class="g-sub">' + t('Adjustment for the size of the total land area') + '</td>' +
            '<td><input class="input g-num" name="comparative[land_coef]" value="' + e(typed(subject.land_coef)) + '" inputmode="decimal" aria-label="' + t('Adjustment for the size of the total land area') + '"' + off(dis) + '></td>' +
            cells(function (a) {
                return '<td><input class="input g-num" name="analogs[' + a.id + '][land_coef]" value="' + e(typed((a.adjustments || {}).land_coef)) + '" inputmode="decimal" aria-label="' + t('Adjustment for the size of the total land area') + '"' + off(dis) + '></td>';
            }) + '</tr>';
        h += '<tr class="g-adj"><td>' + t('Adjustment in percent') + '</td><td></td><td></td>' + cells(function (a) { var r = row(a); return '<td class="num">' + (r ? e(F.number(r.steps.land.percent / 100, 2)) : '—') + '</td>'; }) + '</tr>';
        h += '<tr class="g-adj"><td>' + t('Adjustment in sum') + '</td><td></td><td></td>' + cells(function (a) { var r = row(a); return '<td class="num">' + (r ? e(n2(r.land.sum)) : '—') + '</td>'; }) + '</tr>';
        h += '<tr><td>' + t('Value of 1 m² of land after the adjustment') + '</td><td></td><td class="num">' + (subject.land_price > 0 ? e(n2(subject.land_price)) : '—') + '</td>' + cells(function (a) {
            var r = row(a); return '<td class="num">' + (r && subject.land_price > 0 ? e(n2(r.land.after)) : '—') + '</td>';
        }) + '</tr>';
        h += '<tr class="g-after"><td>' + t('Value per 1 m² of the total area after the adjustment') + '</td><td></td><td></td>' + cells(function (a) { return '<td class="num">' + e(after(a, 'land')) + '</td>'; }) + '</tr>';

        h += '<tr class="g-element-row"><td>' + t('Quality of construction') + '</td><td class="g-sub">' + t('Completion of construction') + '</td><td class="num">' + (subject.completion !== null ? e(F.number(subject.completion, 0)) + ' %' : '—') + '</td>' + cells(function (a) {
            return '<td><input class="input g-num" name="analogs[' + a.id + '][completion]" value="' + e(typed((a.adjustments || {}).completion)) + '" inputmode="decimal" placeholder="100" aria-label="' + t('Completion of construction') + ', %"' + off(dis) + '></td>';
        }) + '</tr>';
        h += '<tr class="g-adj"><td>' + t('Adjustment') + '</td><td></td><td></td>' + cells(function (a) { return '<td class="num">' + e(pct(a, 'completion')) + '</td>'; }) + '</tr>';
        h += afterRow('completion');
        h += element(FV.__('Improvement'), FV.__('State'), f.landscaping || FV.__('Improved'), FV.__('Improved'), null, 'completion');

        h += '<tr class="g-element-row"><td>' + t('Amenities of the object') + '</td><td class="g-sub">' + t('Engineering communications') + '</td><td>' + e(commList(subject.communications)) + '</td>' + cells(function (a) {
            return '<td class="g-comms">\n<input type="hidden" name="analogs[' + a.id + '][communications_shown]" value="1">\n' + comms.map(function (c) {
                return '<label class="comm-chip"><input type="checkbox" name="analogs[' + a.id + '][communications][]" value="' + c + '"' + ((a.communications || []).indexOf(c) >= 0 ? ' checked' : '') + off(dis) + '><span>' + e(FV.Enum.RealEstateFeature.label(c)) + '</span></label>';
            }).join('\n') + '\n</td>';
        }) + '</tr>';
        h += '<tr><td></td><td></td><td class="num">' + subject.communications.length + ' %</td>' + cells(function (a) { return '<td class="num">' + (a.communications === null || a.communications === undefined ? '—' : a.communications.length + ' %') + '</td>'; }) + '</tr>';
        h += '<tr class="g-adj"><td>' + t('Adjustment') + '</td><td></td><td></td>' + cells(function (a) { var r = row(a); return '<td class="num">' + (r ? e(F.number(1 + r.steps.amenities.percent / 100, 2)) : '—') + '</td>'; }) + '</tr>';
        h += afterRow('amenities');

        [
            ['Ecology of the plot', 'State', 'No information available'],
            ['Characteristics that influence the income of the object', 'Operating costs', 'No information available'],
            ['Quality of management', 'State', 'No information available'],
            ['Reliability of the tenants', 'State', 'No information available'],
            ['Discounts on the rent', 'State', 'No information available'],
            ['Conditions of the lease contract', 'State', 'No information available'],
            ['End of the lease contract', 'State', 'No information available'],
            ['Extension of the lease', 'State', 'No information available'],
            ['Agreement of the object with the conditions of its highest and best use', 'Agreement of the object', 'More effective in the present kind of activity']
        ].forEach(function (x) { h += element(FV.__(x[0]), FV.__(x[1]), FV.__(x[2]), FV.__(x[2]), null, 'amenities'); });
        h += '<tr class="g-element-row"><td>' + t('Components that are not real estate') + '</td><td class="g-sub">' + t('State') + '</td><td>' + t('No information available') + '</td>' + cells(function () { return '<td>' + t('No information available') + '</td>'; }) + '</tr>';
        h += adjRow(t('Adjustment') + ', %', 'other', t('Other') + ', %');
        h += afterRow('other');

        h += '<tr class="g-sum"><td>' + t('Number of adjustments') + '</td><td></td><td></td>' + cells(function (a) { var r = row(a); return '<td class="num">' + (r ? r.count : '—') + '</td>'; }) + '</tr>';
        h += '<tr class="g-sum"><td>' + t('Shares of the coefficient') + '</td><td></td><td></td>' + cells(function (a) { var r = row(a); return '<td class="num">' + (r ? e(F.number(r.weight * 100, 8)) + ' %' : '—') + '</td>'; }) + '</tr>';
        h += '<tr class="g-sum"><td>' + t('Price after the adjustments with the shares taken into account') + '</td><td></td><td></td>' + cells(function (a) { var r = row(a); return '<td class="num">' + (r ? e(n2(r.weighted)) : '—') + '</td>'; }) + '</tr>';
        var fin = function (label, value) { return '<tr class="g-final"><td colspan="2">' + t(label) + '</td><td colspan="' + (span - 2) + '" class="num">' + value + '</td></tr>'; };
        h += fin('Final value of 1 m² of the object of valuation', result.price_m2 !== null ? e(n2(result.price_m2)) + ' ' + t('sum') : '—');
        h += fin('Value of 1 m² of the land plot', subject.land_price > 0 ? e(n2(subject.land_price)) : '—');
        h += fin('Total area of the object of valuation, m²', e(n2(C.comparedArea(item))));
        h += fin('Final value of the object of valuation', result.building !== null ? e(n2(result.building)) + ' ' + t('sum') : '—');
        h += fin('Total area of the land plot, m²', e(n2(num(item.land_area))));
        h += fin('Value of the land plot', e(n2(result.land_value)));
        h += '<tr class="g-final g-total"><td colspan="2">' + t('Total value of the object of valuation') + '</td><td colspan="' + (span - 2) + '" class="num">' + (result.value !== null ? e(n2(result.value)) + ' ' + t('sum') : '—') + '</td></tr>';
        h += '</tbody></table></div>';
        h += '<datalist id="analog-repair">' + (R.OPTIONS.repair || ['Yaxshi', 'Qoniqarli', 'Qoniqarsiz']).map(function (o) { return '<option value="' + e(o) + '">'; }).join('') + '</datalist>';
        return h;
    }

    /* Photos of the analogues kept in IndexedDB. */
    function photoKey(a) { return 'analog-photo-' + a.id; }
    var initPage = FV.initPage;
    FV.initPage = function () {
        if (initPage) initPage.apply(this, arguments);
        FV.$$('img[data-analog-photo]').forEach(function (img) {
            var a = FV.DB.find('analogs', Number(img.dataset.analogPhoto));
            if (a) FV.Files.url(photoKey(a)).then(function (url) { if (url) { img.src = url; var l = img.closest('a'); if (l) l.href = url; } });
        });
    };

    /* ------------------------------------------------------------------ */
    /* AnalogController                                                    */
    /* ------------------------------------------------------------------ */

    function objectOf(type, id) {
        var table = OBJECTS[type];
        if (!table) FV.abort(404);
        var item = FV.Obj.find(table, id);
        if (!item || item.deleted_at) FV.abort(404);
        FV.authorize('edit-valuation', item);
        return item;
    }
    function back(type, item) { return FV.redirect(FV.route('admin.' + type + '.show', item.id) + '#analogs'); }
    function typeOf(a) { return Object.keys(OBJECTS).filter(function (k) { return FV.MORPH[OBJECTS[k]] === a.object_type; })[0]; }
    function findAnalog(id) {
        var a = FV.DB.find('analogs', id);
        var item = a ? A.objectOf(a) : null;
        if (!a || !item || !FV.Tenant.owns(item)) FV.abort(404);
        return a;
    }
    function usdRate(date) { return FV.Currency.rateOn('USD', date || FV.date.clock()) || (FV.Currency.get('USD') ? Number(FV.Currency.get('USD').rate) : null); }

    /** AnalogController::links */
    function links(text) {
        var m = String(text || '').match(/(?:https?:\/\/|www\.)[^\s<>"'«»]+|\b(?:[a-z0-9-]+\.)+[a-z]{2,}\/[^\s<>"'«»]*/giu) || [];
        var out = [];
        m.forEach(function (url) {
            url = url.replace(/[.,;:!?)\]}]+$/, '');
            url = /^https?:\/\//i.test(url) ? url : 'https://' + url;
            if (out.indexOf(url) < 0) out.push(url);
        });
        return out;
    }
    /** An address of a website on the internet (not of a computer or a local network). */
    function isWebsite(url) {
        try {
            var u = new URL(url);
            if (['http:', 'https:'].indexOf(u.protocol) < 0 || u.username || u.password) return false;
            // A name with a dot and letters at the end (example.uz), not an IP address or "localhost".
            return /^(?:[a-z0-9-]+\.)+[a-z]{2,}$/i.test(u.hostname);
        } catch (err) { return false; }
    }

    /* ------------------------------------------------------------------ */
    /* AnalogFinder: links are saved first and read one at a time (fill)   */
    /* ------------------------------------------------------------------ */

    var F2 = FV.AnalogFinder = {
        /** Saves links of the listing sites to be read; returns how many were added. */
        addLinks: function (table, item, urls) {
            var existing = FV.Obj.analogs(table, item);
            var known = existing.map(function (a) { return a.url; }).filter(Boolean);
            var room = Math.max(0, CFG.maxPerObject - existing.length), added = 0;
            unique(urls.map(function (u) { return u.trim(); })).forEach(function (url) {
                if (added >= Math.min(room, CFG.maxLinks) || url === '' || known.indexOf(url) >= 0 || !FV.Server.allowed(url)) return;
                FV.DB.insert('analogs', blank(table, item, { status: PENDING, url: url, source: new URL(url).hostname }));
                known.push(url);
                added++;
            });
            return added;
        },
        /**
         * Saves links to listings on other sites, which the server does not open:
         * the appraiser pastes the text of each listing or types in its price and area.
         */
        addOtherLinks: function (table, item, urls, limit) {
            var existing = FV.Obj.analogs(table, item);
            var known = existing.map(function (a) { return a.url; }).filter(Boolean);
            var room = Math.min(limit, Math.max(0, CFG.maxPerObject - existing.length)), added = 0;
            unique(urls.map(function (u) { return u.trim(); })).forEach(function (url) {
                if (added >= room || known.indexOf(url) >= 0 || !isWebsite(url)) return;
                FV.DB.insert('analogs', blank(table, item, {
                    status: FAILED, url: url.slice(0, 2000), source: new URL(url).hostname,
                    note: FV.__('This site is not read automatically: paste the text of the listing or fill in the price and the area.')
                }));
                known.push(url);
                added++;
            });
            return added;
        },
        /** Asks the AI for listings similar to the object and saves them to be read. */
        search: function (table, item) {
            return FV.Server.search(F2.subject(table, item)).then(function (urls) {
                return F2.addLinks(table, item, urls.slice(0, CFG.searchResults));
            });
        },
        /**
         * Reads the page of a saved link. A page of search results adds the
         * listings closest to the object as separate analogues.
         */
        fill: function (a) {
            var table = OBJECTS[typeOf(a)], item = A.objectOf(a);
            var pageUrl = a.url;
            return FV.Server.page(a.url).then(function (page) {
                pageUrl = page.url;
                return read(page.html, page.url);
            }).then(function (listings) {
                listings = closest(table, item, listings);
                var filled = [];
                var chain = Promise.resolve();
                listings.forEach(function (listing, i) {
                    chain = chain.then(function () {
                        var target;
                        if (i === 0) {
                            target = FV.DB.find('analogs', a.id);
                        } else {
                            var now = FV.Obj.analogs(table, item);
                            if (now.length >= CFG.maxPerObject || (listing.url && now.some(function (x) { return x.url === listing.url; }))) return;
                            target = null;
                        }
                        // Addresses read from a page are kept only when they lead to a listing site.
                        if (!listing.url || !FV.Server.allowed(listing.url)) listing.url = pageUrl;
                        var values = applied(table, item, target || { url: null, source: null, image_url: null }, listing);
                        if (target) FV.DB.update('analogs', target, values, { quiet: true });
                        else target = FV.DB.insert('analogs', blank(table, item, Object.assign({ created_by: a.created_by }, values)));
                        filled.push(target);
                        return photo(target);
                    });
                });
                return chain.then(function () {
                    if (!filled.length) {
                        FV.DB.update('analogs', FV.DB.find('analogs', a.id), { status: FAILED, note: FV.__('No sale offer was found on the page.') }, { quiet: true });
                        return;
                    }
                    leaveOutOutliers(table, item, filled);
                });
            }, function (err) {
                var note = err && err.expected
                    ? String(err.message).slice(0, 250)
                    : FV.__('The page could not be opened. Check the link or try again later.');
                if (!err || !err.expected) console.error(err);
                FV.DB.update('analogs', FV.DB.find('analogs', a.id), { status: FAILED, note: note }, { quiet: true });
            });
        },
        /**
         * Fills an analogue from the text of its listing, copied from the
         * browser by the appraiser (when the site does not open for the server).
         */
        fillFromText: function (a, text) {
            var table = OBJECTS[typeOf(a)], item = A.objectOf(a);
            text = String(text).replace(/\r\n|\r/g, '\n').trim().slice(0, 40000);
            var lines = text.split('\n').map(function (l) { return l.trim(); }).filter(function (l) { return l.length >= 8; });
            var listing = L.merge(L.empty(a.url), L.fromText(text));
            if (listing.title === null) listing.title = a.title || (lines[0] !== undefined ? lines[0].slice(0, 250) : null);
            var ai = FV.Server.ai()
                ? FV.Server.extract('URL: ' + a.url + '\n\nPage text (copied from the browser):\n' + text).then(function (found) {
                    if (found.length) {
                        found[0].url = null;
                        var own = {};
                        Object.keys(found[0]).forEach(function (k) { if (found[0][k] !== null) own[k] = found[0][k]; });
                        // The AI reads the text as a whole; the labelled values fill what it missed.
                        listing = L.merge(own, listing);
                    }
                }, function (err) { console.error(err); })
                : Promise.resolve();
            return ai.then(function () {
                listing.url = a.url;
                FV.DB.update('analogs', a, applied(table, item, a, listing), { quiet: true });
                leaveOutOutliers(table, item, [a]);
                return a;
            });
        },
        /** What the analogues are compared with. */
        subject: function (table, item) {
            var type = FV.Objects[FV.MORPH[table]];
            return {
                type: type ? type.typeLabel(item) : null,
                title: item.name || null,
                area: C.comparedArea(item),
                rooms: has(item.rooms) ? item.rooms : null,
                floor: has(item.floor) ? item.floor : null,
                floors_total: has(item.floors_total) ? item.floors_total : null,
                year_built: has(item.year_built) ? item.year_built : null,
                condition: item.condition || null,
                communications: C.communications(item),
                region: item.region_id ? FV.Region.name(item.region_id) : null,
                district: item.district_id ? FV.District.name(item.district_id) : null,
                address: item.address || null
            };
        }
    };
    var L = FV.ListingParser;

    function unique(list) { return list.filter(function (x, i) { return list.indexOf(x) === i; }); }
    function blank(table, item, values) {
        return Object.assign({
            object_type: FV.MORPH[table], object_id: item.id, status: PENDING, source: null, url: null, image_url: null, photo_path: null,
            title: null, price: null, currency: 'UZS', usd_rate: null, price_uzs: null, area: null, rooms: null, floor: null, floors_total: null,
            location: null, condition: null, wall_material: null, communications: null, listed_at: null, adjustments: null, included: true,
            note: null, created_by: FV.Auth.id()
        }, values);
    }

    /** The listings of a page: its own data, completed by the AI when there is one. */
    function read(html, url) {
        var own = L.parse(html, url);
        if (!FV.Server.ai()) return Promise.resolve([own]);
        return FV.Server.extract(L.digest(html, url)).then(function (found) {
            if (found.length === 1) {
                // One listing: values from the page's own data win, AI fills the gaps.
                found[0].url = null;
                return [L.merge(own, found[0])];
            }
            return found.length ? found : [own];
        }, function (err) {
            // Without AI the page's own data is still used.
            console.error(err);
            return [own];
        });
    }

    /** For a page with several listings: those closest to the object first. */
    function closest(table, item, listings) {
        if (listings.length <= 1) return listings;
        var subject = F2.subject(table, item);
        var distance = function (l) {
            var d = 0;
            if (subject.area > 0) d += Math.abs(Math.log(l.area / subject.area));
            if (subject.rooms && l.rooms) d += 0.2 * Math.abs(subject.rooms - l.rooms);
            return d;
        };
        listings = listings.filter(function (l) { return (l.price || 0) > 0 && (l.area || 0) > 0; });
        listings.sort(function (x, y) { return distance(x) - distance(y); });
        return listings.slice(0, CFG.searchResults);
    }

    function imageTarget(url) {
        try {
            var u = new URL(String(url).trim());
            return ['http:', 'https:'].indexOf(u.protocol) >= 0 && !u.username && !u.password && (!u.port || u.port === '80' || u.port === '443');
        } catch (err) { return false; }
    }

    /** AnalogFinder::apply — the values of a listing for an analogue, with the suggested adjustments. */
    function applied(table, item, a, listing) {
        var currency = listing.currency || 'UZS';
        var price = listing.price !== null && listing.price !== undefined ? Number(listing.price) : null;
        // The dollar rate of the day the offer was made: a dollar price is converted at it, and the market conditions compare it with today's.
        var rate = usdRate(listing.listed_at || null);
        var image = listing.image && imageTarget(listing.image) ? String(listing.image).slice(0, 1000) : null;
        var source = a.source;
        if (listing.url) { try { source = new URL(listing.url).hostname; } catch (err) { source = a.source; } }
        var area = listing.area !== null && listing.area !== undefined ? listing.area : null;
        var values = {
            status: READY,
            url: listing.url || a.url,
            source: source,
            title: listing.title || null,
            price: price,
            currency: currency,
            usd_rate: rate,
            price_uzs: price === null ? null : (currency === 'USD' ? (rate ? round(price * rate, 2) : null) : price),
            area: area,
            rooms: has(listing.rooms) ? listing.rooms : null,
            floor: has(listing.floor) ? listing.floor : null,
            floors_total: has(listing.floors_total) ? listing.floors_total : null,
            location: listing.location || null,
            condition: listing.condition || null,
            wall_material: listing.wall_material ? String(listing.wall_material).slice(0, 250) : null,
            communications: listing.communications || null,
            image_url: image || a.image_url || null,
            listed_at: listing.listed_at || null,
            included: true,
            note: null,
            adjustments: C.suggest()
        };
        if (price === null || !(Number(area) > 0)) values.note = FV.__('Price or area was not found — fill them in.');
        else if (currency === 'USD' && !rate) values.note = FV.__('The dollar rate is not loaded yet.');
        return values;
    }

    /** AnalogPhoto::download — the photo of the listing kept with the analogue (failures are ignored). */
    function photo(a) {
        a = FV.DB.find('analogs', a.id);
        if (!a || !a.image_url || a.photo_path) return Promise.resolve(false);
        return FV.Server.image(a.image_url).then(function (blob) {
            if (!blob) return false;
            return FV.Files.put(photoKey(a), blob).then(function () {
                FV.DB.update('analogs', FV.DB.find('analogs', a.id), { photo_path: photoKey(a) }, { quiet: true });
                return true;
            });
        }).catch(function () { return false; });
    }

    /** ComparativeCalculator::outliers — further than ±35 % from the median price per m². */
    C.outliers = function (analogs) {
        var usable = analogs.filter(A.isUsable);
        if (usable.length < 3) return [];
        var prices = usable.map(A.pricePerSquareMeter).sort(function (x, y) { return x - y; });
        var mid = Math.floor(prices.length / 2);
        var median = prices.length % 2 ? prices[mid] : (prices[mid - 1] + prices[mid]) / 2;
        return usable.filter(function (a) { return Math.abs(A.pricePerSquareMeter(a) / median - 1) > CFG.outlier; }).map(function (a) { return a.id; });
    };
    function leaveOutOutliers(table, item, filled) {
        var ids = C.outliers(FV.Obj.analogs(table, item));
        filled.forEach(function (a) {
            if (ids.indexOf(a.id) >= 0) FV.DB.update('analogs', FV.DB.find('analogs', a.id), { included: false, note: FV.__('The price per m² differs too much from the other offers.') }, { quiet: true });
        });
    }

    /** Reads the page of one saved link (called by the page, one at a time). */
    FV.api('/admin/analogs/{analog}/fill', function (query, init, p) {
        FV.throttle('analogs.fill', 60, 1);
        var a = findAnalog(p.analog), item = A.objectOf(a);
        FV.authorize('edit-valuation', item);
        var run = A.isPending(a) ? F2.fill(a).then(function () { C.syncValue(OBJECTS[typeOf(a)], A.objectOf(a)); }) : Promise.resolve();
        return run.then(function () { var fresh = FV.DB.find('analogs', a.id); return { status: fresh ? fresh.status : null }; });
    });

    FV.on('POST', 'admin.analogs.store', function (p, input) {
        FV.throttle('analogs.store', 20, 1);
        var item = objectOf(p.type, p.id), table = OBJECTS[p.type];
        var mode = input.mode;
        if (mode === 'search') {
            if (!FV.Server.ai()) return back(p.type, item).with('error', FV.__('Automatic search needs an AI key (ANTHROPIC_API_KEY in .env).'));
            return F2.search(table, item).then(function (added) {
                FV.Activity.record('analogs', table, item, { mode: 'search', added: added });
                return back(p.type, item).with(added ? 'status' : 'error', added
                    ? FV.__(':count listings found, they are being read.', { count: added })
                    : FV.__('No suitable listings were found. Paste links to listings yourself.'));
            }, function (err) {
                return back(p.type, item).with('error', FV.__('The search failed: :reason', { reason: FV.Server.reason(err).slice(0, 200) }));
            });
        }
        if (mode === 'manual') {
            input.price = normalize(input.price);
            input.area = normalize(input.area);
            var data = FV.validate(input, {
                title: ['required', 'string', 'max:250'],
                url: ['nullable', 'string', 'max:2000', function (k, v, fail) { if (has(v) && !/^https?:\/\/\S+$/i.test(v)) fail(FV.validationMessage('url', { attribute: FV.__('Link') })); }],
                price: ['required', 'numeric', 'min:1', 'max:9999999999999'],
                currency: ['required', 'in:UZS,USD'],
                area: ['required', 'numeric', 'min:1', 'max:1000000'],
                rooms: ['nullable', 'integer', 'min:0', 'max:100'],
                floor: ['nullable', 'integer', 'min:-5', 'max:200'],
                floors_total: ['nullable', 'integer', 'min:1', 'max:200'],
                location: ['nullable', 'string', 'max:250']
            }, { title: FV.__('Name'), price: FV.__('Price'), area: FV.__('Area, m²') });
            var price = Number(data.price), rate = usdRate(null);
            var host = null;
            if (data.url) { try { host = new URL(data.url).hostname; } catch (err) { host = null; } }
            FV.DB.insert('analogs', {
                object_type: FV.MORPH[table], object_id: item.id, status: READY, source: host, url: data.url || null, image_url: null, photo_path: null,
                title: data.title, price: price, currency: data.currency, usd_rate: rate,
                price_uzs: data.currency === 'USD' ? (rate ? round(price * rate, 2) : null) : price,
                area: Number(data.area), rooms: has(data.rooms) ? parseInt(data.rooms, 10) : null, floor: has(data.floor) ? parseInt(data.floor, 10) : null,
                floors_total: has(data.floors_total) ? parseInt(data.floors_total, 10) : null, location: data.location || null, condition: null, wall_material: null,
                communications: null, listed_at: null, adjustments: C.suggest(), included: true,
                note: data.currency === 'USD' && !rate ? FV.__('The dollar rate is not loaded yet.') : null, created_by: FV.Auth.id()
            });
            C.syncValue(table, item);
            FV.Activity.record('analogs', table, item, { mode: 'manual', title: data.title });
            return back(p.type, item).with('status', FV.__('The analogue has been added.'));
        }
        FV.validate(input, { links: ['required', 'string', 'max:20000'] }, { links: FV.__('Links') });
        var list = links(input.links);
        if (!list.length) return back(p.type, item).with('error', FV.__('No links were found. Copy the address of the listing from the address bar of the browser.'));
        // Listing sites are read by the server; a link to any other site is
        // kept for the appraiser to paste the text of the listing (the server
        // never opens other sites).
        var added = F2.addLinks(table, item, list.filter(FV.Server.allowed));
        var other = F2.addOtherLinks(table, item, list.filter(function (u) { return !FV.Server.allowed(u); }), CFG.maxLinks - added);
        FV.Activity.record('analogs', table, item, { mode: 'links', added: added + other });
        var messages = [
            added ? FV.__(':count links added, they are being read.', { count: added }) : null,
            other ? FV.__(':count links of other sites added: paste the text of each listing under it or fill in the price and the area.', { count: other }) : null
        ].filter(Boolean);
        return messages.length
            ? back(p.type, item).with('status', messages.join(' '))
            : back(p.type, item).with('error', FV.__('These links have already been added or are not addresses of websites.'));
    });

    /** Saves corrected values, adjustments and the choice of analogues. */
    FV.on('PUT', 'admin.analogs.update', function (p, input) {
        var item = objectOf(p.type, p.id);
        var rows = input.analogs && typeof input.analogs === 'object' ? input.analogs : {};
        var days = [item.valuation_date || FV.date.clock()];
        FV.Obj.analogs(OBJECTS[p.type], item).forEach(function (a) {
            var row = rows[a.id];
            days.push(row && row.listed_at ? row.listed_at : (a.listed_at || a.created_at));
        });
        return FV.Currency.ensure(days, 6000).then(function () { return updateAnalogs(p, input, item, rows); });
    });

    function updateAnalogs(p, input, item, rows) {
        var table = OBJECTS[p.type];
        var clamp = function (v, min, max) { return Math.max(min, Math.min(max, v)); };
        var text = function (v) { v = String(v === null || v === undefined ? '' : v).trim(); return v === '' ? null : v.slice(0, 250); };
        var positive = function (v) { v = normalize(v); return FV.isNumeric(v) && Number(v) > 0 ? Number(v) : null; };
        var integer = function (v) { return FV.isNumeric(v) ? parseInt(v, 10) : null; };
        FV.DB.muteWhile(function () {
            FV.Obj.analogs(table, item).forEach(function (a) {
                var row = rows[a.id];
                if (!row || typeof row !== 'object') return;
                var price = normalize(row.price);
                var code = ['UZS', 'USD'].indexOf(row.currency) >= 0 ? row.currency : a.currency;
                var listed = row.listed_at ? FV.date.parse(row.listed_at) : null;
                var listedAt = listed && !isNaN(listed) && listed <= FV.date.clock() ? FV.date.day(listed) : null;
                var old = a.adjustments || {};
                var adj = {};
                ['size_coef', 'land_area', 'land_coef', 'completion'].forEach(function (k) { if (k in old) adj[k] = old[k]; });
                var before = {};
                C.MANUAL.forEach(function (k) { if (k in old) before[k] = old[k]; });
                if (!Object.keys(before).length) before = C.suggest();
                C.MANUAL.forEach(function (k) {
                    var typed = row.adjustments && row.adjustments[k] !== undefined ? row.adjustments[k] : (before[k] !== undefined ? before[k] : 0);
                    var v = Number(normalize(typed === null ? '' : String(typed))) || 0;
                    adj[k] = clamp(round(v, 4), -90, 200);
                });
                [['size_coef', 0, 10], ['land_coef', 0, 10], ['land_area', 0, 100000000], ['completion', 0, 100]].forEach(function (x) {
                    if (x[0] in row) { var v = normalize(row[x[0]]); adj[x[0]] = FV.isNumeric(v) ? clamp(Number(v), x[1], x[2]) : null; }
                });
                var all = FV.Enum.RealEstateFeature.communications();
                var comms = 'communications_shown' in row ? all.filter(function (c) { return (row.communications || []).indexOf(c) >= 0; }) : a.communications;
                if (Array.isArray(comms) && !comms.length && 'communications_shown' in row) comms = null;
                var changes = {
                    communications: comms, price: FV.isNumeric(price) && Number(price) > 0 ? Number(price) : null, currency: code,
                    area: positive(row.area), floor: 'floor' in row ? integer(row.floor) : a.floor, floors_total: 'floors_total' in row ? integer(row.floors_total) : a.floors_total,
                    listed_at: listedAt, condition: text(row.condition), wall_material: text(row.wall_material),
                    location: 'location' in row ? text(row.location) : a.location, adjustments: adj, included: FV.bool(row.included)
                };
                var dirtyRate = changes.listed_at !== (a.listed_at ? String(a.listed_at).slice(0, 10) : null) || changes.currency !== a.currency;
                if (dirtyRate || !Number(a.usd_rate)) changes.usd_rate = usdRate(listedAt || a.created_at);
                var rate = Number(changes.usd_rate !== undefined ? changes.usd_rate : a.usd_rate) || 0;
                changes.price_uzs = changes.price === null ? null : (code === 'USD' ? (rate ? round(changes.price * rate, 2) : null) : changes.price);
                var status = a.status;
                if (status === FAILED && Number(changes.price_uzs) > 0 && Number(changes.area) > 0) status = changes.status = READY;
                var dirty = changes.price !== a.price || changes.area !== a.area || changes.currency !== a.currency || status !== a.status;
                if (status === READY && Number(changes.price_uzs) > 0 && Number(changes.area) > 0 && dirty) changes.note = null;
                FV.DB.update('analogs', a, changes, { noSave: true });
            });
            var report = Object.assign({}, item.report || {});
            if (input.comparative && typeof input.comparative === 'object') {
                var typedS = {};
                [['size_coef', 10], ['land_coef', 10], ['land_price', 9999999999]].forEach(function (x) {
                    var v = normalize(input.comparative[x[0]]);
                    typedS[x[0]] = FV.isNumeric(v) ? Math.max(0, Math.min(x[1], Number(v))) : null;
                });
                report.comparative = typedS;
            }
            if (C.WEIGHTING.indexOf(input.weighting) >= 0) report.weighting = input.weighting;
            var badIndex = false;
            if ('market_index' in input) {
                var idx = normalize(input.market_index);
                badIndex = has(idx) && (!FV.isNumeric(idx) || Math.abs(Number(idx)) > 20);
                if (!badIndex) report.market_index = has(idx) ? Number(idx) : null;
            }
            FV.DB.update(table, item, { report: report }, { quiet: true });
            input.__badIndex = badIndex;
        });
        FV.DB.save();
        C.syncValue(table, item);
        return input.__badIndex
            ? back(p.type, item).with('error', FV.__('The price index must be a number of percent per month between −20 and 20.'))
            : back(p.type, item).with('status', FV.__('Changes saved.'));
    }

    /** Writes the result into the comparative approach of the object. */
    FV.on('POST', 'admin.analogs.apply', function (p) {
        var item = objectOf(p.type, p.id), table = OBJECTS[p.type];
        var result = C.result(table, item);
        if (result.value === null) return back(p.type, item).with('error', FV.__('Add at least one analogue with a price and an area.'));
        var approaches = (item.approaches || []).slice();
        if (approaches.indexOf('comparative') < 0) approaches.push('comparative');
        FV.DB.update(table, item, { value_comparative: result.value, approaches: approaches });
        return back(p.type, item).with('status', FV.__('The value by the comparative approach has been saved.'));
    });

    FV.on('DELETE', 'admin.analogs.destroy', function (p) {
        var a = findAnalog(p.analog), item = A.objectOf(a), table = OBJECTS[typeOf(a)];
        FV.authorize('edit-valuation', item);
        FV.DB.remove('analogs', a, { force: true, quiet: true });
        if (a.photo_path) FV.Files.remove(photoKey(a));
        C.syncValue(table, item);
        return back(typeOf(a), item).with('status', FV.__('Deleted.'));
    });

    /** Reads the price and the area out of the pasted text of a listing. */
    FV.on('POST', 'admin.analogs.text', function (p, input) {
        FV.throttle('analogs.text', 30, 1);
        var a = findAnalog(p.analog), item = A.objectOf(a), table = OBJECTS[typeOf(a)];
        FV.authorize('edit-valuation', item);
        var data = FV.validate(input, { text: ['required', 'string', 'max:60000'] }, { text: FV.__('Text of the listing') });
        return F2.fillFromText(a, data.text).then(function () {
            C.syncValue(table, A.objectOf(a));
            var fresh = FV.DB.find('analogs', a.id), ok = A.isUsable(fresh);
            return back(typeOf(a), item).with(ok ? 'status' : 'error', ok ? FV.__('The listing has been read from the text.') : FV.__('The price or the area was not found in the text — fill them in.'));
        });
    });

    /** Uploads (or replaces) the photo of an analogue. */
    FV.on('POST', 'admin.analogs.photo.store', function (p, input) {
        FV.throttle('analogs.photo.store', 30, 1);
        var a = findAnalog(p.analog), item = A.objectOf(a), table = OBJECTS[typeOf(a)];
        FV.authorize('edit-valuation', item);
        var file = input.photo instanceof File ? input.photo : null;
        FV.validate({ photo: file }, {
            photo: ['required', 'file', function (k, v, fail) {
                if (v && ['jpg', 'jpeg', 'png', 'webp'].indexOf(FV.fileExt(v)) < 0) fail(FV.validationMessage('mimes', { attribute: FV.__('Photo'), values: 'jpg, jpeg, png, webp' }));
                else if (v && v.size / 1024 > 5120) fail(FV.validationMessage('max.file', { attribute: FV.__('Photo'), max: 5120 }));
            }]
        }, { photo: FV.__('Photo') });
        return FV.Files.put(photoKey(a), file).then(function () {
            if (FV.Files.urls[photoKey(a)]) { URL.revokeObjectURL(FV.Files.urls[photoKey(a)]); delete FV.Files.urls[photoKey(a)]; }
            FV.DB.update('analogs', a, { photo_path: photoKey(a) }, { quiet: true });
            FV.Activity.record('uploaded', table, item, { files: [file.name], record: FV.__('Analogue') + ' #' + a.id });
            return back(typeOf(a), item).with('status', FV.__('The photo has been saved.'));
        });
    });

    FV.on('DELETE', 'admin.analogs.photo.destroy', function (p) {
        var a = findAnalog(p.analog), item = A.objectOf(a);
        FV.authorize('edit-valuation', item);
        return FV.Files.remove(photoKey(a)).then(function () {
            FV.DB.update('analogs', a, { photo_path: null }, { quiet: true });
            return back(typeOf(a), item).with('status', FV.__('Deleted.'));
        });
    });

    FV.on('GET', 'admin.analogs.photo', function (p) {
        var a = findAnalog(p.analog);
        if (!a.photo_path) FV.abort(404);
        return {
            layout: 'bare', bodyClass: '', documentTitle: 'analog-' + a.id, content: '<main style="padding:40px"></main>',
            init: function () { FV.Files.get(photoKey(a)).then(function (b) { if (b) location.replace(URL.createObjectURL(b)); }); }
        };
    });
})();
