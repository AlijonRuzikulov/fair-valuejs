/*
 * "Мижозлар" — individuals and legal entities (Admin\ClientController and
 * resources/views/admin/clients: index, portal-form, form, show).
 */
(function () {
    'use strict';

    var FV = window.FV, X = FV.X, e = FV.e, F = FV.Format, O = FV.ObjectPages;
    var Type = FV.Enum.ClientType;
    function t(key, repl) { return e(FV.__(key, repl)); }
    function has(v) { return v !== null && v !== undefined && v !== ''; }
    function own(o, k) { return !!o && Object.prototype.hasOwnProperty.call(o, k); }
    function day(v) { return v ? FV.date.day(v) : v; }
    /** PHP truthiness of a value from old() or the database ("0" is false). */
    function truthy(v) { return !(v === false || v === null || v === undefined || v === '' || v === '0' || v === 0); }

    /** ClientController::type */
    function typeOf(v) { return Type.has(String(v === undefined || v === null ? '' : v)) ? String(v) : 'individual'; }
    function legal(c) { return c.type === 'legal'; }
    function icon(type) { return type === 'legal' ? 'building-2' : 'user'; }

    function find(id) {
        var c = FV.DB.find('clients', parseInt(id, 10));
        if (!c || !FV.Tenant.owns(c)) FV.abort(404);
        return c;
    }

    /** ClientController::query */
    function query(q, type) {
        var term = String(q.q === undefined || q.q === null ? '' : q.q).trim();
        return FV.sortBy(FV.Client.visible().filter(function (c) {
            return !c.deleted_at && c.type === type && (term === '' || FV.Client.matches(c, term)) &&
                (!has(q.region_id) || String(c.region_id) === String(q.region_id));
        }), 'id', true);
    }

    /** The objects of a client, one line per role (MorphToMany with the pivot "role"). */
    function objectsOf(c) {
        var out = [];
        FV.OBJECT_TABLES.forEach(function (table) {
            var alias = FV.MORPH[table];
            FV.DB.table('client_object').forEach(function (p) {
                if (p.client_id !== c.id || p.object_type !== alias) return;
                var row = FV.DB.find(table, p.object_id);
                if (row && FV.Tenant.owns(row)) out.push({ table: table, alias: alias, row: row, role: p.role });
            });
        });
        // sortByDesc('created_at'), stable as PHP's sort.
        return out.map(function (o, i) { return [o, i]; }).sort(function (a, b) {
            var x = String(a[0].row.created_at || ''), y = String(b[0].row.created_at || '');
            return x === y ? a[1] - b[1] : (x < y ? 1 : -1);
        }).map(function (p) { return p[0]; });
    }

    function creatorShort(c) {
        var u = c.created_by ? FV.DB.find('users', c.created_by) : null;
        return u ? FV.User.shortName(u) : '—';
    }

    /* ------------------------------------------------------------------ */
    /* The list                                                            */
    /* ------------------------------------------------------------------ */

    function index(q) {
        var type = typeOf(q.type);
        var pg = FV.paginate(query(q, type), 20);
        var classic = FV.Theme.classic();
        var isLegal = type === 'legal';
        var createUrl = FV.route('admin.clients.create', { type: type });
        var html;

        if (classic) {
            html = '<section class="card list-card"><div class="card-body client-bar">' +
                '<form method="get" action="' + FV.route('admin.clients.index') + '" class="client-search">' + X.hidden('type', type) +
                '<div class="search-box"><input class="input" type="search" name="q" value="' + e(q.q || '') + '" placeholder="' + t('Search') + '" aria-label="' + t('Search') + '">' +
                '<button type="submit" aria-label="' + t('Search') + '">' + FV.icon('search', 16) + '</button></div></form>' +
                '<div class="client-actions"><a class="btn btn-success" href="' + createUrl + '">' + t('Add') + '</a>';
            if (!isLegal) {
                // A photo of the passport is read by the AI of the server; a browser has none.
                html += ' <details class="passport-pop"><summary class="btn btn-info">' + t('Add new (passport)') + '</summary>' +
                    '<form method="post" action="' + FV.route('admin.clients.passport') + '" enctype="multipart/form-data" class="passport-pop-body" data-busy-form>' +
                    '<label for="passport-files">' + t('Photo of the passport page or both sides of the ID card') + '</label>' +
                    '<input id="passport-files" class="input" type="file" name="files[]" accept="image/*,application/pdf" capture="environment" multiple required>' +
                    (FV.Server.documents()
                        ? '<p class="field-hint">' + t('The data is read from the photo and the form opens filled in; check it before saving. The photo is not kept.') + '</p>' +
                          '<button class="btn btn-info" type="submit" data-busy="' + t('Reading…') + '">' + t('Read the passport') + '</button>'
                        : '<p class="field-hint">' + t('Reading documents needs an AI key (ANTHROPIC_API_KEY in .env).') + '</p>') + '</form></details>';
            }
            html += '</div></div>';

            if (!pg.items.length) {
                html += X.empty({ icon: 'users', title: q.q ? null : FV.__('No clients yet'), text: q.q ? FV.__('Try changing the filters or add a new record.') : FV.__('Add the first client — it will appear here.') });
            } else {
                html += '<div class="table-wrap"><table class="table"><thead><tr><th>' + t('Full name (F.I.Sh.)') + '</th><th>' + t('Address of the client') + '</th>' +
                    (isLegal ? '<th>' + t('E-mail') + '</th>' : '') +
                    '<th>' + t('Category of the client') + '</th><th>' + t('Date entered') + '</th><th>' + t('Date changed') + '</th><th>' + t('Created by') + '</th>' +
                    '<th class="t-center">' + t('Process') + '</th></tr></thead><tbody>';
                pg.items.forEach(function (c) {
                    var show = FV.route('admin.clients.show', c.id);
                    var place = [FV.Region.name(c.region_id), FV.District.name(c.district_id)].filter(FV.filled).join(', ');
                    html += '<tr class="client-row"><td>' +
                        (isLegal ? '<a class="client-name" href="' + show + '">' + e(c.director || '. . .') + '</a> <span class="client-company">' + e(c.company_name) + '</span>'
                            : '<a class="client-name" href="' + show + '">' + e(FV.Client.title(c)) + '</a>') + '</td>' +
                        '<td style="max-width: 280px">' + e(c.address || place || '—') + '</td>' +
                        (isLegal ? '<td>' + e(c.email || '—') + '</td>' : '') +
                        '<td><span class="badge badge-info">' + e(Type.label(c.type)) + '</span></td>' +
                        '<td class="nowrap">' + e(F.date(c.created_at)) + '</td><td class="nowrap">' + e(F.date(c.updated_at)) + '</td>' +
                        '<td>' + e(creatorShort(c)) + '</td>' +
                        '<td class="row-buttons"><a class="btn btn-sm btn-info btn-icon" href="' + show + '#files" title="' + t('Photos and documents') + '" aria-label="' + t('Photos and documents') + '">' + FV.icon('image', 15) + '</a> ' +
                        '<a class="btn btn-sm btn-warning btn-icon" href="' + FV.route('admin.clients.edit', c.id) + '" title="' + t('Edit') + '" aria-label="' + t('Edit') + '">' + FV.icon('square-pen', 15) + '</a></td></tr>';
                });
                html += '</tbody></table></div>' + X.pagination(pg);
            }
            html += '</section>';
            return FV.page({ title: isLegal ? FV.__('List of legal entities') : FV.__('List of individuals'), nav: 'clients.' + type, icon: icon(type), content: html });
        }

        html = '<section class="card"><form method="get" class="card-body" action="' + FV.route('admin.clients.index') + '">' + X.hidden('type', type) +
            '<div class="filters" data-filters><div class="field span-6"><label for="q">' + t('Search') + '</label><div class="search-box">' +
            '<input id="q" class="input" type="search" name="q" value="' + e(q.q || '') + '" placeholder="' + (isLegal ? t('Name, TIN, phone…') : t('Full name, passport, PINFL, phone…')) + '">' +
            '<button type="submit" aria-label="' + t('Search') + '">' + FV.icon('search', 16) + '</button></div></div>' +
            X.select({ name: 'region_id', label: FV.__('Region'), options: FV.Region.options(), value: q.region_id, placeholder: FV.__('All'), span: 4 }) +
            '<div class="filter-actions span-2"><button class="btn btn-dark" type="submit">' + FV.icon('filter', 16) + ' ' + t('Filter') + '</button>' +
            '<a class="btn btn-ghost btn-icon" href="' + FV.route('admin.clients.index', { type: type }) + '" aria-label="' + t('Reset') + '">' + FV.icon('x', 16) + '</a></div></div>' +
            '<button type="button" class="btn btn-sm filter-toggle" data-filter-toggle>' + FV.icon('sliders-horizontal', 14) + ' ' + t('Filters') + '</button></form></section>';

        html += '<section class="card"><nav class="tabs">' + Type.cases.map(function (c) {
            return '<a href="' + FV.route('admin.clients.index', { type: c }) + '" class="' + FV.cls('tab', { 'is-active': type === c }) + '">' + FV.icon(icon(c), 16) + ' ' + e(Type.plural(c)) + '</a>';
        }).join('') + '</nav>' +
            '<div class="list-toolbar"><p class="list-total">' + t('Total') + ': <strong>' + pg.total + '</strong></p><div class="row-flex">' +
            '<a class="btn" href="' + FV.route('admin.clients.export', Object.assign({ type: type }, FV.request.query)) + '">' + FV.icon('file-spreadsheet', 16) + ' ' + t('Excel') + '</a>' +
            '<a class="btn btn-primary" href="' + createUrl + '">' + FV.icon('plus', 16) + ' ' + t('Add') + '</a></div></div>';

        if (!pg.items.length) {
            var searching = Object.keys(FV.request.except(['page', 'type'])).some(function (k) { return FV.filled(FV.request.query[k]); });
            html += X.empty({ icon: 'users', title: searching ? null : FV.__('No clients yet'), text: searching ? FV.__('Try changing the filters or add a new record.') : FV.__('Add the first client — it will appear here.'),
                slot: searching ? '' : '<a class="btn btn-primary" href="' + createUrl + '">' + FV.icon('plus', 16) + ' ' + t('Add') + '</a>' });
        } else {
            html += '<div class="table-wrap"><table class="table"><thead><tr><th>#</th><th>' + (isLegal ? t('Company name') : t('Full name')) + '</th>' +
                '<th>' + (isLegal ? t('TIN') : t('Passport / PINFL')) + '</th><th>' + t('Phone') + '</th><th>' + t('Address') + '</th>' +
                '<th class="t-center">' + t('Objects') + '</th><th class="t-actions"><span class="sr-only">' + t('Actions') + '</span></th></tr></thead><tbody>';
            pg.items.forEach(function (c) {
                var objects = objectsOf(c).length;
                var show = FV.route('admin.clients.show', c.id);
                html += '<tr><td class="muted num">' + c.id + '</td>' +
                    '<td><a class="cell-title" href="' + show + '">' + e(FV.Client.title(c)) + '</a>' +
                    '<span class="cell-sub">' + e(isLegal ? (c.director ? FV.__('Director') + ': ' + c.director : '') : (c.birth_date ? F.date(c.birth_date) : '')) + '</span></td>' +
                    '<td class="num">' + (isLegal ? e(c.inn || '—') : e(FV.Client.document(c) || '—') + (c.pinfl ? ' <span class="cell-sub">' + e(c.pinfl) + '</span>' : '')) + '</td>' +
                    '<td class="nowrap">' + e(c.phone ? F.phone(c.phone) : '—') + '</td>' +
                    '<td style="max-width: 280px">' + e([FV.Region.name(c.region_id), FV.District.name(c.district_id)].filter(FV.filled).join(', ') || '—') + '<span class="cell-sub">' + e(c.address || '') + '</span></td>' +
                    '<td class="t-center"><span class="' + FV.cls('badge', { 'badge-brand': objects, 'badge-muted': !objects }) + '">' + objects + '</span></td>' +
                    '<td class="t-actions"><div class="row-actions"><a class="btn btn-sm btn-icon" href="' + show + '" aria-label="' + t('View') + '" title="' + t('View') + '">' + FV.icon('eye', 16) + '</a>' +
                    '<a class="btn btn-sm btn-icon" href="' + FV.route('admin.clients.edit', c.id) + '" aria-label="' + t('Edit') + '" title="' + t('Edit') + '">' + FV.icon('pencil', 16) + '</a></div></td></tr>';
            });
            html += '</tbody></table></div>' + X.pagination(pg);
        }
        html += '</section>';
        return FV.page({ title: Type.plural(type), subtitle: FV.__('Clients'), nav: 'clients.' + type, icon: icon(type), content: html });
    }

    /* ------------------------------------------------------------------ */
    /* The forms                                                           */
    /* ------------------------------------------------------------------ */

    function errorsToast() {
        return FV.errors.any() ? '<div class="toast toast-error" role="alert">' + FV.icon('triangle-alert', 18) + ' ' + t('Please correct the highlighted fields.') + '</div>' : '';
    }

    /** portal-form: $list — the values in the script of the language, the one saved kept when it is not in the list. */
    function choices(values, current) {
        var list = values.slice();
        if (FV.filled(current) && list.indexOf(current) < 0) list.push(current);
        return list.map(function (v) { return [v, FV.currentLocale() === 'oz' ? FV.toCyrillic(v) : FV.ReportScript.latin(v)]; });
    }

    function regionSelect(c, label, placeholder, span, attrs) {
        return X.select({ name: 'region_id', label: label, options: FV.Region.options(), value: c.region_id, placeholder: placeholder, span: span, required: attrs.required, attrs: 'data-region-select="data-region-select"' });
    }
    function districtSelect(c, label, placeholder, span, attrs) {
        return X.select({ name: 'district_id', label: label, options: O.districtOptions(FV.old('region_id', c.region_id)), value: c.district_id, placeholder: placeholder, span: span, required: attrs.required, attrs: 'data-district-select="data-district-select"' });
    }

    function portalForm(c) {
        var isLegal = legal(c), exists = !!c.id;
        var back = exists ? FV.route('admin.clients.show', c.id) : FV.route('admin.clients.index', { type: c.type });
        var head = FV.Client.directorParts(c);
        var passport = ((c.passport_series || '') + ' ' + (c.passport_number || '')).trim();
        var oldSeries = FV.old('passport_series');
        var html = '<section class="card portal-card"><header class="portal-card-head"><h2>' + (isLegal ? t('Enter the data of the legal entity') : t('Enter the data of the individual')) + '</h2></header>' +
            '<form method="post" class="portal-card-body" action="' + (exists ? FV.route('admin.clients.update', c.id) : FV.route('admin.clients.store')) + '">' +
            (exists ? X.method('put') : X.hidden('type', c.type)) + X.hidden('_portal', '1') + errorsToast() + '<div class="portal-cols">';
        if (isLegal) {
            html += '<div class="portal-col form-grid">' +
                X.select({ name: 'organization', label: FV.__('Organisation'), options: choices(FV.Client.ORGANIZATIONS, c.organization), value: c.organization, placeholder: '', span: 12, required: true }) +
                X.select({ name: 'management', label: FV.__('Form of management'), options: choices(FV.Client.MANAGEMENT, c.management), value: c.management, placeholder: '', span: 12, required: true }) +
                X.field({ name: 'company_name', label: FV.__('Name of the organisation'), value: c.company_name, span: 12, required: true }) +
                X.field({ name: 'director_last_name', label: FV.__('Last name of the head'), value: head[0], span: 12, required: true }) +
                X.field({ name: 'director_first_name', label: FV.__('First name of the head'), value: head[1], span: 12, required: true }) +
                X.field({ name: 'director_middle_name', label: FV.__('Patronymic of the head'), value: head[2], span: 12, required: true }) +
                X.field({ name: 'director_position', label: FV.__('Position'), value: c.director_position, span: 12, required: true }) +
                regionSelect(c, FV.__('Region of the client'), '', 12, { required: true }) +
                districtSelect(c, FV.__('District of the client'), '', 12, { required: true }) +
                X.field({ name: 'address', label: FV.__('Address of the organisation'), value: c.address, span: 12, required: true }) +
                '</div><div class="portal-col form-grid">' +
                X.field({ name: 'phone', type: 'tel', label: FV.__('Phone number'), value: c.phone, span: 12, required: true, attrs: 'placeholder="+998 (XX) XXX XXXX" data-empty-alert="' + t('Enter the phone number!') + '"' }) +
                X.field({ name: 'email', type: 'email', label: FV.__('E-mail'), value: c.email, span: 12, required: true }) +
                X.field({ name: 'bank_account', label: FV.__('Account number'), value: c.bank_account, span: 12, required: true, attrs: 'inputmode="numeric" maxlength="24" data-empty-alert="' + t('Enter the account number!') + '"' }) +
                X.field({ name: 'inn', label: FV.__('TIN (INN)'), value: c.inn, span: 12, required: true, attrs: 'data-history="inn" inputmode="numeric" maxlength="9" data-empty-alert="' + t('Enter the TIN!') + '"' }) +
                X.field({ name: 'bank_mfo', label: FV.__('MFO'), value: c.bank_mfo, span: 12, required: true, attrs: 'inputmode="numeric" maxlength="5" data-empty-alert="' + t('Enter the MFO!') + '"' }) +
                X.field({ name: 'bank_name', label: FV.__('Name of the bank'), value: c.bank_name, span: 12, required: true }) +
                '<div class="field span-12">' + X.hidden('single_tax', '0') +
                '<label class="tick"><input type="checkbox" name="single_tax" value="1"' + (truthy(FV.old('single_tax', c.single_tax)) ? ' checked' : '') + '> <span>' + t('Single tax payer') + '</span></label></div></div>';
        } else {
            html += '<div class="portal-col form-grid">' +
                X.field({ name: 'last_name', label: FV.__('Last name'), value: c.last_name, span: 12, required: true }) +
                X.field({ name: 'first_name', label: FV.__('First name'), value: c.first_name, span: 12, required: true }) +
                X.field({ name: 'middle_name', label: FV.__('Patronymic'), value: c.middle_name, span: 12, required: true }) +
                regionSelect(c, FV.__('Region of the client'), '', 12, { required: true }) +
                districtSelect(c, FV.__('District of the client'), '', 12, { required: true }) +
                X.field({ name: 'address', label: FV.__('Address of the client'), value: c.address, span: 12, required: true }) +
                '</div><div class="portal-col form-grid">' +
                X.field({ name: 'phone', type: 'tel', label: FV.__('Phone number'), value: c.phone, span: 12, required: true, attrs: 'placeholder="+998 (XX) XXX XXXX" data-empty-alert="' + t('Enter the phone number!') + '"' }) +
                X.field({ name: 'passport', label: FV.__('Passport series and number'), span: 12, required: true,
                    value: FV.old('passport', passport || (oldSeries ? oldSeries + ' ' + (FV.old('passport_number') || '') : null)),
                    attrs: 'data-history="passport" data-passport="data-passport" maxlength="10" autocapitalize="characters" autocomplete="off" placeholder="AA 1234567" data-empty-alert="' + t('Enter the passport series and number!') + '" ' +
                        'data-upper="data-upper" pattern="\\s*[A-Za-z]{2}\\s*[0-9]{7}\\s*" title="' + t('Two capital letters and seven digits, e.g. AA 1234567') + '"' }) +
                X.field({ name: 'pinfl', label: FV.__('Personal identification number of the individual (PINFL, 14 digits)'), value: c.pinfl, span: 12, required: true, attrs: 'data-history="pinfl" inputmode="numeric" maxlength="14"' }) +
                X.field({ name: 'passport_issued_at', type: 'date', label: FV.__('Date the passport was issued'), value: day(c.passport_issued_at), span: 12, required: true }) +
                X.field({ name: 'passport_issued_by', label: FV.__('Issued by'), value: c.passport_issued_by, span: 12, required: true }) + '</div>';
        }
        html += '</div><div class="portal-actions portal-center"><a class="btn btn-fill-danger" href="' + back + '">' + t('Cancel') + '</a> ' +
            '<button class="btn btn-success" type="submit">' + t('Save') + '</button></div></form></section>';
        return FV.page({ title: isLegal ? FV.__('Data of a legal entity') : FV.__('Data of an individual'), nav: 'clients.' + c.type, icon: icon(c.type), content: html });
    }

    function modernForm(c) {
        var isLegal = legal(c), exists = !!c.id;
        var back = exists ? FV.route('admin.clients.show', c.id) : FV.route('admin.clients.index', { type: c.type });
        var html = '<form method="post" class="form-layout" action="' + (exists ? FV.route('admin.clients.update', c.id) : FV.route('admin.clients.store')) + '">' +
            (exists ? X.method('put') : X.hidden('type', c.type)) + errorsToast();
        if (isLegal) {
            html += X.card({ title: FV.__('Company details'), icon: 'building-2' }, '<div class="form-grid">' +
                X.field({ name: 'company_name', label: FV.__('Company name'), value: c.company_name, span: 8, required: true, attrs: 'placeholder="&quot;Example&quot; MChJ"' }) +
                X.field({ name: 'inn', label: FV.__('TIN'), value: c.inn, span: 4, attrs: 'data-history="inn" inputmode="numeric" maxlength="9" placeholder="123456789"' }) +
                X.field({ name: 'director', label: FV.__('Director'), value: c.director, span: 6 }) +
                X.field({ name: 'oked', label: FV.__('OKED'), value: c.oked, span: 3 }) +
                X.field({ name: 'bank_mfo', label: FV.__('MFO'), value: c.bank_mfo, span: 3, attrs: 'inputmode="numeric" maxlength="5"' }) +
                X.field({ name: 'bank_name', label: FV.__('Bank'), value: c.bank_name, span: 6 }) +
                X.field({ name: 'bank_account', label: FV.__('Bank account'), value: c.bank_account, span: 6, attrs: 'inputmode="numeric" maxlength="24" placeholder="20208000…"' }) + '</div>');
        } else {
            html += X.card({ title: FV.__('Personal details'), icon: 'user' }, '<div class="form-grid">' +
                X.field({ name: 'last_name', label: FV.__('Last name'), value: c.last_name, span: 4, required: true }) +
                X.field({ name: 'first_name', label: FV.__('First name'), value: c.first_name, span: 4, required: true }) +
                X.field({ name: 'middle_name', label: FV.__('Middle name'), value: c.middle_name, span: 4 }) +
                X.field({ name: 'birth_date', type: 'date', label: FV.__('Date of birth'), value: day(c.birth_date), span: 3 }) +
                X.field({ name: 'pinfl', label: FV.__('PINFL'), value: c.pinfl, span: 3, hint: FV.__('14 digits'), attrs: 'data-history="pinfl" inputmode="numeric" maxlength="14"' }) +
                X.field({ name: 'passport_series', label: FV.__('Passport series'), value: c.passport_series, span: 2,
                    attrs: 'maxlength="2" placeholder="AA" data-upper="data-upper" data-letters="data-letters" data-next="passport_number" autocapitalize="characters" pattern="[A-Za-z]{2}" title="' + t('Two capital letters, e.g. AA') + '"' }) +
                X.field({ name: 'passport_number', label: FV.__('Passport number'), value: c.passport_number, span: 4,
                    attrs: 'data-history="passport" data-history-series="passport_series" data-digits="data-digits" placeholder="1234567" inputmode="numeric" maxlength="7" pattern="[0-9]{7}" title="' + t('Seven digits, e.g. 1234567') + '"' }) +
                X.field({ name: 'passport_issued_by', label: FV.__('Issued by'), value: c.passport_issued_by, span: 8 }) +
                X.field({ name: 'passport_issued_at', type: 'date', label: FV.__('Date of issue'), value: day(c.passport_issued_at), span: 4 }) + '</div>');
        }
        html += X.card({ title: FV.__('Contacts and address'), icon: 'phone' }, '<div class="form-grid">' +
            X.field({ name: 'phone', type: 'tel', label: FV.__('Phone'), value: c.phone, span: 4, attrs: 'placeholder="+998 90 123-45-67"' }) +
            X.field({ name: 'phone2', type: 'tel', label: FV.__('Additional phone'), value: c.phone2, span: 4 }) +
            X.field({ name: 'email', type: 'email', label: FV.__('E-mail'), value: c.email, span: 4 }) +
            regionSelect(c, FV.__('Region'), '—', 4, {}) +
            districtSelect(c, FV.__('District / city'), '—', 4, {}) +
            X.field({ name: 'address', label: FV.__('Address'), value: c.address, span: 4 }) +
            X.textarea({ name: 'notes', label: FV.__('Notes'), value: c.notes }) + '</div>');
        html += '<div class="card form-actions"><a class="btn btn-ghost" href="' + back + '">' + t('Cancel') + '</a>' +
            '<button class="btn btn-primary" type="submit">' + FV.icon('check', 16) + ' ' + t('Save') + '</button></div></form>';
        return FV.page({ title: exists ? FV.Client.title(c) : FV.__('New client') + ': ' + Type.label(c.type).toLowerCase(), subtitle: FV.__('Clients'),
            nav: 'clients.' + c.type, icon: icon(c.type), back: back, content: html });
    }

    function form(c) { return FV.Theme.classic() ? portalForm(c) : modernForm(c); }

    /* ------------------------------------------------------------------ */
    /* The card of a client                                                */
    /* ------------------------------------------------------------------ */

    /** objects/_attachments: the files of a client or of a valuation object. */
    FV.Attachment.card = function (table, owner) {
        var files = FV.sortBy(FV.DB.where('attachments', function (a) { return a.attachable_type === FV.MORPH[table] && a.attachable_id === owner.id; }), 'id', true);
        var first = function (prefix) {
            var keys = Object.keys(FV.current.errors || {}).filter(function (k) { return k.indexOf(prefix) === 0; });
            return keys.length ? FV.current.errors[keys[0]][0] : null;
        };
        var html = '<form method="post" action="' + FV.route('admin.attachments.store') + '" enctype="multipart/form-data" data-upload>' +
            X.hidden('type', FV.MORPH[table]) + X.hidden('id', owner.id) +
            '<label class="dropzone" data-dropzone>' + FV.icon('upload', 22) +
            '<span><strong>' + t('Choose files') + '</strong> ' + t('or drag them here') + '</span>' +
            '<span class="faint">PDF, Word, Excel, JPG, PNG · ' + t('up to :size MB', { size: 20 }) + '</span>' +
            '<input type="file" name="files[]" multiple accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.webp,.heic,.zip,.rar,.txt" data-upload-input></label>' +
            FV.errorP('files') + (first('files.') ? '<p class="field-error">' + e(first('files.')) + '</p>' : '') + '</form>';
        if (files.length) {
            html += '<ul class="file-list">' + files.map(function (file) {
                var up = file.uploaded_by ? FV.DB.find('users', file.uploaded_by) : null;
                return '<li class="file"><span class="file-ext">' + e(FV.Attachment.extension(file)) + '</span>' +
                    '<div class="file-meta"><a href="' + FV.route('admin.attachments.show', file.id) + '" target="_blank" data-attachment-link="' + file.id + '">' + e(file.name) + '</a>' +
                    '<small>' + e(F.bytes(file.size)) + ' · ' + e(F.datetime(file.created_at)) + (up ? ' · ' + e(up.name) : '') + '</small></div>' +
                    '<a class="btn btn-sm btn-icon btn-ghost" href="' + FV.route('admin.attachments.show', { attachment: file.id, download: 1 }) + '" title="' + t('Download') + '" aria-label="' + t('Download') + '" data-attachment-link="' + file.id + '" data-download="' + e(file.name) + '">' + FV.icon('download', 16) + '</a>' +
                    (FV.can('delete-records') ? '<form method="post" action="' + FV.route('admin.attachments.destroy', file.id) + '" data-confirm="' + t('Delete this file?') + '">' + X.method('delete') +
                        '<button class="btn btn-sm btn-icon btn-ghost btn-danger" type="submit" title="' + t('Delete') + '" aria-label="' + t('Delete') + '">' + FV.icon('trash-2', 16) + '</button></form>' : '') + '</li>';
            }).join('') + '</ul>';
        }
        return X.card({ title: FV.__('Attachments'), icon: 'paperclip', attrs: 'id="files"' }, html);
    };

    function showPage(c) {
        var isLegal = legal(c);
        var objects = objectsOf(c);
        var d = X.detail;
        var details = isLegal
            ? d(FV.__('Company name'), c.company_name, { wide: true }) + d(FV.__('TIN'), c.inn) + d(FV.__('Director'), c.director) + d(FV.__('OKED'), c.oked) +
                d(FV.__('Bank'), c.bank_name) + d(FV.__('MFO'), c.bank_mfo) + d(FV.__('Bank account'), c.bank_account)
            : d(FV.__('Full name'), FV.Client.title(c), { wide: true }) + d(FV.__('Date of birth'), c.birth_date ? F.date(c.birth_date) : null) + d(FV.__('PINFL'), c.pinfl) +
                d(FV.__('Passport'), FV.Client.document(c)) +
                d(FV.__('Issued'), ((c.passport_issued_by || '') + (c.passport_issued_at ? ', ' + F.date(c.passport_issued_at) : '')).replace(/^[, ]+|[, ]+$/g, ''));
        var phones = (c.phone ? '<a href="' + e(F.telLink(c.phone)) + '">' + e(F.phone(c.phone)) + '</a>' : '') +
            (c.phone2 ? '<br><a href="' + e(F.telLink(c.phone2)) + '">' + e(F.phone(c.phone2)) + '</a>' : '') +
            (!c.phone && !c.phone2 ? '<span class="muted">—</span>' : '');
        details += d(FV.__('Phone'), null, { slot: phones }) + d(FV.__('E-mail'), c.email) +
            d(FV.__('Address'), [FV.Region.name(c.region_id), FV.District.name(c.district_id), c.address].filter(FV.filled).join(', '), { wide: true });

        var table = objects.length ? '<div class="table-wrap"><table class="table"><thead><tr><th>' + t('Object') + '</th><th>' + t('Role') + '</th><th>' + t('Status') + '</th><th class="t-right">' + t('Value') + '</th></tr></thead><tbody>' +
            objects.map(function (o) {
                var meta = FV.Objects[o.alias];
                return '<tr><td><a class="cell-title" href="' + FV.route('admin.' + meta.slug + '.show', o.row.id) + '">' + e(meta.title(o.row)) + '</a>' +
                    '<span class="cell-sub">' + e(meta.typeLabel(o.row)) + (o.row.report_number ? ' · № ' + e(o.row.report_number) : '') + '</span></td>' +
                    '<td>' + e(FV.Enum.PersonRole.label(o.role)) + '</td><td>' + X.status(o.row.status) + '</td>' +
                    '<td class="t-right cell-num">' + (o.row.market_value !== null && o.row.market_value !== undefined ? e(F.money(o.row.market_value)) : '—') + '</td></tr>';
            }).join('') + '</tbody></table></div>'
            : X.empty({ icon: 'layers', title: FV.__('No objects yet'), text: FV.__('Objects appear here when the client is added to them as a person.') });

        var sum = objects.reduce(function (s, o) { return s + Number(o.row.market_value || 0); }, 0);
        var add = [
            ['admin.real-estates.create', { kind: 'nonresidential', client: c.id }, 'building', 'Non-residential'],
            ['admin.real-estates.create', { kind: 'residential', client: c.id }, 'house', 'Residential'],
            ['admin.vehicles.create', { client: c.id }, 'car', 'Vehicle'],
            ['admin.assets.create', { client: c.id }, 'boxes', 'Movable property'],
            ['admin.damage-cases.create', { client: c.id }, 'wrench', 'Damage assessment'],
            ['admin.other-assets.create', { client: c.id }, 'monitor', 'Other property']
        ].map(function (a) { return '<a class="btn" href="' + FV.route(a[0], a[1]) + '">' + FV.icon(a[2], 16) + ' ' + t(a[3]) + '</a>'; }).join('');

        var html = '<div class="grid grid-main"><div class="stack">' +
            X.card({ title: isLegal ? FV.__('Company details') : FV.__('Personal details'), icon: icon(c.type) }, '<dl class="details">' + details + '</dl>') +
            X.card({ title: FV.__('Valuation objects'), icon: 'layers', flush: true }, table) +
            FV.Attachment.card('clients', c) +
            (c.notes ? X.card({ title: FV.__('Notes'), icon: 'message-circle' }, '<p style="white-space: pre-line">' + e(c.notes) + '</p>') : '') +
            '</div><aside class="stack"><div class="hero-card"><p class="label">' + t('Objects valued') + '</p><p class="value">' + objects.length + '</p><div class="split">' +
            '<div class="split-row"><span>' + t('Completed') + '</span><strong>' + objects.filter(function (o) { return o.row.status === 'completed'; }).length + '</strong></div>' +
            '<div class="split-row"><span>' + t('Total value') + '</span><strong>' + e(F.compact(sum)) + ' ' + t('sum') + '</strong></div>' +
            '<div class="split-row"><span>' + t('Client since') + '</span><strong>' + e(F.date(c.created_at)) + '</strong></div></div></div>' +
            X.card({ title: FV.__('Add an object'), icon: 'plus' }, '<div class="stack" style="gap: 8px">' + add + '</div><p class="field-hint" style="margin-top: 10px">' + t('The client is added to the new object as its owner.') + '</p>') +
            O.activityCard('clients', c) + '</aside></div>';

        var actions = '<a class="btn btn-primary" href="' + FV.route('admin.clients.edit', c.id) + '">' + FV.icon('pencil', 16) + ' ' + t('Edit') + '</a>' +
            (FV.can('delete-records') ? '<form method="post" action="' + FV.route('admin.clients.destroy', c.id) + '" data-confirm="' + t('Delete this client?') + '">' + X.method('delete') +
                '<button class="btn btn-danger btn-icon" type="submit" aria-label="' + t('Delete') + '" title="' + t('Delete') + '">' + FV.icon('trash-2', 16) + '</button></form>' : '');
        return FV.page({ title: FV.Client.title(c), subtitle: Type.label(c.type), nav: 'clients.' + c.type, icon: icon(c.type),
            back: FV.route('admin.clients.index', { type: c.type }), actions: actions, content: html });
    }

    /* ------------------------------------------------------------------ */
    /* Saving                                                              */
    /* ------------------------------------------------------------------ */

    /** ClientController::validated */
    function validated(input, client) {
        var type = client ? client.type : (Type.has(String(input.type === undefined || input.type === null ? '' : input.type)) ? String(input.type) : null);
        var individual = type === 'individual';
        function filled(k) { return FV.filled(input[k]); }

        // The form of the classic look: the passport in one box ("AA 1234567"), the head of a company in three.
        if (own(input, 'passport')) {
            var passport = String(input.passport === null || input.passport === undefined ? '' : input.passport).replace(/\s+/g, '').toUpperCase();
            var m = /^([A-Z]{2})(\d{7})$/.exec(passport);
            input.passport_series = m ? m[1] : null;
            input.passport_number = m ? m[2] : null;
        }
        if (own(input, 'director_last_name')) {
            input.director = [input.director_last_name, input.director_first_name, input.director_middle_name].filter(FV.filled).join(' ').trim() || null;
        }
        var portal = FV.bool(input._portal);

        input.passport_series = filled('passport_series') ? String(input.passport_series).trim().toUpperCase() : null;
        input.passport_number = filled('passport_number') ? String(input.passport_number).replace(/\s+/g, '') : null;
        input.pinfl = filled('pinfl') ? String(input.pinfl).replace(/\D/g, '') : null;
        input.inn = filled('inn') ? String(input.inn).replace(/\D/g, '') : null;
        input.bank_account = filled('bank_account') ? String(input.bank_account).replace(/\D/g, '') : null;

        var district = function (key, value, fail) {
            if (!has(value)) return;
            var row = FV.DB.find('districts', parseInt(value, 10));
            if (!row || String(row.region_id) !== String(parseInt(input.region_id, 10) || 0)) fail();
        };
        var rules = {
            type: [client ? 'nullable' : 'required', 'in:' + Type.cases.join(',')],
            last_name: (individual ? ['required'] : []).concat(['nullable', 'string', 'max:255']),
            first_name: (individual ? ['required'] : []).concat(['nullable', 'string', 'max:255']),
            middle_name: ['nullable', 'string', 'max:255'],
            birth_date: ['nullable', 'date', 'before:today'],
            pinfl: ['nullable', 'digits:14'],
            passport_series: ['nullable', 'regex:/^[A-Z]{2}$/'],
            passport_number: ['nullable', 'regex:/^\\d{7}$/'],
            passport_issued_by: ['nullable', 'string', 'max:255'],
            passport_issued_at: ['nullable', 'date'],
            company_name: (!individual ? ['required'] : []).concat(['nullable', 'string', 'max:255']),
            inn: ['nullable', 'digits:9'],
            director: ['nullable', 'string', 'max:255'],
            oked: ['nullable', 'string', 'max:10'],
            bank_name: ['nullable', 'string', 'max:255'],
            bank_mfo: ['nullable', 'digits:5'],
            bank_account: ['nullable', 'digits:20'],
            phone: ['nullable', 'string', 'max:30'],
            phone2: ['nullable', 'string', 'max:30'],
            email: ['nullable', 'email', 'max:255'],
            region_id: ['nullable', 'integer', 'exists:regions'],
            district_id: ['nullable', 'integer', district],
            address: ['nullable', 'string', 'max:255'],
            notes: ['nullable', 'string', 'max:5000'],
            organization: ['nullable', 'string', 'max:100'],
            management: ['nullable', 'string', 'max:100'],
            director_position: ['nullable', 'string', 'max:255'],
            single_tax: ['nullable', 'boolean']
        };
        // What the portal's form asks for (the later keys of the PHP array replace the earlier ones in place).
        if (portal) {
            Object.assign(rules, individual ? {
                middle_name: ['required', 'string', 'max:255'],
                passport: ['required', 'regex:/^\\s*[A-Za-z]{2}\\s*\\d{7}\\s*$/'],
                pinfl: ['required', 'digits:14'],
                passport_issued_at: ['required', 'date'],
                passport_issued_by: ['required', 'string', 'max:255'],
                region_id: ['required', 'integer', 'exists:regions'],
                district_id: ['required', 'integer', district],
                address: ['required', 'string', 'max:255'],
                phone: ['required', 'string', 'max:30']
            } : {
                organization: ['required', 'string', 'max:100'],
                management: ['required', 'string', 'max:100'],
                director_last_name: ['required', 'string', 'max:80'],
                director_first_name: ['required', 'string', 'max:80'],
                director_middle_name: ['required', 'string', 'max:80'],
                director_position: ['required', 'string', 'max:255'],
                region_id: ['required', 'integer', 'exists:regions'],
                district_id: ['required', 'integer', district],
                address: ['required', 'string', 'max:255'],
                phone: ['required', 'string', 'max:30'],
                email: ['required', 'email', 'max:255'],
                bank_account: ['required', 'digits:20'],
                inn: ['required', 'digits:9'],
                bank_mfo: ['required', 'digits:5'],
                bank_name: ['required', 'string', 'max:255']
            });
        }
        var data = FV.validate(input, rules, {
            passport: FV.__('Passport series and number'), middle_name: FV.__('Middle name'), pinfl: FV.__('PINFL'), inn: FV.__('TIN'),
            bank_mfo: FV.__('MFO'), bank_account: FV.__('Bank account'), last_name: FV.__('Last name'), first_name: FV.__('First name'), company_name: FV.__('Company name')
        });

        // The type of an existing client never changes.
        if (client) delete data.type;
        ['passport', 'director_last_name', 'director_first_name', 'director_middle_name'].forEach(function (k) { delete data[k]; });
        // The date of birth is written in the PINFL.
        if (!has(data.birth_date)) {
            var born = FV.Client.birthDateFromPinfl(data.pinfl);
            if (born) data.birth_date = born;
        }
        // Casts: dates as the database keeps them, integers, the boolean.
        ['birth_date', 'passport_issued_at'].forEach(function (k) { if (own(data, k)) data[k] = has(data[k]) ? FV.date.str(FV.date.parse(data[k])) : null; });
        ['region_id', 'district_id'].forEach(function (k) { if (own(data, k)) data[k] = has(data[k]) ? parseInt(data[k], 10) : null; });
        if (own(data, 'single_tax')) data.single_tax = has(data.single_tax) ? FV.bool(data.single_tax) : null;
        return data;
    }

    /* ------------------------------------------------------------------ */
    /* Routes                                                              */
    /* ------------------------------------------------------------------ */

    FV.on('GET', 'admin.clients.index', function (p, q) { return index(q); });

    FV.on('GET', 'admin.clients.create', function (p, q) { return form({ type: typeOf(q.type) }); });

    FV.on('POST', 'admin.clients.store', function (p, input) {
        var c = FV.DB.insert('clients', validated(input, null));
        return FV.redirect(FV.route('admin.clients.show', c.id)).with('status', FV.__('Client added.'));
    });

    FV.on('GET', 'admin.clients.show', function (p) {
        var c = find(p.client);
        FV.Activity.recordView('clients', c);
        return showPage(c);
    });

    FV.on('GET', 'admin.clients.edit', function (p) { return form(find(p.client)); });

    FV.on('PUT', 'admin.clients.update', function (p, input) {
        var c = find(p.client);
        FV.DB.update('clients', c, validated(input, c));
        return FV.redirect(FV.route('admin.clients.show', c.id)).with('status', FV.__('Changes saved.'));
    });

    FV.on('DELETE', 'admin.clients.destroy', function (p) {
        FV.authorize('delete-records');
        var c = find(p.client);
        FV.DB.remove('clients', c);
        return FV.redirect(FV.route('admin.clients.index', { type: c.type })).with('status', FV.__('Deleted.'));
    });

    /** "Qo'shish yangi (pasport)": reading a passport needs the AI of the server. */
    FV.on('POST', 'admin.clients.passport', function (p, input) {
        FV.throttle('clients.passport', 10, 1);
        var files = (Array.isArray(input.files) ? input.files : []).filter(function (f) { return f instanceof File && (f.name || f.size); });
        FV.validate(Object.assign({}, input, { files: files }), {
            files: ['required', 'array', 'min:1', 'max:2'],
            'files.*': ['file', function (key, file, fail) {
                var ext = FV.fileExt(file);
                if (['jpg', 'jpeg', 'png', 'webp', 'pdf'].indexOf(ext) < 0) fail(FV.validationMessage('mimes', { attribute: FV.__('Photo of the passport'), values: 'jpg, jpeg, png, webp, pdf' }));
                else if (file.size / 1024 > 10240) fail(FV.validationMessage('max.file', { attribute: FV.__('Photo of the passport'), max: 10240 }));
            }]
        }, { files: FV.__('Photo of the passport') });
        if (!FV.Server.documents()) return FV.back().with('error', FV.__('Reading documents needs an AI key (ANTHROPIC_API_KEY in .env).'));

        return FV.DocumentData.files(files.map(function (f) { return { name: f.name, mime: uploadMime(f), blob: f }; }))
            .then(FV.Server.readDocuments)
            .then(function (read) {
                var person = {};
                FV.DocumentData.PERSON.forEach(function (k) { if (read.person && FV.filled(read.person[k])) person[k] = read.person[k]; });
                FV.Activity.record('passport_read', null, null, { fields: Object.keys(person) });
                if (!Object.keys(person).length) return FV.back().with('error', FV.__('Nothing was read from the photo. Take a clearer photo of the passport page or the ID card.'));
                return FV.redirect(FV.route('admin.clients.create', { type: 'individual' })).withInput(person)
                    .with('status', FV.__('The passport has been read: check the data before saving.'));
            }, function (err) {
                console.error(err);
                return FV.back().with('error', FV.__('The documents could not be read: :reason', { reason: FV.Server.reason(err).slice(0, 200) }));
            });
    });

    /** The type of an uploaded photo or PDF (the browser may not know it). */
    function uploadMime(f) { return f.type || (FV.fileExt(f) === 'pdf' ? 'application/pdf' : 'image/jpeg'); }

    FV.on('GET', 'admin.clients.export', function (p, q) {
        var type = typeOf(q.type);
        var cols = type === 'legal' ? [
            ['№', function (c) { return c.id; }],
            [FV.__('Company name'), function (c) { return c.company_name; }],
            [FV.__('TIN'), function (c) { return c.inn; }],
            [FV.__('Director'), function (c) { return c.director; }],
            [FV.__('OKED'), function (c) { return c.oked; }],
            [FV.__('Bank'), function (c) { return c.bank_name; }],
            [FV.__('MFO'), function (c) { return c.bank_mfo; }],
            [FV.__('Bank account'), function (c) { return c.bank_account; }]
        ] : [
            ['№', function (c) { return c.id; }],
            [FV.__('Full name'), function (c) { return FV.Client.title(c); }],
            [FV.__('Date of birth'), function (c) { return c.birth_date ? F.date(c.birth_date) : ''; }],
            [FV.__('PINFL'), function (c) { return c.pinfl; }],
            [FV.__('Passport'), function (c) { return FV.Client.document(c); }]
        ];
        cols = cols.concat([
            [FV.__('Phone'), function (c) { return c.phone; }],
            [FV.__('E-mail'), function (c) { return c.email; }],
            [FV.__('Region'), function (c) { return FV.Region.name(c.region_id); }],
            [FV.__('District'), function (c) { return FV.District.name(c.district_id); }],
            [FV.__('Address'), function (c) { return c.address; }]
        ]);
        FV.csv('clients-' + type + '-' + FV.date.today() + '.csv', cols, query(q, type));
        return FV.stay();
    });
})();
