/*
 * The valuation objects (ValuationController and its modules): real estate,
 * mixed property, vehicles, damage to cars and other property. This file
 * has the modules and their lists (admin/objects/index and the rows of the
 * portal); the pages of one object are in the files of each module.
 */
(function () {
    'use strict';

    var FV = window.FV, e = FV.e, t = FV.t, X = FV.X, F = FV.Format;

    var FILTERS = ['q', 'status', 'region_id', 'district_id', 'appraiser_id', 'purpose', 'from', 'to'];

    /* ------------------------------------------------------------------ */
    /* Modules                                                             */
    /* ------------------------------------------------------------------ */

    function base(slug, table) {
        return {
            slug: slug, table: table, alias: FV.MORPH[table],
            nav: function () { return slug; },
            columns: function () { return []; },
            usesApproaches: function () { return true; },
            usesPortal: function () { return false; },
            portalFilters: function () { return ['extra', 'status', 'region_id', 'district_id']; },
            portalTotal: function () { return true; },
            portalDocumentsTitle: function () { return FV.__('Documents for the valuation'); },
            portalTitle: function (item) { return item.id ? FV.titleOf(table, item) : FV.__('New') + ': ' + this.singular().toLowerCase(); },
            routeParams: function () { return {}; },
            routeName: function (action) { return 'admin.' + slug + '.' + action; },
            applyFilters: function (list) { return list; },
            extraFilters: function () { return ''; },
            portalHead: null, portalRow: null,
            title: function (item) { return FV.titleOf(table, item); }
        };
    }

    var M = FV.Modules = {};

    /* Real estate --------------------------------------------------------- */
    var re = M['real-estates'] = Object.assign(base('real-estates', 'real_estates'), {
        kind: 'nonresidential',
        resolveKind: function (query, item) {
            this.kind = (item && item.kind) || (FV.Enum.RealEstateKind.has(query && query.kind) ? query.kind : 'nonresidential');
            return this.kind;
        },
        nav: function (query, item) { return 'realestate.' + this.resolveKind(query, item); },
        title: function () { return this.kind === 'residential' ? FV.__('List of new real estate (residential)') : FV.__('List of new real estate (non-residential)'); },
        singular: function () { return this.kind === 'residential' ? FV.__('Residential property') : FV.__('Non-residential property'); },
        icon: function () { return FV.Enum.RealEstateKind.icon(this.kind); },
        routeParams: function (item) { return { kind: (item && item.kind) || this.kind }; },
        applyFilters: function (list, query) {
            var kind = this.resolveKind(query);
            var cad = String(query.cadastral || '').trim().toLowerCase();
            return list.filter(function (r) { return r.kind === kind && (!cad || String(r.cadastral_number || '').toLowerCase().indexOf(cad) >= 0); });
        },
        extraFilters: function () { return X.field({ name: 'cadastral', label: FV.__('Cadastral number'), value: FV.request.query.cadastral, span: 3 }); },
        usesPortal: function () { return FV.Theme.classic(); },
        columns: function () {
            return [
                [FV.__('Area'), function (i) { return i.total_area ? '<span class="nowrap">' + e(F.number(i.total_area, 1) + ' ' + FV.__('m²')) + '</span>' : '—'; }],
                [FV.__('Special amenities'), function (i) {
                    var f = (i.features || []).filter(function (x) { return FV.Enum.RealEstateFeature.has(x); });
                    if (!f.length) return '—';
                    return '<div class="chips">' + f.slice(0, 3).map(function (x) { return '<span class="chip">' + e(FV.Enum.RealEstateFeature.label(x)) + '</span>'; }).join('') +
                        (f.length > 3 ? '<span class="chip chip-brand">+' + (f.length - 3) + '</span>' : '') + '</div>';
                }]
            ];
        }
    });

    /* Mixed property ------------------------------------------------------ */
    M.assets = Object.assign(base('assets', 'assets'), {
        title: function () { return FV.Theme.classic() ? FV.__('List of the valuation of mixed property') : FV.__('List of movable property'); },
        usesPortal: function () { return FV.Theme.classic(); },
        portalTitle: function (item) { return item.id ? FV.__('Mixed property') + ' № ' + item.id : FV.__('Add mixed property'); },
        portalFilters: function () { return ['status', 'region_id', 'district_id', 'from', 'to']; },
        portalDocumentsTitle: function () { return FV.__('Documents submitted for the valuation of mixed property'); },
        singular: function () { return FV.__('Movable property'); },
        icon: function () { return 'boxes'; },
        applyFilters: function (list, query) { return query.category ? list.filter(function (r) { return r.category === query.category; }) : list; },
        extraFilters: function () { return X.select({ name: 'category', label: FV.__('Category'), options: FV.Enum.AssetCategory.options(), value: FV.request.query.category, placeholder: FV.__('All'), span: 2 }); },
        units: function () { return [['pcs', FV.__('pcs')], ['set', FV.__('set')], ['kg', FV.__('kg')], ['t', FV.__('t')], ['m', FV.__('m')], ['m2', FV.__('m²')], ['l', FV.__('l')]]; },
        unitLabel: function (u) { var hit = this.units().filter(function (x) { return x[0] === u; })[0]; return hit ? hit[1] : (u || ''); },
        columns: function () {
            var self = this;
            return [
                [FV.__('Category'), function (i) { return e(i.category ? FV.Enum.AssetCategory.label(i.category) : '—'); }],
                [FV.__('Quantity'), function (i) { return e(F.number(i.quantity, Number(i.quantity) % 1 ? 2 : 0) + ' ' + self.unitLabel(i.unit)); }]
            ];
        }
    });

    /* Vehicles ------------------------------------------------------------ */
    M.vehicles = Object.assign(base('vehicles', 'vehicles'), {
        title: function () { return FV.Theme.classic() ? FV.__('List of motor vehicles') : FV.__('List of vehicles'); },
        usesPortal: function () { return FV.Theme.classic(); },
        portalTitle: function (item) { return item.id ? FV.__('Vehicle') + ' № ' + item.id : FV.__('Add a vehicle'); },
        portalFilters: function () { return ['status', 'from', 'to']; },
        portalTotal: function () { return false; },
        portalDocumentsTitle: function () { return FV.__('Documents submitted for the valuation of the vehicle'); },
        singular: function () { return FV.__('Vehicle'); },
        icon: function () { return 'car'; },
        transmissions: function () { return [['manual', FV.__('Manual')], ['automatic', FV.__('Automatic')], ['robot', FV.__('Robotic')], ['cvt', FV.__('CVT')]]; },
        columns: function () {
            return [
                [FV.__('State number'), function (i) { return i.plate_number ? '<span class="code">' + e(i.plate_number) + '</span>' : '—'; }],
                [FV.__('Mileage'), function (i) { return i.mileage !== null && i.mileage !== undefined ? e(F.number(i.mileage) + ' ' + FV.__('km')) : '—'; }]
            ];
        }
    });
    FV.vehiclePortalName = function (v) {
        var name = ((v.brand || '') + ' ' + (v.model || '')).trim();
        var year = v.year_made ? FV.__(':year - year', { year: v.year_made }) : null;
        return [name, year, v.condition].filter(function (x) { return FV.filled(x); }).join(' ').trim() || '—';
    };

    /* Damage to cars ------------------------------------------------------ */
    M['damage-cases'] = Object.assign(base('damage-cases', 'damage_cases'), {
        nav: function () { return 'damage.cases'; },
        title: function () { return FV.Theme.classic() ? FV.__('List of cars') : FV.__('Damage assessments'); },
        usesPortal: function () { return FV.Theme.classic(); },
        portalTitle: function (item) { return item.id ? FV.__('Car') + ' № ' + item.id : FV.__('Add a car'); },
        portalFilters: function () { return ['status']; },
        portalTotal: function () { return false; },
        portalDocumentsTitle: function () { return FV.__('Documents submitted for the valuation of the damage'); },
        singular: function () { return FV.__('Damage assessment'); },
        icon: function () { return 'wrench'; },
        usesApproaches: function () { return false; },
        columns: function () {
            return [
                [FV.__('State number'), function (i) { return i.plate_number ? '<span class="code">' + e(i.plate_number) + '</span>' : '—'; }],
                [FV.__('Incident date'), function (i) { return e(F.date(i.incident_date)); }]
            ];
        }
    });

    /* Other property ------------------------------------------------------ */
    M['other-assets'] = Object.assign(base('other-assets', 'other_assets'), {
        nav: function () { return 'other.list'; },
        title: function () { return FV.__('List of other property'); },
        singular: function () { return FV.__('Other property'); },
        icon: function () { return 'monitor'; },
        applyFilters: function (list, query) { return query.category ? list.filter(function (r) { return r.category === query.category; }) : list; },
        extraFilters: function () { return X.select({ name: 'category', label: FV.__('Category'), options: FV.Enum.OtherAssetCategory.options(), value: FV.request.query.category, placeholder: FV.__('All'), span: 2 }); },
        columns: function () { return [[FV.__('Category'), function (i) { return e(i.category ? FV.Enum.OtherAssetCategory.label(i.category) : '—'); }]]; }
    });

    /* ------------------------------------------------------------------ */
    /* Helpers shared by the pages of the objects                          */
    /* ------------------------------------------------------------------ */

    var O = FV.ObjectPages = {};

    /** scopeFilter of ValuationObject. */
    O.filter = function (mod, list, f) {
        var q = String(f.q || '').trim().toLowerCase();
        var searchable = FV.Objects[mod.alias].searchable;
        return list.filter(function (r) {
            if (q) {
                var hit = searchable.concat(['report_number', 'contract_number', 'address']).some(function (c) { return String(r[c] || '').toLowerCase().indexOf(q) >= 0; });
                if (!hit) hit = FV.Obj.clients(mod.table, r).some(function (p) { return FV.Client.matches(p.client, f.q.trim()); });
                if (!hit) return false;
            }
            if (f.status && r.status !== f.status) return false;
            if (f.region_id && String(r.region_id) !== String(f.region_id)) return false;
            if (f.district_id && String(r.district_id) !== String(f.district_id)) return false;
            if (f.appraiser_id && String(r.appraiser_id) !== String(f.appraiser_id)) return false;
            if (f.purpose && r.purpose !== f.purpose) return false;
            if (f.from && String(r.created_at).slice(0, 10) < f.from) return false;
            if (f.to && String(r.created_at).slice(0, 10) > f.to) return false;
            return true;
        });
    };

    O.find = function (mod, id) {
        var r = FV.Obj.find(mod.table, id);
        if (!r || r.deleted_at) FV.abort(404);
        return r;
    };

    O.districtOptions = function (regionId) { return regionId ? FV.District.options(regionId) : []; };

    function fmtDate(d, f) { return d ? FV.date.format(d, f) : ''; }
    O.fmtDate = fmtDate;

    /** _portal-badge */
    O.badge = function (item, assigned) {
        var s = item.status || 'new', text, tone;
        if (s === 'new') { if (assigned && item.appraiser_id) { text = FV.__('Assigned to the appraiser'); tone = 'dark'; } else { text = FV.__('Not reviewed yet'); tone = 'danger'; } }
        else if (s === 'in_progress') { text = FV.__('Valuation in progress'); tone = 'warning'; }
        else if (s === 'review') { text = FV.Enum.ValuationStatus.label(s); tone = 'brand'; }
        else if (s === 'completed') { text = FV.__('Confirmed'); tone = 'success'; }
        else { text = FV.__('Rejected'); tone = 'muted'; }
        return '<span class="badge badge-' + tone + '">' + e(text) + '</span>';
    };

    /** _portal-owners */
    O.owners = function (mod, item) {
        var owner = FV.Obj.owner(mod.table, item);
        if (!owner) return '<span class="muted">—</span>';
        return '<a class="row-owner" href="' + FV.route('admin.clients.show', owner.id) + '">' +
            (FV.Client.isLegal(owner) ? '<span class="row-owner-head">' + e(owner.director || '. . .') + '</span><span class="row-owner-company">' + e(FV.Client.title(owner)) + '</span>'
                : '<span class="row-owner-head">' + e(FV.Client.title(owner)) + '</span>') + '</a>';
    };

    /** _portal-paid */
    O.paid = function (item) {
        var fee = Number(item.service_fee) || 0, paid = Number(item.paid_amount) || 0, text, tone;
        if (fee > 0 && paid >= fee) { text = FV.__('Paid'); tone = 'success'; }
        else if (paid > 0) { text = FV.__('Partly paid'); tone = 'warning'; }
        else { text = FV.__('Not paid'); tone = 'danger'; }
        return '<span class="badge badge-' + tone + ' row-paid">' + e(text) + '</span>';
    };

    /** _portal-value */
    O.value = function (item) {
        var vat = Number(FV.Setting.get('vat_rate')) || 0;
        var html = '<b>' + e(F.money(item.market_value === null || item.market_value === undefined ? 0 : item.market_value)) + '</b>';
        if (item.service_fee !== null && item.service_fee !== undefined) {
            html += '<b>' + e(F.money(item.service_fee)) + '</b>' +
                '<em>' + t('Contract sum + VAT (:rate%)', { rate: F.number(vat) }) + ': ' + e(F.money(Number(item.service_fee) * (1 + vat / 100))) + '</em>' +
                '<em>' + t('Paid amount') + ': ' + e(F.money(item.paid_amount || 0)) + '</em>' + O.paid(item);
        }
        return html;
    };

    /** _portal-dates */
    O.dates = function (mod, item) {
        var step = FV.Obj.currentStep(mod.table, item, 'approved');
        var approvedAt = (step && step.created_at) || (item.status === 'completed' ? item.completed_at : null);
        return '<span class="row-date">' + fmtDate(item.created_at, 'd/m/Y H:i') + '</span>' +
            (approvedAt ? '<span class="row-date-end">' + fmtDate(approvedAt, 'd/m/Y H:i') + '</span>' : '') +
            '<b class="' + FV.cls('row-took', { 'is-running': !approvedAt }) + '">' + e(FV.Obj.timeSpent(mod.table, item, 3)) + '</b>';
    };

    /** _portal-signs */
    O.signs = function (mod, item) {
        var byA = FV.Obj.currentStep(mod.table, item, 'submitted');
        var byD = FV.Obj.currentStep(mod.table, item, 'approved') || (item.status === 'completed' ? true : null);
        var route = FV.route(mod.routeName('workflow'), item.id);
        var html = '<td class="row-sign">';
        if (byA || byD) html += '<b>' + t('Confirmed by the appraiser') + '</b>';
        else if (FV.can('finalize-valuations') && (item.status === 'new' || item.status === 'in_progress')) {
            html += '<form method="post" action="' + route + '"><input type="hidden" name="action" value="submitted"><button class="btn btn-sm btn-success" type="submit">' + t('Confirm') + '</button></form>';
        }
        html += '</td><td class="row-sign">';
        if (byD) html += '<b>' + t('Confirmed by the director') + '</b>';
        else if (item.status === 'review' && FV.can('approve-valuations')) {
            html += '<form method="post" action="' + route + '"><input type="hidden" name="action" value="approved"><button class="btn btn-sm btn-success" type="submit">' + t('Confirm') + '</button></form>';
        }
        return html + '</td>';
    };

    function creator(item) { return item.created_by ? FV.DB.find('users', item.created_by) : null; }
    function appraiser(item) { return item.appraiser_id ? FV.DB.find('users', item.appraiser_id) : null; }
    O.creator = creator;
    O.appraiser = appraiser;

    function editButton(item, href) {
        return FV.can('edit-valuation', item) ? '<a class="btn btn-sm btn-warning btn-icon" href="' + href + '" title="' + t('Edit') + '" aria-label="' + t('Edit') + '">' + FV.icon('square-pen', 15) + '</a>' : '';
    }

    /* ------------------------------------------------------------------ */
    /* Rows of the portal                                                  */
    /* ------------------------------------------------------------------ */

    /** real-estates/_portal-row */
    re.portalRow = function (item) {
        var mod = this;
        var rv = FV.RealEstateReport.values(item);
        var vat = Number(FV.Setting.get('vat_rate')) || 0;
        var perM2 = function (value, area) { return value !== null && value !== undefined && Number(area) > 0 ? F.number(Number(value) / Number(area), 2) : '0'; };
        var cost = (item.report && item.report.cost) || {};
        var land = Number(cost.land || 0);
        var buildings = Array.isArray(cost.buildings) ? cost.buildings.length : Object.keys(cost.buildings || {}).length;
        var amenities = (Array.isArray(rv.amenities) ? rv.amenities : [rv.amenities]).filter(FV.filled);
        var byA = FV.Obj.currentStep(mod.table, item, 'submitted');
        var byD = FV.Obj.currentStep(mod.table, item, 'approved') || (item.status === 'completed' && item.completed_at ? true : null);
        var show = FV.route('admin.real-estates.show', item.id);
        var cr = creator(item), ap = appraiser(item);
        var persons = FV.Obj.clients(mod.table, item);

        var html = '<tr class="portal-row">' +
            '<td class="row-id">' + item.id + (item.purpose && FV.Enum.ValuationPurpose.has(item.purpose) ? '<strong>' + e(FV.Enum.ValuationPurpose.shortLabel(item.purpose)) + '</strong>' : '') + '</td>' +
            '<td class="row-object"><a class="cell-title" href="' + show + '">' + e(item.name) + '</a>' +
            '<span class="row-address">' + e(FV.Obj.locationLine(item) || '—') + '</span>' +
            (item.service_fee !== null && item.service_fee !== undefined ? '<em>' + t('Contract sum + VAT (:rate%)', { rate: F.number(vat) }) + ': ' + F.number(Number(item.service_fee) * (1 + vat / 100)) + '</em>' : '') +
            '</td>' +
            '<td class="row-lines">' +
            '<span>' + t('Total land area (m²)') + ': <b>' + (item.land_area !== null && item.land_area !== undefined ? F.number(item.land_area, 2) : '—') + '</b></span>' +
            '<span>' + t('Price of 1 m²') + ' ' + perM2(land || null, item.land_area) + '</span>' +
            '<span>' + t('Useful area (m²)') + ': <b>' + (item.useful_area !== null && item.useful_area !== undefined ? F.number(item.useful_area, 2) : '—') + '</b></span>' +
            '<span>' + t('Price of 1 m²') + ' <b>' + perM2(item.market_value, item.useful_area || item.total_area) + ' ' + t('sum') + '</b></span>' +
            '</td><td class="row-lines row-approaches">';
        FV.Obj.approachList(item).forEach(function (a) {
            var v = item['value_' + a];
            html += '<span>' + e(FV.Enum.ValuationApproach.label(a)) + '<b>' + (v !== null && v !== undefined ? e(F.money(v)) : '—') + '</b></span>';
        });
        html += '<span>' + t('Reconciliation step') + '<b>' + (item.market_value !== null && item.market_value !== undefined ? e(F.money(item.market_value)) : '—') + '</b></span></td>' +
            '<td class="row-lines">' +
            '<span>' + t('Architectural style (facade)') + ': <i class="badge badge-info">' + e(rv.architecture) + '</i></span>' +
            '<span>' + t('Special amenities') + ': ' +
            (amenities.length ? amenities.map(function (a) { return '<i class="badge badge-info">' + e(FV.RealEstateReport.choiceLabel('amenities', a)) + '</i>'; }).join('') : '<i class="badge badge-info">' + t('No special amenities') + '</i>') +
            ' </span>' +
            '<span>' + t('Repair condition') + ': ' + e(rv.repair || '—') + '</span>' +
            '<span>' + t('Construction completed (%)') + ': <i class="badge badge-info">' + F.number(Number(rv.completion)) + '</i></span>' +
            '</td>' +
            '<td class="t-center"><a class="btn btn-sm btn-success" href="' + FV.route('admin.real-estates.act', item.id) + '" data-act-open>' + FV.icon('table', 14) + ' ' + t('Act') + '</a></td>' +
            '<td class="row-lines row-status">' + X.status(item.status) +
            '<span class="row-date">' + e(F.datetime(item.completed_at || item.updated_at)) + '</span>' +
            '<span>' + t('Number of buildings') + ': <i class="badge badge-info">' + buildings + '</i></span>' +
            '<b>' + e(FV.Obj.timeSpent(mod.table, item)) + '</b></td>' +
            '<td class="row-lines row-persons">';
        persons.forEach(function (p) {
            html += '<span><b>' + e(FV.Enum.PersonRole.label(p.role)) + ':</b> <a class="' + FV.cls({ 'is-legal': FV.Client.isLegal(p.client) }) + '" href="' + FV.route('admin.clients.show', p.client.id) + '">' + e(FV.Client.title(p.client)) + '</a></span>';
        });
        if (cr && cr.id !== item.appraiser_id) html += '<span><b>' + t('Assistant of the appraiser') + ':</b> ' + e(cr.name) + '</span>';
        if (ap) html += '<span><b>' + t('Appraiser') + ':</b> ' + e(ap.name) + '</span>';
        if (!persons.length && !ap && !cr) html += '<span class="muted">—</span>';
        html += '</td>' +
            '<td class="row-sign">' + (byA ? '<b>' + t('Confirmed by the appraiser') + '</b>' : '<span class="muted">' + t('Not confirmed') + '</span>') + '</td>' +
            '<td class="row-sign">' + (byD ? '<b>' + t('Confirmed by the director') + '</b>' : '<span class="muted">' + t('Not confirmed') + '</span>') + '</td>' +
            '<td class="row-buttons"><a class="btn btn-sm btn-info btn-icon" href="' + show + '#documents-section" title="' + t('Photos and documents') + '" aria-label="' + t('Photos and documents') + '">' + FV.icon('image', 15) + '</a> ' +
            editButton(item, show) + '</td></tr>';
        return html;
    };

    /** assets/_portal-head and _portal-row */
    M.assets.portalHead = function () {
        return '<tr><th>#</th><th>' + t('Object') + '</th><th>' + t('Owner of the property') + '</th><th>' + t('Place of registration') + '</th>' +
            '<th class="t-right">' + t('Contract sum') + '</th><th class="t-right">' + t('Valued at') + '</th><th class="t-center">' + t('Valuation state') + '</th>' +
            '<th>' + t('Date entered') + '</th><th>' + t('Created by') + '</th><th class="t-center">' + t('Process') + '</th></tr>';
    };
    M.assets.portalRow = function (item) {
        var mod = this, show = FV.route(mod.routeName('show'), item.id), owner = FV.Obj.owner(mod.table, item);
        var place = [item.region_id ? FV.Region.name(item.region_id) : (owner ? FV.Region.name(owner.region_id) : null),
            item.region_id ? FV.District.name(item.district_id) : (owner ? FV.District.name(owner.district_id) : null)].filter(function (x) { return FV.filled(x); }).join(' ');
        var cr = creator(item);
        return '<tr class="portal-row"><td class="row-id">' + item.id + '</td>' +
            '<td class="row-object"><a class="cell-title" href="' + show + '">' + e(item.name) + '</a>' +
            '<em>' + t('Contract sum') + ': ' + e(F.money(item.service_fee || 0)) + '</em><em>' + t('Paid amount') + ': ' + e(F.money(item.paid_amount || 0)) + '</em>' + O.paid(item) + '</td>' +
            '<td class="row-owners">' + O.owners(mod, item) + '</td><td class="row-place">' + e(place) + '</td>' +
            '<td class="t-right row-sum">' + e(F.money(item.service_fee || 0)) + '</td><td class="t-right row-sum">' + e(F.money(item.market_value || 0)) + '</td>' +
            '<td class="row-status">' + O.badge(item) + (item.status !== 'new' ? ' <span class="row-date">' + fmtDate(item.completed_at || item.updated_at, 'd/m/Y H:i') + '</span>' : '') + '</td>' +
            '<td class="nowrap">' + fmtDate(item.created_at, 'd/m/Y') + '</td><td class="row-creator">' + e(cr ? cr.name : '—') + '</td>' +
            '<td class="row-buttons"><a class="btn btn-sm btn-info btn-icon" href="' + show + '#documents" title="' + t('Photos and documents') + '" aria-label="' + t('Photos and documents') + '">' + FV.icon('image', 15) + '</a> ' + editButton(item, show) + '</td></tr>';
    };

    /** vehicles/_portal-head and _portal-row */
    M.vehicles.portalHead = function () {
        return '<tr>' + ['ID number', 'Owner of the property', 'Name of the object of valuation', 'See the attached document', 'Valued at', 'Valuation state', 'Date entered',
            'Appraiser who created it', 'Appraiser', 'Director of the valuation', 'Process'].map(function (h) { return '<th class="t-center">' + t(h) + '</th>'; }).join('') + '</tr>';
    };
    M.vehicles.portalRow = function (item) {
        var mod = this, show = FV.route(mod.routeName('show'), item.id), cr = creator(item), ap = appraiser(item);
        return '<tr class="portal-row portal-row-center"><td class="row-id">' + item.id + (item.purpose && FV.Enum.ValuationPurpose.has(item.purpose) ? '<span>' + e(FV.Enum.ValuationPurpose.shortLabel(item.purpose)) + '</span>' : '') + '</td>' +
            '<td class="row-owners">' + O.owners(mod, item) + '</td><td class="row-name"><a href="' + show + '">' + e(FV.vehiclePortalName(item)) + '</a></td>' +
            '<td><a class="btn btn-sm btn-muted" href="' + show + '#object-data">' + FV.icon('table', 14) + ' ' + t('Act') + '</a></td>' +
            '<td class="row-value">' + O.value(item) + '</td><td class="row-status">' + O.badge(item, true) + '</td><td class="row-dates">' + O.dates(mod, item) + '</td>' +
            '<td class="row-creator"><span>' + e(cr ? cr.name : '') + '</span>' + (ap ? '<span class="row-appraiser">' + e(ap.name) + '</span>' : '') + '</td>' +
            O.signs(mod, item) + '<td class="row-buttons">' + editButton(item, show) + '</td></tr>';
    };

    /** damage-cases/_portal-head and _portal-row */
    M['damage-cases'].portalHead = function () {
        return '<tr>' + ['ID number', 'Owner of the property', 'Name of the object of valuation', 'Valued at', 'Valuation state', 'Date entered',
            'Appraiser who created it', 'Process'].map(function (h) { return '<th class="t-center">' + t(h) + '</th>'; }).join('') + '</tr>';
    };
    M['damage-cases'].portalRow = function (item) {
        var mod = this, show = FV.route(mod.routeName('show'), item.id), cr = creator(item), ap = appraiser(item);
        var name = [item.vehicle_name, item.year_made ? FV.__(':year - year', { year: item.year_made }) : null].filter(function (x) { return FV.filled(x); }).join(' ').trim();
        return '<tr class="portal-row portal-row-center"><td class="row-id">' + item.id + (item.purpose && FV.Enum.ValuationPurpose.has(item.purpose) ? '<span>' + e(FV.Enum.ValuationPurpose.shortLabel(item.purpose)) + '</span>' : '') + '</td>' +
            '<td class="row-owners">' + O.owners(mod, item) + '</td><td class="row-name"><a href="' + show + '">' + e(name || '—') + '</a></td>' +
            '<td class="row-value">' + O.value(item) + '</td><td class="row-status">' + O.badge(item, true) + '</td><td class="row-dates">' + O.dates(mod, item) + '</td>' +
            '<td class="row-creator"><span>' + e(cr ? cr.name : '') + '</span>' + (ap ? '<span class="row-appraiser">' + e(ap.name) + '</span>' : '') + '</td>' +
            '<td class="row-buttons">' + editButton(item, show) + '</td></tr>';
    };

    /* ------------------------------------------------------------------ */
    /* The list page (admin/objects/index)                                 */
    /* ------------------------------------------------------------------ */

    O.index = function (mod, query) {
        var classic = FV.Theme.classic();
        var nav = mod.nav(query);
        var params = mod.routeParams();
        var filters = {};
        FILTERS.forEach(function (k) { if (query[k] !== undefined) filters[k] = query[k]; });
        var all = FV.Obj.visible(mod.table).filter(function (r) { return !r.deleted_at; });
        var baseList = mod.applyFilters(O.filter(mod, all, Object.assign({}, filters, { status: null })), query);
        var counts = FV.groupBy(baseList, 'status');
        var total = baseList.length;
        var items = FV.sortBy(baseList.filter(function (r) { return !filters.status || r.status === filters.status; }), 'id', true);
        var pg = FV.paginate(items, 20);
        var portalFilters = classic ? mod.portalFilters() : [];
        var portalTable = classic && !!mod.portalHead;
        var statuses = FV.Enum.ValuationStatus.options();
        var regions = FV.Region.options();
        var districts = O.districtOptions(filters.region_id);
        var columns = mod.columns();
        var first = columns.slice(0, 1), other = columns.slice(1);

        var html = '<section class="card list-card"><form method="get" class="card-body" action="' + FV.route(mod.routeName('index')) + '"' + (classic ? ' data-auto-filter' : '') + '>';
        Object.keys(params).forEach(function (k) { html += '<input type="hidden" name="' + e(k) + '" value="' + e(params[k]) + '">'; });
        html += '<div class="' + FV.cls('filters', { 'portal-filters': classic }) + '" data-filters><div class="field span-3">' +
            (classic ? '<span class="field-label-space" aria-hidden="true"></span>' : '<label for="q">' + t('Search') + '</label>') +
            '<div class="search-box"><input id="q" class="input" type="search" name="q" value="' + e(filters.q || '') + '" placeholder="' + (classic ? t('Search') : t('Name, number, client…')) + '" aria-label="' + t('Search') + '">' +
            '<button type="submit" aria-label="' + t('Search') + '">' + FV.icon('search', 16) + '</button></div></div>';
        if (classic) {
            if (portalFilters.indexOf('extra') >= 0) html += mod.extraFilters();
            if (portalFilters.indexOf('status') >= 0) html += X.select({ name: 'status', label: FV.__('Choose the status'), options: statuses, value: filters.status, placeholder: '', span: 3 });
            if (portalFilters.indexOf('region_id') >= 0) html += X.select({ name: 'region_id', label: portalTable ? FV.__('Its region') : FV.__('Region'), options: regions, value: filters.region_id, placeholder: '', span: 3, attrs: 'data-region-select="data-region-select"' });
            if (portalFilters.indexOf('district_id') >= 0) html += X.select({ name: 'district_id', label: portalTable ? FV.__('Its district') : FV.__('District'), options: districts, value: filters.district_id, placeholder: '', span: 3, attrs: 'data-district-select="data-district-select"' });
            if (portalFilters.indexOf('from') >= 0) html += X.field({ name: 'from', type: 'date', label: FV.__('Date (from)'), value: filters.from, span: 3 });
            if (portalFilters.indexOf('to') >= 0) html += X.field({ name: 'to', type: 'date', label: FV.__('Date (to)'), value: filters.to, span: 3 });
        } else {
            html += mod.extraFilters();
            html += X.select({ name: 'status', label: FV.__('Choose the status'), options: statuses.map(function (o) { return [o[0], o[1] + ' (' + ((counts[o[0]] || []).length) + ')']; }), value: filters.status, placeholder: FV.__('All') + ' (' + total + ')', span: 3 });
            html += X.select({ name: 'region_id', label: FV.__('Region'), options: regions, value: filters.region_id, placeholder: FV.__('All'), span: 3, attrs: 'data-region-select' });
            html += X.select({ name: 'district_id', label: FV.__('District'), options: districts, value: filters.district_id, placeholder: FV.__('All'), span: 3, attrs: 'data-district-select' });
            html += X.select({ name: 'appraiser_id', label: FV.__('Appraiser'), options: FV.User.appraiserOptions(), value: filters.appraiser_id, placeholder: FV.__('All'), span: 3 });
            html += X.field({ name: 'from', type: 'date', label: FV.__('From'), value: filters.from, span: 2 });
            html += X.field({ name: 'to', type: 'date', label: FV.__('To'), value: filters.to, span: 2 });
            html += '<div class="filter-actions span-2"><button class="btn btn-dark" type="submit">' + FV.icon('filter', 16) + ' ' + t('Filter') + '</button>' +
                '<a class="btn btn-ghost btn-icon" href="' + FV.route(mod.routeName('index'), params) + '" title="' + t('Reset') + '" aria-label="' + t('Reset') + '">' + FV.icon('x', 16) + '</a></div>';
        }
        html += '</div><button type="button" class="btn btn-sm filter-toggle" data-filter-toggle>' + FV.icon('sliders-horizontal', 14) + ' ' + t('Filters') + '</button></form>';

        var createUrl = FV.route(mod.routeName('create'), params);
        if (classic) {
            html += '<div class="list-toolbar portal-list-toolbar">' + (mod.portalTotal() ? '<p class="list-total">' + t('Total') + ': ' + pg.total + '</p>' : '') +
                '<a class="btn btn-success" href="' + createUrl + '">' + t('Add') + '</a></div>';
        } else {
            html += '<div class="list-toolbar"><p class="list-total">' + t('Total') + ': <strong>' + pg.total + '</strong></p><div class="row-flex">' +
                '<a class="btn" href="' + FV.route(mod.routeName('export'), FV.request.query) + '">' + FV.icon('file-spreadsheet', 16) + ' ' + t('Excel') + '</a>' +
                '<a class="btn btn-primary" href="' + createUrl + '">' + FV.icon('plus', 16) + ' ' + t('Add') + '</a></div></div>';
        }

        if (!pg.items.length) {
            var searching = Object.keys(FV.request.except(['page', 'kind'])).some(function (k) { return FV.filled(FV.request.query[k]); });
            html += X.empty({ icon: mod.icon(), title: searching ? null : FV.__('No records yet'), text: searching ? FV.__('Try changing the filters or add a new record.') : FV.__('Add the first record — it will appear here.'),
                slot: '<a class="btn btn-primary" href="' + createUrl + '">' + FV.icon('plus', 16) + ' ' + t('Add') + '</a>' });
        } else if (portalTable) {
            html += '<div class="table-wrap"><table class="table portal-table-list"><thead>' + mod.portalHead() + '</thead><tbody>' +
                pg.items.map(function (item) { return mod.portalRow(item); }).join('') + '</tbody></table></div>' + X.pagination(pg);
        } else {
            html += '<div class="table-wrap"><table class="table"><thead><tr><th>#</th><th>' + t('Object') + '</th>' +
                first.map(function (c) { return '<th>' + e(c[0]) + '</th>'; }).join('') +
                (mod.usesApproaches() ? '<th>' + t('Approaches') + '</th>' : '') +
                other.map(function (c) { return '<th>' + e(c[0]) + '</th>'; }).join('') +
                (!mod.usesApproaches() ? '<th class="t-right">' + t('Damage amount') + '</th>' : '') +
                '<th class="t-center">' + t('Attached documents') + '</th><th>' + (classic ? t('Valuation status') : t('Status')) + '</th><th>' + t('Persons') + '</th>' +
                (classic ? '<th>' + t('Appraiser') + '</th><th>' + t('Director of the valuation') + '</th><th>' + t('Process') + '</th>' : '<th class="t-actions"><span class="sr-only">' + t('Actions') + '</span></th>') +
                '</tr></thead><tbody>';
            pg.items.forEach(function (item) {
                if (classic && mod.slug === 'real-estates') { html += mod.portalRow(item); return; }
                html += O.genericRow(mod, item, first, other, classic);
            });
            html += '</tbody></table></div>' + X.pagination(pg);
        }
        html += '</section>';
        return FV.page({ title: mod.title(), nav: nav, icon: mod.icon(), content: html });
    };

    O.genericRow = function (mod, item, first, other, classic) {
        var show = FV.route(mod.routeName('show'), item.id);
        var files = FV.Obj.attachments(mod.table, item).length;
        var persons = FV.Obj.clients(mod.table, item);
        var ap = appraiser(item), dir = FV.Obj.currentStep(mod.table, item, 'approved');
        var dirUser = dir && dir.user_id ? FV.DB.find('users', dir.user_id) : null;
        var html = '<tr><td class="muted num">' + item.id + '</td>' +
            '<td style="min-width: 200px; max-width: 280px"><a class="cell-title" href="' + show + '">' + e(FV.titleOf(mod.table, item)) + '</a>' +
            '<span class="cell-sub">' + e(FV.Obj.locationLine(item) || '—') + '</span>' +
            (item.report_number ? '<span class="cell-sub">' + t('Report') + ' № ' + e(item.report_number) + '</span>' : '') +
            (mod.usesApproaches() && item.market_value !== null && item.market_value !== undefined ? '<span class="cell-sub cell-num">' + e(F.money(item.market_value)) + '</span>' : '') + '</td>' +
            first.map(function (c) { return '<td>' + c[1](item) + '</td>'; }).join('');
        if (mod.usesApproaches()) {
            var list = FV.Obj.approachList(item);
            html += '<td><div class="chips">' + (list.length ? list.map(function (a) { return '<span class="chip">' + e(FV.Enum.ValuationApproach.short(a)) + '</span>'; }).join('') : '<span class="muted">—</span>') + '</div></td>';
        }
        html += other.map(function (c) { return '<td>' + c[1](item) + '</td>'; }).join('');
        if (!mod.usesApproaches()) html += '<td class="t-right cell-num">' + (item.market_value !== null && item.market_value !== undefined ? e(F.compact(item.market_value)) : '—') + '</td>';
        html += '<td class="t-center"><span class="' + FV.cls('files-count', { has: files }) + '">' + FV.icon('paperclip', 15) + files + '</span></td>' +
            '<td>' + X.status(item.status) + '</td><td style="min-width: 130px"><div class="persons">' +
            (persons.length ? persons.slice(0, 2).map(function (p) { return '<span class="person">' + e(FV.Client.shortName(p.client)) + '<small>' + e(FV.Enum.PersonRole.label(p.role)) + '</small></span>'; }).join('') : '<span class="muted">—</span>') +
            (persons.length > 2 ? '<span class="faint">+' + (persons.length - 2) + '</span>' : '') + '</div></td>';
        if (classic) {
            html += '<td>' + e(ap ? ap.name : '—') + '</td><td>' + e(dirUser ? dirUser.name : '—') + '</td>' +
                '<td class="row-buttons"><a class="btn btn-sm btn-info btn-icon" href="' + show + '" title="' + t('Photos and documents') + '" aria-label="' + t('Photos and documents') + '">' + FV.icon('image', 15) + '</a>' +
                (FV.can('edit-valuation', item) ? '<a class="btn btn-sm btn-warning btn-icon" href="' + FV.route(mod.routeName('edit'), item.id) + '" title="' + t('Edit') + '" aria-label="' + t('Edit') + '">' + FV.icon('square-pen', 15) + '</a>' : '') + '</td>';
        } else {
            html += '<td class="t-actions"><div class="row-actions"><a class="btn btn-sm btn-icon" href="' + show + '" title="' + t('View') + '" aria-label="' + t('View') + '">' + FV.icon('eye', 16) + '</a>' +
                (FV.can('edit-valuation', item) ? '<a class="btn btn-sm btn-icon" href="' + FV.route(mod.routeName('edit'), item.id) + '" title="' + t('Edit') + '" aria-label="' + t('Edit') + '">' + FV.icon('pencil', 16) + '</a>' : '') +
                '<a class="btn btn-sm btn-icon" href="' + FV.route(mod.routeName('print'), item.id) + '" target="_blank" title="' + t('Print') + '" aria-label="' + t('Print') + '">' + FV.icon('printer', 16) + '</a></div></td>';
        }
        return html + '</tr>';
    };

    /* ------------------------------------------------------------------ */
    /* Routes of the lists, the steps of the approval and deleting         */
    /* ------------------------------------------------------------------ */

    Object.keys(M).forEach(function (slug) {
        var mod = M[slug];
        FV.on('GET', mod.routeName('index'), function (p, query) { return O.index(mod, query); });

        FV.on('POST', mod.routeName('workflow'), function (p, input) { return O.workflow(mod, p, input); });

        FV.on('DELETE', mod.routeName('destroy'), function (p) {
            FV.authorize('delete-records');
            var item = O.find(mod, p[Object.keys(p)[0]]);
            FV.DB.remove(mod.table, item);
            return FV.redirect(FV.route(mod.routeName('index'), mod.routeParams(item))).with('status', FV.__('Deleted.'));
        });

        FV.on('GET', mod.routeName('export'), function (p, query) { return O.exportCsv(mod, query); });
    });

    /** ValuationController::workflow */
    O.workflow = function (mod, p, input) {
        var item = O.find(mod, p[Object.keys(p)[0]]);
        var action = String(input.action || '');
        var data = FV.validate(input, {
            action: ['required', 'in:' + FV.STEP_ACTIONS.join(',')],
            comment: [['returned', 'reopened', 'cancelled'].indexOf(action) >= 0 ? 'required' : 'nullable', 'nullable', 'string', 'max:2000']
        }, { comment: FV.__('Comment') });
        var s = item.status;
        var invoiced = FV.Obj.currentStep(mod.table, item, 'invoiced'), accepted = FV.Obj.currentStep(mod.table, item, 'accepted');
        var rules = {
            submitted: ['finalize-valuations', s === 'new' || s === 'in_progress', 'review'],
            invoiced: ['approve-valuations', s !== 'cancelled' && !invoiced, null],
            approved: ['approve-valuations', s === 'review', 'completed'],
            returned: ['approve-valuations', s === 'review', 'in_progress'],
            reopened: ['approve-valuations', s === 'completed', 'in_progress'],
            cancelled: ['finalize-valuations', s !== 'completed' && s !== 'cancelled', 'cancelled'],
            accepted: ['finalize-valuations', s === 'completed' && !accepted, null]
        }[action];
        FV.authorize(rules[0]);
        if (!rules[1]) return FV.back().with('error', FV.__('This step is not possible in the present state of the valuation.'));
        if (action === 'submitted' && (item.market_value === null || item.market_value === undefined)) return FV.back().with('error', FV.__('Enter the market value before submitting the report for approval.'));
        // E-IMZO: the four approval steps carry the electronic digital signature of the person.
        var signed = {};
        if (FV.EImzo && FV.EImzo.needs(action)) {
            var doc = String(input.signed_document || ''), expected = FV.EImzo.document(mod.table, item, action);
            if (!input.signature || doc.indexOf(expected + '\n') !== 0 || !FV.EImzo.holds(input.signature, doc)) {
                return FV.back().with('error', FV.__('This step is signed with E-IMZO: sign it with your key.'));
            }
            signed = {
                signature: String(input.signature), signed_document: doc,
                signer_name: String(input.signer_name || '').slice(0, 255), signer_pinfl: String(input.signer_pinfl || '').slice(0, 14),
                signer_tin: String(input.signer_tin || '').slice(0, 9), signer_serial: String(input.signer_serial || '').slice(0, 64),
                signer_valid_to: String(input.signer_valid_to || '').slice(0, 40) || null
            };
        }
        FV.DB.insert('valuation_steps', Object.assign({ stepable_type: mod.alias, stepable_id: item.id, action: action, user_id: FV.Auth.id(), comment: data.comment || null }, signed));
        if (rules[2]) FV.DB.update(mod.table, item, { status: rules[2] });
        var props = { action: FV.stepLabel(action) };
        if (data.comment) props.comment = data.comment;
        if (signed.signature) props.signature = signed.signer_name + (signed.signer_serial ? ' (' + signed.signer_serial + ')' : '');
        FV.Activity.record('workflow', mod.table, item, props);
        return FV.back().with('status', FV.stepLabel(action) + '.');
    };

    /** The list as a CSV file (opened by Excel). */
    O.exportCsv = function (mod, query) {
        var filters = {};
        FILTERS.forEach(function (k) { if (query[k] !== undefined) filters[k] = query[k]; });
        var items = FV.sortBy(mod.applyFilters(O.filter(mod, FV.Obj.visible(mod.table).filter(function (r) { return !r.deleted_at; }), filters), query), 'id', true);
        var cols = [['№', function (i) { return i.id; }]].concat(mod.exportColumns ? mod.exportColumns() : [[FV.__('Name'), function (i) { return FV.titleOf(mod.table, i); }]]).concat([
            [FV.__('Region'), function (i) { return FV.Region.name(i.region_id); }],
            [FV.__('District'), function (i) { return FV.District.name(i.district_id); }],
            [FV.__('Address'), function (i) { return i.address; }],
            [FV.__('Persons'), function (i) { return FV.Obj.clients(mod.table, i).map(function (p) { return FV.Client.title(p.client) + ' (' + FV.Enum.PersonRole.label(p.role) + ')'; }).join('; '); }],
            [FV.__('Purpose of valuation'), function (i) { return FV.Obj.purposeLabel(i); }],
            [FV.__('Approaches'), function (i) { return FV.Obj.approachList(i).map(FV.Enum.ValuationApproach.short).join(', '); }],
            [FV.__('Market value'), function (i) { return i.market_value; }],
            [FV.__('Valuation date'), function (i) { return F.date(i.valuation_date); }],
            [FV.__('Contract'), function (i) { return i.contract_number; }],
            [FV.__('Service fee'), function (i) { return i.service_fee; }],
            [FV.__('Paid'), function (i) { return i.paid_amount; }],
            [FV.__('Report number'), function (i) { return i.report_number; }],
            [FV.__('Status'), function (i) { return FV.Enum.ValuationStatus.label(i.status); }],
            [FV.__('Appraiser'), function (i) { var a = appraiser(i); return a ? a.name : ''; }],
            [FV.__('Created'), function (i) { return F.datetime(i.created_at); }]
        ]);
        FV.csv(mod.slug + '-' + FV.date.today() + '.csv', cols, items);
        return FV.stay();
    };

    /** CsvExport::download — semicolons and a BOM, as Excel in Uzbekistan opens them. */
    FV.csv = function (name, cols, items) {
        // Every export is written to the audit log: what, how many rows, with which filters.
        var filters = {};
        Object.keys(FV.request.query || {}).forEach(function (k) {
            var v = FV.request.query[k];
            if (k !== 'page' && v !== null && v !== undefined && v !== '') filters[k] = v;
        });
        FV.Activity.record('exported', null, null, { file: name, rows: items.length, filters: Object.keys(filters).length ? filters : [] }, name);
        /** fputcsv(…, ';', escape: '') of a value that went through CsvExport::cell. */
        function field(v, formula) {
            v = v === null || v === undefined || v === false ? '' : v === true ? '1' : String(v);
            if (formula && v !== '' && ['=', '+', '-', '@', '\t', '\r'].indexOf(v.charAt(0)) >= 0 && !FV.isNumeric(v)) v = "'" + v;
            return /[;"\n\r\t ]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
        }
        var out = cols.map(function (c) { return field(c[0], false); }).join(';') + '\n';
        items.forEach(function (i) { out += cols.map(function (c) { return field(c[1](i), true); }).join(';') + '\n'; });
        FV.download(name, '\ufeff' + out, 'text/csv; charset=UTF-8');
    };

    /* ------------------------------------------------------------------ */
    /* Parts of the pages of the portal                                    */
    /* ------------------------------------------------------------------ */

    /** The path of a route for fetch() and data-*-url attributes. */
    FV.path = function (name, params) { return FV.route(name, params).replace(/^#/, ''); };

    /** ValuationProgress::steps */
    O.progress = function (mod, item) {
        var exists = !!item.id;
        var applied = exists ? FV.Obj.approachList(item) : [];
        var main = exists && !!item.region_id && (mod.table !== 'real_estates' || Number(item.total_area) > 0);
        var has = function (v) { return v !== null && v !== undefined && v !== ''; };
        var calculated = applied.length ? applied.every(function (a) { return has(item['value_' + a]); }) : has(item.market_value);
        return [
            [FV.__('Saving the main data of the real estate'), main],
            [FV.__('Calculating the approaches'), calculated],
            [FV.__('Reconciliation and approval'), has(item.market_value) && (item.status === 'review' || item.status === 'completed')],
            [FV.__('The end'), item.status === 'completed']
        ];
    };
    /** _portal-steps */
    O.steps = function (mod, item) {
        var done = O.progress(mod, item), current = -1;
        for (var i = 0; i < done.length; i++) if (!done[i][1]) { current = i; break; }
        return '<ol class="portal-steps" aria-label="' + t('Steps') + '">' + done.map(function (d, i) {
            return '<li class="' + FV.cls({ 'is-done': d[1], 'is-current': i === current }) + '"' + (i === current ? ' aria-current="step"' : '') + '>' +
                '<span class="portal-step-num">' + (d[1] ? FV.icon('check', 14) : (i + 1)) + '</span><span class="portal-step-label">' + e(d[0]) + '</span></li>';
        }).join('') + '</ol>';
    };

    /** ValuationController::personRows */
    O.personRows = function (mod, item) {
        var old = FV.old('persons');
        var pairs;
        if (old && typeof old === 'object') {
            pairs = (Array.isArray(old) ? old : Object.values(old)).map(function (row) {
                var c = row && row.client_id ? FV.DB.find('clients', row.client_id) : null;
                return c ? [c, row.role || 'owner'] : null;
            }).filter(Boolean);
        } else if (item.id) {
            pairs = FV.Obj.clients(mod.table, item).map(function (p) { return [p.client, p.role]; });
        } else {
            var c = FV.request.query.client ? FV.DB.find('clients', FV.request.query.client) : null;
            pairs = c ? [[c, 'owner']] : [];
        }
        return pairs.map(function (p) { return { client_id: p[0].id, role: p[1], title: FV.Client.title(p[0]), sub: FV.Client.document(p[0]) || '' }; });
    };

    function roleOptions(selected) {
        return FV.Enum.PersonRole.options().map(function (o) { return '<option value="' + o[0] + '"' + (selected === o[0] ? ' selected' : '') + '>' + e(o[1]) + '</option>'; }).join('');
    }
    function personRow(i, row) {
        var blank = !row;
        row = row || { client_id: '', role: '', title: '', sub: '' };
        return '<div class="person-row" data-person-row><div class="combo" data-combo>' +
            '<input type="hidden" name="persons[' + i + '][client_id]" value="' + e(row.client_id) + '" data-combo-value>' +
            '<div class="combo-selected" data-combo-selected' + (blank ? ' hidden' : '') + '><span><strong>' + e(row.title) + '</strong><small>' + e(row.sub) + '</small></span>' +
            '<button type="button" class="btn btn-sm btn-ghost" data-combo-clear>' + t('Change') + '</button></div>' +
            '<input type="search" class="input" data-combo-input placeholder="' + t('Search by name, passport, TIN or phone…') + '"' + (blank ? '' : ' hidden') + ' autocomplete="off"></div>' +
            '<select class="input person-role" name="persons[' + i + '][role]" aria-label="' + t('Role') + '">' + roleOptions(row.role) + '</select>' +
            '<button type="button" class="btn btn-icon btn-danger" data-person-remove title="' + t('Remove') + '" aria-label="' + t('Remove') + '">' + FV.icon('trash-2', 16) + '</button></div>';
    }
    /** _persons */
    O.persons = function (rows) {
        return '<div class="persons-editor" data-persons data-search-url="' + FV.path('admin.clients.search') + '" data-next-index="' + rows.length + '">' +
            '<div data-person-rows class="persons-editor">' + rows.map(function (r, i) { return personRow(i, r); }).join('') + '</div>' +
            '<template data-person-template>' + personRow('__i__', null) + '</template>' +
            '<div class="row-flex"><button type="button" class="btn" data-person-add>' + FV.icon('user-plus', 16) + ' ' + t('Add person') + '</button>' +
            '<a class="btn btn-ghost" href="' + FV.route('admin.clients.create', { type: 'individual' }) + '" target="_blank">' + FV.icon('plus', 16) + ' ' + t('New client') + '</a></div>' +
            '<p class="field-hint" data-combo-empty-text hidden>' + t('Nothing found') + '</p></div>';
    };

    /** _portal-owner */
    O.owner = function (rows) {
        var owner = rows.filter(function (r) { return r.role === 'owner'; })[0];
        var others = rows.filter(function (r) { return r !== owner; });
        return '<div class="field span-12"><label for="f-owner">' + t('Owner of the property') + '<span class="req">*</span></label>' +
            '<div class="combo" data-client-pick data-search-url="' + FV.path('admin.clients.search') + '">' +
            '<input type="hidden" name="owner_id" value="' + e(owner ? owner.client_id : '') + '" data-combo-value>' +
            '<div class="combo-selected" data-combo-selected' + (owner ? '' : ' hidden') + '><span><strong>' + e(owner ? owner.title : '') + '</strong><small>' + e(owner ? owner.sub : '') + '</small></span>' +
            '<button type="button" class="btn btn-sm btn-ghost" data-combo-clear>' + t('Change') + '</button></div>' +
            '<input id="f-owner" type="search" class="' + FV.cls('input', { 'is-invalid': FV.errors.has('owner_id') }) + '" data-combo-input placeholder="' + t('Search by name, passport, TIN or phone…') + '" autocomplete="off"' + (owner ? ' hidden' : '') + '></div>' +
            FV.errorP('owner_id') +
            '<label class="tick"><input type="checkbox" data-others-toggle' + (others.length ? ' checked' : '') + '> <span>' + t('By power of attorney / is an order of another organisation involved') + '</span></label></div>' +
            '<div class="field span-12" data-others' + (others.length ? '' : ' hidden') + '>' + O.persons(others) + '</div>';
    };

    function moneyValue(v) { return v !== null && v !== undefined && v !== '' ? F.number(v, Number(v) % 1 ? 2 : 0) : ''; }
    O.moneyValue = moneyValue;

    /** _portal-contract */
    O.contract = function (item) {
        var vat = Number(FV.Setting.get('vat_rate')) || 0;
        var has = item.service_fee !== null && item.service_fee !== undefined;
        return '<div class="field span-12 contract-sum" data-vat="' + vat + '"><label for="f-service_fee">' + t('Contract sum') + '</label>' +
            '<input id="f-service_fee" name="service_fee" type="text" inputmode="decimal" data-money autocomplete="off" class="' + FV.cls('input', { 'is-invalid': FV.errors.has('service_fee') }) + '" value="' + e(FV.old('service_fee', moneyValue(item.service_fee))) + '" data-contract-sum>' +
            FV.errorP('service_fee') +
            '<p class="contract-line">' + t('With VAT') + ': <span data-contract-vat>' + (has ? F.number(Number(item.service_fee) * (1 + vat / 100)) : '') + '</span> ' + t('sum') + '</p>' +
            '<p class="contract-line"><label for="f-paid_amount">' + t('Paid amount') + ':</label> ' +
            '<input id="f-paid_amount" name="paid_amount" type="text" inputmode="decimal" data-money autocomplete="off" class="input-plain" value="' + e(FV.old('paid_amount', moneyValue(item.paid_amount))) + '" size="12"> ' + t('sum') + '</p></div>';
    };

    /** _map-picker */
    O.mapPicker = function (item, compact, spans) {
        spans = spans || [2, 4];
        var lat = FV.old('latitude', item.latitude), lng = FV.old('longitude', item.longitude);
        var html = '';
        if (compact) {
            html += '<input type="hidden" name="latitude" value="' + e(lat) + '" data-map-lat><input type="hidden" name="longitude" value="' + e(lng) + '" data-map-lng>';
        } else {
            html += X.field({ name: 'latitude', label: FV.__('Latitude'), value: item.latitude, span: spans[0], attrs: 'inputmode="decimal" autocomplete="off" placeholder="41.311100" data-map-lat' }) +
                X.field({ name: 'longitude', label: FV.__('Longitude'), value: item.longitude, span: spans[0], attrs: 'inputmode="decimal" autocomplete="off" placeholder="69.279700" data-map-lng' }) +
                '<div class="field span-' + spans[1] + ' map-tools" style="align-self: end"><button type="button" class="btn btn-sm" data-map-locate data-error="' + t('The location could not be determined. Allow access to the location or mark the point on the map.') + '">' + FV.icon('locate-fixed', 14) + ' ' + t('My location') + '</button> ' +
                '<button type="button" class="btn btn-sm btn-ghost" data-map-clear>' + FV.icon('x', 14) + ' ' + t('Clear') + '</button></div>';
        }
        html += '<div class="' + FV.cls('field', 'span-12', 'map-picker', { 'map-compact': compact }) + '" data-map-picker data-tiles="https://tile.openstreetmap.org/{z}/{x}/{y}.png" data-attribution="© OpenStreetMap" data-center="[41.3111,69.2797]"' +
            ' data-search="' + FV.path('admin.map.search') + '" data-layers="' + e(JSON.stringify(compact ? ['OSM', 'GRAYSCALE'] : [FV.__('Map'), FV.__('Grey map')])) + '" data-nothing="' + t('Nothing was found. Write the city, the street and the house, or mark the point on the map.') + '"' +
            (compact ? ' data-map-compact data-search-title="' + t('Find an address') + '"' : '') + '>' +
            '<div class="map-search"' + (compact ? ' hidden data-map-search-box' : '') + '><input class="input" type="search" data-map-query autocomplete="off" placeholder="' + t('Find an address: city, street, house') + '" aria-label="' + t('Find an address') + '">' +
            '<button type="button" class="btn btn-sm" data-map-find>' + FV.icon('search', 14) + ' ' + t('Find') + '</button></div>' +
            '<div class="map-results" data-map-results hidden></div><div class="map-canvas" data-map-canvas aria-label="' + t('Map') + '"></div>' +
            '<p class="field-error" data-map-error hidden>' + t('The map background could not be loaded (the map server did not answer). The point can still be marked or its coordinates typed.') + '</p>' +
            (compact ? '' : '<p class="field-hint">' + t('Click on the map where the object is; the pin can be dragged. Coordinates copied from Google or Yandex maps (for example 41.311, 69.279) can be pasted into "Latitude".') + '</p>') + '</div>';
        return html;
    };

    /** _workflow-actions */
    O.workflowActions = function (mod, item) {
        if (!FV.can('finalize-valuations')) return '';
        var s = item.status, route = FV.route(mod.routeName('workflow'), item.id), approve = FV.can('approve-valuations');
        function form(action, cls, icon, label) {
            return '<form method="post" action="' + route + '"><input type="hidden" name="action" value="' + action + '"><button class="' + cls + '" type="submit">' + FV.icon(icon, 14) + ' ' + t(label) + '</button></form>';
        }
        var html = '<div class="approval-actions">';
        if (s === 'new' || s === 'in_progress') html += form('submitted', 'btn btn-primary btn-sm', 'send-horizontal', 'Submit for approval');
        if (approve && s !== 'cancelled' && !FV.Obj.currentStep(mod.table, item, 'invoiced')) html += form('invoiced', 'btn btn-sm', 'receipt', 'Confirm the invoice');
        if (s === 'review' && approve) html += form('approved', 'btn btn-primary btn-sm', 'badge-check', 'Approve');
        if (s === 'completed' && !FV.Obj.currentStep(mod.table, item, 'accepted')) html += form('accepted', 'btn btn-sm', 'handshake', 'The act is signed');
        html += '</div>';
        if (s === 'review' && !approve) html += '<p class="field-hint">' + t('The report is waiting for the director (an administrator) to approve it.') + '</p>';
        return html;
    };

    function signRows(mod, item) {
        var exists = !!item.id, status = item.status || 'new';
        var step = function (a) { return exists ? FV.Obj.currentStep(mod.table, item, a) : null; };
        var rows = [
            [FV.__('Report by the appraiser'), step('submitted')],
            [FV.__('Invoice by the director'), step('invoiced')],
            [FV.__('Report by the director'), step('approved') || (status === 'completed' ? true : null)],
            [FV.__('Invoice by the customer'), step('accepted')]
        ];
        var viaEds = FV.EImzo && FV.EImzo.required() ? ' (' + FV.__('via EDS') + ')' : '';
        return '<ul class="sign-rows">' + rows.map(function (r) {
            var done = r[1];
            var title = done && done !== true ? ' title="' + e(F.datetime(done.created_at)) + ' · ' + e(done.signer_name || (FV.DB.find('users', done.user_id) || {}).name || '') + '"' : '';
            var ecp = done && done !== true && done.signature ? ' <span class="badge badge-success" title="' + e(FV.__('Signed with E-IMZO') + ': ' + done.signer_name) + '">' + t('EDS') + '</span>' : '';
            return '<li>' + e(r[0] + viaEds) + ' ' + (done ? '<span class="badge badge-info"' + title + '>' + t('Confirmed') + '</span>' + ecp : '<span class="badge badge-warning">' + t('Not confirmed') + '</span>') + '</li>';
        }).join('') + '</ul>';
    }

    /** real-estates/_portal-status ("Holat" and "Tarixi") */
    O.status = function (mod, item) {
        var exists = !!item.id, status = item.status || 'new';
        var steps = exists ? FV.Obj.steps(mod.table, item).slice().reverse() : [];
        return '<div class="portal-cards"><section class="card card-accent" id="status"><header class="card-head"><h2 class="card-title">' + t('Status of the valuation') + '</h2></header>' +
            '<div class="card-body sign-body"><div class="sign-status">' +
            (exists && status !== 'new' ? X.status(status) + ' <span>' + t('Date') + ': ' + e(F.datetime(item.completed_at || item.updated_at)) + '</span>' : '<span>' + t('Not reviewed yet') + '</span>') + '</div>' +
            signRows(mod, item) + (exists ? O.workflowActions(mod, item) : '') + '</div></section>' +
            '<section class="card card-accent" id="history"><header class="card-head card-head-stack"><h2 class="card-title">' + t('History of the valuation') + '</h2>' +
            '<span>' + t('Time spent') + ': ' + (exists ? e(FV.Obj.timeSpent(mod.table, item)) : '') + '</span></header>' +
            '<div class="card-body"><div class="table-wrap history-scroll"><table class="table table-compact"><thead><tr><th>№</th><th>' + t('Date') + '</th><th>' + t('By') + '</th><th>' + t('Step of the history') + '</th></tr></thead><tbody>' +
            (steps.length ? steps.map(function (s, i) {
                var u = s.user_id ? FV.DB.find('users', s.user_id) : null;
                return '<tr><td>' + (i + 1) + '</td><td class="nowrap">' + e(F.datetime(s.created_at)) + '</td><td>' + e(u ? u.name : '—') + '</td><td>' + e(FV.stepLabel(s.action)) +
                    (s.signature ? '<span class="cell-sub eimzo-signed">' + FV.icon('badge-check', 12) + ' ' + t('EDS') + ': ' + e(s.signer_name) + (s.signer_serial ? ' · № ' + e(s.signer_serial) : '') + '</span>' : '') +
                    (s.comment ? '<span class="cell-sub">' + e(s.comment) + '</span>' : '') + '</td></tr>';
            }).join('') : '<tr><td colspan="4" class="muted">' + t('No approval steps yet.') + '</td></tr>') +
            '</tbody></table></div></div></section></div>';
    };

    /** objects/_portal-holat (the other modules) */
    O.holat = function (mod, item) {
        var exists = !!item.id, status = item.status || 'new';
        return '<div class="portal-cards portal-cards-half"><section class="card card-accent" id="status"><header class="card-head"><h2 class="card-title">' + t('Status of the valuation') + '</h2></header>' +
            '<div class="card-body sign-body"><div class="sign-status">' + O.badge(item) +
            (exists && status !== 'new' ? '<span>' + t('Date') + ': ' + e(F.datetime(item.completed_at || item.updated_at)) + '</span>' : '') + '</div>' +
            signRows(mod, item) + (exists ? O.workflowActions(mod, item) : '') + '</div></section></div>';
    };

    /** The steps with a reason at the bottom of the page (cancel, return, revaluate). */
    O.reasons = function (mod, item) {
        if (!item.id || !FV.can('finalize-valuations')) return '';
        var s = item.status, list = [];
        if (s !== 'completed' && s !== 'cancelled') list.push(['cancelled', FV.__('Cancel'), 'btn-fill-danger']);
        if (s === 'review' && FV.can('approve-valuations')) list.push(['returned', FV.__('Return for correction'), 'btn-info']);
        if (s === 'completed' && FV.can('approve-valuations')) list.push(['reopened', FV.__('Revaluate'), 'btn-warning']);
        return list.map(function (r) {
            return '<details class="portal-reason"><summary class="btn ' + r[2] + '">' + e(r[1]) + '</summary>' +
                '<form method="post" action="' + FV.route(mod.routeName('workflow'), item.id) + '" class="approval-reason"><input type="hidden" name="action" value="' + r[0] + '">' +
                '<input class="input input-sm" name="comment" required maxlength="2000" placeholder="' + t('Reason') + '" aria-label="' + e(r[1]) + ': ' + t('Reason') + '">' +
                '<button class="btn btn-sm ' + r[2] + '" type="submit">' + t('Confirm') + '</button></form></details>';
        }).join('');
    };

    /** The landmarks of a district (LandmarkController): those typed before, then the portal's list. */
    FV.api('/admin/landmarks', function (q) {
        FV.throttle('landmarks', 30, 1);
        var d = q.district_id ? FV.DB.find('districts', q.district_id) : null;
        if (!d) return { items: [], failed: false };
        var items = {}, list = [];
        function key(n) { return FV.toLatin(n).toLowerCase(); }
        var used = FV.groupBy(FV.Obj.visible('real_estates').filter(function (r) { return r.district_id === d.id && FV.filled(r.landmark); }), 'landmark');
        Object.keys(used).sort(function (a, b) { return used[b].length - used[a].length; }).slice(0, 100).forEach(function (n) {
            if (!items[key(n)]) { items[key(n)] = { name: FV.forLocale(n), kind: FV.__('Used before'), lat: null, lng: null }; list.push(items[key(n)]); }
        });
        ((window.FV_LANDMARKS || {})[d.id] || []).forEach(function (n) {
            if (!items[key(n)]) { items[key(n)] = { name: FV.forLocale(n), kind: '', lat: null, lng: null }; list.push(items[key(n)]); }
        });
        return { items: list, failed: false };
    });

    /** Address search of the map (Nominatim, as MapSearchController asks it). */
    FV.api('/admin/map/search', function (q) {
        FV.throttle('map.search', 30, 1);
        var query = String(q.q || '').trim();
        if (query.length < 3 || query.length > 200) return [];
        var url = 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&countrycodes=uz&accept-language=uz,ru&q=' + encodeURIComponent(query);
        return window.fetch(url, { headers: { Accept: 'application/json' } }).then(function (r) { return r.json(); }).then(function (list) {
            return (list || []).filter(function (p) { return p && p.lat && p.lon && p.display_name; }).map(function (p) { return { label: p.display_name, lat: Number(p.lat), lng: Number(p.lon) }; });
        }, function () {
            return new Response(JSON.stringify({ message: FV.__('The address search did not answer. Mark the point on the map or type its coordinates.') }), { status: 502, headers: { 'Content-Type': 'application/json' } });
        });
    });

    /** Clients found by a name, a passport, a TIN or a phone (ClientController::search). */
    FV.api('/admin/clients/search', function (q) {
        var term = String(q.q || '').trim();
        return FV.sortBy(FV.Client.visible().filter(function (c) { return !c.deleted_at && (!term || FV.Client.matches(c, term)); }), 'id', true).slice(0, 15).map(function (c) {
            return { id: c.id, title: FV.Client.title(c), sub: [FV.Enum.ClientType.label(c.type), FV.Client.document(c), c.phone ? F.phone(c.phone) : null].filter(function (x) { return FV.filled(x); }).join(' · ') };
        });
    });

    /** Where a value was valued before in another workspace (only who and when). */
    FV.History = (function () {
        var FIELDS = ['passport', 'pinfl', 'inn', 'cadastral', 'vin', 'plate'];
        function normalize(field, value) {
            value = String(value).trim().toUpperCase();
            var digits = value.replace(/\D/g, ''), plain = value.replace(/[^A-Z0-9]/g, '');
            switch (field) {
                case 'passport': return /^[A-Z]{2}\d{7}$/.test(plain) ? plain : null;
                case 'pinfl': return digits.length === 14 ? digits : null;
                case 'inn': return digits.length === 9 ? digits : null;
                case 'cadastral': return digits.length >= 8 ? digits : null;
                case 'vin': return plain.length >= 11 && plain.length <= 17 ? plain : null;
                case 'plate': return plain.length >= 6 && plain.length <= 10 ? plain : null;
            }
            return null;
        }
        /** Records of the workspaces other than the current one. */
        function elsewhere(table) {
            var id = FV.Tenant.id();
            return FV.DB.all(table).filter(function (r) {
                if (r.deleted_at) return false;
                return id === null ? r.organization_id != null : (r.organization_id == null || r.organization_id !== id);
            });
        }
        function strip(v, chars) { v = String(v === null || v === undefined ? '' : v); chars.forEach(function (c) { v = v.split(c).join(''); }); return v; }
        function ofObjects(table, match) {
            return elsewhere(table).filter(match).slice(0, 50).map(function (o) {
                return { organization_id: o.organization_id || null, date: FV.date.parse(o.valuation_date || o.contract_date || o.created_at), kind: FV.FieldNames.subject(FV.MORPH[table]) };
            });
        }
        function ofClients(match) {
            var clients = elsewhere('clients').filter(match).slice(0, 50);
            if (!clients.length) return [];
            var ids = clients.map(function (c) { return c.id; });
            var links = FV.DB.all('client_object').filter(function (l) { return ids.indexOf(l.client_id) >= 0; });
            var rows = [], groups = {}, order = [];
            links.forEach(function (l) { if (!groups[l.object_type]) { groups[l.object_type] = []; order.push(l.object_type); } groups[l.object_type].push(l.object_id); });
            order.forEach(function (alias) {
                var table = FV.TABLE_OF[alias];
                if (table && ['real_estates', 'assets', 'vehicles', 'other_assets', 'damage_cases'].indexOf(table) >= 0) rows = rows.concat(ofObjects(table, function (o) { return groups[alias].indexOf(o.id) >= 0; }));
            });
            var withObjects = links.map(function (l) { return l.client_id; });
            return rows.concat(clients.filter(function (c) { return withObjects.indexOf(c.id) < 0; }).map(function (c) {
                return { organization_id: c.organization_id || null, date: FV.date.parse(c.created_at), kind: FV.FieldNames.subject('client') };
            }));
        }
        function find(field, value) {
            var key = normalize(field, value);
            if (key === null) return [];
            var found;
            if (field === 'passport') found = ofClients(function (c) { return c.passport_series === key.slice(0, 2) && String(c.passport_number) === key.slice(2); });
            else if (field === 'pinfl') found = ofClients(function (c) { return String(c.pinfl) === key; });
            else if (field === 'inn') found = ofClients(function (c) { return String(c.inn) === key; });
            else if (field === 'cadastral') found = ofObjects('real_estates', function (o) { return strip(o.cadastral_number, [':', ' ', '-', '/', '.']) === key; });
            else {
                var col = field === 'vin' ? 'vin' : 'plate_number';
                var m = function (o) { return strip(String(o[col] || '').toUpperCase(), [' ', '-']) === key; };
                found = ofObjects('vehicles', m).concat(ofObjects('damage_cases', m));
            }
            found = found.filter(function (r) { return r.date; }).map(function (r, i) { return [r, i]; })
                .sort(function (a, b) { return (b[0].date - a[0].date) || (a[1] - b[1]); }).map(function (p) { return p[0]; });
            var seen = {}, out = [];
            found.forEach(function (r) {
                var k = r.organization_id + '|' + FV.date.format(r.date, 'Y-m-d') + '|' + r.kind;
                if (seen[k] || out.length >= 10) return;
                seen[k] = true; out.push(r);
            });
            return out.map(function (r) {
                var org = r.organization_id ? FV.DB.find('organizations', r.organization_id) : null;
                return { organization: org ? org.name : String(FV.Setting.main('name') || ''), date: FV.date.format(r.date, 'd.m.Y'), kind: r.kind };
            });
        }
        return { FIELDS: FIELDS, normalize: normalize, find: find };
    })();

    /** HistoryController: the field and the value are validated, then searched. */
    FV.api('/admin/history', function (q) {
        FV.throttle('history', 60, 1);
        var field = q.field, value = q.value, errors = {};
        var msg = function (rule, key, extra) { return FV.validationMessage(rule, Object.assign({ attribute: FV.attributeName(key) }, extra || {})); };
        if (!FV.filled(field)) errors.field = [msg('required', 'field')];
        else if (FV.History.FIELDS.indexOf(String(field)) < 0) errors.field = [msg('in', 'field')];
        if (!FV.filled(value)) errors.value = [msg('required', 'value')];
        else if (typeof value !== 'string') errors.value = [msg('string', 'value')];
        else if (value.length > 40) errors.value = [msg('max.string', 'value', { max: 40 })];
        var keys = Object.keys(errors);
        if (keys.length) {
            var first = errors[keys[0]][0], more = keys.length - 1;
            if (more) first += ' ' + FV.trans_choice('(and :count more error)|(and :count more errors)', more, { count: more });
            return new Response(JSON.stringify({ message: first, errors: errors }), { status: 422, headers: { 'Content-Type': 'application/json' } });
        }
        return { items: FV.History.find(field, value) };
    });

    /* Answers of fetch(): districts of a region, the history of a value */
    FV.api('/admin/districts', function (q) {
        return q.region_id ? FV.District.of(q.region_id).map(function (d) { return { id: d.id, name: FV.localName(d) }; }) : [];
    });
})();
