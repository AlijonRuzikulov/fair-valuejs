/* Pages of the administrator: regions and districts (RegionController). */
(function () {
    'use strict';

    var FV = window.FV, X = FV.X, e = FV.e, DB = FV.DB;
    function t(k, r) { return FV.t(k, r); }
    function __(k, r) { return FV.__(k, r); }

    /* ------------------------------------------------------------------ */
    /* Regions and districts                                               */
    /* ------------------------------------------------------------------ */

    function districtsOf(region) {
        return FV.sqlSort(DB.all('districts').filter(function (d) { return d.region_id === region.id; }), ['sort', 'name_uz']);
    }

    function regionsPage(q) {
        var regions = FV.sqlSort(DB.all('regions'), ['sort', 'name_uz']);
        var wanted = parseInt(q.region, 10) || 0;
        var current = regions.filter(function (r) { return r.id === wanted; })[0] || regions[0] || null;

        var list = '<ul class="mini-list">';
        regions.forEach(function (r) {
            list += '<li' + (current && current.id === r.id ? ' style="background: var(--brand-soft)"' : '') + '>' +
                '<div class="grow"><a href="' + FV.route('admin.regions.index', { region: r.id }) + '">' + e(FV.localName(r)) + '</a>' +
                '<small>' + e(FV.trans_choice(':count district|:count districts', districtsOf(r).length)) + '</small></div></li>';
        });
        list += '</ul><form method="post" action="' + FV.route('admin.regions.store') + '" class="card-body stack" style="gap: 10px; border-top: 1px solid var(--line-2)">' +
            X.field({ name: 'name_uz', label: __('New region (Latin)'), span: '12', required: true }) +
            '<button class="btn" type="submit">' + FV.icon('plus', 16) + ' ' + t('Add') + '</button></form>';

        var html = '<div class="grid grid-side">' + X.card({ title: __('Regions'), icon: 'map', flush: true }, list);
        if (current) {
            var rows = '';
            districtsOf(current).forEach(function (d) {
                rows += '<tr><td colspan="4" style="padding: 6px 10px">' +
                    '<form method="post" action="' + FV.route('admin.districts.update', d.id) + '" class="row-flex" style="flex-wrap: nowrap">' + X.method('put') +
                    '<input class="input" name="name_uz" value="' + e(d.name_uz) + '" aria-label="' + t('Name (Latin)') + '" required>' +
                    '<input class="input" name="name_oz" value="' + e(d.name_oz) + '" aria-label="' + t('Name (Cyrillic)') + '">' +
                    '<input class="input" name="name_ru" value="' + e(d.name_ru) + '" aria-label="' + t('Name (Russian)') + '">' +
                    '<button class="btn btn-sm btn-icon" type="submit" title="' + t('Save') + '" aria-label="' + t('Save') + '">' + FV.icon('check', 16) + '</button>' +
                    '<button class="btn btn-sm btn-icon btn-danger" type="submit" form="del-district-' + d.id + '" title="' + t('Delete') + '" aria-label="' + t('Delete') + '">' + FV.icon('trash-2', 16) + '</button></form>' +
                    '<form id="del-district-' + d.id + '" method="post" action="' + FV.route('admin.districts.destroy', d.id) + '" data-confirm="' + t('Delete this district?') + '">' + X.method('delete') + '</form>' +
                    '</td></tr>';
            });
            html += '<div class="stack">' +
                X.card({ title: FV.localName(current), icon: 'map-pin' },
                    '<form method="post" action="' + FV.route('admin.regions.update', current.id) + '" class="form-grid">' + X.method('put') +
                    X.field({ name: 'name_uz', label: __('Name (Latin)'), value: current.name_uz, span: '4', required: true }) +
                    X.field({ name: 'name_oz', label: __('Name (Cyrillic)'), value: current.name_oz, span: '4' }) +
                    X.field({ name: 'name_ru', label: __('Name (Russian)'), value: current.name_ru, span: '4' }) +
                    '<div class="span-12"><button class="btn btn-sm" type="submit">' + t('Save') + '</button></div></form>') +
                X.card({ title: __('Districts and cities'), icon: 'list', flush: true },
                    '<div class="table-wrap"><table class="table table-sm"><thead><tr><th>' + t('Name (Latin)') + '</th><th>' + t('Name (Cyrillic)') + '</th><th>' + t('Name (Russian)') + '</th><th class="t-actions"></th></tr></thead>' +
                    '<tbody>' + rows + '</tbody></table></div>' +
                    '<form method="post" action="' + FV.route('admin.regions.districts.store', current.id) + '" class="card-body form-grid" style="border-top: 1px solid var(--line-2)">' +
                    X.field({ name: 'name_uz', label: __('New district (Latin)'), span: '6', required: true, hint: __('Cyrillic and Russian names are filled automatically if left empty.') }) +
                    X.field({ name: 'name_ru', label: __('Name (Russian)'), span: '4' }) +
                    '<div class="field span-2" style="justify-content: flex-start; padding-top: 22px"><button class="btn" type="submit">' + FV.icon('plus', 16) + ' ' + t('Add') + '</button></div></form>') +
                '</div>';
        }
        html += '</div>';
        return FV.page({ title: __('Regions and districts'), nav: 'regions', icon: 'map-pin', content: html });
    }

    /** Latin name is required; Cyrillic and Russian are filled from it when left empty. */
    function names(input) {
        var data = FV.validate(input, {
            name_uz: ['required', 'string', 'max:255'],
            name_oz: ['nullable', 'string', 'max:255'],
            name_ru: ['nullable', 'string', 'max:255']
        });
        data.name_oz = data.name_oz || FV.toCyrillic(data.name_uz);
        data.name_ru = data.name_ru || data.name_oz;
        return data;
    }
    function findRegion(id) { var r = DB.find('regions', id); if (!r) FV.abort(404); return r; }
    function findDistrict(id) { var d = DB.find('districts', id); if (!d) FV.abort(404); return d; }

    FV.on('GET', 'admin.regions.index', function (p, q) { FV.authorize('admin'); return regionsPage(q); });
    FV.on('POST', 'admin.regions.store', function (p, input) {
        FV.authorize('admin');
        var max = DB.all('regions').reduce(function (m, r) { return Math.max(m, Number(r.sort) || 0); }, DB.all('regions').length ? -Infinity : 0);
        var data = names(input);
        data.sort = (DB.all('regions').length ? max : 0) + 1;
        var region = DB.insert('regions', data);
        return FV.redirect(FV.route('admin.regions.index', { region: region.id })).with('status', __('Saved.'));
    });
    FV.on('PUT', 'admin.regions.update', function (p, input) {
        FV.authorize('admin');
        var region = findRegion(p.region);
        DB.update('regions', region, names(input));
        return FV.back().with('status', __('Changes saved.'));
    });
    FV.on('POST', 'admin.regions.districts.store', function (p, input) {
        FV.authorize('admin');
        var region = findRegion(p.region);
        var data = names(input);
        data.sort = 100;
        data.region_id = region.id;
        DB.insert('districts', data);
        return FV.back().with('status', __('Saved.'));
    });
    FV.on('PUT', 'admin.districts.update', function (p, input) {
        FV.authorize('admin');
        DB.update('districts', findDistrict(p.district), names(input));
        return FV.back().with('status', __('Changes saved.'));
    });
    FV.on('DELETE', 'admin.districts.destroy', function (p) {
        FV.authorize('admin');
        var d = findDistrict(p.district);
        // Records keep their district: a district that is in use is never removed.
        var used = ['clients', 'real_estates', 'assets', 'vehicles', 'other_assets', 'damage_cases'].some(function (tbl) {
            return DB.all(tbl, true).some(function (r) { return r.district_id === d.id; });
        });
        if (used) return FV.back().with('error', __('The district is in use and cannot be deleted.'));
        DB.remove('districts', d);
        return FV.back().with('status', __('Deleted.'));
    });
    /* ------------------------------------------------------------------ */
    /* Audit log (ActivityController)                                      */
    /* ------------------------------------------------------------------ */

    var CATEGORY_ICONS = { auth: 'log-in', data: 'pencil', access: 'download', system: 'server' };

    /** mb_strimwidth($s, 0, $width, '…') */
    function strimwidth(s, width) {
        var chars = Array.from(String(s));
        return chars.length > width ? chars.slice(0, width - 1).join('') + '…' : chars.join('');
    }
    /** json_encode(…, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) */
    function json(v) { return JSON.stringify(v); }
    function isList(v) { return Array.isArray(v) || (v && typeof v === 'object'); }
    function emptyList(v) { return (Array.isArray(v) && !v.length); }

    function show(value, key) {
        if (value === null || value === undefined || value === '' || emptyList(value)) return '—';
        if (value === true || value === false) return value ? __('yes') : __('no');
        if (isList(value)) return strimwidth(json(value), 160);
        var codes = {
            wrong_password: __('wrong password'), unknown_email: __('unknown e-mail'),
            deactivated: __('account deactivated'), password_changed: __('password changed on another device'),
            ended_by_admin: __('ended by the administrator'), search: __('automatic search'),
            links: __('links'), manual: __('by hand')
        };
        if (key === 'reason' && typeof value === 'string' && !Object.prototype.hasOwnProperty.call(codes, value)) return __(value);
        return Object.prototype.hasOwnProperty.call(codes, value) ? codes[value] : strimwidth(String(value), 160);
    }

    /** Tenant::constrain(Activity::query()) */
    function workspaceActivities() {
        var org = FV.Tenant.id();
        return DB.table('activities').filter(function (a) { return (a.organization_id || null) === org; });
    }

    function activityQuery(q) {
        var list = workspaceActivities();
        if (FV.Activity.CATEGORIES.indexOf(q.category) >= 0) list = list.filter(function (a) { return a.category === q.category; });
        if (FV.filled(q.user_id) && q.user_id !== '0') list = list.filter(function (a) { return String(a.user_id) === String(q.user_id); });
        if (Object.prototype.hasOwnProperty.call(FV.Activity.EVENTS, String(q.event === undefined || q.event === null ? '' : q.event))) list = list.filter(function (a) { return a.event === q.event; });
        if (FV.filled(q.ip) && q.ip !== '0') list = list.filter(function (a) { return FV.sqlLikePattern(a.ip_address, q.ip + '%'); });
        if (FV.filled(q.q) && q.q !== '0') list = list.filter(function (a) { return FV.sqlLike(a.subject_label, q.q) || FV.sqlLike(a.user_email, q.q) || FV.sqlLike(a.url, q.q); });
        if (FV.filled(q.from) && q.from !== '0') list = list.filter(function (a) { return String(a.created_at) >= q.from + ' 00:00:00'; });
        if (FV.filled(q.to) && q.to !== '0') list = list.filter(function (a) { return String(a.created_at) <= q.to + ' 23:59:59'; });
        return list;
    }

    function lastCheck() { return (DB.data.cache || {})['audit:last_check'] || null; }

    function activityPage(q) {
        var category = q.category === undefined || q.category === '' ? null : q.category;
        var dayAgo = FV.date.str(new Date(FV.date.clock().getTime() - 86400000));
        var counts = {};
        workspaceActivities().forEach(function (a) { if (String(a.created_at) >= dayAgo) counts[a.category] = (counts[a.category] || 0) + 1; });
        var users = FV.sqlSort(DB.all('users').filter(function (u) { return (u.organization_id || null) === FV.Tenant.id(); }), ['name']).map(function (u) { return [u.id, u.name]; });
        var events = Object.keys(FV.Activity.EVENTS).map(function (ev) { return [ev, FV.Activity.eventLabel(ev)]; });
        var check = lastCheck();
        var pg = FV.paginate(activityQuery(q).slice().sort(function (a, b) { return b.id - a.id; }), 40);

        var html = '';
        if (check) {
            html += '<div class="' + FV.cls('audit-integrity', { 'is-bad': !check.ok }) + '">' + FV.icon(check.ok ? 'shield-check' : 'shield-alert', 18) + '<span>' +
                (check.ok ? e(__('Integrity confirmed: :count records were not changed or deleted.', { count: check.checked }))
                    : e(__('The audit log was changed outside the system (record #:id): :reason', { id: check.broken_id, reason: __(String(check.reason === null ? '' : check.reason)) }))) +
                '<small>' + e(__('Checked: :date', { date: FV.Format.datetime(check.checked_at) })) + '</small></span></div>';
        }

        html += '<section class="card"><nav class="tabs" aria-label="' + t('Category') + '">' +
            '<a href="' + FV.fullUrlWithQuery({ category: null, event: null, page: null }) + '" class="' + FV.cls('tab', { 'is-active': !category }) + '">' + t('All') + '</a>';
        FV.Activity.CATEGORIES.forEach(function (cat) {
            html += '<a href="' + FV.fullUrlWithQuery({ category: cat, event: null, page: null }) + '" class="' + FV.cls('tab', { 'is-active': category === cat }) + '">' +
                FV.icon(CATEGORY_ICONS[cat], 15) + ' ' + e(FV.Activity.categoryLabel(cat)) +
                (counts[cat] ? '<span class="tab-count" title="' + t('in 24 hours') + '">' + counts[cat] + '</span>' : '') + '</a>';
        });
        var eventOptions = category ? events.filter(function (p) { return FV.Activity.EVENTS[p[0]] === category; }) : events;
        html += '</nav><form method="get" class="card-body" action="' + FV.route('admin.activity.index') + '">' +
            (category ? '<input type="hidden" name="category" value="' + e(category) + '">' : '') +
            '<div class="filters" data-filters>' +
            X.field({ name: 'q', label: __('Search'), value: q.q === undefined ? null : q.q, span: '3', attrs: 'placeholder="' + t('Record, e-mail, address…') + '"' }) +
            X.select({ name: 'user_id', label: __('Employee'), options: users, value: q.user_id === undefined ? null : q.user_id, placeholder: __('All'), span: '2' }) +
            X.select({ name: 'event', label: __('Action'), options: eventOptions, value: q.event === undefined ? null : q.event, placeholder: __('All'), span: '2' }) +
            X.field({ name: 'ip', label: 'IP', value: q.ip === undefined ? null : q.ip, span: '1' }) +
            X.field({ name: 'from', type: 'date', label: __('From'), value: q.from === undefined ? null : q.from, span: '1' }) +
            X.field({ name: 'to', type: 'date', label: __('To'), value: q.to === undefined ? null : q.to, span: '1' }) +
            '<div class="filter-actions span-2"><button class="btn btn-dark" type="submit">' + FV.icon('filter', 16) + ' ' + t('Filter') + '</button>' +
            '<a class="btn btn-ghost btn-icon" href="' + FV.route('admin.activity.index') + '" aria-label="' + t('Reset') + '">' + FV.icon('x', 16) + '</a></div></div>' +
            '<button type="button" class="btn btn-sm filter-toggle" data-filter-toggle>' + FV.icon('sliders-horizontal', 14) + ' ' + t('Filters') + '</button></form></section>';

        html += '<section class="card">';
        if (!pg.items.length) {
            html += X.empty({ icon: 'history', title: __('No records') });
        } else {
            html += '<div class="table-wrap"><table class="table audit-table"><thead><tr><th>' + t('Time') + '</th><th>' + t('Who') + '</th><th>' + t('Action') + '</th><th>' + t('Record') + '</th><th>' + t('Details') + '</th><th>' + t('From where') + '</th></tr></thead><tbody>';
            pg.items.forEach(function (a) {
                var user = a.user_id ? DB.find('users', a.user_id) : null;
                var details;
                var changes = a.changes;
                if (changes && !(Array.isArray(changes) && !changes.length) && Object.keys(changes).length) {
                    var keys = Object.keys(changes);
                    if (a.event === 'updated' || a.event === 'settings') {
                        details = '<details><summary>' + e(keys.map(function (f) { return FV.FieldNames.label(f); }).join(', ')) + '</summary><dl>' + keys.map(function (f) {
                            var c = changes[f], obj = c !== null && typeof c === 'object' && !Array.isArray(c);
                            var oldV = obj ? (c.old === undefined ? null : c.old) : null;
                            var newV = obj ? (c['new'] !== undefined && c['new'] !== null ? c['new'] : c) : c;
                            return '<dt>' + e(FV.FieldNames.label(f)) + '</dt><dd><s>' + e(show(oldV)) + '</s> → ' + e(show(newV)) + '</dd>';
                        }).join('') + '</dl></details>';
                    } else {
                        details = '<span class="audit-kv">' + keys.map(function (k) { return '<span><b>' + e(FV.FieldNames.label(String(k))) + ':</b> ' + e(show(changes[k], k)) + '</span>'; }).join('') + '</span>';
                    }
                } else {
                    details = '<span class="faint">—</span>';
                }
                var device = FV.Activity.deviceLabel(a);
                html += '<tr><td class="nowrap">' + e(FV.Format.datetime(a.created_at)) + '<span class="cell-sub">#' + a.id + '</span></td>' +
                    '<td>' + e(FV.Activity.actorLabel(a)) + (user && a.user_email ? '<span class="cell-sub">' + e(a.user_email) + '</span>' : '') + '</td>' +
                    '<td><span class="audit-badge audit-' + e(a.category) + ' audit-ev-' + e(a.event) + '">' + e(FV.Activity.eventLabel(a.event)) + '</span></td>' +
                    '<td class="audit-record">' + e(FV.Activity.subjectText(a) || '—') + '<span class="cell-sub">' + e(a.subject_type ? FV.FieldNames.subject(a.subject_type) : '') + '</span></td>' +
                    '<td class="audit-details">' + details + '</td>' +
                    '<td class="audit-where"><span class="num">' + e(a.ip_address === null || a.ip_address === undefined ? '—' : a.ip_address) + '</span>' +
                    (device ? '<span class="cell-sub">' + e(device) + '</span>' : '') +
                    (a.url && a.url !== 'console' ? '<span class="cell-sub" title="' + e(a.url) + '">' + e(strimwidth(a.url, 48)) + '</span>' : '') + '</td></tr>';
            });
            html += '</tbody></table></div>' + X.pagination(pg);
        }
        html += '</section>';

        return FV.page({ title: __('Audit log'), subtitle: __('Sign-ins, data entered and taken out, the system'), nav: 'activity', icon: 'history', content: html,
            actions: '<a class="btn" href="' + FV.route('admin.activity.export', FV.request.query) + '">' + FV.icon('file-spreadsheet', 16) + ' ' + t('Excel') + '</a>' +
                '<form method="post" action="' + FV.route('admin.activity.verify') + '"><button class="btn" type="submit" data-busy="' + t('Checking…') + '">' + FV.icon('shield-check', 16) + ' ' + t('Check integrity') + '</button></form>' });
    }

    /** AuditChain::verify — the hash of every record and the chain of hashes. */
    function verifyChain() {
        var checked = 0, unsigned = 0, recent = [], recentSet = {}, first = true, result = null;
        var list = DB.table('activities').slice().sort(function (a, b) { return a.id - b.id; });
        for (var i = 0; i < list.length; i++) {
            var r = list[i];
            if (r.hash === null || r.hash === undefined) { unsigned++; continue; }
            checked++;
            if (r.hash !== FV.Activity.hashOf(r)) { result = { broken_id: r.id, reason: 'The record was changed after it was written.' }; break; }
            // The very first signed record may follow records that were pruned.
            if (!first && r.prev_hash !== null && r.prev_hash !== undefined && !recentSet[r.prev_hash]) { result = { broken_id: r.id, reason: 'A record before this one was deleted.' }; break; }
            first = false;
            if (!recentSet[r.hash]) { recent.push(r.hash); recentSet[r.hash] = true; }
            if (recent.length > 500) delete recentSet[recent.shift()];
        }
        var report = { ok: result === null, checked: checked, unsigned: unsigned, broken_id: result ? result.broken_id : null, reason: result ? result.reason : null, checked_at: FV.date.now() };
        DB.data.cache = DB.data.cache || {};
        DB.data.cache['audit:last_check'] = report;
        DB.save();
        return report;
    }

    FV.on('GET', 'admin.activity.index', function (p, q) { FV.authorize('admin'); return activityPage(q); });
    FV.on('GET', 'admin.activity.export', function (p, q) {
        FV.authorize('admin');
        var list = activityQuery(q).slice().sort(function (a, b) { return a.id - b.id; });
        FV.csv('audit-' + FV.date.today() + '.csv', [
            [__('Time'), function (a) { return a.created_at ? FV.date.format(FV.date.parse(a.created_at), 'd.m.Y H:i:s') : null; }],
            [__('Employee'), function (a) { return FV.Activity.actorLabel(a); }],
            [__('E-mail'), function (a) { return a.user_email; }],
            [__('Category'), function (a) { return FV.Activity.categoryLabel(a.category); }],
            [__('Action'), function (a) { return FV.Activity.eventLabel(a.event); }],
            [__('Record'), function (a) { return ((a.subject_type ? FV.FieldNames.subject(a.subject_type) + ' · ' : '') + FV.Activity.subjectText(a)).replace(/^[ ·]+|[ ·]+$/g, ''); }],
            [__('Details'), function (a) { return a.changes && !(Array.isArray(a.changes) && !a.changes.length) && Object.keys(a.changes).length ? json(a.changes) : ''; }],
            ['IP', function (a) { return a.ip_address; }],
            [__('Device'), function (a) { return a.user_agent; }],
            [__('Request'), function (a) { return a.url; }],
            [__('Hash'), function (a) { return a.hash; }]
        ], list);
        return FV.stay();
    });
    /** Checks the hash chain now (it is also checked every night). */
    FV.on('POST', 'admin.activity.verify', function () {
        FV.throttle('activity.verify', 6, 1);
        FV.authorize('admin');
        var report = verifyChain();
        FV.Activity.record('system', null, null, { task: 'audit-verify', ok: report.ok, checked: report.checked, record: report.broken_id }, 'Audit log integrity check');
        return report.ok
            ? FV.back().with('status', __('The audit log is intact: :count records checked.', { count: report.checked }))
            : FV.back().with('error', __('The audit log was changed outside the system (record #:id): :reason', { id: report.broken_id, reason: __(String(report.reason)) }));
    });
})();
