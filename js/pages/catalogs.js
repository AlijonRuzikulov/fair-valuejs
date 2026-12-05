/*
 * Price lists and norms of the damage module ("Етказилган зарар"): CatalogController and its four
 * children (car models, spare parts, small parts, repair norms) — a list with search, a simple form,
 * CSV import / export and a JSON lookup used by the damage calculator.
 */
(function () {
    'use strict';

    var FV = window.FV, X = FV.X, e = FV.e, F = FV.Format, DB = FV.DB;
    function t(k, r) { return FV.t(k, r); }
    function __(k, r) { return FV.__(k, r); }

    /** AssetController::units() */
    function units() { return [['pcs', __('pcs')], ['set', __('set')], ['kg', __('kg')], ['t', __('t')], ['m', __('m')], ['m2', __('m²')], ['l', __('l')]]; }
    function unitLabel(u) { var hit = units().filter(function (p) { return p[0] === u; })[0]; return hit ? hit[1] : u; }
    function unitKeys() { return units().map(function (p) { return p[0]; }); }

    /** A decimal:2 cast as the model gives it: "1850000.00". */
    function decimal(v) { return v === null || v === undefined || v === '' ? null : Number(v).toFixed(2); }

    function carModels() { return FV.sqlSort(DB.all('car_models'), ['brand', 'model']); }
    function carTitle(m) { return m ? FV.titleOf('car_models', m) : null; }
    function carOf(item) { return item.car_model_id ? DB.find('car_models', item.car_model_id) : null; }
    function carModelOptions() { return carModels().map(function (m) { return [m.id, carTitle(m)]; }); }

    /** Finds a car model by "Brand Model" text from a CSV file. */
    function carModelId(title) {
        title = String(title === null || title === undefined ? '' : title).trim();
        if (title === '') return null;
        var low = title.toLowerCase();
        var hit = DB.all('car_models').filter(function (m) { return carTitle(m).toLowerCase() === low; })[0];
        if (!hit) throw new Invalid('Unknown car model ' + title);
        return hit.id;
    }

    function Invalid(message) { this.message = message; }

    /* ------------------------------------------------------------------ */
    /* The four lists                                                      */
    /* ------------------------------------------------------------------ */

    var MODULES = {};

    MODULES['car-models'] = {
        slug: 'car-models', table: 'car_models', nav: 'damage.models', icon: 'car-front',
        title: function () { return FV.Theme.classic() ? __('Car models') : __('List of cars'); },
        singular: function () { return __('Car model'); },
        description: function () { return __('Car models with their own standard hour rate. Spare part prices and repair norms can be tied to a model.'); },
        decimals: ['labor_rate'],
        fields: function () {
            return [
                ['brand', __('Brand'), 'text', null, 4, true],
                ['model', __('Model'), 'text', null, 4, true],
                ['years', __('Years of production'), 'text', null, 4],
                ['category', __('Class'), 'text', null, 4],
                ['body_type', __('Body type'), 'text', null, 4],
                ['labor_rate', __('Standard hour rate'), 'money', null, 4],
                ['notes', __('Notes'), 'textarea', null, 12]
            ];
        },
        columns: function () {
            return [
                [__('Car model'), function (m) { return carTitle(m); }],
                [__('Class'), function (m) { return m.category === null || m.category === undefined ? '—' : m.category; }],
                [__('Body type'), function (m) { return m.body_type === null || m.body_type === undefined ? '—' : m.body_type; }],
                [__('Years of production'), function (m) { return m.years === null || m.years === undefined ? '—' : m.years; }],
                // decimal:2 gives "0.00", which PHP counts as true.
                [__('Standard hour rate'), function (m) { return m.labor_rate !== null && m.labor_rate !== undefined ? F.money(m.labor_rate) : '—'; }],
                [__('Spare parts'), function (m) { return DB.all('spare_parts').filter(function (p) { return p.car_model_id === m.id; }).length; }]
            ];
        },
        rules: function () {
            return {
                brand: ['required', 'string', 'max:255'],
                model: ['required', 'string', 'max:255'],
                years: ['nullable', 'string', 'max:40'],
                category: ['nullable', 'string', 'max:40'],
                body_type: ['nullable', 'string', 'max:40'],
                labor_rate: ['nullable', 'numeric', 'min:0', 'max:999999999'],
                notes: ['nullable', 'string', 'max:2000']
            };
        },
        searchable: ['brand', 'model', 'category'],
        order: ['brand', 'model'],
        csvColumns: function () {
            return [
                [__('Brand'), function (m) { return m.brand; }],
                [__('Model'), function (m) { return m.model; }],
                [__('Class'), function (m) { return m.category; }],
                [__('Body type'), function (m) { return m.body_type; }],
                [__('Years of production'), function (m) { return m.years; }],
                [__('Standard hour rate'), function (m) { return decimal(m.labor_rate); }]
            ];
        },
        importRow: function (mod, row) {
            var brand = cell(row, 0), model = cell(row, 1);
            if (brand === '' || model === '') throw new Invalid('Brand and model are required');
            var values = {
                category: cell(row, 2) || null,
                body_type: cell(row, 3) || null,
                years: cell(row, 4) || null,
                labor_rate: FV.NumberInput.float(row[5] === undefined ? null : row[5])
            };
            checkRow(mod, Object.assign({ brand: brand, model: model }, values));
            updateOrCreate('car_models', { brand: brand, model: model }, values);
        },
        lookupItem: function (m) { return { id: m.id, name: carTitle(m), rate: Number(decimal(m.labor_rate) || 0) }; }
    };

    MODULES['spare-parts'] = {
        slug: 'spare-parts', table: 'spare_parts', nav: 'damage.parts', icon: 'package', hasCarModel: true,
        title: function () { return __('Car spare parts'); },
        singular: function () { return __('Spare part'); },
        description: function () { return __('Spare part prices used in damage calculations. Parts without a model apply to all cars.'); },
        decimals: ['price'],
        fields: function () {
            return [
                ['name', __('Name'), 'text', null, 6, true],
                ['part_number', __('Part number'), 'text', null, 3],
                ['car_model_id', __('Car model'), 'select', carModelOptions(), 3],
                ['price', __('Price'), 'money', null, 3, true],
                ['unit', __('Unit'), 'select', units(), 3, true],
                ['price_date', __('Price date'), 'date', null, 3],
                ['notes', __('Notes'), 'textarea', null, 12]
            ];
        },
        columns: function () {
            return [
                [__('Name'), function (p) { return p.name; }],
                [__('Part number'), function (p) { return p.part_number === null || p.part_number === undefined ? '—' : p.part_number; }],
                [__('Car model'), function (p) { return carTitle(carOf(p)) || __('All models'); }],
                [__('Price'), function (p) { return F.money(decimal(p.price)); }],
                [__('Price date'), function (p) { return p.price_date ? F.date(p.price_date) : '—'; }]
            ];
        },
        rules: function () {
            return {
                name: ['required', 'string', 'max:255'],
                part_number: ['nullable', 'string', 'max:60'],
                car_model_id: ['nullable', 'integer', 'exists:car_models,id'],
                price: ['required', 'numeric', 'min:0', 'max:9999999999'],
                unit: ['required', 'in:' + unitKeys().join(',')],
                price_date: ['nullable', 'date'],
                notes: ['nullable', 'string', 'max:2000']
            };
        },
        searchable: ['name', 'part_number'],
        order: ['name'],
        csvColumns: function () {
            return [
                [__('Name'), function (p) { return p.name; }],
                [__('Part number'), function (p) { return p.part_number; }],
                [__('Unit'), function (p) { return p.unit; }],
                [__('Price'), function (p) { return decimal(p.price); }],
                [__('Car model'), function (p) { return carTitle(carOf(p)); }]
            ];
        },
        importRow: function (mod, row) {
            var name = cell(row, 0);
            var price = FV.NumberInput.float(row[3] === undefined ? null : row[3]);
            if (name === '' || price === null) throw new Invalid('Name and price are required');
            var carModel = carModelId(row[4]);
            var partNumber = cell(row, 1) || null;
            var values = {
                name: name,
                unit: unitKeys().indexOf(cell(row, 2)) >= 0 ? row[2] : 'pcs',
                price: price,
                price_date: FV.date.today()
            };
            checkRow(mod, Object.assign({ part_number: partNumber }, values));
            updateOrCreate('spare_parts', partNumber ? { part_number: partNumber, car_model_id: carModel } : { name: name, car_model_id: carModel }, values);
        },
        lookupItem: function (p) {
            return {
                kind: 'part',
                name: p.name,
                sub: [p.part_number, carTitle(carOf(p)) || __('All models')].filter(FV.filled).join(' · '),
                price: Number(decimal(p.price))
            };
        }
    };

    MODULES['small-parts'] = {
        slug: 'small-parts', table: 'small_parts', nav: 'damage.small', icon: 'hash',
        title: function () { return __('Small spare parts'); },
        singular: function () { return __('Small part'); },
        description: function () { return __('Clips, bolts, seals and other consumables needed for repair.'); },
        decimals: ['price'],
        fields: function () {
            return [
                ['name', __('Name'), 'text', null, 6, true],
                ['price', __('Price'), 'money', null, 2, true],
                ['unit', __('Unit'), 'select', units(), 2, true],
                ['price_date', __('Price date'), 'date', null, 2],
                ['notes', __('Notes'), 'textarea', null, 12]
            ];
        },
        /** "Kichik ehtiyot qismlar qo'shish" of the portal: the name, the price and the unit. */
        portalFields: function () {
            return [
                ['name', __('Name of the small spare part'), 'text', null, 12, true],
                ['price', __('Price'), 'money', null, 12, true],
                ['unit', __('Unit'), 'select', units(), 12, true]
            ];
        },
        columns: function () {
            return [
                [__('Name'), function (p) { return p.name; }],
                [__('Unit'), function (p) { return unitLabel(p.unit); }],
                [__('Price'), function (p) { return F.money(decimal(p.price)); }],
                [__('Price date'), function (p) { return p.price_date ? F.date(p.price_date) : '—'; }]
            ];
        },
        rules: function () {
            return {
                name: ['required', 'string', 'max:255'],
                price: ['required', 'numeric', 'min:0', 'max:9999999999'],
                unit: ['required', 'in:' + unitKeys().join(',')],
                price_date: ['nullable', 'date'],
                notes: ['nullable', 'string', 'max:2000']
            };
        },
        searchable: ['name'],
        order: ['name'],
        csvColumns: function () {
            return [
                [__('Name'), function (p) { return p.name; }],
                [__('Unit'), function (p) { return p.unit; }],
                [__('Price'), function (p) { return decimal(p.price); }]
            ];
        },
        importRow: function (mod, row) {
            var name = cell(row, 0);
            var price = FV.NumberInput.float(row[2] === undefined ? null : row[2]);
            if (name === '' || price === null) throw new Invalid('Name and price are required');
            var values = {
                unit: unitKeys().indexOf(cell(row, 1)) >= 0 ? row[1] : 'pcs',
                price: price,
                price_date: FV.date.today()
            };
            checkRow(mod, Object.assign({ name: name }, values));
            updateOrCreate('small_parts', { name: name }, values);
        },
        lookupItem: function (p) { return { kind: 'small_part', name: p.name, sub: unitLabel(p.unit), price: Number(decimal(p.price)) }; }
    };

    MODULES['repair-norms'] = {
        slug: 'repair-norms', table: 'repair_norms', nav: 'damage.norms', icon: 'timer', hasCarModel: true, operations: true,
        title: function () { return __('Repair time norms'); },
        singular: function () { return __('Repair norm'); },
        description: function () { return __('Standard hours for repair operations of vehicle parts. The cost of work = norm hours × standard hour rate.'); },
        decimals: ['hours'],
        fields: function () {
            return [
                ['part_name', __('Part / unit'), 'text', null, 6, true],
                ['operation', __('Operation'), 'select', FV.Enum.RepairOperation.options(), 3, true],
                ['hours', __('Norm hours'), 'number', null, 3, true],
                ['car_model_id', __('Car model'), 'select', carModelOptions(), 6],
                ['notes', __('Notes'), 'textarea', null, 12]
            ];
        },
        columns: function () {
            return [
                [__('Part / unit'), function (n) { return n.part_name; }],
                [__('Operation'), function (n) { return n.operation ? FV.Enum.RepairOperation.label(n.operation) : ''; }],
                [__('Norm hours'), function (n) { return F.number(n.hours, 2); }],
                [__('Car model'), function (n) { return carTitle(carOf(n)) || __('All models'); }]
            ];
        },
        rules: function () {
            return {
                part_name: ['required', 'string', 'max:255'],
                operation: ['required', 'in:' + FV.Enum.RepairOperation.cases.join(',')],
                hours: ['required', 'numeric', 'min:0', 'max:999'],
                car_model_id: ['nullable', 'integer', 'exists:car_models,id'],
                notes: ['nullable', 'string', 'max:2000']
            };
        },
        searchable: ['part_name'],
        order: ['part_name', 'operation'],
        csvColumns: function () {
            return [
                [__('Part / unit'), function (n) { return n.part_name; }],
                [__('Operation'), function (n) { return n.operation; }],
                [__('Norm hours'), function (n) { return decimal(n.hours); }],
                [__('Car model'), function (n) { return carTitle(carOf(n)); }]
            ];
        },
        importRow: function (mod, row) {
            var name = cell(row, 0);
            var hours = FV.NumberInput.float(row[2] === undefined ? null : row[2]);
            var given = cell(row, 1), Op = FV.Enum.RepairOperation;
            var operation = Op.has(given) ? given : Op.cases.filter(function (c) { return Op.label(c).toLowerCase() === given.toLowerCase(); })[0];
            if (name === '' || hours === null || !operation) throw new Invalid('Part, operation and hours are required');
            checkRow(mod, { part_name: name, operation: operation, hours: hours });
            updateOrCreate('repair_norms', { part_name: name, operation: operation, car_model_id: carModelId(row[3]) }, { hours: hours });
        },
        lookupItem: function (n) {
            return {
                kind: 'labor',
                name: n.part_name,
                sub: (n.operation ? FV.Enum.RepairOperation.label(n.operation) : '') + ' · ' + F.number(n.hours, 2) + ' ' + __('h') + ' · ' + (carTitle(carOf(n)) || __('All models')),
                operation: n.operation || null,
                hours: Number(decimal(n.hours))
            };
        }
    };

    Object.keys(MODULES).forEach(function (slug) {
        var mod = MODULES[slug];
        mod.routeName = function (action) { return 'admin.' + mod.slug + '.' + action; };
        if (!mod.portalFields) mod.portalFields = function () { return mod.fields().filter(function (f) { return f[0] !== 'notes'; }); };
        mod.csvHeadings = function () { return mod.csvColumns().map(function (c) { return c[0]; }); };
    });

    function cell(row, i) { var v = row[i]; return v === undefined || v === null ? '' : String(v); }

    /** Checks an imported row against the form rules; an invalid row is skipped. */
    function checkRow(mod, attributes) {
        var all = mod.rules(), rules = {};
        Object.keys(attributes).forEach(function (k) { if (all[k]) rules[k] = all[k]; });
        try { FV.validate(attributes, rules); } catch (err) {
            if (err instanceof FV.ValidationError) throw new Invalid(Object.keys(err.errors).map(function (k) { return err.errors[k][0]; })[0]);
            throw err;
        }
    }

    /** Model::updateOrCreate(attributes, values) */
    function updateOrCreate(table, attributes, values) {
        var hit = DB.all(table).filter(function (r) {
            return Object.keys(attributes).every(function (k) {
                var a = attributes[k], b = r[k];
                if (a === null || a === undefined) return b === null || b === undefined;
                return b !== null && b !== undefined && String(b) === String(a);
            });
        })[0];
        if (hit) return DB.update(table, hit, values);
        return DB.insert(table, Object.assign({}, attributes, values));
    }

    /* ------------------------------------------------------------------ */
    /* Queries                                                             */
    /* ------------------------------------------------------------------ */

    function query(mod, q) {
        var term = String(q.q === undefined || q.q === null ? '' : q.q).trim();
        var list = DB.all(mod.table);
        if (term !== '') list = list.filter(function (r) { return mod.searchable.some(function (c) { return FV.sqlLike(r[c], term); }); });
        // Records of the chosen model and universal ones (without a model).
        if (mod.hasCarModel && FV.filled(q.car_model_id)) {
            var id = parseInt(q.car_model_id, 10) || 0;
            list = list.filter(function (r) { return r.car_model_id === id || r.car_model_id === null || r.car_model_id === undefined; });
        }
        if (mod.operations && q.operation) list = list.filter(function (r) { return r.operation === q.operation; });
        return FV.sqlSort(list, mod.order);
    }

    function find(mod, id) {
        var row = DB.find(mod.table, id);
        if (!row) FV.abort(404);
        return row;
    }

    /* ------------------------------------------------------------------ */
    /* Pages                                                               */
    /* ------------------------------------------------------------------ */

    function index(mod, q) {
        var pg = FV.paginate(query(mod, q), 25);
        var canManage = FV.can('manage-catalogs');
        var base = FV.route(mod.routeName('index'));

        var html = '<section class="card"><form method="get" class="card-body" action="' + base + '">' +
            '<div class="filters" data-filters><div class="field span-6"><label for="q">' + t('Search') + '</label>' +
            '<div class="search-box"><input id="q" class="input" type="search" name="q" value="' + e(q.q || '') + '">' +
            '<button type="submit" aria-label="' + t('Search') + '">' + FV.icon('search', 16) + '</button></div></div>';
        if (mod.hasCarModel) {
            html += X.select({ name: 'car_model_id', label: __('Car model'), options: carModelOptions(), value: q.car_model_id === undefined ? null : q.car_model_id, placeholder: __('All'), span: '3' });
        }
        if (mod.operations) {
            html += X.select({ name: 'operation', label: __('Operation'), options: FV.Enum.RepairOperation.options(), value: q.operation === undefined ? null : q.operation, placeholder: __('All'), span: '3' });
        }
        html += '<div class="filter-actions span-3"><button class="btn btn-dark" type="submit">' + FV.icon('filter', 16) + ' ' + t('Filter') + '</button>' +
            '<a class="btn btn-ghost btn-icon" href="' + base + '" aria-label="' + t('Reset') + '">' + FV.icon('x', 16) + '</a></div></div>' +
            '<button type="button" class="btn btn-sm filter-toggle" data-filter-toggle>' + FV.icon('sliders-horizontal', 14) + ' ' + t('Filters') + '</button>' +
            (mod.description() && !FV.Theme.classic() ? '<p class="field-hint" style="margin-top: 12px">' + e(mod.description()) + '</p>' : '') +
            '</form></section>';

        html += '<section class="card"><div class="list-toolbar"><p class="list-total">' + t('Total') + ': <strong>' + pg.total + '</strong></p><div class="row-flex">';
        if (canManage) {
            html += '<details class="dropdown"><summary class="btn">' + FV.icon('upload', 16) + ' ' + t('Import') + '</summary>' +
                '<div class="dropdown-menu dropdown-right" style="width: 320px; padding: 14px">' +
                '<form method="post" action="' + FV.route(mod.routeName('import')) + '" enctype="multipart/form-data" class="stack" style="gap: 10px">' +
                '<p class="field-hint">' + t('CSV file (Excel → Save as → CSV) with the columns:') + ' <strong>' + e(mod.csvHeadings().join('; ')) + '</strong>. ' + t('The first row is a header.') + '</p>' +
                '<input type="file" name="file" accept=".csv,.txt" required class="input" style="padding-top: 8px">' +
                FV.errorP('file') +
                '<button class="btn btn-primary" type="submit">' + t('Import') + '</button></form></div></details>';
        }
        html += '<a class="btn" href="' + FV.route(mod.routeName('export'), FV.request.query) + '">' + FV.icon('file-spreadsheet', 16) + ' ' + t('Excel') + '</a>';
        if (canManage) html += '<a class="btn btn-primary" href="' + FV.route(mod.routeName('create')) + '">' + FV.icon('plus', 16) + ' ' + t('Add') + '</a>';
        html += '</div></div>';

        if (!pg.items.length) {
            html += X.empty({ icon: mod.icon, text: __('Add records one by one or import a price list from Excel.') });
        } else {
            var cols = mod.columns();
            html += '<div class="table-wrap"><table class="table"><thead><tr>' +
                cols.map(function (c) { return '<th>' + e(c[0]) + '</th>'; }).join('') +
                '<th class="t-actions"><span class="sr-only">' + t('Actions') + '</span></th></tr></thead><tbody>';
            pg.items.forEach(function (item) {
                html += '<tr>' + cols.map(function (c, i) { return '<td' + (i === 0 ? ' class="cell-title"' : '') + '>' + e(c[1](item)) + '</td>'; }).join('') + '<td class="t-actions">';
                if (canManage) {
                    html += '<div class="row-actions"><a class="btn btn-sm btn-icon" href="' + FV.route(mod.routeName('edit'), item.id) + '" aria-label="' + t('Edit') + '" title="' + t('Edit') + '">' + FV.icon('pencil', 16) + '</a>' +
                        '<form method="post" action="' + FV.route(mod.routeName('destroy'), item.id) + '" data-confirm="' + t('Delete this record?') + '">' + X.method('delete') +
                        '<button class="btn btn-sm btn-icon btn-danger" type="submit" aria-label="' + t('Delete') + '" title="' + t('Delete') + '">' + FV.icon('trash-2', 16) + '</button></form></div>';
                }
                html += '</td></tr>';
            });
            html += '</tbody></table></div>' + X.pagination(pg);
        }
        html += '</section>';
        return FV.page({ title: mod.title(), subtitle: __('Damage caused'), nav: mod.nav, icon: mod.icon, content: html });
    }

    /** The value of a field as the model gives it ($item->{$name}). */
    function valueOf(mod, item, name, type) {
        var v = item[name];
        if (v === undefined) return null;
        if (mod.decimals.indexOf(name) >= 0) return decimal(v);
        if (type === 'date' && v) return FV.date.day(v);
        return v;
    }

    function form(mod, item) {
        var exists = !!item.id;
        var action = exists ? FV.route(mod.routeName('update'), item.id) : FV.route(mod.routeName('store'));
        var html;
        if (FV.Theme.classic()) {
            // Adding a record in the classic look, as on the valuation portal: the fields one under the other, Cancel and Save.
            html = '<section class="card portal-card catalog-portal"><header class="portal-card-head"><h2>' + e(mod.title()) + ' ' + (exists ? t('Edit') : t('Add')) + '</h2></header>' +
                '<form method="post" class="portal-card-body" action="' + action + '">' + (exists ? X.method('put') : '') +
                '<div class="form-grid catalog-portal-fields">';
            mod.portalFields().forEach(function (f) {
                var name = f[0], label = f[1], type = f[2], options = f[3] || [], required = !!f[5];
                var value = valueOf(mod, item, name, type);
                if (type === 'select') {
                    html += X.select({ name: name, label: label, options: options, value: exists ? value : null, span: '12', required: required,
                        placeholder: name === 'car_model_id' ? __('All models') : (required ? label : '') });
                } else if (type === 'textarea') {
                    html += X.textarea({ name: name, label: label, value: value, span: '12', rows: '2' });
                } else if (type === 'money') {
                    html += X.field({ name: name, label: label, value: value, money: true, span: '12', required: required });
                } else {
                    html += X.field({ name: name, type: type, label: label, value: value, span: '12', required: required });
                }
            });
            html += '</div><div class="portal-actions portal-bottom"><a class="btn btn-fill-danger" href="' + FV.route(mod.routeName('index')) + '">' + t('Cancel') + '</a>' +
                '<button class="btn btn-success" type="submit">' + t('Save') + '</button></div></form></section>';
            return FV.page({ title: exists ? __('Edit') : __('Add'), nav: mod.nav, icon: mod.icon, content: html });
        }

        html = '<form method="post" class="form-layout" action="' + action + '">' + (exists ? X.method('put') : '');
        var grid = '';
        mod.fields().forEach(function (f) {
            var name = f[0], label = f[1], type = f[2], options = f[3] || [], span = f[4] === undefined ? 6 : f[4], required = !!f[5];
            var value = valueOf(mod, item, name, type);
            if (type === 'select') {
                grid += X.select({ name: name, label: label, options: options, value: value, span: span, required: required,
                    placeholder: required ? null : (name === 'car_model_id' ? __('All models') : '—') });
            } else if (type === 'textarea') {
                grid += X.textarea({ name: name, label: label, value: value, span: span, rows: '2' });
            } else if (type === 'money') {
                grid += X.field({ name: name, label: label, value: value, money: true, suffix: __('sum'), span: span, required: required });
            } else {
                grid += X.field({ name: name, type: type, label: label, value: value, span: span, required: required });
            }
        });
        html += X.card({ title: mod.singular(), icon: mod.icon }, '<div class="form-grid">' + grid + '</div>') +
            '<div class="card form-actions"><a class="btn btn-ghost" href="' + FV.route(mod.routeName('index')) + '">' + t('Cancel') + '</a>' +
            '<button class="btn btn-primary" type="submit">' + FV.icon('check', 16) + ' ' + t('Save') + '</button></div></form>';
        var single = mod.singular().toLowerCase();
        return FV.page({ title: (exists ? __('Edit') : __('New')) + ': ' + single, subtitle: mod.title(), nav: mod.nav, icon: mod.icon,
            back: FV.route(mod.routeName('index')), content: html });
    }

    /** CatalogController::validated — money and number boxes normalised first ($request->merge). */
    /** json_encode() of a Carbon date: midnight in Asia/Tashkent written in UTC. */
    function utcMidnight(day) {
        var p = day.split('-');
        return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2], -5)).toISOString().replace(/\.\d+Z$/, '.000000Z');
    }

    function validated(mod, input, log) {
        var fields = mod.fields();
        fields.forEach(function (f) {
            if ((f[2] === 'money' || f[2] === 'number') && Object.prototype.hasOwnProperty.call(input, f[0])) input[f[0]] = FV.NumberInput.normalize(input[f[0]]);
        });
        var labels = {};
        fields.forEach(function (f) { labels[f[0]] = f[1]; });
        var data = FV.validate(input, mod.rules(), labels);
        var raw = Object.assign({}, data);
        // What the database keeps: integers and the decimal casts as numbers.
        Object.keys(data).forEach(function (k) {
            if (data[k] === null || data[k] === undefined) return;
            if (k === 'car_model_id') data[k] = parseInt(data[k], 10);
            else if (mod.decimals.indexOf(k) >= 0) data[k] = Number(data[k]);
            else if (k === 'price_date') data[k] = FV.date.day(data[k]);
        });
        if (log) {
            // Model::getChanges() keeps the value as set (a date as "Y-m-d H:i:s"); getOriginal() casts it.
            log.fn = function (changes) {
                Object.keys(changes).forEach(function (k) {
                    var c = changes[k];
                    if (mod.decimals.indexOf(k) >= 0) c.old = decimal(c.old);
                    else if (k === 'price_date') c.old = c.old ? utcMidnight(FV.date.day(c.old)) : null;
                    if (Object.prototype.hasOwnProperty.call(raw, k)) {
                        c['new'] = raw[k];
                        if (k === 'price_date' && raw[k]) c['new'] = FV.date.day(raw[k]) + ' 00:00:00';
                    }
                });
            };
        }
        return data;
    }

    /* ------------------------------------------------------------------ */
    /* CsvImport::rows                                                     */
    /* ------------------------------------------------------------------ */

    function decode(buffer) {
        var bytes = new Uint8Array(buffer), text;
        try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch (err) { text = new TextDecoder('windows-1251').decode(bytes); }
        return text.replace(/^﻿/, '');
    }

    /** fgetcsv(…, $delimiter, '"', '') line by line; the first row is a header. */
    function csvRows(content) {
        var first = content.split(/[\r\n]/).filter(function (l) { return l !== ''; })[0] || '';
        var delimiter = (first.split(';').length - 1) >= (first.split(',').length - 1) ? ';' : ',';
        var rows = [], row = [], field = '', quoted = false, started = false, i = 0, n = content.length;
        function endField() { row.push(field); field = ''; started = false; }
        function endRow() {
            endField();
            rows.push(row);
            row = [];
        }
        while (i < n) {
            var c = content.charAt(i);
            if (quoted) {
                if (c === '"') {
                    if (content.charAt(i + 1) === '"') { field += '"'; i += 2; continue; }
                    quoted = false; i++; continue;
                }
                field += c; i++; continue;
            }
            if (c === '"' && !started && field.trim() === '') { quoted = true; started = true; field = ''; i++; continue; }
            if (c === delimiter) { endField(); i++; continue; }
            if (c === '\r' || c === '\n') {
                endRow();
                if (c === '\r' && content.charAt(i + 1) === '\n') i++;
                i++; continue;
            }
            field += c; started = true; i++;
        }
        if (field !== '' || row.length || quoted) endRow();
        var out = [];
        rows.slice(1).forEach(function (r) {
            if (r.join('') === '') return; // an empty line
            out.push(r.map(function (v) { return String(v).trim(); }));
        });
        return out;
    }

    /* ------------------------------------------------------------------ */
    /* Routes                                                              */
    /* ------------------------------------------------------------------ */

    Object.keys(MODULES).forEach(function (slug) {
        var mod = MODULES[slug];

        FV.on('GET', mod.routeName('index'), function (p, q) { return index(mod, q); });
        FV.on('GET', mod.routeName('create'), function () { return form(mod, {}); });
        FV.on('GET', mod.routeName('edit'), function (p) { return form(mod, find(mod, p.id)); });

        FV.on('POST', mod.routeName('store'), function (p, input) {
            FV.authorize('manage-catalogs');
            DB.insert(mod.table, validated(mod, input));
            return FV.redirect(FV.route(mod.routeName('index'))).with('status', __('Saved.'));
        });
        FV.on('PUT', mod.routeName('update'), function (p, input) {
            FV.authorize('manage-catalogs');
            var item = find(mod, p.id);
            var log = {};
            DB.update(mod.table, item, validated(mod, input, log), { log: function (c) { log.fn(c); } });
            return FV.redirect(FV.route(mod.routeName('index'))).with('status', __('Changes saved.'));
        });
        FV.on('DELETE', mod.routeName('destroy'), function (p) {
            FV.authorize('manage-catalogs');
            DB.remove(mod.table, find(mod, p.id));
            return FV.redirect(FV.route(mod.routeName('index'))).with('status', __('Deleted.'));
        });

        FV.on('GET', mod.routeName('export'), function (p, q) {
            FV.csv(mod.slug + '-' + FV.date.today() + '.csv', mod.csvColumns(), query(mod, q));
            return FV.stay();
        });

        FV.on('POST', mod.routeName('import'), function (p, input) {
            var file = input.file instanceof File ? input.file : null;
            FV.validate({ file: file }, { file: ['required', 'file', 'max:10240', 'mimes:csv,txt'] }, { file: __('File') });
            return file.arrayBuffer().then(function (buffer) {
                var rows = csvRows(decode(buffer));
                var count = 0, failed = 0;
                // One summary in the audit log instead of a record per imported row.
                DB.muteWhile(function () {
                    rows.forEach(function (row) {
                        try { mod.importRow(mod, row); count++; } catch (err) {
                            if (err instanceof Invalid) failed++; else throw err;
                        }
                    });
                });
                FV.Activity.record('imported', null, null, { list: mod.slug, file: file.name, rows: count, skipped: failed }, mod.title());
                var message = __(':count rows imported.', { count: count });
                if (failed) message += ' ' + __(':count rows skipped.', { count: failed });
                return FV.back().with('status', message);
            });
        });

        // The damage calculator asks these with fetch().
        FV.api(FV.path(mod.routeName('lookup')), function (q) {
            return query(mod, q).slice(0, 20).map(mod.lookupItem);
        });
    });

    FV.Catalogs = MODULES;
})();
