/*
 * The full valuation report of real estate (ValuationReportController):
 * the printed report (admin/report/real-estate.blade.php, written over the
 * panel as a document of its own), its PDF and the page that prepares it
 * (admin/real-estates/report-form.blade.php). Also App\Reports\ReportChart
 * and the parts of App\Reports\RealEstateReport the printed report needs.
 */
(function () {
    'use strict';

    var FV = window.FV, X = FV.X, e = FV.e, F = FV.Format, DB = FV.DB;
    var R = FV.RealEstateReport, C = FV.Comparative, Act = FV.InspectionAct, Survey = FV.Survey;
    var TABLE = 'real_estates';
    function __(k, r) { return FV.__(k, r); }
    function t(k, r) { return FV.t(k, r); }
    function has(v) { return v !== null && v !== undefined && v !== ''; }
    function nf(v, d, p, s) { return FV.number_format(Number(v), d, p === undefined ? ',' : p, s === undefined ? ' ' : s); }
    function phpRound(n, d) {
        var m = Math.pow(10, d || 0), x = Math.abs(n) * m;
        var r = Math.round(x);
        if (Math.abs(x - Math.floor(x) - 0.5) < 1e-9) r = Math.floor(x) + 1;
        return (n < 0 ? -r : r) / m;
    }
    FV.phpRound = phpRound;
    function ucfirst(s) { s = String(s); var c = Array.from(s); return c.length ? c[0].toUpperCase() + c.slice(1).join('') : ''; }
    function fmtDate(v, f) { var d = FV.date.parse(v); return d ? FV.date.format(d, f || 'd.m.Y') : ''; }

    /* ------------------------------------------------------------------ */
    /* ReportChart: charts drawn from the tables of a report text          */
    /* ------------------------------------------------------------------ */

    var Chart = FV.ReportChart = (function () {
        var WIDTH = 660, SERIES = ['#1b3a5c', '#eb6834', '#1baf7a'], PARTIAL = '#8ea4bd', INK = '#1d1f24', MUTED = '#5a5f69', GRID = '#e1e4e9', AXIS = '#9aa3b0';
        var r1 = function (v) { return phpRound(v, 1); };
        function key(text) {
            text = String(text).trim().toLowerCase().replace(/[‘’ʻʼ`´]/g, "'");
            return text.replace(/\s+/gu, ' ');
        }
        function number(cell) {
            cell = String(cell).trim().replace(/−/g, '-').replace(/[   %]/g, '');
            return /^[-+]?\d+(,\d+)?$/.test(cell) ? parseFloat(cell.replace(',', '.')) : null;
        }
        function isUnitColumn(rows) {
            return rows.length > 0 && rows.every(function (row) { return row[1] !== undefined && number(row[1]) === null; });
        }
        function text(x, y, s, anchor, fill, weight) {
            weight = weight || 400;
            return '<text x="' + r1(x) + '" y="' + r1(y) + '" text-anchor="' + anchor + '" fill="' + fill + '"' + (weight !== 400 ? ' font-weight="' + weight + '"' : '') + '>' + e(s) + '</text>';
        }
        function scale(min, max) {
            var span = Math.max(max - min, 1e-9), raw = span / 4;
            var magnitude = Math.pow(10, Math.floor(Math.log10(raw)));
            var m = [1, 2, 2.5, 5, 10].filter(function (k) { return k * magnitude >= raw; })[0];
            var step = magnitude * (m === undefined ? 10 : m);
            return [Math.floor(min / step) * step, Math.ceil(max / step) * step, step];
        }
        function format(value, step) {
            var decimals = step < 1 && Math.abs(value - Math.round(value)) > 1e-9 ? 1 : 0;
            return nf(value, decimals).replace(/-/g, '−');
        }
        function wrap(s, width, lines) {
            var out = [''];
            String(s).trim().split(/\s+/u).forEach(function (word) {
                var last = out.length - 1;
                if (out[last] !== '' && Array.from(out[last] + ' ' + word).length > width) out.push(word);
                else out[last] = (out[last] + ' ' + word).trim();
            });
            return out.slice(0, lines);
        }
        function withoutTotal(items) {
            var sum = items.reduce(function (a, i) { return a + i.value; }, 0);
            return items.filter(function (i) { return items.length < 3 || i.value < 0.9 * (sum - i.value); });
        }
        function column(x, base, end, w, fill) {
            var h = Math.abs(base - end), r = Math.min(4, w / 2, h);
            x = r1(x); w = r1(w);
            var d = end <= base
                ? 'M' + x + ',' + base + 'V' + r1(end + r) + 'Q' + x + ',' + r1(end) + ' ' + r1(x + r) + ',' + r1(end) + 'H' + r1(x + w - r) + 'Q' + r1(x + w) + ',' + r1(end) + ' ' + r1(x + w) + ',' + r1(end + r) + 'V' + base + 'Z'
                : 'M' + x + ',' + base + 'V' + r1(end - r) + 'Q' + x + ',' + r1(end) + ' ' + r1(x + r) + ',' + r1(end) + 'H' + r1(x + w - r) + 'Q' + r1(x + w) + ',' + r1(end) + ' ' + r1(x + w) + ',' + r1(end - r) + 'V' + base + 'Z';
            return '<path d="' + d + '" fill="' + fill + '"/>';
        }
        function rounded(x, y, w, h) {
            var r = Math.min(4, w, h / 2);
            x = r1(x); y = r1(y); w = r1(w);
            return 'M' + x + ',' + y + 'H' + r1(x + w - r) + 'Q' + r1(x + w) + ',' + y + ' ' + r1(x + w) + ',' + r1(y + r) +
                'V' + r1(y + h - r) + 'Q' + r1(x + w) + ',' + r1(y + h) + ' ' + r1(x + w - r) + ',' + r1(y + h) + 'H' + x + 'Z';
        }
        function figure(title, height, svg, script) {
            title = e(script.t(title));
            return '<figure class="chart"><figcaption>' + title + '</figcaption>' +
                '<svg viewBox="0 0 ' + WIDTH + ' ' + height + '" role="img" aria-label="' + title + '" font-family="\'PT Sans\', Arial, sans-serif" font-size="10">' +
                svg.join('') + '</svg></figure>';
        }
        function columns(title, categories, series, script) {
            var count = categories.length, multi = series.length > 1;
            var left = 64, right = 8, top = multi ? 30 : 14, bottom = 44, height = 230;
            var plotW = WIDTH - left - right, plotH = height - top - bottom;
            var values = [];
            series.forEach(function (s) { s.values.forEach(function (v) { if (v !== null) values.push(v); }); });
            if (!values.length) return '';
            var sc = scale(Math.min(0, Math.min.apply(null, values)), Math.max(0, Math.max.apply(null, values)));
            var min = sc[0], max = sc[1], step = sc[2];
            var y = function (v) { return top + (max - v) / (max - min) * plotH; };
            var svg = [];
            for (var tick = min; tick <= max + step / 2; tick += step) {
                var ty = r1(y(tick));
                svg.push('<line x1="' + left + '" x2="' + (WIDTH - right) + '" y1="' + ty + '" y2="' + ty + '" stroke="' + (Math.abs(tick) < step / 2 ? AXIS : GRID) + '" stroke-width="1"/>');
                svg.push(text(left - 6, ty + 3.5, format(tick, step), 'end', MUTED));
            }
            var slot = plotW / Math.max(1, count);
            var bar = Math.min(24, (slot * 0.7 - (series.length - 1) * 2) / series.length);
            var group = series.length * bar + (series.length - 1) * 2;
            var years = categories.filter(function (c) { return /^\d{4}$/.test(String(c).trim()); });
            categories.forEach(function (category, i) {
                var x0 = left + slot * i + (slot - group) / 2;
                series.forEach(function (one, s) {
                    var value = one.values[i] === undefined ? null : one.values[i];
                    if (value === null) return;
                    var partial = !multi && years.length > 0 && !/^\d{4}$/.test(String(category).trim());
                    svg.push(column(x0 + s * (bar + 2), y(0), y(value), bar, partial ? PARTIAL : SERIES[s]));
                });
                wrap(script.t(category), 14, 3).forEach(function (line, l) {
                    svg.push(text(left + slot * (i + 0.5), height - bottom + 15 + l * 11, line, 'middle', MUTED));
                });
            });
            if (!multi) {
                for (var i = categories.length - 1; i >= 0; i--) {
                    var value = series[0].values[i] === undefined ? null : series[0].values[i];
                    if (value !== null) {
                        svg.push(text(left + slot * (i + 0.5), value >= 0 ? y(value) - 5 : y(value) + 13, format(value, 0.1), 'middle', INK, 700));
                        break;
                    }
                }
            } else {
                var x = left;
                series.forEach(function (one, s) {
                    var name = script.t(one.name);
                    svg.push('<rect x="' + x + '" y="6" width="10" height="10" rx="2" fill="' + SERIES[s] + '"/>');
                    svg.push(text(x + 14, 15, name, 'start', INK));
                    x += 34 + Array.from(name).length * 5;
                });
            }
            return figure(title, height, svg, script);
        }
        function bars(title, items, script) {
            var label = 178, right = 70, top = 6, row = 19, bar = 12;
            var height = top * 2 + items.length * row;
            var max = scale(0, Math.max.apply(null, items.map(function (i) { return i.value; })))[1];
            var plotW = WIDTH - label - right;
            var svg = ['<line x1="' + label + '" x2="' + label + '" y1="' + top + '" y2="' + (height - top) + '" stroke="' + AXIS + '" stroke-width="1"/>'];
            items.forEach(function (item, i) {
                var cy = top + row * (i + 0.5);
                var w = Math.max(1, item.value / max * plotW);
                svg.push(text(label - 8, cy + 3.5, script.t(item.label), 'end', INK));
                svg.push('<path d="' + rounded(label, cy - bar / 2, w, bar) + '" fill="' + SERIES[0] + '"/>');
                svg.push(text(label + w + 6, cy + 3.5, format(item.value, 0.1), 'start', MUTED));
            });
            return figure(title, height, svg, script);
        }
        function render(spec, tables, script) {
            var at = spec.indexOf('=');
            var names = (at < 0 ? spec : spec.slice(0, at)).trim(), title = at < 0 ? '' : spec.slice(at + 1).trim();
            names = names.split(';').map(function (n) { return n.trim(); }).filter(function (n) { return n !== ''; });
            if (!names.length || names.length > SERIES.length) return null;
            var wanted = names.map(key);
            var list = tables.slice().reverse();
            for (var ti = 0; ti < list.length; ti++) {
                var table = list[ti], head = table[0], rows = table.slice(1);
                var byLabel = {};
                rows.forEach(function (row) { byLabel[key(row[0] === undefined ? '' : row[0])] = row; });
                if (wanted.every(function (k) { return Object.prototype.hasOwnProperty.call(byLabel, k); })) {
                    var first = 1 + (isUnitColumn(rows) ? 1 : 0);
                    var unit = first === 2 ? String(byLabel[wanted[0]][1] === undefined ? '' : byLabel[wanted[0]][1]).trim() : '';
                    var series = wanted.map(function (k) {
                        var cells = byLabel[k].slice(first, head.length);
                        while (cells.length < head.length - first) cells.push('');
                        return { name: byLabel[k][0], values: cells.map(number) };
                    });
                    title = title || series.map(function (s) { return s.name; }).join(', ') + (unit !== '' ? ', ' + unit : '');
                    return columns(title, head.slice(first), series, script);
                }
                var col = head.map(key).indexOf(wanted[0]);
                if (wanted.length === 1 && col > 0) {
                    var items = [];
                    rows.forEach(function (row) {
                        var value = number(row[col] === undefined ? '' : row[col]);
                        if (value !== null) items.push({ label: row[0], value: value });
                    });
                    items = withoutTotal(items);
                    items = items.map(function (it, i) { return [it, i]; }).sort(function (a, b) { return b[0].value - a[0].value || a[1] - b[1]; }).map(function (p) { return p[0]; });
                    return !items.length ? null : bars(title || head[col], items, script);
                }
            }
            return null;
        }
        return { render: render, number: number };
    })();

    /* ------------------------------------------------------------------ */
    /* RealEstateReport: the rest of what the printed report needs          */
    /* ------------------------------------------------------------------ */

    R.FORM = {
        object: { 'function': 'text', ownership_form: 'text', rights: 'text', rights_basis: 'text', land_rights: 'text',
            encumbrances: 'text', ecology: 'text', development: 'text',
            land_category: 'text', geology: 'text', hydrogeology: 'text', topography: 'text',
            land_improvements: 'text', land_hbu: 'text' },
        inspection: { building_volume: 'number', completion: 'number', foundation: 'text', walls: 'text',
            roof_cover: 'text', roof_slab: 'text', floor_type: 'text', windows_doors: 'text',
            repair: 'text', architecture: 'text', landscaping: 'text', surroundings: 'text', convertibility: 'textarea' },
        approaches: { reason_comparative: 'textarea', reason_cost: 'textarea', reason_income: 'textarea', hbu_conclusion: 'textarea' },
        report: { script: 'select', report_date: 'date', letter_number: 'text', value_type: 'text',
            currency_text: 'text', use_period: 'text', report_format: 'text', intended_users: 'text',
            deadline: 'text', initial_info: 'textarea', special_assumptions: 'textarea', limiting_conditions: 'textarea',
            use_restrictions: 'textarea' }
    };

    R.PRESETS = {
        panel: { foundation: 'Temirbeton bloklar', walls: 'Temirbeton panellar', roof_slab: 'Temirbeton plitalar',
            roof_cover: 'Rulonli (ruberoid)', floor_type: 'Linoleum, laminat', windows_doors: 'Plastik derazalar, metall eshik',
            architecture: 'Oddiy', landscaping: 'Obodonlashtirilgan', surroundings: "Ko'p qavatli turar joy binolari" },
        brick: { foundation: 'Lentasimon temirbeton', walls: "Pishgan g'isht", roof_slab: 'Temirbeton plitalar',
            roof_cover: 'Rulonli', floor_type: 'Laminat, kafel', windows_doors: 'Plastik derazalar, metall eshik',
            architecture: 'Oddiy', landscaping: 'Obodonlashtirilgan', surroundings: "Ko'p qavatli turar joy binolari" },
        monolith: { foundation: 'Monolit temirbeton plita', walls: 'Monolit temirbeton karkas, gazoblok', roof_slab: 'Monolit temirbeton',
            roof_cover: 'Membranali', floor_type: 'Laminat, kafel', windows_doors: 'Alyumin-plastik derazalar, metall eshik',
            architecture: 'Evro', landscaping: 'Obodonlashtirilgan, avtoturargoh', surroundings: 'Yangi turar joy majmualari' },
        house: { foundation: 'Lentasimon beton', walls: "Pishgan g'isht", roof_slab: "Yog'och to'sinlar",
            roof_cover: 'Metallocherepitsa', floor_type: 'Beton, laminat', windows_doors: "Plastik derazalar, yog'och eshiklar",
            architecture: 'Oddiy', landscaping: 'Hovli obodonlashtirilgan', surroundings: 'Xususiy turar joy uylari' },
        office: { foundation: 'Temirbeton', walls: "G'isht, temirbeton karkas", roof_slab: 'Temirbeton plitalar',
            roof_cover: 'Rulonli', floor_type: 'Kafel, laminat', windows_doors: 'Alyumin-plastik vitrajlar',
            architecture: 'Xaytek', landscaping: 'Obodonlashtirilgan, avtoturargoh', surroundings: 'Turli maqsadli binolar' },
        warehouse: { foundation: 'Temirbeton ustunli', walls: 'Sendvich-panellar, metall karkas', roof_slab: 'Metall fermalar',
            roof_cover: 'Profnastil', floor_type: 'Beton', windows_doors: 'Metall darvozalar',
            architecture: 'Oddiy', landscaping: 'Asfaltlangan maydon', surroundings: 'Sanoat va ombor binolari' }
    };

    R.companyDocuments = function () { return FV.CompanyDocuments.all(); };

    /** Images attached to the object, each marked as a photo, a document or left out. */
    R.attachmentRoles = function (item, values) {
        var saved = values.attachments && typeof values.attachments === 'object' ? values.attachments : {};
        var images = FV.Obj.attachments(TABLE, item).filter(FV.Attachment.isImage).sort(function (a, b) { return a.id - b.id; });
        return images.map(function (file) {
            var kind = FV.Attachment.kind(file);
            var guess = kind === 'photo' ? 'photo' : ['passport', 'cadastral', 'technical_passport'].indexOf(kind) >= 0 ? 'document' : 'skip';
            var role = saved[file.id];
            return { file: file, role: ['photo', 'document', 'skip'].indexOf(role) >= 0 ? role : guess };
        });
    };

    function hasLocation(item) { return has(item.latitude) && has(item.longitude); }

    /** Owner, customer or pledgee details printed in the task table. */
    R.personLines = function (client) {
        if (!client) return [];
        var lines;
        if (FV.Client.isLegal(client)) {
            lines = [
                [null, client.company_name],
                ['Manzili', client.address],
                ['STIR', client.inn],
                ['Rahbari', client.director],
                ['H/r', client.bank_account ? client.bank_account + (client.bank_name ? ', ' + client.bank_name : '') + (client.bank_mfo ? ', MFO ' + client.bank_mfo : '') : null]
            ];
        } else {
            var passport = ((client.passport_series || '') + ' ' + (client.passport_number || '')).trim();
            lines = [
                [null, FV.Client.title(client)],
                ['Manzili', client.address],
                ['JShShIR', client.pinfl],
                ['Pasport', passport !== '' ? passport + (client.passport_issued_by ? ', ' + client.passport_issued_by : '') + (client.passport_issued_at ? ', ' + fmtDate(client.passport_issued_at) : '') : null]
            ];
        }
        return lines.filter(function (l) { return FV.filled(l[1]); });
    };

    function grid(item, f, analogs, result, usdRate, location, communications) {
        var same = function (value) { var o = {}; analogs.forEach(function (a) { o[a.id] = value; }); return o; };
        var of = function (fn) { var o = {}; analogs.forEach(function (a) { var v = fn(a); o[a.id] = String(v === null || v === undefined ? '—' : v); }); return o; };
        var date = function (d) { return d ? fmtDate(d) : '—'; };
        var subject = result.subject || C.subject(C.comparedArea(item), C.options(item).subject);
        var coef = function (c) { return c !== null && c !== undefined ? '; ' + nf(c, 2) : ''; };
        var wear = function (s) { var w = C.wear(s); return w !== null && w !== undefined ? ' (' + nf(w, 0, '.', ',') + ' %)' : ''; };
        var rate = function (r) { return r ? nf(r, 2) : '—'; };
        var adj = function (a) { return a.adjustments || {}; };
        var rows = [
            { title: 'Beriladigan mulkiy huquqlar', key: 'rights', subject: f.rights, analogs: same(f.rights) },
            { title: "Ijara shartnomasi bo'yicha yuklamalar", key: null, subject: "Ma'lumot mavjud emas", analogs: same("Ma'lumot mavjud emas") },
            { title: "Servitutlar va ijtimoiy qo'shimcha yuklamalar", key: null, subject: f.encumbrances, analogs: same('Mavjud emas') },
            { title: 'Yer uchastkasiga huquqlar', key: null, subject: f.land_rights, analogs: same(f.land_rights) },
            { title: 'Moliyalashtirish shartlari', key: 'financing', subject: "Oldindan to'lov", analogs: same("Oldindan to'lov") },
            { title: "Haq to'lash shakli", key: null, subject: "Naqd yoki pul ko'chirish", analogs: same("Naqd yoki pul ko'chirish") },
            { title: 'Sotuv shartlari', key: 'bargain', subject: 'Bitim narxi', analogs: of(function (a) { return Math.abs(FV.Analog.adjustment(a, 'bargain')) < 0.0001 ? 'Yakunlangan bitim' : 'Taklif narx'; }) },
            { title: 'Xariddan keyingi xarajatlar', key: null, subject: 'Mavjud emas', analogs: same('Mavjud emas') },
            { title: 'Bozor shartlari (sana, USD kursi)', key: 'market', subject: date(item.valuation_date) + ' · ' + rate(usdRate),
                analogs: of(function (a) { return date(a.listed_at || a.created_at) + (Number(a.usd_rate) ? ' · ' + rate(a.usd_rate) : ''); }) },
            { title: 'Joylashgan yeri', key: 'location', subject: location, analogs: of(function (a) { return a.location; }) },
            { title: 'Binoning katta-kichikligi (umumiy maydoni, m²; tuzatish koeffitsienti)', key: 'area',
                subject: nf(C.comparedArea(item) || 0, 2) + coef(subject.size_coef),
                analogs: of(function (a) { var r = result.rows[a.id]; return nf(a.area || 0, 2) + coef(r && r.data ? r.data.size_coef : null); }) },
            { title: 'Qurilish materiallari (devorlar)', key: 'material', subject: String(has(f.walls) ? f.walls : '—'), analogs: of(function (a) { return a.wall_material; }) },
            { title: 'Arxitekturaviy uslub', key: 'architecture', subject: f.architecture, analogs: same(f.architecture) },
            { title: "Bino holati (ta'mir)", key: 'condition', subject: String(has(f.repair) ? f.repair : '—') + wear(f.repair), analogs: of(function (a) { return (has(a.condition) ? a.condition : '—') + wear(a.condition); }) },
            { title: 'Funksional foydaliligi', key: 'function', subject: f['function'], analogs: same(f['function']) },
            { title: 'Yer uchastkasining hajmi (maydoni, m²; tuzatish koeffitsienti)', key: 'land',
                subject: (has(item.land_area) ? nf(item.land_area, 2) : '—') + coef(subject.land_coef),
                analogs: of(function (a) { return (adj(a).land_area !== undefined && adj(a).land_area !== null ? nf(adj(a).land_area, 2) : '—') + coef(adj(a).land_coef === undefined ? null : adj(a).land_coef); }) },
            { title: 'Qurilish tugallanganligi', key: 'completion', subject: f.completion + ' %', analogs: of(function (a) { return nf(adj(a).completion !== undefined && adj(a).completion !== null ? adj(a).completion : 100, 0) + ' %'; }) },
            { title: 'Obodonlashtirilganligi', key: null, subject: f.landscaping, analogs: same(f.landscaping) },
            { title: 'Qulayliklari (muhandislik kommunikatsiyalari)', key: 'amenities', subject: communications.length ? communications.join(', ') + ' (' + communications.length + ')' : '—',
                analogs: of(function (a) {
                    if (a.communications === null || a.communications === undefined) return "Ma'lumot mavjud emas";
                    var names = Object.keys(R.COMMUNICATIONS).filter(function (k) { return a.communications.indexOf(k) >= 0; }).map(function (k) { return R.COMMUNICATIONS[k]; });
                    return names.length ? names.join(', ') + ' (' + names.length + ')' : 'Mavjud emas';
                }) },
            { title: 'Uchastka ekologiyasi', key: null, subject: "Ma'lumot mavjud emas", analogs: same("Ma'lumot mavjud emas") },
            { title: "Daromadga ta'sir qiluvchi tavsiflar (foydalanish xarajatlari)", key: null, subject: "Ma'lumot mavjud emas", analogs: same("Ma'lumot mavjud emas") },
            { title: "Ijara bilan bog'liq elementlar: ijara shartnomasi shartlari va muddati, ijarani uzaytirish, ijarachilarning ishonchliligi, ijara narxidagi chegirmalar, boshqaruv sifati, sotuv narxining ijara stavkasi bilan bog'liqligi, subsidiya va imtiyozlar", key: null, subject: "Ma'lumot mavjud emas", analogs: same("Ma'lumot mavjud emas") },
            { title: 'Eng samarali foydalanishga muvofiqligi', key: null, subject: 'Joriy foydalanish samarali', analogs: same('Joriy foydalanish samarali') },
            { title: "Ko'chmas mulk hisoblanmaydigan komponentlar", key: null, subject: 'Mavjud emas', analogs: same('Mavjud emas') }
        ];
        var hasOther = Object.keys(result.rows).some(function (id) { var st = result.rows[id].steps.other; return Math.abs(st ? st.percent : 0) >= 0.005; });
        if (hasOther) rows.push({ title: 'Boshqa farqlar', key: 'other', subject: '—', analogs: of(function (a) { return a.note; }) });
        return rows;
    }

    function trimDecimals(v) { return nf(v, 2, ',', '').replace(/0+$/, '').replace(/,$/, ''); }

    function commentary(analogs, result, f) {
        if (!analogs.length) return [];
        var no = {};
        analogs.forEach(function (a, i) { no[a.id] = i + 1; });
        var list = function (k) {
            return analogs.map(function (a) { var st = result.rows[a.id].steps[k]; return '№' + no[a.id] + ' — ' + nf(st.percent, 2) + ' % (' + nf(st.value, 0) + " so'm/m²)"; }).join('; ');
        };
        var applied = function (k) { return analogs.some(function (a) { var st = result.rows[a.id].steps[k]; return Math.abs(st ? st.percent : 0) >= 0.005; }); };
        var index = has(f.market_index) && FV.isNumeric(f.market_index) ? trimDecimals(f.market_index) : null;
        var texts = [
            ['rights', 'Beriladigan mulkiy huquqlar', "Baholash obyekti va analoglar bo'yicha beriladigan huquqlar bir xil (" + f.rights + ") bo'lganligi sababli tuzatish kiritilmadi.", 'Beriladigan mulkiy huquqlardagi farq uchun tuzatish kiritildi: '],
            ['financing', 'Moliyalashtirish shartlari', "Barcha analoglar bo'yicha to'lov oldindan, bozor shartlarida amalga oshirilishi nazarda tutilganligi sababli tuzatish kiritilmadi.", 'Moliyalashtirish shartlaridagi farq uchun tuzatish kiritildi: '],
            ['bargain', 'Sotuv shartlari', "Analoglar narxi taklif narxi bo'lganligi sababli sotuvchi va xaridor o'rtasidagi savdolashuvni hisobga olgan holda tuzatish kiritilmadi.", "Analoglar narxi taklif narxi bo'lib, bitim narxiga o'tish uchun savdolashuvga tuzatish kiritildi: "],
            ['market', 'Bozor shartlari', "Analoglar taklif sanasi va baholash sanasidagi valyuta kurslari bir xil bo'lganligi sababli tuzatish kiritilmadi.", index !== null
                ? "Taklif sanasidan baholash sanasigacha narxlarning o'zgarishi oyiga " + index + " % narx indeksi bo'yicha ((1 + indeks)^oylar soni), dollardagi takliflar uchun esa valyuta kurslari (O'zbekiston Respublikasi Markaziy banki) farqi ham hisobga olinib tuzatish kiritildi: "
                : "Taklif sanasi va baholash sanasidagi valyuta kurslari (O'zbekiston Respublikasi Markaziy banki) farqi hisobga olinib tuzatish kiritildi: "],
            ['location', 'Joylashgan yeri', "Analoglar baholash obyekti bilan bir hududda, o'xshash joylashuvda bo'lganligi sababli tuzatish kiritilmadi.", "Joylashuvdagi farqlar (manzil nufuzi, markaziy yo'lga yaqinligi, tuman markazigacha masofa) hisobga olinib tuzatish kiritildi: "],
            ['area', 'Binoning katta-kichikligi', "Analoglar va baholash obyektining katta-kichiklik koeffitsientlari bir xil bo'lganligi sababli tuzatish kiritilmadi.", "Umumiy maydoni bo'yicha katta-kichiklik koeffitsientlari farqi (obyekt koeffitsienti − analog koeffitsienti) bo'yicha tuzatish kiritildi: "],
            ['material', 'Qurilish materiallari', "Analoglar devor materiali baholash obyektiniki bilan o'xshash bo'lganligi sababli tuzatish kiritilmadi.", 'Devor materialidagi farq uchun tuzatish kiritildi: '],
            ['architecture', 'Arxitekturaviy uslub', "Analoglar va baholash obyektining arxitekturaviy uslubi o'xshash bo'lganligi sababli tuzatish kiritilmadi.", 'Arxitekturaviy uslubdagi farq uchun tuzatish kiritildi: '],
            ['condition', "Bino holati (ta'mir)", "Analoglar ta'mir holati baholash obyektiniki bilan o'xshash bo'lganligi sababli tuzatish kiritilmadi.", "Ta'mir holatidagi farq eskirish darajalari asosida hisobga olindi (1 − (obyekt eskirishi − analog eskirishi)): "],
            ['function', 'Funksional foydaliligi', "Analoglar va baholash obyektining funksional foydaliligi bir xil bo'lganligi sababli tuzatish kiritilmadi.", 'Funksional foydalilikdagi farq uchun tuzatish kiritildi: '],
            ['land', 'Yer uchastkasining hajmi', "Yer uchastkalarining katta-kichiklik koeffitsientlari bir xil bo'lganligi sababli tuzatish kiritilmadi.", "Yer uchastkasi maydonining katta-kichiklik koeffitsientlari farqi bo'yicha 1 m² yer narxiga tuzatish kiritildi; yer uchastkasi baholash obyektinikidan katta bo'lgan analoglarning 1 m² narxidan tuzatilgan 1 m² yer narxi chegirildi: "],
            ['completion', 'Qurilish tugallanganligi', "Analoglar va baholash obyektining qurilish tugallanganligi bir xil bo'lganligi sababli tuzatish kiritilmadi.", 'Qurilish tugallanganligidagi farq uchun tuzatish kiritildi: '],
            ['amenities', 'Qulayliklari', "Analoglar va baholash obyektida muhandislik kommunikatsiyalari bir xil bo'lganligi sababli tuzatish kiritilmadi.", 'Muhandislik kommunikatsiyalari soni bo‘yicha farq uchun (har bir kommunikatsiya — ' + trimDecimals(1.0) + ' %) tuzatish kiritildi: '],
            ['other', 'Boshqa farqlar', '', 'Boshqa farqlar uchun tuzatish kiritildi: ']
        ];
        var out = [];
        texts.forEach(function (x) {
            if (applied(x[0])) out.push({ title: x[1], text: x[3] + list(x[0]) + '.' });
            else if (x[2] !== '') out.push({ title: x[1], text: x[2] });
        });
        var counts = analogs.map(function (a) { return '№' + no[a.id] + ' — ' + result.rows[a.id].count; }).join('; ');
        var weights = analogs.map(function (a) { return '№' + no[a.id] + ' — ' + nf(result.rows[a.id].weight * 100, 2) + ' %'; }).join('; ');
        out.push({ title: 'Vaznlar', text: result.weighting === 'count'
            ? 'Kiritilgan tuzatishlar soni (joylashuv har doim hisobga olinadi): ' + counts + ". Vaznlar tuzatishlar soniga teskari proporsional aniqlandi — kamroq tuzatish kiritilgan analog baholash obyektiga ko'proq o'xshash: " + weights + '.'
            : result.weighting === 'count10'
                ? 'Kiritilgan tuzatishlar soni (joylashuv har doim hisobga olinadi): ' + counts + ". Vaznlar tuzatishlar soniga teskari proporsional aniqlanib, butun o'n foizlarga yaxlitlandi (yig'indisi 100 %) — kamroq tuzatish kiritilgan analog baholash obyektiga ko'proq o'xshash: " + weights + '.'
                : "Vaznlar kiritilgan tuzatishlarning umumiy miqdoriga (mutlaq qiymatlar yig'indisiga) teskari proporsional aniqlandi — kichikroq tuzatish kiritilgan analog baholash obyektiga ko'proq o'xshash: " + weights + '.' });
        if (result.variation !== null) {
            out.push({ title: 'Natijalarning bir xilligi', text: 'Tuzatishlardan keyingi 1 m² narxlarining variatsiya koeffitsiyenti ' + nf(result.variation, 1) + ' % ni tashkil etdi' +
                (result.variation <= 33 ? " (33 % dan kam) — analoglar to'plami bir xil va natija ishonchli." : " (33 % dan ko'p) — analoglar o'rtasida sezilarli farq mavjud.") });
        }
        return out;
    }

    function market(usable, usdRate) {
        if (!usable.length) return null;
        var prices = usable.map(FV.Analog.pricePerSquareMeter).sort(function (a, b) { return a - b; });
        var n = prices.length, mid = Math.floor(n / 2);
        var median = n % 2 ? prices[mid] : (prices[mid - 1] + prices[mid]) / 2;
        return {
            count: n, min: prices[0], max: prices[n - 1], median: median, usd: usdRate,
            bars: usable.map(function (a, i) { return { label: '№' + (i + 1), value: FV.Analog.pricePerSquareMeter(a), included: !!a.included }; })
        };
    }

    function regionName(table, id, cyr) {
        var r = id ? DB.find(table, id) : null;
        if (!r) return null;
        return (cyr ? r.name_oz : r.name_uz) || r.name_uz || null;
    }

    /** RealEstateReport::build(): everything the printed report shows. */
    R.build = function (item, script) {
        var f = R.values(item);
        var s = FV.ReportScript.make(script || f.script);
        var cyr = s.isCyrillic();
        var owner = FV.Obj.owner(TABLE, item);
        var customer = FV.Obj.withRole(TABLE, item, 'customer') || owner;
        var location = [regionName('regions', item.region_id, cyr), regionName('districts', item.district_id, cyr), item.address].filter(function (x) { return FV.filled(x); }).join(', ');
        var valuationDate = item.valuation_date ? FV.date.parse(item.valuation_date) : FV.date.clock();
        var rates = {};
        ['USD', 'EUR', 'RUB'].forEach(function (code) { rates[code] = FV.Currency.rateOn(code, valuationDate); });

        var options = C.options(item);
        options.usd_rate = rates.USD;
        options.weighting = f.weighting;
        options.index = has(f.market_index) && FV.isNumeric(f.market_index) ? Number(f.market_index) : null;
        options.valuation_date = valuationDate;
        var all = FV.Obj.analogs(TABLE, item);
        var analogs = all.filter(function (a) { return a.included && FV.Analog.isUsable(a); });
        var comparative = C.calculate(C.comparedArea(item), analogs, options);
        var usable = all.filter(FV.Analog.isUsable);

        var applied = FV.Obj.approachList(item);
        var rec = R.reconciliation(item, f.scores);
        var final = has(item.market_value) ? Number(item.market_value) : (rec.reconciled > 0 ? phpRound(rec.reconciled, -3) : null);

        var features = Array.isArray(item.features) ? item.features : [];
        var communications = Object.keys(R.COMMUNICATIONS).filter(function (k) { return features.indexOf(k) >= 0; }).map(function (k) { return R.COMMUNICATIONS[k]; });
        var attachments = R.attachmentRoles(item, f);
        var report = item.report && typeof item.report === 'object' ? item.report : {};
        var ownerTitle = owner ? FV.Client.title(owner) : null;
        var title = [['t', (location || '—') + ' manzilida joylashgan ']]
            .concat(owner ? [['raw', ownerTitle], ['t', R.dative(ownerTitle) + ' qarashli ']] : [])
            .concat([['t', (item.kind === 'residential' ? 'turar joy' : 'noturar joy') + 'ni ' + (R.PURPOSES[item.purpose] ? R.PURPOSES[item.purpose] + ' ' : '') + "bozor qiymatini aniqlash to'g'risida"]]);

        return {
            s: s, f: f, item: item, owner: owner, customer: customer, company: R.company(),
            appraiser: item.appraiser_id ? DB.find('users', item.appraiser_id, true) : null,
            location: location, title: title, purposePhrase: R.PURPOSES[item.purpose] || '',
            valuationDate: valuationDate, reportDate: FV.date.parse(f.report_date), rates: rates,
            analogs: analogs, usableAnalogs: usable, comparative: comparative,
            grid: grid(item, f, analogs, comparative, rates.USD, location, communications),
            commentary: commentary(analogs, comparative, f),
            market: market(usable, rates.USD),
            applied: applied, scores: rec.scores, weights: rec.weights, reconciled: rec.reconciled, final: final,
            finalWords: final !== null ? FV.NumberToWords.uz(Math.round(final)) : null,
            communications: communications, act: Act.build(f),
            costApproach: report.cost !== undefined && report.cost !== null ? FV.CostApproach.calculate(report.cost, valuationDate.getFullYear()) : null,
            incomeApproach: report.income !== undefined && report.income !== null ? FV.IncomeApproach.calculate(report.income) : null,
            photos: attachments.filter(function (x) { return x.role === 'photo'; }).map(function (x) { return x.file; }),
            documents: attachments.filter(function (x) { return x.role === 'document'; }).map(function (x) { return x.file; }),
            companyDocuments: f.company_documents ? R.companyDocuments() : []
        };
    };

    /* ------------------------------------------------------------------ */
    /* admin/report/real-estate.blade.php                                  */
    /* ------------------------------------------------------------------ */

    var APPROACHES = FV.Enum.ValuationApproach.cases;
    var SHORT = { cost: 'Kxar', income: 'Kdar', comparative: 'Kqiy' };
    var NAMES = { cost: 'Xarajat yondashuvi', income: 'Daromad yondashuvi', comparative: 'Qiyosiy yondashuv' };
    var SECTIONS = [
        ['s1', 'I', 'Umumlashtiruvchi qism (ilova xat)'],
        ['s2', 'II', "Asosiy atamalar, ta'riflar va standart tamoyillari"],
        ['s3', 'III', 'Baholashga oid vazifa, asosiy faktlar va xulosalar'],
        ['s4', 'IV', 'Mamlakat va mintaqadagi umumiy iqtisodiy vaziyat, bozor tahlili'],
        ['s5', 'V', 'Baholash obyektining tavsifi'],
        ['s6', 'VI', 'Eng samarali foydalanish tahlili'],
        ['s7', 'VII', "Baholash yondashuvlari va usullarining tanlanishi va qo'llanilishi"],
        ['s8', 'VIII', 'Natijalarni muvofiqlashtirish va yakuniy qiymat'],
        ['s9', 'IX', "Baholash to'g'risidagi hisobotning sifati to'g'risida bayonot"],
        ['s10', 'X', 'Ilovalar']
    ];

    function reportHtml(d, toolbar, qr) {
        var s = d.s, f = d.f, item = d.item, c = d.company, appraiser = d.appraiser, owner = d.owner, customer = d.customer;
        var T = function (x) { return e(s.t(x)); };
        var tr = function (x) { return s.t(x); };
        var num = function (v, dec) { return v === null || v === undefined ? '—' : nf(v, dec === undefined ? 2 : dec); };
        var sum = function (v) { return v === null || v === undefined ? '—' : nf(v, 0) + ' ' + tr("so'm"); };
        var date = function (v) { return v ? fmtDate(v) + ' ' + tr('yil') : '—'; };
        var pct = function (v) { return (v > 0 ? '+' : '') + nf(v, 2) + ' %'; };
        var phrase = function (parts) { return parts.map(function (p) { return p[0] === 't' ? tr(p[1]) : p[1]; }).join(''); };
        var text = function (k) { return FV.ReportText.html(FV.ReportText.get(k), s); };
        var cssText = function (v) { return String(v === null || v === undefined ? '' : v).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, ' ').replace(/[<>]/g, ''); };
        var value = function (a) { var v = item['value_' + a]; return v === null || v === undefined || v === '' ? null : Number(v); };
        var title = function (cl) { return cl ? FV.Client.title(cl) : null; };
        var v = function (x) { return e(s.v(x)); };

        var reportNo = item.report_number || '—';
        var companyName = c.legal_name || c.name;
        var comparativeApplied = d.applied.indexOf('comparative') >= 0;
        var hasGrid = comparativeApplied && d.analogs.length > 0;
        var requisites = [
            c.address, c.phone ? tr('Tel') + ': ' + c.phone : null, c.email ? 'E-mail: ' + c.email : null,
            c.bank_account ? tr('H/r') + ': ' + c.bank_account : null, c.bank_name, c.bank_mfo ? tr('MFO') + ': ' + c.bank_mfo : null,
            c.inn ? tr('STIR') + ': ' + c.inn : null, c.oked ? tr('XXTUT') + ': ' + c.oked : null
        ].filter(function (x) { return FV.filled(x); }).join(', ');
        var appraiserLine = appraiser ? [appraiser.name, appraiser.certificate_number ? tr('malaka sertifikati') + ' № ' + appraiser.certificate_number : null,
            appraiser.certificate_date ? fmtDate(appraiser.certificate_date) : null, appraiser.certificate_issuer ? tr(appraiser.certificate_issuer) : null].filter(function (x) { return FV.filled(x); }).join(', ') : '—';
        var numberOf = {};
        d.analogs.forEach(function (a, i) { numberOf[a.id] = i + 1; });
        var chunks = [];
        for (var ci = 0; ci < d.analogs.length; ci += 4) chunks.push(d.analogs.slice(ci, ci + 4));
        var area = C.comparedArea(item);
        var purpose = item.purpose ? T(FV.Obj.purposeLabel(item)) : '—';
        var verify = FV.verifyUrl(item);
        var person = function (client) {
            var lines = R.personLines(client);
            if (!lines.length) return '—';
            return lines.map(function (l) { return (l[0] ? T(l[0]) + ': ' : '') + (l[0] === 'Manzili' ? T(l[1]) : e(l[1])); }).join('<br>\n');
        };
        var signatures = function (director, appraiserSign, ownerSign) {
            var h = '<div class="signs">\n';
            if (director) h += '        <div class="sign">\n            <span class="role">' + T('Direktor') + '</span>\n            <span class="line"></span>\n            <small>' + v(c.director) + '</small>\n        </div>\n';
            if (appraiserSign) h += '        <div class="sign">\n            <span class="role">' + T('Baholovchi') + '</span>\n            <span class="line"></span>\n            <small>' + v(appraiser ? appraiser.name : null) +
                (appraiser && appraiser.certificate_number ? ' · ' + T('malaka sertifikati') + ' № ' + e(appraiser.certificate_number) : '') + '</small>\n        </div>\n';
            if (ownerSign) h += '        <div class="sign">\n            <span class="role">' + T('Mulk egasi') + '</span>\n            <span class="line"></span>\n            <small>' + e(title(ownerSign)) + '</small>\n        </div>\n';
            return h + '</div>\n<p class="stamp">' + T("M.O'. (muhr o'rni)") + '</p>\n';
        };
        var words = d.finalWords ? ucfirst(d.finalWords) + ' so‘m' : null;
        var valueOf = function (pattern) { return tr(pattern).replace(':type', tr(f.value_type).toLowerCase()); };
        var reportDate = FV.date.format(d.reportDate, 'd.m.Y');
        var valuationDate = FV.date.format(d.valuationDate, 'd.m.Y');
        var inspection = item.inspection_date ? fmtDate(item.inspection_date) : null;
        var photoSrc = function (file) { return ' data-attachment="' + file.id + '"'; };

        var h = '<!DOCTYPE html>\n<html lang="' + (s.isCyrillic() ? 'uz-Cyrl' : 'uz-Latn') + '" data-preparing="' + e(toolbar.preparing || '') + '">\n<head>\n' +
            '    <meta charset="utf-8">\n    <meta name="viewport" content="width=device-width, initial-scale=1">\n    <meta name="robots" content="noindex, nofollow">\n' +
            '    <title>' + T('Baholash hisoboti') + ' № ' + e(reportNo) + ' — ' + e(item.name) + '</title>\n' +
            '    <link rel="stylesheet" href="css/document-fonts.css">\n    <link rel="stylesheet" href="css/report.css">\n' +
            '    <style>\n        @page {\n            @top-left { content: "' + cssText(companyName) + '"; }\n            @top-right { content: "' + cssText(tr('Baholash hisoboti') + ' № ' + reportNo + ' · ' + reportDate) + '"; }\n        }\n    </style>\n' +
            '    <script src="js/report.js"></script>\n    <script src="js/vendor/qrcode.js"></script>\n    <script src="js/vendor/paged.polyfill.min.js"></script>\n' +
            '</head>\n<body data-toolbar=\'' + FV.bladeJson(toolbar || []) + '\'>\n\n';

        /* Cover */
        var coverPhoto = d.photos[0] || null;
        var perM2 = d.final !== null && area ? d.final / area : null;
        var usdValue = d.final !== null && (d.rates.USD || 0) > 0 ? d.final / d.rates.USD : null;
        var mark = String(c.name || '').replace(/[^\p{L}\s]/gu, ' ').trim().split(/\s+/u).filter(function (w) { return w !== ''; }).slice(0, 2)
            .map(function (w) { return Array.from(w)[0].toUpperCase(); }).join('');
        var contacts = [c.phone ? tr('Tel') + '.: ' + c.phone : null, c.inn ? tr('STIR') + ' ' + c.inn : null].filter(Boolean).join(' · ');
        h += '<section class="cover">\n    <header class="cover-head">\n        <div class="cover-brand">\n' +
            '            <svg viewBox="0 0 52 52" aria-hidden="true"><rect width="52" height="52" fill="#1b3a5c"/><text x="26" y="34" text-anchor="middle" font-family="PT Serif, Georgia, serif" font-size="21" font-weight="700" fill="#fff">' + e(mark) + '</text></svg>\n' +
            '            <div><b>' + e(companyName) + '</b><small>' + T('Mol-mulkni baholash xizmatlari') + '</small></div>\n        </div>\n' +
            '        <div class="cover-req">\n            ' + (c.address ? T(c.address) + '<br>' : '') + '\n            ' + e(contacts) + '\n        </div>\n    </header>\n\n' +
            '    <div class="cover-title">\n        <span class="cover-kicker">' + e(tr('Baholash hisoboti').toUpperCase()) + '</span>\n        <h1>' + T(item.name) + '</h1>\n' +
            '        <p class="cover-sub">' + e(phrase(d.title)) + '</p>\n        <div class="cover-meta">\n            <span>№ <b>' + e(reportNo) + '</b></span>\n' +
            '            <span>' + T('Hisobot sanasi') + ': <b>' + reportDate + '</b></span>\n            <span>' + T('Baholash sanasi') + ': <b>' + valuationDate + '</b></span>\n        </div>\n    </div>\n\n';
        if (coverPhoto) h += '    <figure class="cover-photo"><img' + photoSrc(coverPhoto) + ' alt=""></figure>\n';
        h += '\n    <table class="cover-facts">\n' +
            '        <tr><td>' + T('Manzil') + '</td><td>' + T(d.location) + '</td></tr>\n' +
            '        <tr><td>' + T('Kadastr raqami') + '</td><td>' + v(item.cadastral_number) + '</td></tr>\n' +
            '        <tr><td>' + T('Umumiy maydoni') + '</td><td>' + num(item.total_area) + ' m²</td></tr>\n' +
            '        <tr><td>' + T('Buyurtmachi') + '</td><td>' + v(title(customer)) + '</td></tr>\n' +
            '        <tr><td>' + T('Baholash maqsadi') + '</td><td>' + purpose + '</td></tr>\n' +
            '        <tr><td>' + T('Qiymat turi') + '</td><td>' + T(f.value_type) + '</td></tr>\n    </table>\n\n';
        if (!coverPhoto) h += '    <div class="cover-spacer"></div>\n';
        h += '\n    <div class="cover-value">\n        <div class="box">\n            <span>' + e(valueOf('Baholash obyektining :type')) + '</span>\n            <strong>' + e(sum(d.final)) + '</strong>\n' +
            (words ? '            <em>' + T(words) + '</em>\n' : '') + '        </div>\n';
        if (qr) h += '            <div class="cover-qr">\n                <div class="qr" data-qr="' + e(verify) + '"></div>\n                <span>' + T('Tekshirish kodi') + '<b>' + e(item.verify_code) + '</b></span>\n            </div>\n';
        h += '    </div>\n\n    <footer class="cover-foot">\n        <span>' + T(c.report_city || 'Toshkent') + ' · ' + FV.date.format(d.reportDate, 'Y') + '</span>\n';
        if (appraiser) h += '            <span>' + T('Baholovchi') + ': ' + e(appraiser.name) + (appraiser.certificate_number ? ', ' + T('malaka sertifikati') + ' № ' + e(appraiser.certificate_number) : '') + '</span>\n';
        h += '    </footer>\n</section>\n\n';

        /* Summary */
        h += '<h2 class="section" id="summary">' + T('Asosiy xulosalar') + '</h2>\n';
        if (qr) h += '    <div class="qr-run"><div class="qr-foot">\n        <div class="qr" data-qr="' + e(verify) + '"></div>\n        <span>' + T('Tekshirish kodi') + '<b>' + e(item.verify_code) + '</b>' + e(verify.replace(/^https?:\/\/([^/]+).*$/, '$1')) + '</span>\n    </div></div>\n';
        h += '<p class="summary-lead">' + T("Baholash obyekti ko'zdan kechirildi, hujjatlari o'rganildi va baholash milliy standartlariga muvofiq qiymati aniqlandi. To'liq asoslash hisobotning keyingi bo'limlarida keltirilgan.") + '</p>\n' +
            '<div class="summary-value">\n    <span>' + valuationDate + ' ' + e(valueOf('holatiga :type')) + '</span>\n    <strong>' + e(sum(d.final)) + '</strong>\n' +
            (words ? '    <em>' + T(words) + '</em>\n' : '') +
            '    <dl>\n        <div><dt>' + T('1 m² uchun') + ':</dt><dd>' + e(sum(perM2)) + '</dd></div>\n' +
            (usdValue ? '        <div><dt>' + T('AQSh dollarida') + ':</dt><dd>≈ ' + num(usdValue, 0) + ' $</dd></div>\n' : '') +
            '        <div><dt>' + T('USD kursi') + ':</dt><dd>' + num(d.rates.USD) + '</dd></div>\n    </dl>\n</div>\n';
        var contract = item.contract_number ? date(item.contract_date) + ' ' + T('dagi') + ' № ' + e(item.contract_number) + ' ' + T('sonli shartnoma') : ' — ';
        h += '<h3 class="sub">' + T("Baholash to'g'risidagi asosiy ma'lumotlar") + '</h3>\n<table class="facts">\n' +
            '    <tr><td>' + T('Baholash obyekti') + '</td><td>' + T(item.name) + '</td></tr>\n' +
            '    <tr><td>' + T('Manzili') + '</td><td>' + T(d.location) + '</td></tr>\n' +
            '    <tr><td>' + T('Kadastr raqami') + '</td><td>' + v(item.cadastral_number) + '</td></tr>\n' +
            '    <tr><td>' + T('Maydoni / qavati') + '</td><td>' + num(item.total_area) + ' m²' + (item.floor ? ' · ' + e(item.floor) + '/' + e(item.floors_total || '—') + ' ' + T('qavat') : '') + '</td></tr>\n' +
            '    <tr><td>' + T('Baholanayotgan huquq') + '</td><td>' + T(f.rights) + '</td></tr>\n' +
            '    <tr><td>' + T('Mulk egasi / buyurtmachi') + '</td><td>' + v(title(owner)) + ' / ' + v(title(customer)) + '</td></tr>\n' +
            '    <tr><td>' + T('Baholash maqsadi') + '</td><td>' + purpose + '</td></tr>\n' +
            '    <tr><td>' + T('Qiymat turi') + '</td><td>' + T(f.value_type) + '</td></tr>\n' +
            '    <tr><td>' + T("Baholash sanasi / ko'zdan kechirish") + '</td><td>' + valuationDate + ' / ' + (inspection || '—') + '</td></tr>\n' +
            '    <tr><td>' + T('Baholash uchun asos') + '</td><td>' + contract + '</td></tr>\n' +
            '    <tr><td>' + T('Natijadan foydalanish muddati') + '</td><td>' + T(f.use_period) + '</td></tr>\n</table>\n\n';
        h += '<h3 class="sub">' + T('Yondashuvlar natijalari') + '</h3>\n<table class="grid">\n    <thead><tr><th>' + T('Yondashuv') + '</th><th class="num">' + T("Qiymat, so'm") + '</th><th class="num">' + T('Vazni') + '</th></tr></thead>\n    <tbody>\n';
        APPROACHES.forEach(function (a) {
            var val = value(a);
            if (d.applied.indexOf(a) >= 0 && val !== null) h += '                <tr><td>' + T(NAMES[a]) + '</td><td class="num">' + num(val, 0) + '</td><td class="num">' + num(d.weights[a] * 100, 0) + ' %</td></tr>\n';
            else h += '                <tr class="off"><td>' + T(NAMES[a]) + '</td><td class="num" colspan="2">' + T("qo'llanilmadi") + '</td></tr>\n';
        });
        h += '        <tr class="total"><td>' + e(valueOf('Yakuniy :type (yaxlitlangan)')) + '</td><td class="num">' + num(d.final, 0) + '</td><td class="num">100 %</td></tr>\n    </tbody>\n</table>\n\n';

        /* Contents */
        h += '<h2 class="section" id="toc">' + T('Mundarija') + '</h2>\n<ul class="toc">\n    <li><a href="#summary"><span class="no"></span><span>' + T('Asosiy xulosalar') + '</span></a></li>\n';
        SECTIONS.forEach(function (sec) {
            h += '        <li><a href="#' + sec[0] + '"><span class="no">' + sec[1] + '</span><span>' + T(sec[2]) + '</span></a></li>\n';
            if (sec[0] === 's7' && hasGrid) h += '            <li class="sub"><a href="#s7-grid"><span class="no">7.3</span><span>' + T('Qiyosiy yondashuv yordamida qiymatni hisoblash') + '</span></a></li>\n';
        });
        h += '</ul>\n\n';

        /* I */
        h += '<h2 class="section" id="s1"><span class="sec-no">I</span>' + T('Umumlashtiruvchi qism (ilova xat)') + '</h2>\n' +
            '<div class="letterhead">\n    <div class="side">' + e(c.legal_name || c.name) + '</div>\n    <div class="logo">' + FV.logoMark(96) + '</div>\n    <div class="side">' + e(c.legal_name_ru || c.name) + '</div>\n</div>\n' +
            (requisites ? '<div class="requisites">' + T(requisites) + '</div>\n' : '') +
            '<div class="letter-head">\n    <div><b>№ ' + v(f.letter_number) + '</b><br>' + e(date(d.reportDate)) + '</div>\n';
        if (customer) h += '        <div class="to">' + T('Buyurtmachi') + ': <b>' + e(title(customer)) + '</b>' + (customer.address ? '<br>' + T('Manzili') + ': ' + T(customer.address) : '') + '</div>\n';
        h += '</div>\n<p>\n    ' + (owner ? e(title(owner) + tr(R.dative(title(owner)) + ' tegishli')) : '') + '\n    ' + T(d.location + ' manzilida joylashgan') + '\n    ' +
            (item.cadastral_number ? e(item.cadastral_number) + ' ' + T('raqamli kadastr asosida') : '') + '\n    «' + T(item.name) + '» (' + T('keyingi o‘rinlarda — «baholash obyekti»)ni baholash quyidagi shartlarda amalga oshirildi:') + '\n</p>\n<ul>\n';
        if (item.contract_number) h += '    <li><b>' + T('baholash uchun asos') + ':</b> ' + e(date(item.contract_date)) + ' ' + T('dagi') + ' №' + e(item.contract_number) + ' ' + T('sonli shartnoma') + ';</li>\n';
        if (item.purpose) h += '    <li><b>' + T('baholash maqsadi') + ':</b> ' + purpose + ';</li>\n';
        h += '    <li><b>' + T('baholash sanasi') + ':</b> ' + e(date(d.valuationDate)) + ' ' + T('holatiga') + ';</li>\n' +
            '    <li><b>' + T('baholanayotgan qiymat turi') + ':</b> ' + T(f.value_type) + ';</li>\n' +
            '    <li><b>' + T("qo'llanilgan yondashuvlar") + ':</b> ' + (d.applied.length ? e(d.applied.map(function (a) { return tr(NAMES[a]); }).join(', ')) : '—') + '.</li>\n</ul>\n' +
            '<h3>' + T('Eng muhim farazlar va cheklovchi shartlar') + '</h3>\n' + text('assumptions') + '\n' +
            '<p>' + T("Taqdim qilingan ma'lumotlarga asosan olib borilgan hisob-kitob natijalariga ko'ra baholash obyektining tavsiya etilayotgan qiymati yaxlitlanganda quyidagicha:") + '</p>\n' +
            '<div class="value-box">\n    <strong>' + e(sum(d.final)) + '</strong>\n' + (d.finalWords ? '    <span>(' + T(words) + ')</span>\n' : '') + '</div>\n' +
            '<p><i>' + T("Baholovchilar tomonidan aniqlangan qiymat O'zbekiston Respublikasining «Baholash faoliyati to'g'risida»gi Qonunining 18-moddasiga asosan tavsiya xususiyatiga ega bo'lib, mulkni tasarruf etuvchi uning qiymatini o'z manfaatlaridan kelib chiqqan holda belgilaydi. Ushbu ilova xat baholash hisobotisiz haqiqiy emas.") + '</i></p>\n' +
            '<p>' + T("Baholash hisobotida biz tomonimizdan aniqlangan baholash qiymatlari yoki yuritilgan fikrlar to'g'risida savollar tug'ilsa, bizga murojaat etishingizni so'raymiz.") + '</p>\n' +
            signatures(true, false, null) + '\n';

        /* II */
        h += '<h2 class="section" id="s2"><span class="sec-no">II</span>' + T("Asosiy atamalar, ta'riflar va standart tamoyillari") + '</h2>\n' + text('terms') + '\n\n';

        /* III */
        var useful = item.useful_area && Number(item.useful_area) ? ', ' + T('foydali maydoni') + ' ' + num(item.useful_area) + ' ' + T('kv. m') : '';
        h += '<h2 class="section" id="s3"><span class="sec-no">III</span>' + T('Baholashga oid vazifa, asosiy faktlar va xulosalar') + '</h2>\n<table class="facts">\n' +
            '    <tr><td>' + T('Baholanayotgan aktivning nomi va tavsifi') + '</td><td>' + T(item.name) + '. ' + T('Umumiy maydoni') + ' ' + num(item.total_area) + ' ' + T('kv. m') + useful + '.</td></tr>\n' +
            '    <tr><td>' + T("Baholash obyektiga bo'lgan huquqlar") + '</td><td>' + T(f.rights) + '</td></tr>\n' +
            '    <tr><td>' + T('Baholash obyektining joylashgan joyi') + '</td><td>' + T(d.location) + '</td></tr>\n' +
            '    <tr><td>' + T('Mulk egasi') + '</td><td>' + person(owner) + '</td></tr>\n' +
            '    <tr><td>' + T('Buyurtmachi va uning rekvizitlari') + '</td><td>' + person(customer) + '</td></tr>\n' +
            '    <tr><td>' + T('Baholovchi tashkilot va uning rekvizitlari') + '</td><td>' + e(companyName) + (requisites ? '<br>' + T(requisites) : '') + ' ' +
            (c.membership ? '<br>' + T(c.membership) : '') + ' ' + (c.license ? '<br>' + T(c.license) : '') + '</td></tr>\n' +
            '    <tr><td>' + T('Baholash maqsadi') + '</td><td>' + purpose + '. ' + T("Taraflarning majburiyatlari baholash xizmatini ko'rsatish shartnomasi asosida belgilanadi.") + '</td></tr>\n' +
            '    <tr><td>' + T('Baholash natijalaridan foydalanish muddati') + '</td><td>' + T(f.use_period) + '</td></tr>\n' +
            '    <tr><td>' + T('Baholash sanasi') + '</td><td>' + e(date(d.valuationDate)) + '</td></tr>\n' +
            '    <tr><td>' + T("Obyekt ko'zdan kechirilgan sana") + '</td><td>' + e(date(item.inspection_date)) + '</td></tr>\n' +
            '    <tr><td>' + T('Baholash maqsadiga muvofiq qiymat turi') + '</td><td>' + T(f.value_type) + '</td></tr>\n' +
            '    <tr><td>' + T("Baholashda qo'llanilgan valyuta") + '</td><td>' + T(f.currency_text) + '</td></tr>\n' +
            '    <tr><td>' + T('Muhim va maxsus farazlar') + '</td><td>' + T(f.special_assumptions) + '</td></tr>\n' +
            '    <tr><td>' + T('Cheklovchi shartlar') + '</td><td>' + T(f.limiting_conditions) + '</td></tr>\n' +
            '    <tr><td>' + T("Buyurtmachi taqdim etgan boshlang'ich axborot") + '</td><td>' + T(f.initial_info) + '</td></tr>\n' +
            '    <tr><td>' + T('Baholash ishlarini bajarish muddati') + '</td><td>' + T(f.deadline) + '</td></tr>\n' +
            '    <tr><td>' + T('Hisobotdan foydalanish, uni tarqatish va chop qilishga cheklovlar') + '</td><td>' + T(f.use_restrictions) + '</td></tr>\n' +
            '    <tr><td>' + T('Taxminiy foydalanuvchilar') + '</td><td>' + T(f.intended_users) + '</td></tr>\n' +
            '    <tr><td>' + T('Hisobotni tuzish formati') + '</td><td>' + T(f.report_format) + '</td></tr>\n' +
            '    <tr><td>' + T('Baholovchi') + '</td><td>' + e(appraiserLine) + '</td></tr>\n' +
            '    <tr><td>' + T("Baholash o'tkazish uchun asos") + '</td><td>' + (item.contract_number ? e(date(item.contract_date)) + ' ' + T('dagi') + ' №' + e(item.contract_number) + ' ' + T('sonli shartnoma') : ' — ') + '</td></tr>\n' +
            '    <tr><td>' + T('Baholash sanasidagi valyuta kurslari (O‘zbekiston Respublikasi Markaziy banki)') + '</td><td>\n' +
            [['USD', '1 AQSh dollari'], ['EUR', '1 Yevro'], ['RUB', '1 Rossiya rubli']].map(function (r) { return '            ' + T(r[1]) + ' = ' + num(d.rates[r[0]]) + ' ' + T("so'm"); }).join('<br>\n') + '\n' +
            '        </td></tr>\n' +
            '    <tr><td>' + T("Eng samarali foydalanish to'g'risidagi xulosa") + '</td><td>' + T(f.hbu_conclusion) + '</td></tr>\n</table>\n\n' +
            '<h3 class="sub">3.1. ' + T('Baholash milliy standartlari talablariga muvofiqligi to‘g‘risida bayonot') + '</h3>\n' + text('compliance') + '\n\n' +
            '<h3 class="sub">3.2. ' + T("Baholashda foydalanilgan ma'lumotlar va ularning manbalari") + '</h3>\n' + text('sources') + '\n\n';

        /* IV */
        h += '<h2 class="section" id="s4"><span class="sec-no">IV</span>' + T('Mamlakat va mintaqadagi umumiy iqtisodiy vaziyat, bozor tahlili') + '</h2>\n';
        if (f.include_macro) h += '    ' + text('macro') + '\n';
        h += '<h3 class="sub">' + T("Ko'chmas mulk bozorining tahlili") + '</h3>\n' + text('market') + '\n';
        var m = d.market;
        if (m) {
            h += '    <h3 class="sub">' + T('Baholash obyekti segmentidagi takliflar') + '</h3>\n' +
                '    <p>' + e(tr('Baholash sanasiga yaqin sanada baholash obyekti segmentida (o‘xshash turdagi, maydoni va joylashuvi yaqin obyektlar) :n ta sotuv taklifi o‘rganildi. 1 m² uchun taklif narxlari quyidagicha:').replace(':n', m.count)) + '</p>\n' +
                '    <div class="stats">\n        <div class="stat"><span>' + T('Takliflar soni') + '</span><strong>' + m.count + '</strong></div>\n' +
                '        <div class="stat"><span>' + T('Eng past, 1 m²') + '</span><strong>' + e(sum(m.min)) + '</strong></div>\n' +
                '        <div class="stat"><span>' + T('Mediana, 1 m²') + '</span><strong>' + e(sum(m.median)) + '</strong></div>\n' +
                '        <div class="stat"><span>' + T('Eng yuqori, 1 m²') + '</span><strong>' + e(sum(m.max)) + '</strong></div>\n    </div>\n';
            var barMax = Math.max(1, Math.max.apply(null, m.bars.map(function (b) { return b.value; })));
            h += '        <div class="bars">\n';
            m.bars.forEach(function (b) {
                h += '                    <div class="' + (b.included ? 'bar' : 'bar off') + '"><span>' + e(b.label) + '</span><i style="width: ' + phpRound(b.value / barMax * 100, 1) + '%"></i><b>' + num(b.value, 0) + '</b></div>\n';
            });
            h += '            </div>\n';
            if (m.usd) h += '        <p class="muted">' + T('Mediana narx AQSh dollarida') + ': ' + num(m.median / m.usd, 0) + ' ' + T('AQSh dollari / m²') + '. ' + T('Kulrang ustunlar — hisob-kitobga kiritilmagan takliflar.') + '</p>\n';
        }
        h += '\n';

        /* V */
        var comms = d.communications.length ? T(d.communications.join(', ')) : '—';
        h += '<h2 class="section" id="s5"><span class="sec-no">V</span>' + T('Baholash obyektining tavsifi') + '</h2>\n<table class="facts">\n' +
            '    <tr><td>' + T('Baholash obyekti tarkibi') + '</td><td>' + T(item.name) + (item.cadastral_number ? ', ' + T('kadastr raqami') + ' ' + e(item.cadastral_number) : '') + ', ' + T('umumiy maydoni') + ' ' + num(item.total_area) + ' ' + T('kv. m') + '</td></tr>\n' +
            '    <tr><td>' + T('Vazifasi va joriy foydalanish') + '</td><td>' + T(f['function']) + '</td></tr>\n' +
            '    <tr><td>' + T('Mulkdorning rekvizitlari') + '</td><td>' + person(owner) + '</td></tr>\n' +
            '    <tr><td>' + T('Mavjud va baholanayotgan huquqlar, yuklamalar va cheklashlar') + '</td><td>' + T(f.rights) + '. ' + T('Cheklashlar va yuklamalar') + ': ' + T(f.encumbrances) + '</td></tr>\n' +
            '    <tr><td>' + T("Qiymatga ta'sir ko'rsatuvchi ekologik xavf-xatarlar") + '</td><td>' + T(f.ecology) + '</td></tr>\n' +
            '    <tr><td>' + T('Rivojlanish rejalari (yangi qurilish, rekonstruksiya, ta‘mirlash)') + '</td><td>' + T(f.development) + '</td></tr>\n</table>\n' +
            '<h3 class="sub">' + T('Yer uchastkasining tavsifi') + '</h3>\n<table class="facts">\n' +
            '    <tr><td>' + T('Maydoni') + '</td><td>' + (item.land_area && Number(item.land_area) ? num(item.land_area) + ' ' + T('kv. m') : '—') + '</td></tr>\n' +
            '    <tr><td>' + T('Yer uchastkasiga huquq') + '</td><td>' + T(f.land_rights) + '</td></tr>\n' +
            '    <tr><td>' + T('Muhandislik-geologik tavsifi') + '</td><td>' + T(f.geology) + '</td></tr>\n' +
            '    <tr><td>' + T("Gidrogeologik tavsifi, to'siqlar") + '</td><td>' + T(f.hydrogeology) + '</td></tr>\n' +
            '    <tr><td>' + T('Topografik tavsifi') + '</td><td>' + T(f.topography) + '</td></tr>\n' +
            '    <tr><td>' + T('Foydalanishga ruxsat etilgan yerlar toifasi') + '</td><td>' + T(f.land_category) + '</td></tr>\n' +
            '    <tr><td>' + T('Muhandislik kommunikatsiyalari') + '</td><td>' + comms + '</td></tr>\n' +
            '    <tr><td>' + T('Obodonlashtirish elementlari') + '</td><td>' + T(f.land_improvements) + '</td></tr>\n' +
            '    <tr><td>' + T('Qiymat yer uchastkasidan foydalanishning qaysi variantiga muvofiq') + '</td><td>' + T(f.land_hbu) + '</td></tr>\n</table>\n' +
            '<h3 class="sub">5.1. ' + T('Identifikatsiya tavsifi') + '</h3>\n<p>' + T('Baholash obyektini identifikatsiya qilish maqsadida obyekt') + ' ' + e(date(item.inspection_date)) + ' ' +
            T("joyiga chiqib ko'rildi, kadastr hujjatlarida keltirilgan ma'lumotlar bilan solishtirildi va fotosuratga olindi (fotosuratlar ilovada keltirilgan). Natijada quyidagilar aniqlandi:") + '</p>\n<table class="facts">\n' +
            '    <tr><td>' + T('Obyekt nomi') + '</td><td>' + T(item.name) + '</td></tr>\n' +
            '    <tr><td>' + T('Funksional maqsadi va foydalanilishi') + '</td><td>' + T(f['function']) + '</td></tr>\n' +
            '    <tr><td>' + T('Joylashgan joyi') + '</td><td>' + T(d.location) + (item.landmark ? ' (' + T("mo'ljal") + ': ' + e(s.name(item.landmark)) + ')' : '') + '</td></tr>\n';
        if (hasLocation(item)) h += '        <tr><td>' + T('Geografik koordinatalari') + '</td><td>' + nf(item.latitude, 6, '.', '') + ', ' + nf(item.longitude, 6, '.', '') + '</td></tr>\n';
        h += '    <tr><td>' + T('Umumiy maydoni') + '</td><td>' + num(item.total_area) + ' ' + T('kv. m') + '</td></tr>\n';
        [['built_up_area', 'Qurilish osti maydoni'], ['useful_area', 'Foydali maydoni'], ['living_area', 'Yashash maydoni']].forEach(function (x) {
            if (item[x[0]] && Number(item[x[0]])) h += '        <tr><td>' + T(x[1]) + '</td><td>' + num(item[x[0]]) + ' ' + T('kv. m') + '</td></tr>\n';
        });
        if (item.rooms) h += '        <tr><td>' + T('Xonalar soni') + '</td><td>' + e(item.rooms) + '</td></tr>\n';
        h += '    <tr><td>' + T('Qurilgan yili') + '</td><td>' + (item.year_built ? e(item.year_built + ' ' + tr('yil')) : '—') + '</td></tr>\n' +
            '    <tr><td>' + T('Qurilish hajmi') + '</td><td>' + (f.building_volume && Number(f.building_volume) ? num(f.building_volume) + ' ' + T('m.kub') : '—') + '</td></tr>\n' +
            '    <tr><td>' + T('Beriladigan huquq') + '</td><td>' + T(f.rights) + '</td></tr>\n' +
            '    <tr><td>' + T('Muhandislik kommunikatsiyalari') + '</td><td>' + comms + '</td></tr>\n' +
            '    <tr><td>' + T('Qavatliligi') + '</td><td>' + v(item.floors_total) + '</td></tr>\n' +
            '    <tr><td>' + T('Qavati') + '</td><td>' + v(item.floor) + '</td></tr>\n' +
            '    <tr><td>' + T('Baholash obyektiga bo‘lgan cheklovlar') + '</td><td>' + T(f.encumbrances) + '</td></tr>\n' +
            '    <tr><td>' + T('Qurilish tugallanganligi') + '</td><td>' + num(f.completion, 0) + ' %</td></tr>\n' +
            '    <tr><th colspan="2" class="c">' + T('Konstruktiv elementlar') + '</th></tr>\n' +
            '    <tr><td>' + T('Poydevor') + '</td><td>' + T(f.foundation) + '</td></tr>\n' +
            '    <tr><td>' + T('Devorlar') + '</td><td>' + (f.walls ? T(f.walls) : '—') + '</td></tr>\n' +
            '    <tr><td>' + T('Tom qoplamasi') + '</td><td>' + T(f.roof_cover) + '</td></tr>\n' +
            '    <tr><td>' + T('Tom yopma') + '</td><td>' + T(f.roof_slab) + '</td></tr>\n' +
            '    <tr><td>' + T('Pol') + '</td><td>' + T(f.floor_type) + '</td></tr>\n' +
            '    <tr><td>' + T('Deraza va eshiklar') + '</td><td>' + T(f.windows_doors) + '</td></tr>\n' +
            '    <tr><td>' + T("Ta'mir holati") + '</td><td>' + (f.repair ? T(f.repair) : '—') + '</td></tr>\n' +
            '    <tr><td>' + T("Boshqa faoliyatga o'zgartirish qulayligi") + '</td><td>' + T(f.convertibility) + '</td></tr>\n' +
            '    <tr><td>' + T('Atrofdagi imoratlar') + '</td><td>' + T(f.surroundings) + '</td></tr>\n</table>\n';
        if (hasLocation(item)) {
            h += '    <h3 class="sub">5.2. ' + T('Baholash obyektining xaritadagi joylashuvi') + '</h3>\n    <figure class="location-map">\n        ' +
                X.staticMap(Number(item.latitude), Number(item.longitude), { width: 640, height: 300, lazy: false }) + '\n        <figcaption>' + T(d.location) + '</figcaption>\n    </figure>\n';
        }
        var saved = f.survey && typeof f.survey === 'object' ? f.survey : {};
        var answers = Survey.build(TABLE, item).filter(function (row) { return saved[row.key] !== undefined && saved[row.key] !== null; });
        if (answers.length) {
            h += '    <h3 class="sub">' + (hasLocation(item) ? '5.3' : '5.2') + '. ' + T("Buyurtmachi so'rovnomasi bo'yicha ma'lumotlar") + '</h3>\n    <table class="facts">\n';
            answers.forEach(function (row) { h += '                    <tr><td>' + T(row.question) + '</td><td>' + (row.key === 'contact' ? e(row.answer) : T(row.answer)) + '</td></tr>\n'; });
            h += '            </table>\n';
        }
        h += '\n';

        /* VI */
        h += '<h2 class="section" id="s6"><span class="sec-no">VI</span>' + T('Eng samarali foydalanish tahlili') + '</h2>\n' + text('hbu') + '\n<p><b>' + T('Xulosa') + ':</b> ' + T(f.hbu_conclusion) + '</p>\n\n';

        /* VII */
        h += '<h2 class="section" id="s7"><span class="sec-no">VII</span>' + T("Baholash yondashuvlari va usullarining tanlanishi va qo'llanilishi") + '</h2>\n';
        if (f.include_methodology) h += '    <h3 class="sub">7.1. ' + T('Baholash yondashuvlari va usullariga qisqacha sharh') + '</h3>\n    ' + text('methodology') + '\n';
        h += '<h3 class="sub">7.2. ' + T("Qo'llanilgan baholash yondashuvlarining tanlanishi va asoslanishi") + '</h3>\n<table class="facts">\n' +
            '    <tr><td>' + T('Qiyosiy yondashuv') + '</td><td>' + T(f.reason_comparative) + '</td></tr>\n' +
            '    <tr><td>' + T('Xarajat yondashuvi') + '</td><td>' + T(f.reason_cost) + '</td></tr>\n' +
            '    <tr><td>' + T('Daromad yondashuvi') + '</td><td>' + T(f.reason_income) + '</td></tr>\n</table>\n\n';
        var cmp = d.comparative;
        if (hasGrid) {
            var sign = function (a) { return a.currency === 'USD' ? '$' : T("so'm"); };
            h += '    <h3 class="sub" id="s7-grid">7.3. ' + T('Qiyosiy yondashuv yordamida qiymatni hisoblash') + '</h3>\n' +
                '    <p>' + T("10-son MBSga muvofiq baholash obyekti qiymati sotuvlarni to'g'ridan-to'g'ri qiyoslash usuli bilan aniqlandi. Taqqoslash birligi sifatida 1 m² umumiy maydon narxi olindi. Baholash maqsadi va natijalardan foydalanish mo'ljalidan kelib chiqib, ko'chmas mulk sotuvi bo'yicha internet saytlarida joylashtirilgan takliflar o'rganildi va baholash obyektiga asosiy iqtisodiy, fizik va texnik tavsiflari bo'yicha o'xshash bo'lgan quyidagi analoglar tanlab olindi:") + '</p>\n' +
                '    <table class="grid">\n        <thead><tr><th class="c">№</th><th>' + T('Axborot manbai') + '</th><th>' + T('Analog obyekt manzili') + '</th><th class="num">' + T('Maydoni, m²') + '</th><th class="num">' + T('Taklif narxi') + '</th><th class="num">' + T("Narxi, so'm") + '</th><th class="num">' + T("1 m² narxi, so'm") + '</th></tr></thead>\n        <tbody>\n';
            d.analogs.forEach(function (a) {
                h += '                            <tr>\n                    <td class="c">' + numberOf[a.id] + '</td>\n                    <td>' + (FV.Analog.host(a) !== null ? e(FV.Analog.host(a)) : T('Boshqa')) + '</td>\n' +
                    '                    <td>' + (a.location ? T(a.location) : T(has(a.title) ? a.title : '—')) + '</td>\n                    <td class="num">' + num(a.area) + '</td>\n' +
                    '                    <td class="num">' + num(a.price, 0) + ' ' + sign(a) + '</td>\n                    <td class="num">' + num(a.price_uzs, 0) + '</td>\n' +
                    '                    <td class="num">' + num(FV.Analog.pricePerSquareMeter(a), 0) + '</td>\n                </tr>\n';
            });
            h += '                    </tbody>\n    </table>\n\n';
            chunks.forEach(function (chunk) {
                var cells = function (fn) { return chunk.map(fn).join(''); };
                var row = function (a) { return cmp.rows[a.id]; };
                h += '        <table class="adj">\n            <thead>\n                <tr><th class="el">' + T('Taqqoslash elementlari') + '</th><th class="what"></th><th>' + T('Baholash obyekti') + '</th>\n                    ' +
                    cells(function (a) { return '<th>' + T('Analog') + ' №' + numberOf[a.id] + '</th>'; }) + '\n                </tr>\n            </thead>\n            <tbody>\n' +
                    '                <tr class="group"><td class="el">' + T('Sotish bahosi') + '</td><td class="what">' + T('Taklif narxi') + '</td><td></td>\n                    ' + cells(function (a) { return '<td class="num">' + num(a.price, 0) + ' ' + sign(a) + '</td>'; }) + '</tr>\n' +
                    '                <tr><td></td><td class="what">' + T('USD kursi (taklif sanasi)') + '</td><td></td>\n                    ' + cells(function (a) { return '<td class="num">' + (a.currency === 'USD' ? num(a.usd_rate) : '—') + '</td>'; }) + '</tr>\n' +
                    '                <tr><td></td><td class="what">' + T("So'mdagi narxi") + '</td><td></td>\n                    ' + cells(function (a) { return '<td class="num">' + num(a.price_uzs, 0) + '</td>'; }) + '</tr>\n' +
                    '                <tr><td></td><td class="what">' + T('Manba') + '</td><td></td>\n                    ' + cells(function (a) { return '<td>' + (a.url ? '<a href="' + e(a.url) + '">' + e(FV.Analog.host(a)) + '</a>' : T('Boshqa')) + '</td>'; }) + '</tr>\n' +
                    '                <tr><td></td><td class="what">' + T('Umumiy maydoni, m²') + '</td><td class="num">' + num(area) + '</td>\n                    ' + cells(function (a) { return '<td class="num">' + num(a.area) + '</td>'; }) + '</tr>\n' +
                    '                <tr class="total"><td></td><td class="what">' + T("1 m² narxi, so'm") + '</td><td></td>\n                    ' + cells(function (a) { return '<td class="num">' + num(row(a).price_m2) + '</td>'; }) + '</tr>\n\n';
                d.grid.forEach(function (g) {
                    var step = function (a) { var st = g.key ? row(a).steps[g.key] : null; return st || null; };
                    var applies = g.key && chunk.some(function (a) { var st = step(a); return Math.abs(st ? st.percent : 0) >= 0.005; });
                    h += '                                        <tr class="group">\n                        <td class="el">' + T(g.title) + '</td>\n                        <td class="what">' + T('Tavsif') + '</td>\n                        <td>' + T(g.subject) + '</td>\n                        ' +
                        cells(function (a) { return '<td>' + T(g.analogs[a.id] !== undefined ? g.analogs[a.id] : '—') + '</td>'; }) + '\n                    </tr>\n' +
                        '                    <tr>\n                        <td></td><td class="what">' + T('Tuzatish') + '</td><td></td>\n' +
                        cells(function (a) { var st = step(a); return '                                                        <td class="num pct">' + pct(st ? st.percent : 0) + '</td>\n'; }) + '                    </tr>\n';
                    if (applies) h += '                        <tr>\n                            <td></td><td class="what">' + T('Tuzatishdan keyingi 1 m² narxi') + '</td><td></td>\n                            ' +
                        cells(function (a) { return '<td class="num after">' + num(step(a).value) + '</td>'; }) + '\n                        </tr>\n';
                });
                h += '\n                <tr class="group total"><td class="el">' + T('Yakuniy qism') + '</td><td class="what">' + T('Jami tuzatish') + '</td><td></td>\n                    ' + cells(function (a) { return '<td class="num">' + pct(row(a).total) + '</td>'; }) + '</tr>\n' +
                    '                <tr class="total"><td></td><td class="what">' + T('Tuzatishlar soni') + '</td><td></td>\n                    ' + cells(function (a) { return '<td class="num">' + row(a).count + '</td>'; }) + '</tr>\n' +
                    '                <tr class="total"><td></td><td class="what">' + T("Tuzatilgan 1 m² narxi, so'm") + '</td><td></td>\n                    ' + cells(function (a) { return '<td class="num">' + num(row(a).adjusted_m2) + '</td>'; }) + '</tr>\n' +
                    '                <tr class="total"><td></td><td class="what">' + T('Vazni') + '</td><td></td>\n                    ' + cells(function (a) { return '<td class="num">' + num(row(a).weight * 100) + ' %</td>'; }) + '</tr>\n' +
                    '                <tr class="total"><td></td><td class="what">' + T('Vazn hisobga olingan narx') + '</td><td></td>\n                    ' + cells(function (a) { return '<td class="num">' + num(row(a).adjusted_m2 * row(a).weight) + '</td>'; }) + '</tr>\n' +
                    '            </tbody>\n        </table>\n';
            });
            h += '        <table class="adj">\n        <tr class="result"><td>' + T('Baholash obyektining 1 m² uchun yakuniy qiymati') + '</td><td class="num">' + e(sum(cmp.price_m2)) + '</td></tr>\n' +
                '        <tr class="result"><td>' + T('Baholash obyektining umumiy maydoni') + '</td><td class="num">' + num(area) + ' ' + T('kv. m') + '</td></tr>\n' +
                '        <tr class="result"><td>' + T('Baholash obyektining yakuniy qiymati') + '</td><td class="num">' + e(sum(cmp.building)) + '</td></tr>\n';
            if (cmp.land_value > 0) {
                h += '            <tr class="result"><td>' + T('1 m² yer uchastkasining qiymati') + '</td><td class="num">' + e(sum(cmp.land_price)) + '</td></tr>\n' +
                    '            <tr class="result"><td>' + T('Yer uchastkasi umumiy maydoni') + '</td><td class="num">' + num(cmp.land_area) + ' ' + T('kv. m') + '</td></tr>\n' +
                    '            <tr class="result"><td>' + T('Yer uchastkasi qiymati') + '</td><td class="num">' + e(sum(cmp.land_value)) + '</td></tr>\n';
            }
            h += '        <tr class="result"><td>' + T('Qiyosiy yondashuv bo‘yicha qiymat') + '</td><td class="num">' + e(sum(cmp.value)) + '</td></tr>\n    </table>\n\n' +
                '    <h3 class="sub">' + T('Kiritilgan tuzatishlarga sharh') + '</h3>\n    <div class="comment">\n' +
                '        <p>' + T("Tuzatishlar 10-son MBS 1-§ 23-bandida belgilangan taqqoslash elementlari bo'yicha ketma-ket kiritildi: har bir tuzatish oldingi tuzatishdan keyingi narxga qo'llanildi (narx × (1 + tuzatish / 100)); dollardagi narxlar taklif sanasidagi kurs bo'yicha so'mga o'tkazildi. Analoglarning manbalari va tavsiflari ilovada keltirilgan.") + '</p>\n';
            d.commentary.forEach(function (n) { h += '                    <p><b>' + T(n.title) + '.</b> ' + T(n.text) + '</p>\n'; });
            h += '                <p><b>' + T('Yakuniy qiymat') + '.</b> ' + T("Baholash obyektining 1 m² uchun qiymati tuzatilgan narxlarning vaznli o'rtachasi sifatida aniqlandi va baholash obyektining umumiy maydoniga ko'paytirildi") + ': ' +
                num(cmp.price_m2) + ' × ' + num(area) + ' = ' + e(sum(cmp.building)) +
                (cmp.land_value > 0 ? '; ' + T("unga yer uchastkasi qiymati qo'shildi") + ': ' + num(cmp.land_price) + ' × ' + num(cmp.land_area) + ' = ' + e(sum(cmp.land_value)) + '; ' + T('jami') + ' ' + e(sum(cmp.value)) : '') + '.</p>\n    </div>\n';
        } else if (comparativeApplied) {
            h += '    <p class="muted">' + T("Qiyosiy yondashuv bo'yicha hisob-kitob uchun analoglar kiritilmagan.") + '</p>\n';
        }
        h += '\n';
        ['cost', 'income'].forEach(function (a) {
            if (d.applied.indexOf(a) < 0) return;
            h += '        <h3 class="sub">' + T(NAMES[a]) + '</h3>\n';
            var ca = d.costApproach, ia = d.incomeApproach;
            if (a === 'cost' && ca && ca.rows.length) {
                h += '            <p>' + T("Xarajat yondashuvida baholash obyektining qiymati binolarni qayta tiklash (o'rnini bosish) qiymatidan jismoniy, funksional va tashqi eskirishni chegirib, yer uchastkasiga bo'lgan huquq qiymatini qo'shish yo'li bilan aniqlandi. Jismoniy eskirish bino yoshi va iqtisodiy xizmat muddati nisbati bo'yicha (yoki ko'zdan kechirish natijasida baholangan holda) hisoblandi; quruvchi foydasi") + ' ' + num(ca.profit, 0) + ' %.</p>\n' +
                    '            <table class="grid">\n                <thead><tr><th>' + T('Bino (inshoot)') + '</th><th class="num">' + T('Maydon / hajm') + '</th><th class="num">' + T("Birlik narxi, so'm") + '</th><th class="num">' + T("Qayta tiklash qiymati, so'm") + '</th><th class="num">' + T('Yoshi / xizmat muddati') + '</th><th class="num">' + T('Jismoniy eskirish, %') + '</th><th class="num">' + T('Funksional / tashqi, %') + '</th><th class="num">' + T("Qiymati, so'm") + '</th></tr></thead>\n                <tbody>\n';
                ca.rows.forEach(function (r) {
                    h += '                                            <tr>\n                            <td>' + T(r.name || 'Bino') + (r.light ? '<br><small>' + T('yengil konstruktiv element') + '</small>' : '') + '</td>\n' +
                        '                            <td class="num">' + num(r.quantity) + ' ' + (r.unit === 'm3' ? 'm³' : 'm²') + '</td>\n                            <td class="num">' + num(r.rate, 0) + '</td>\n' +
                        '                            <td class="num">' + num(r.replacement, 0) + '</td>\n                            <td class="num">' + (r.age !== null ? r.age : '—') + ' / ' + r.life + '</td>\n' +
                        '                            <td class="num">' + num(r.physical) + '</td>\n                            <td class="num">' + num(r.functional) + ' / ' + num(r.external) + '</td>\n' +
                        '                            <td class="num">' + num(r.value, 0) + '</td>\n                        </tr>\n';
                });
                if (ca.land > 0) h += '                    <tr><td colspan="7">' + T("Yer uchastkasiga bo'lgan huquq qiymati") + '</td><td class="num">' + num(ca.land, 0) + '</td></tr>\n';
                h += '                    <tr class="total"><td colspan="7"><b>' + T("Xarajat yondashuvi bo'yicha qiymat (yaxlitlangan)") + '</b></td><td class="num"><b>' + num(ca.value, 0) + '</b></td></tr>\n                </tbody>\n            </table>\n';
            } else if (a === 'income' && ia && ia.value) {
                h += '            <p>' + T("Daromad yondashuvida to'g'ridan-to'g'ri kapitallashtirish usuli qo'llanildi: obyektdan bir yilda olinishi mumkin bo'lgan sof operatsion daromad kapitallashtirish stavkasiga bo'lindi.") + '</p>\n            <table class="facts">\n' +
                    '                <tr><td>' + T('Ijaraga beriladigan maydon') + '</td><td>' + num(ia.area) + ' ' + T('kv. m') + '</td></tr>\n' +
                    '                <tr><td>' + T('1 m² uchun oylik ijara haqi') + '</td><td>' + e(sum(ia.rent)) + '</td></tr>\n' +
                    '                <tr><td>' + T('Potensial yalpi daromad (yiliga)') + '</td><td>' + e(sum(ia.pgi)) + '</td></tr>\n' +
                    '                <tr><td>' + T("Bo'sh turish va yo'qotishlar") + '</td><td>' + num(ia.vacancy) + ' %</td></tr>\n' +
                    '                <tr><td>' + T('Samarali yalpi daromad') + '</td><td>' + e(sum(ia.egi)) + '</td></tr>\n' +
                    '                <tr><td>' + T('Operatsion xarajatlar') + '</td><td>' + num(ia.opex) + ' %</td></tr>\n' +
                    '                <tr><td>' + T('Sof operatsion daromad') + '</td><td>' + e(sum(ia.noi)) + '</td></tr>\n' +
                    '                <tr><td>' + T('Kapitallashtirish stavkasi') + '</td><td>' + num(ia.cap) + ' %</td></tr>\n' +
                    '                <tr><td><b>' + T("Daromad yondashuvi bo'yicha qiymat") + '</b></td><td><b>' + e(sum(ia.value)) + '</b></td></tr>\n            </table>\n';
            }
            h += '        <p>' + T(NAMES[a] + ' bo‘yicha aniqlangan qiymat') + ': <b>' + e(sum(value(a))) + '</b>.</p>\n';
        });
        h += '\n';

        /* VIII */
        h += '<h2 class="section" id="s8"><span class="sec-no">VIII</span>' + T('Natijalarni muvofiqlashtirish va yakuniy qiymat') + '</h2>\n' + text('reconciliation') + '\n' +
            '<table class="grid">\n    <thead><tr><th>' + T('Mezonlar') + '</th>' + APPROACHES.map(function (a) { return '<th class="c">' + T(NAMES[a]) + ' (' + T(SHORT[a]) + ')</th>'; }).join('') + '</tr></thead>\n    <tbody>\n';
        R.CRITERIA.forEach(function (criterion, i) {
            h += '            <tr><td>' + T(criterion) + '</td>' + APPROACHES.map(function (a) { return '<td class="c">' + num(d.scores[a][i], 0) + '</td>'; }).join('') + '</tr>\n';
        });
        h += '        <tr class="total"><td><b>' + T('Ballar yig‘indisi') + '</b></td>' + APPROACHES.map(function (a) { return '<td class="c"><b>' + num(d.scores[a].reduce(function (x, y) { return x + y; }, 0), 0) + '</b></td>'; }).join('') + '</tr>\n    </tbody>\n</table>\n' +
            '<table class="grid">\n    <thead><tr><th>' + T('Yondashuv') + '</th><th class="num">' + T('Aniqlangan qiymat') + '</th><th class="num">' + T('Solishtirma og‘irlik') + '</th><th class="num">' + T('Og‘irlik hisobga olingan qiymat') + '</th></tr></thead>\n    <tbody>\n';
        APPROACHES.forEach(function (a) {
            var val = value(a), applies = d.applied.indexOf(a) >= 0;
            h += '                        <tr>\n                <td>' + T(NAMES[a]) + '</td>\n                <td class="num">' + (applies && val !== null ? e(sum(val)) : T("Qo'llanilmadi")) + '</td>\n' +
                '                <td class="num">' + num(d.weights[a], 3) + '</td>\n                <td class="num">' + (applies && val !== null ? e(sum(val * d.weights[a])) : '—') + '</td>\n            </tr>\n';
        });
        h += '        <tr class="total"><td colspan="3"><b>' + T('Muvofiqlashtirilgan qiymat') + '</b> (' + T('Kyak = Kxar × C1 + Kdar × C2 + Kqiy × C3') + ')</td><td class="num"><b>' + e(sum(d.reconciled)) + '</b></td></tr>\n    </tbody>\n</table>\n' +
            '<div class="final">\n    <span>' + e(tr('Baholash obyektining baholash sanasiga aniqlangan :type yaxlitlanganda').replace(':type', tr(f.value_type).toLowerCase())) + '</span>\n    <strong>' + e(sum(d.final)) + '</strong>\n' +
            (d.finalWords ? '    <em>(' + T(words) + ')</em>\n' : '') + '</div>\n\n';

        /* IX */
        h += '<h2 class="section" id="s9"><span class="sec-no">IX</span>' + T("Baholash to'g'risidagi hisobotning sifati to'g'risida bayonot") + '</h2>\n' + text('quality') + '\n' + signatures(true, true, null) + '\n';

        /* X */
        h += '<h2 class="section" id="s10"><span class="sec-no">X</span>' + T('Ilovalar') + '</h2>\n<ul>\n    <li>' + T("Ko'chmas mulkni ko'zdan kechirish to'g'risidagi dalolatnoma") + ';</li>\n';
        if (hasGrid) h += '    <li>' + T('Qiyosiy yondashuv analoglari ma‘lumotlari') + ';</li>\n';
        if (d.photos.length) h += '    <li>' + T('Obyekt fotosuratlari') + ' (' + d.photos.length + ');</li>\n';
        d.documents.forEach(function (doc) { h += '    <li>' + e(doc.name) + ';</li>\n'; });
        d.companyDocuments.forEach(function (doc) { h += '    <li>' + e(doc.name) + ';</li>\n'; });
        h += '</ul>\n\n<h3 class="sub center">' + e(tr("Ko'chmas mulkni ko'zdan kechirish to'g'risida dalolatnoma").toUpperCase()) + '</h3>\n<table class="facts">\n' +
            '    <tr><td>' + T("Ko'zdan kechirilgan sana") + '</td><td>' + e(date(item.inspection_date)) + '</td></tr>\n' +
            '    <tr><td>' + T('Mulk egasi') + '</td><td>' + v(title(owner)) + '</td></tr>\n' +
            '    <tr><td>' + T('Baholovchi') + '</td><td>' + v(appraiser ? appraiser.name : null) + '</td></tr>\n' +
            (d.act.participants ? '    <tr><td>' + T("Ko'zdan kechirishda ishtirok etganlar") + '</td><td>' + T(d.act.participants) + '</td></tr>\n' : '') + '</table>\n' +
            '<p>' + T(d.location + ' manzilida joylashgan') + (item.cadastral_number ? ', ' + T('kadastr raqami') + ' ' + e(item.cadastral_number) : '') + ' ' + T("bo'lgan ko'chmas mulkni ko'zdan kechirish jarayonida quyidagilar aniqlandi:") + '</p>\n' +
            '<table class="grid">\n    <thead><tr><th>' + T('Nomi') + '</th><th class="c">' + T('Qurilgan yili') + '</th><th class="c">' + T('Qavatliligi / qavati') + '</th><th class="num">' + T('Umumiy maydoni, m²') + '</th><th class="c">' + T('Qurilish tugallanganligi') + '</th></tr></thead>\n' +
            '    <tbody>\n        <tr><td>' + T(item.name) + '</td><td class="c">' + v(item.year_built) + '</td><td class="c">' + v(item.floors_total) + ' / ' + v(item.floor) + '</td><td class="num">' + num(item.total_area) + '</td><td class="c">' + num(f.completion, 0) + ' %</td></tr>\n    </tbody>\n</table>\n' +
            '<table class="grid">\n    <thead><tr><th class="c">№</th><th>' + T('Konstruktiv element') + '</th><th>' + T('Tavsifi') + '</th><th>' + T('Texnik holati') + '</th><th class="num">' + T('Ulushi, %') + '</th><th class="num">' + T('Eskirish, %') + '</th></tr></thead>\n    <tbody>\n';
        d.act.rows.forEach(function (r, i) {
            h += '                    <tr>\n                <td class="c">' + (i + 1) + '</td>\n                <td>' + T(r.title) + '</td>\n                <td>' + (r.description ? T(r.description) : '—') + '</td>\n' +
                '                <td>' + (r.condition ? T(r.condition) : '—') + '</td>\n                <td class="num">' + num(r.share, r.share % 1 ? 1 : 0) + '</td>\n' +
                '                <td class="num">' + (r.wear !== null ? num(r.wear, r.wear % 1 ? 1 : 0) : '—') + '</td>\n            </tr>\n';
        });
        if (d.act.wear !== null) h += '            <tr class="total"><td colspan="5">' + T("Binoning jismoniy eskirishi (elementlar ulushi bo'yicha vaznli o'rtacha)") + '</td><td class="num">' + num(d.act.wear, 1) + '</td></tr>\n';
        h += '        </tbody>\n</table>\n<p><b>' + T('Muhandislik kommunikatsiyalari') + ':</b> ' + comms + '. <b>' + T("Ta'mir holati") + ':</b> ' + (f.repair ? T(f.repair) : '—') + '.</p>\n' +
            (d.act.defects ? '<p><b>' + T('Aniqlangan kamchiliklar') + ':</b> ' + T(d.act.defects) + '</p>\n' : '') + signatures(false, true, owner) + '\n';

        if (hasGrid) {
            h += '    <h3 class="sub" style="break-before: page">' + T('Qiyosiy yondashuv analoglari ma‘lumotlari') + '</h3>\n';
            d.analogs.forEach(function (a) {
                h += '        <div class="analog-card">\n' + (a.photo_path
                    ? '                            <img data-analog-photo="' + a.id + '" alt="' + T('Analog') + ' №' + numberOf[a.id] + '">\n'
                    : '                            <div class="nophoto">' + T('Analog') + ' №' + numberOf[a.id] + '</div>\n') +
                    '                        <table>\n' +
                    '                <tr><td>' + T('Analog') + '</td><td>№' + numberOf[a.id] + (a.title ? ' — ' + T(a.title) : '') + '</td></tr>\n' +
                    '                <tr><td>' + T('Manzil') + '</td><td>' + (a.location ? T(a.location) : '—') + '</td></tr>\n' +
                    '                <tr><td>' + T('Umumiy maydoni (m²)') + '</td><td>' + num(a.area) + '</td></tr>\n' +
                    '                <tr><td>' + T('Narxi') + '</td><td>' + num(a.price, 0) + ' ' + (a.currency === 'USD' ? T('AQSh dollari') : T("so'm")) + (a.currency === 'USD' ? ' (' + e(sum(a.price_uzs)) + ')' : '') + '</td></tr>\n' +
                    '                <tr><td>' + T('Qavati / uy qavatliligi') + '</td><td>' + e(a.floor || '—') + ' / ' + e(a.floors_total || '—') + '</td></tr>\n' +
                    '                <tr><td>' + T('Qurilish turi') + '</td><td>' + (a.wall_material ? T(a.wall_material) : '—') + '</td></tr>\n' +
                    '                <tr><td>' + T("Ta'mir holati") + '</td><td>' + (a.condition ? T(a.condition) : '—') + '</td></tr>\n' +
                    '                <tr><td>' + T('Taklif sanasi') + '</td><td>' + (a.listed_at ? fmtDate(a.listed_at) : '—') + '</td></tr>\n' +
                    '                <tr><td>' + T('Manba') + '</td><td>' + (a.url ? '<a href="' + e(a.url) + '">' + e(a.url) + '</a>' : ' — ') + '</td></tr>\n            </table>\n        </div>\n';
            });
        }
        if (d.photos.length) {
            h += '\n    <h3 class="sub" style="break-before: page">' + T('Obyekt fotosuratlari') + '</h3>\n    <div class="photo-grid">\n';
            d.photos.forEach(function (p, i) { h += '                    <figure><img' + photoSrc(p) + ' alt="' + e(p.name) + '"><figcaption>' + (i + 1) + '-' + T('rasm') + '</figcaption></figure>\n'; });
            h += '            </div>\n';
        }
        d.documents.forEach(function (doc) { h += '    <figure class="doc-page"><img' + photoSrc(doc) + ' alt="' + e(doc.name) + '"></figure>\n'; });
        d.companyDocuments.forEach(function (doc, i) { h += '    <figure class="doc-page"><img data-company-document="' + i + '" alt="' + e(doc.name) + '"></figure>\n'; });
        return h + '</body>\n</html>\n';
    }

    /** The pictures of the written report: read from the browser's file store before the pages are laid out. */
    FV.fillDocumentFiles = function (root) {
        var jobs = [];
        var set = function (img, key) {
            jobs.push(FV.Files.url(key).then(function (url) {
                if (!url) return null;
                return new Promise(function (done) { img.onload = img.onerror = function () { done(); }; img.src = url; });
            }).catch(function () { return null; }));
        };
        FV.$$('img[data-attachment]', root).forEach(function (img) { set(img, 'attachment-' + img.getAttribute('data-attachment')); });
        FV.$$('img[data-analog-photo]', root).forEach(function (img) { set(img, 'analog-photo-' + img.getAttribute('data-analog-photo')); });
        FV.$$('img[data-company-document]', root).forEach(function (img) {
            var doc = FV.CompanyDocuments.all()[Number(img.getAttribute('data-company-document'))];
            if (doc) set(img, doc.path);
        });
        return Promise.all(jobs);
    };

    /* ------------------------------------------------------------------ */
    /* ValuationReportController                                           */
    /* ------------------------------------------------------------------ */

    function find(id) { return FV.RealEstate.find(id); }
    function scriptOf(q) { return q.script === 'latn' || q.script === 'cyrl' ? q.script : null; }
    function qrOf(q) { return FV.PublicSite.enabled() && (q.qr === undefined || FV.bool(q.qr)); }
    function query(script, qr) { var o = {}; if (script) o.script = script; if (!qr) o.qr = 0; return o; }
    function reportRoute(name, item, params) { return FV.route(name, Object.assign({ id: item.id }, params || {})); }

    /** Rates of the valuation date are downloaded once, if they are missing; the report is written in Uzbek. */
    function render(item, script, qr, toolbar) {
        return FV.Currency.ensure(item.valuation_date || FV.date.clock(), 6000).then(function () {
            var saved = FV._forcedLocale;
            FV._forcedLocale = 'uz';
            try {
                var data = R.build(item, script);
                return [reportHtml(data, toolbar, qr), data];
            } finally {
                FV._forcedLocale = saved;
            }
        });
    }

    FV.on('GET', 'admin.real-estates.report', function (p, q) {
        var item = find(p.id);
        var script = scriptOf(q), qr = qrOf(q);
        var active = script || R.values(item).script;
        var link = function (changes) {
            var params = Object.assign(query(script, qr), changes);
            Object.keys(params).forEach(function (k) { if (params[k] === null) delete params[k]; });
            return reportRoute('admin.real-estates.report', item, params);
        };
        var toolbar = {
            preparing: __('Preparing the report…'),
            print: __('Print / save as PDF'),
            download: { label: __('Download PDF'), url: reportRoute('admin.real-estates.report.pdf', item, query(script, qr)) },
            scripts: [
                { label: 'Lotin', url: link({ script: 'latn' }), active: active === 'latn' },
                { label: 'Кирилл', url: link({ script: 'cyrl' }), active: active === 'cyrl' }
            ].concat(FV.PublicSite.enabled() ? [
                { label: __('With QR codes'), url: link({ qr: null }), active: qr },
                { label: __('Without QR codes'), url: link({ qr: 0 }), active: !qr }
            ] : []),
            edit: FV.can('edit-valuation', item) ? { label: __('Report data'), url: reportRoute('admin.real-estates.report.edit', item) } : null,
            back: { label: __('Back'), url: FV.route('admin.real-estates.show', item.id) }
        };
        return render(item, script, qr, toolbar).then(function (r) {
            FV.Activity.record('printed', TABLE, item, { document: 'report', script: r[1].s.script });
            return { document: r[0] };
        });
    });

    /* Without a PDF printer the report opens with the print dialog instead (as the original does without Chromium). */
    FV.on('GET', 'admin.real-estates.report.pdf', function (p, q) {
        FV.throttle('real-estates.report.pdf', 20, 1);
        var item = find(p.id);
        return FV.redirect(reportRoute('admin.real-estates.report', item, Object.assign(query(scriptOf(q), qrOf(q)), { autoprint: 1 })));
    });

    /* ------------------------------------------------------------------ */
    /* admin/real-estates/report-form.blade.php                            */
    /* ------------------------------------------------------------------ */

    function labels() {
        return {
            script: __('Alphabet of the report'), report_date: __('Report date'), letter_number: __('Cover letter number'),
            value_type: __('Type of value'), currency_text: __('Currency of the valuation'), use_period: __('Period of use of the results'),
            report_format: __('Report format'), intended_users: __('Intended users'), deadline: __('Time to complete the work'),
            initial_info: __('Initial information provided by the customer'), special_assumptions: __('Important and special assumptions'),
            limiting_conditions: __('Limiting conditions'), use_restrictions: __('Restrictions on the use of the report'),
            'function': __('Functional purpose'), ownership_form: __('Form of ownership'), rights: __('Rights being valued'),
            rights_basis: __('Document establishing the right'), land_rights: __('Rights to the land plot'),
            encumbrances: __('Encumbrances and restrictions'), ecology: __('Environmental risks'),
            development: __('Development plans'),
            land_category: __('Permitted use'), geology: __('Engineering geology'),
            hydrogeology: __('Hydrogeology'), topography: __('Topography'),
            land_improvements: __('Improvements of the plot'), land_hbu: __('Use the value corresponds to'),
            building_volume: __('Building volume, m³'), completion: __('Construction completed, %'), foundation: __('Foundation'),
            walls: __('Walls'), roof_cover: __('Roof covering'), roof_slab: __('Roof slab'), floor_type: __('Floor covering'),
            windows_doors: __('Windows and doors'), repair: __('Repair condition'), architecture: __('Architectural style'),
            landscaping: __('Landscaping'), surroundings: __('Surrounding buildings'), convertibility: __('Possibility of changing the use'),
            reason_comparative: __('Comparative approach: applied or not, and why'), reason_cost: __('Cost approach: applied or not, and why'),
            reason_income: __('Income approach: applied or not, and why'), hbu_conclusion: __('Conclusion on the highest and best use')
        };
    }

    /** admin/real-estates/_report-field */
    function reportField(lb, name, type, value, span) {
        var list = Object.prototype.hasOwnProperty.call(R.OPTIONS, name) ? 'opt-' + name : null;
        if (type === 'textarea') return X.textarea({ name: name, label: lb[name], value: value, rows: 2, span: span });
        if (type === 'number') return X.field({ name: name, label: lb[name], value: value, money: true, span: span });
        return X.field({ name: name, label: lb[name], value: value, span: span, attrs: (list ? 'list="' + list + '" ' : '') + 'autocomplete="off"' });
    }
    function stepBadge(ok) {
        return ok ? '<span class="badge badge-success">' + FV.icon('check', 12) + ' ' + t('Done') + '</span>' : '<span class="badge badge-warning">' + t('To fill in') + '</span>';
    }
    function shareText(v) { v = Number(v || 0); return F.number(v, v % 1 ? 1 : 0); }

    function formPage(item) {
        var lb = labels(), values = R.values(item), steps = R.steps(item), checklist = R.checklist(item);
        var images = R.attachmentRoles(item, values);
        var scans = FV.Obj.attachments(TABLE, item).filter(function (a) { return FV.Attachment.isImage(a) || a.mime === 'application/pdf'; }).sort(function (a, b) { return a.id - b.id; });
        var companyDocuments = R.companyDocuments();
        var C2 = C.calculate(C.comparedArea(item), FV.Obj.analogs(TABLE, item), C.options(item));
        var aiAvailable = FV.Server.documents();
        var stepInfo = {
            documents: [__('Documents'), __('Passport and cadastral extract — the data is read from them'), 'scan-search'],
            object: [__('Object and rights'), __('Rights, encumbrances, land plot'), 'building'],
            inspection: [__('Inspection'), __('Date, construction, utilities, photos'), 'camera'],
            analogs: [__('Market and analogues'), __('Comparable offers and adjustments'), 'scale'],
            approaches: [__('Approaches and value'), __('Reasons, weights and the final value'), 'calculator'],
            report: [__('Report'), __('Alphabet, numbers, appendices, readiness'), 'scroll-text']
        };
        var presets = {
            panel: __('Panel apartment block'), brick: __('Brick apartment block'), monolith: __('New monolithic building'),
            house: __('Private house'), office: __('Office or commercial building'), warehouse: __('Warehouse or industrial building')
        };
        var criteria = [
            __('Reliability and sufficiency of the data used'), __('Ability to take into account the price factors of the object'),
            __('Ability to reflect the real intentions of buyers and sellers'), __('Correspondence to the type of value')
        ];
        var applied = FV.Obj.approachList(item);
        var keys = Object.keys(steps);
        var done = keys.filter(function (k) { return steps[k]; }).length;
        var guessDocument = function (file) { return /pasport|passport|паспорт|kadastr|кадастр|guvohnoma|гувоҳнома|ko.?chirma|кўчирма|hujjat|document|scan|скан|shartnoma|id.?card/iu.test(file.name || '') || file.mime === 'application/pdf'; };
        var card = function (key, no, body) {
            return X.card({ title: no + ' · ' + stepInfo[key][0], icon: stepInfo[key][2], 'class': 'prep-step', attrs: 'id="step-' + key + '" data-step="' + key + '"', actions: stepBadge(steps[key]) }, body);
        };
        var field = function (name, type, span) { return reportField(lb, name, type, values[name] === undefined ? null : values[name], span); };
        var thumb = function (file) { return '<img data-attachment="' + file.id + '" alt="' + e(file.name) + '" loading="lazy">'; };

        var h = '<div class="prep">\n<aside class="prep-steps" aria-label="' + t('Steps') + '">' +
            '<div class="prep-progress"><span>' + t(':done of :total steps done', { done: done, total: keys.length }) + '</span><i style="--p: ' + phpRound(done / keys.length * 100) + '%"></i></div><ol>';
        keys.forEach(function (key, i) {
            h += '<li' + ' class="' + (steps[key] ? 'is-done' : '') + '"' + '><a href="#step-' + key + '" data-step-link="' + key + '">' +
                '<span class="prep-num">' + (steps[key] ? FV.icon('check', 14) : (i + 1)) + '</span>' +
                '<span><strong>' + e(stepInfo[key][0]) + '</strong><small>' + e(stepInfo[key][1]) + '</small></span></a></li>';
        });
        h += '</ol></aside>\n<div class="prep-main">';

        /* 1. Documents */
        var owner = FV.Obj.owner(TABLE, item);
        var docs = '<div class="prep-two">' +
            '<form method="post" action="' + FV.route('admin.attachments.store') + '" enctype="multipart/form-data" data-upload>' +
            X.hidden('type', FV.MORPH[TABLE]) + X.hidden('id', item.id) +
            '<label class="dropzone" data-dropzone>' + FV.icon('upload', 22) +
            '<span><strong>' + t('Upload scans or photos') + '</strong> ' + t('or drag them here') + '</span>' +
            '<span class="faint">' + t('ID card (both sides), cadastral extract, technical passport, photos of the object') + '</span>' +
            '<input type="file" name="files[]" multiple accept=".pdf,.jpg,.jpeg,.png,.webp" data-upload-input></label>' +
            FV.errorP('files') + FV.errorP('files.*') + '</form>' +
            '<form method="post" action="' + FV.route('admin.real-estates.documents.read', item.id) + '" class="doc-ai">' +
            '<p class="analog-tool-title">' + FV.icon('sparkles', 18) + ' ' + t('Fill in from the documents') + '</p>';
        if (!scans.length) {
            docs += '<p class="field-hint">' + t('Upload the passport and the cadastral extract first.') + '</p>';
        } else {
            docs += '<div class="doc-ai-files">';
            scans.forEach(function (file) {
                docs += '<label class="doc-ai-file"><input type="checkbox" name="files[]" value="' + file.id + '"' + (guessDocument(file) ? ' checked' : '') + '>' +
                    (FV.Attachment.isImage(file) ? thumb(file) : '<span class="doc-read-pdf">' + FV.icon('file-text', 22) + '</span>') +
                    '<small title="' + e(file.name) + '">' + e(file.name) + '</small></label>';
            });
            docs += '</div>';
        }
        docs += '<p class="field-hint">' + (aiAvailable
            ? t('AI reads the owner (name, PINFL, passport) and the object (cadastral number, areas, address, rights) from the chosen files. You check every value before it is saved. The files are sent to Claude (Anthropic) for reading.')
            : t('Reading documents needs an AI key (ANTHROPIC_API_KEY in .env).')) + '</p>' +
            '<button class="btn btn-primary" type="submit"' + (!aiAvailable || !scans.length ? ' disabled' : '') + ' data-busy="' + t('Reading the documents…') + '">' + FV.icon('scan-search', 16) + ' ' + t('Read the documents') + '</button></form></div>' +
            '<div class="prep-facts">' +
            '<div><span>' + t('Owner') + '</span><strong>' + e(owner ? FV.Client.title(owner) : '—') + '</strong>' + (owner && owner.pinfl ? '<small>' + t('PINFL') + ' ' + e(owner.pinfl) + '</small>' : '') + '</div>' +
            '<div><span>' + t('Cadastral number') + '</span><strong>' + e(item.cadastral_number || '—') + '</strong></div>' +
            '<div><span>' + t('Total area') + '</span><strong>' + (item.total_area && Number(item.total_area) ? e(F.number(item.total_area, 2) + ' ' + __('m²')) : '—') + '</strong></div>' +
            '<div><span>' + t('Location') + '</span><strong>' + e(FV.Obj.locationLine(item) || '—') + '</strong></div>' +
            '<a class="btn btn-sm" href="' + FV.route('admin.real-estates.edit', item.id) + '">' + FV.icon('pencil', 14) + ' ' + t('Edit the object') + '</a></div>';
        h += card('documents', 1, docs);

        h += '<form method="post" action="' + FV.route('admin.real-estates.report.update', item.id) + '" id="report-form" class="form-layout" data-report-form>' +
            X.method('put') + '<input type="hidden" name="step" value="" data-current-step>';

        /* 2. Object and rights */
        var obj = '<div class="form-grid prep-grid">';
        [['function', 4], ['ownership_form', 4], ['rights', 4], ['land_rights', 4], ['encumbrances', 4], ['rights_basis', 4], ['ecology', 4], ['development', 8]].forEach(function (x) { obj += field(x[0], 'text', x[1]); });
        obj += '</div><details class="prep-more"><summary>' + t('Land plot') + '</summary><div class="form-grid prep-grid">';
        ['land_category', 'geology', 'hydrogeology', 'topography', 'land_improvements', 'land_hbu'].forEach(function (n) { obj += field(n, 'text', 4); });
        obj += '</div></details>';
        var surveyKeys = Survey.keys(TABLE);
        var surveyAnswers = Object.assign({}, Survey.defaults(TABLE, item), values.survey && typeof values.survey === 'object' ? values.survey : {});
        var surveyNone = surveyKeys.filter(function (k) { return Survey.OPTIONS[k] && Survey.OPTIONS[k].indexOf('Mavjud emas') >= 0; });
        obj += '<details class="prep-more" id="survey"' + (values.survey && Object.keys(values.survey).length ? ' open' : '') + '><summary>' + t('Customer questionnaire') + '</summary>' +
            '<p class="field-hint">' + t('What the customer states about the object: printed with the contract for the customer to sign (an empty answer is written by hand) and listed in the report.') + '</p><div class="qa-list">';
        surveyKeys.forEach(function (k) {
            obj += '<label class="qa-row" for="survey-' + k + '-input"><span class="qa-question">' + t(Survey.QUESTIONS[k][1]) + '</span>' +
                '<input class="input" id="survey-' + k + '-input" name="survey[' + k + ']" value="' + e(FV.old('survey.' + k, surveyAnswers[k] === undefined ? null : surveyAnswers[k])) + '" maxlength="1000" autocomplete="off"' + (Survey.OPTIONS[k] ? ' list="survey-' + k + '"' : '') + '>' +
                (FV.errors.has('survey.' + k) ? '<span class="field-error">' + e(FV.errors.first('survey.' + k)) + '</span>' : '') + '</label>';
        });
        obj += '</div>';
        if (surveyNone.length) {
            obj += '<button type="button" class="btn btn-sm qa-none" data-fill-empty=\'' + FV.bladeJson(surveyNone.map(function (k) { return 'survey[' + k + ']'; })) + '\' data-fill-value="Mavjud emas">' +
                FV.icon('check', 14) + ' ' + t('“None” where pledge, disputes, alterations and debts are empty') + '</button>';
        }
        Object.keys(Survey.OPTIONS).forEach(function (k) {
            obj += '<datalist id="survey-' + k + '">' + Survey.OPTIONS[k].map(function (o) { return '<option value="' + e(o) + '">'; }).join('') + '</datalist>';
        });
        obj += '</details>';
        h += card('object', 2, obj);

        /* 3. Inspection */
        var residential = item.kind === 'residential', topSpan = residential ? 3 : 4;
        var ins = '<div class="form-grid prep-grid" style="margin-bottom: 14px">' +
            X.field({ name: 'valuation_date', type: 'date', label: __('Valuation date'), value: item.valuation_date ? FV.date.day(item.valuation_date) : null, span: topSpan });
        if (residential) ins += X.field({ name: 'living_area', label: __('Living area'), value: item.living_area, money: true, suffix: __('m²'), span: topSpan });
        ins += X.field({ name: 'rooms', type: 'number', label: __('Rooms'), value: item.rooms, span: topSpan, attrs: 'min="0"' }) +
            X.field({ name: 'condition', label: __('Technical condition'), value: item.condition, span: topSpan, attrs: 'list="conditions"' }) +
            '<datalist id="conditions"><option value="' + t('Excellent') + '"><option value="' + t('Good') + '"><option value="' + t('Satisfactory') + '"><option value="' + t('Needs repair') + '"></datalist></div>' +
            '<div class="preset-bar">' + X.field({ name: 'inspection_date', type: 'date', label: __('Inspection date'), value: item.inspection_date ? FV.date.day(item.inspection_date) : null, span: 12 }) +
            '<div class="field"><label for="preset">' + t('Fill in by building type') + '</label><div class="preset-pick">' +
            '<select class="input" id="preset" data-presets=\'' + FV.bladeJson(R.PRESETS) + '\'><option value="">' + t('Choose…') + '</option>' +
            Object.keys(presets).map(function (k) { return '<option value="' + k + '">' + e(presets[k]) + '</option>'; }).join('') + '</select>' +
            '<button class="btn" type="button" data-preset-apply>' + FV.icon('sparkles', 16) + ' ' + t('Fill in') + '</button></div>' +
            '<p class="field-hint">' + t('Fills the construction fields with typical values; correct what differs.') + '</p></div></div>' +
            '<div class="form-grid prep-grid">';
        ['foundation', 'walls', 'roof_slab', 'roof_cover', 'floor_type', 'windows_doors', 'repair', 'architecture', 'landscaping', 'surroundings'].forEach(function (n) { ins += field(n, 'text', 4); });
        ins += '<div class="field span-4"><label for="f-building_volume">' + e(lb.building_volume) + '</label><div class="volume-pick">' +
            '<input class="input" id="f-building_volume" name="building_volume" value="' + e(FV.old('building_volume', values.building_volume)) + '" inputmode="decimal">' +
            '<input class="input" type="number" step="0.1" min="2" max="20" value="3" aria-label="' + t('Ceiling height, m') + '" title="' + t('Ceiling height, m') + '" data-volume-height>' +
            '<button class="btn btn-icon" type="button" data-volume data-area="' + (Number(item.total_area) || 0) + '" title="' + t('Area × ceiling height') + '" aria-label="' + t('Area × ceiling height') + '">' + FV.icon('calculator', 16) + '</button></div></div>' +
            field('completion', 'number', 4) + field('convertibility', 'text', 12) + '</div>' +
            '<h3 class="sub-title">' + t('Utilities and amenities') + '</h3><input type="hidden" name="features_shown" value="1"><div class="check-grid">';
        var oldFeatures = FV.old('features', item.features || []);
        oldFeatures = Array.isArray(oldFeatures) ? oldFeatures : Object.values(oldFeatures || {});
        FV.Enum.RealEstateFeature.cases.forEach(function (f) {
            ins += '<label class="check"><input type="checkbox" name="features[]" value="' + f + '"' + (oldFeatures.indexOf(f) >= 0 ? ' checked' : '') + '>' +
                '<span class="check-box">' + FV.icon('check', 14) + '</span><span>' + e(FV.Enum.RealEstateFeature.label(f)) + '</span></label>';
        });
        ins += '</div>';
        var act = FV.mergeDeep(Act.defaults(), values.act && typeof values.act === 'object' ? values.act : {});
        var conditions = {};
        Object.keys(Act.CONDITIONS).forEach(function (k) { conditions[k] = [Act.CONDITIONS[k][0], Act.CONDITIONS[k][1]]; });
        ins += '<h3 class="sub-title">' + t('Inspection act') + '</h3>' +
            '<p class="field-hint" style="margin-bottom: 10px">' + t('The technical condition and the physical wear of each structural element as seen at the inspection. The wear of the building is the average weighted by the shares of the elements in its cost (typical shares of a brick building; correct them for other buildings).') + '</p>' +
            '<div class="form-grid">' + X.field({ name: 'act[participants]', label: __('Present at the inspection'), value: act.participants, span: 12, attrs: 'placeholder="' + t('e.g. the owner Xodjayeva X.M., the appraiser Saydaliyev A.I.') + '"' }) + '</div>' +
            '<div class="table-wrap"><table class="table act-table" data-act data-conditions=\'' + FV.bladeJson(conditions) + '\'><thead><tr><th>' + t('Structural element') + '</th><th>' + t('Description') + '</th><th>' + t('Technical condition') + '</th><th class="num">' + t('Share, %') + '</th><th class="num">' + t('Wear, %') + '</th></tr></thead><tbody>';
        Object.keys(Act.ELEMENTS).forEach(function (k) {
            var E = Act.ELEMENTS[k], el = act.elements[k] || {}, describedBy = E[2];
            var wearSet = el.wear !== undefined && el.wear !== null;
            var selected = FV.old('act.elements.' + k + '.condition', el.condition || (wearSet ? Act.conditionFor(Number(el.wear)) : null));
            ins += '<tr data-act-row><td>' + t(E[3]) + '</td><td>' + (describedBy
                ? '<span class="muted">' + e(values[describedBy] || '—') + '</span>'
                : '<input class="input" name="act[elements][' + k + '][description]" value="' + e(FV.old('act.elements.' + k + '.description', el.description === undefined ? null : el.description)) + '" aria-label="' + t('Description') + '">') + '</td>' +
                '<td><select class="input" name="act[elements][' + k + '][condition]" aria-label="' + t('Technical condition') + '" data-act-condition><option value="">—</option>' +
                Object.keys(Act.CONDITIONS).map(function (c) { return '<option value="' + c + '"' + (selected === c ? ' selected' : '') + '>' + t(Act.CONDITIONS[c][2]) + '</option>'; }).join('') + '</select></td>' +
                '<td class="num"><input class="input" name="act[elements][' + k + '][share]" value="' + e(FV.old('act.elements.' + k + '.share', shareText(el.share === undefined ? 0 : el.share))) + '" inputmode="decimal" aria-label="' + t('Share, %') + '" data-act-share></td>' +
                '<td class="num"><input class="input" name="act[elements][' + k + '][wear]" value="' + e(FV.old('act.elements.' + k + '.wear', wearSet ? shareText(el.wear) : null)) + '" inputmode="decimal" aria-label="' + t('Wear, %') + '" data-act-wear></td></tr>';
        });
        ins += '</tbody><tfoot><tr><td colspan="3"><strong>' + t('Physical wear of the building (weighted)') + '</strong></td><td class="num" data-act-shares></td><td class="num"><strong data-act-total>—</strong></td></tr></tfoot></table></div>' +
            '<p class="field-hint" style="margin-top: 6px">' + t('Wear by condition') + ': ' + Object.keys(Act.CONDITIONS).map(function (c) { var x = Act.CONDITIONS[c]; return t(x[2]) + ' ' + x[0] + '–' + x[1] + ' %'; }).join(', ') + '</p>';
        var actError = Object.keys(FV.current.errors || {}).filter(function (k) { return k.indexOf('act.elements.') === 0; })[0];
        if (actError) ins += '<p class="field-error">' + e(FV.errors.first(actError)) + '</p>';
        ins += '<div class="form-grid" style="margin-top: 12px"><div class="field span-12"><label for="f-act-defects">' + t('Defects found') + '</label>' +
            '<textarea class="input" id="f-act-defects" name="act[defects]" rows="2" placeholder="' + t('e.g. cracks in the plaster of the bathroom, the roof leaks above the staircase') + '">' + e(FV.old('act.defects', act.defects)) + '</textarea></div></div>' +
            '<h3 class="sub-title">' + t('Photos and scans in the report') + '</h3>';
        if (!images.length) {
            ins += '<p class="field-hint">' + t('Upload photos of the object in step 1 — they are added to the report.') + '</p>';
        } else {
            ins += '<p class="field-hint" style="margin-bottom: 12px">' + t('Photos are placed four to a page, documents one to a page.') + '</p><div class="report-images">';
            images.forEach(function (x) {
                var file = x.file;
                ins += '<div class="report-image">' + thumb(file) + '<small title="' + e(file.name) + '">' + e(file.name) + '</small>' +
                    '<select class="input" name="attachments[' + file.id + ']" aria-label="' + e(file.name) + '">' +
                    '<option value="photo"' + (x.role === 'photo' ? ' selected' : '') + '>' + t('Photo of the object') + '</option>' +
                    '<option value="document"' + (x.role === 'document' ? ' selected' : '') + '>' + t('Document') + '</option>' +
                    '<option value="skip"' + (x.role === 'skip' ? ' selected' : '') + '>' + t('Not in the report') + '</option></select></div>';
            });
            ins += '</div>';
        }
        h += card('inspection', 3, ins);

        /* 4. Market and analogues */
        var an = '';
        if (applied.indexOf('comparative') < 0) {
            an += '<p class="field-hint">' + t('The comparative approach is not chosen for this object.') + '</p>';
        } else {
            an += '<div class="analog-summary">' +
                '<div class="result-box"><span>' + t('Analogues used') + '</span><strong>' + C2.count + '</strong></div>' +
                '<div class="result-box"><span>' + t('Weighted price per m²') + '</span><strong>' + (C2.price_m2 ? e(F.money(phpRound(C2.price_m2))) : '—') + '</strong></div>' +
                '<div class="' + ((C2.variation || 0) > 33 ? 'result-box is-warning' : 'result-box') + '"><span>' + t('Spread of analogues') + '</span><strong>' + (C2.variation !== null ? e(F.number(C2.variation, 1) + ' %') : '—') + '</strong></div>' +
                '<div class="result-box is-main"><span>' + t('Value by the comparative approach') + '</span><strong>' + (C2.value !== null ? e(F.money(C2.value)) : '—') + '</strong></div></div>' +
                '<p class="field-hint" style="margin-top: 12px">' + t('Analogues are found, read and adjusted on the object page. At least three are needed.') + '</p>';
        }
        an += '<a class="btn" href="' + FV.route('admin.real-estates.show', item.id) + '#analogs" style="margin-top: 12px">' + FV.icon('scale', 16) + ' ' + t('Go to the analogues') + '</a>';
        h += card('analogs', 4, an);

        /* 5. Approaches and value */
        var ap = '<div class="form-grid">';
        ['reason_comparative', 'reason_cost', 'reason_income', 'hbu_conclusion'].forEach(function (n) { ap += field(n, 'textarea', 12); });
        ap += '</div><h3 class="sub-title">' + t('Reconciliation of the approaches') + '</h3>' +
            '<p class="field-hint">' + t('Score each applied approach by each criterion (0–10). The weights of the approaches are the shares of their scores.') + '</p>' +
            '<div class="table-wrap"><table class="report-scores" data-scores><thead><tr><th>' + t('Criterion') + '</th>' +
            APPROACHES.map(function (a) { return '<th class="num">' + e(FV.Enum.ValuationApproach.short(a)) + '</th>'; }).join('') + '</tr></thead><tbody>';
        criteria.forEach(function (criterion, i) {
            ap += '<tr><td>' + e(criterion) + '</td>';
            APPROACHES.forEach(function (a) {
                var sv = values.scores && values.scores[i] && values.scores[i][a] !== undefined ? values.scores[i][a] : 0;
                ap += '<td class="num">' + (applied.indexOf(a) >= 0
                    ? '<input class="input" name="scores[' + i + '][' + a + ']" value="' + e(FV.old('scores.' + i + '.' + a, sv)) + '" inputmode="numeric" data-score="' + a + '" aria-label="' + e(criterion) + ' — ' + e(FV.Enum.ValuationApproach.label(a)) + '">'
                    : '<span class="faint" title="' + t('Not applied') + '">—</span>') + '</td>';
            });
            ap += '</tr>';
        });
        ap += '</tbody><tfoot><tr><td>' + t('Value by the approach') + '</td>';
        APPROACHES.forEach(function (a) {
            var v = item['value_' + a], on = applied.indexOf(a) >= 0;
            ap += '<td class="num" data-value="' + a + '" data-amount="' + (on ? Number(v || 0) : 0) + '">' + (on && v !== null && v !== undefined && v !== '' ? e(F.number(v)) : '—') + '</td>';
        });
        ap += '</tr><tr><td>' + t('Weight') + '</td>' + APPROACHES.map(function (a) { return '<td class="num strong" data-weight="' + a + '">—</td>'; }).join('') + '</tr></tfoot></table></div>' +
            '<div class="final-pick">' + X.field({ name: 'market_value', label: __('Final market value'), value: item.market_value, money: true, suffix: __('sum'), span: 12 }) +
            '<div class="final-hint"><span>' + t('Reconciled value') + ': <strong data-reconciled>—</strong></span>' +
            '<button class="btn btn-sm" type="button" data-use-reconciled>' + FV.icon('check', 14) + ' ' + t('Use it (rounded to thousands)') + '</button></div></div>';
        h += card('approaches', 5, ap);

        /* 6. Report */
        var rp = '<div class="form-grid prep-grid">' +
            X.select({ name: 'script', label: lb.script, options: { latn: 'O‘zbekcha (lotin)', cyrl: 'Ўзбекча (кирилл)' }, value: values.script, span: 4 }) +
            X.field({ name: 'report_date', type: 'date', label: lb.report_date, value: values.report_date, span: 4 });
        ['letter_number', 'value_type', 'currency_text', 'use_period', 'report_format', 'intended_users', 'deadline'].forEach(function (n) { rp += field(n, 'text', 4); });
        rp += '</div><details class="prep-more"><summary>' + t('Assumptions and restrictions') + '</summary><div class="form-grid">';
        ['initial_info', 'special_assumptions', 'limiting_conditions', 'use_restrictions'].forEach(function (n) { rp += field(n, 'textarea', 12); });
        rp += '</div></details><h3 class="sub-title">' + t('Appendices') + '</h3><div class="check-grid">';
        [['company_documents', __('Company documents (:count)', { count: companyDocuments.length })], ['include_macro', __('Macroeconomic section')], ['include_methodology', __('Description of the approaches and methods')]].forEach(function (x) {
            var on = FV.old(x[0], values[x[0]]);
            rp += '<label class="check"><input type="checkbox" name="' + x[0] + '" value="1"' + (on && on !== '0' ? ' checked' : '') + '>' +
                '<span class="check-box">' + FV.icon('check', 14) + '</span><span>' + e(x[1]) + '</span></label>';
        });
        rp += '</div><h3 class="sub-title">' + t('Readiness') + '</h3><ul class="check-list-sys report-checklist">';
        checklist.forEach(function (c) {
            rp += '<li class="' + (c[1] ? 'sys-ok' : 'sys-warn') + '">' + FV.icon(c[1] ? 'circle-check' : 'triangle-alert', 16) + '<span class="grow">' + e(c[0]) + '</span></li>';
        });
        rp += '</ul>';
        if (FV.can('admin')) {
            rp += '<p class="field-hint" style="margin-top: 10px">' + __('Company documents and the standard texts are set in :settings and :texts.', {
                settings: '<a href="' + e(FV.route('admin.settings.edit')) + '">' + e(__('Settings')) + '</a>',
                texts: '<a href="' + e(FV.route('admin.report-texts.edit')) + '">' + e(__('Report texts')) + '</a>'
            }) + '</p>';
        }
        h += card('report', 6, rp);

        h += '<div class="card form-actions"><a class="btn btn-ghost" href="' + FV.route('admin.real-estates.show', item.id) + '">' + t('Cancel') + '</a>' +
            '<button class="btn" type="submit">' + FV.icon('check', 16) + ' ' + t('Save') + '</button>' +
            '<button class="btn btn-primary" type="submit" name="then" value="open">' + FV.icon('scroll-text', 16) + ' ' + t('Save and open the report') + '</button></div></form></div></div>';
        Object.keys(R.OPTIONS).forEach(function (n) {
            h += '<datalist id="opt-' + n + '">' + R.OPTIONS[n].map(function (o) { return '<option value="' + e(o) + '">'; }).join('') + '</datalist>';
        });

        return FV.page({
            title: __('Preparing the report'), subtitle: FV.titleOf(TABLE, item), nav: 'real-estates', icon: 'scroll-text', back: FV.route('admin.real-estates.show', item.id),
            actions: '<a class="btn" href="' + FV.route('admin.real-estates.report', item.id) + '" target="_blank">' + FV.icon('eye', 16) + ' ' + t('Open the report') + '</a>',
            content: h
        });
    }

    FV.on('GET', 'admin.real-estates.report.edit', function (p) {
        var item = find(p.id);
        FV.authorize('edit-valuation', item);
        return formPage(item);
    });

    /** PHP's == between two decoded values. */
    function loose(a, b) {
        var empty = function (v) { return v === null || v === undefined || v === false || v === '' || (Array.isArray(v) && !v.length) || (v && typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length); };
        if (a === null || a === undefined || b === null || b === undefined) return empty(a) && empty(b);
        if (typeof a === 'object' && typeof b === 'object') {
            var ka = Object.keys(a), kb = Object.keys(b);
            return ka.length === kb.length && ka.every(function (k) { return Object.prototype.hasOwnProperty.call(b, k) && loose(a[k], b[k]); });
        }
        if (typeof a === 'object' || typeof b === 'object') return false;
        if (typeof a === 'boolean' || typeof b === 'boolean') return !!a === !!b && !(a === '0' || b === '0') || (String(a) === '0' && b === false) || (String(b) === '0' && a === false);
        if (FV.isNumeric(a) && FV.isNumeric(b)) return Number(a) === Number(b);
        return String(a) === String(b);
    }

    /** The act of inspection as entered, in the order of the elements; an empty share is the typical one. */
    function actOf(input) {
        var text = function (v) { return typeof v === 'string' && v.trim() !== '' ? v.trim() : null; };
        var out = { participants: text(input.participants), defects: text(input.defects), elements: {} };
        Object.keys(Act.ELEMENTS).forEach(function (k) {
            var E = Act.ELEMENTS[k];
            var el = input.elements && typeof input.elements === 'object' && input.elements[k] && typeof input.elements[k] === 'object' ? input.elements[k] : {};
            out.elements[k] = {
                condition: text(el.condition),
                share: el.share !== undefined && el.share !== null ? parseFloat(el.share) || 0 : E[1],
                wear: el.wear !== undefined && el.wear !== null ? parseFloat(el.wear) || 0 : null,
                description: E[2] === null ? text(el.description) : null
            };
        });
        return out;
    }

    FV.on('PUT', 'admin.real-estates.report.update', function (p, input) {
        var item = find(p.id);
        FV.authorize('edit-valuation', item);
        ['market_value', 'living_area'].forEach(function (k) { if (Object.prototype.hasOwnProperty.call(input, k)) input[k] = FV.RealEstate.normalize(input[k]); });
        var rules = {
            inspection_date: ['nullable', 'date', 'before_or_equal:today'],
            valuation_date: ['nullable', 'date'],
            living_area: ['nullable', 'numeric', 'min:0', 'max:9999999999'],
            rooms: ['nullable', 'integer', 'min:0', 'max:1000'],
            condition: ['nullable', 'string', 'max:255'],
            features: ['nullable', 'array'],
            'features.*': [FV.RealEstate.inRule(FV.Enum.RealEstateFeature)],
            market_value: ['nullable', 'numeric', 'min:0', 'max:999999999999999'],
            script: ['required', 'in:latn,cyrl'],
            report_date: ['required', 'date'],
            building_volume: ['nullable', 'numeric', 'min:0', 'max:10000000'],
            completion: ['nullable', 'numeric', 'min:0', 'max:100'],
            scores: ['nullable', 'array'],
            'scores.*.*': ['nullable', 'integer', 'min:0', 'max:10'],
            attachments: ['nullable', 'array'],
            'attachments.*': ['in:photo,document,skip'],
            act: ['nullable', 'array'],
            'act.participants': ['nullable', 'string', 'max:500'],
            'act.defects': ['nullable', 'string', 'max:3000'],
            'act.elements': ['nullable', 'array'],
            'act.elements.*.condition': ['nullable', 'in:' + Object.keys(Act.CONDITIONS).join(',')],
            'act.elements.*.share': ['nullable', 'numeric', 'min:0', 'max:100'],
            'act.elements.*.wear': ['nullable', 'numeric', 'min:0', 'max:100'],
            'act.elements.*.description': ['nullable', 'string', 'max:300'],
            survey: ['nullable', 'array'],
            'survey.*': ['nullable', 'string', 'max:1000']
        };
        Object.keys(R.FORM).forEach(function (step) {
            Object.keys(R.FORM[step]).forEach(function (f) {
                if (!rules[f]) rules[f] = ['nullable', 'string', 'max:' + (R.FORM[step][f] === 'textarea' ? 3000 : 500)];
            });
        });
        var decimal = function (v) { var s = String(v === null || v === undefined ? '' : v).replace(/ /g, '').replace(/,/g, '.'); return s === '' ? null : s; };
        input.building_volume = decimal(input.building_volume);
        input.completion = decimal(input.completion);
        if (input.act && typeof input.act === 'object' && input.act.elements && typeof input.act.elements === 'object') {
            Object.keys(input.act.elements).forEach(function (k) {
                var el = input.act.elements[k];
                if (el && typeof el === 'object') { el.share = decimal(el.share); el.wear = decimal(el.wear); }
            });
        }
        var data;
        try {
            data = FV.validate(input, rules, FV.RealEstate.attributeNames());
        } catch (err) {
            if (err && err.errors) return FV.back().withErrors(err.errors).withInput();
            throw err;
        }

        var defaults = R.defaults(item);
        var managed = [];
        Object.keys(R.FORM).forEach(function (step) { managed = managed.concat(Object.keys(R.FORM[step])); });
        managed = managed.concat(['scores', 'attachments', 'company_documents', 'include_macro', 'include_methodology', 'act', 'survey']);
        var old = item.report && typeof item.report === 'object' ? item.report : {};
        var report = {};
        Object.keys(old).forEach(function (k) { if (managed.indexOf(k) < 0) report[k] = old[k]; });
        Object.keys(R.FORM).forEach(function (step) {
            Object.keys(R.FORM[step]).forEach(function (f) {
                var v = data[f] === undefined ? null : data[f];
                if (typeof v === 'string') v = FV.phpTrim(v);
                var def = defaults[f] === undefined || defaults[f] === null ? '' : defaults[f];
                if (v !== null && v !== '' && String(v) !== String(def)) report[f] = v;
            });
        });

        var scores = R.CRITERIA.map(function (c, i) {
            var row = {};
            APPROACHES.forEach(function (a) { var v = data.scores && data.scores[i] && data.scores[i][a]; row[a] = parseInt(v, 10) || 0; });
            return row;
        });
        if (JSON.stringify(scores) !== JSON.stringify(defaults.scores)) report.scores = scores;

        var ids = FV.Obj.attachments(TABLE, item).map(function (a) { return a.id; });
        var roles = {};
        var given = data.attachments && typeof data.attachments === 'object' ? data.attachments : {};
        Object.keys(given).forEach(function (id) { if (ids.indexOf(Number(id)) >= 0 && /^\d+$/.test(id)) roles[id] = given[id]; });
        report.attachments = roles;
        ['company_documents', 'include_macro', 'include_methodology'].forEach(function (flag) { report[flag] = FV.bool(input[flag]); });
        if (data.act !== undefined && data.act !== null) {
            var act = actOf(data.act);
            if (JSON.stringify(act) !== JSON.stringify(Act.defaults())) report.act = act;
        }
        else if (old.act !== undefined && old.act !== null) report.act = old.act;
        if (Object.prototype.hasOwnProperty.call(input, 'survey')) {
            var answers = data.survey && typeof data.survey === 'object' ? data.survey : {};
            var known = Survey.defaults(TABLE, item), survey = {}, any = false;
            Survey.keys(TABLE).forEach(function (k) {
                var answer = FV.phpTrim(answers[k] === null || answers[k] === undefined ? '' : String(answers[k]));
                if (answer !== '' && answer !== (known[k] === undefined ? null : known[k])) { survey[k] = answer; any = true; }
            });
            if (any) report.survey = survey;
        } else if (old.survey !== undefined && old.survey !== null) {
            report.survey = old.survey;
        }

        // Fields of the object itself (logged as ordinary changes); unticked boxes send nothing, hence "features_shown".
        var objectFields = {};
        ['inspection_date', 'valuation_date', 'living_area', 'rooms', 'condition', 'market_value'].forEach(function (f) {
            if (Object.prototype.hasOwnProperty.call(input, f)) objectFields[f] = data[f] === undefined ? null : data[f];
        });
        ['living_area', 'market_value', 'rooms'].forEach(function (f) { if (Object.prototype.hasOwnProperty.call(objectFields, f) && objectFields[f] !== null) objectFields[f] = Number(objectFields[f]); });
        if (FV.bool(input.features_shown)) objectFields.features = (Array.isArray(data.features) ? data.features : data.features ? Object.values(data.features) : []).slice();
        FV.DB.update(TABLE, item, objectFields);

        var changes = {};
        Object.keys(old).concat(Object.keys(report).filter(function (k) { return !Object.prototype.hasOwnProperty.call(old, k); })).forEach(function (k) {
            var a = old[k] === undefined ? null : old[k], b = report[k] === undefined ? null : report[k];
            if (!loose(a, b)) changes['report.' + k] = { old: a, 'new': b };
        });
        FV.DB.muteWhile(function () { FV.DB.update(TABLE, item, { report: report }); });
        if (Object.keys(changes).length) FV.Activity.record('updated', TABLE, item, changes);

        if (input.then === 'open') return FV.redirect(FV.route('admin.real-estates.report', item.id));
        var step = Object.keys(R.steps(item)).indexOf(input.step) >= 0 ? '#step-' + input.step : '';
        return FV.redirect(FV.route('admin.real-estates.report.edit', item.id) + step).with('status', __('Changes saved.'));
    });

    /* ------------------------------------------------------------------ */
    /* DocumentReadController: the AI reads the passport and the cadastral  */
    /* extract, the appraiser checks every value and chooses what is saved */
    /* ------------------------------------------------------------------ */

    /** Object fields that can be taken from the documents. */
    var OBJECT_FIELDS = ['cadastral_number', 'total_area', 'living_area', 'useful_area', 'land_area', 'built_up_area', 'floors_total', 'floor', 'rooms', 'year_built', 'address'];
    var DECIMALS = ['total_area', 'useful_area', 'living_area', 'land_area', 'built_up_area'];
    function docKey(item) { return 'documents.real_estate.' + item.id; }

    /** Whose data the documents hold: the linked owner, an existing client with the same PINFL or passport, or a new client. */
    function docOwner(item, person) {
        var linked = FV.Obj.withRole(TABLE, item, 'owner');
        if (linked) return { client: linked, mode: 'linked' };
        var existing = null;
        if (person.pinfl) existing = FV.DB.all('clients').filter(function (c) { return c.pinfl === person.pinfl; })[0] || null;
        if (!existing && person.passport_series && person.passport_number) {
            existing = FV.DB.all('clients').filter(function (c) { return c.passport_series === person.passport_series && c.passport_number === person.passport_number; })[0] || null;
        }
        return existing ? { client: existing, mode: 'existing' } : { client: null, mode: 'new' };
    }

    function scansOf(item, ids) {
        return FV.DB.all('attachments').filter(function (a) {
            return a.attachable_type === FV.MORPH[TABLE] && a.attachable_id === item.id && ids.indexOf(a.id) >= 0;
        }).sort(function (a, b) { return a.id - b.id; });
    }

    FV.on('POST', 'admin.real-estates.documents.read', function (p, input) {
        FV.throttle('real-estates.documents.read', 10, 1);
        var item = find(p.id);
        FV.authorize('edit-valuation', item);
        var data = FV.validate(input, { files: ['required', 'array', 'min:1', 'max:6'], 'files.*': ['integer'] }, { files: FV.__('Documents') });
        if (!FV.Server.documents()) return FV.back().with('error', FV.__('Reading documents needs an AI key (ANTHROPIC_API_KEY in .env).'));

        var ids = (Array.isArray(data.files) ? data.files : Object.values(data.files)).map(Number);
        var attachments = scansOf(item, ids).filter(function (a) { return /^image\//.test(String(a.mime || '')) || a.mime === 'application/pdf'; });
        if (!attachments.length) return FV.back().with('error', FV.__('Choose scans of documents (images or PDF).'));

        return Promise.all(attachments.slice(0, 6).map(function (a) {
            return FV.Files.get(FV.Attachment.key(a)).then(function (blob) { return blob ? { name: a.name, mime: a.mime, blob: blob } : null; });
        })).then(function (list) {
            return FV.DocumentData.files(list.filter(Boolean));
        }).then(FV.Server.readDocuments).then(function (result) {
            FV.Activity.record('documents_read', TABLE, item, { files: attachments.map(function (a) { return a.name; }) });
            FV.Session.put(docKey(item), { files: attachments.map(function (a) { return a.id; }), result: result });
            return FV.redirect(FV.route('admin.real-estates.documents.review', item.id));
        }, function (err) {
            console.error(err);
            return FV.back().with('error', FV.__('The documents could not be read: :reason', { reason: FV.Server.reason(err).slice(0, 200) }));
        });
    });

    FV.on('GET', 'admin.real-estates.documents.review', function (p) {
        var item = find(p.id);
        FV.authorize('edit-valuation', item);
        var session = FV.Session.get(docKey(item));
        if (!session) return FV.redirect(FV.route('admin.real-estates.report.edit', item.id));
        return reviewPage(item, session);
    });

    function reviewPage(item, session) {
        var result = session.result, person = result.person, property = result.property;
        var owner = docOwner(item, person);
        var place = FV.DocumentData.place(property.region, property.district);
        var files = scansOf(item, session.files);
        var kinds = {
            id_card: __('ID card'), passport: __('Passport'), cadastral_extract: __('Cadastral extract'),
            technical_passport: __('Technical passport'), contract: __('Contract'), photo: __('Photo'), other: __('Other')
        };
        var personLabels = [
            ['last_name', __('Last name')], ['first_name', __('First name')], ['middle_name', __('Middle name')], ['birth_date', __('Date of birth')],
            ['pinfl', __('PINFL')], ['passport_series', __('Passport series')], ['passport_number', __('Passport number')],
            ['passport_issued_by', __('Issued by')], ['passport_issued_at', __('Date of issue')], ['address', __('Address')]
        ];
        var objectLabels = [
            ['cadastral_number', __('Cadastral number')], ['total_area', __('Total area')], ['living_area', __('Living area')],
            ['useful_area', __('Useful area')], ['land_area', __('Land area')], ['built_up_area', __('Built-up area')], ['floors_total', __('Number of floors')], ['floor', __('Floor')],
            ['rooms', __('Rooms')], ['year_built', __('Year built')], ['address', __('Address')]
        ];
        var dmy = function (v) { var d = FV.date.parse(v); return d ? FV.date.format(d, 'd.m.Y') : v; };
        var show = function (v) { return FV.filled(v) ? String(v) : null; };
        var dateOf = function (v) { return v && !isNaN(Date.parse(String(v))) ? dmy(v) : v; };
        var regionName = function (r) { return r ? FV.Region.name(r.id) : null; };
        var districtName = function (d) { return d ? FV.District.name(d.id) : null; };
        var foundPlace = [regionName(place.region), districtName(place.district)].filter(FV.filled).join(', ');
        var currentPlace = [item.region_id ? FV.Region.name(item.region_id) : null, item.district_id ? FV.District.name(item.district_id) : null].filter(FV.filled).join(', ');
        var check = function (name, label) {
            return '<label class="check check-sm"><input type="checkbox" name="' + name + '" value="1" checked' + (label ? ' aria-label="' + e(label) + '"' : '') + '><span class="check-box">' + FV.icon('check', 12) + '</span></label>';
        };

        /** _document-rows: field, value now, value in the document, and whether to take it. */
        var rows = function (group, labels, found, current) {
            var h = '<div class="table-wrap">\n    <table class="table doc-rows">\n        <thead>\n            <tr><th>' + t('Field') + '</th><th>' + t('Now') + '</th><th>' + t('In the document') + '</th><th class="doc-pick">' + t('Take') + '</th></tr>\n        </thead>\n        <tbody>';
            labels.forEach(function (l) {
                var key = l[0], label = l[1];
                var now = current(key), neu = found[key] === undefined ? null : found[key];
                var shown = typeof neu === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(neu) ? dmy(neu) : neu;
                var low = function (v) { return String(v === null || v === undefined ? '' : v).trim().toLowerCase(); };
                var differs = FV.filled(neu) && !(low(now) === low(shown) || (FV.isNumeric(now) && FV.isNumeric(neu) && Math.abs(Number(now) - Number(neu)) < 0.005));
                var cls = [FV.filled(neu) && !differs ? 'is-same' : '', !FV.filled(neu) ? 'is-missing' : ''].filter(Boolean).join(' ');
                h += '\n                <tr class="' + cls + '">' +
                    '<td class="doc-label">' + e(label) + '</td>' +
                    '<td class="faint">' + e(FV.filled(now) ? now : '—') + '</td>' +
                    '<td>' + (FV.filled(neu) ? '<strong>' + e(shown) + '</strong>' : '<span class="faint">' + t('not found') + '</span>') + '</td>' +
                    '<td class="doc-pick">' + (differs ? check(group + '[' + key + ']', label) : FV.filled(neu) ? FV.icon('circle-check', 16, 'sys-ok-icon') : '') + '</td></tr>';
            });
            return h + '\n        </tbody>\n    </table>\n</div>';
        };

        var h = '<form method="post" action="' + FV.route('admin.real-estates.documents.apply', item.id) + '" class="form-layout">' +
            '<div class="card report-help">' + FV.icon('info', 18) + '<div>' +
            '<p>' + t('Compare every value with the document. Only the ticked values are saved; values that are already the same are not changed.') + '</p>' +
            (result.notes ? '<p class="muted">' + t('Note from the reading') + ': ' + e(result.notes) + '</p>' : '') + '</div></div>';

        var filesHtml = '<div class="doc-read-files">';
        files.forEach(function (file, i) {
            var doc = result.documents.filter(function (d) { return d.file === i; })[0];
            var kind = doc ? doc.kind : null;
            filesHtml += '<a class="doc-read-file" href="' + FV.route('admin.attachments.show', file.id) + '" target="_blank">' +
                (FV.Attachment.isImage(file) ? '<img data-attachment="' + file.id + '" alt="' + e(file.name) + '" loading="lazy">' : '<span class="doc-read-pdf">' + FV.icon('file-text', 28) + '</span>') +
                '<small>' + e(file.name) + '</small>' + (kind ? '<span class="badge badge-brand">' + e(kinds[kind]) + '</span>' : '') + '</a>';
        });
        h += X.card({ title: __('Documents read'), icon: 'file-search' }, filesHtml + '</div>');

        var o = owner.client;
        var ownerHtml = '<p class="field-hint" style="margin-bottom: 12px">' + (owner.mode === 'linked'
            ? t('The owner linked to the object is updated: :name.', { name: FV.Client.title(o) })
            : owner.mode === 'existing'
                ? t('A client with the same PINFL or passport was found and is linked as the owner: :name.', { name: FV.Client.title(o) })
                : t('A new client is created and linked as the owner.')) + '</p>' +
            rows('person', personLabels, person, function (key) {
                if (!o) return null;
                return ['birth_date', 'passport_issued_at'].indexOf(key) >= 0 && o[key] ? dmy(o[key]) : show(o[key]);
            });
        if (property.owner_name && person.last_name && property.owner_name.toLowerCase().indexOf(person.last_name.toLowerCase()) < 0) {
            ownerHtml += '<p class="field-error" style="margin-top: 10px">' + t('The right holder in the extract (:name) differs from the person in the ID document — check it.', { name: property.owner_name }) + '</p>';
        }
        h += X.card({ title: __('Owner'), icon: 'user' }, ownerHtml);

        var objectHtml = rows('property', objectLabels, property, function (key) {
            var v = item[key];
            return DECIMALS.indexOf(key) >= 0 && FV.filled(v) && FV.isNumeric(v) ? Number(v).toFixed(2) : show(v);
        }) +
            '<table class="table doc-rows" style="margin-top: 0"><tbody><tr>' +
            '<td class="doc-label">' + t('Region and district') + '</td>' +
            '<td class="faint">' + e(currentPlace || '—') + '</td>' +
            '<td><strong>' + e(foundPlace || '—') + '</strong>' + (property.region || property.district ? '<span class="cell-sub">' + e([property.region, property.district].filter(FV.filled).join(', ')) + '</span>' : '') + '</td>' +
            '<td class="doc-pick">' + (foundPlace && foundPlace !== currentPlace ? check('property[place]') : '') + '</td>' +
            '</tr></tbody></table>';
        h += X.card({ title: __('Object'), icon: 'building' }, objectHtml);

        var report = item.report || {};
        var rightsHtml = rows('report', [['rights', __('Rights being valued')], ['rights_basis', __('Document establishing the right')], ['encumbrances', __('Encumbrances and restrictions')]], {
            rights: property.rights_type ? property.rights_type + (property.share ? ' (' + property.share + ')' : '') : null,
            rights_basis: property.rights_basis,
            encumbrances: property.encumbrances
        }, function (key) { return report[key] === undefined ? null : report[key]; }) +
            (property.registration_date ? '<p class="field-hint" style="margin-top: 10px">' + t('Registered on') + ': ' + e(dateOf(property.registration_date)) + '</p>' : '');
        h += X.card({ title: __('Rights (for the report)'), icon: 'scale' }, rightsHtml);

        h += '<div class="card form-actions">' +
            '<a class="btn btn-ghost" href="' + FV.route('admin.real-estates.report.edit', item.id) + '">' + t('Cancel') + '</a>' +
            '<button class="btn btn-primary" type="submit">' + FV.icon('check', 16) + ' ' + t('Save the chosen values') + '</button></div></form>';

        return FV.page({
            title: __('Data from the documents'), subtitle: FV.titleOf(TABLE, item), nav: 'real-estates', icon: 'scan-search',
            back: FV.route('admin.real-estates.report.edit', item.id), content: h
        });
    }

    FV.on('POST', 'admin.real-estates.documents.apply', function (p, input) {
        var item = find(p.id);
        FV.authorize('edit-valuation', item);
        var session = FV.Session.get(docKey(item));
        if (!session) return FV.redirect(FV.route('admin.real-estates.report.edit', item.id));
        var result = session.result;
        var chosen = function (group) {
            var g = input[group] && typeof input[group] === 'object' ? input[group] : {};
            return Object.keys(g).filter(function (k) { return FV.bool(g[k]); });
        };

        // The owner: the linked one, a client with the same PINFL, or a new client.
        var values = {};
        chosen('person').filter(function (k) { return FV.DocumentData.PERSON.indexOf(k) >= 0; }).forEach(function (k) {
            if (result.person[k] !== null && result.person[k] !== undefined) values[k] = result.person[k];
        });
        if (Object.keys(values).length) {
            var owner = docOwner(item, result.person);
            var client = owner.client;
            if (client) FV.DB.update('clients', client, values);
            else client = FV.DB.insert('clients', Object.assign({ type: 'individual' }, values));
            if (owner.mode !== 'linked') {
                var now = FV.date.now();
                FV.DB.table('client_object').push({ id: FV.DB.nextId('client_object'), client_id: client.id, object_type: FV.MORPH[TABLE], object_id: item.id, role: 'owner', created_at: now, updated_at: now });
                FV.DB.save();
            }
        }

        var property = result.property, updates = {};
        chosen('property').filter(function (k) { return OBJECT_FIELDS.indexOf(k) >= 0; }).forEach(function (k) {
            if (property[k] !== null && property[k] !== undefined) updates[k] = property[k];
        });
        if (chosen('property').indexOf('place') >= 0) {
            var place = FV.DocumentData.place(property.region, property.district);
            updates.region_id = place.region ? place.region.id : item.region_id;
            updates.district_id = place.district ? place.district.id : item.district_id;
        }

        var report = Object.assign({}, item.report || {});
        if (chosen('report').indexOf('rights') >= 0 && property.rights_type) {
            report.rights = property.rights_type + (property.share ? ' (' + property.share + ')' : '');
        }
        ['rights_basis', 'encumbrances'].forEach(function (k) {
            if (chosen('report').indexOf(k) >= 0 && property[k]) report[k] = property[k];
        });
        // Scans of documents go to the appendix one to a page, photos four to a page.
        var roles = Object.assign({}, report.attachments && typeof report.attachments === 'object' && !Array.isArray(report.attachments) ? report.attachments : {});
        result.documents.forEach(function (doc) {
            var fileId = session.files[doc.file];
            if (!fileId) return;
            roles[fileId] = doc.kind === 'photo' ? 'photo' : 'document';
            var kind = FV.DocumentData.attachmentKind(doc.kind), att = FV.DB.find('attachments', fileId);
            if (kind && att) FV.DB.update('attachments', att, { kind: kind }, { quiet: true });
        });
        report.attachments = roles;
        FV.DB.update(TABLE, item, Object.assign({}, updates, { report: report }));

        FV.Session.forget(docKey(item));
        return FV.redirect(FV.route('admin.real-estates.report.edit', item.id)).with('status', __('The data from the documents has been saved.'));
    });

    FV.RealEstateReport.html = reportHtml;
    FV.RealEstateReport.render = render;
})();
