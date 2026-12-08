/* Employees and organisations (UserController, OrganizationController): administrators only. */
(function () {
    'use strict';

    var FV = window.FV, X = FV.X, e = FV.e, F = FV.Format, DB = FV.DB;
    function t(k, r) { return FV.t(k, r); }
    function __(k, r) { return FV.__(k, r); }
    /** PHP truthiness of a form value ("0" and "" are false). */
    function truthy(v) { return !(v === null || v === undefined || v === false || v === 0 || v === '' || v === '0'); }

    /* ------------------------------------------------------------------ */
    /* Password::defaults() — at least 10 characters, letters and numbers  */
    /* ------------------------------------------------------------------ */

    /** A validation rule as Password::min(10)->letters()->numbers() checks: the first failure only (the view shows one). */
    FV.passwordRule = function (key, value, fail) {
        if (value === null || value === undefined || value === '') return;
        var attribute = FV.attributeName ? FV.attributeName(key) : key;
        var v = String(value);
        if (Array.from(v).length < 10) { fail(FV.validationMessage('min.string', { attribute: attribute, min: 10 })); return; }
        if (!/\p{L}/u.test(v)) { fail(FV.validationMessage('password.letters', { attribute: attribute })); return; }
        if (!/\p{N}/u.test(v)) fail(FV.validationMessage('password.numbers', { attribute: attribute }));
    };

    /* ------------------------------------------------------------------ */
    /* Employees                                                           */
    /* ------------------------------------------------------------------ */

    function organizations() {
        return FV.sqlSort(DB.all('organizations'), ['name']).map(function (o) { return [o.id, o.name]; });
    }
    function findUser(id) { var u = DB.find('users', id); if (!u) FV.abort(404); return u; }

    function usersIndex() {
        var me = FV.Auth.user();
        // orderByDesc('is_active')->orderBy('name')
        var users = FV.sqlSort(DB.all('users'), [function (u) { return u.is_active ? 0 : 1; }, 'name']);
        var html = '<section class="card"><div class="table-wrap"><table class="table"><thead><tr>' +
            '<th>' + t('Employee') + '</th><th>' + t('Organisation') + '</th><th>' + t('Role') + '</th><th>' + t('Access until') + '</th>' +
            '<th>' + t('Phone') + '</th><th>' + t('Qualification certificate') + '</th><th>' + t('Last sign-in') + '</th><th>' + t('Status') + '</th>' +
            '<th class="t-actions"></th></tr></thead><tbody>';
        users.forEach(function (u) {
            var org = u.organization_id ? DB.find('organizations', u.organization_id) : null;
            var until = '—';
            if (u.access_until && !FV.User.isMainAdmin(u)) {
                var end = FV.date.parse(FV.date.day(u.access_until) + ' 23:59:59');
                until = '<span class="' + FV.cls('badge-text', { 'is-off': end < FV.date.clock() }) + '">' + e(FV.date.format(FV.date.parse(u.access_until), 'd.m.Y')) + '</span>';
            }
            html += '<tr><td><div class="row-flex" style="flex-wrap: nowrap; gap: 12px"><span class="avatar">' + e(FV.User.initials(u)) + '</span>' +
                '<div><span class="cell-title">' + e(u.name) + '</span><span class="cell-sub">' + e(u.email) + (u.position ? ' · ' + e(u.position) : '') + '</span></div></div></td>' +
                '<td>' + e(org ? org.name : '—') + '</td>' +
                '<td><span class="badge badge-brand">' + e(FV.Enum.UserRole.label(u.role)) + '</span></td>' +
                '<td class="nowrap">' + until + '</td>' +
                '<td class="nowrap">' + e(u.phone ? F.phone(u.phone) : '—') + '</td>' +
                '<td>' + e(u.certificate_number === null || u.certificate_number === undefined ? '—' : u.certificate_number) + '</td>' +
                '<td class="nowrap">' + e(u.last_login_at ? F.datetime(u.last_login_at) : '—') + '</td>' +
                '<td>' + (u.is_active ? '<span class="badge badge-success">' + t('Active') + '</span>' : '<span class="badge badge-muted">' + t('Inactive') + '</span>') + '</td>' +
                '<td class="t-actions"><div class="row-actions"><a class="btn btn-sm btn-icon" href="' + FV.route('admin.users.edit', u.id) + '" aria-label="' + t('Edit') + '" title="' + t('Edit') + '">' + FV.icon('pencil', 16) + '</a>';
            if (u.is_active && !(me && me.id === u.id)) {
                html += '<form method="post" action="' + FV.route('admin.users.destroy', u.id) + '" data-confirm="' + t('Deactivate this employee? They will no longer be able to sign in.') + '">' + X.method('delete') +
                    '<button class="btn btn-sm btn-icon btn-danger" type="submit" aria-label="' + t('Deactivate') + '" title="' + t('Deactivate') + '">' + FV.icon('lock', 16) + '</button></form>';
            }
            html += '</div></td></tr>';
        });
        html += '</tbody></table></div></section>' +
            X.card({ title: __('Roles'), icon: 'info' }, '<dl class="details cols-3">' +
                X.detail(__('Administrator'), __('Full access, including employees, settings, directories and the activity log.')) +
                X.detail(__('Appraiser'), __('Works with clients, objects and price catalogues; can delete records.')) +
                X.detail(__('Operator'), __('Registers requests, clients and objects; cannot delete or change catalogues.')) + '</dl>');
        return FV.page({ title: __('Employees'), nav: 'users', icon: 'user-cog', content: html,
            actions: '<a class="btn btn-primary" href="' + FV.route('admin.users.create') + '">' + FV.icon('user-plus', 16) + ' ' + t('Add employee') + '</a>' });
    }

    function userForm(u) {
        var exists = !!u.id;
        var active = FV.old('is_active', u.is_active);
        var html = '<form method="post" class="form-layout" action="' + (exists ? FV.route('admin.users.update', u.id) : FV.route('admin.users.store')) + '">' + (exists ? X.method('put') : '') +
            X.card({ title: __('Employee'), icon: 'user' }, '<div class="form-grid">' +
                X.field({ name: 'name', label: __('Full name'), value: u.name, span: '6', required: true }) +
                X.field({ name: 'position', label: __('Position'), value: u.position, span: '6' }) +
                X.select({ name: 'organization_id', label: __('Organisation'), options: organizations(), value: u.organization_id, span: '12', placeholder: FV.Setting.main('name'),
                    hint: __('Each organisation works in its own workspace: the others do not see its clients and objects.') }) +
                X.field({ name: 'email', type: 'email', label: __('E-mail (login)'), value: u.email, span: '6', required: true, attrs: 'autocomplete="off"' }) +
                X.field({ name: 'phone', type: 'tel', label: __('Phone'), value: u.phone, span: '6' }) +
                X.select({ name: 'role', label: __('Role'), options: FV.Enum.UserRole.options(), value: u.role, span: '6', required: true }) +
                X.field({ name: 'certificate_number', label: __('Qualification certificate'), value: u.certificate_number, span: '6', hint: __('Appraiser qualification certificate number; printed on certificates.') }) +
                X.field({ name: 'certificate_date', type: 'date', label: __('Certificate issued on'), value: u.certificate_date ? FV.date.day(u.certificate_date) : null, span: '6' }) +
                X.field({ name: 'certificate_issuer', label: __('Certificate issued by'), value: u.certificate_issuer, span: '12', attrs: 'placeholder="' + t('Agency for State Assets Management of the Republic of Uzbekistan') + '"' }) +
                '<div class="field span-12"><input type="hidden" name="is_active" value="0"><label class="check" style="max-width: 320px">' +
                '<input type="checkbox" name="is_active" value="1"' + (truthy(active) ? ' checked' : '') + '>' +
                '<span class="check-box">' + FV.icon('check', 14) + '</span><span>' + t('Can sign in') + '</span></label></div></div>') +
            X.card({ title: __('Access'), icon: 'badge-check' }, '<div class="form-grid">' +
                X.field({ name: 'access_until', type: 'date', label: __('Access until'), value: u.access_until ? FV.date.day(u.access_until) : null, span: '6' }) + '</div>') +
            X.card({ title: __('Password'), icon: 'key-round' }, '<div class="form-grid">' +
                X.field({ name: 'password', type: 'password', label: exists ? __('New password') : __('Password'), span: '6', required: !exists, attrs: 'autocomplete="new-password"',
                    hint: exists ? __('Leave empty to keep the current password.') : __('At least 10 characters, with letters and numbers.') }) +
                X.field({ name: 'password_confirmation', type: 'password', label: __('Repeat password'), span: '6', attrs: 'autocomplete="new-password"' }) + '</div>') +
            '<div class="card form-actions"><a class="btn btn-ghost" href="' + FV.route('admin.users.index') + '">' + t('Cancel') + '</a>' +
            '<button class="btn btn-primary" type="submit">' + FV.icon('check', 16) + ' ' + t('Save') + '</button></div></form>';
        return FV.page({ title: exists ? u.name : __('New employee'), subtitle: __('Employees'), nav: 'users', icon: 'user-cog', back: FV.route('admin.users.index'), content: html });
    }

    function userValidated(input, user) {
        input.email = String(input.email === null || input.email === undefined ? '' : input.email).trim().toLowerCase();
        var data = FV.validate(input, {
            name: ['required', 'string', 'max:255'],
            email: ['required', 'email', 'max:255', 'unique:users,email' + (user ? ',' + user.id : '')],
            phone: ['nullable', 'string', 'max:30'],
            role: ['required', 'in:' + FV.Enum.UserRole.cases.join(',')],
            position: ['nullable', 'string', 'max:255'],
            organization_id: ['nullable', 'integer', 'exists:organizations,id'],
            access_until: ['nullable', 'date'],
            certificate_number: ['nullable', 'string', 'max:60'],
            certificate_date: ['nullable', 'date', 'before_or_equal:today'],
            certificate_issuer: ['nullable', 'string', 'max:255'],
            is_active: ['boolean'],
            password: [user ? 'nullable' : 'required', 'confirmed', FV.passwordRule]
        });
        data.is_active = FV.bool(input.is_active);
        data.organization_id = data.organization_id === undefined || data.organization_id === null ? null : parseInt(data.organization_id, 10);
        if (data.password === null || data.password === undefined || data.password === '') delete data.password;
        // The casts: dates as the database keeps them, the password hashed.
        ['access_until', 'certificate_date'].forEach(function (k) { if (data[k]) data[k] = FV.date.day(data[k]) + ' 00:00:00'; });
        // On the server the password goes as typed (over HTTPS) and is hashed there.
        if (data.password && !FV.Account.enabled()) data.password = FV.hashPassword(data.password);
        return data;
    }

    /** Changed fields for the activity log, in the order the model has them; the password itself is never written there. */
    var LOGGED_KEYS = ['name', 'email', 'role', 'position', 'organization_id', 'is_active', 'access_until', 'password'];
    function logged(values) {
        var out = {};
        Object.keys(values).forEach(function (k) {
            if (LOGGED_KEYS.indexOf(k) < 0) return;
            var v = values[k];
            // The request's own value ("2") is what the model holds until it is read again.
            if (k === 'organization_id' && v !== null && v !== undefined) v = String(v);
            out[k] = k === 'password' ? '••••••' : v;
        });
        return out;
    }

    FV.on('GET', 'admin.users.index', function () { FV.authorize('admin'); return usersIndex(); });
    FV.on('GET', 'admin.users.create', function () { FV.authorize('admin'); return userForm({ role: 'appraiser', is_active: true }); });
    FV.on('GET', 'admin.users.edit', function (p) { FV.authorize('admin'); return userForm(findUser(p.user)); });

    FV.on('POST', 'admin.users.store', function (p, input) {
        FV.authorize('admin');
        var data = userValidated(input, null);
        if (FV.Account.enabled()) {
            return FV.Account.request('POST', 'users', Object.assign({}, data, { password_confirmation: data.password })).then(function (res) {
                FV.Account.mirror([res.user]);
                var row = DB.find('users', res.user.id);
                FV.Activity.record('created', 'users', row, logged(Object.assign({}, data, { password: true })), row.name);
                return FV.redirect(FV.route('admin.users.index')).with('status', __('Employee added.'));
            });
        }
        var u = DB.insert('users', data);
        FV.Activity.record('created', 'users', u, logged(data), u.name);
        return FV.redirect(FV.route('admin.users.index')).with('status', __('Employee added.'));
    });

    FV.on('PUT', 'admin.users.update', function (p, input) {
        FV.authorize('admin');
        var u = findUser(p.user), me = FV.Auth.user();
        var data = userValidated(input, u);
        // An administrator cannot lock themselves out.
        if (me && me.id === u.id) {
            data.role = 'admin';
            data.is_active = true;
            data.access_until = null;
            data.organization_id = null;
        }
        if (FV.Account.enabled()) {
            var before = {};
            DB.orderedKeys('users', u).forEach(function (k) { before[k] = u[k]; });
            return FV.Account.request('PUT', 'users/' + u.id, Object.assign({}, data, data.password ? { password_confirmation: data.password } : {})).then(function (res) {
                FV.Account.mirror([res.user]);
                if (me && me.id === u.id) FV.Account.update(Object.assign({}, res.user, { must_change_password: FV.Account.mustChangePassword() && !data.password }));
                var now = {};
                Object.keys(before).forEach(function (k) { if (LOGGED_KEYS.indexOf(k) >= 0 && k !== 'password' && JSON.stringify(before[k] === undefined ? null : before[k]) !== JSON.stringify(u[k] === undefined ? null : u[k])) now[k] = u[k]; });
                if (data.password) now.password = true;
                if (Object.keys(now).length) FV.Activity.record('updated', 'users', u, logged(now), u.name);
                return FV.redirect(FV.route('admin.users.index')).with('status', __('Changes saved.'));
            });
        }
        // A new password is hashed with a new salt: it always counts as a change.
        if (data.password) data.updated_at = FV.date.now();
        var changes = DB.update('users', u, data);
        if (Object.keys(changes).length || data.password) {
            var now = {};
            DB.orderedKeys('users', u).forEach(function (k) { if (changes[k] || (k === 'password' && data.password)) now[k] = u[k]; });
            FV.Activity.record('updated', 'users', u, logged(now), u.name);
        }
        return FV.redirect(FV.route('admin.users.index')).with('status', __('Changes saved.'));
    });

    FV.on('DELETE', 'admin.users.destroy', function (p) {
        FV.authorize('admin');
        var u = findUser(p.user), me = FV.Auth.user();
        if (me && me.id === u.id) return FV.back().with('error', __('You cannot delete your own account.'));
        // Keep the history: employees are deactivated, not deleted.
        if (FV.Account.enabled()) {
            return FV.Account.request('DELETE', 'users/' + u.id).then(function (res) {
                FV.Account.mirror([res.user]);
                FV.Activity.record('updated', 'users', u, { is_active: false }, u.name);
                return FV.redirect(FV.route('admin.users.index')).with('status', __('The employee has been deactivated.'));
            });
        }
        DB.update('users', u, { is_active: false });
        FV.Activity.record('updated', 'users', u, { is_active: false }, u.name);
        return FV.redirect(FV.route('admin.users.index')).with('status', __('The employee has been deactivated.'));
    });

    /* ------------------------------------------------------------------ */
    /* Organisations                                                       */
    /* ------------------------------------------------------------------ */

    var DETAILS = ['legal_name', 'legal_name_ru', 'director', 'chief_accountant', 'license', 'insurance_policy', 'membership',
        'inn', 'oked', 'phone', 'phone2', 'email', 'address', 'bank_name', 'bank_account', 'bank_mfo',
        'report_city', 'vat_rate', 'contract_number_format', 'report_number_format', 'require_approval'];

    function findOrg(id) { var o = DB.find('organizations', id); if (!o) FV.abort(404); return o; }
    function usersCount(o) { return DB.all('users').filter(function (u) { return u.organization_id === o.id; }).length; }
    function setting(o, k) { var s = o.settings || {}; return s[k] === undefined ? null : s[k]; }

    function orgIndex() {
        var list = FV.sqlSort(DB.all('organizations'), ['name']);
        var html = '<section class="card">';
        if (!list.length) {
            html += X.empty({ icon: 'building-2', title: __('No organisations yet') });
        } else {
            html += '<div class="table-wrap"><table class="table"><thead><tr><th>' + t('Organisation') + '</th><th>' + t('Legal name') + '</th><th>' + t('TIN') + '</th>' +
                '<th>' + t('Director') + '</th><th>' + t('Phone') + '</th><th>' + t('Users') + '</th><th class="t-actions"></th></tr></thead><tbody>';
            list.forEach(function (o) {
                var count = usersCount(o), edit = FV.route('admin.organizations.edit', o.id);
                function dash(k) { var v = setting(o, k); return e(v === null ? '—' : v); }
                html += '<tr><td><a class="cell-title" href="' + edit + '">' + e(o.name) + '</a></td><td>' + dash('legal_name') + '</td><td>' + dash('inn') + '</td><td>' + dash('director') + '</td>' +
                    '<td class="nowrap">' + e(setting(o, 'phone') !== null ? F.phone(setting(o, 'phone')) : '—') + '</td>' +
                    '<td><a href="' + FV.route('admin.users.index') + '">' + count + '</a></td>' +
                    '<td class="t-actions"><div class="row-actions"><a class="btn btn-sm btn-icon" href="' + edit + '" aria-label="' + t('Edit') + '" title="' + t('Edit') + '">' + FV.icon('pencil', 16) + '</a>' +
                    (count === 0 ? '<form method="post" action="' + FV.route('admin.organizations.destroy', o.id) + '" data-confirm="' + t('Delete this organisation?') + '">' + X.method('delete') +
                        '<button class="btn btn-sm btn-icon btn-danger" type="submit" aria-label="' + t('Delete') + '" title="' + t('Delete') + '">' + FV.icon('trash-2', 16) + '</button></form>' : '') +
                    '</div></td></tr>';
            });
            html += '</tbody></table></div>';
        }
        html += '</section>';
        return FV.page({ title: __('Organisations'), nav: 'organizations', icon: 'building-2', content: html,
            actions: '<a class="btn btn-primary" href="' + FV.route('admin.organizations.create') + '">' + FV.icon('plus', 16) + ' ' + t('Add organisation') + '</a>' });
    }

    function orgForm(o) {
        var exists = !!o.id;
        function v(k) { return setting(o, k); }
        function ph(text) { return 'placeholder="' + e(text) + '"'; }
        var D = FV.COMPANY_DEFAULTS;
        var html = '<form method="post" class="form-layout" action="' + (exists ? FV.route('admin.organizations.update', o.id) : FV.route('admin.organizations.store')) + '">' + (exists ? X.method('put') : '') +
            X.card({ title: __('Organisation'), icon: 'building-2' }, '<div class="form-grid">' +
                X.field({ name: 'name', label: __('Name'), value: o.name, span: '6', required: true, attrs: ph(__('Bank, valuation company or department')) }) +
                X.field({ name: 'legal_name', label: __('Legal name'), value: v('legal_name'), span: '6' }) +
                X.field({ name: 'legal_name_ru', label: __('Legal name in Russian'), value: v('legal_name_ru'), span: '6' }) +
                X.field({ name: 'director', label: __('Director'), value: v('director'), span: '3' }) +
                X.field({ name: 'chief_accountant', label: __('Chief accountant'), value: v('chief_accountant'), span: '3' }) +
                X.field({ name: 'inn', label: __('TIN'), value: v('inn'), span: '2' }) +
                X.field({ name: 'oked', label: __('OKED'), value: v('oked'), span: '2' }) +
                X.field({ name: 'license', label: __('License / insurance policy'), value: v('license'), span: '8' }) +
                X.field({ name: 'insurance_policy', label: __('Insurance policy of the appraisers'), value: v('insurance_policy'), span: '12' }) +
                X.textarea({ name: 'membership', label: __('Membership certificate of the appraisers\' association'), value: v('membership'), rows: '2' }) + '</div>') +
            X.card({ title: __('Contacts and bank details'), icon: 'landmark' }, '<div class="form-grid">' +
                X.field({ name: 'phone', label: __('Phone'), value: v('phone'), span: '4' }) +
                X.field({ name: 'phone2', label: __('Additional phone'), value: v('phone2'), span: '4' }) +
                X.field({ name: 'email', type: 'email', label: __('E-mail'), value: v('email'), span: '4' }) +
                X.field({ name: 'address', label: __('Address'), value: v('address'), span: '12' }) +
                X.field({ name: 'bank_name', label: __('Bank'), value: v('bank_name'), span: '5' }) +
                X.field({ name: 'bank_account', label: __('Bank account'), value: v('bank_account'), span: '5' }) +
                X.field({ name: 'bank_mfo', label: __('MFO'), value: v('bank_mfo'), span: '2' }) + '</div>') +
            X.card({ title: __('Contracts and reports'), icon: 'file-text' }, '<div class="form-grid">' +
                X.field({ name: 'report_city', label: __('City printed on reports'), value: v('report_city'), span: '4', attrs: ph(D.report_city) }) +
                X.field({ name: 'vat_rate', label: __('VAT rate, %'), value: v('vat_rate'), span: '2', attrs: ph('0') }) +
                X.field({ name: 'contract_number_format', label: __('Format of contract numbers'), value: v('contract_number_format'), span: '3', attrs: ph(D.contract_number_format) }) +
                X.field({ name: 'report_number_format', label: __('Format of report numbers'), value: v('report_number_format'), span: '3', attrs: ph(D.report_number_format) }) +
                X.select({ name: 'require_approval', label: __('Completion of reports'), options: [['0', __('The appraiser completes the report')], ['1', __('The director approves the report')]],
                    value: v('require_approval') === null ? '0' : v('require_approval'), span: '6' }) + '</div>') +
            '<div class="card form-actions"><a class="btn btn-ghost" href="' + FV.route('admin.organizations.index') + '">' + t('Cancel') + '</a>' +
            '<button class="btn btn-primary" type="submit">' + FV.icon('check', 16) + ' ' + t('Save') + '</button></div></form>';
        return FV.page({ title: exists ? o.name : __('New organisation'), subtitle: __('Organisations'), nav: 'organizations', icon: 'building-2', back: FV.route('admin.organizations.index'), content: html });
    }

    function orgValidated(input) {
        input.vat_rate = FV.NumberInput.normalize(input.vat_rate === undefined ? null : input.vat_rate);
        function numberFormat(key, value, fail) {
            if (value === null || value === undefined || value === '') return;
            if (!FV.DocumentNumber.valid(String(value))) fail(__('The format must contain {n} or {nnnn} once.'));
        }
        var data = FV.validate(input, {
            name: ['required', 'string', 'max:150'],
            legal_name: ['nullable', 'string', 'max:255'],
            legal_name_ru: ['nullable', 'string', 'max:255'],
            director: ['nullable', 'string', 'max:255'],
            chief_accountant: ['nullable', 'string', 'max:120'],
            license: ['nullable', 'string', 'max:255'],
            insurance_policy: ['nullable', 'string', 'max:500'],
            membership: ['nullable', 'string', 'max:1000'],
            inn: ['nullable', 'string', 'max:20'],
            oked: ['nullable', 'string', 'max:20'],
            phone: ['nullable', 'string', 'max:30'],
            phone2: ['nullable', 'string', 'max:30'],
            email: ['nullable', 'email', 'max:255'],
            address: ['nullable', 'string', 'max:255'],
            bank_name: ['nullable', 'string', 'max:255'],
            bank_account: ['nullable', 'string', 'max:30'],
            bank_mfo: ['nullable', 'string', 'max:10'],
            report_city: ['nullable', 'string', 'max:80'],
            vat_rate: ['nullable', 'numeric', 'min:0', 'max:50'],
            contract_number_format: ['nullable', 'string', 'max:40', numberFormat],
            report_number_format: ['nullable', 'string', 'max:40', numberFormat],
            require_approval: ['nullable', 'in:0,1']
        });
        var settings = {};
        DETAILS.forEach(function (k) { if (FV.filled(data[k])) settings[k] = String(data[k]); });
        return { name: String(data.name).trim(), settings: settings };
    }

    FV.on('GET', 'admin.organizations.index', function () { FV.authorize('admin'); return orgIndex(); });
    FV.on('GET', 'admin.organizations.create', function () { FV.authorize('admin'); return orgForm({}); });
    FV.on('GET', 'admin.organizations.edit', function (p) { FV.authorize('admin'); return orgForm(findOrg(p.organization)); });

    FV.on('POST', 'admin.organizations.store', function (p, input) {
        FV.authorize('admin');
        var o = DB.insert('organizations', orgValidated(input));
        FV.Activity.record('created', null, null, { name: o.name }, 'Organisation: ' + o.name);
        return FV.redirect(FV.route('admin.organizations.index')).with('status', __('Organisation added.'));
    });
    FV.on('PUT', 'admin.organizations.update', function (p, input) {
        FV.authorize('admin');
        var o = findOrg(p.organization);
        var changes = DB.update('organizations', o, orgValidated(input));
        if (Object.keys(changes).length) FV.Activity.record('updated', null, null, { name: o.name }, 'Organisation: ' + o.name);
        return FV.redirect(FV.route('admin.organizations.index')).with('status', __('Changes saved.'));
    });
    /** Only an organisation without people and without records is removed. */
    FV.on('DELETE', 'admin.organizations.destroy', function (p) {
        FV.authorize('admin');
        var o = findOrg(p.organization);
        var records = ['clients', 'real_estates', 'assets', 'vehicles', 'other_assets', 'damage_cases'].some(function (tbl) {
            return DB.all(tbl, true).some(function (r) { return r.organization_id === o.id; });
        });
        if (usersCount(o) > 0 || records) return FV.back().with('error', __('The organisation has users or records: deactivate its users instead.'));
        DB.remove('organizations', o);
        FV.Activity.record('deleted', null, null, { name: o.name }, 'Organisation: ' + o.name);
        return FV.redirect(FV.route('admin.organizations.index')).with('status', __('Organisation deleted.'));
    });
})();
