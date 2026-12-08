/* Settings (SettingController), the company documents of the reports and the report texts (ReportTextController). */
(function () {
    'use strict';

    var FV = window.FV, X = FV.X, e = FV.e, F = FV.Format, DB = FV.DB;
    function t(k, r) { return FV.t(k, r); }
    function __(k, r) { return FV.__(k, r); }
    function blank(v) { return v === null || v === undefined || String(v).trim() === ''; }

    var KEYS = ['name', 'legal_name', 'director', 'license', 'inn', 'phone', 'phone2', 'email', 'address',
        'working_hours', 'telegram', 'instagram', 'map_url', 'bank_name', 'bank_account', 'bank_mfo',
        'stat_years', 'stat_reports', 'stat_clients', 'stat_banks', 'labor_rate',
        'legal_name_ru', 'oked', 'membership', 'report_city', 'report_script',
        'insurance_policy', 'chief_accountant', 'vat_rate', 'contract_number_format', 'report_number_format', 'require_approval',
        'eimzo_signing', 'eimzo_api_keys',
        'admin_theme', 'admin_color', 'public_site'];

    /** PublicSite::enabled() */
    FV.PublicSite = { enabled: function () { var v = FV.Setting.main('public_site', ''); return v === '' ? false : v === '1'; } };

    /** RealEstateReport::companyDocuments() — [{name, path}] kept in the settings. */
    FV.CompanyDocuments = {
        all: function () {
            var list;
            try { list = JSON.parse(String(FV.Setting.get('report_documents', '[]'))); } catch (x) { list = null; }
            return (Array.isArray(list) ? list : []).filter(function (d) { return d && typeof d === 'object' && d.path !== undefined && d.name !== undefined; });
        },
        /** json_encode(…, JSON_UNESCAPED_UNICODE): the slashes are escaped. */
        save: function (list) { FV.Setting.put({ report_documents: JSON.stringify(list).replace(/\//g, '\\/') }); }
    };

    /** ReportText: the standard sections of the valuation report. */
    FV.ReportText = {
        KEYS: ['terms', 'compliance', 'sources', 'macro', 'market', 'hbu', 'methodology', 'reconciliation', 'quality', 'assumptions', 'contract'],
        CONTRACT_PLACEHOLDERS: ['object', 'address', 'purpose', 'value_type', 'fee', 'fee_words', 'vat', 'insurance', 'membership', 'deadline', 'customer', 'company', 'city'],
        titles: function () {
            return [
                ['terms', __('Basic terms and definitions')],
                ['assumptions', __('Assumptions and limiting conditions (cover letter)')],
                ['compliance', __('Statement of compliance with the national standards')],
                ['sources', __('Sources of information')],
                ['macro', __('Macroeconomic indicators')],
                ['market', __('Analysis of the real estate market')],
                ['hbu', __('Highest and best use analysis')],
                ['methodology', __('Valuation approaches and methods')],
                ['reconciliation', __('Reconciliation of the results')],
                ['quality', __('Statement on the quality of the report')],
                ['contract', __('Service contract: terms')]
            ];
        },
        'default': function (key) { return (window.FV_REPORT_TEXTS || {})[key] || ''; },
        /** The company's text of a section, or the default one. */
        get: function (key) { return phpTrim(FV.Setting.get('report_text_' + key, '')) || FV.ReportText['default'](key); }
    };
    /** Str::uuid() */
    function uuid() {
        if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
        var b = new Uint8Array(16); crypto.getRandomValues(b);
        b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
        var h = Array.from(b, function (x) { return (x + 0x100).toString(16).slice(1); }).join('');
        return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
    }
    /** PHP trim() */
    function phpTrim(s) { return String(s === null || s === undefined ? '' : s).replace(/^[ \t\n\r\0\x0B]+|[ \t\n\r\0\x0B]+$/g, ''); }

    /* ------------------------------------------------------------------ */
    /* Settings page                                                       */
    /* ------------------------------------------------------------------ */

    function firstPrefixed(prefix) {
        var keys = Object.keys(FV.current.errors).filter(function (k) { return k.indexOf(prefix) === 0; });
        return keys.length ? FV.current.errors[keys[0]][0] : null;
    }

    function page() {
        var v = {};
        KEYS.forEach(function (k) { v[k] = FV.Setting.get(k); });
        var f = function (p) { return X.field(p); };
        var html = '<form method="post" class="form-layout" action="' + FV.route('admin.settings.update') + '">' + X.method('put');

        html += X.card({ title: __('Company'), icon: 'building-2' }, '<div class="form-grid">' +
            f({ name: 'name', label: __('Brand name'), value: v.name, span: '4', required: true }) +
            f({ name: 'legal_name', label: __('Legal name'), value: v.legal_name, span: '4' }) +
            f({ name: 'director', label: __('Director'), value: v.director, span: '4' }) +
            f({ name: 'license', label: __('License / insurance policy'), value: v.license, span: '6', hint: __('Shown on the website and printed certificates.') }) +
            f({ name: 'inn', label: __('TIN'), value: v.inn, span: '2' }) +
            f({ name: 'bank_name', label: __('Bank'), value: v.bank_name, span: '4' }) +
            f({ name: 'bank_account', label: __('Bank account'), value: v.bank_account, span: '4' }) +
            f({ name: 'bank_mfo', label: __('MFO'), value: v.bank_mfo, span: '2' }) +
            f({ name: 'legal_name_ru', label: __('Legal name in Russian'), value: v.legal_name_ru, span: '6', hint: __('Printed in the header of valuation reports.') }) +
            f({ name: 'oked', label: __('OKED'), value: v.oked, span: '2' }) +
            f({ name: 'report_city', label: __('City printed on reports'), value: v.report_city, span: '4' }) +
            f({ name: 'insurance_policy', label: __('Insurance policy of the appraisers'), value: v.insurance_policy, span: '8', hint: __('For example: policy No. … issued by … on …. Printed in service contracts.') }) +
            f({ name: 'vat_rate', label: __('VAT rate, %'), value: v.vat_rate, span: '2', hint: __('0 — not a VAT payer.') }) +
            f({ name: 'chief_accountant', label: __('Chief accountant'), value: v.chief_accountant, span: '2' }) +
            f({ name: 'contract_number_format', label: __('Format of contract numbers'), value: v.contract_number_format, span: '3', hint: __('Next: :number', { number: FV.DocumentNumber.next('contract') }) }) +
            f({ name: 'report_number_format', label: __('Format of report numbers'), value: v.report_number_format, span: '3', hint: __('Next: :number', { number: FV.DocumentNumber.next('report') }) }) +
            '<p class="field-hint span-6" style="align-self: center">' + t('{n} — sequence number, {nnnn} — with zeros (0001), {yy} — year (26), {yyyy} — year (2026). For example 20/{n}-{yy} gives 20/551-26. Numbering continues from the largest number of the same format.') + '</p>' +
            X.select({ name: 'require_approval', label: __('Completion of reports'), options: [['0', __('The appraiser completes the report')], ['1', __('The director approves the report')]], value: v.require_approval || '0', span: '6',
                hint: __('With approval, the appraiser submits the report and only an administrator (the director) completes it.') }) +
            X.select({ name: 'eimzo_signing', label: __('Electronic digital signature (E-IMZO)'), options: [['0', __('Off: the steps are confirmed with a button')], ['1', __('On: every approval step is signed with E-IMZO')]], value: v.eimzo_signing || '0', span: '6',
                hint: __('The report of the appraiser, the invoice and the report of the director and the act of the customer are signed with the key of the person. E-IMZO must be installed on the computer.') }) +
            X.textarea({ name: 'eimzo_api_keys', label: __('E-IMZO API keys of the site'), value: v.eimzo_api_keys, rows: 2, span: '6',
                hint: __('One line for each address: the domain, a space and its key (given by the centre of E-IMZO for the address of this site). Not needed on localhost.') }) +
            X.select({ name: 'report_script', label: __('Alphabet of reports'), options: [['latn', 'O‘zbekcha (lotin)'], ['cyrl', 'Ўзбекча (кирилл)']], value: v.report_script, span: '6',
                hint: __('Used for new reports; each report can still be switched.') }) +
            X.select({ name: 'admin_theme', label: __('Look of the admin panel'), options: [['classic', __('Studio')], ['modern', __('Modern')]], value: v.admin_theme || 'classic', span: '3',
                hint: __('Studio: the layout the appraisers are used to, in the colours of Fair Value.') }) +
            X.select({ name: 'admin_color', label: __('Colour of the menu'), options: [['azure', __('Violet')], ['orange', __('Copper')]], value: v.admin_color || 'azure', span: '3' }) +
            X.select({ name: 'public_site', label: __('Public website'), options: [['0', __('Off: the address opens the sign-in page')], ['1', __('On: the company website with services and requests')]], value: FV.PublicSite.enabled() ? '1' : '0', span: '6',
                hint: __('Off: only the sign-in page and the work panel open, and reports and contracts are printed without QR codes. On: the website and the check of reports by their QR code are open to everyone.') }) +
            X.textarea({ name: 'membership', label: __('Membership certificate of the appraisers\' association'), value: v.membership, rows: 2,
                hint: __('For example: a membership certificate No. … dated … issued by the public association of appraisers. Printed in the report.') }) +
            '</div>');

        html += X.card({ title: __('Contacts on the website'), icon: 'phone' }, '<div class="form-grid">' +
            f({ name: 'phone', label: __('Phone'), value: v.phone, span: '4', required: true }) +
            f({ name: 'phone2', label: __('Additional phone'), value: v.phone2, span: '4' }) +
            f({ name: 'email', type: 'email', label: __('E-mail'), value: v.email, span: '4' }) +
            f({ name: 'address', label: __('Address'), value: v.address, span: '8' }) +
            f({ name: 'working_hours', label: __('Working hours'), value: v.working_hours, span: '4' }) +
            f({ name: 'telegram', label: __('Telegram'), value: v.telegram, span: '4', attrs: 'placeholder="fairvalueuz"' }) +
            f({ name: 'instagram', label: __('Instagram'), value: v.instagram, span: '4', attrs: 'placeholder="fairvalueuz"' }) +
            f({ name: 'map_url', type: 'url', label: __('Map link'), value: v.map_url, span: '4', attrs: 'placeholder="https://yandex.uz/maps/…"' }) +
            '</div>');

        html += X.card({ title: __('Numbers on the home page'), icon: 'chart-column' },
            '<p class="field-hint" style="margin-bottom: 14px">' + t('Fill in only real figures, for example 5+ or 300+. An empty field is not shown on the website.') + '</p><div class="form-grid">' +
            f({ name: 'stat_years', label: __('Years of experience'), value: v.stat_years, span: '3' }) +
            f({ name: 'stat_reports', label: __('Reports completed'), value: v.stat_reports, span: '3' }) +
            f({ name: 'stat_clients', label: __('Clients'), value: v.stat_clients, span: '3' }) +
            f({ name: 'stat_banks', label: __('Partner banks'), value: v.stat_banks, span: '3' }) +
            '</div>');

        html += X.card({ title: __('Damage assessment'), icon: 'wrench' }, '<div class="form-grid">' +
            f({ name: 'labor_rate', label: __('Default standard hour rate'), value: v.labor_rate, money: true, suffix: __('sum'), span: '4', hint: __('Used for new damage assessments unless the car model has its own rate.') }) +
            '</div>');

        html += '<div class="card form-actions"><button class="btn btn-primary" type="submit">' + FV.icon('check', 16) + ' ' + t('Save') + '</button></div></form>';

        // Documents appended to reports
        var docs = FV.CompanyDocuments.all();
        var body = '<p class="field-hint">' + t('Scans of the company\'s registration certificate, membership certificate, insurance policy and appraiser certificates (JPG or PNG). They are added at the end of every valuation report.') + '</p>';
        if (docs.length) {
            body += '<ul class="mini-list" style="margin-top: 12px">' + docs.map(function (d, i) {
                return '<li><span class="mini-icon" style="--c: var(--c-sky)">' + FV.icon('image', 18) + '</span>' +
                    '<div class="grow"><a href="' + FV.route('admin.report-documents.show', i) + '" target="_blank">' + e(d.name) + '</a></div>' +
                    '<form method="post" action="' + FV.route('admin.settings.documents.destroy', i) + '" data-confirm="' + t('Delete this file?') + '">' + X.method('delete') +
                    '<button class="btn btn-sm btn-icon" type="submit" title="' + t('Delete') + '" aria-label="' + t('Delete') + '">' + FV.icon('trash-2', 15) + '</button></form></li>';
            }).join('') + '</ul>';
        }
        body += '<form method="post" action="' + FV.route('admin.settings.documents.store') + '" enctype="multipart/form-data" class="doc-upload">' +
            '<input class="input" type="file" name="files[]" accept="image/jpeg,image/png,image/webp" multiple required>' +
            '<button class="btn" type="submit">' + FV.icon('upload', 16) + ' ' + t('Upload') + '</button></form>';
        if (FV.errors.has('files')) body += '<p class="field-error">' + e(FV.errors.first('files')) + '</p>';
        var fileError = firstPrefixed('files.');
        if (fileError) body += '<p class="field-error">' + e(fileError) + '</p>';
        html += X.card({ title: __('Documents appended to reports'), icon: 'file-text',
            actions: '<a class="btn btn-sm" href="' + FV.route('admin.report-texts.edit') + '">' + FV.icon('pencil', 14) + ' ' + t('Report texts') + '</a>' }, body);

        // Exchange rates
        var rates = FV.Currency.latest();
        var rbody = '<p class="field-hint">' + t('Official rates are downloaded from the Central Bank of Uzbekistan (cbu.uz) automatically every few hours.') + '</p>';
        if (rates.length) {
            rbody += '<div class="chips" style="margin-top: 12px">' + rates.map(function (r) { return '<span class="chip">' + e(r.code) + ' ' + e(F.number(r.rate, 2)) + '</span>'; }).join('') +
                '<span class="chip chip-brand">' + e(FV.date.format(FV.date.parse(rates[0].rate_date), 'd.m.Y')) + '</span></div>';
        }
        html += X.card({ title: __('Exchange rates'), icon: 'landmark',
            actions: '<form method="post" action="' + FV.route('admin.settings.currency') + '"><button class="btn btn-sm" type="submit">' + FV.icon('refresh-cw', 14) + ' ' + t('Update now') + '</button></form>' }, rbody);

        return FV.page({ title: __('Settings'), nav: 'settings', icon: 'settings', content: html });
    }

    /** The Laravel url:http,https rule. */
    function urlRule(key, value, fail) {
        if (blank(value)) return;
        if (!/^https?:\/\/(?:[^\s:@\/]+(?::[^\s:@\/]*)?@)?(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?\.)*[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?\.?(?::\d+)?(?:[\/?#]\S*)?$/iu.test(String(value))
            && !/^https?:\/\/(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?(?:[\/?#]\S*)?$/i.test(String(value))) {
            fail(FV.validationMessage('url', { attribute: FV.attributeName(key) }));
        }
    }
    function numberFormat(key, value, fail) {
        if (blank(value)) return;
        if (!FV.DocumentNumber.valid(String(value))) fail(__('The format must contain {n} or {nnnn} once.'));
    }

    FV.on('GET', 'admin.settings.edit', function () { FV.authorize('admin'); return page(); });

    FV.on('PUT', 'admin.settings.update', function (p, input) {
        FV.authorize('admin');
        input.labor_rate = FV.NumberInput.normalize(input.labor_rate === undefined ? null : input.labor_rate);
        input.vat_rate = FV.NumberInput.normalize(input.vat_rate === undefined ? null : input.vat_rate);
        var data = FV.validate(input, {
            name: ['required', 'string', 'max:80'],
            legal_name: ['nullable', 'string', 'max:255'],
            director: ['nullable', 'string', 'max:255'],
            license: ['nullable', 'string', 'max:255'],
            inn: ['nullable', 'string', 'max:20'],
            phone: ['required', 'string', 'max:30'],
            phone2: ['nullable', 'string', 'max:30'],
            email: ['nullable', 'email', 'max:255'],
            address: ['nullable', 'string', 'max:255'],
            working_hours: ['nullable', 'string', 'max:120'],
            telegram: ['nullable', 'string', 'max:120'],
            instagram: ['nullable', 'string', 'max:120'],
            map_url: ['nullable', urlRule, 'max:1000'],
            bank_name: ['nullable', 'string', 'max:255'],
            bank_account: ['nullable', 'string', 'max:30'],
            bank_mfo: ['nullable', 'string', 'max:10'],
            stat_years: ['nullable', 'string', 'max:20'],
            stat_reports: ['nullable', 'string', 'max:20'],
            stat_clients: ['nullable', 'string', 'max:20'],
            stat_banks: ['nullable', 'string', 'max:20'],
            labor_rate: ['nullable', 'numeric', 'min:0'],
            legal_name_ru: ['nullable', 'string', 'max:255'],
            oked: ['nullable', 'string', 'max:20'],
            membership: ['nullable', 'string', 'max:1000'],
            report_city: ['nullable', 'string', 'max:80'],
            report_script: ['nullable', 'in:latn,cyrl'],
            insurance_policy: ['nullable', 'string', 'max:500'],
            chief_accountant: ['nullable', 'string', 'max:120'],
            vat_rate: ['nullable', 'numeric', 'min:0', 'max:50'],
            require_approval: ['nullable', 'in:0,1'],
            eimzo_signing: ['nullable', 'in:0,1'],
            eimzo_api_keys: ['nullable', 'string', 'max:2000'],
            admin_theme: ['nullable', 'in:classic,modern'],
            admin_color: ['nullable', 'in:azure,orange'],
            public_site: ['nullable', 'in:0,1'],
            contract_number_format: ['nullable', 'string', 'max:40', numberFormat],
            report_number_format: ['nullable', 'string', 'max:40', numberFormat]
        });

        var changes = {};
        Object.keys(data).forEach(function (key) {
            var old = FV.Setting.get(key), value = data[key] === undefined ? null : data[key];
            if (String(old === null ? '' : old) !== String(value === null ? '' : value)) changes[key] = { old: old, 'new': value };
        });
        var values = {};
        Object.keys(data).forEach(function (k) { values[k] = data[k] === undefined ? null : data[k]; });
        FV.Setting.put(values);
        if (Object.keys(changes).length) FV.Activity.record('settings', null, null, changes, 'Settings');
        return FV.back().with('status', __('Settings saved.'));
    });

    /** Certificates, the insurance policy and other company documents appended to every report. */
    FV.on('POST', 'admin.settings.documents.store', function (p, input) {
        FV.authorize('admin');
        FV.validate(input, {
            files: ['required', 'array', 'max:10'],
            'files.*': ['image', 'mimes:jpg,jpeg,png,webp', 'max:8192']
        }, { files: __('Files'), 'files.*': __('File') });
        var files = input.files;
        var documents = FV.CompanyDocuments.all(), puts = [];
        files.forEach(function (file) {
            var ext = String(FV.fileExt(file) || 'jpg').toLowerCase();
            if (ext === 'jpeg') ext = 'jpg';
            var path = 'company/' + uuid() + '.' + ext;
            var name = Array.from(String(file.name)).slice(0, 120).join('').replace(/\s+$/, '');
            documents.push({ name: Array.from(String(file.name)).length > 120 ? name : String(file.name), path: path });
            puts.push(FV.Files.put(path, file));
        });
        FV.CompanyDocuments.save(documents.slice(0, 30));
        FV.Activity.record('uploaded', null, null, { files: files.map(function (f) { return f.name; }) }, 'Company documents');
        return Promise.all(puts).then(function () {
            return FV.back().with('status', FV.trans_choice('{1} File uploaded.|[2,*] :count files uploaded.', files.length));
        });
    });

    FV.on('DELETE', 'admin.settings.documents.destroy', function (p) {
        FV.authorize('admin');
        if (!/^\d+$/.test(String(p.index))) FV.abort(404);
        var documents = FV.CompanyDocuments.all(), i = parseInt(p.index, 10);
        var doc = documents[i];
        if (!doc) FV.abort(404);
        FV.Files.remove(doc.path);
        documents.splice(i, 1);
        FV.CompanyDocuments.save(documents);
        FV.Activity.record('file_deleted', null, null, { file: doc.name }, 'Company documents');
        return FV.back().with('status', __('File deleted.'));
    });

    FV.on('POST', 'admin.settings.currency', function () {
        FV.authorize('admin');
        return FV.Currency.refresh().then(function (count) {
            return FV.back().with('status', __(':count exchange rates updated.', { count: count }));
        }, function () {
            return FV.back().with('error', __('The Central Bank website is not available. Try again later.'));
        });
    });

    /** ValuationReportController::document — a company document, opened in the browser. */
    FV.on('GET', 'admin.report-documents.show', function (p) {
        if (!/^\d+$/.test(String(p.index))) FV.abort(404);
        var doc = FV.CompanyDocuments.all()[parseInt(p.index, 10)];
        if (!doc) FV.abort(404);
        return {
            layout: 'bare', bodyClass: '', documentTitle: doc.name,
            content: '<main style="padding:40px;font-family:Roboto,Arial,sans-serif"><p>' + e(doc.name) + '</p><p class="muted" data-file-state>…</p></main>',
            init: function (root) {
                FV.Files.get(doc.path).then(function (blob) {
                    if (!blob) { root.querySelector('[data-file-state]').textContent = FV.__('Not Found'); return; }
                    location.replace(URL.createObjectURL(blob));
                });
            }
        };
    });

    /* ------------------------------------------------------------------ */
    /* Report texts                                                        */
    /* ------------------------------------------------------------------ */

    function textsPage() {
        var html = '<form method="post" class="form-layout" action="' + FV.route('admin.report-texts.update') + '">' + X.method('put') +
            '<div class="card report-help">' + FV.icon('info', 18) + '<div>' +
            '<p>' + t('These sections are the same in every report. Write them in Uzbek (Latin) — the Cyrillic report is made automatically.') + '</p>' +
            '<p class="muted">' + t('A blank line starts a new paragraph; "- " a list item; "## " a heading; "> " a centred formula; lines with " | " make a table (the first line is the header); **bold**.') + '</p>' +
            '<p class="muted">' + t('A line "[diagramma: row; row]" draws a chart of these table rows over the columns; "[diagramma: column]" draws the rows of that column as bars; "= Title" after the names sets the title.') + '</p>' +
            '</div></div>';
        FV.ReportText.titles().forEach(function (pair) {
            var key = pair[0];
            var custom = phpTrim(FV.Setting.get('report_text_' + key, ''));
            var value = custom || FV.ReportText['default'](key);
            var actions = custom !== ''
                ? '<label class="check check-sm"><input type="checkbox" name="reset[]" value="' + key + '"><span class="check-box">' + FV.icon('check', 12) + '</span><span>' + t('Restore the default text') + '</span></label>'
                : '<span class="badge">' + t('Default text') + '</span>';
            var body = '';
            if (key === 'contract') {
                body += '<p class="field-hint" style="margin-bottom: 8px">' + t('Printed in the service contract after the parties. These words in braces are replaced with the data of the valuation:') + ' ' +
                    FV.ReportText.CONTRACT_PLACEHOLDERS.map(function (ph) { return '<code>{' + ph + '}</code>'; }).join(', ') + '</p>';
            }
            var rows = Math.min(24, Math.max(6, (value.match(/\n/g) || []).length + 2));
            body += '<textarea class="input report-text" name="' + key + '" rows="' + rows + '" spellcheck="false">' + e(FV.old(key, value)) + '</textarea>';
            if (FV.errors.has(key)) body += '<p class="field-error">' + e(FV.errors.first(key)) + '</p>';
            html += X.card({ title: pair[1], icon: 'file-text', actions: actions }, body);
        });
        html += '<div class="card form-actions"><a class="btn btn-ghost" href="' + FV.route('admin.settings.edit') + '">' + t('Cancel') + '</a>' +
            '<button class="btn btn-primary" type="submit">' + FV.icon('check', 16) + ' ' + t('Save') + '</button></div></form>';
        return FV.page({ title: __('Report texts'), subtitle: __('Standard sections of every valuation report'), nav: 'settings', icon: 'scroll-text',
            back: FV.route('admin.settings.edit'), content: html });
    }

    FV.on('GET', 'admin.report-texts.edit', function () { FV.authorize('admin'); return textsPage(); });

    FV.on('PUT', 'admin.report-texts.update', function (p, input) {
        FV.authorize('admin');
        var rules = {};
        FV.ReportText.KEYS.forEach(function (key) { rules[key] = ['nullable', 'string', 'max:60000']; });
        var data = FV.validate(input, rules);
        var reset = input.reset === undefined || input.reset === null ? [] : (Array.isArray(input.reset) ? input.reset : (typeof input.reset === 'object' ? Object.values(input.reset) : [input.reset]));
        reset = reset.map(String);
        var values = {}, changed = [];
        FV.ReportText.KEYS.forEach(function (key) {
            var text = phpTrim(String(data[key] === undefined || data[key] === null ? '' : data[key])).replace(/\r\n/g, '\n');
            // The default text (or an emptied field) is not stored, so later improvements of the default apply.
            var value = reset.indexOf(key) >= 0 || text === '' || text === FV.ReportText['default'](key) ? null : text;
            if (String(FV.Setting.get('report_text_' + key, '')) !== String(value === null ? '' : value)) changed.push(key);
            values['report_text_' + key] = value;
        });
        FV.Setting.put(values);
        if (changed.length) FV.Activity.record('settings', null, null, { sections: changed }, 'Report texts');
        return FV.back().with('status', __('Settings saved.'));
    });
})();
