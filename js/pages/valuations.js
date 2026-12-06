/*
 * The pages of one valuation object of the other modules (ValuationController
 * and its modules: AssetController, VehicleController, DamageCaseController,
 * OtherAssetController): the page of the portal (admin/objects/portal with the
 * modules' _portal-* parts) in the classic look, the form and the card
 * (admin/objects/form and show) otherwise.
 */
(function () {
    'use strict';

    var FV = window.FV, e = FV.e, t = FV.t, X = FV.X, F = FV.Format, O = FV.ObjectPages, R = FV.RealEstateReport, M = FV.Modules;
    var Approach = FV.Enum.ValuationApproach;
    var MONEY_FIELDS = ['value_cost', 'value_comparative', 'value_income', 'market_value', 'service_fee', 'paid_amount'];
    var INTEGER_COLUMNS = ['region_id', 'district_id', 'appraiser_id', 'year_made', 'mileage', 'car_model_id'];
    var NUMBER_COLUMNS = MONEY_FIELDS.concat(['quantity', 'engine_volume', 'wear_percent', 'labor_rate', 'commodity_loss']);
    var MAX_KB = 20480;
    var MIMES = 'pdf,doc,docx,xls,xlsx,jpg,jpeg,png,webp,heic,zip,rar,txt'.split(',');
    var ACCEPT = '.pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.webp,.heic,.zip,.rar,.txt';

    function has(v) { return v !== null && v !== undefined && v !== ''; }
    function own(o, k) { return !!o && Object.prototype.hasOwnProperty.call(o, k); }
    function except(o, keys) { var r = {}; Object.keys(o).forEach(function (k) { if (keys.indexOf(k) < 0) r[k] = o[k]; }); return r; }
    function normalize(v) { return FV.RealEstate.normalize(v); }
    function day(v) { return v ? FV.date.day(v) : v; }
    function dis(canEdit) { return canEdit ? '' : ' disabled'; }
    function list(v) { return Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v) : (has(v) ? [v] : []); }

    /* ------------------------------------------------------------------ */
    /* FieldNames (names of the columns in the audit log)                  */
    /* ------------------------------------------------------------------ */

    var FIELD_NAMES = {
        name: 'Name', kind: 'Object type', type: 'Type', status: 'Status', market_value: 'Market value', value_cost: 'Cost approach',
        value_comparative: 'Comparative approach', value_income: 'Income approach', approaches: 'Approaches', purpose: 'Purpose of valuation',
        valuation_date: 'Valuation date', inspection_date: 'Inspection date', contract_number: 'Contract number', contract_date: 'Contract date',
        service_fee: 'Service fee', report_number: 'Report number', appraiser_id: 'Appraiser', region_id: 'Region', district_id: 'District',
        address: 'Address', notes: 'Notes', cadastral_number: 'Cadastral number', total_area: 'Total area', useful_area: 'Useful area',
        living_area: 'Living area', land_area: 'Land area', features: 'Special amenities', phone: 'Phone', email: 'E-mail', completed_at: 'Completed',
        market_value_usd: 'Value in USD', parts_total: 'Spare parts', wear_total: 'Wear', labor_total: 'Repair work', paint_total: 'Paint materials',
        wear_percent: 'Vehicle wear', labor_rate: 'Standard hour rate', price: 'Price', hours: 'Norm hours', role: 'Role', is_active: 'Active',
        password: 'Password', file: 'File', files: 'Files', rows: 'Rows', skipped: 'Skipped', filters: 'Filters', list: 'List', reason: 'Reason',
        remember: 'Remember me', code: 'Verification code', found: 'Found', mode: 'Way', added: 'Added', title: 'Name', task: 'Task',
        error: 'Error', ok: 'Result', checked: 'Checked', record: 'Record', records: 'Records', older_than_days: 'Older than, days',
        legal_name: 'Legal name', director: 'Director', license: 'License', stat_years: 'Years of experience', stat_reports: 'Reports completed',
        stat_clients: 'Clients', stat_banks: 'Partner banks', legal_name_ru: 'Legal name in Russian', oked: 'OKED',
        membership: 'Membership certificate of the appraisers\' association', report_city: 'City printed on reports',
        report_script: 'Alphabet of reports', insurance_policy: 'Insurance policy of the appraisers', chief_accountant: 'Chief accountant',
        vat_rate: 'VAT rate, %', require_approval: 'Completion of reports', contract_number_format: 'Format of contract numbers',
        report_number_format: 'Format of report numbers', paid_amount: 'Paid', latitude: 'Latitude', longitude: 'Longitude',
        landmark: 'Landmark (massif, neighbourhood)', cadastral_value: 'Cadastral or book value', built_up_area: 'Built-up area',
        sections: 'Sections', document: 'Document', script: 'Alphabet of the report', certificate_date: 'Certificate issued on',
        certificate_issuer: 'Certificate issued by', report: 'Report data'
    };
    FV.FieldNames = {
        label: function (field) {
            field = String(field);
            if (field.indexOf('report.') === 0) return FV.__('Report data') + ': ' + field.slice(7).replace(/_/g, ' ');
            if (field === 'ip') return 'IP';
            return FIELD_NAMES[field] ? FV.__(FIELD_NAMES[field]) : field.replace(/_/g, ' ');
        },
        subject: function (alias) {
            var L = {
                real_estate: 'Real estate', asset: 'Movable property', vehicle: 'Vehicle', other_asset: 'Other property', damage_case: 'Damage assessment',
                client: 'Client', lead: 'Website request', user: 'Employee', car_model: 'Car model', spare_part: 'Spare part', small_part: 'Small part', repair_norm: 'Repair norm'
            };
            return L[alias] ? FV.__(L[alias]) : String(alias === null || alias === undefined ? '' : alias);
        }
    };

    /* ------------------------------------------------------------------ */
    /* The modules' own parts                                              */
    /* ------------------------------------------------------------------ */

    function units() { return M.assets.units(); }
    function propertyTypes(item) { return R.choices('property_type', item.property_type); }
    function ownershipForms(item) { return R.choices('ownership_form', item.ownership_form); }
    function purposes(item) { return FV.Enum.ValuationPurpose.portalOptions(item.purpose); }
    function appraisers() { return FV.User.appraiserOptions(); }
    function carModels() {
        return FV.sortBy(FV.sortBy(FV.DB.all('car_models'), 'model'), 'brand');
    }
    function carTitle(c) { return ((c.brand || '') + ' ' + (c.model || '')).trim(); }
    function lines(item) {
        return item.id ? FV.sortBy(FV.DB.table('damage_case_items').filter(function (l) { return l.damage_case_id === item.id; }), 'sort') : [];
    }

    var S = {};

    S.assets = {
        numeric: ['quantity'],
        portalRequired: ['property_type', 'ownership_form', 'purpose', 'appraiser_id'],
        rules: function (input) {
            var amount = own(input, 'owner_id') ? 'sometimes' : 'required';
            return {
                name: ['required', 'string', 'max:255'],
                property_type: ['nullable', 'string', 'max:150'],
                ownership_form: ['nullable', 'string', 'max:150'],
                category: ['nullable', 'in:' + FV.Enum.AssetCategory.cases.join(',')],
                inventory_number: ['nullable', 'string', 'max:60'],
                manufacturer: ['nullable', 'string', 'max:255'],
                model: ['nullable', 'string', 'max:255'],
                serial_number: ['nullable', 'string', 'max:80'],
                year_made: ['nullable', 'integer', 'min:1900', 'max:' + (FV.date.clock().getFullYear() + 1)],
                quantity: [amount, 'required', 'numeric', 'min:0', 'max:9999999999'],
                unit: [amount, 'required', 'in:' + units().map(function (u) { return u[0]; }).join(',')],
                condition: ['nullable', 'string', 'max:255']
            };
        },
        names: function () { return { name: FV.__('Object'), property_type: FV.__('Type of the property'), ownership_form: FV.__('Form of ownership') }; },
        newItem: function (item) { item.quantity = 1; item.unit = 'pcs'; item.property_type = R.OPTIONS.property_type[0]; },
        facts: function (item) {
            return [
                [FV.__('Name'), item.name], [FV.__('Category'), item.category ? FV.Enum.AssetCategory.label(item.category) : null],
                [FV.__('Inventory number'), item.inventory_number], [FV.__('Manufacturer'), item.manufacturer], [FV.__('Model'), item.model],
                [FV.__('Serial number'), item.serial_number], [FV.__('Year of manufacture'), item.year_made],
                [FV.__('Quantity'), F.number(item.quantity, Number(item.quantity) % 1 ? 2 : 0) + ' ' + M.assets.unitLabel(item.unit)],
                [FV.__('Technical condition'), item.condition]
            ];
        },
        fields: function (item) {
            return X.field({ name: 'name', label: FV.__('Name'), value: item.name, span: 6, required: true }) +
                X.select({ name: 'category', label: FV.__('Category'), options: FV.Enum.AssetCategory.options(), value: item.category, placeholder: '—', span: 3 }) +
                X.field({ name: 'inventory_number', label: FV.__('Inventory number'), value: item.inventory_number, span: 3 }) +
                X.field({ name: 'manufacturer', label: FV.__('Manufacturer'), value: item.manufacturer, span: 3 }) +
                X.field({ name: 'model', label: FV.__('Model'), value: item.model, span: 3 }) +
                X.field({ name: 'serial_number', label: FV.__('Serial number'), value: item.serial_number, span: 3 }) +
                X.field({ name: 'year_made', type: 'number', label: FV.__('Year of manufacture'), value: item.year_made, span: 3 }) +
                X.field({ name: 'quantity', label: FV.__('Quantity'), value: item.quantity, money: true, span: 3, required: true }) +
                X.select({ name: 'unit', label: FV.__('Unit'), options: units(), value: item.unit, span: 3 }) +
                X.field({ name: 'condition', label: FV.__('Technical condition'), value: item.condition, span: 6 });
        },
        /** assets/_portal-top */
        top: function (item, c) {
            return '<div class="portal-cols"><div class="portal-col form-grid">' +
                X.select({ name: 'property_type', label: FV.__('Type of the property'), options: propertyTypes(item), value: item.property_type, span: 12, required: true }) +
                O.owner(c.personRows) +
                X.select({ name: 'purpose', label: FV.__('Purpose of valuation'), options: purposes(item), value: item.purpose, placeholder: '', span: 12, required: true }) +
                X.field({ name: 'name', label: FV.__('Object'), value: item.name, span: 12, required: true }) +
                '</div><div class="portal-col form-grid">' +
                X.select({ name: 'ownership_form', label: FV.__('Form of ownership'), options: ownershipForms(item), value: item.ownership_form, placeholder: '', span: 12, required: true }) +
                X.select({ name: 'appraiser_id', label: FV.__('Appraiser'), options: appraisers(), value: item.appraiser_id, placeholder: '', span: 12, required: true }) +
                O.contract(item) + '</div></div>';
        },
        /** assets/_portal-more */
        more: function (item, c) {
            if (!item.id) return '';
            return '<details class="portal-fold" id="object-data"><summary>' + t('Data of the property') + '</summary>' +
                '<fieldset class="portal-fields"' + dis(c.canEdit) + '><div class="form-grid">' +
                X.select({ name: 'category', label: FV.__('Category'), options: FV.Enum.AssetCategory.options(), value: item.category, placeholder: '', span: 3 }) +
                X.field({ name: 'inventory_number', label: FV.__('Inventory number'), value: item.inventory_number, span: 3 }) +
                X.field({ name: 'manufacturer', label: FV.__('Manufacturer'), value: item.manufacturer, span: 3 }) +
                X.field({ name: 'model', label: FV.__('Model'), value: item.model, span: 3 }) +
                X.field({ name: 'serial_number', label: FV.__('Serial number'), value: item.serial_number, span: 3 }) +
                X.field({ name: 'year_made', type: 'number', label: FV.__('Year of manufacture'), value: item.year_made, span: 3 }) +
                X.field({ name: 'quantity', label: FV.__('Quantity'), value: item.quantity, money: true, span: 3, required: true }) +
                X.select({ name: 'unit', label: FV.__('Unit'), options: units(), value: item.unit, span: 3 }) +
                X.field({ name: 'condition', label: FV.__('Technical condition'), value: item.condition, span: 12 }) +
                X.select({ name: 'region_id', label: FV.__('Region'), options: FV.Region.options(), value: item.region_id, placeholder: '', span: 4, attrs: 'data-region-select' }) +
                X.select({ name: 'district_id', label: FV.__('District'), options: c.districts, value: item.district_id, placeholder: '', span: 4, attrs: 'data-district-select' }) +
                X.field({ name: 'address', label: FV.__('Address'), value: item.address, span: 4 }) +
                '</div></fieldset></details>' + portalValuation(item, c);
        }
    };

    S.vehicles = {
        numeric: ['mileage', 'engine_volume'],
        portalRequired: ['property_type', 'ownership_form', 'purpose', 'appraiser_id'],
        rules: function (input) {
            var name = own(input, 'owner_id') ? 'nullable' : 'required';
            var s40 = ['nullable', 'string', 'max:40'];
            return {
                brand: [name, 'string', 'max:255'], model: [name, 'string', 'max:255'],
                property_type: ['nullable', 'string', 'max:150'], ownership_form: ['nullable', 'string', 'max:150'],
                identification: ['nullable', 'string', 'max:5000'], restrictions: ['nullable', 'string', 'max:5000'],
                year_made: ['nullable', 'integer', 'min:1950', 'max:' + (FV.date.clock().getFullYear() + 1)],
                body_type: s40, color: s40, vin: s40, engine_number: s40, chassis_number: s40,
                plate_number: ['nullable', 'string', 'max:20'], tech_passport: ['nullable', 'string', 'max:30'],
                mileage: ['nullable', 'integer', 'min:0', 'max:9999999'],
                engine_volume: ['nullable', 'numeric', 'min:0', 'max:99'],
                fuel_type: ['nullable', 'in:' + FV.Enum.FuelType.cases.join(',')],
                transmission: ['nullable', 'in:' + M.vehicles.transmissions().map(function (x) { return x[0]; }).join(',')],
                condition: ['nullable', 'string', 'max:255']
            };
        },
        names: function () { return { property_type: FV.__('Type of the property'), ownership_form: FV.__('Form of ownership') }; },
        newItem: function (item) { item.property_type = R.OPTIONS.property_type[0]; },
        facts: function (item) {
            var tr = M.vehicles.transmissions().filter(function (x) { return x[0] === item.transmission; })[0];
            return [
                [FV.__('Brand'), item.brand], [FV.__('Model'), item.model], [FV.__('Year of manufacture'), item.year_made], [FV.__('Body type'), item.body_type],
                [FV.__('Color'), item.color], [FV.__('State number'), item.plate_number], [FV.__('Body number (VIN)'), item.vin],
                [FV.__('Engine number'), item.engine_number], [FV.__('Chassis number'), item.chassis_number], [FV.__('Registration certificate'), item.tech_passport],
                [FV.__('Mileage'), has(item.mileage) ? F.number(item.mileage) + ' ' + FV.__('km') : null],
                [FV.__('Engine capacity'), item.engine_volume ? F.number(item.engine_volume, 1) + ' ' + FV.__('l') : null],
                [FV.__('Fuel'), item.fuel_type ? FV.Enum.FuelType.label(item.fuel_type) : null],
                [FV.__('Transmission'), item.transmission ? (tr ? tr[1] : item.transmission) : null], [FV.__('Technical condition'), item.condition]
            ];
        },
        /** vehicles/_fields */
        fields: function (item, c) {
            var named = !c.mod.usesPortal();
            return X.field({ name: 'brand', label: FV.__('Brand'), value: item.brand, span: 3, required: named, attrs: 'list="car-brands"' }) +
                X.field({ name: 'model', label: FV.__('Model'), value: item.model, span: 3, required: named }) +
                X.field({ name: 'year_made', type: 'number', label: FV.__('Year of manufacture'), value: item.year_made, span: 3 }) +
                X.field({ name: 'color', label: FV.__('Color'), value: item.color, span: 3 }) +
                X.field({ name: 'plate_number', label: FV.__('State number'), value: item.plate_number, span: 3, attrs: 'data-history="plate" placeholder="01 A 123 BC"' }) +
                X.field({ name: 'vin', label: FV.__('Body number (VIN)'), value: item.vin, span: 3, attrs: 'data-history="vin"' }) +
                X.field({ name: 'engine_number', label: FV.__('Engine number'), value: item.engine_number, span: 3 }) +
                X.field({ name: 'chassis_number', label: FV.__('Chassis number'), value: item.chassis_number, span: 3 }) +
                X.field({ name: 'tech_passport', label: FV.__('Registration certificate'), value: item.tech_passport, span: 3 }) +
                X.field({ name: 'body_type', label: FV.__('Body type'), value: item.body_type, span: 3 }) +
                X.field({ name: 'mileage', label: FV.__('Mileage'), value: item.mileage, money: true, suffix: FV.__('km'), span: 3 }) +
                X.field({ name: 'engine_volume', type: 'number', label: FV.__('Engine capacity'), value: item.engine_volume, suffix: FV.__('l'), span: 3 }) +
                X.select({ name: 'fuel_type', label: FV.__('Fuel'), options: FV.Enum.FuelType.options(), value: item.fuel_type, placeholder: '—', span: 3 }) +
                X.select({ name: 'transmission', label: FV.__('Transmission'), options: M.vehicles.transmissions(), value: item.transmission, placeholder: '—', span: 3 }) +
                X.field({ name: 'condition', label: FV.__('Technical condition'), value: item.condition, span: 6 }) +
                '<datalist id="car-brands"><option value="Chevrolet"><option value="Daewoo"><option value="BYD"><option value="Kia"><option value="Hyundai"><option value="Toyota"><option value="Lada"><option value="Isuzu"><option value="MAN"></datalist>';
        },
        /** vehicles/_portal-top */
        top: function (item, c) {
            return '<div class="portal-cols"><div class="portal-col form-grid">' +
                X.select({ name: 'property_type', label: FV.__('Type of the property'), options: propertyTypes(item), value: item.property_type, span: 12, required: true }) +
                O.owner(c.personRows) +
                '</div><div class="portal-col form-grid">' +
                X.select({ name: 'purpose', label: FV.__('Purpose of valuation'), options: purposes(item), value: item.purpose, placeholder: '', span: 12, required: true }) +
                X.select({ name: 'ownership_form', label: FV.__('Form of ownership'), options: ownershipForms(item), value: item.ownership_form, placeholder: '', span: 12, required: true }) +
                X.select({ name: 'appraiser_id', label: FV.__('Appraiser'), options: appraisers(), value: item.appraiser_id, placeholder: '', span: 12, required: true }) +
                O.contract(item) +
                X.textarea({ name: 'identification', label: FV.__('Opinion of the appraiser on the identification'), value: item.identification, rows: 2 }) +
                X.textarea({ name: 'restrictions', label: FV.__('Opinion of the appraiser on the restricting conditions'), value: item.restrictions, rows: 2 }) +
                '</div></div>';
        },
        /** vehicles/_portal-more (the registration certificate is read by the AI of the server part) */
        more: function (item, c) {
            if (!item.id) return '';
            var reads = FV.Server.documents();
            var open = !has(item.brand) || FV.hasOldInput();
            return '<details class="portal-fold" id="object-data"' + (open ? ' open' : '') + '><summary>' + t('Data of the vehicle') + '</summary>' +
                '<fieldset class="portal-fields"' + dis(c.canEdit) + '><div class="form-grid">' +
                '<div class="span-12 ai-fill"><label class="btn btn-info' + (reads ? '' : ' is-disabled') + '">' + FV.icon('scan-search', 16) + ' <span data-busy-target>' + t('Fill in from the registration certificate') + '</span>' +
                (reads ? '<input type="file" name="files[]" form="tech-passport-form" accept="image/*,application/pdf" capture="environment" multiple class="sr-only" data-submit-on-change data-busy-text="' + t('Reading…') + '" aria-label="' + t('Photo of the registration certificate') + '">' : '') +
                '</label>' +
                (reads ? '' : '<span class="ai-fill-note">' + t('Reading documents needs an AI key (ANTHROPIC_API_KEY in .env).') + '</span>') + '</div>' +
                S.vehicles.fields(item, c) + '</div></fieldset></details>' + portalValuation(item, c);
        },
        forms: function (item) {
            return '<form method="post" action="' + FV.route('admin.vehicles.tech-passport', item.id) + '" enctype="multipart/form-data" id="tech-passport-form" hidden></form>';
        }
    };

    S['damage-cases'] = {
        numeric: ['wear_percent', 'labor_rate', 'commodity_loss', 'mileage'],
        portalRequired: ['purpose', 'appraiser_id'],
        rules: function (input) {
            input.items = list(input.items).map(function (l) {
                return l && typeof l === 'object' ? Object.assign({}, l, { quantity: normalize(l.quantity), hours: normalize(l.hours), unit_price: normalize(l.unit_price) }) : l;
            });
            return {
                car_model_id: ['nullable', 'integer', 'exists:car_models'],
                vehicle_name: ['required', 'string', 'max:255'],
                plate_number: ['nullable', 'string', 'max:20'],
                vin: ['nullable', 'string', 'max:40'],
                year_made: ['nullable', 'integer', 'min:1950', 'max:' + (FV.date.clock().getFullYear() + 1)],
                color: ['nullable', 'string', 'max:40'],
                mileage: ['nullable', 'integer', 'min:0', 'max:9999999'],
                incident_date: ['nullable', 'date'],
                incident_place: ['nullable', 'string', 'max:255'],
                incident_description: ['nullable', 'string', 'max:5000'],
                wear_percent: ['required', 'numeric', 'min:0', 'max:100'],
                labor_rate: ['required', 'numeric', 'min:0', 'max:999999999'],
                commodity_loss: ['nullable', 'numeric', 'min:0', 'max:999999999999'],
                items: ['nullable', 'array', 'max:300'],
                'items.*.type': ['required', 'in:' + FV.Enum.DamageItemType.cases.join(',')],
                'items.*.name': ['required', 'string', 'max:255'],
                'items.*.operation': ['nullable', 'in:' + FV.Enum.RepairOperation.cases.join(',')],
                'items.*.quantity': ['nullable', 'numeric', 'min:0', 'max:99999'],
                'items.*.hours': ['nullable', 'numeric', 'min:0', 'max:9999'],
                'items.*.unit_price': ['nullable', 'numeric', 'min:0', 'max:9999999999']
            };
        },
        names: function () { return { vehicle_name: FV.__('Vehicle'), 'items.*.name': FV.__('Name'), 'items.*.type': FV.__('Type') }; },
        newItem: function (item) {
            item.purpose = 'damage';
            item.wear_percent = 0;
            item.labor_rate = Number(FV.Setting.get('labor_rate')) || 0;
            item.commodity_loss = 0;
        },
        facts: function (item) {
            return [
                [FV.__('Vehicle'), item.vehicle_name], [FV.__('State number'), item.plate_number], [FV.__('Body number (VIN)'), item.vin],
                [FV.__('Year of manufacture'), item.year_made], [FV.__('Color'), item.color],
                [FV.__('Mileage'), has(item.mileage) ? F.number(item.mileage) + ' ' + FV.__('km') : null],
                [FV.__('Incident date'), F.date(item.incident_date)], [FV.__('Incident place'), item.incident_place],
                [FV.__('Circumstances'), item.incident_description], [FV.__('Vehicle wear'), F.number(item.wear_percent, 2) + ' %'],
                [FV.__('Standard hour rate'), F.money(item.labor_rate)]
            ];
        },
        /** damage-cases/_fields */
        fields: function (item) {
            var current = String(FV.old('car_model_id', item.car_model_id) === null || FV.old('car_model_id', item.car_model_id) === undefined ? '' : FV.old('car_model_id', item.car_model_id));
            return '<div class="field span-6"><label for="f-car_model_id">' + t('Car model from the list') + '</label>' +
                '<select id="f-car_model_id" name="car_model_id" class="input" data-car-model><option value="">—</option>' +
                carModels().map(function (c) {
                    return '<option value="' + c.id + '" data-title="' + e(carTitle(c)) + '" data-rate="' + (Number(c.labor_rate) || 0) + '"' + (current === String(c.id) ? ' selected' : '') + '>' +
                        e(carTitle(c)) + (c.years ? ' (' + e(c.years) + ')' : '') + '</option>';
                }).join('') + '</select></div>' +
                X.field({ name: 'vehicle_name', label: FV.__('Vehicle'), value: item.vehicle_name, span: 6, required: true, attrs: 'data-vehicle-name placeholder="' + t('Brand and model') + '"' }) +
                X.field({ name: 'plate_number', label: FV.__('State number'), value: item.plate_number, span: 3, attrs: 'data-history="plate" placeholder="01 A 123 BC"' }) +
                X.field({ name: 'vin', label: FV.__('Body number (VIN)'), value: item.vin, span: 3, attrs: 'data-history="vin"' }) +
                X.field({ name: 'year_made', type: 'number', label: FV.__('Year of manufacture'), value: item.year_made, span: 3 }) +
                X.field({ name: 'color', label: FV.__('Color'), value: item.color, span: 3 }) +
                X.field({ name: 'mileage', label: FV.__('Mileage'), value: item.mileage, money: true, suffix: FV.__('km'), span: 3 }) +
                X.field({ name: 'incident_date', type: 'date', label: FV.__('Incident date'), value: day(item.incident_date), span: 3 }) +
                X.field({ name: 'incident_place', label: FV.__('Incident place'), value: item.incident_place, span: 6 }) +
                X.textarea({ name: 'incident_description', label: FV.__('Circumstances and damage'), value: item.incident_description, rows: 3 });
        },
        top: function (item, c) {
            return '<div class="portal-cols"><div class="portal-col form-grid">' + O.owner(c.personRows) +
                X.select({ name: 'purpose', label: FV.__('Purpose of valuation'), options: purposes(item), value: item.purpose, placeholder: '', span: 12, required: true }) +
                '</div><div class="portal-col form-grid">' +
                X.select({ name: 'appraiser_id', label: FV.__('Appraiser'), options: appraisers(), value: item.appraiser_id, placeholder: '', span: 12, required: true }) +
                O.contract(item) + '</div></div>';
        },
        /** damage-cases/_portal-middle */
        middle: function (item, c) {
            return '<details class="portal-fold" id="object-data" open><summary>' + t('Car and incident') + '</summary>' +
                '<fieldset class="portal-fields"' + dis(c.canEdit) + '><div class="form-grid">' + S['damage-cases'].fields(item) + '</div></fieldset></details>' +
                '<details class="portal-fold" id="calculation" open><summary>' + t('Damage calculation') +
                (has(item.market_value) ? '<span class="portal-sum">' + e(F.money(item.market_value)) + '</span>' : '') + '</summary>' +
                '<fieldset class="portal-fields portal-cards-flat"' + dis(c.canEdit) + '>' + damageCalc(item) + '</fieldset></details>';
        }
    };

    S['other-assets'] = {
        numeric: [],
        portalRequired: [],
        rules: function () {
            return {
                name: ['required', 'string', 'max:255'],
                category: ['nullable', 'in:' + FV.Enum.OtherAssetCategory.cases.join(',')],
                description: ['nullable', 'string', 'max:5000']
            };
        },
        names: function () { return {}; },
        newItem: function () {},
        facts: function (item) {
            return [[FV.__('Name'), item.name], [FV.__('Category'), item.category ? FV.Enum.OtherAssetCategory.label(item.category) : null], [FV.__('Description'), item.description]];
        },
        fields: function (item) {
            return X.field({ name: 'name', label: FV.__('Name'), value: item.name, span: 8, required: true }) +
                X.select({ name: 'category', label: FV.__('Category'), options: FV.Enum.OtherAssetCategory.options(), value: item.category, placeholder: '—', span: 4 }) +
                X.textarea({ name: 'description', label: FV.__('Description'), value: item.description, rows: 4 });
        }
    };

    /* damage-cases/_form-extra and _line */
    function damageLine(i, row) {
        var price = row.unit_price;
        var priceText = FV.isNumeric(price) && has(price) ? F.number(price, Number(price) % 1 ? 2 : 0) : (has(price) ? price : '');
        return '<tr data-calc-row><td class="col-type"><select class="input" name="items[' + i + '][type]" data-line="type" aria-label="' + t('Type') + '">' +
            FV.Enum.DamageItemType.options().map(function (o) { return '<option value="' + o[0] + '"' + ((row.type || '') === o[0] ? ' selected' : '') + '>' + e(o[1]) + '</option>'; }).join('') + '</select></td>' +
            '<td><input class="input" name="items[' + i + '][name]" value="' + e(row.name || '') + '" data-line="name" aria-label="' + t('Name') + '" required></td>' +
            '<td class="col-op"><select class="input" name="items[' + i + '][operation]" data-line="operation" aria-label="' + t('Operation') + '"><option value="">—</option>' +
            FV.Enum.RepairOperation.options().map(function (o) { return '<option value="' + o[0] + '"' + ((row.operation || '') === o[0] ? ' selected' : '') + '>' + e(o[1]) + '</option>'; }).join('') + '</select></td>' +
            '<td class="col-qty"><input class="input" name="items[' + i + '][quantity]" value="' + e(has(row.quantity) ? row.quantity : 1) + '" inputmode="decimal" data-line="quantity" aria-label="' + t('Qty') + '"></td>' +
            '<td class="col-hours"><input class="input" name="items[' + i + '][hours]" value="' + e(has(row.hours) ? row.hours : '') + '" inputmode="decimal" data-line="hours" aria-label="' + t('Norm-h') + '"></td>' +
            '<td class="col-price"><input class="input" name="items[' + i + '][unit_price]" value="' + e(priceText) + '" inputmode="decimal" data-money data-line="unit_price" aria-label="' + t('Price / rate') + '"></td>' +
            '<td class="col-amount" data-line="amount">0</td>' +
            '<td><button type="button" class="btn btn-sm btn-icon btn-danger" data-calc-remove title="' + t('Remove') + '" aria-label="' + t('Remove') + '">' + FV.icon('x', 16) + '</button></td></tr>';
    }
    function damageCalc(item) {
        var old = FV.old('items');
        var rows = old && typeof old === 'object' ? list(old) : lines(item).map(function (l) {
            return { type: l.type, name: l.name, operation: l.operation, quantity: Number(l.quantity), hours: has(l.hours) ? Number(l.hours) : null, unit_price: Number(l.unit_price) };
        });
        var totals = [['part', 'Spare parts'], ['wear', 'Wear', 'minus'], ['small_part', 'Small parts'], ['labor', 'Repair work'], ['paint', 'Paint materials'], ['other', 'Other expenses'], ['uts', 'Loss of commodity value']];
        return '<section class="card" data-damage-calc data-parts-url="' + FV.path('admin.spare-parts.lookup') + '" data-small-url="' + FV.path('admin.small-parts.lookup') + '" data-norms-url="' + FV.path('admin.repair-norms.lookup') + '">' +
            '<header class="card-head"><h2 class="card-title">' + FV.icon('calculator') + t('Damage calculation') + '</h2></header>' +
            '<div class="card-body"><div class="form-grid">' +
            X.field({ name: 'wear_percent', label: FV.__('Vehicle wear'), value: item.wear_percent, money: true, suffix: '%', span: 3, required: true, attrs: 'data-calc-wear' }) +
            X.field({ name: 'labor_rate', label: FV.__('Standard hour rate'), value: item.labor_rate, money: true, suffix: FV.__('sum'), span: 3, required: true, attrs: 'data-calc-rate' }) +
            X.field({ name: 'commodity_loss', label: FV.__('Loss of commodity value'), value: item.commodity_loss, money: true, suffix: FV.__('sum'), span: 3, attrs: 'data-calc-uts' }) +
            '</div></div>' +
            '<div class="table-wrap"><table class="table calc-table"><thead><tr><th class="col-type">' + t('Type') + '</th><th>' + t('Name') + '</th><th class="col-op">' + t('Operation') + '</th>' +
            '<th class="col-qty">' + t('Qty') + '</th><th class="col-hours">' + t('Norm-h') + '</th><th class="col-price">' + t('Price / rate') + '</th><th class="col-amount">' + t('Amount') + '</th><th></th></tr></thead>' +
            '<tbody data-calc-rows>' + rows.map(function (r, i) { return damageLine(i, r || {}); }).join('') + '</tbody></table></div>' +
            '<template data-calc-template>' + damageLine('__i__', { type: 'part', name: '', operation: null, quantity: 1, hours: null, unit_price: null }) + '</template>' +
            '<div class="calc-toolbar"><div class="catalog-picker combo" data-catalog-picker><input type="search" class="input" placeholder="' + t('Find a spare part, small part or repair norm…') + '" data-catalog-input autocomplete="off"></div>' +
            '<button type="button" class="btn" data-calc-add="part">' + FV.icon('plus', 16) + ' ' + t('Spare part') + '</button>' +
            '<button type="button" class="btn" data-calc-add="labor">' + FV.icon('plus', 16) + ' ' + t('Work') + '</button>' +
            '<button type="button" class="btn" data-calc-add="paint">' + FV.icon('plus', 16) + ' ' + t('Paint') + '</button>' +
            '<button type="button" class="btn btn-ghost" data-calc-add="other">' + FV.icon('plus', 16) + ' ' + t('Other') + '</button></div>' +
            '<div class="card-foot"><div class="grid grid-2"><p class="field-hint"></p><div class="totals" data-calc-totals>' +
            totals.map(function (x) { return '<div class="totals-row' + (x[2] ? ' ' + x[2] : '') + '"><span>' + t(x[1]) + '</span><strong data-total="' + x[0] + '">0</strong></div>'; }).join('') +
            '<div class="totals-grand"><span>' + t('Total damage') + '</span><span data-total="grand">0</span></div></div></div></div></section>';
    }

    /* objects/_portal-valuation */
    function portalValuation(item, c) {
        var applied = list(FV.old('approaches', item.approaches || [])).filter(FV.filled).map(String);
        return '<details class="portal-fold" id="valuation"' + (has(item.market_value) ? ' open' : '') + '><summary>' + t('Valuation') +
            (has(item.market_value) ? '<span class="portal-sum">' + e(F.money(item.market_value)) + '</span>' : '') + '</summary>' +
            '<fieldset class="portal-fields"' + dis(c.canEdit) + '><div class="form-grid"><input type="hidden" name="approaches[]" value="">' +
            Approach.options().map(function (o) {
                return '<div class="field span-4"><label class="tick"><input type="checkbox" name="approaches[]" value="' + o[0] + '"' + (applied.indexOf(o[0]) >= 0 ? ' checked' : '') + '> <span>' + e(o[1]) + '</span></label>' +
                    X.field({ name: 'value_' + o[0], value: item['value_' + o[0]], money: true, suffix: FV.__('sum'), span: 12, attrs: 'aria-label="' + e(o[1]) + '"' }) + '</div>';
            }).join('') +
            X.field({ name: 'market_value', label: FV.__('Market value (final)'), value: item.market_value, money: true, suffix: FV.__('sum'), span: 4 }) +
            X.field({ name: 'valuation_date', type: 'date', label: FV.__('Valuation date'), value: day(item.valuation_date), span: 4 }) +
            X.field({ name: 'inspection_date', type: 'date', label: FV.__('Inspection date'), value: day(item.inspection_date), span: 4 }) +
            '</div></fieldset></details>';
    }

    /* objects/_portal-docs */
    function portalDocs(mod, item) {
        var K = FV.DocumentKind;
        var slots = K.portalSlotsFor(mod.alias).slice();
        var byKind = {};
        if (item.id) {
            FV.sortBy(FV.Obj.attachments(mod.table, item), 'id').forEach(function (a) { var k = FV.Attachment.kind(a); (byKind[k] = byKind[k] || []).push(a); });
        }
        Object.keys(byKind).forEach(function (k) { if (slots.indexOf(k) < 0) slots.push(k); });
        var canDelete = FV.can('delete-records');
        return '<h3 class="portal-docs-title" id="documents">' + e(mod.portalDocumentsTitle()) + '</h3><div class="portal-docs">' +
            slots.map(function (kind) {
                var files = byKind[kind] || [];
                var label = K.portalLabel(kind);
                return '<div class="field portal-doc"><span class="portal-doc-label">' + e(label) + '</span>' +
                    '<label class="portal-drop" data-portal-drop><input type="file" name="documents[' + kind + '][]" multiple accept="' + (kind === 'photo' ? 'image/*' : ACCEPT) + '" data-portal-drop-input aria-label="' + e(label) + '">' +
                    '<span data-portal-drop-text>' + t('Click here to upload the file!') + '</span></label>' +
                    FV.errorP('documents.' + kind + '.*') +
                    (files.length ? '<ul class="portal-doc-files">' + files.map(function (f) {
                        return '<li><a href="' + FV.route('admin.attachments.show', f.id) + '" target="_blank" data-attachment-link="' + f.id + '">' + e(f.name) + '</a> <small>' + e(F.bytes(f.size)) + '</small>' +
                            (canDelete ? ' <button class="btn btn-sm btn-icon btn-ghost btn-danger" type="submit" form="delete-file-' + f.id + '" title="' + t('Delete') + '" aria-label="' + t('Delete') + ': ' + e(f.name) + '">' + FV.icon('trash-2', 14) + '</button>' : '') + '</li>';
                    }).join('') + '</ul>' : '') + '</div>';
            }).join('') + '</div>';
    }

    /* ------------------------------------------------------------------ */
    /* admin/objects/portal                                                */
    /* ------------------------------------------------------------------ */

    function context(mod, item) {
        return {
            mod: mod, canEdit: !item.id || FV.can('edit-valuation', item),
            personRows: O.personRows(mod, item),
            districts: O.districtOptions(FV.old('region_id', item.region_id))
        };
    }

    function portal(mod, item) {
        var slug = mod.slug, P = S[slug], exists = !!item.id;
        var c = context(mod, item), canEdit = c.canEdit;
        var back = FV.route(mod.routeName('index'), mod.routeParams(item));
        var status = item.status || 'new';
        var withHolat = slug === 'assets';
        var finalize = FV.can('finalize-valuations');
        var finish = exists && !withHolat && finalize && (status === 'new' || status === 'in_progress');
        var reasons = [];
        if (exists && !withHolat && finalize) {
            if (status !== 'completed' && status !== 'cancelled') reasons.push(['cancelled', FV.__('Reject'), 'reply', 'btn-fill-danger']);
            if (status === 'completed' && FV.can('approve-valuations')) reasons.push(['reopened', FV.__('Revaluate'), 'refresh-cw', 'btn-warning']);
        }
        var deletable = exists && FV.can('delete-records') ? FV.Obj.attachments(mod.table, item) : [];

        var html = '<div class="portal">';
        if (FV.errors.any()) html += '<div class="toast toast-error" role="alert">' + FV.icon('triangle-alert', 18) + ' ' + t('Please correct the highlighted fields.') + '</div>';
        html += '<section class="card portal-card"><form method="post" id="object-form" class="portal-form portal-card-body" enctype="multipart/form-data" data-object-form action="' +
            (exists ? FV.route(mod.routeName('update'), item.id) : FV.route(mod.routeName('store'))) + '">' + (exists ? X.method('PUT') : '') +
            '<fieldset class="portal-fields"' + dis(canEdit) + '>' + P.top(item, c) + '</fieldset>' +
            (P.middle ? P.middle(item, c) : '') +
            '<fieldset class="portal-fields"' + dis(canEdit) + '>' + portalDocs(mod, item) + '</fieldset>' +
            (P.more ? P.more(item, c) : '') + '</form>';
        if (exists && P.forms) html += P.forms(item);
        deletable.forEach(function (f) {
            html += '<form method="post" action="' + FV.route('admin.attachments.destroy', f.id) + '" id="delete-file-' + f.id + '" data-confirm="' + t('Delete this file?') + '" hidden>' + X.method('DELETE') + '</form>';
        });
        html += '<div class="portal-card-body portal-card-end">';
        if (exists) {
            html += '<div class="portal-files pdf-buttons">' +
                '<a class="btn" href="' + FV.route(mod.routeName('contract.pdf'), item.id) + '" data-pdf>' + FV.icon('file-pen-line', 14) + ' ' + t('Contract PDF') + '</a>' +
                '<a class="btn" href="' + FV.route(mod.routeName('contract'), item.id) + '" target="_blank">' + FV.icon('file-text', 14) + ' ' + t('Contract') + '</a>' +
                '<a class="btn" href="' + FV.route(mod.routeName('print'), item.id) + '" target="_blank">' + FV.icon('printer', 14) + ' ' + t('Certificate') + '</a></div>';
        }
        if (withHolat) html += O.holat(mod, item);
        html += '<div class="portal-actions portal-bottom"><a class="btn btn-fill-danger" href="' + back + '">' + t('Cancel') + '</a>' +
            (canEdit ? '<button class="btn btn-success" type="submit" form="object-form">' + t('Save') + '</button>' : '') +
            (finish ? '<form method="post" action="' + FV.route(mod.routeName('workflow'), item.id) + '"><input type="hidden" name="action" value="submitted">' +
                '<button class="btn btn-info" type="submit">' + t('Finish the valuation') + '</button></form>' : '') +
            reasons.map(function (r) {
                return '<details class="portal-reason"><summary class="btn ' + r[3] + '">' + FV.icon(r[2], 14) + ' ' + e(r[1]) + '</summary>' +
                    '<form method="post" action="' + FV.route(mod.routeName('workflow'), item.id) + '" class="approval-reason"><input type="hidden" name="action" value="' + r[0] + '">' +
                    '<input class="input input-sm" name="comment" required maxlength="2000" placeholder="' + t('Reason') + '" aria-label="' + e(r[1]) + ': ' + t('Reason') + '">' +
                    '<button class="btn btn-sm ' + r[3] + '" type="submit">' + t('Confirm') + '</button></form></details>';
            }).join('') +
            (exists && FV.can('delete-records') ? '<form method="post" action="' + FV.route(mod.routeName('destroy'), item.id) + '" class="portal-delete" data-confirm="' + t('Delete this record? It can be restored by an administrator.') + '">' + X.method('DELETE') +
                '<button class="btn btn-danger btn-icon" type="submit" title="' + t('Delete') + '" aria-label="' + t('Delete') + '">' + FV.icon('trash-2', 16) + '</button></form>' : '') +
            '</div></div></section></div>';

        return { title: mod.portalTitle(item), nav: mod.nav(), icon: mod.icon(), content: html };
    }

    /* ------------------------------------------------------------------ */
    /* admin/objects/form and show (modules without the portal)            */
    /* ------------------------------------------------------------------ */

    function statuses(item) {
        var all = FV.Enum.ValuationStatus.options();
        return FV.can('finalize-valuations') ? all : all.filter(function (o) { return o[0] !== 'completed'; });
    }

    function form(mod, item) {
        var exists = !!item.id, c = context(mod, item), P = S[mod.slug];
        var title = exists ? FV.titleOf(mod.table, item) : FV.__('New') + ': ' + mod.singular().toLowerCase();
        var back = exists ? FV.route(mod.routeName('show'), item.id) : FV.route(mod.routeName('index'), mod.routeParams(item));
        var applied = list(FV.old('approaches', item.approaches || [])).map(String);
        var html = '<form method="post" class="form-layout" data-object-form action="' + (exists ? FV.route(mod.routeName('update'), item.id) : FV.route(mod.routeName('store'))) + '">' +
            (exists ? X.method('PUT') : '') +
            (FV.errors.any() ? '<div class="toast toast-error" role="alert">' + FV.icon('triangle-alert', 18) + ' ' + t('Please correct the highlighted fields.') + '</div>' : '') +
            X.card({ title: FV.__('Main information'), icon: 'file-text' }, '<div class="form-grid">' + P.fields(item, c) + '</div>') +
            X.card({ title: FV.__('Location'), icon: 'map-pin' }, '<div class="form-grid">' +
                X.select({ name: 'region_id', label: FV.__('Region'), options: FV.Region.options(), value: item.region_id, placeholder: '—', span: 4, attrs: 'data-region-select' }) +
                X.select({ name: 'district_id', label: FV.__('District / city'), options: c.districts, value: item.district_id, placeholder: '—', span: 4, attrs: 'data-district-select' }) +
                X.field({ name: 'address', label: FV.__('Address'), value: item.address, span: 4, attrs: 'placeholder="' + t('Street, house, apartment') + '"' }) + '</div>') +
            X.card({ title: FV.__('Persons'), icon: 'users' }, O.persons(c.personRows)) +
            (mod.slug === 'damage-cases' ? damageCalc(item) : '');
        var valuation = X.select({ name: 'purpose', label: FV.__('Purpose of valuation'), options: FV.Enum.ValuationPurpose.options(), value: item.purpose, placeholder: '—', span: 6 }) +
            X.field({ name: 'valuation_date', type: 'date', label: FV.__('Valuation date'), value: day(item.valuation_date), span: 3 }) +
            X.field({ name: 'inspection_date', type: 'date', label: FV.__('Inspection date'), value: day(item.inspection_date), span: 3 });
        if (mod.usesApproaches()) {
            valuation += '<p class="form-section-title">' + t('Approaches applied') + '</p>' + Approach.options().map(function (o) {
                return '<div class="field span-4" data-approach><label class="check"><input type="checkbox" name="approaches[]" value="' + o[0] + '"' + (applied.indexOf(o[0]) >= 0 ? ' checked' : '') + ' data-approach-toggle>' +
                    '<span class="check-box">' + FV.icon('check', 14) + '</span><span>' + e(o[1]) + '</span></label>' +
                    X.field({ name: 'value_' + o[0], value: item['value_' + o[0]], money: true, suffix: FV.__('sum'), span: 12, attrs: 'placeholder="' + t('Value by this approach') + '" data-approach-value' }) + '</div>';
            }).join('') +
                X.field({ name: 'market_value', label: FV.__('Market value (final)'), value: item.market_value, money: true, suffix: FV.__('sum'), span: 6 });
        }
        html += X.card({ title: mod.usesApproaches() ? FV.__('Valuation') : FV.__('Assessment'), icon: 'scale' }, '<div class="form-grid">' + valuation + '</div>') +
            X.card({ title: FV.__('Contract and report'), icon: 'file-check' }, '<div class="form-grid">' +
                X.field({ name: 'contract_number', label: FV.__('Contract number'), value: item.contract_number, span: 3, attrs: exists ? '' : 'placeholder="' + e(FV.DocumentNumber.next('contract')) + '"' }) +
                X.field({ name: 'contract_date', type: 'date', label: FV.__('Contract date'), value: day(item.contract_date), span: 3 }) +
                X.field({ name: 'service_fee', label: FV.__('Service fee'), value: item.service_fee, money: true, suffix: FV.__('sum'), span: 3 }) +
                X.field({ name: 'paid_amount', label: FV.__('Paid'), value: item.paid_amount, money: true, suffix: FV.__('sum'), span: 3 }) +
                X.field({ name: 'report_number', label: FV.__('Report number'), value: item.report_number, span: 4 }) +
                X.select({ name: 'status', label: FV.__('Status'), options: statuses(item), value: item.status, span: 4, required: true }) +
                X.select({ name: 'appraiser_id', label: FV.__('Appraiser'), options: appraisers(), value: item.appraiser_id, placeholder: '—', span: 4 }) + '</div>') +
            '<div class="card form-actions"><a class="btn btn-ghost" href="' + back + '">' + t('Cancel') + '</a>' +
            '<button class="btn btn-primary" type="submit">' + FV.icon('check', 16) + ' ' + t('Save') + '</button></div></form>';
        return { title: title, subtitle: exists ? FV.__('Editing') : mod.title(), nav: mod.nav(), icon: mod.icon(), back: back, content: html };
    }

    /* objects/_workflow */
    function workflowCard(mod, item) {
        var status = item.status;
        var step = function (a) { return FV.Obj.currentStep(mod.table, item, a); };
        var submitted = step('submitted'), approved = step('approved'), accepted = step('accepted');
        var route = FV.route(mod.routeName('workflow'), item.id);
        var canFinalize = FV.can('finalize-valuations'), canApprove = FV.can('approve-valuations');
        var appraiser = item.appraiser_id ? FV.DB.find('users', item.appraiser_id) : null;
        var stages = [
            [FV.__('The appraiser submitted the report'), submitted, appraiser ? appraiser.name : null],
            [FV.__('The director approved the report'), approved, null],
            [FV.__('The customer signed the act'), accepted, null]
        ];
        var completedDirectly = !approved && status === 'completed';
        var withReason = [];
        if (canFinalize) {
            if (status === 'review' && canApprove) withReason.push(['returned', FV.__('Return for correction'), 'undo-2', '']);
            if (status === 'completed' && canApprove) withReason.push(['reopened', FV.__('Revaluate'), 'refresh-cw', '']);
            if (status !== 'completed' && status !== 'cancelled') withReason.push(['cancelled', FV.__('Cancel the valuation'), 'circle-x', 'btn-danger']);
        }
        var userName = function (s) { var u = s.user_id ? FV.DB.find('users', s.user_id) : null; return u ? u.name : '—'; };
        var html = '<ol class="approval">' + stages.map(function (s, i) {
            var done = !!s[1] || (i === 1 && completedDirectly);
            return '<li' + (done ? ' class="is-done"' : '') + '><span class="approval-mark">' + FV.icon(done ? 'check' : 'hourglass', 14) + '</span><div><strong>' + e(s[0]) + '</strong><small>' +
                (s[1] ? e(F.datetime(s[1].created_at)) + ' · ' + e(userName(s[1])) : done ? t('Completed without approval') + ' · ' + e(F.datetime(item.completed_at)) : t('Not yet') + (s[2] ? ' · ' + e(s[2]) : '') + ' ') +
                '</small></div></li>';
        }).join('') + '</ol>' + O.workflowActions(mod, item);
        if (withReason.length) {
            html += '<details class="approval-more"><summary>' + t('Return, revaluate or cancel') + '</summary>' + withReason.map(function (r) {
                return '<form method="post" action="' + route + '" class="approval-reason"><input type="hidden" name="action" value="' + r[0] + '">' +
                    '<input class="input input-sm" name="comment" required maxlength="2000" placeholder="' + t('Reason') + '" aria-label="' + e(r[1]) + ': ' + t('Reason') + '">' +
                    '<button class="btn btn-sm ' + r[3] + '" type="submit">' + FV.icon(r[2], 14) + ' ' + e(r[1]) + '</button></form>';
            }).join('') + '</details>';
        }
        var steps = FV.Obj.steps(mod.table, item).slice().reverse();
        html += '<div class="approval-history"><div class="approval-history-head"><strong>' + t('History') + '</strong><span class="muted">' + t('Time spent') + ': ' + e(FV.Obj.timeSpent(mod.table, item)) + '</span></div>' +
            (steps.length ? '<table class="table table-compact"><tbody>' + steps.map(function (s) {
                return '<tr><td class="nowrap">' + e(F.datetime(s.created_at)) + '</td><td>' + e(userName(s)) + '</td><td><strong>' + e(FV.stepLabel(s.action)) + '</strong>' +
                    (s.comment ? '<span class="cell-sub">' + e(s.comment) + '</span>' : '') + '</td></tr>';
            }).join('') + '</tbody></table>' : '<p class="muted">' + t('No approval steps yet.') + '</p>') + '</div>';
        return X.card({ title: FV.__('Status and approval'), icon: 'badge-check', actions: X.status(status) }, html);
    }

    /* objects/_activity */
    function activityCard(table, item, limit) {
        var list = FV.Activity.of(table, item).filter(function (a) { return a.event !== 'viewed'; }).slice(0, limit || 15);
        if (!list.length) return '';
        return X.card({ title: FV.__('History'), icon: 'history' }, '<ul class="timeline">' + list.map(function (a) {
            var changes = a.event === 'updated' && a.changes && typeof a.changes === 'object' ? Object.keys(a.changes) : [];
            var u = a.user_id ? FV.DB.find('users', a.user_id) : null;
            return '<li><strong>' + e(FV.Activity.eventLabel(a.event)) + '</strong><small>' + e(F.datetime(a.created_at)) + ' · ' + e(u ? u.name : FV.__('System')) + '</small>' +
                (changes.length ? '<ul class="change-list">' + changes.slice(0, 4).map(function (f) { return '<li><b>' + e(FV.FieldNames.label(f)) + '</b></li>'; }).join('') +
                    (changes.length > 4 ? '<li>+' + (changes.length - 4) + '</li>' : '') + '</ul>' : '') + '</li>';
        }).join('') + '</ul>');
    }
    O.activityCard = activityCard;
    /** The facts of an object (the module's facts()): [label, value] pairs. */
    O.facts = function (mod, item) { return S[mod.slug] ? S[mod.slug].facts(item) : []; };

    function showPage(mod, item) {
        var P = S[mod.slug];
        var canEdit = FV.can('edit-valuation', item);
        var values = FV.Obj.approachList(item).map(function (a) { return [Approach.label(a), item['value_' + a]]; }).filter(function (v) { return has(v[1]); });
        var maxValue = Math.max(1, Math.max.apply(null, values.map(function (v) { return Number(v[1]); }).concat([0])));
        var usd = FV.Currency.toUsd(item.market_value);
        var actions = '<a class="btn" href="' + FV.route(mod.routeName('print'), item.id) + '" target="_blank">' + FV.icon('printer', 16) + ' ' + t('Certificate') + '</a>' +
            '<a class="btn" href="' + FV.route(mod.routeName('contract'), item.id) + '" target="_blank">' + FV.icon('file-pen-line', 16) + ' ' + t('Contract and invoice') + '</a>' +
            (canEdit ? '<a class="btn btn-primary" href="' + FV.route(mod.routeName('edit'), item.id) + '">' + FV.icon('pencil', 16) + ' ' + t('Edit') + '</a>' : '') +
            (FV.can('delete-records') ? '<form method="post" action="' + FV.route(mod.routeName('destroy'), item.id) + '" data-confirm="' + t('Delete this record? It can be restored by an administrator.') + '">' + X.method('DELETE') +
                '<button class="btn btn-danger btn-icon" type="submit" title="' + t('Delete') + '" aria-label="' + t('Delete') + '">' + FV.icon('trash-2', 16) + '</button></form>' : '');
        var facts = P.facts(item).filter(function (f) { return FV.filled(f[1]); }).map(function (f) { return X.detail(f[0], f[1], { wide: String(f[1]).length > 60 }); }).join('') +
            X.detail(FV.__('Location'), FV.Obj.locationLine(item), { wide: true });
        var persons = FV.Obj.clients(mod.table, item);
        var personsHtml = persons.length ? '<ul class="mini-list">' + persons.map(function (p) {
            var cl = p.client, legal = FV.Client.isLegal(cl);
            return '<li><span class="mini-icon" style="--c: var(' + (legal ? '--c-violet' : '--c-sky') + ')">' + FV.icon(legal ? 'building-2' : 'user', 18) + '</span>' +
                '<div class="grow"><a href="' + FV.route('admin.clients.show', cl.id) + '">' + e(FV.Client.title(cl)) + '</a>' +
                '<small>' + e([FV.Client.document(cl), cl.phone ? F.phone(cl.phone) : null].filter(FV.filled).join(' · ')) + '</small></div>' +
                '<span class="badge badge-brand">' + e(FV.Enum.PersonRole.label(p.role)) + '</span></li>';
        }).join('') + '</ul>' : X.empty({ icon: 'users', title: FV.__('No persons linked') });
        var appraiser = item.appraiser_id ? FV.DB.find('users', item.appraiser_id) : null;
        var creator = item.created_by ? FV.DB.find('users', item.created_by) : null;
        var debt = Math.max(0, Number(item.service_fee) - Number(item.paid_amount || 0));
        var contractLine = ((item.contract_number || '') + (item.contract_date ? ' · ' + F.date(item.contract_date) : '')).replace(/^[ ·]+|[ ·]+$/g, '');

        var html = '<div class="grid grid-main"><div class="stack">' +
            X.card({ title: FV.__('Object details'), icon: 'file-text', actions: X.status(item.status) }, '<dl class="details">' + facts + '</dl>') +
            X.card({ title: FV.__('Persons'), icon: 'users', flush: true }, personsHtml) +
            O.documents(mod.table, item) +
            (item.notes ? X.card({ title: FV.__('Notes'), icon: 'message-circle' }, '<p style="white-space: pre-line">' + e(item.notes) + '</p>') : '') +
            '</div><aside class="stack"><div class="hero-card"><p class="label">' + t(mod.usesApproaches() ? 'Market value' : 'Total damage') + '</p>' +
            '<p class="value">' + (has(item.market_value) ? e(F.money(item.market_value)) : '—') + '</p>' +
            (usd ? '<p class="sub">≈ ' + e(F.number(usd)) + ' USD · ' + t('at the Central Bank rate') + '</p>' : '') +
            '<div class="split"><div class="split-row"><span>' + t('Valuation date') + '</span><strong>' + e(F.date(item.valuation_date)) + '</strong></div>' +
            '<div class="split-row"><span>' + t('Purpose') + '</span><strong>' + e(item.purpose ? FV.Enum.ValuationPurpose.label(item.purpose) : '—') + '</strong></div></div></div>' +
            X.card({ title: FV.__('PDF files'), icon: 'download' }, '<div class="pdf-buttons">' +
                '<a class="btn btn-sm" href="' + FV.route(mod.routeName('contract.pdf'), { id: item.id, qr: 1 }) + '" data-pdf>' + FV.icon('qr-code', 14) + ' ' + t('Contract PDF with QR codes') + '</a>' +
                '<a class="btn btn-sm" href="' + FV.route(mod.routeName('contract.pdf'), item.id) + '" data-pdf>' + FV.icon('file-pen-line', 14) + ' ' + t('Contract PDF') + '</a></div>') +
            workflowCard(mod, item);
        if (mod.usesApproaches()) {
            html += X.card({ title: FV.__('Approaches'), icon: 'scale' }, values.length
                ? '<div class="approach-bars">' + values.map(function (v) {
                    return '<div><div class="approach-bar-head"><span>' + e(v[0]) + '</span><span class="num">' + e(F.money(v[1])) + '</span></div>' +
                        '<div class="approach-bar-track"><div class="approach-bar-fill" style="width: ' + FV.round(Number(v[1]) / maxValue * 100, 1) + '%"></div></div></div>';
                }).join('') + '</div>'
                : '<div class="chips">' + (FV.Obj.approachList(item).length ? FV.Obj.approachList(item).map(function (a) { return '<span class="chip">' + e(Approach.label(a)) + '</span>'; }).join('')
                    : '<span class="muted">' + t('Approaches are not specified') + '</span>') + '</div>');
        }
        html += X.card({ title: FV.__('Contract and report'), icon: 'file-check' }, '<dl class="details" style="grid-template-columns: 1fr">' +
            X.detail(FV.__('Appraiser'), appraiser ? appraiser.name : null) +
            X.detail(FV.__('Contract'), contractLine) +
            X.detail(FV.__('Service fee'), has(item.service_fee) ? F.money(item.service_fee) : null) +
            (Number(item.service_fee) > 0 ? X.detail(FV.__('Paid'), F.money(Number(item.paid_amount || 0))) +
                '<div class="detail"><dt>' + t('Debt') + '</dt><dd>' + (debt > 0 ? '<span class="badge badge-warning">' + e(F.money(debt)) + '</span>' : '<span class="badge badge-success">' + t('Paid in full') + '</span>') + '</dd></div>' : '') +
            X.detail(FV.__('Inspection date'), item.inspection_date ? F.date(item.inspection_date) : null) +
            X.detail(FV.__('Completed'), item.completed_at ? F.datetime(item.completed_at) : null) +
            X.detail(FV.__('Created'), F.datetime(item.created_at) + (creator ? ' · ' + creator.name : '')) + '</dl>') +
            activityCard(mod.table, item) + '</aside></div>';
        return {
            title: FV.titleOf(mod.table, item), subtitle: mod.singular(), nav: mod.nav(), icon: mod.icon(),
            back: FV.route(mod.routeName('index'), mod.routeParams(item)), actions: actions, content: html
        };
    }

    /* ------------------------------------------------------------------ */
    /* ValuationController                                                 */
    /* ------------------------------------------------------------------ */

    function districtRule(input) {
        return function (key, value, fail) {
            if (!has(value)) return;
            var d = FV.DB.find('districts', value);
            if (!d || String(d.region_id) !== String(input.region_id)) fail();
        };
    }
    function clientRule(key, value, fail) {
        if (!has(value)) return;
        var c = FV.DB.find('clients', value);
        if (!c || !FV.Tenant.owns(c)) fail();
    }
    function appraiserRule(item) {
        return function (key, value, fail) {
            if (!has(value)) return;
            if (item && String(item.appraiser_id) === String(value)) return;
            var u = FV.DB.find('users', value);
            if (!u || !u.is_active || ['admin', 'appraiser'].indexOf(u.role) < 0 || (u.organization_id || null) !== FV.Tenant.id()) fail();
        };
    }
    function canComplete(item) {
        if (item && item.status === 'completed') return true;
        return FV.can(FV.bool(FV.Setting.get('require_approval')) ? 'approve-valuations' : 'finalize-valuations');
    }
    function fileRule(key, file, fail) {
        if (!(file instanceof File)) { fail(FV.validationMessage('file', { attribute: FV.__('File') })); return; }
        var ext = FV.fileExt(file);
        if (MIMES.indexOf(ext) < 0) fail(FV.validationMessage('mimes', { attribute: FV.__('File'), values: MIMES.join(', ') }));
        else if (file.size / 1024 > MAX_KB) fail(FV.validationMessage('max.file', { attribute: FV.__('File'), max: MAX_KB }));
    }

    function baseRules(input, item) {
        var money = ['nullable', 'numeric', 'min:0', 'max:9999999999999999'];
        var statuses = FV.Enum.ValuationStatus.cases.filter(function (s) { return s !== 'completed' || canComplete(item); });
        return {
            region_id: ['nullable', 'integer', 'exists:regions'],
            district_id: ['nullable', 'integer', districtRule(input)],
            address: ['nullable', 'string', 'max:255'],
            purpose: ['nullable', 'in:' + FV.Enum.ValuationPurpose.cases.join(',')],
            approaches: ['nullable', 'array'],
            'approaches.*': ['in:' + Approach.cases.join(',')],
            value_cost: money, value_comparative: money, value_income: money, market_value: money,
            valuation_date: ['nullable', 'date'],
            inspection_date: ['nullable', 'date'],
            contract_number: ['nullable', 'string', 'max:60'],
            contract_date: ['nullable', 'date'],
            service_fee: ['nullable', 'numeric', 'min:0', 'max:999999999999'],
            paid_amount: ['nullable', 'numeric', 'min:0', 'max:999999999999'],
            report_number: ['nullable', 'string', 'max:60'],
            status: ['required', 'in:' + statuses.join(',')],
            appraiser_id: ['nullable', 'integer', appraiserRule(item)],
            notes: ['nullable', 'string', 'max:5000'],
            persons: ['nullable', 'array', 'max:20'],
            'persons.*.client_id': ['nullable', 'integer', clientRule],
            'persons.*.role': ['nullable', 'in:' + FV.Enum.PersonRole.cases.join(',')],
            owner_id: ['sometimes', 'required', 'integer', clientRule],
            documents: ['nullable', 'array'],
            'documents.*': ['array', 'max:20'],
            'documents.*.*': [fileRule]
        };
    }

    function attributeNames(mod) {
        return Object.assign({
            district_id: FV.__('District'), market_value: FV.__('Market value'), status: FV.__('Status'), owner_id: FV.__('Owner of the property'),
            purpose: FV.__('Purpose of valuation'), appraiser_id: FV.__('Appraiser'), 'documents.*.*': FV.__('File')
        }, S[mod.slug].names());
    }

    function validated(mod, input, item) {
        MONEY_FIELDS.concat(S[mod.slug].numeric).forEach(function (k) { if (own(input, k)) input[k] = normalize(input[k]); });
        if (own(input, 'owner_id')) {
            var others = list(input.persons).filter(function (p) { return p && typeof p === 'object' && FV.filled(p.client_id); });
            input.persons = (FV.filled(input.owner_id) ? [{ client_id: input.owner_id, role: 'owner' }] : []).concat(others);
        }
        if (own(input, 'approaches')) input.approaches = list(input.approaches).filter(FV.filled);
        if (own(input, 'documents') && input.documents && typeof input.documents === 'object') {
            Object.keys(input.documents).forEach(function (k) {
                input.documents[k] = list(input.documents[k]).filter(function (f) { return f instanceof File && (f.name || f.size); });
                if (!input.documents[k].length) delete input.documents[k];
            });
        }
        var rules = Object.assign(baseRules(input, item), S[mod.slug].rules(input, item));
        if (own(input, 'owner_id')) {
            S[mod.slug].portalRequired.forEach(function (k) {
                rules[k] = ['required'].concat(rules[k].filter(function (x) { return x !== 'nullable' && x !== 'sometimes'; }));
            });
            if (!own(input, 'status')) input.status = (item && item.status) || 'new';
        }
        return FV.validate(input, rules, attributeNames(mod));
    }

    function cast(attrs) {
        INTEGER_COLUMNS.forEach(function (k) { if (own(attrs, k)) attrs[k] = has(attrs[k]) && FV.isNumeric(attrs[k]) ? parseInt(attrs[k], 10) : null; });
        NUMBER_COLUMNS.forEach(function (k) { if (own(attrs, k)) attrs[k] = has(attrs[k]) && FV.isNumeric(attrs[k]) ? Number(attrs[k]) : null; });
        ['valuation_date', 'inspection_date', 'contract_date', 'incident_date'].forEach(function (k) {
            if (own(attrs, k)) attrs[k] = has(attrs[k]) ? FV.date.str(FV.date.parse(attrs[k])) : null;
        });
        return attrs;
    }

    /** DamageCase::syncItems and recalculate */
    function syncItems(item, rows) {
        var all = FV.DB.table('damage_case_items');
        for (var i = all.length - 1; i >= 0; i--) if (all[i].damage_case_id === item.id) all.splice(i, 1);
        list(rows).forEach(function (line, i) {
            if (!line || !FV.Enum.DamageItemType.has(line.type) || !FV.filled(line.name)) return;
            var quantity = Number(line.quantity === undefined || line.quantity === null || line.quantity === '' ? 1 : line.quantity) || 1;
            var labor = line.type === 'labor';
            var hours = labor ? Number(line.hours || 0) : null;
            var price = Number(line.unit_price || 0);
            FV.DB.insert('damage_case_items', {
                damage_case_id: item.id, type: line.type, name: line.name, operation: line.operation || null, quantity: quantity, hours: hours, unit_price: price,
                amount: FV.round(labor ? hours * price * quantity : quantity * price, 2), sort: i
            }, { noSave: true, quiet: true });
        });
        var sums = {};
        lines(item).forEach(function (l) { sums[l.type] = (sums[l.type] || 0) + Number(l.amount || 0); });
        var parts = sums.part || 0, wear = FV.round(parts * Number(item.wear_percent || 0) / 100, 2);
        var totals = {
            parts_total: parts, wear_total: wear, small_parts_total: sums.small_part || 0, labor_total: sums.labor || 0,
            paint_total: sums.paint || 0, other_total: sums.other || 0
        };
        totals.market_value = FV.round(parts - wear + totals.small_parts_total + totals.labor_total + totals.paint_total + totals.other_total + Number(item.commodity_loss || 0), 2);
        FV.DB.update('damage_cases', item, totals, { quiet: true });
    }

    function persist(mod, item, data) {
        var attrs = except(data, ['persons', 'owner_id', 'documents', 'items']);
        var persons = data.persons || [];
        if (mod.slug === 'damage-cases') {
            attrs.approaches = ['cost'];
            if (!has(attrs.commodity_loss)) attrs.commodity_loss = 0;
        }
        attrs.approaches = (attrs.approaches || []).slice();
        Approach.cases.forEach(function (a) { if (attrs.approaches.indexOf(a) < 0) attrs['value_' + a] = null; });
        if (!item && !has(attrs.contract_number)) {
            attrs.contract_number = FV.DocumentNumber.next('contract');
            if (!has(attrs.contract_date)) attrs.contract_date = FV.date.str(FV.date.today());
        }
        cast(attrs);
        if (item) FV.DB.update(mod.table, item, attrs); else item = FV.DB.insert(mod.table, attrs);
        FV.Obj.syncPersons(mod.table, item, persons);
        if (mod.slug === 'damage-cases') syncItems(item, data.items || []);
        return item;
    }

    /** Files chosen in the boxes of the documents, each box of its kind. */
    function keepDocuments(mod, item, data) {
        var jobs = [], names = [];
        Object.keys(data.documents || {}).forEach(function (kind) {
            if (!FV.DocumentKind.has(kind)) return;
            list(data.documents[kind]).forEach(function (f) {
                if (f instanceof File) { jobs.push(FV.Attachment.keep(mod.table, item, f, kind)); names.push(f.name); }
            });
        });
        return Promise.all(jobs).then(function () { if (names.length) FV.Activity.record('uploaded', mod.table, item, { files: names }); });
    }

    function newItem(mod) {
        var u = FV.Auth.user();
        var item = { status: 'new', valuation_date: FV.date.str(FV.date.clock()), appraiser_id: u && u.role === 'appraiser' ? u.id : null, approaches: [] };
        S[mod.slug].newItem(item);
        return item;
    }

    ['assets', 'vehicles', 'damage-cases', 'other-assets'].forEach(function (slug) {
        var mod = M[slug];
        function find(id) { return O.find(mod, id); }
        function show(item) {
            FV.Activity.recordView(mod.table, item);
            return mod.usesPortal() ? portal(mod, item) : showPage(mod, item);
        }

        FV.on('GET', mod.routeName('create'), function () {
            var item = newItem(mod);
            return mod.usesPortal() ? portal(mod, item) : form(mod, item);
        });
        FV.on('POST', mod.routeName('store'), function (p, input) {
            var data = validated(mod, input, null);
            var item = persist(mod, null, data);
            return keepDocuments(mod, item, data).then(function () {
                return FV.redirect(FV.route(mod.routeName('show'), item.id)).with('status', FV.__('Saved.'));
            });
        });
        FV.on('GET', mod.routeName('edit'), function (p) {
            var item = find(p.id);
            FV.authorize('edit-valuation', item);
            return mod.usesPortal() ? show(item) : form(mod, item);
        });
        FV.on('GET', mod.routeName('show'), function (p) { return show(find(p.id)); });
        FV.on('PUT', mod.routeName('update'), function (p, input) {
            var item = find(p.id);
            FV.authorize('edit-valuation', item);
            var data = validated(mod, input, item);
            persist(mod, item, data);
            return keepDocuments(mod, item, data).then(function () {
                return FV.redirect(FV.route(mod.routeName('show'), item.id)).with('status', FV.__('Changes saved.'));
            });
        });
    });

    /** The registration certificate is read by the AI of the server; a browser has none. */
    FV.on('POST', 'admin.vehicles.tech-passport', function (p, input) {
        FV.throttle('vehicles.tech-passport', 10, 1);
        var item = O.find(M.vehicles, p.id);
        FV.authorize('edit-valuation', item);
        input.files = list(input.files).filter(function (f) { return f instanceof File; });
        FV.validate(input, {
            files: ['required', 'array', 'min:1', 'max:2'],
            'files.*': ['file', function (k, f, fail) {
                var ext = FV.fileExt(f);
                if (['jpg', 'jpeg', 'png', 'webp', 'pdf'].indexOf(ext) < 0) fail(FV.validationMessage('mimes', { attribute: FV.__('File'), values: 'jpg, jpeg, png, webp, pdf' }));
                else if (f.size / 1024 > 10240) fail(FV.validationMessage('max.file', { attribute: FV.__('File'), max: 10240 }));
            }]
        }, { files: FV.__('Photo of the registration certificate') });
        var back = FV.route('admin.vehicles.show', item.id) + '#object-data';
        if (!FV.Server.documents()) return FV.redirect(back).with('error', FV.__('Reading documents needs an AI key (ANTHROPIC_API_KEY in .env).'));

        var files = input.files;
        return FV.DocumentData.files(files.map(function (f) { return { name: f.name, mime: f.type || (FV.fileExt(f) === 'pdf' ? 'application/pdf' : 'image/jpeg'), blob: f }; }))
            .then(FV.Server.readDocuments)
            .then(function (read) {
                return files.reduce(function (chain, f) {
                    return chain.then(function () { return FV.Attachment.keep(M.vehicles.table, item, f, 'technical_passport'); });
                }, Promise.resolve()).then(function () {
                    var fields = {};
                    CERTIFICATE_FIELDS.forEach(function (k) { var v = (read.vehicle || {})[k]; if (v !== null && v !== undefined && v !== '') fields[k] = v; });
                    FV.Activity.record('documents_read', M.vehicles.table, item, { files: files.map(function (f) { return f.name; }), fields: Object.keys(fields) });
                    if (!Object.keys(fields).length) return FV.redirect(back).with('error', FV.__('Nothing was read from the photo. Take a clearer photo of the registration certificate.'));
                    return FV.redirect(back).withInput(fields).with('status', FV.__('The registration certificate has been read: check the data and save.'));
                });
            }, function (err) {
                console.error(err);
                return FV.redirect(back).with('error', FV.__('The documents could not be read: :reason', { reason: FV.Server.reason(err).slice(0, 200) }));
            });
    });

    var CERTIFICATE_FIELDS = ['brand', 'model', 'year_made', 'color', 'plate_number', 'vin', 'engine_number', 'chassis_number',
        'tech_passport', 'body_type', 'engine_volume', 'fuel_type'];

    FV.ValuationPages = { portal: portal, form: form, show: showPage, workflowCard: workflowCard, activityCard: activityCard, modules: S };
})();
