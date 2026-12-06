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

    Object.keys(M).forEach(function (key) {
        var mod = M[key];
        if (!mod || !mod.routeName) return;
        FV.on('GET', mod.routeName('print'), function (p) {
            var item = O.find(mod, p.id);
            var html = printPage(mod, item);
            FV.Activity.record('printed', mod.table, item);
            return { document: html };
        });
    });
})();
