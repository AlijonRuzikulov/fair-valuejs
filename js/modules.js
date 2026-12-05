/*
 * Modullar: har bir bo‘limning maydonlari, ro‘yxat ustunlari va filtrlari.
 * Umumiy sahifalar (js/pages/crud.js) shu ta’riflar asosida chiziladi.
 */
(function () {
    'use strict';

    var FV = window.FV;
    var e = function (s) { return FV.e(s); };

    /* ---------------- Ma’lumotnomalar (fair-value: app/Enums) ---------------- */

    FV.STATUSES = [['new', 'Yangi'], ['in_progress', 'Jarayonda'], ['review', 'Tasdiqlashda'], ['completed', 'Yakunlangan'], ['cancelled', 'Bekor qilingan']];
    FV.PURPOSES = [
        ['collateral', 'Bank krediti uchun garov'], ['sale', 'Oldi-sotdi'], ['notary', 'Notarial harakatlar (meros, hadya)'],
        ['court', 'Sud uchun'], ['insurance', 'Sug‘urta'], ['charter_capital', 'Ustav kapitaliga kiritish'],
        ['accounting', 'Buxgalteriya hisobi va balans'], ['lease', 'Ijara'], ['compensation', 'Olib qo‘yilgan mulk uchun kompensatsiya'],
        ['damage', 'Zararni aniqlash'], ['zero_privatization', 'Nol qiymatda xususiylashtirish'], ['liquidation', 'Tugatish qiymati'],
        ['investment', 'Investitsiya qiymatini aniqlash'], ['privatization', 'Xususiylashtirish'], ['business', 'Biznes qiymatini aniqlash'],
        ['balance', 'Balansga qabul qilish'], ['inheritance', 'Meros'], ['tax', 'Soliqqa tortish'], ['other', 'Boshqa']
    ];
    FV.ROLES = [['admin', 'Administrator'], ['appraiser', 'Baholovchi'], ['operator', 'Operator']];
    FV.APPROACHES = [['cost', 'Xarajat yondashuvi', 'value_cost'], ['comparative', 'Qiyosiy yondashuv', 'value_comparative'], ['income', 'Daromad yondashuvi', 'value_income']];
    FV.RE_KINDS = [['nonresidential', 'Noturar joy'], ['residential', 'Turar joy']];
    FV.CLIENT_TYPES = [['individual', 'Jismoniy shaxs'], ['legal', 'Yuridik shaxs']];
    FV.ASSET_CATEGORIES = [
        ['equipment', 'Asbob-uskunalar'], ['machinery', 'Dastgohlar va ishlab chiqarish liniyalari'], ['special_vehicles', 'Maxsus texnika'],
        ['agricultural', 'Qishloq xo‘jaligi texnikasi'], ['computers', 'Kompyuter va ofis texnikasi'], ['furniture', 'Mebel va inventar'],
        ['goods', 'Tovar-moddiy zaxiralar'], ['other', 'Boshqa']
    ];
    FV.OTHER_CATEGORIES = [
        ['business', 'Biznes (korxona)'], ['shares', 'Aksiyalar va ulushlar'], ['intangible', 'Nomoddiy aktivlar'],
        ['land_rights', 'Yerdan foydalanish huquqi'], ['unfinished_construction', 'Qurilishi tugallanmagan obyektlar'],
        ['livestock', 'Chorva va ko‘chatlar'], ['jewelry', 'Zargarlik buyumlari va san’at asarlari'], ['other', 'Boshqa']
    ];
    FV.FUEL = [['petrol', 'Benzin'], ['petrol_methane', 'Benzin/metan'], ['petrol_propane', 'Benzin/propan'], ['diesel', 'Dizel'], ['hybrid', 'Gibrid'], ['electric', 'Elektr']];
    FV.TRANSMISSION = [['manual', 'Mexanik'], ['automatic', 'Avtomat'], ['robot', 'Robot'], ['cvt', 'Variator']];
    FV.CONDITIONS = [['new', 'Yangi'], ['very_good', 'Juda yaxshi'], ['good', 'Yaxshi'], ['fair', 'Qoniqarli'], ['poor', 'Qoniqarsiz'], ['emergency', 'Avariya holatida']];
    FV.WALLS = ['Pishiq g‘isht', 'Xom g‘isht', 'Panel beton', 'Monolit beton', 'Gazoblok', 'Shlakoblok', 'Yog‘och', 'Metall', 'Sendvich panel', 'Aralash'];
    FV.RE_FEATURES = [['electricity', 'Elektr'], ['gas', 'Gaz'], ['water', 'Ichimlik suvi'], ['sewerage', 'Kanalizatsiya'], ['heating', 'Isitish'], ['hot_water', 'Issiq suv'], ['phone', 'Telefon'], ['internet', 'Internet']];
    FV.USE_RES = ['Ko‘p qavatli turar joy', 'Xususiy turar joy'];
    FV.USE_NON = ['Ishlab chiqarish', 'Maxsus bino', 'Ofis', 'Omborxona', 'Savdo', 'Umumiy ovqatlanish binosi', 'Xizmat ko‘rsatish binosi', 'Dam olish bazasi', 'Ferma', 'Issiqxona', 'Boshqa'];
    FV.DAMAGE_TYPES = [['part', 'Ehtiyot qismlar'], ['small_part', 'Kichik ehtiyot qismlar'], ['labor', 'Ta’mirlash ishlari'], ['paint', 'Bo‘yoq materiallari'], ['other', 'Boshqa xarajatlar']];
    FV.OPERATIONS = [['replace', 'Almashtirish'], ['repair', 'Ta’mirlash'], ['paint', 'Bo‘yash'], ['remove_install', 'Yechish / o‘rnatish'], ['diagnostics', 'Diagnostika va sozlash']];
    FV.UNITS = [['pcs', 'dona'], ['set', 'komplekt'], ['m', 'metr'], ['m2', 'kv.m'], ['l', 'litr'], ['kg', 'kg']];
    FV.BODY_TYPES = ['Sedan', 'Xetchbek', 'Universal', 'Krossover', 'Yo‘ltanlamas (SUV)', 'Miniven', 'Pikap', 'Furgon', 'Yuk mashinasi', 'Avtobus'];
    FV.CAR_CATEGORIES = ['Yengil avtomobil', 'Yuk avtomobili', 'Avtobus', 'Maxsus texnika', 'Mototsikl'];

    /** Ro‘yxatdagi qiymatning nomi. */
    FV.label = function (list, value) {
        for (var i = 0; i < list.length; i++) {
            var it = list[i];
            if (Array.isArray(it) ? it[0] === value : it === value) return Array.isArray(it) ? it[1] : it;
        }
        return value || '';
    };

    /* ---------------- Ko‘rsatish yordamchilari ---------------- */

    var ui = FV.ui = {};

    ui.status = function (s) { return '<span class="b ' + FV.esc(s) + '">' + e(FV.label(FV.STATUSES, s)) + '</span>'; };

    ui.clientName = function (c) {
        if (!c) return '';
        return c.type === 'legal' ? (c.company_name || '') : [c.last_name, c.first_name, c.middle_name].filter(Boolean).join(' ');
    };
    ui.client = function (id) { return id ? FV.db.find('clients', id) : null; };
    ui.clientLink = function (id) {
        var c = ui.client(id);
        if (!c) return '<span class="muted">—</span>';
        return '<a href="#/clients/' + c.id + '">' + FV.esc(ui.clientName(c)) + '</a>';
    };
    ui.userName = function (id) { var u = id ? FV.db.find('users', id) : null; return u ? u.name : ''; };
    ui.carModelName = function (id) { var m = id ? FV.db.find('car_models', id) : null; return m ? m.brand + ' ' + m.model : ''; };

    ui.usd = function (v) {
        var usd = (FV.db.data.rates.list || []).find(function (r) { return r.code === 'USD'; });
        return usd && v ? Math.round(v / usd.rate) : 0;
    };
    ui.value = function (v) {
        if (!v) return '<span class="muted">—</span>';
        var usd = ui.usd(v);
        return '<span class="nowrap"><b>' + FV.money(v) + '</b></span>' + (usd ? '<span class="sub">≈ ' + FV.num(usd) + ' USD</span>' : '');
    };
    ui.address = function (r) {
        return [FV.name(r.region), FV.name(r.district), r.address].filter(Boolean).map(FV.esc).join(', ');
    };
    ui.withVat = function (fee) {
        var vat = Number(FV.db.settings().vat) || 0;
        return Math.round((Number(fee) || 0) * (1 + vat / 100) * 100) / 100;
    };
    ui.paid = function (r) {
        var need = ui.withVat(r.service_fee), paid = Number(r.paid_amount) || 0;
        if (!need) return '';
        if (paid >= need) return '<span class="b ok">' + e('To‘langan') + '</span>';
        if (paid > 0) return '<span class="b warn">' + e('Qisman to‘langan') + '</span>';
        return '<span class="b bad">' + e('To‘lanmagan') + '</span>';
    };
    ui.dates = function (r) {
        return '<span class="nowrap">' + FV.dateTime(r.created_at) + '</span><span class="sub nowrap">' + e('O‘zgardi') + ': ' + FV.dateTime(r.updated_at) + '</span>';
    };

    /* ---------------- Maydonlar ---------------- */

    var F = function (k, label, type, opts) { return Object.assign({ k: k, label: label, type: type || 'text' }, opts || {}); };
    FV.F = F;

    var objectCommon = {
        persons: function () {
            return {
                title: 'Shaxslar', icon: 'users', fields: [
                    F('owner_id', 'Mulk egasi', 'client', { req: true, hint: 'Mijozlar ro‘yxatidan tanlang' }),
                    F('customer_id', 'Buyurtmachi (agar boshqa bo‘lsa)', 'client'),
                    F('organization_id', 'Tashkilot', 'organization'),
                    F('appraiser_id', 'Baholovchi', 'appraiser', { req: true })
                ]
            };
        },
        location: function (withLandmark) {
            var f = [F('region', 'Viloyat', 'region', { req: true }), F('district', 'Tuman', 'district', { req: true })];
            if (withLandmark) f.push(F('landmark', 'Mo‘ljal', 'landmark'));
            f.push(F('address', 'Manzil (ko‘cha, uy)', 'text', { req: true, span: !withLandmark }));
            return { title: 'Joylashuv', icon: 'map-pin', fields: f };
        },
        valuation: function () {
            return {
                title: 'Baholash', icon: 'calculator', fields: [
                    F('purpose', 'Baholash maqsadi', 'select', { req: true, options: FV.PURPOSES }),
                    F('approaches', 'Yondashuv usullari', 'checks', { req: true, options: FV.APPROACHES, rerender: true }),
                    F('value_cost', 'Xarajat yondashuvi bo‘yicha qiymat', 'money', { show: function (d) { return has(d, 'cost'); } }),
                    F('value_comparative', 'Qiyosiy yondashuv bo‘yicha qiymat', 'money', { show: function (d) { return has(d, 'comparative'); } }),
                    F('value_income', 'Daromad yondashuvi bo‘yicha qiymat', 'money', { show: function (d) { return has(d, 'income'); } }),
                    F('market_value', 'Yakuniy bozor qiymati', 'money', { hint: 'Yakunlash uchun majburiy', reconcile: true }),
                    F('valuation_date', 'Baholash sanasi', 'date', { def: FV.today }),
                    F('inspection_date', 'Ko‘zdan kechirish sanasi', 'date')
                ]
            };
        },
        contract: function () {
            return {
                title: 'Shartnoma va to‘lov', icon: 'file-text', fields: [
                    F('contract_number', 'Shartnoma raqami'),
                    F('contract_date', 'Shartnoma sanasi', 'date'),
                    F('service_fee', 'Xizmat narxi (QQSsiz)', 'money', { hint: 'QQS bilan summa avtomatik hisoblanadi' }),
                    F('paid_amount', 'To‘langan summa', 'money'),
                    F('notes', 'Izoh', 'textarea', { span: true })
                ]
            };
        }
    };

    function has(d, a) { return Array.isArray(d.approaches) && d.approaches.indexOf(a) !== -1; }

    /* ---------------- Ustunlar ---------------- */

    var col = function (label, cell, cls) { return { label: label, cell: cell, cls: cls || '' }; };

    var objectCols = function (titleCell) {
        return [
            col('#', function (r) { return '<b>' + r.id + '</b><span class="sub">' + e(FV.label(FV.PURPOSES, r.purpose)) + '</span>'; }),
            col('Obyekt', titleCell),
            col('Mulk egasi', function (r) { return ui.clientLink(r.owner_id); }),
            col('Baholovchi', function (r) { return FV.esc(ui.userName(r.appraiser_id)) || '<span class="muted">—</span>'; }),
            col('Shartnoma', function (r) {
                if (!r.service_fee) return '<span class="muted">—</span>';
                return '<span class="nowrap">' + FV.money(ui.withVat(r.service_fee)) + '</span><span class="sub">' + e('To‘langan') + ': ' + FV.money(r.paid_amount || 0) + '</span>' + ui.paid(r);
            }),
            col('Bozor qiymati', function (r) { return ui.value(r.market_value); }, 'num'),
            col('Holat', function (r) {
                return ui.status(r.status) + (r.report_number ? '<span class="sub">№ ' + FV.esc(r.report_number) + '</span>' : '') +
                    '<span class="sub">' + FV.duration(r.created_at, r.status === 'completed' ? r.completed_at : null) + '</span>';
            }),
            col('Sana', ui.dates)
        ];
    };

    var catalogCols = function (cols) {
        return cols.concat([col('Kiritilgan sana', ui.dates), col('Kim kiritgan', function (r) { return FV.esc(ui.userName(r.created_by)); })]);
    };

    /* ---------------- Modullar ---------------- */

    FV.modules = {
        clients: {
            col: 'clients', icon: 'puzzle', title: 'Mijozlar', single: 'Mijoz',
            variant: {
                param: 'type', def: 'individual',
                values: {
                    individual: { title: 'Jismoniy shaxslar ro‘yxati', single: 'Jismoniy shaxs', nav: 'clients.individual' },
                    legal: { title: 'Yuridik shaxslar ro‘yxati', single: 'Yuridik shaxs', nav: 'clients.legal' }
                }
            },
            search: ['last_name', 'first_name', 'middle_name', 'company_name', 'pinfl', 'inn', 'passport_number', 'phone', 'director'],
            filters: ['q', 'region', 'district'],
            sections: function (d) {
                if (d.type === 'legal') {
                    return [
                        { title: 'Tashkilot', icon: 'building-2', fields: [
                            F('company_name', 'Tashkilot nomi', 'text', { req: true, span: true }),
                            F('inn', 'STIR (INN)', 'text', { req: true, maxlength: 9, pattern: '\\d{9}', hint: '9 ta raqam' }),
                            F('oked', 'OKED'),
                            F('director', 'Rahbar (F.I.Sh.)', 'text', { req: true }),
                            F('phone', 'Telefon raqami', 'tel', { req: true, ph: '+998 __ ___ __ __' }),
                            F('email', 'E-mail', 'email')
                        ] },
                        { title: 'Bank rekvizitlari', icon: 'landmark', fields: [
                            F('bank_name', 'Bank nomi', 'text', { span: true }),
                            F('bank_mfo', 'MFO', 'text', { maxlength: 5 }),
                            F('bank_account', 'Hisob raqami', 'text', { maxlength: 24 })
                        ] },
                        objectCommon.location(false),
                        { title: 'Qo‘shimcha', icon: 'info', fields: [F('notes', 'Izoh', 'textarea', { span: true })] }
                    ];
                }
                return [
                    { title: 'Shaxsiy ma’lumotlar', icon: 'user', fields: [
                        F('last_name', 'Familiyasi', 'text', { req: true }),
                        F('first_name', 'Ismi', 'text', { req: true }),
                        F('middle_name', 'Otasining ismi'),
                        F('birth_date', 'Tug‘ilgan sanasi', 'date'),
                        F('phone', 'Telefon raqami', 'tel', { req: true, ph: '+998 __ ___ __ __' }),
                        F('phone2', 'Qo‘shimcha telefon', 'tel'),
                        F('email', 'E-mail', 'email')
                    ] },
                    { title: 'Pasport', icon: 'badge-check', fields: [
                        F('passport_series', 'Pasport seriyasi', 'text', { req: true, maxlength: 2, ph: 'AA', upper: true }),
                        F('passport_number', 'Pasport raqami', 'text', { req: true, maxlength: 7, pattern: '\\d{7}', ph: '1234567' }),
                        F('pinfl', 'JShShIR', 'text', { maxlength: 14, pattern: '\\d{14}', hint: '14 ta raqam' }),
                        F('passport_issued_at', 'Berilgan sana', 'date'),
                        F('passport_issued_by', 'Kim tomonidan berilgan', 'text', { span: true })
                    ] },
                    objectCommon.location(false),
                    { title: 'Qo‘shimcha', icon: 'info', fields: [F('notes', 'Izoh', 'textarea', { span: true })] }
                ];
            },
            columns: function (v) {
                var first = v === 'legal'
                    ? col('Tashkilot', function (r) { return '<a class="title-cell" href="#/clients/' + r.id + '">' + FV.esc(r.company_name) + '</a><span class="sub">' + e('Rahbar') + ': ' + FV.esc(r.director || '—') + '</span>'; })
                    : col('F.I.Sh.', function (r) { return '<a class="title-cell" href="#/clients/' + r.id + '">' + FV.esc(ui.clientName(r)) + '</a>' + (r.passport_series ? '<span class="sub">' + FV.esc(r.passport_series + ' ' + (r.passport_number || '')) + '</span>' : ''); });
                return [
                    col('#', function (r) { return r.id; }),
                    first,
                    col(v === 'legal' ? 'STIR' : 'JShShIR', function (r) { return FV.esc(v === 'legal' ? r.inn : r.pinfl) || '<span class="muted">—</span>'; }),
                    col('Telefon', function (r) { return '<span class="nowrap">' + FV.esc(r.phone) + '</span>'; }),
                    col('Manzili', ui.address),
                    col('Obyektlar', function (r) { return '<span class="b soft">' + FV.objectsOfClient(r.id).length + '</span>'; }, 'center'),
                    col('Toifasi', function () { return '<span class="b ' + (v === 'legal' ? 'in_progress' : 'info') + '">' + e(FV.label(FV.CLIENT_TYPES, v)) + '</span>'; }),
                    col('Kiritilgan sana', ui.dates)
                ];
            }
        },

        'real-estates': {
            col: 'real_estates', icon: 'house', title: 'Ko‘chmas mulk', single: 'Ko‘chmas mulk', object: true,
            variant: {
                param: 'kind', def: 'nonresidential',
                values: {
                    nonresidential: { title: 'Yangi ko‘chmas mulklar ro‘yxati (Noturar joy)', single: 'Ko‘chmas mulk (Noturar joy)', nav: 'realestate.nonresidential' },
                    residential: { title: 'Yangi ko‘chmas mulklar ro‘yxati (Turar joy)', single: 'Ko‘chmas mulk (Turar joy)', nav: 'realestate.residential' }
                }
            },
            search: ['name', 'cadastral_number', 'address', 'landmark', 'report_number', 'verify_code'],
            filters: ['q', 'status', 'region', 'district', 'appraiser', 'from', 'to'],
            sections: function (d) {
                var res = d.kind === 'residential';
                return [
                    objectCommon.persons(),
                    { title: 'Obyekt', icon: 'house', fields: [
                        F('name', 'Obyekt nomi', 'text', { req: true, span: true, ph: res ? 'Masalan: 3 xonali kvartira' : 'Masalan: Savdo do‘koni binosi' }),
                        F('cadastral_number', 'Kadastr raqami', 'text', { req: true, ph: '10:01:02:03:0004', hint: '14–21 ta raqam, ikki nuqtalar o‘zi qo‘yiladi', cadastral: true }),
                        F('use', 'Foydalanish maqsadi', 'select', { req: true, options: res ? FV.USE_RES : FV.USE_NON }),
                        F('total_area', 'Umumiy maydon (kv.m)', 'number', { req: true }),
                        F('useful_area', 'Foydali maydon (kv.m)', 'number', { req: true }),
                        F('living_area', 'Yashash maydoni (kv.m)', 'number', { show: function () { return res; } }),
                        F('land_area', 'Yer maydoni (kv.m)', 'number'),
                        F('floors_total', 'Qavatlar soni', 'int'),
                        F('floor', 'Joylashgan qavati', 'int'),
                        F('rooms', 'Xonalar soni', 'int', { show: function () { return res; } }),
                        F('year_built', 'Qurilgan yili', 'int', { min: 1850, max: new Date().getFullYear() }),
                        F('wall_material', 'Devor materiali', 'select', { options: FV.WALLS }),
                        F('condition', 'Ta’mir holati', 'select', { req: true, options: FV.CONDITIONS }),
                        F('completion', 'Qurilish tugallanganligi (%)', 'number', { def: 100, max: 100 }),
                        F('features', 'Kommunikatsiyalar', 'checks', { options: FV.RE_FEATURES, span: true })
                    ] },
                    objectCommon.location(true),
                    objectCommon.valuation(),
                    objectCommon.contract()
                ];
            },
            columns: function () {
                return objectCols(function (r) {
                    return '<a class="title-cell" href="#/real-estates/' + r.id + '">' + FV.esc(r.name) + '</a>' +
                        '<span class="sub">' + ui.address(r) + '</span>' +
                        '<span class="sub">' + e('Kadastr') + ': ' + FV.esc(r.cadastral_number || '—') + ' · ' + FV.num(r.total_area, 2) + ' ' + e('kv.m') + '</span>';
                });
            }
        },

        assets: {
            col: 'assets', icon: 'boxes', title: 'Mol-mulklar', single: 'Mol-mulk', object: true, nav: 'assets',
            listTitle: 'Aralash mol-mulklarni baholash ro‘yxati',
            search: ['name', 'inventory_number', 'manufacturer', 'model', 'serial_number', 'report_number'],
            filters: ['q', 'status', 'category', 'region', 'district', 'appraiser', 'from', 'to'],
            categories: FV.ASSET_CATEGORIES,
            sections: function () {
                return [
                    objectCommon.persons(),
                    { title: 'Mol-mulk', icon: 'boxes', fields: [
                        F('name', 'Nomi', 'text', { req: true, span: true }),
                        F('category', 'Toifasi', 'select', { req: true, options: FV.ASSET_CATEGORIES }),
                        F('inventory_number', 'Inventar raqami'),
                        F('manufacturer', 'Ishlab chiqaruvchi'),
                        F('model', 'Modeli'),
                        F('serial_number', 'Seriya raqami'),
                        F('year_made', 'Ishlab chiqarilgan yili', 'int', { min: 1950, max: new Date().getFullYear() }),
                        F('quantity', 'Miqdori', 'number', { def: 1, req: true }),
                        F('unit', 'O‘lchov birligi', 'select', { options: FV.UNITS, def: 'pcs' }),
                        F('condition', 'Texnik holati', 'select', { options: FV.CONDITIONS })
                    ] },
                    objectCommon.location(false),
                    objectCommon.valuation(),
                    objectCommon.contract()
                ];
            },
            columns: function () {
                return objectCols(function (r) {
                    return '<a class="title-cell" href="#/assets/' + r.id + '">' + FV.esc(r.name) + '</a>' +
                        '<span class="sub">' + e(FV.label(FV.ASSET_CATEGORIES, r.category)) + ' · ' + FV.num(r.quantity, 2) + ' ' + e(FV.label(FV.UNITS, r.unit)) + '</span>' +
                        '<span class="sub">' + ui.address(r) + '</span>';
                });
            }
        },

        vehicles: {
            col: 'vehicles', icon: 'car', title: 'Avtotransport', single: 'Avtotransport', object: true, nav: 'vehicles',
            listTitle: 'Avtotransport vositalari ro‘yxati',
            search: ['brand', 'model', 'vin', 'plate_number', 'tech_passport', 'engine_number', 'report_number'],
            filters: ['q', 'status', 'region', 'district', 'appraiser', 'from', 'to'],
            sections: function () {
                return [
                    objectCommon.persons(),
                    { title: 'Avtotransport', icon: 'car', fields: [
                        F('brand', 'Markasi', 'text', { req: true, ph: 'Chevrolet' }),
                        F('model', 'Modeli', 'text', { req: true, ph: 'Cobalt' }),
                        F('year_made', 'Ishlab chiqarilgan yili', 'int', { req: true, min: 1950, max: new Date().getFullYear() }),
                        F('body_type', 'Kuzov turi', 'select', { options: FV.BODY_TYPES }),
                        F('color', 'Rangi'),
                        F('plate_number', 'Davlat raqami', 'text', { req: true, ph: '01 A 123 BC', upper: true }),
                        F('vin', 'VIN (kuzov raqami)', 'text', { maxlength: 17, upper: true }),
                        F('engine_number', 'Dvigatel raqami', 'text', { upper: true }),
                        F('chassis_number', 'Shassi raqami', 'text', { upper: true }),
                        F('tech_passport', 'Texpasport raqami', 'text', { upper: true }),
                        F('mileage', 'Yurgan masofasi (km)', 'int'),
                        F('engine_volume', 'Dvigatel hajmi (l)', 'number'),
                        F('fuel_type', 'Yoqilg‘i turi', 'select', { options: FV.FUEL }),
                        F('transmission', 'Uzatmalar qutisi', 'select', { options: FV.TRANSMISSION }),
                        F('condition', 'Texnik holati', 'select', { options: FV.CONDITIONS })
                    ] },
                    objectCommon.location(false),
                    objectCommon.valuation(),
                    objectCommon.contract()
                ];
            },
            columns: function () {
                return objectCols(function (r) {
                    return '<a class="title-cell" href="#/vehicles/' + r.id + '">' + FV.esc(FV.titleOf('vehicles', r)) + '</a>' +
                        '<span class="sub">' + e('Davlat raqami') + ': <b>' + FV.esc(r.plate_number || '—') + '</b></span>' +
                        '<span class="sub">VIN: ' + FV.esc(r.vin || '—') + (r.mileage ? ' · ' + FV.num(r.mileage) + ' km' : '') + '</span>';
                });
            }
        },

        'other-assets': {
            col: 'other_assets', icon: 'monitor', title: 'Boshqa mol-mulk', single: 'Boshqa mol-mulk', object: true, nav: 'other.list',
            listTitle: 'Boshqa mol-mulklar ro‘yxati',
            search: ['name', 'description', 'report_number'],
            filters: ['q', 'status', 'category', 'region', 'district', 'appraiser', 'from', 'to'],
            categories: FV.OTHER_CATEGORIES,
            sections: function () {
                return [
                    objectCommon.persons(),
                    { title: 'Mol-mulk', icon: 'shapes', fields: [
                        F('name', 'Nomi', 'text', { req: true, span: true }),
                        F('category', 'Toifasi', 'select', { req: true, options: FV.OTHER_CATEGORIES }),
                        F('description', 'Tavsifi', 'textarea', { span: true })
                    ] },
                    objectCommon.location(false),
                    objectCommon.valuation(),
                    objectCommon.contract()
                ];
            },
            columns: function () {
                return objectCols(function (r) {
                    return '<a class="title-cell" href="#/other-assets/' + r.id + '">' + FV.esc(r.name) + '</a>' +
                        '<span class="sub">' + e(FV.label(FV.OTHER_CATEGORIES, r.category)) + '</span>' +
                        '<span class="sub">' + ui.address(r) + '</span>';
                });
            }
        },

        'damage-cases': {
            col: 'damage_cases', icon: 'wrench', title: 'Yetkazilgan zarar', single: 'Zarar hisob-kitobi', object: true, damage: true, nav: 'damage.cases',
            listTitle: 'Avtolar ro‘yxati (yetkazilgan zarar)',
            search: ['vehicle_name', 'plate_number', 'vin', 'incident_place', 'report_number'],
            filters: ['q', 'status', 'region', 'district', 'appraiser', 'from', 'to'],
            sections: function () {
                return [
                    objectCommon.persons(),
                    { title: 'Avtotransport', icon: 'car', fields: [
                        F('car_model_id', 'Avtomobil modeli (katalogdan)', 'carModel', { rerender: true, hint: 'Tanlansa, normo-soat narxi va nom o‘zi to‘ladi' }),
                        F('vehicle_name', 'Avtotransport nomi', 'text', { req: true, ph: 'Chevrolet Cobalt 1.5' }),
                        F('plate_number', 'Davlat raqami', 'text', { req: true, upper: true }),
                        F('vin', 'VIN', 'text', { upper: true, maxlength: 17 }),
                        F('year_made', 'Ishlab chiqarilgan yili', 'int', { min: 1950, max: new Date().getFullYear() }),
                        F('color', 'Rangi'),
                        F('mileage', 'Yurgan masofasi (km)', 'int')
                    ] },
                    { title: 'Hodisa', icon: 'triangle-alert', fields: [
                        F('incident_date', 'Hodisa sanasi', 'date', { req: true }),
                        F('incident_place', 'Hodisa joyi', 'text'),
                        F('incident_description', 'Hodisa tavsifi', 'textarea', { span: true })
                    ] },
                    objectCommon.location(false),
                    { title: 'Hisob-kitob parametrlari', icon: 'calculator', fields: [
                        F('purpose', 'Baholash maqsadi', 'select', { req: true, options: FV.PURPOSES, def: 'damage' }),
                        F('wear_percent', 'Ehtiyot qismlar eskirishi (%)', 'number', { def: 0, max: 100, calc: true }),
                        F('labor_rate', 'Normo-soat narxi (so‘m)', 'money', { calc: true }),
                        F('commodity_loss', 'Tovar qiymatining yo‘qotilishi (so‘m)', 'money', { calc: true }),
                        F('valuation_date', 'Baholash sanasi', 'date', { def: FV.today }),
                        F('inspection_date', 'Ko‘zdan kechirish sanasi', 'date')
                    ] },
                    { title: 'Zarar kalkulyatori', icon: 'calculator', custom: 'damageLines' },
                    objectCommon.contract()
                ];
            },
            columns: function () {
                return objectCols(function (r) {
                    return '<a class="title-cell" href="#/damage-cases/' + r.id + '">' + FV.esc(r.vehicle_name) + '</a>' +
                        '<span class="sub">' + e('Davlat raqami') + ': <b>' + FV.esc(r.plate_number || '—') + '</b></span>' +
                        '<span class="sub">' + e('Hodisa') + ': ' + FV.date(r.incident_date) + (r.incident_place ? ', ' + FV.esc(r.incident_place) : '') + '</span>';
                }).map(function (c) { return c.label === 'Bozor qiymati' ? col('Zarar summasi', function (r) { return ui.value(r.market_value); }, 'num') : c; });
            }
        },

        /* ---------- Zarar kataloglari ---------- */

        'car-models': {
            col: 'car_models', icon: 'car-front', title: 'Avtomobil modellari', single: 'Avtomobil modeli', nav: 'damage.models', catalog: true,
            search: ['brand', 'model', 'category', 'body_type'],
            filters: ['q'],
            sections: function () {
                return [{ title: 'Avtomobil modeli', icon: 'car-front', fields: [
                    F('brand', 'Markasi', 'text', { req: true }),
                    F('model', 'Modeli', 'text', { req: true }),
                    F('category', 'Toifasi', 'select', { options: FV.CAR_CATEGORIES }),
                    F('body_type', 'Kuzov turi', 'select', { options: FV.BODY_TYPES }),
                    F('years', 'Ishlab chiqarilgan yillari', 'text', { ph: '2015–2024' }),
                    F('labor_rate', 'Normo-soat narxi (so‘m)', 'money'),
                    F('notes', 'Izoh', 'textarea', { span: true })
                ] }];
            },
            columns: function () {
                return catalogCols([
                    col('#', function (r) { return r.id; }),
                    col('Marka va model', function (r) { return '<b>' + FV.esc(r.brand + ' ' + r.model) + '</b>'; }),
                    col('Toifasi', function (r) { return e(r.category || '—'); }),
                    col('Kuzov', function (r) { return e(r.body_type || '—'); }),
                    col('Yillari', function (r) { return FV.esc(r.years || '—'); }),
                    col('Normo-soat narxi', function (r) { return FV.money(r.labor_rate); }, 'num')
                ]);
            },
            csvKeys: ['brand', 'model', 'category', 'body_type', 'years', 'labor_rate', 'notes']
        },
        'spare-parts': {
            col: 'spare_parts', icon: 'package', title: 'Avto ehtiyot qismlar', single: 'Ehtiyot qism', nav: 'damage.parts', catalog: true,
            search: ['name', 'part_number', 'notes'],
            filters: ['q', 'car_model'],
            sections: function () {
                return [{ title: 'Ehtiyot qism', icon: 'package', fields: [
                    F('name', 'Ehtiyot qism nomi', 'text', { req: true, span: true }),
                    F('car_model_id', 'Avtomobil modeli', 'carModel'),
                    F('part_number', 'Katalog raqami'),
                    F('unit', 'O‘lchov birligi', 'select', { options: FV.UNITS, def: 'pcs', req: true }),
                    F('price', 'Narxi (so‘m)', 'money', { req: true }),
                    F('price_date', 'Narx sanasi', 'date', { def: FV.today }),
                    F('notes', 'Izoh', 'textarea', { span: true })
                ] }];
            },
            columns: function () {
                return catalogCols([
                    col('#', function (r) { return r.id; }),
                    col('Ehtiyot qism nomi', function (r) { return '<b>' + FV.esc(r.name) + '</b>' + (r.part_number ? '<span class="sub">' + FV.esc(r.part_number) + '</span>' : ''); }),
                    col('Model', function (r) { return FV.esc(ui.carModelName(r.car_model_id)) || '<span class="muted">' + e('Barcha') + '</span>'; }),
                    col('O‘lchov birligi', function (r) { return e(FV.label(FV.UNITS, r.unit)); }),
                    col('Narxi', function (r) { return FV.money(r.price) + (r.price_date ? '<span class="sub">' + FV.date(r.price_date) + '</span>' : ''); }, 'num')
                ]);
            },
            csvKeys: ['name', 'part_number', 'unit', 'price', 'price_date', 'notes']
        },
        'small-parts': {
            col: 'small_parts', icon: 'hammer', title: 'Kichik ehtiyot qismlar', single: 'Kichik ehtiyot qism', nav: 'damage.small', catalog: true,
            search: ['name', 'notes'],
            filters: ['q'],
            sections: function () {
                return [{ title: 'Kichik ehtiyot qism', icon: 'hammer', fields: [
                    F('name', 'Nomi', 'text', { req: true, span: true }),
                    F('unit', 'O‘lchov birligi', 'select', { options: FV.UNITS, def: 'pcs', req: true }),
                    F('price', 'Narxi (so‘m)', 'money', { req: true }),
                    F('price_date', 'Narx sanasi', 'date', { def: FV.today }),
                    F('notes', 'Izoh', 'textarea', { span: true })
                ] }];
            },
            columns: function () {
                return catalogCols([
                    col('#', function (r) { return r.id; }),
                    col('Kichik ehtiyot qism nomi', function (r) { return '<b>' + FV.esc(r.name) + '</b>'; }),
                    col('O‘lchov birligi', function (r) { return e(FV.label(FV.UNITS, r.unit)); }),
                    col('Narxi', function (r) { return FV.money(r.price); }, 'num')
                ]);
            },
            csvKeys: ['name', 'unit', 'price', 'price_date', 'notes']
        },
        'repair-norms': {
            col: 'repair_norms', icon: 'timer', title: 'Ta’mir muddati normalari', single: 'Ta’mir normasi', nav: 'damage.norms', catalog: true,
            listTitle: 'Avtotransport qismlarini ta’mir muddati normalari',
            search: ['part_name', 'notes'],
            filters: ['q', 'car_model', 'operation'],
            sections: function () {
                return [{ title: 'Ta’mir normasi', icon: 'timer', fields: [
                    F('part_name', 'Qism nomi', 'text', { req: true, span: true }),
                    F('car_model_id', 'Avtomobil modeli', 'carModel'),
                    F('operation', 'Amal', 'select', { options: FV.OPERATIONS, req: true, def: 'replace' }),
                    F('hours', 'Normo-soat', 'number', { req: true }),
                    F('notes', 'Izoh', 'textarea', { span: true })
                ] }];
            },
            columns: function () {
                return catalogCols([
                    col('#', function (r) { return r.id; }),
                    col('Qism nomi', function (r) { return '<b>' + FV.esc(r.part_name) + '</b>'; }),
                    col('Model', function (r) { return FV.esc(ui.carModelName(r.car_model_id)) || '<span class="muted">' + e('Barcha') + '</span>'; }),
                    col('Amal', function (r) { return e(FV.label(FV.OPERATIONS, r.operation)); }),
                    col('Normo-soat', function (r) { return FV.num(r.hours, 2); }, 'num')
                ]);
            },
            csvKeys: ['part_name', 'operation', 'hours', 'notes']
        },

        /* ---------- Boshqaruv ---------- */

        users: {
            col: 'users', icon: 'user-cog', title: 'Foydalanuvchilar', single: 'Foydalanuvchi', nav: 'users', adminOnly: true,
            search: ['name', 'email', 'phone'],
            filters: ['q', 'role'],
            sections: function (d, existing) {
                return [{ title: 'Foydalanuvchi', icon: 'user', fields: [
                    F('name', 'F.I.Sh.', 'text', { req: true }),
                    F('email', 'Login (e-mail)', 'text', { req: true, hint: 'Tizimga shu bilan kiriladi', lower: true }),
                    F('phone', 'Telefon', 'tel'),
                    F('role', 'Roli', 'select', { req: true, options: FV.ROLES, def: 'appraiser' }),
                    F('position', 'Lavozimi'),
                    F('access_until', 'Kirish muddati (gacha)', 'date', { hint: 'Bo‘sh — muddatsiz. Muddat o‘tgach faqat ko‘rish mumkin' }),
                    F('new_password', existing ? 'Yangi parol (o‘zgartirish uchun)' : 'Parol', 'password', { req: !existing, hint: 'Kamida 8 ta belgi' }),
                    F('active', 'Faol (tizimga kira oladi)', 'check', { def: true })
                ] }];
            },
            columns: function () {
                return [
                    col('#', function (r) { return r.id; }),
                    col('F.I.Sh.', function (r) { return '<div style="display:flex;gap:10px;align-items:center"><span class="avatar">' + FV.esc(FV.initials(r.name)) + '</span><div><b>' + FV.esc(r.name) + '</b><span class="sub">' + FV.esc(r.position || '') + '</span></div></div>'; }),
                    col('Login', function (r) { return FV.esc(r.email); }),
                    col('Telefon', function (r) { return '<span class="nowrap">' + FV.esc(r.phone || '—') + '</span>'; }),
                    col('Roli', function (r) { return '<span class="b ' + (r.role === 'admin' ? 'in_progress' : r.role === 'appraiser' ? 'info' : 'new') + '">' + e(FV.label(FV.ROLES, r.role)) + '</span>'; }),
                    col('Holati', function (r) {
                        var until = r.access_until ? '<span class="sub">' + e('Muddat') + ': ' + FV.date(r.access_until) + '</span>' : '';
                        return (r.active ? '<span class="b ok">' + e('Faol') + '</span>' : '<span class="b bad">' + e('O‘chirilgan') + '</span>') + until;
                    }),
                    col('Oxirgi kirish', function (r) { return r.last_login_at ? FV.dateTime(r.last_login_at) : '<span class="muted">—</span>'; })
                ];
            }
        },
        organizations: {
            col: 'organizations', icon: 'building-2', title: 'Tashkilotlar', single: 'Tashkilot', nav: 'organizations', adminOnly: true,
            search: ['name', 'inn', 'director', 'phone'],
            filters: ['q'],
            sections: function () {
                return [{ title: 'Tashkilot', icon: 'building-2', fields: [
                    F('name', 'Nomi', 'text', { req: true, span: true }),
                    F('inn', 'STIR (INN)', 'text', { maxlength: 9 }),
                    F('director', 'Rahbar'),
                    F('phone', 'Telefon', 'tel'),
                    F('email', 'E-mail', 'email'),
                    F('address', 'Manzil', 'text', { span: true }),
                    F('active', 'Faol', 'check', { def: true })
                ] }];
            },
            columns: function () {
                return [
                    col('#', function (r) { return r.id; }),
                    col('Nomi', function (r) { return '<b>' + FV.esc(r.name) + '</b><span class="sub">' + FV.esc(r.address || '') + '</span>'; }),
                    col('STIR', function (r) { return FV.esc(r.inn || '—'); }),
                    col('Rahbar', function (r) { return FV.esc(r.director || '—'); }),
                    col('Telefon', function (r) { return FV.esc(r.phone || '—'); }),
                    col('Obyektlar', function (r) { return '<span class="b soft">' + FV.allObjects().filter(function (o) { return o.organization_id === r.id; }).length + '</span>'; }, 'center'),
                    col('Holati', function (r) { return r.active ? '<span class="b ok">' + e('Faol') + '</span>' : '<span class="b bad">' + e('Faol emas') + '</span>'; })
                ];
            }
        }
    };

    Object.keys(FV.modules).forEach(function (k) { FV.modules[k].key = k; });

    /** Baholash obyektlari modullari (dashboard va mijoz sahifasi uchun). */
    FV.OBJECT_MODULES = [
        { key: 'real-estates', col: 'real_estates', label: 'Ko‘chmas mulk', icon: 'house', color: '#34d399' },
        { key: 'assets', col: 'assets', label: 'Mol-mulklar', icon: 'boxes', color: '#fbbf24' },
        { key: 'vehicles', col: 'vehicles', label: 'Avtotransport', icon: 'car', color: '#22d3ee' },
        { key: 'damage-cases', col: 'damage_cases', label: 'Yetkazilgan zarar', icon: 'wrench', color: '#fb7185' },
        { key: 'other-assets', col: 'other_assets', label: 'Boshqa mol-mulk', icon: 'monitor', color: '#a78bfa' }
    ];

    FV.allObjects = function () {
        var out = [];
        FV.OBJECT_MODULES.forEach(function (m) {
            FV.db.all(m.col).forEach(function (r) { out.push(Object.assign({ _m: m }, r)); });
        });
        return out;
    };
    FV.objectsOfClient = function (id) {
        return FV.allObjects().filter(function (o) { return o.owner_id === id || o.customer_id === id; });
    };

    /** Yozuvning qisqa nomi (jurnal, sarlavhalar uchun). */
    FV.titleOf = function (col, r) {
        if (!r) return '';
        switch (col) {
            case 'clients': return ui.clientName(r);
            case 'vehicles': return [r.brand, r.model, r.year_made ? r.year_made + '-yil' : ''].filter(Boolean).join(' ');
            case 'damage_cases': return r.vehicle_name + (r.plate_number ? ' · ' + r.plate_number : '');
            case 'car_models': return r.brand + ' ' + r.model;
            case 'repair_norms': return r.part_name;
            default: return r.name || ('#' + r.id);
        }
    };

    /** Jurnaldagi to‘plam nomlari. */
    FV.SUBJECTS = {
        users: 'Foydalanuvchi', organizations: 'Tashkilot', clients: 'Mijoz', real_estates: 'Ko‘chmas mulk', assets: 'Mol-mulk',
        vehicles: 'Avtotransport', other_assets: 'Boshqa mol-mulk', damage_cases: 'Zarar hisob-kitobi', car_models: 'Avtomobil modeli',
        spare_parts: 'Ehtiyot qism', small_parts: 'Kichik ehtiyot qism', repair_norms: 'Ta’mir normasi', settings: 'Sozlamalar', system: 'Tizim'
    };
    FV.COL_ROUTE = {
        users: 'users', organizations: 'organizations', clients: 'clients', real_estates: 'real-estates', assets: 'assets', vehicles: 'vehicles',
        other_assets: 'other-assets', damage_cases: 'damage-cases', car_models: 'car-models', spare_parts: 'spare-parts', small_parts: 'small-parts', repair_norms: 'repair-norms'
    };
    FV.ACTIONS = [
        ['login', 'Tizimga kirdi'], ['logout', 'Tizimdan chiqdi'], ['login_failed', 'Kira olmadi'], ['create', 'Qo‘shdi'], ['update', 'O‘zgartirdi'],
        ['delete', 'O‘chirdi'], ['status', 'Holatini o‘zgartirdi'], ['export', 'Excel’ga chiqardi'], ['import', 'Import qildi'], ['print', 'Chop etdi'],
        ['backup', 'Nusxa oldi'], ['restore', 'Nusxadan tikladi']
    ];
})();
