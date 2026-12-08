/*
 * Documents of an object opened in a tab of their own: the certificate of
 * the valuation results (admin/objects/print.blade.php) and the contract
 * pack (admin/report/contract.blade.php). Each is a whole HTML document
 * with its own styles, written over the panel (FV.writeDocument).
 */
(function () {
    'use strict';
    var FV = window.FV, e = FV.e, F = FV.Format, O = FV.ObjectPages, M = FV.Modules;
    var __ = FV.__;

    /** PHP truthiness of a value read from the database (a decimal is a string such as "0.00"). */
    function truthy(v) { return v !== null && v !== undefined && v !== '' && v !== false && v !== 0 && v !== '0'; }

    /** RealEstateController::facts() */
    function realEstateFacts(item) {
        var m2 = ' ' + __('m²');
        var area = function (v) { return truthy(v) ? F.number(v, 2) + m2 : null; };
        var ppm = truthy(item.market_value) && Number(item.total_area) > 0 ? Math.round(Number(item.market_value) / Number(item.total_area) * 100) / 100 : null;
        return [
            [__('Object type'), item.kind ? FV.Enum.RealEstateKind.label(item.kind) : null],
            [__('Object name'), item.name],
            [__('Cadastral number'), item.cadastral_number],
            [__('Total area'), area(item.total_area)],
            [__('Useful area'), area(item.useful_area)],
            [__('Living area'), area(item.living_area)],
            [__('Land area'), area(item.land_area)],
            [__('Built-up area'), area(item.built_up_area)],
            [__('Rooms'), item.rooms],
            [__('Floor'), truthy(item.floor) ? item.floor + (truthy(item.floors_total) ? ' / ' + item.floors_total : '') : (truthy(item.floors_total) ? __('Floors: :n', { n: item.floors_total }) : null)],
            [__('Year built'), item.year_built],
            [__('Wall material'), item.wall_material],
            [__('Technical condition'), item.condition],
            [__('Price per m²'), ppm ? F.money(ppm) : null],
            [__('Cadastral or book value'), item.cadastral_value !== null && item.cadastral_value !== undefined ? F.money(item.cadastral_value) : null],
            [__('Landmark (massif, neighbourhood)'), item.landmark]
        ];
    }
    function facts(mod, item) { return mod.table === 'real_estates' ? realEstateFacts(item) : O.facts(mod, item); }
    FV.objectFacts = facts;

    /** ValuationObject::verifyUrl() */
    FV.verifyUrl = function (item) { return location.origin + '/verify?code=' + encodeURIComponent(item.verify_code || ''); };

    /* ------------------------------------------------------------------ */
    /* The certificate of the valuation results                            */
    /* ------------------------------------------------------------------ */

    var PRINT_CSS = [
        "        @page { size: A4; margin: 16mm 14mm; }",
        "        * { box-sizing: border-box; }",
        "        body { margin: 0; font-family: 'Manrope', Arial, sans-serif; font-size: 12.5px; line-height: 1.5; color: #111827; background: #e5e7eb; }",
        "        .sheet { width: 210mm; min-height: 297mm; margin: 24px auto; padding: 16mm 14mm; background: #fff; box-shadow: 0 10px 40px rgba(0,0,0,.12); }",
        "        .toolbar { position: sticky; top: 0; display: flex; justify-content: center; gap: 8px; padding: 12px; background: #111827; }",
        "        .toolbar button, .toolbar a { padding: 8px 16px; border: 0; border-radius: 8px; background: #4f46e5; color: #fff; font: inherit; font-weight: 700; cursor: pointer; text-decoration: none; }",
        "        .toolbar a { background: #374151; }",
        "        header { display: flex; justify-content: space-between; gap: 20px; padding-bottom: 14px; border-bottom: 2px solid #4f46e5; }",
        "        .brand { display: flex; gap: 12px; align-items: center; }",
        "        .brand strong { display: block; font-size: 18px; letter-spacing: .1em; text-transform: uppercase; }",
        "        .brand small { display: block; color: #6b7280; }",
        "        .company { text-align: right; color: #4b5563; font-size: 11.5px; }",
        "        h1 { margin: 22px 0 4px; font-family: 'Lora', Georgia, serif; font-size: 22px; text-align: center; }",
        "        .subtitle { text-align: center; color: #4b5563; margin: 0 0 18px; }",
        "        h2 { margin: 18px 0 8px; font-size: 13px; text-transform: uppercase; letter-spacing: .06em; color: #4338ca; }",
        "        table { width: 100%; border-collapse: collapse; }",
        "        td, th { padding: 6px 8px; border: 1px solid #d1d5db; vertical-align: top; text-align: left; }",
        "        th { background: #f9fafb; font-size: 11px; text-transform: uppercase; letter-spacing: .04em; color: #4b5563; }",
        "        .facts td:first-child { width: 38%; color: #4b5563; background: #fafafa; }",
        "        .r { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }",
        "        .total { margin-top: 16px; padding: 14px 16px; border: 2px solid #4f46e5; border-radius: 10px; display: flex; justify-content: space-between; align-items: center; gap: 16px; }",
        "        .total span { font-weight: 700; text-transform: uppercase; letter-spacing: .04em; }",
        "        .total strong { font-size: 20px; font-variant-numeric: tabular-nums; }",
        "        .bottom { display: flex; justify-content: space-between; gap: 24px; margin-top: 28px; align-items: flex-end; }",
        "        .sign p { margin: 0 0 22px; }",
        "        .sign .line { display: inline-block; min-width: 180px; border-bottom: 1px solid #111; }",
        "        .qr-box { text-align: center; font-size: 10.5px; color: #4b5563; }",
        "        .qr-box .qr { width: 110px; height: 110px; margin: 0 auto 6px; }",
        "        .qr-box .qr svg { width: 100%; height: 100%; }",
        "        .code { font-family: ui-monospace, Menlo, Consolas, monospace; font-weight: 700; color: #111; font-size: 12px; }",
        "        .note { margin-top: 18px; font-size: 10.5px; color: #6b7280; }",
        "        @media print {",
        "            body { background: #fff; }",
        "            .toolbar { display: none; }",
        "            .sheet { width: auto; min-height: 0; margin: 0; padding: 0; box-shadow: none; }",
        "        }"
    ].join('\n');

    function printPage(mod, item) {
        var S = function (k) { return FV.Setting.get(k); };
        var locale = FV.currentLocale();
        var isDamage = !mod.usesApproaches();
        var appraiser = item.appraiser_id ? FV.DB.find('users', item.appraiser_id) : null;
        var h = '<!DOCTYPE html>\n<html lang="' + e((FV.LOCALES[locale] || {}).html || locale) + '">\n<head>\n' +
            '    <meta charset="utf-8">\n    <meta name="viewport" content="width=device-width, initial-scale=1">\n    <meta name="robots" content="noindex, nofollow">\n' +
            '    <title>' + e(item.report_number ? __('Report') + ' № ' + item.report_number : FV.titleOf(mod.table, item)) + '</title>\n' +
            '    <link rel="stylesheet" href="css/fonts.css">\n    <style>\n' + PRINT_CSS + '\n    </style>\n</head>\n<body>\n' +
            '<div class="toolbar">\n    <button type="button" data-print>' + e(__('Print')) + '</button>\n' +
            '    <a href="' + e(FV.route(mod.routeName('show'), item.id)) + '">' + e(__('Back')) + '</a>\n</div>\n' +
            '<div class="sheet">\n    <header>\n        <div class="brand">\n            ' + FV.logoMark(44) + '\n            <div>\n' +
            '                <strong>' + e(S('name')) + '</strong>\n                <small>' + e(S('legal_name')) + '</small>\n            </div>\n        </div>\n' +
            '        <div class="company">\n            ' +
            (S('license') ? '<div>' + e(__('License')) + ': ' + e(S('license')) + '</div>' : '') + '\n            ' +
            (S('address') ? '<div>' + e(S('address')) + '</div>' : '') + '\n' +
            '            <div>' + e(S('phone')) + ' · ' + e(S('email')) + '</div>\n        </div>\n    </header>\n\n' +
            '    <h1>' + e(isDamage ? __('Certificate of damage assessment') : __('Certificate of valuation results')) + '</h1>\n' +
            '    <p class="subtitle">\n        ' + e(__('Report')) + ' № <strong>' + e(item.report_number || '—') + '</strong>\n' +
            '        · ' + e(__('Valuation date')) + ': <strong>' + e(F.date(item.valuation_date)) + '</strong>\n    </p>\n\n' +
            '    <h2>' + e(__('Object of valuation')) + '</h2>\n    <table class="facts">\n';
        facts(mod, item).forEach(function (f) {
            if (FV.filled(f[1])) h += '                <tr><td>' + e(f[0]) + '</td><td>' + e(f[1]) + '</td></tr>\n';
        });
        h += '        <tr><td>' + e(__('Location')) + '</td><td>' + e(FV.Obj.locationLine(item) || '—') + '</td></tr>\n    </table>\n\n';

        var persons = FV.Obj.clients(mod.table, item);
        if (persons.length) {
            h += '    <h2>' + e(__('Persons')) + '</h2>\n    <table>\n            <tr><th>' + e(__('Role')) + '</th><th>' + e(__('Name')) + '</th><th>' + e(__('Document')) + '</th></tr>\n';
            persons.forEach(function (p) {
                h += '                <tr><td>' + e(FV.Enum.PersonRole.label(p.role)) + '</td><td>' + e(FV.Client.title(p.client)) + '</td><td>' + e(FV.Client.document(p.client) || '—') + '</td></tr>\n';
            });
            h += '        </table>\n';
        }

        if (isDamage) {
            var lines = FV.sortBy(FV.DB.table('damage_case_items').filter(function (l) { return l.damage_case_id === item.id; }), 'sort');
            if (lines.length) {
                h += '            <h2>' + e(__('Damage calculation')) + '</h2>\n            <table>\n                <tr><th>' + e(__('Name')) + '</th><th class="r">' + e(__('Qty')) + '</th><th class="r">' + e(__('Norm-h')) + '</th><th class="r">' + e(__('Price / rate')) + '</th><th class="r">' + e(__('Amount')) + '</th></tr>\n';
                lines.forEach(function (l) {
                    h += '                    <tr>\n                        <td>' + e(l.name) + '<br><small style="color:#6b7280">' + e(FV.Enum.DamageItemType.label(l.type)) + (l.operation ? ' · ' + e(FV.Enum.RepairOperation.label(l.operation)) : '') + '</small></td>\n' +
                        '                        <td class="r">' + e(F.number(l.quantity, Number(l.quantity) % 1 ? 2 : 0)) + '</td>\n' +
                        '                        <td class="r">' + (l.hours !== null && l.hours !== undefined ? e(F.number(l.hours, 2)) : '—') + '</td>\n' +
                        '                        <td class="r">' + e(F.number(l.unit_price)) + '</td>\n' +
                        '                        <td class="r">' + e(F.number(l.amount)) + '</td>\n                    </tr>\n';
                });
                h += '                    </table>\n';
            }
            h += '        <table style="margin-top: 10px">\n' +
                '            <tr><td>' + e(__('Spare parts')) + '</td><td class="r">' + e(F.money(item.parts_total)) + '</td></tr>\n' +
                '            <tr><td>' + e(__('Wear')) + ' (' + e(F.number(item.wear_percent, 2)) + '%)</td><td class="r">−' + e(F.money(item.wear_total)) + '</td></tr>\n' +
                '            <tr><td>' + e(__('Small parts')) + '</td><td class="r">' + e(F.money(item.small_parts_total)) + '</td></tr>\n' +
                '            <tr><td>' + e(__('Repair work')) + '</td><td class="r">' + e(F.money(item.labor_total)) + '</td></tr>\n' +
                '            <tr><td>' + e(__('Paint materials')) + '</td><td class="r">' + e(F.money(item.paint_total)) + '</td></tr>\n' +
                '            <tr><td>' + e(__('Other expenses')) + '</td><td class="r">' + e(F.money(item.other_total)) + '</td></tr>\n' +
                '            <tr><td>' + e(__('Loss of commodity value')) + '</td><td class="r">' + e(F.money(item.commodity_loss)) + '</td></tr>\n        </table>\n';
        } else {
            h += '        <h2>' + e(__('Valuation')) + '</h2>\n        <table class="facts">\n' +
                '            <tr><td>' + e(__('Purpose of valuation')) + '</td><td>' + e(FV.Obj.purposeLabel(item) || '—') + '</td></tr>\n';
            FV.Obj.approachList(item).forEach(function (a) {
                var v = item['value_' + a];
                h += '                <tr><td>' + e(FV.Enum.ValuationApproach.label(a)) + '</td><td class="r" style="text-align:left">' + e(v !== null && v !== undefined ? F.money(v) : __('applied')) + '</td></tr>\n';
            });
            h += '                    </table>\n';
        }

        h += '\n    <div class="total">\n        <span>' + e(isDamage ? __('Total damage') : __('Market value')) + '</span>\n' +
            '        <strong>' + e(item.market_value !== null && item.market_value !== undefined ? F.money(item.market_value) : '—') + '</strong>\n    </div>\n\n' +
            '    <div class="bottom">\n        <div class="sign">\n            <p>' + e(__('Appraiser')) + ': <span class="line">&nbsp;</span> ' + e(appraiser ? appraiser.name : '') + '</p>\n            ' +
            (appraiser && appraiser.certificate_number ? '<p style="margin-top:-14px;color:#6b7280">' + e(__('Qualification certificate')) + ' № ' + e(appraiser.certificate_number) + '</p>' : '') + '\n' +
            '            <p>' + e(__('Director')) + ': <span class="line">&nbsp;</span> ' + e(S('director')) + '</p>\n' +
            '            <p style="color:#6b7280">' + e(__('Stamp')) + '</p>\n        </div>\n';
        if (FV.PublicSite.enabled()) {
            h += '                    <div class="qr-box">\n                <div class="qr" data-qr="' + e(FV.verifyUrl(item)) + '"></div>\n' +
                '                <div>' + e(__('Check authenticity')) + ':</div>\n                <div class="code">' + e(item.verify_code) + '</div>\n' +
                '                <div>' + e(location.hostname) + '/verify</div>\n            </div>\n';
        }
        h += '            </div>\n\n    <p class="note">' + e(__('This certificate summarises the results of the valuation report and is not a substitute for it. The authenticity of the document can be checked by scanning the QR code or entering the code on our website.')) + '</p>\n</div>\n</body>\n</html>\n';
        return h;
    }

    /* ------------------------------------------------------------------ */
    /* Helpers of PHP                                                      */
    /* ------------------------------------------------------------------ */

    var PHP_SPACE = ' \t\n\r\0\x0B';
    function phpTrim(s, chars) {
        s = String(s === null || s === undefined ? '' : s); chars = chars || PHP_SPACE;
        var a = 0, b = s.length;
        while (a < b && chars.indexOf(s[a]) >= 0) a++;
        while (b > a && chars.indexOf(s[b - 1]) >= 0) b--;
        return s.slice(a, b);
    }
    function phpRtrim(s, chars) {
        s = String(s === null || s === undefined ? '' : s); chars = chars || PHP_SPACE;
        var b = s.length;
        while (b > 0 && chars.indexOf(s[b - 1]) >= 0) b--;
        return s.slice(0, b);
    }
    FV.phpTrim = phpTrim;
    /** number_format() */
    function numberFormat(n, decimals, point, sep) {
        return FV.number_format(Number(n), decimals, point, sep);
    }
    /** round() of PHP: halves away from zero. */
    function phpRound(n, d) {
        var m = Math.pow(10, d || 0), x = Math.abs(n) * m;
        var r = Math.round(x);
        if (Math.abs(x - Math.floor(x) - 0.5) < 1e-9) r = Math.floor(x) + 1;
        return (n < 0 ? -r : r) / m;
    }
    /** json_encode() with the flags of Blade's @json (JSON_HEX_TAG|APOS|AMP|QUOT). */
    function bladeJson(v) {
        return JSON.stringify(v).replace(/[\u007f-\uffff]/g, function (c) { return '\\u' + ('0000' + c.charCodeAt(0).toString(16)).slice(-4); })
            .replace(/\//g, '\\/').replace(/</g, '\\u003C').replace(/>/g, '\\u003E').replace(/&/g, '\\u0026').replace(/'/g, '\\u0027')
            .replace(/\\"/g, '\\u0022');
    }
    FV.bladeJson = bladeJson;
    /** mb_convert_case(…, MB_CASE_TITLE) */
    function titleCase(s) {
        return String(s).toLowerCase().replace(/(^|[^\p{L}\p{M}'‘’ʻʼ`])(\p{L})/gu, function (m, a, b) { return a + b.toUpperCase(); });
    }
    function capital(s) { s = String(s); return s.charAt(0).toUpperCase() + s.slice(1); }
    function carbon(v) { return v ? FV.date.parse(v) : null; }

    /* ------------------------------------------------------------------ */
    /* NumberToWords                                                       */
    /* ------------------------------------------------------------------ */

    var NumberToWords = FV.NumberToWords = (function () {
        var ONES = ['', 'bir', 'ikki', 'uch', 'to‘rt', 'besh', 'olti', 'yetti', 'sakkiz', 'to‘qqiz'];
        var TENS = ['', 'o‘n', 'yigirma', 'o‘ttiz', 'qirq', 'ellik', 'oltmish', 'yetmish', 'sakson', 'to‘qson'];
        var SCALES = ['', 'ming', 'million', 'milliard', 'trillion'];
        function hundreds(v) {
            var parts = [];
            if (v >= 100) parts.push(ONES[Math.floor(v / 100)] + ' yuz');
            var rest = v % 100;
            if (rest >= 10) parts.push(TENS[Math.floor(rest / 10)]);
            if (rest % 10) parts.push(ONES[rest % 10]);
            return parts.join(' ');
        }
        function uz(n) {
            n = Math.trunc(Number(n));
            if (n === 0) return 'nol';
            if (n < 0) return 'minus ' + uz(-n);
            var digits = String(n), len = Math.ceil(digits.length / 3) * 3;
            while (digits.length < len) digits = '0' + digits;
            var groups = [];
            for (var i = 0; i < digits.length; i += 3) groups.push(digits.slice(i, i + 3));
            groups.reverse();
            var words = [];
            groups.forEach(function (g, scale) {
                var v = parseInt(g, 10);
                if (!v) return;
                var part = hundreds(v);
                if (SCALES[scale]) part += ' ' + SCALES[scale];
                words.unshift(part);
            });
            return words.join(' ');
        }
        return { uz: uz };
    })();

    /* ------------------------------------------------------------------ */
    /* ReportText::html()                                                  */
    /* ------------------------------------------------------------------ */

    function inline(text, script) {
        return e(script.t(text)).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    }
    function textTable(rows, script) {
        var head = rows.shift(), width = head.length;
        var numeric = function (c) { return /^[−\-+]?[\d\s.,]+%?$/u.test(c); };
        var out = '<table class="grid"><thead><tr>';
        head.forEach(function (c) { out += '<th>' + inline(c, script) + '</th>'; });
        out += '</tr></thead><tbody>';
        rows.forEach(function (row) {
            out += '<tr>';
            var cells = row.slice(0, width);
            while (cells.length < width) cells.push('');
            cells.forEach(function (c) { out += '<td' + (numeric(c) ? ' class="num"' : '') + '>' + inline(c, script) + '</td>'; });
            out += '</tr>';
        });
        return out + '</tbody></table>';
    }
    FV.ReportText.html = function (text, script) {
        text = phpTrim(String(text).replace(/\r\n|\r/g, '\n'));
        var html = [], tables = [];
        text.split(/\n\s*\n/).forEach(function (block) {
            var lines = block.split('\n').map(function (l) { return phpRtrim(l); }).filter(function (l) { return phpTrim(l) !== ''; });
            if (!lines.length) return;
            if (lines.length > 1 && lines.every(function (l) { return l.indexOf(' | ') >= 0; })) {
                var rows = lines.map(function (line) { return phpTrim(line, ' |\t').split('|').map(function (c) { return phpTrim(c); }); });
                tables.push(rows);
                html.push(textTable(rows.map(function (r) { return r.slice(); }), script));
                return;
            }
            var chart = lines.length === 1 ? /^\[(?:diagramma|диаграмма):\s*(.+)\]$/iu.exec(phpTrim(lines[0])) : null;
            if (chart) { html.push(FV.ReportChart ? (FV.ReportChart.render(chart[1], tables, script) || '') : ''); return; }
            var list = [], paragraph = [];
            var flush = function () {
                if (paragraph.length) { html.push('<p>' + paragraph.join(' ') + '</p>'); paragraph = []; }
                if (list.length) { html.push('<ul>' + list.map(function (i) { return '<li>' + i + '</li>'; }).join('') + '</ul>'); list = []; }
            };
            lines.forEach(function (line) {
                line = phpTrim(line);
                if (line.indexOf('- ') === 0 || line.indexOf('• ') === 0) {
                    if (paragraph.length) flush();
                    list.push(inline(line.slice(2), script));
                } else if (line.indexOf('## ') === 0) {
                    flush();
                    html.push('<h3>' + inline(line.slice(3), script) + '</h3>');
                } else if (line.indexOf('> ') === 0) {
                    flush();
                    html.push('<p class="formula">' + inline(line.slice(2), script) + '</p>');
                } else {
                    if (list.length) flush();
                    paragraph.push(inline(line, script));
                }
            });
            flush();
        });
        return html.join('\n');
    };

    /* ------------------------------------------------------------------ */
    /* Survey: the customer's questionnaire                                */
    /* ------------------------------------------------------------------ */

    var Survey = FV.Survey = {
        QUESTIONS: {
            use: ['Obyektdan hozirgi foydalanish', 'Current use of the object', false],
            lease: ['Ijara shartlari (ijarachi, oylik ijara haqi, muddati)', 'Lease terms (tenant, monthly rent, term)', false],
            last_repair: ["Oxirgi ta'mir (yili va turi)", 'Last repair (year and kind)', false],
            planned_works: ["Rejalashtirilgan ta'mir yoki rekonstruksiya", 'Planned repair or reconstruction', false],
            encumbrances: ['Garov, taqiq, ijara va boshqa yuklamalar', 'Pledge, arrest, lease and other encumbrances', false],
            disputes: ["Sud nizolari va uchinchi shaxslarning da'volari", 'Court disputes and claims of third parties', false],
            alterations: ["O'zboshimcha qurilish yoki qayta rejalashtirish", 'Unauthorised construction or re-planning', true],
            defects: ["Buyurtmachiga ma'lum bo'lgan kamchiliklar", 'Defects known to the customer', false],
            debts: ["Kommunal to'lovlar bo'yicha qarzdorlik", 'Debts for utilities', true],
            documents: ['Taqdim etilgan hujjatlar', 'Documents provided', false],
            contact: ["Obyektni ko'rsatadigan shaxs va uning telefoni", 'Person who shows the object, phone', false]
        },
        OPTIONS: {
            use: ["O'z ehtiyoji uchun foydalaniladi", 'Ijaraga berilgan', 'Foydalanilmaydi', "Ta'mirlanmoqda"],
            encumbrances: ['Mavjud emas', 'Bank garovida', 'Taqiq (arest) qo‘yilgan', 'Ijaraga berilgan'],
            disputes: ['Mavjud emas'],
            alterations: ['Mavjud emas', 'Qayta rejalashtirilgan (hujjatlashtirilmagan)'],
            debts: ['Mavjud emas']
        },
        keys: function (table) {
            return Object.keys(Survey.QUESTIONS).filter(function (k) { return !Survey.QUESTIONS[k][2] || table === 'real_estates'; });
        },
        defaults: function (table, item) {
            var role = function (r) { return FV.Obj.withRole(table, item, r); };
            var all = FV.Obj.clients(table, item);
            var customer = role('customer') || role('owner') || (all[0] ? all[0].client : null);
            var alias = FV.MORPH[table], kinds = [];
            FV.sortBy(FV.DB.table('attachments').filter(function (a) { return a.attachable_type === alias && a.attachable_id === item.id; }), 'id').forEach(function (a) {
                if (a.kind && kinds.indexOf(a.kind) < 0) kinds.push(a.kind);
            });
            var documents = kinds.filter(function (k) { return FV.DocumentKind.has(k) && k !== 'photo' && k !== 'other'; }).map(function (k) { return FV.DocumentKind.label(k); }).join(', ');
            var out = {};
            if (documents) out.documents = documents;
            var contact = customer ? phpTrim(FV.Client.title(customer) + (customer.phone ? ', ' + customer.phone : '')) : '';
            if (contact) out.contact = contact;
            return out;
        },
        build: function (table, item) {
            var saved = table === 'real_estates' && item.report && item.report.survey && typeof item.report.survey === 'object' ? item.report.survey : {};
            var answers = Object.assign({}, Survey.defaults(table, item));
            Object.keys(saved).forEach(function (k) { if (typeof saved[k] === 'string' && phpTrim(saved[k]) !== '') answers[k] = saved[k]; });
            return Survey.keys(table).map(function (k) { return { key: k, question: Survey.QUESTIONS[k][0], answer: answers[k] !== undefined ? answers[k] : null }; });
        }
    };

    /* ------------------------------------------------------------------ */
    /* ContractPack                                                        */
    /* ------------------------------------------------------------------ */

    var DOCUMENTS = ['contract', 'act', 'invoice', 'assignment', 'questionnaire'];

    function company() {
        var keys = ['name', 'legal_name', 'legal_name_ru', 'director', 'license', 'inn', 'oked', 'phone', 'email', 'address', 'bank_name', 'bank_account', 'bank_mfo', 'membership', 'report_city'];
        var c = {};
        keys.forEach(function (k) { c[k] = FV.Setting.get(k); });
        return c;
    }
    FV.RealEstateReport.company = company;
    FV.RealEstateReport.dative = function (name) {
        var last = String(name).trim().slice(-1).toLowerCase();
        return last === 'k' ? 'ka' : last === 'q' ? 'qa' : 'ga';
    };
    function fee(total) {
        var rate = Math.max(0, Number(FV.Setting.get('vat_rate')) || 0);
        var vat = rate > 0 ? phpRound(total * rate / (100 + rate), 2) : 0;
        return { total: total, net: phpRound(total - vat, 2), vat: vat, rate: rate };
    }
    function money(amount) { return amount === null || amount === undefined ? '—' : numberFormat(amount, 2, ',', ' '); }
    function initials(names) {
        var out = '';
        names.forEach(function (name) {
            name = phpTrim(name);
            if (name === '') return;
            var m = /^(sh|ch|ng|[og]['‘’ʻʼ`])/iu.exec(name);
            var initial = m ? m[1] : Array.from(name)[0];
            var chars = Array.from(initial);
            out += chars[0].toUpperCase() + chars.slice(1).join('').toLowerCase().replace(/['’ʻʼ`]/g, '‘') + '.';
        });
        return out;
    }
    function shortPersonName(name) {
        name = String(name === null || name === undefined ? '' : name);
        var parts = phpTrim(name).split(/\s+/u).filter(function (x, i, a) { return !(a.length === 1 && x === ''); });
        if (parts.length < 2 || name.indexOf('.') >= 0) return phpTrim(name);
        var last = titleCase(parts.shift());
        return initials(parts.slice(0, 2)) + last;
    }
    FV.shortPersonName = shortPersonName;
    function shortName(client) {
        if (!client) return '';
        if (FV.Client.isLegal(client)) return shortPersonName(client.director || '') || String(client.company_name || '');
        return initials([client.first_name, client.middle_name]) + (client.last_name || '');
    }
    function genericValues(item) {
        var done = item.completed_at ? FV.date.parse(item.completed_at) : FV.date.clock();
        return {
            report_date: FV.date.format(done, 'Y-m-d'),
            value_type: 'Bozor qiymati',
            rights: 'Mulk huquqi',
            use_period: '6 oy',
            currency_text: "O'zbek so'mi, UZS",
            special_assumptions: 'Mavjud emas',
            report_format: "Elektron ko'rinishda",
            deadline: 'Barcha hujjatlar taqdim etilgandan keyin 3 ish kuni',
            initial_info: 'Obyektga oid hujjatlar; mulk egasining shaxsini tasdiqlovchi hujjat.',
            limiting_conditions: 'Mavjud emas'
        };
    }
    function description(table, item) {
        var text = FV.titleOf(table, item);
        if (table === 'real_estates') {
            var areas = [['umumiy maydoni', item.total_area], ['foydali maydoni', item.useful_area], ['qurilish osti maydoni', item.built_up_area], ['yer maydoni', item.land_area]]
                .filter(function (a) { return a[1] !== null && a[1] !== undefined && Number(a[1]) > 0; })
                .map(function (a) { return a[0] + ' ' + numberFormat(a[1], 2, ',', ' ') + ' kv. m'; });
            if (areas.length) text += ': ' + areas.join(', ');
        }
        return text + '.';
    }
    function terms(script, placeholders) {
        var raw = [];
        var text = String(FV.ReportText.get('contract')).replace(/\{([a-z_]+)\}/g, function (m, key) {
            if (!placeholders.hasOwnProperty(key)) return m;
            var p = placeholders[key];
            if (p[1]) return String(p[0]);
            raw.push(String(p[0]));
            return '\uE000' + (raw.length - 1) + '\uE001';
        });
        return FV.ReportText.html(text, script).replace(/\uE000(\d+)\uE001/g, function (m, i) { return e(raw[+i] !== undefined ? raw[+i] : ''); });
    }

    /** ContractPack::build(): the data of the contract documents (texts in Uzbek). */
    function build(mod, item, s, qr, documents) {
        var table = mod.table;
        var f = table === 'real_estates' ? FV.RealEstateReport.values(item) : genericValues(item);
        var c = Object.assign(company(), { insurance_policy: FV.Setting.get('insurance_policy'), chief_accountant: FV.Setting.get('chief_accountant') });
        var persons = FV.Obj.clients(table, item);
        var role = function (r) { return FV.Obj.withRole(table, item, r); };
        var owner = role('owner') || (persons[0] ? persons[0].client : null);
        var customer = role('customer') || owner;
        var representative = role('representative');
        var col = s.isCyrillic() ? 'name_oz' : 'name_uz';
        var region = item.region_id ? FV.DB.find('regions', item.region_id) : null;
        var district = item.district_id ? FV.DB.find('districts', item.district_id) : null;
        var location = [region ? (region[col] !== null && region[col] !== undefined ? region[col] : region.name_uz) : null,
            district ? (district[col] !== null && district[col] !== undefined ? district[col] : district.name_uz) : null, item.address].filter(function (x) { return FV.filled(x); }).join(', ');
        var theFee = fee(Number(item.service_fee) || 0);
        var value = item.market_value !== null && item.market_value !== undefined ? Number(item.market_value) : null;
        var contractDate = carbon(item.contract_date || item.created_at) || FV.date.clock();
        var reportDate = carbon(f.report_date || item.completed_at) || FV.date.clock();
        var purpose = FV.Obj.purposeLabel(item) || '—';
        var title = FV.titleOf(table, item);
        var words = capital(NumberToWords.uz(phpRound(theFee.total)));
        var placeholders = {
            object: [title, true],
            address: [location || '—', true],
            purpose: [purpose, true],
            value_type: [f.value_type, true],
            fee: [money(theFee.total), false],
            fee_words: [words, true],
            vat: [theFee.rate > 0 ? 'QQS bilan' : 'QQS siz', true],
            insurance: [phpRtrim(c.insurance_policy, '. ') || '—', true],
            membership: [phpRtrim(c.membership, '. ') || '—', true],
            deadline: [f.deadline, true],
            customer: [customer ? FV.Client.title(customer) : '—', false],
            company: [c.legal_name || c.name, false],
            city: [c.report_city || 'Toshkent', true]
        };
        return {
            s: s, qr: qr, documents: DOCUMENTS.filter(function (d) { return documents.indexOf(d) >= 0; }),
            item: item, table: table, f: f, company: c, customer: customer, representative: representative,
            location: location, purpose: purpose, title: title,
            contractNumber: item.contract_number || '—', contractDate: contractDate,
            reportNumber: item.report_number || '—', reportDate: reportDate,
            valuationDate: carbon(item.valuation_date) || reportDate,
            fee: Object.assign(theFee, { words: words }),
            value: value, valueWords: value !== null ? capital(NumberToWords.uz(phpRound(value))) : null,
            terms: terms(s, placeholders), description: description(table, item),
            customerShort: shortName(customer), directorShort: shortPersonName(c.director || ''),
            survey: Survey.build(table, item)
        };
    }

    /** admin/report/contract.blade.php */
    function contractHtml(d, toolbar) {
        var s = d.s, t = function (x) { return s.t(x); }, c = d.company, item = d.item, fee = d.fee, qr = d.qr;
        var date = function (v) { return v ? FV.date.format(v, 'd.m.Y') + ' ' + t('yil') : '—'; };
        var companyName = c.legal_name || c.name;
        var vatNote = fee.rate > 0 ? t('QQS bilan') : t('QQS siz');
        var requisites = [c.address, c.phone ? t('Tel') + ': ' + c.phone : null, c.email ? 'E-mail: ' + c.email : null,
            c.bank_account ? t('H/r') + ': ' + c.bank_account : null, c.bank_name, c.bank_mfo ? t('MFO') + ': ' + c.bank_mfo : null,
            c.inn ? t('STIR') + ': ' + c.inn : null, c.oked ? t('XXTUT') + ': ' + c.oked : null].filter(function (x) { return !!x; });
        var customer = d.customer;
        var customerName = customer ? FV.Client.title(customer) : '—';
        var legal = customer && FV.Client.isLegal(customer);
        var passport = customer && !legal ? phpTrim((customer.passport_series || '') + ' ' + (customer.passport_number || '')) : '';
        var issuedAt = customer && customer.passport_issued_at ? FV.date.format(FV.date.parse(customer.passport_issued_at), 'd.m.Y') : null;
        var city = t(c.report_city || 'Toshkent');
        var verify = FV.verifyUrl(item);
        var appraiser = item.appraiser_id ? FV.DB.find('users', item.appraiser_id) : null;
        var rate = function () { return phpRtrim(phpRtrim(numberFormat(fee.rate, 2, ',', ''), '0'), ','); };
        var sign = function (role, name, stamp) {
            var line = qr ? '<span class="sign-qr" data-qr="' + e(verify) + '"></span>' : '<span class="sign-line"></span>';
            return '<div class="sign"><span class="sign-role">' + e(t(role)) + '</span>' + line + '<span class="sign-name">' + e(name) + '</span>' +
                (stamp && !qr ? '<span class="stamp">' + e(t("M.O'.")) + '</span>' : '') + '</div>';
        };
        var customerBlock = function () {
            if (!customer) return '—';
            var lines = [e(customerName)];
            var pairs = legal
                ? [['Manzil', customer.address], ['STIR', customer.inn], ['H/r', customer.bank_account], ['Bank', customer.bank_name], ['MFO', customer.bank_mfo], ['Telefon', customer.phone]]
                : [['Manzil', customer.address], ['Telefon', customer.phone], ['Pasport', passport], ['Kim tomonidan berilgan', customer.passport_issued_by], ['Berilgan sana', issuedAt], ['JShShIR', customer.pinfl]];
            pairs.forEach(function (p) { if (FV.filled(p[1])) lines.push(e(t(p[0])) + ': ' + e(p[1])); });
            return lines.join('<br>');
        };
        var reqHtml = requisites.map(function (l) { return e(t(l)); }).join('<br>');
        var has = function (doc) { return d.documents.indexOf(doc) >= 0; };

        var h = '<!DOCTYPE html>\n<html lang="' + (s.isCyrillic() ? 'uz-Cyrl' : 'uz-Latn') + '" data-preparing="' + e(toolbar.preparing || '') + '">\n<head>\n' +
            '    <meta charset="utf-8">\n    <meta name="viewport" content="width=device-width, initial-scale=1">\n    <meta name="robots" content="noindex, nofollow">\n' +
            '    <title>' + e(t('Shartnoma')) + ' № ' + e(d.contractNumber) + ' — ' + e(customerName) + '</title>\n' +
            '    <link rel="stylesheet" href="css/fonts.css">\n    <link rel="stylesheet" href="css/contract.css">\n' +
            '    <script src="js/report.js"></script>\n    <script src="js/vendor/qrcode.js"></script>\n    <script src="js/vendor/paged.polyfill.min.js"></script>\n' +
            '</head>\n<body data-toolbar=\'' + bladeJson(toolbar) + '\'' + (qr ? ' class="with-qr"' : '') + '>\n' +
            (qr ? '<div class="qr-run" data-qr="' + e(verify) + '"></div>' : '') + '\n\n\n';

        if (has('contract')) {
            h += '<section class="doc">\n    <div class="doc-brand"><span>' + e(companyName) + '</span><span>' + e(t('Baholash xizmatlari')) + '</span></div>\n' +
                '    <h1>' + e(t("Baholash obyektini baholash bo'yicha")) + '<br><span class="spaced">' + e(t('SHARTNOMA')) + '</span> № ' + e(d.contractNumber) + '</h1>\n' +
                '    <div class="place-date"><span>' + e(city) + '</span><span>' + e(date(d.contractDate)) + '</span></div>\n\n' +
                '    <p class="parties">\n        <strong>' + e(companyName) + '</strong> (' + e(t("keyingi o'rinlarda Bajaruvchi deb yuritiladi")) + ') ' + e(t('nomidan jamiyat Nizomi asosida ish yurituvchi direktor')) + ' ' + e(c.director || '—') + ' ' + e(t('bir tomondan, va')) + '\n' +
                '        <strong>' + e(customerName) + '</strong>' + (d.representative ? ' (' + e(t('vakili')) + ': ' + e(FV.Client.title(d.representative)) + ')' : '') + '\n' +
                '        (' + e(t("keyingi o'rinlarda Buyurtmachi deb yuritiladi")) + ') ' + e(t('ikkinchi tomondan, quyidagilar haqida ushbu shartnomani tuzdilar:')) + '\n    </p>\n\n' +
                '    <div class="terms">' + d.terms + '</div>\n\n' +
                '    <h3>10. ' + e(t('Taraflarning yuridik manzillari va bank rekvizitlari')) + '</h3>\n    <div class="parties-grid">\n        <div>\n' +
                '            <h4>' + e(t('BAJARUVCHI')) + '</h4>\n            <p><strong>' + e(companyName) + '</strong><br>' + reqHtml + '</p>\n            ' + sign('Direktor', d.directorShort, true) + '\n        </div>\n' +
                '        <div>\n            <h4>' + e(t('BUYURTMACHI')) + '</h4>\n            <p>' + customerBlock() + '</p>\n            ' + sign('Buyurtmachi', d.customerShort) + '\n        </div>\n    </div>\n</section>\n';
        }
        h += '\n\n';
        if (has('act')) {
            h += '<section class="doc">\n    <p class="doc-ref">' + e(date(d.contractDate)) + ' ' + e(t('dagi')) + ' № ' + e(d.contractNumber) + ' ' + e(t('sonli shartnoma ijrosi yuzasidan')) + '</p>\n' +
                '    <h1>' + e(t('Ishni topshirish-qabul qilish')) + '<br><span class="spaced">' + e(t('DALOLATNOMASI')) + '</span></h1>\n' +
                '    <div class="place-date"><span>' + e(city) + '</span><span>' + e(date(d.reportDate)) + '</span></div>\n\n' +
                '    <p>\n        ' + e(t('Biz, quyida imzo chekuvchilar, “Bajaruvchi”')) + ' <strong>' + e(companyName) + '</strong> ' + e(t('direktori')) + ' ' + e(c.director || '—') + ' ' + e(t('va “Buyurtmachi”')) + '\n' +
                '        <strong>' + e(customerName) + '</strong>' + (passport ? ' (' + e(t('pasport')) + ' ' + e(passport) + (issuedAt ? ', ' + e(t('berilgan sana')) + ' ' + e(issuedAt) : '') + ')' : '') + '\n' +
                '        ' + e(t('ushbu dalolatnomani tuzdik.')) + '\n    </p>\n' +
                '    <p>' + e(t('“Buyurtmachi”ning baholash obyekti bo‘yicha quyidagi ishlari bajarildi:')) + '</p>\n\n' +
                '    <table class="grid">\n        <thead>\n            <tr>\n                <th>' + e(t('Baholash hisobotining raqami va sanasi')) + '</th>\n                <th>' + e(t('Manzili')) + '</th>\n' +
                '                <th>' + e(t('Obyekt nomi')) + '</th>\n                <th>' + e(t('Baholash summasi')) + '</th>\n                <th>' + e(t('Baholash maqsadi')) + '</th>\n            </tr>\n        </thead>\n' +
                '        <tbody>\n            <tr>\n                <td>№ ' + e(d.reportNumber) + '<br>' + e(date(d.reportDate)) + '</td>\n                <td>' + e(t(d.location || '—')) + '</td>\n' +
                '                <td>' + e(t(d.title)) + '</td>\n                <td class="num">' + e(money(d.value)) + ' ' + e(t("so'm")) + (d.valueWords ? '<br><small>(' + e(t(d.valueWords)) + ' ' + e(t("so'm")) + ')</small>' : '') + '</td>\n' +
                '                <td>' + e(t(d.purpose)) + '</td>\n            </tr>\n        </tbody>\n    </table>\n\n' +
                '    <p>' + e(t('Bajarilgan ishni “Buyurtmachi” e’tirozsiz va to‘liq, 100 foiz qabul qildi. Bajarilgan ishlar bo‘yicha taraflarning e’tirozlari yo‘q.')) + '</p>\n' +
                '    <p>' + e(t('Dalolatnomaga asosan “Buyurtmachi” qabul qilgan bajarilgan ishlar hajmi')) + ' (' + e(vatNote) + '): <strong>' + e(money(fee.total)) + ' (' + e(t(fee.words)) + ') ' + e(t("so'm")) + '</strong>' +
                (fee.rate > 0 ? ', ' + e(t('shu jumladan QQS')) + ' ' + e(rate()) + ' %: ' + e(money(fee.vat)) + ' ' + e(t("so'm")) : '') + '.</p>\n' +
                '    <p>' + e(t('Ushbu dalolatnoma to‘g‘ri tuzilgan va o‘zaro hisob-kitob qilish uchun asos hisoblanadi.')) + '</p>\n\n' +
                '    <div class="signs-row">\n        <div><h4>' + e(t('Topshirdi “Bajaruvchi”')) + '</h4>' + sign('Direktor', d.directorShort, true) + '</div>\n' +
                '        <div><h4>' + e(t('Qabul qildi “Buyurtmachi”')) + '</h4>' + sign('Buyurtmachi', d.customerShort) + '</div>\n    </div>\n</section>\n';
        }
        h += '\n\n';
        if (has('invoice')) {
            h += '<section class="doc invoice-doc">\n    <h1><span class="spaced">' + e(t('HISOB VARAQ-FAKTURA')) + '</span></h1>\n' +
                '    <p class="center">№ ' + e(d.contractNumber) + ' — ' + e(date(d.reportDate)) + '<br>' + e(date(d.contractDate)) + ' ' + e(t('dagi')) + ' № ' + e(d.contractNumber) + ' ' + e(t('sonli shartnomaga asosan')) + '</p>\n\n' +
                '    <div class="parties-grid boxed">\n        <div>\n            <h4>' + e(t('BAJARUVCHI')) + '</h4>\n            <p><strong>' + e(companyName) + '</strong><br>' + reqHtml + '</p>\n        </div>\n' +
                '        <div>\n            <h4>' + e(t('BUYURTMACHI')) + '</h4>\n            <p>' + customerBlock() + '</p>\n        </div>\n    </div>\n\n' +
                '    <table class="grid invoice">\n        <thead>\n            <tr>\n                <th rowspan="2" class="c">№</th>\n                <th rowspan="2">' + e(t('Tovar (ish, xizmat) nomi')) + '</th>\n' +
                '                <th rowspan="2" class="c">' + e(t("O'lchov birligi")) + '</th>\n                <th rowspan="2" class="c">' + e(t('Miqdori')) + '</th>\n' +
                '                <th rowspan="2" class="num">' + e(t('Narxi (QQSsiz)')) + '</th>\n                <th rowspan="2" class="num">' + e(t('Qiymati (QQSsiz)')) + '</th>\n' +
                '                <th colspan="2" class="c">' + e(t('QQS')) + '</th>\n                <th rowspan="2" class="num">' + e(t("Jami (so'm)")) + '</th>\n            </tr>\n' +
                '            <tr><th class="c">' + e(t('stavkasi, %')) + '</th><th class="num">' + e(t('summasi')) + '</th></tr>\n        </thead>\n        <tbody>\n            <tr>\n' +
                '                <td class="c">1</td>\n                <td>' + e(t('Baholash xizmati')) + ' (№ ' + e(d.contractNumber) + ')</td>\n                <td class="c">' + e(t('xizmat')) + '</td>\n                <td class="c">1</td>\n' +
                '                <td class="num">' + e(money(fee.net)) + '</td>\n                <td class="num">' + e(money(fee.net)) + '</td>\n' +
                '                <td class="c">' + e(fee.rate > 0 ? rate() : t('QQSsiz')) + '</td>\n                <td class="num">' + e(fee.rate > 0 ? money(fee.vat) : t('QQSsiz')) + '</td>\n' +
                '                <td class="num">' + e(money(fee.total)) + '</td>\n            </tr>\n            <tr class="total">\n                <td></td><td colspan="4">' + e(t('Jami')) + '</td>\n' +
                '                <td class="num">' + e(money(fee.net)) + '</td><td></td>\n                <td class="num">' + e(fee.rate > 0 ? money(fee.vat) : '—') + '</td>\n' +
                '                <td class="num">' + e(money(fee.total)) + '</td>\n            </tr>\n        </tbody>\n    </table>\n' +
                '    <p><strong>' + e(t("Jami to'lashga")) + ' (' + e(vatNote) + '): ' + e(money(fee.total)) + ' (' + e(t(fee.words)) + ') ' + e(t("so'm")) + '.</strong></p>\n\n' +
                '    <div class="signs-row three">\n        <div>' + sign('Direktor', d.directorShort, true) + '</div>\n' +
                '        <div>' + sign('Bosh hisobchi', c.chief_accountant ? shortPersonName(c.chief_accountant) : '') + '</div>\n' +
                '        <div>' + sign('Qabul qildi (oluvchining imzosi)', d.customerShort) + '</div>\n    </div>\n</section>\n';
        }
        h += '\n\n';
        if (has('assignment')) {
            var f = d.f, dash = function (v) { return v === null || v === undefined ? '—' : v; };
            h += '<section class="doc">\n    <p class="doc-ref">' + e(date(d.contractDate)) + ' ' + e(t('dagi')) + ' № ' + e(d.contractNumber) + ' ' + e(t('sonli shartnomaga ilova')) + '</p>\n' +
                '    <h1>' + e(customerName) + e(t(FV.RealEstateReport.dative(customerName))) + ' ' + e(t("qarashli mol-mulkni baholash bo'yicha")) + '<br><span class="spaced">' + e(t('VAZIFA')) + '</span></h1>\n' +
                '    <div class="place-date"><span>' + e(city) + '</span><span>' + e(date(d.contractDate)) + '</span></div>\n\n    <table class="facts">\n' +
                '        <tr><td>' + e(t('Baholanayotgan aktivning nomi va tavsifi')) + '</td><td>' + e(t(d.description)) + '</td></tr>\n' +
                '        <tr><td>' + e(t("Baholash obyektiga bo'lgan huquqlar")) + '</td><td>' + e(t(dash(f.rights))) + '</td></tr>\n' +
                '        <tr><td>' + e(t('Baholash obyektining joylashgan joyi')) + '</td><td>' + e(t(d.location || '—')) + '</td></tr>\n' +
                '        <tr><td>' + e(t('Buyurtmachi va uning rekvizitlari')) + '</td><td>' + customerBlock() + '</td></tr>\n' +
                '        <tr><td>' + e(t('Baholovchi tashkilot va uning rekvizitlari')) + '</td><td>' + e(companyName) + '<br>' + e(t(requisites.join(', '))) + (c.membership ? '<br>' + e(t(c.membership)) : '') + '</td></tr>\n' +
                '        <tr><td>' + e(t('Baholovchi')) + '</td><td>' + e(appraiser ? appraiser.name : '—') + (appraiser && appraiser.certificate_number ? ', ' + e(t('malaka sertifikati')) + ' № ' + e(appraiser.certificate_number) : '') + '</td></tr>\n' +
                '        <tr><td>' + e(t('Baholash maqsadi')) + '</td><td>' + e(t(d.purpose)) + '. ' + e(t("Taraflarning majburiyatlari baholash xizmatini ko'rsatish shartnomasi asosida belgilanadi.")) + '</td></tr>\n' +
                '        <tr><td>' + e(t('Baholash natijalaridan foydalanish muddati')) + '</td><td>' + e(t(dash(f.use_period))) + '</td></tr>\n' +
                '        <tr><td>' + e(t('Baholash sanasi')) + '</td><td>' + e(date(d.valuationDate)) + '</td></tr>\n' +
                '        <tr><td>' + e(t('Baholash maqsadiga muvofiq qiymat turi')) + '</td><td>' + e(t(dash(f.value_type))) + '</td></tr>\n' +
                // ENSO, NSO 2 p. 18: the currency and the assumptions are part of the assignment.
                '        <tr><td>' + e(t("Baholashda qo'llanilgan valyuta")) + '</td><td>' + e(t(dash(f.currency_text))) + '</td></tr>\n' +
                '        <tr><td>' + e(t('Muhim va maxsus farazlar')) + '</td><td>' + e(t(dash(f.special_assumptions))) + '</td></tr>\n' +
                '        <tr><td>' + e(t('Cheklovchi shartlar')) + '</td><td>' + e(t(dash(f.limiting_conditions))) + '</td></tr>\n' +
                '        <tr><td>' + e(t("Buyurtmachi taqdim etishi lozim bo'lgan boshlang'ich axborot")) + '</td><td>' + e(t(dash(f.initial_info))) + '</td></tr>\n' +
                '        <tr><td>' + e(t('Baholash ishlarini bajarish muddati')) + '</td><td>' + e(t(dash(f.deadline))) + '</td></tr>\n' +
                '        <tr><td>' + e(t('Baholovchi asoslanadigan axborot va uning manbalari')) + '</td><td>' + e(t('Baholovchi baholash jarayonida barcha axborot va manbalardan foydalanishi hamda ularni tekshirishi mumkin.')) + '</td></tr>\n' +
                '        <tr><td>' + e(t('Hisobot shakli')) + '</td><td>' + e(t(dash(f.report_format))) + '</td></tr>\n' +
                '        <tr><td>' + e(t("Baholash o'tkazish uchun asos")) + '</td><td>' + e(date(d.contractDate)) + ' ' + e(t('dagi')) + ' № ' + e(d.contractNumber) + ' ' + e(t('sonli shartnoma')) + '</td></tr>\n    </table>\n' +
                '    <p class="muted">' + e(t('Taqdim etilgan boshlang‘ich axborot Buyurtmachining imzosi bilan tasdiqlanadi.')) + '</p>\n\n' +
                '    <div class="signs-row">\n        <div><h4>' + e(t('Bajaruvchi')) + '</h4>' + sign('Direktor', d.directorShort, true) + '</div>\n' +
                '        <div><h4>' + e(t('Buyurtmachi')) + '</h4>' + sign('Buyurtmachi', d.customerShort) + '</div>\n    </div>\n</section>\n';
        }
        h += '\n\n';
        if (has('questionnaire')) {
            h += '<section class="doc">\n    <p class="doc-ref">' + e(date(d.contractDate)) + ' ' + e(t('dagi')) + ' № ' + e(d.contractNumber) + ' ' + e(t('sonli shartnomaga ilova')) + '</p>\n' +
                '    <h1>' + e(t("Baholash obyekti bo'yicha buyurtmachining")) + '<br><span class="spaced">' + e(t("SO'ROVNOMASI")) + '</span></h1>\n' +
                '    <div class="place-date"><span>' + e(city) + '</span><span>' + e(date(d.contractDate)) + '</span></div>\n\n    <table class="facts">\n' +
                '        <tr><td>' + e(t('Buyurtmachi')) + '</td><td>' + e(customerName) + '</td></tr>\n' +
                '        <tr><td>' + e(t('Baholash obyekti')) + '</td><td>' + e(t(d.description)) + '</td></tr>\n' +
                '        <tr><td>' + e(t('Joylashgan joyi')) + '</td><td>' + e(t(d.location || '—')) + '</td></tr>\n' +
                '        <tr><td>' + e(t('Baholash maqsadi')) + '</td><td>' + e(t(d.purpose)) + '</td></tr>\n';
            d.survey.forEach(function (row) {
                h += '                        <tr><td>' + e(t(row.question)) + '</td><td>' + (row.answer === null ? '<span class="write-in"></span>' : row.key === 'contact' ? e(row.answer) : e(t(row.answer))) + '</td></tr>\n';
            });
            h += '            </table>\n    <p>' + e(t("Yuqorida keltirilgan ma'lumotlarning to'g'riligini tasdiqlayman. Noto'g'ri yoki to'liq bo'lmagan ma'lumot berilishining oqibatlari uchun Buyurtmachi javobgar bo'ladi.")) + '</p>\n\n' +
                '    <div class="signs-row">\n        <div><h4>' + e(t('Buyurtmachi')) + '</h4>' + sign('Buyurtmachi', d.customerShort) + '</div>\n' +
                '        <div><h4>' + e(t('Qabul qildi')) + '</h4>' + sign('Baholovchi', appraiser ? shortPersonName(appraiser.name) : '') + '</div>\n    </div>\n</section>\n';
        }
        return h + '</body>\n</html>\n';
    }

    /** ValuationController::contractOptions(): the script, QR codes instead of signature lines, the documents. */
    function contractOptions(mod, item, q) {
        var script = q.script === 'latn' || q.script === 'cyrl' ? q.script
            : (mod.table === 'real_estates' ? FV.RealEstateReport.values(item).script : (FV.Setting.get('report_script') === 'cyrl' ? 'cyrl' : 'latn'));
        var only = DOCUMENTS.indexOf(q.doc) >= 0 ? [q.doc] : DOCUMENTS.slice();
        var qr = FV.PublicSite.enabled() && ['1', 'true', 'on', 'yes'].indexOf(String(q.qr)) >= 0;
        return [script, qr, only];
    }

    /** The documents are in Uzbek whatever language the panel is in. */
    function contractPage(mod, item, script, qr, only, toolbar) {
        var saved = FV._forcedLocale;
        FV._forcedLocale = 'uz';
        try {
            return contractHtml(build(mod, item, FV.ReportScript.make(script), qr, only), toolbar);
        } finally {
            FV._forcedLocale = saved;
        }
    }
    FV.ContractPack = { DOCUMENTS: DOCUMENTS, build: build, fee: fee, money: money, shortName: shortName, shortPersonName: shortPersonName };

    function contractParams(item, script, qr, only, changes) {
        var p = { id: item.id };
        var base = { script: script, qr: qr ? 1 : null, doc: only.length === 1 ? only[0] : null };
        Object.keys(base).forEach(function (k) { if (base[k]) p[k] = base[k]; });
        Object.keys(changes || {}).forEach(function (k) { p[k] = changes[k]; });
        return p;
    }

    Object.keys(M).forEach(function (key) {
        var mod = M[key];
        if (!mod || !mod.routeName) return;
        FV.on('GET', mod.routeName('print'), function (p) {
            var item = O.find(mod, p.id);
            var html = printPage(mod, item);
            FV.Activity.record('printed', mod.table, item);
            return { document: html };
        });

        FV.on('GET', mod.routeName('contract'), function (p, q) {
            var item = O.find(mod, p.id);
            var o = contractOptions(mod, item, q), script = o[0], qr = o[1], only = o[2];
            var link = function (changes) { return FV.route(mod.routeName('contract'), contractParams(item, script, qr, only, changes)); };
            var toolbar = {
                preparing: __('Preparing the documents…'),
                print: __('Print / save as PDF'),
                download: { label: __('Download PDF'), url: FV.route(mod.routeName('contract.pdf'), contractParams(item, script, qr, only)) },
                scripts: [
                    { label: 'Lotin', url: link({ script: 'latn' }), active: script === 'latn' },
                    { label: 'Кирилл', url: link({ script: 'cyrl' }), active: script === 'cyrl' }
                ].concat(FV.PublicSite.enabled() ? [
                    { label: __('With signature lines'), url: link({ qr: null }), active: !qr },
                    { label: __('With QR codes'), url: link({ qr: 1 }), active: qr }
                ] : []),
                back: { label: __('Back'), url: FV.route(mod.routeName('show'), item.id) }
            };
            var html = contractPage(mod, item, script, qr, only, toolbar);
            FV.Activity.record('printed', mod.table, item, { document: 'contract', script: script });
            return { document: html };
        });

        /* Without a PDF printer the page opens with the print dialog instead (as the original does without Chromium). */
        FV.on('GET', mod.routeName('contract.pdf'), function (p, q) {
            FV.throttle('contract.pdf', 20, 1);
            var item = O.find(mod, p.id);
            var o = contractOptions(mod, item, q);
            return FV.redirect(FV.route(mod.routeName('contract'), contractParams(item, o[0], o[1], o[2], { autoprint: 1 })));
        });
    });
})();
