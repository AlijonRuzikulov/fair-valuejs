/* Website requests (LeadController) and the employee's own profile (ProfileController). */
(function () {
    'use strict';

    var FV = window.FV, X = FV.X, e = FV.e, F = FV.Format, DB = FV.DB;
    function t(k, r) { return FV.t(k, r); }
    function __(k, r) { return FV.__(k, r); }

    /** Services::titles() — slug => title. */
    FV.Services = {
        titles: function () {
            return {
                'real-estate': __('Real estate valuation'),
                vehicles: __('Vehicle valuation'),
                damage: __('Damage assessment'),
                equipment: __('Equipment valuation'),
                business: __('Business and shares valuation'),
                'business-plans': __('Business plans and feasibility studies'),
                'import-expertise': __('Expert opinion on import contracts'),
                audit: __('Audit opinion')
            };
        }
    };

    /** Str::limit($value, $limit) */
    function limit(value, n) {
        var s = value === null || value === undefined ? '' : String(value), chars = Array.from(s);
        if (chars.length <= n) return s;
        return chars.slice(0, n).join('').replace(/\s+$/, '') + '...';
    }

    /** <x-status> of a LeadStatus. */
    function leadStatus(status) {
        if (!status) return '';
        return '<span class="badge badge-' + FV.Enum.LeadStatus.tone(status) + '">' + e(FV.Enum.LeadStatus.label(status)) + '</span>';
    }

    /* ------------------------------------------------------------------ */
    /* Website requests                                                    */
    /* ------------------------------------------------------------------ */

    function findLead(id) { var l = DB.find('leads', id); if (!l) FV.abort(404); return l; }

    function leadsIndex(q) {
        var status = FV.Enum.LeadStatus.has(String(q.status === undefined ? '' : q.status)) ? String(q.status) : null;
        var term = String(q.q === undefined || q.q === null ? '' : q.q).trim();
        var base = DB.all('leads').filter(function (l) {
            return term === '' || FV.sqlLike(l.name, term) || FV.sqlLike(l.phone, term) || FV.sqlLike(l.message, term);
        });
        var counts = {}, all = 0;
        base.forEach(function (l) { counts[l.status] = (counts[l.status] || 0) + 1; all++; });
        var list = base.filter(function (l) { return !status || l.status === status; }).sort(function (a, b) { return b.id - a.id; });
        var pg = FV.paginate(list, 20);
        var services = FV.Services.titles();

        var html = '<section class="card"><form method="get" class="card-body" action="' + FV.route('admin.leads.index') + '">' +
            (status ? '<input type="hidden" name="status" value="' + e(status) + '">' : '') +
            '<div class="filters"><div class="field span-8"><label for="q">' + t('Search') + '</label><div class="search-box">' +
            '<input id="q" class="input" type="search" name="q" value="' + e(FV.request.input('q') === null ? '' : q.q) + '" placeholder="' + t('Name, phone, message…') + '">' +
            '<button type="submit" aria-label="' + t('Search') + '">' + FV.icon('search', 16) + '</button></div></div></div></form></section>';

        html += '<section class="card"><nav class="tabs">' +
            '<a href="' + e(FV.fullUrlWithQuery({ status: null, page: null })) + '" class="' + FV.cls('tab', { 'is-active': !status }) + '">' + t('All') + ' <span class="tab-count">' + all + '</span></a>';
        FV.Enum.LeadStatus.cases.forEach(function (c) {
            html += '<a href="' + e(FV.fullUrlWithQuery({ status: c, page: null })) + '" class="' + FV.cls('tab', { 'is-active': status === c }) + '">' + e(FV.Enum.LeadStatus.label(c)) + ' <span class="tab-count">' + (counts[c] || 0) + '</span></a>';
        });
        html += '</nav>';

        if (!pg.items.length) {
            html += X.empty({ icon: 'inbox', title: __('No requests'), text: __('Requests from the contact form on the website appear here.') });
        } else {
            html += '<div class="table-wrap"><table class="table"><thead><tr><th>#</th><th>' + t('Name') + '</th><th>' + t('Phone') + '</th><th>' + t('Service') + '</th>' +
                '<th>' + t('Message') + '</th><th>' + t('Status') + '</th><th>' + t('Received') + '</th></tr></thead><tbody>';
            pg.items.forEach(function (l) {
                var handler = l.handled_by ? DB.find('users', l.handled_by) : null;
                html += '<tr><td class="muted num">' + l.id + '</td>' +
                    '<td><a class="cell-title" href="' + FV.route('admin.leads.show', l.id) + '">' + e(l.name) + '</a></td>' +
                    '<td class="nowrap"><a href="' + e(F.telLink(l.phone)) + '">' + e(F.phone(l.phone)) + '</a></td>' +
                    '<td>' + e(services[l.service] || '—') + '</td>' +
                    '<td style="max-width: 320px"><span class="muted">' + e(limit(l.message, 90) || '—') + '</span></td>' +
                    '<td>' + leadStatus(l.status) + '</td>' +
                    '<td class="nowrap">' + e(F.datetime(l.created_at)) + '<span class="cell-sub">' + e(handler ? handler.name : '') + '</span></td></tr>';
            });
            html += '</tbody></table></div>' + X.pagination(pg);
        }
        html += '</section>';
        return FV.page({ title: __('Website requests'), nav: 'leads', icon: 'inbox', content: html });
    }

    function leadShow(l) {
        var services = FV.Services.titles();
        var handler = l.handled_by ? DB.find('users', l.handled_by) : null;
        var actions = '<a class="btn" href="' + e(F.telLink(l.phone)) + '">' + FV.icon('phone', 16) + ' ' + t('Call') + '</a>' +
            '<a class="btn btn-primary" href="' + FV.route('admin.clients.create', { type: 'individual' }) + '">' + FV.icon('user-plus', 16) + ' ' + t('Create client') + '</a>';
        if (FV.can('delete-records')) {
            actions += '<form method="post" action="' + FV.route('admin.leads.destroy', l.id) + '" data-confirm="' + t('Delete this request?') + '">' + X.method('delete') +
                '<button class="btn btn-danger btn-icon" type="submit" aria-label="' + t('Delete') + '">' + FV.icon('trash-2', 16) + '</button></form>';
        }
        var locale = FV.LOCALES[l.locale];
        var html = '<div class="grid grid-main"><div class="stack">' +
            X.card({ title: __('Request'), icon: 'message-circle', actions: leadStatus(l.status) },
                '<dl class="details">' +
                X.detail(__('Name'), l.name) +
                X.detail(__('Phone'), null, { slot: '<a href="' + e(F.telLink(l.phone)) + '">' + e(F.phone(l.phone)) + '</a>' }) +
                X.detail(__('E-mail'), l.email) +
                X.detail(__('Service'), services[l.service] || null) +
                X.detail(__('Received'), F.datetime(l.created_at)) +
                X.detail(__('Language'), locale ? locale.label : null) +
                X.detail(__('Message'), l.message, { wide: true }) +
                '</dl>') +
            '</div><aside class="stack">' +
            X.card({ title: __('Processing'), icon: 'clipboard-check' },
                '<form method="post" action="' + FV.route('admin.leads.update', l.id) + '" class="stack" style="gap: 14px">' + X.method('put') +
                X.select({ name: 'status', label: __('Status'), options: FV.Enum.LeadStatus.options(), value: l.status, span: '12' }) +
                X.textarea({ name: 'notes', label: __('Notes'), value: l.notes, rows: 4 }) +
                '<button class="btn btn-primary" type="submit">' + t('Save') + '</button>' +
                (handler ? '<p class="field-hint">' + t('Last processed by :name', { name: handler.name }) + '</p>' : '') +
                '</form>') +
            FV.ValuationPages.activityCard('leads', l, 10) +
            '</aside></div>';
        return FV.page({ title: l.name, subtitle: __('Website request') + ' #' + l.id, nav: 'leads', icon: 'inbox',
            back: FV.route('admin.leads.index'), actions: actions, content: html });
    }

    FV.on('GET', 'admin.leads.index', function (p, q) { FV.authorize('main-workspace'); return leadsIndex(q); });
    FV.on('GET', 'admin.leads.show', function (p) {
        var l = findLead(p.lead);
        FV.authorize('main-workspace');
        FV.Activity.recordView('leads', l);
        return leadShow(l);
    });
    FV.on('PUT', 'admin.leads.update', function (p, input) {
        var l = findLead(p.lead);
        FV.authorize('main-workspace');
        var data = FV.validate(input, {
            status: ['required', function (key, value, fail) {
                if (!FV.Enum.LeadStatus.has(String(value))) fail(FV.validationMessage('enum', { attribute: FV.attributeName(key) }));
            }],
            notes: ['nullable', 'string', 'max:5000']
        });
        var me = FV.Auth.user();
        DB.update('leads', l, { status: data.status, notes: data.notes === undefined ? null : data.notes, handled_by: me.id });
        return FV.back().with('status', __('Changes saved.'));
    });
    FV.on('DELETE', 'admin.leads.destroy', function (p) {
        var l = findLead(p.lead);
        FV.authorize('main-workspace');
        FV.authorize('delete-records');
        DB.remove('leads', l);
        return FV.redirect(FV.route('admin.leads.index')).with('status', __('Deleted.'));
    });

    /* ------------------------------------------------------------------ */
    /* My profile                                                          */
    /* ------------------------------------------------------------------ */

    /** Model::originalIsEquivalent() for a text column. */
    function same(a, b) {
        a = a === undefined ? null : a; b = b === undefined ? null : b;
        return a === null || b === null ? a === b : String(a) === String(b);
    }

    function profilePage(user) {
        var html = '<form method="post" class="form-layout" action="' + FV.route('admin.profile.update') + '">' + X.method('put') +
            X.card({ title: __('Personal details'), icon: 'user' }, '<div class="form-grid">' +
                X.field({ name: 'name', label: __('Full name'), value: user.name, span: '4', required: true }) +
                X.field({ name: 'email', type: 'email', label: __('E-mail (login)'), value: user.email, span: '4', required: true }) +
                X.field({ name: 'phone', type: 'tel', label: __('Phone'), value: user.phone, span: '4' }) +
                '</div>') +
            X.card({ title: __('Change password'), icon: 'key-round' }, '<div class="form-grid">' +
                X.field({ name: 'current_password', type: 'password', label: __('Current password'), span: '4', attrs: 'autocomplete="current-password"' }) +
                X.field({ name: 'password', type: 'password', label: __('New password'), span: '4', attrs: 'autocomplete="new-password"', hint: __('At least 10 characters, with letters and numbers.') }) +
                X.field({ name: 'password_confirmation', type: 'password', label: __('Repeat password'), span: '4', attrs: 'autocomplete="new-password"' }) +
                '</div>') +
            '<div class="card form-actions"><button class="btn btn-primary" type="submit">' + FV.icon('check', 16) + ' ' + t('Save') + '</button></div>' +
            '</form>';
        return FV.page({ title: __('My profile'), nav: 'profile', icon: 'user', content: html });
    }

    FV.on('GET', 'admin.profile.edit', function () { return profilePage(FV.Auth.user()); });

    FV.on('PUT', 'admin.profile.update', function (p, input) {
        FV.throttle('profile.update', 10, 1);
        var user = FV.Auth.user();
        input.email = String(input.email === undefined || input.email === null ? '' : input.email).trim().toLowerCase();
        var emailChanged = input.email !== String(user.email).toLowerCase();
        var data = FV.validate(input, {
            name: ['required', 'string', 'max:255'],
            email: ['required', 'email', 'max:255', 'unique:users,email,' + user.id],
            phone: ['nullable', 'string', 'max:30'],
            // The login and the password are changed only with the current password.
            current_password: ['nullable', 'required_with:password', function (key, value, fail) {
                if ((value === null || value === undefined || value === '') && emailChanged) fail(FV.validationMessage('required', { attribute: FV.attributeName(key) }));
            }, function (key, value, fail) {
                if (value === null || value === undefined || value === '') return;
                if (FV.Account.enabled()) return; // the server checks it
                if (!FV.Auth.checkPassword(String(value), user.password)) fail(FV.validationMessage('current_password', { attribute: FV.attributeName(key) }));
            }],
            password: ['nullable', 'confirmed', FV.passwordRule]
        });

        // On the server: the password is checked and changed there; other sessions of the person end.
        if (FV.Account.enabled()) {
            var before0 = { name: user.name, email: user.email, phone: user.phone };
            return FV.Account.request('PUT', 'auth/profile', {
                name: data.name, email: data.email, phone: data.phone === undefined ? null : data.phone,
                current_password: input.current_password || null, password: input.password || null, password_confirmation: input.password_confirmation || null
            }).then(function (res) {
                return FV.Account.update(res.user).then(function () { return res; });
            }).then(function (res) {
                var fresh = FV.DB.find('users', user.id), changes = {};
                ['name', 'email', 'phone'].forEach(function (k) { if (!same(before0[k], fresh[k])) changes[k] = { old: before0[k] === undefined ? null : before0[k], 'new': fresh[k] }; });
                if (Object.keys(changes).length) FV.Activity.record('updated', 'users', fresh, changes, fresh.name);
                if (input.password) FV.Activity.record('password_changed', 'users', fresh, null, fresh.name);
                return FV.back().with('status', __('Profile updated.'));
            });
        }
        delete data.current_password;
        var password = data.password;
        delete data.password;
        if (password !== null && password !== undefined && password !== '') FV.Session.forget('initial_password');
        else password = null;

        var attrs = {};
        ['name', 'email', 'phone'].forEach(function (k) { if (Object.prototype.hasOwnProperty.call(data, k)) attrs[k] = data[k] === undefined ? null : data[k]; });
        // Model::getDirty(): the changed attributes in the order of the columns.
        var changed = DB.orderedKeys('users', user).filter(function (k) { return Object.prototype.hasOwnProperty.call(attrs, k) && !same(attrs[k], user[k]); });
        var before = {};
        changed.forEach(function (k) { before[k] = user[k] === undefined ? null : user[k]; });
        if (password) attrs.password = FV.hashPassword(password);
        if (changed.length || password) attrs.updated_at = FV.date.now();
        DB.update('users', user, attrs, { quiet: true });

        if (changed.length) {
            var changes = {};
            changed.forEach(function (k) { changes[k] = { old: before[k], 'new': user[k] }; });
            FV.Activity.record('updated', 'users', user, changes, user.name);
        }
        if (password) FV.Activity.record('password_changed', 'users', user, null, user.name);

        return FV.back().with('status', __('Profile updated.'));
    }, { readonlyOk: true }); // EnsureAccessAllowsChanges::ALWAYS: the person's own password after the end too
})();
