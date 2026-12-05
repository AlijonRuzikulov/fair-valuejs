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
})();
