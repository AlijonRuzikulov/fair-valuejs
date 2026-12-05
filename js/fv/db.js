/*
 * The database of the panel in the browser: the tables of the original
 * (migrations), kept in localStorage; uploaded files in IndexedDB.
 * Models (titles, relations), settings, the audit log, document numbers and
 * the signed-in user live here too.
 */
(function () {
    'use strict';

    var FV = window.FV;
    var KEY = 'fairvalue-db-v2';

    var SOFT = ['clients', 'real_estates', 'assets', 'vehicles', 'other_assets', 'damage_cases'];
    var TABLES = ['users', 'organizations', 'regions', 'districts', 'landmarks', 'clients', 'client_object', 'real_estates', 'assets', 'vehicles',
        'other_assets', 'damage_cases', 'damage_case_items', 'car_models', 'spare_parts', 'small_parts', 'repair_norms', 'analogs',
        'valuation_steps', 'attachments', 'leads', 'settings', 'currency_rates', 'activities', 'sessions'];

    /** Morph alias of every table (Relation::enforceMorphMap). */
    var MORPH = {
        real_estates: 'real_estate', assets: 'asset', vehicles: 'vehicle', other_assets: 'other_asset', damage_cases: 'damage_case',
        clients: 'client', leads: 'lead', users: 'user', car_models: 'car_model', spare_parts: 'spare_part', small_parts: 'small_part', repair_norms: 'repair_norm'
    };
    var TABLE_OF = {};
    Object.keys(MORPH).forEach(function (t) { TABLE_OF[MORPH[t]] = t; });
    FV.MORPH = MORPH;
    FV.TABLE_OF = TABLE_OF;

    /** Tables whose changes go to the audit log (LogsActivity). */
    var LOGGED = ['clients', 'real_estates', 'assets', 'vehicles', 'other_assets', 'damage_cases', 'car_models', 'spare_parts', 'small_parts', 'repair_norms', 'leads'];
    var IGNORED = ['updated_at', 'created_at', 'deleted_at', 'remember_token', 'password', 'verify_code'];

    var DB = FV.DB = { data: null, muted: false };

    function blank() {
        var d = { version: 2, tables: {}, seq: {} };
        TABLES.forEach(function (t) { d.tables[t] = []; d.seq[t] = 0; });
        return d;
    }

    function clone(x) { return x === undefined ? undefined : JSON.parse(JSON.stringify(x)); }
    DB.clone = clone;

    DB.load = function () {
        var raw = null;
        try { raw = localStorage.getItem(KEY); } catch (e) { /* no storage */ }
        if (raw) {
            try {
                DB.data = JSON.parse(raw);
                TABLES.forEach(function (t) { if (!DB.data.tables[t]) { DB.data.tables[t] = []; DB.data.seq[t] = 0; } });
                return;
            } catch (e) { console.error(e); }
        }
        DB.reset(true);
    };

    DB.save = function () {
        try { localStorage.setItem(KEY, JSON.stringify(DB.data)); } catch (e) {
            console.error(e);
            if (FV.flash) FV.flash('error', FV.__('The browser storage is full: download a backup on the System status page and remove old files.'));
        }
    };

    DB.size = function () { try { return (localStorage.getItem(KEY) || '').length * 2; } catch (e) { return 0; } };

    /** The directory of regions and the first administrator (DatabaseSeeder), with the sample data when asked (DemoSeeder). */
    DB.reset = function (withDemo) {
        var d = blank();
        var R = window.FV_REGIONS || { regions: [], districts: [] };
        var stamp = FV.date.now();
        d.tables.regions = R.regions.map(function (r) { return Object.assign({ created_at: stamp, updated_at: stamp }, r); });
        d.tables.districts = R.districts.map(function (r) { return Object.assign({ created_at: stamp, updated_at: stamp, landmarks_fetched_at: null }, r); });
        d.seq.regions = Math.max.apply(null, d.tables.regions.map(function (r) { return r.id; }).concat([0]));
        d.seq.districts = Math.max.apply(null, d.tables.districts.map(function (r) { return r.id; }).concat([0]));

        if (withDemo && window.FV_DEMO) {
            var demo = clone(window.FV_DEMO.tables);
            var shift = FV.date.clock().getTime() - FV.date.parse(window.FV_DEMO.taken).getTime();
            var days = Math.round(shift / 86400000);
            Object.keys(demo).forEach(function (t) {
                if (!d.tables[t]) return;
                demo[t].forEach(function (row) {
                    Object.keys(row).forEach(function (k) {
                        var v = row[k];
                        if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(v)) return;
                        if (/birth_date|passport_issued_at|access_until|certificate_date/.test(k)) return;
                        var dt = FV.date.parse(v);
                        if (v.length > 10) row[k] = FV.date.str(new Date(dt.getTime() + shift));
                        else row[k] = FV.date.day(FV.date.addDays(dt, days));
                    });
                });
                d.tables[t] = demo[t];
                d.seq[t] = Math.max.apply(null, demo[t].map(function (r) { return r.id || 0; }).concat([0]));
            });
        } else {
            d.tables.users = [{
                id: 1, name: 'Administrator', email: 'admin@fairvalue.uz', phone: null, role: 'admin', position: 'Direktor',
                certificate_number: null, is_active: true, last_login_at: null, email_verified_at: null,
                password: FV.hashPassword('admin12345'), remember_token: null, created_at: stamp, updated_at: stamp,
                certificate_date: null, certificate_issuer: null, access_until: null, organization_id: null
            }];
            d.seq.users = 1;
        }
        DB.data = d;
        DB.save();
    };

    /* ------------------------------------------------------------------ */
    /* Queries                                                             */
    /* ------------------------------------------------------------------ */

    DB.table = function (t) { return DB.data.tables[t] || (DB.data.tables[t] = []); };

    DB.all = function (t, withTrashed) {
        var rows = DB.table(t);
        if (!withTrashed && SOFT.indexOf(t) >= 0) rows = rows.filter(function (r) { return !r.deleted_at; });
        return rows;
    };

    DB.find = function (t, id, withTrashed) {
        if (id === null || id === undefined || id === '') return null;
        id = Number(id);
        var rows = DB.table(t);
        for (var i = 0; i < rows.length; i++) {
            if (rows[i].id === id) return (!withTrashed && rows[i].deleted_at) ? null : rows[i];
        }
        return null;
    };

    DB.where = function (t, fn, withTrashed) { return DB.all(t, withTrashed).filter(fn); };

    DB.nextId = function (t) { DB.data.seq[t] = (DB.data.seq[t] || 0) + 1; return DB.data.seq[t]; };

    /* ------------------------------------------------------------------ */
    /* Writes (with the hooks of the models and the audit log)             */
    /* ------------------------------------------------------------------ */

    DB.hooks = {};   // table → { creating(row), saving(row, original) }

    /** The columns of the tables in the order of the database (PRAGMA table_info of the original). */
    DB.COLUMNS = {
        activities: "id user_id event subject_type subject_id subject_label changes ip_address created_at category user_email user_agent url prev_hash hash organization_id",
        analogs: "id object_type object_id status source url title price currency usd_rate price_uzs area rooms floor floors_total location condition listed_at adjustments included note created_by created_at updated_at wall_material image_url photo_path communications",
        assets: "id name category inventory_number manufacturer model serial_number year_made quantity unit condition region_id district_id address purpose approaches value_cost value_comparative value_income market_value valuation_date inspection_date contract_number contract_date service_fee report_number verify_code status completed_at appraiser_id created_by notes created_at updated_at deleted_at paid_amount property_type ownership_form organization_id",
        attachments: "id attachable_type attachable_id name path mime size uploaded_by created_at updated_at kind",
        car_models: "id brand model category body_type years labor_rate notes created_at updated_at",
        client_object: "id client_id object_type object_id role created_at updated_at",
        clients: "id type last_name first_name middle_name birth_date pinfl passport_series passport_number passport_issued_by passport_issued_at company_name inn director oked bank_name bank_mfo bank_account phone phone2 email region_id district_id address notes created_by created_at updated_at deleted_at organization management director_position single_tax organization_id",
        currency_rates: "id code nominal rate diff rate_date created_at updated_at",
        damage_case_items: "id damage_case_id type name operation quantity hours unit_price amount sort created_at updated_at",
        damage_cases: "id car_model_id vehicle_name plate_number vin year_made color mileage incident_date incident_place incident_description wear_percent labor_rate commodity_loss parts_total wear_total small_parts_total labor_total paint_total other_total region_id district_id address purpose approaches value_cost value_comparative value_income market_value valuation_date inspection_date contract_number contract_date service_fee report_number verify_code status completed_at appraiser_id created_by notes created_at updated_at deleted_at paid_amount organization_id",
        districts: "id region_id name_uz name_oz name_ru sort created_at updated_at landmarks_fetched_at",
        landmarks: "id district_id name kind latitude longitude created_at updated_at",
        leads: "id name phone email service message status handled_by notes locale ip_address created_at updated_at",
        organizations: "id name settings created_at updated_at",
        other_assets: "id name category description region_id district_id address purpose approaches value_cost value_comparative value_income market_value valuation_date inspection_date contract_number contract_date service_fee report_number verify_code status completed_at appraiser_id created_by notes created_at updated_at deleted_at paid_amount organization_id",
        real_estates: "id kind name cadastral_number total_area useful_area living_area land_area floors_total floor rooms year_built wall_material condition features region_id district_id address purpose approaches value_cost value_comparative value_income market_value valuation_date inspection_date contract_number contract_date service_fee report_number verify_code status completed_at appraiser_id created_by notes created_at updated_at deleted_at report latitude longitude landmark cadastral_value built_up_area paid_amount organization_id",
        regions: "id name_uz name_oz name_ru sort created_at updated_at",
        repair_norms: "id car_model_id part_name operation hours notes created_at updated_at",
        settings: "key value created_at updated_at",
        small_parts: "id name unit price price_date notes created_at updated_at",
        spare_parts: "id car_model_id name part_number unit price price_date notes created_at updated_at",
        users: "id name email phone role position certificate_number is_active last_login_at email_verified_at password remember_token created_at updated_at certificate_date certificate_issuer access_until organization_id",
        valuation_steps: "id stepable_type stepable_id action user_id comment created_at",
        vehicles: "id brand model year_made body_type color vin engine_number chassis_number plate_number tech_passport mileage engine_volume fuel_type transmission condition region_id district_id address purpose approaches value_cost value_comparative value_income market_value valuation_date inspection_date contract_number contract_date service_fee report_number verify_code status completed_at appraiser_id created_by notes created_at updated_at deleted_at paid_amount property_type ownership_form identification restrictions organization_id"
    };
    /** Keys of a row in the order a model loaded from the database has them: its columns first. */
    function orderedKeys(t, row) {
        var cols = DB.COLUMNS[t] ? DB.COLUMNS[t].split(' ') : [];
        var keys = Object.keys(row);
        return cols.filter(function (k) { return keys.indexOf(k) >= 0; }).concat(keys.filter(function (k) { return cols.indexOf(k) < 0; }));
    }
    DB.orderedKeys = orderedKeys;

    /** Model::getChanges() without the ignored columns, in the order of the columns. */
    function changesOf(original, row, t) {
        var out = {};
        orderedKeys(t, row).forEach(function (k) {
            if (IGNORED.indexOf(k) >= 0) return;
            var a = original ? original[k] : undefined, b = row[k];
            if (JSON.stringify(a === undefined ? null : a) !== JSON.stringify(b === undefined ? null : b)) out[k] = { old: a === undefined ? null : a, 'new': b };
        });
        return out;
    }
    DB.changesOf = changesOf;

    // Column defaults of the migrations: a row read back from the database has them.
    DB.DEFAULTS = {
        assets: { quantity: 1, unit: 'pcs' },
        damage_cases: { wear_percent: 0, labor_rate: 0, commodity_loss: 0, parts_total: 0, wear_total: 0, small_parts_total: 0, labor_total: 0, paint_total: 0, other_total: 0 },
        damage_case_items: { quantity: 1, unit_price: 0, amount: 0, sort: 0 },
        client_object: { role: 'owner' },
        spare_parts: { unit: 'pcs', price: 0 },
        small_parts: { unit: 'pcs', price: 0 },
        repair_norms: { operation: 'replace' },
        attachments: { size: 0 },
        leads: { status: 'new' },
        currency_rates: { nominal: 1, diff: 0 },
        analogs: { status: 'ready', included: true },
        regions: { sort: 0 },
        districts: { sort: 0 },
        users: { role: 'operator', is_active: true },
        clients: { single_tax: false }
    };

    DB.insert = function (t, attrs, opts) {
        opts = opts || {};
        var now = FV.date.now();
        var row = Object.assign({}, attrs);
        var defaults = DB.DEFAULTS[t] || {};
        Object.keys(defaults).forEach(function (k) { if (row[k] === undefined || row[k] === null) row[k] = defaults[k]; });
        row.id = DB.nextId(t);
        if (row.created_at === undefined) row.created_at = now;
        if (t !== 'activities' && t !== 'valuation_steps' && row.updated_at === undefined) row.updated_at = now;
        var h = DB.hooks[t];
        if (h && h.creating) h.creating(row);
        if (h && h.saving) h.saving(row, null);
        DB.table(t).push(row);
        if (!opts.quiet && LOGGED.indexOf(t) >= 0 && !DB.muted) FV.Activity.record('created', t, row);
        if (!opts.noSave) DB.save();
        return row;
    };

    /** Fills and saves a row; logs the changed attributes. Returns the changes. */
    DB.update = function (t, row, attrs, opts) {
        opts = opts || {};
        var original = clone(row);
        Object.assign(row, attrs || {});
        var h = DB.hooks[t];
        if (h && h.saving) h.saving(row, original);
        var changes = changesOf(original, row, t);
        var dirty = Object.keys(changes).length > 0;
        // The log keeps getOriginal() (cast) and the attribute as it was set (raw input).
        if (dirty && opts.log) opts.log(changes, original);
        if (dirty && !opts.quiet) row.updated_at = FV.date.now();
        if (dirty && !opts.quiet && LOGGED.indexOf(t) >= 0 && !DB.muted) FV.Activity.record('updated', t, row, changes);
        if (!opts.noSave) DB.save();
        return changes;
    };

    DB.remove = function (t, row, opts) {
        opts = opts || {};
        if (SOFT.indexOf(t) >= 0 && !opts.force) {
            row.deleted_at = FV.date.now();
        } else {
            var rows = DB.table(t), i = rows.indexOf(row);
            if (i >= 0) rows.splice(i, 1);
        }
        if (!opts.quiet && LOGGED.indexOf(t) >= 0 && !DB.muted) FV.Activity.record('deleted', t, row);
        if (!opts.noSave) DB.save();
    };

    DB.muteWhile = function (fn) { var p = DB.muted; DB.muted = true; try { return fn(); } finally { DB.muted = p; } };

    /* ------------------------------------------------------------------ */
    /* Directory: regions, districts                                       */
    /* ------------------------------------------------------------------ */

    function localName(r) {
        if (!r) return null;
        // $this->attributes[$column] ?? $this->attributes['name_uz'] ?? ''
        var v = r['name_' + FV.currentLocale()];
        if (v === null || v === undefined) v = r.name_uz;
        return v === null || v === undefined ? '' : String(v);
    }
    FV.localName = localName;

    FV.Region = {
        ordered: function () { return FV.sortBy(FV.sortBy(DB.all('regions'), 'name_uz'), 'sort'); },
        name: function (id) { return localName(DB.find('regions', id)); },
        options: function () { var o = []; FV.Region.ordered().forEach(function (r) { o.push([r.id, localName(r)]); }); return o; }
    };
    FV.District = {
        name: function (id) { return localName(DB.find('districts', id)); },
        of: function (regionId) {
            if (!regionId) return [];
            var list = DB.where('districts', function (d) { return d.region_id === Number(regionId); });
            return FV.sortBy(FV.sortBy(list, 'name_uz'), 'sort');
        },
        /** ValuationController::districtOptions */
        options: function (regionId) { return FV.District.of(regionId).map(function (d) { return [d.id, localName(d)]; }); }
    };

    /* ------------------------------------------------------------------ */
    /* Settings (Setting::get with the config defaults)                    */
    /* ------------------------------------------------------------------ */

    FV.COMPANY_DEFAULTS = {
        name: 'Fair Value', legal_name: '"FAIR VALUE" MChJ', phone: '+998 90 159-01-02', phone2: '', email: 'info@fairvalue.uz',
        address: '', working_hours: '09:00 – 18:00', telegram: '', instagram: 'fairvalueuz', license: '', inn: '', bank_account: '',
        bank_name: '', bank_mfo: '', director: '', map_url: '', legal_name_ru: 'Общество с ограниченной ответственностью "FAIR VALUE"',
        oked: '', membership: '', report_city: 'Toshkent', insurance_policy: '', chief_accountant: '',
        contract_number_format: '{n}-{yy}', report_number_format: '{yyyy}/{nnnn}', require_approval: '0', vat_rate: '0',
        report_script: 'latn', admin_theme: 'classic', admin_color: 'azure', stat_years: '', stat_reports: '', stat_clients: '',
        stat_banks: '', labor_rate: '120000', public_site: '0'
    };
    var ORG_OWN = ['legal_name', 'legal_name_ru', 'director', 'chief_accountant', 'license', 'insurance_policy', 'membership',
        'inn', 'oked', 'phone', 'phone2', 'email', 'address', 'bank_name', 'bank_account', 'bank_mfo',
        'report_city', 'vat_rate', 'contract_number_format', 'report_number_format', 'require_approval', 'name', 'report_documents', 'report_script'];
    FV.ORG_OWN_SETTINGS = ORG_OWN;

    FV.Setting = {
        main: function (key, def) {
            var row = DB.table('settings').filter(function (s) { return s.key === key; })[0];
            var v = row ? row.value : null;
            return FV.filled(v) ? v : (def !== undefined && def !== null ? def : (FV.COMPANY_DEFAULTS[key] !== undefined ? FV.COMPANY_DEFAULTS[key] : null));
        },
        get: function (key, def) {
            var org = FV.Tenant.organization();
            if (org && ORG_OWN.indexOf(key) >= 0) return FV.Organization.setting(org, key, def);
            return FV.Setting.main(key, def);
        },
        put: function (values) {
            var list = DB.table('settings'), now = FV.date.now();
            Object.keys(values).forEach(function (k) {
                var row = list.filter(function (s) { return s.key === k; })[0];
                if (row) { row.value = values[k]; row.updated_at = now; } else list.push({ key: k, value: values[k], created_at: now, updated_at: now });
            });
            DB.save();
        }
    };

    FV.Organization = {
        setting: function (org, key, def) {
            var v = (org.settings || {})[key];
            if (FV.filled(v)) return String(v);
            if (def !== undefined && def !== null) return def;
            if (key === 'name' || key === 'legal_name') return org.name;
            if (['report_city', 'vat_rate', 'contract_number_format', 'report_number_format', 'require_approval', 'report_script'].indexOf(key) >= 0) return FV.COMPANY_DEFAULTS[key];
            return null;
        }
    };

    /** App\Support\Tenant: the organisation of the signed-in person (null = the main company). */
    FV.Tenant = {
        id: function () { var u = FV.Auth && FV.Auth.user(); return u ? (u.organization_id || null) : null; },
        organization: function () { var id = FV.Tenant.id(); return id ? DB.find('organizations', id) : null; },
        /** Whether a row belongs to the workspace of the signed-in person. */
        owns: function (row) { return (row.organization_id || null) === FV.Tenant.id(); }
    };

    /* ------------------------------------------------------------------ */
    /* Users                                                               */
    /* ------------------------------------------------------------------ */

    FV.User = {
        find: function (id) { return DB.find('users', id); },
        name: function (id) { var u = DB.find('users', id); return u ? u.name : null; },
        initials: function (u) {
            var parts = String(u.name || '').trim().split(/\s+/);
            return ((parts[0] || '').charAt(0) + (parts[1] || '').charAt(0)).toUpperCase();
        },
        shortName: function (u) {
            var parts = String(u.name || '').trim().split(/\s+/).filter(Boolean);
            if (parts.length < 2) return String(u.name || '').trim().toUpperCase();
            return (parts[1].charAt(0) + '.' + parts[0]).toUpperCase();
        },
        isAdmin: function (u) { return u && u.role === 'admin'; },
        isMainAdmin: function (u) { return u && u.role === 'admin' && !u.organization_id; },
        /** User::appraisers(): active admins and appraisers of the workspace, by name. */
        appraisers: function () {
            var org = FV.Tenant.id();
            return FV.sortBy(DB.where('users', function (u) {
                return u.is_active && (u.role === 'admin' || u.role === 'appraiser') && (u.organization_id || null) === org;
            }), 'name');
        },
        appraiserOptions: function () { return FV.User.appraisers().map(function (u) { return [u.id, u.name]; }); }
    };

    /* ------------------------------------------------------------------ */
    /* Clients                                                             */
    /* ------------------------------------------------------------------ */

    FV.Client = {
        ORGANIZATIONS: ['Xususiy tashkilot', 'Davlat tashkiloti', 'Bank', 'Xorijiy tashkilot', 'Boshqa'],
        MANAGEMENT: ['MChJ', 'AJ', 'XK', 'QK', 'OK', 'DUK', 'Davlat muassasasi', "Fermer xo'jaligi", "Dehqon xo'jaligi", 'YaTT', 'Boshqa'],
        isLegal: function (c) { return c && c.type === 'legal'; },
        title: function (c) {
            if (!c) return '';
            if (c.type === 'legal') return String(c.company_name || '');
            return [c.last_name, c.first_name, c.middle_name].filter(function (x) { return FV.filled(x); }).join(' ').trim();
        },
        shortName: function (c) {
            if (c.type === 'legal') return String(c.company_name || '');
            var initials = [c.first_name, c.middle_name].filter(function (x) { return FV.filled(x); }).map(function (p) { return Array.from(p)[0] + '.'; }).join(' ');
            return ((c.last_name || '') + ' ' + initials).trim();
        },
        document: function (c) {
            if (c.type === 'legal') return c.inn ? FV.__('TIN') + ' ' + c.inn : null;
            var p = ((c.passport_series || '') + ' ' + (c.passport_number || '')).trim();
            return p !== '' ? p : null;
        },
        directorParts: function (c) {
            var parts = String(c.director || '').trim().split(/\s+/).filter(Boolean);
            if (parts.length > 3) parts = [parts[0], parts[1], parts.slice(2).join(' ')];
            return [parts[0] || null, parts[1] || null, parts[2] || null];
        },
        birthDateFromPinfl: function (pinfl) {
            var m = /^([1-6])(\d{2})(\d{2})(\d{2})\d{7}$/.exec(String(pinfl || ''));
            if (!m) return null;
            var century = { 1: 1800, 2: 1800, 3: 1900, 4: 1900, 5: 2000, 6: 2000 }[+m[1]];
            var year = century + (+m[4]), month = +m[3], day = +m[2];
            var d = new Date(year, month - 1, day);
            if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day || year > FV.date.clock().getFullYear()) return null;
            return year + '-' + String(month).padStart(2, '0') + '-' + String(day).padStart(2, '0');
        },
        /** Client::scopeSearch */
        matches: function (c, term) {
            term = String(term || '').trim();
            if (term === '') return true;
            var t = term.toLowerCase();
            var fields = ['last_name', 'first_name', 'middle_name', 'company_name', 'pinfl', 'inn', 'phone', 'passport_number'];
            for (var i = 0; i < fields.length; i++) if (String(c[fields[i]] || '').toLowerCase().indexOf(t) >= 0) return true;
            var digits = term.replace(/\D/g, '');
            if (digits.length >= 5 && !/[A-Za-z]/.test(term) && String(c.phone || '').replace(/[\s()\-+]/g, '').indexOf(digits) >= 0) return true;
            var m = /^([A-Za-z]{2})\s*(\d{3,})$/.exec(term);
            if (m && String(c.passport_series || '') === m[1].toUpperCase() && String(c.passport_number || '').indexOf(m[2]) === 0) return true;
            return false;
        },
        objectsCount: function (c) { return DB.table('client_object').filter(function (p) { return p.client_id === c.id; }).length; },
        visible: function () { var org = FV.Tenant.id(); return DB.where('clients', function (c) { return (c.organization_id || null) === org; }); }
    };

    /* ------------------------------------------------------------------ */
    /* Valuation objects                                                   */
    /* ------------------------------------------------------------------ */

    function vehicleTitle(r) {
        var name = ((r.brand || '') + ' ' + (r.model || '')).trim() || (FV.__('Vehicle') + (r.id ? ' № ' + r.id : ''));
        return name + (r.year_made ? ' (' + r.year_made + ')' : '');
    }

    /** What every kind of object needs: its table, morph alias, slug and title. */
    FV.Objects = {
        real_estate: { table: 'real_estates', slug: 'real-estates', searchable: ['name', 'cadastral_number'], title: function (r) { return String(r.name || ''); },
            typeLabel: function (r) { return r && r.kind ? FV.Enum.RealEstateKind.label(r.kind) : FV.__('Real estate'); } },
        asset: { table: 'assets', slug: 'assets', searchable: ['name', 'inventory_number', 'serial_number', 'manufacturer', 'model'], title: function (r) { return String(r.name || ''); },
            typeLabel: function () { return FV.__('Movable property'); } },
        vehicle: { table: 'vehicles', slug: 'vehicles', searchable: ['brand', 'model', 'vin', 'plate_number', 'engine_number', 'tech_passport'], title: vehicleTitle,
            typeLabel: function () { return FV.__('Vehicle'); } },
        other_asset: { table: 'other_assets', slug: 'other-assets', searchable: ['name', 'description'], title: function (r) { return String(r.name || ''); },
            typeLabel: function () { return FV.__('Other property'); } },
        damage_case: { table: 'damage_cases', slug: 'damage-cases', searchable: ['vehicle_name', 'plate_number', 'vin', 'incident_place'],
            title: function (r) { return ((r.vehicle_name || '') + (r.plate_number ? ' · ' + r.plate_number : '')).trim(); },
            typeLabel: function () { return FV.__('Damage assessment'); } }
    };
    FV.OBJECT_TABLES = ['real_estates', 'assets', 'vehicles', 'other_assets', 'damage_cases'];

    /** Title of any row (activityLabel). */
    FV.titleOf = function (t, row) {
        if (!row) return '';
        var alias = MORPH[t];
        if (FV.Objects[alias]) return FV.Objects[alias].title(row);
        if (t === 'clients') return FV.Client.title(row);
        if (t === 'car_models') return ((row.brand || '') + ' ' + (row.model || '')).trim();
        if (t === 'repair_norms') return row.part_name + ' — ' + (row.operation ? FV.Enum.RepairOperation.label(row.operation) : '');
        return String(row.title || row.name || ('#' + row.id));
    };

    FV.Obj = {
        alias: function (t) { return MORPH[t]; },
        /** The persons of an object with their roles, in the order they were attached. */
        clients: function (t, row) {
            var alias = MORPH[t];
            return DB.table('client_object').filter(function (p) { return p.object_type === alias && p.object_id === row.id; })
                .sort(function (a, b) { return a.id - b.id; })
                .map(function (p) { var c = DB.find('clients', p.client_id, true); return c ? { client: c, role: p.role, pivot: p } : null; })
                .filter(Boolean);
        },
        owner: function (t, row) {
            var list = FV.Obj.clients(t, row);
            return (list.filter(function (x) { return x.role === 'owner'; })[0] || list[0] || {}).client || null;
        },
        withRole: function (t, row, role) { var x = FV.Obj.clients(t, row).filter(function (p) { return p.role === role; })[0]; return x ? x.client : null; },
        syncPersons: function (t, row, persons) {
            var alias = MORPH[t], now = FV.date.now();
            DB.data.tables.client_object = DB.table('client_object').filter(function (p) { return !(p.object_type === alias && p.object_id === row.id); });
            (persons || []).forEach(function (p) {
                if (!p || !p.client_id) return;
                var role = FV.Enum.PersonRole.has(p.role) ? p.role : 'owner';
                DB.table('client_object').push({ id: DB.nextId('client_object'), client_id: Number(p.client_id), object_type: alias, object_id: row.id, role: role, created_at: now, updated_at: now });
            });
            DB.save();
        },
        steps: function (t, row) {
            var alias = MORPH[t];
            return DB.table('valuation_steps').filter(function (s) { return s.stepable_type === alias && s.stepable_id === row.id; }).sort(function (a, b) { return a.id - b.id; });
        },
        currentStep: function (t, row, action) {
            var steps = FV.Obj.steps(t, row);
            var reset = 0;
            steps.forEach(function (s) { if (['returned', 'reopened', 'cancelled'].indexOf(s.action) >= 0) reset = Math.max(reset, s.id); });
            var min = action === 'accepted' ? 0 : reset;
            var found = steps.filter(function (s) { return s.action === action && s.id > min; });
            return found.length ? found[found.length - 1] : null;
        },
        timeSpent: function (t, row, parts) {
            var approved = FV.Obj.currentStep(t, row, 'approved');
            var end = (approved && approved.created_at) || row.completed_at || FV.date.now();
            return row.created_at ? FV.date.diffForHumans(row.created_at, end, parts || 2) : '—';
        },
        attachments: function (t, row) {
            var alias = MORPH[t];
            return DB.table('attachments').filter(function (a) { return a.attachable_type === alias && a.attachable_id === row.id; }).sort(function (a, b) { return b.id - a.id; });
        },
        analogs: function (t, row) {
            var alias = MORPH[t];
            return DB.table('analogs').filter(function (a) { return a.object_type === alias && a.object_id === row.id; }).sort(function (a, b) { return a.id - b.id; });
        },
        approachList: function (row) {
            return (Array.isArray(row.approaches) ? row.approaches : []).filter(function (a) { return FV.Enum.ValuationApproach.has(a); });
        },
        locationLine: function (row) {
            return [FV.Region.name(row.region_id), FV.District.name(row.district_id), row.address].filter(function (x) { return FV.filled(x); }).join(', ');
        },
        purposeLabel: function (row) { return row.purpose ? FV.Enum.ValuationPurpose.label(row.purpose) : null; },
        /** The objects of the workspace (BelongsToOrganization). */
        visible: function (t) { var org = FV.Tenant.id(); return DB.where(t, function (r) { return (r.organization_id || null) === org; }); },
        find: function (t, id) { var r = DB.find(t, id); return r && FV.Tenant.owns(r) ? r : null; }
    };

    /** VerifyCode::generate */
    FV.verifyCode = function () {
        var A = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
        function chunk() { var s = ''; for (var i = 0; i < 4; i++) s += A.charAt(Math.floor(Math.random() * A.length)); return s; }
        var code;
        do { code = 'FV-' + chunk() + '-' + chunk(); } while (FV.OBJECT_TABLES.some(function (t) { return DB.table(t).some(function (r) { return r.verify_code === code; }); }));
        return code;
    };

    /** DocumentNumber */
    FV.DocumentNumber = {
        FORMATS: { contract: 'contract_number_format', report: 'report_number_format' },
        valid: function (format) { return (String(format).match(/\{n(nnn)?\}/g) || []).length === 1; },
        format: function (kind) {
            var f = String(FV.Setting.get(this.FORMATS[kind]) || '').trim();
            return this.valid(f) ? f : FV.COMPANY_DEFAULTS[this.FORMATS[kind]];
        },
        render: function (format, n, date) {
            date = FV.date.parse(date || FV.date.clock());
            return format.replace('{nnnn}', String(n).padStart(4, '0')).replace('{n}', String(n))
                .replace('{yyyy}', String(date.getFullYear())).replace('{yy}', String(date.getFullYear()).slice(2));
        },
        next: function (kind, date) {
            date = FV.date.parse(date || FV.date.clock());
            var format = this.format(kind), column = kind === 'contract' ? 'contract_number' : 'report_number';
            var quoted = format.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&');
            var re = new RegExp('^' + quoted.replace('\\{nnnn\\}', '(\\d+)').replace('\\{n\\}', '(\\d+)')
                .replace('\\{yyyy\\}', String(date.getFullYear())).replace('\\{yy\\}', String(date.getFullYear()).slice(2)) + '$');
            var max = 0;
            FV.OBJECT_TABLES.forEach(function (t) {
                DB.table(t).forEach(function (r) { var m = re.exec(String(r[column] || '').trim()); if (m) max = Math.max(max, parseInt(m[1], 10)); });
            });
            return this.render(format, max + 1, date);
        }
    };

    /* ------------------------------------------------------------------ */
    /* Audit log (App\Models\Activity)                                     */
    /* ------------------------------------------------------------------ */

    var EVENTS = {
        login: 'auth', logout: 'auth', login_failed: 'auth', login_locked: 'auth', session_ended: 'auth', password_changed: 'auth',
        created: 'data', updated: 'data', deleted: 'data', imported: 'data', uploaded: 'data', file_deleted: 'data', file_changed: 'data',
        settings: 'data', analogs: 'data', documents_read: 'data', passport_read: 'data', license: 'system', license_issued: 'system',
        workflow: 'data', viewed: 'access', exported: 'access', downloaded: 'access', printed: 'access', verified: 'access', system: 'system', pruned: 'system'
    };

    function canonical(v) {
        if (v === null || typeof v !== 'object') return v;
        if (Array.isArray(v)) return v.map(canonical);
        var out = {};
        Object.keys(v).sort().forEach(function (k) { out[k] = canonical(v[k]); });
        return out;
    }

    FV.Activity = {
        EVENTS: EVENTS,
        CATEGORIES: ['auth', 'data', 'access', 'system'],
        hashOf: function (a) {
            var fields = {};
            ['created_at', 'user_id', 'user_email', 'event', 'category', 'subject_type', 'subject_id', 'subject_label', 'ip_address', 'user_agent', 'url'].forEach(function (k) {
                var v = a[k];
                fields[k] = v === null || v === undefined || v === '' ? null : String(v);
            });
            fields.changes = canonical(a.changes === undefined ? null : a.changes);
            return FV.sha256((a.prev_hash || '') + '|' + JSON.stringify(fields));
        },
        /** Activity::record(event, subject, changes, label, user, email) — subject as (table, row). */
        record: function (event, table, row, changes, label, user, email) {
            user = user === undefined ? (FV.Auth ? FV.Auth.user() : null) : user;
            var list = DB.table('activities');
            var prev = list.length ? list[list.length - 1].hash : null;
            var a = {
                created_at: FV.date.now(),
                user_id: user ? user.id : null,
                user_email: email || (user ? user.email : null),
                event: event,
                category: EVENTS[event] || 'data',
                subject_type: table && row ? (MORPH[table] || table) : null,
                subject_id: row ? row.id : null,
                subject_label: String(label !== undefined && label !== null ? label : (row ? FV.titleOf(table, row) : '')).slice(0, 250),
                changes: changes || null,
                ip_address: '127.0.0.1',
                user_agent: navigator.userAgent.slice(0, 255),
                // $request->method().' '.$request->getRequestUri()
                url: (FV.requestLine || (FV.request ? 'GET ' + FV.request.full.replace(/^#/, '') : '')).slice(0, 500),
                organization_id: FV.Tenant.id() || (user ? user.organization_id || null : null),
                prev_hash: prev
            };
            a.hash = FV.Activity.hashOf(a);
            a.id = DB.nextId('activities');
            list.push(a);
            DB.save();
            return a;
        },
        /** Activity::recordView — once in 30 minutes per person and record (Cache::add, kept with the data). */
        recordView: function (table, row) {
            var u = FV.Auth.user(), key = 'audit:view:' + (u ? u.id : '') + ':' + (MORPH[table] || table) + ':' + row.id;
            var cache = DB.data.cache = DB.data.cache || {}, now = Date.now();
            if (cache[key] && now - cache[key] < 30 * 60000) return;
            Object.keys(cache).forEach(function (k) { if (k.indexOf('audit:view:') === 0 && now - cache[k] >= 30 * 60000) delete cache[k]; });
            cache[key] = now;
            FV.Activity.record('viewed', table, row);
        },
        eventLabel: function (e) {
            var L = {
                created: 'Created', updated: 'Updated', deleted: 'Deleted', login: 'Signed in', logout: 'Signed out', login_failed: 'Failed sign-in',
                login_locked: 'Sign-in blocked', session_ended: 'Session ended', password_changed: 'Password changed', imported: 'Imported',
                uploaded: 'Files uploaded', file_deleted: 'File deleted', file_changed: 'File changed', settings: 'Settings changed', analogs: 'Analogues',
                documents_read: 'Documents read', passport_read: 'Passport read for a new client', license: 'Licence key entered',
                license_issued: 'Licence key issued', workflow: 'Approval', viewed: 'Viewed', exported: 'Exported', downloaded: 'File opened',
                printed: 'Printed', verified: 'Report checked', system: 'System', pruned: 'Old records removed'
            };
            return L[e] ? FV.__(L[e]) : e;
        },
        categoryLabel: function (c) {
            return { auth: FV.__('Sign-in and sign-out'), data: FV.__('Data entered'), access: FV.__('Data taken out'), system: FV.__('System') }[c] || c;
        },
        actorLabel: function (a) {
            var u = a.user_id ? DB.find('users', a.user_id) : null;
            if (u) return u.name;
            if (a.user_email) return a.user_email;
            if (a.category === 'system') return FV.__('System');
            if (a.url && a.url !== 'console' && String(a.url).indexOf(' /admin') < 0) return FV.__('Website visitor');
            return FV.__('System');
        },
        subjectText: function (a) { return a.subject_type === null ? FV.__(a.subject_label || '') : String(a.subject_label || ''); },
        deviceLabel: function (a) {
            var ua = String(a.user_agent || '');
            if (!ua) return null;
            var browser = ua.indexOf('Edg/') >= 0 ? 'Edge' : (ua.indexOf('OPR/') >= 0 || ua.indexOf('Opera') >= 0) ? 'Opera' : ua.indexOf('YaBrowser') >= 0 ? 'Yandex'
                : ua.indexOf('Chrome/') >= 0 ? 'Chrome' : ua.indexOf('Firefox/') >= 0 ? 'Firefox' : ua.indexOf('Safari/') >= 0 ? 'Safari' : null;
            var os = ua.indexOf('Android') >= 0 ? 'Android' : (ua.indexOf('iPhone') >= 0 || ua.indexOf('iPad') >= 0) ? 'iOS' : ua.indexOf('Windows') >= 0 ? 'Windows'
                : ua.indexOf('Mac OS') >= 0 ? 'macOS' : ua.indexOf('Linux') >= 0 ? 'Linux' : null;
            return [browser, os].filter(Boolean).join(' · ') || ua.slice(0, 40);
        },
        /** The records of an object (latest first), as $item->activities. */
        of: function (table, row) {
            var alias = MORPH[table] || table;
            return DB.table('activities').filter(function (a) { return a.subject_type === alias && a.subject_id === row.id; }).sort(function (a, b) { return b.id - a.id; });
        }
    };

    /* ------------------------------------------------------------------ */
    /* Currency rates (CurrencyService)                                    */
    /* ------------------------------------------------------------------ */

    FV.CODES = ['USD', 'EUR', 'RUB', 'GBP', 'CNY', 'KZT'];

    FV.Currency = {
        /** The rates of the latest date, in the order of the codes. */
        latest: function () {
            var rows = DB.table('currency_rates');
            if (!rows.length) return [];
            var date = rows.reduce(function (m, r) { return String(r.rate_date) > m ? String(r.rate_date) : m; }, '');
            var day = date.slice(0, 10);
            var list = rows.filter(function (r) { return String(r.rate_date).slice(0, 10) === day; });
            return FV.CODES.map(function (c) { return list.filter(function (r) { return r.code === c; })[0]; }).filter(Boolean);
        },
        get: function (code) { return FV.Currency.latest().filter(function (r) { return r.code === code; })[0] || null; },
        /** The rate on a date: that day, or the latest before it, or the earliest known. */
        rateOn: function (code, date) {
            var day = FV.Currency.day(date);
            var rows = DB.table('currency_rates').filter(function (r) { return r.code === code; }).sort(function (a, b) { return String(a.rate_date) < String(b.rate_date) ? -1 : 1; });
            var best = null;
            rows.forEach(function (r) { if (String(r.rate_date).slice(0, 10) <= day) best = r; });
            if (!best && rows.length) best = rows[0];
            return best ? FV.round(Number(best.rate) / Math.max(1, Number(best.nominal) || 1), 4) : null;
        },
        /** The day of a rate: a future date means today. */
        day: function (date) {
            var day = FV.date.day(date || FV.date.clock()), today = FV.date.today();
            return day > today ? today : day;
        },
        tried: {},
        /**
         * Downloads the archive rates of a past day when that day is not stored
         * yet (CurrencyService::rateOn does it before reading the rate).
         */
        ensure: function (dates, wait) {
            var done = FV.Currency.download(dates);
            return wait ? Promise.race([done, new Promise(function (r) { setTimeout(r, wait); })]) : done;
        },
        download: function (dates) {
            var days = (Array.isArray(dates) ? dates : [dates]).map(FV.Currency.day).filter(function (d, i, l) { return l.indexOf(d) === i; });
            return Promise.all(days.map(function (day) {
                var stored = DB.table('currency_rates').some(function (r) { return r.code === 'USD' && String(r.rate_date).slice(0, 10) === day; });
                if (stored || FV.Currency.tried[day]) return 0;
                FV.Currency.tried[day] = true;
                return fetch('https://cbu.uz/uz/arkhiv-kursov-valyut/json/all/' + day + '/', { cache: 'no-store' })
                    .then(function (r) { return r.json(); }).then(FV.Currency.store).catch(function () { return 0; });
            }));
        },
        store: function (list) {
            var now = FV.date.now(), changed = 0;
            (list || []).forEach(function (x) {
                if (FV.CODES.indexOf(x.Ccy) < 0) return;
                var m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(x.Date);
                var date = m ? m[3] + '-' + m[2] + '-' + m[1] + ' 00:00:00' : FV.date.today() + ' 00:00:00';
                var rows = DB.table('currency_rates');
                var row = rows.filter(function (r) { return r.code === x.Ccy && String(r.rate_date).slice(0, 10) === date.slice(0, 10); })[0];
                var data = { code: x.Ccy, nominal: Number(x.Nominal) || 1, rate: Number(x.Rate), diff: Number(x.Diff) || 0, rate_date: date, updated_at: now };
                if (row) Object.assign(row, data); else rows.push(Object.assign({ id: DB.nextId('currency_rates'), created_at: now }, data));
                changed++;
            });
            DB.save();
            return changed;
        },
        toUsd: function (sum) {
            if (sum === null || sum === undefined || sum === '') return null;
            var r = FV.Currency.get('USD');
            return r && Number(r.rate) > 0 ? Math.round(Number(sum) / Number(r.rate)) : null;
        },
        /** Downloads today's rates from cbu.uz (the server did it every 3 hours). */
        refresh: function () {
            return fetch('https://cbu.uz/uz/arkhiv-kursov-valyut/json/', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (list) {
                var changed = FV.Currency.store(list);
                try { localStorage.setItem('fairvalue-rates-checked', String(Date.now())); } catch (e) { /* */ }
                return changed;
            });
        },
        /** Like the scheduler: at most every 180 minutes. */
        refreshIfOld: function () {
            var last = 0;
            try { last = Number(localStorage.getItem('fairvalue-rates-checked')) || 0; } catch (e) { /* */ }
            if (Date.now() - last < 180 * 60000) return Promise.resolve(0);
            return FV.Currency.refresh().catch(function () { return 0; });
        }
    };

    /* ------------------------------------------------------------------ */
    /* Uploaded files (IndexedDB)                                          */
    /* ------------------------------------------------------------------ */

    var idb = null;
    function openFiles() {
        if (idb) return idb;
        idb = new Promise(function (resolve, reject) {
            if (!window.indexedDB) { reject(new Error('IndexedDB')); return; }
            var req = indexedDB.open('fairvalue-files', 1);
            req.onupgradeneeded = function () { req.result.createObjectStore('files'); };
            req.onsuccess = function () { resolve(req.result); };
            req.onerror = function () { reject(req.error); };
        });
        return idb;
    }
    FV.Files = {
        put: function (key, blob) {
            return openFiles().then(function (db) {
                return new Promise(function (res, rej) { var tx = db.transaction('files', 'readwrite'); tx.objectStore('files').put(blob, key); tx.oncomplete = function () { res(); }; tx.onerror = function () { rej(tx.error); }; });
            });
        },
        get: function (key) {
            return openFiles().then(function (db) {
                return new Promise(function (res, rej) { var r = db.transaction('files').objectStore('files').get(key); r.onsuccess = function () { res(r.result || null); }; r.onerror = function () { rej(r.error); }; });
            });
        },
        remove: function (key) {
            return openFiles().then(function (db) {
                return new Promise(function (res) { var tx = db.transaction('files', 'readwrite'); tx.objectStore('files').delete(key); tx.oncomplete = function () { res(); }; tx.onerror = function () { res(); }; });
            });
        },
        urls: {},
        /** An object URL of a stored file (kept for the page). */
        url: function (key) {
            if (FV.Files.urls[key]) return Promise.resolve(FV.Files.urls[key]);
            return FV.Files.get(key).then(function (blob) { if (!blob) return null; FV.Files.urls[key] = URL.createObjectURL(blob); return FV.Files.urls[key]; });
        }
    };
})();
