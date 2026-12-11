/*
 * App\Reports\RealEstateReport (the values of the report and their defaults,
 * the reconciliation), ReportScript, InspectionAct and the model hooks of the
 * valuation objects (ValuationObject, BelongsToOrganization, RealEstate).
 */
(function () {
    'use strict';

    var FV = window.FV, DB = FV.DB;

    /* ------------------------------------------------------------------ */
    /* ReportScript                                                        */
    /* ------------------------------------------------------------------ */

    function ReportScript(script) { this.script = script === 'cyrl' ? 'cyrl' : 'latn'; }
    ReportScript.LATIN = 'latn';
    ReportScript.CYRILLIC = 'cyrl';
    ReportScript.make = function (s) { return new ReportScript(s); };
    ReportScript.latin = function (text) {
        text = String(text).replace(/([oOgG])['‘’ʻʼ`]/g, '$1‘');
        return text.replace(/(\p{L})['ʼ`](\p{L})/gu, '$1’$2');
    };
    ReportScript.prototype.isCyrillic = function () { return this.script === 'cyrl'; };
    ReportScript.prototype.t = function (text) {
        text = text === null || text === undefined ? '' : String(text);
        if (text === '') return '';
        return this.isCyrillic() ? FV.toCyrillic(text) : ReportScript.latin(text);
    };
    ReportScript.prototype.name = function (text) {
        text = text === null || text === undefined ? '' : String(text);
        if (this.isCyrillic()) return /[A-Za-z]/.test(text) ? FV.toCyrillic(text) : text;
        return ReportScript.latin(FV.toLatin(text));
    };
    ReportScript.prototype.v = function (value) { return FV.filled(value) ? String(value) : '—'; };
    FV.ReportScript = ReportScript;

    /* ------------------------------------------------------------------ */
    /* InspectionAct                                                       */
    /* ------------------------------------------------------------------ */

    var InspectionAct = FV.InspectionAct = {
        ELEMENTS: {
            foundation: ['Poydevor', 4, 'foundation', 'Foundation'],
            walls: ["Devorlar va to'siqlar", 26, 'walls', 'Walls and partitions'],
            roof_slab: ['Oraliq va tom yopmalari', 14, 'roof_slab', 'Floor and roof slabs'],
            roof_cover: ['Tom qoplamasi', 5, 'roof_cover', 'Roof covering'],
            floor_type: ['Pollar', 10, 'floor_type', 'Floor coverings'],
            windows_doors: ['Deraza va eshiklar', 8, 'windows_doors', 'Windows and doors'],
            finishing: ['Pardozlash ishlari', 6, null, 'Finishing'],
            utilities: ['Ichki muhandislik tizimlari', 22, null, 'Internal utilities'],
            other: ['Boshqa elementlar (zinapoya, balkon va h.k.)', 5, null, 'Other elements (stairs, balconies…)']
        },
        CONDITIONS: { Yaxshi: [0, 20, 'Good'], Qoniqarli: [21, 40, 'Satisfactory'], Qoniqarsiz: [41, 60, 'Unsatisfactory'], Eskirgan: [61, 80, 'Dilapidated'], Yaroqsiz: [81, 100, 'Unfit'] },
        defaults: function () {
            var el = {};
            Object.keys(InspectionAct.ELEMENTS).forEach(function (k) { el[k] = { condition: null, share: InspectionAct.ELEMENTS[k][1], wear: null, description: null }; });
            return { participants: null, defects: null, elements: el };
        },
        build: function (values) {
            var act = mergeDeep(InspectionAct.defaults(), (values && values.act) || {});
            var rows = Object.keys(InspectionAct.ELEMENTS).map(function (k) {
                var E = InspectionAct.ELEMENTS[k], el = (act.elements || {})[k] || {};
                var wear = el.wear !== undefined && el.wear !== null && el.wear !== '' ? Number(el.wear) : null;
                return {
                    title: E[0], description: E[2] !== null ? (values[E[2]] === undefined ? null : values[E[2]]) : (el.description || null),
                    condition: el.condition || (wear !== null ? InspectionAct.conditionFor(wear) : null), share: Number(el.share || 0), wear: wear
                };
            });
            return {
                participants: act.participants || null, defects: act.defects || null, rows: rows,
                wear: InspectionAct.weightedWear(rows),
                filled: rows.some(function (r) { return r.wear !== null || r.condition !== null; })
            };
        },
        weightedWear: function (rows) {
            var known = rows.filter(function (r) { return r.wear !== null && r.share > 0; });
            var shares = FV.sum(known, 'share');
            return shares > 0 ? Math.round(known.reduce(function (s, r) { return s + r.share * r.wear; }, 0) / shares * 10) / 10 : null;
        },
        conditionFor: function (wear) {
            var keys = Object.keys(InspectionAct.CONDITIONS);
            for (var i = 0; i < keys.length; i++) if (wear <= InspectionAct.CONDITIONS[keys[i]][1]) return keys[i];
            return keys[keys.length - 1];
        }
    };

    function mergeDeep(a, b) {
        var out = Array.isArray(a) ? a.slice() : Object.assign({}, a);
        Object.keys(b || {}).forEach(function (k) {
            if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && out[k] && typeof out[k] === 'object') out[k] = mergeDeep(out[k], b[k]);
            else out[k] = b[k];
        });
        return out;
    }
    FV.mergeDeep = mergeDeep;

    /* ------------------------------------------------------------------ */
    /* RealEstateReport                                                    */
    /* ------------------------------------------------------------------ */

    var R = FV.RealEstateReport = {};
    R.MARKET_VALUE = 'Bozor qiymati';

    R.OPTIONS = {
        value_type: ['Bozor qiymati', 'Investitsion qiymat', 'Tugatish qiymati', 'Utilizatsiya qiymati'],
        construction: ["Pishiq g'isht", "Xom g'isht", 'Panel beton', "Pishiq g'isht va xom g'isht", "Yog'och (daraxt)", 'Shlakablok', 'Gazablok', 'Aralash', 'Metall', 'Sendvich panel'],
        property_type: ['Boshqa', 'Tender'],
        function_residential: ["Ko'p qavatli turar joy", 'Turar joy'],
        function_nonresidential: ['Noturar joy', 'Noturar joy (savdo)', 'Noturar joy (ofis)', 'Ombor', 'Ishlab chiqarish binosi'],
        'function': ["Ko'p qavatli turar joy", 'Turar joy (hovli)', 'Noturar joy (savdo)', 'Noturar joy (ofis)', 'Ombor', 'Ishlab chiqarish binosi'],
        ownership_form: ['Xususiy mulk', 'Davlat mulki', 'Jamiyat mulki', 'Jamoa mulki'],
        rights: ['Egalik huquqi', 'Mulk huquqi', 'Ijara huquqi', 'Doimiy foydalanish huquqi'],
        land_rights: ['Ijara huquqi', 'Mavjud emas', 'Egalik huquqi', 'Doimiy foydalanish'],
        encumbrances: ['Mavjud emas', 'Ipoteka', 'Garov', 'Taqiq (arest)'],
        foundation: ['Beton', 'Lentasimon temirbeton', 'Temirbeton bloklar', 'Monolit temirbeton plita', 'Temirbeton ustunli'],
        walls: ["Pishgan g'isht", 'Temirbeton panellar', 'Monolit temirbeton', 'Gazoblok', 'Paxsa', 'Sendvich-panellar'],
        roof_cover: ['Rulonli', 'Shifer', 'Metallocherepitsa', 'Profnastil', 'Membranali'],
        roof_slab: ['Temirbeton plitalar', 'Monolit temirbeton', "Yog'och to'sinlar", 'Metall fermalar'],
        floor_type: ['Beton', 'Laminat', 'Linoleum', 'Kafel', 'Parket', "Yog'och"],
        windows_doors: ['Plastik', 'Alyumin-plastik', "Yog'och", 'Metall eshik'],
        repair: ['Yaxshi', 'Qoniqarli', 'Qoniqarsiz', 'Avariya holatda', 'Juda yaxshi'],
        architecture: ['Oddiy', 'Evro', 'Xaytek'],
        amenities: ["Asosiy yo'l yoqasida joylashgan", 'Alohida qulaylik mavjud emas', "Komfort (uy atrofi qo'riqlanadigan,...)", 'Markaziy bozor hududida', "Metro stansiyasidan 200 metr radius oralig'ida joylashgan"],
        landscaping: ['Obodonlashtirilgan', 'Qisman obodonlashtirilgan', 'Obodonlashtirilmagan'],
        surroundings: ['Turar joy binolari', "Ko'p qavatli turar joy binolari", 'Xususiy turar joy uylari', 'Turli maqsadli binolar', 'Sanoat binolari']
    };

    R.CRITERIA = [
        "Tahlil va hisob-kitoblar o'tkazilgan ma'lumotlarning ishonchliligi va yetarliligi",
        "Obyektga xos bo'lgan narx omillarini hisobga olish qobiliyati",
        'Xaridor va sotuvchining haqiqiy niyatlarini aks ettirish qobiliyati',
        'Hisoblanayotgan qiymat turiga muvofiqligi'
    ];
    R.RECONCILIATION_FACTORS = [
        'Reliability and sufficiency of the information the analysis and calculations rest on',
        'Ability of the approach to take into account the structure of the price-forming factors of the object',
        'Ability of the approach to reflect the motivation of the usual buyers and sellers of similar objects',
        'Agreement of the approach with the type of value being determined'
    ];
    R.PURPOSES = {
        collateral: "garovga qo'yish uchun", sale: 'oldi-sotdi uchun', notary: 'notarial harakatlar uchun', court: 'sud uchun', insurance: "sug'urtalash uchun",
        charter_capital: 'ustav kapitaliga kiritish uchun', accounting: 'buxgalteriya hisobi uchun', lease: 'ijaraga berish uchun', compensation: 'kompensatsiya uchun',
        damage: 'zararni aniqlash uchun', zero_privatization: 'nol qiymatda xususiylashtirish uchun', liquidation: 'tugatish qiymatini aniqlash uchun',
        investment: 'investitsiya qiymatini aniqlash uchun', privatization: 'xususiylashtirish uchun', business: 'biznes qiymatini aniqlash uchun',
        balance: 'balansga qabul qilish uchun', inheritance: 'meros masalalari uchun', tax: 'soliqqa tortish uchun'
    };
    R.COMMUNICATIONS = { electricity: "elektr energiya ta'minoti", gas: "gaz ta'minoti", water: "suv ta'minoti", sewerage: 'kanalizatsiya', heating: "issiqlik ta'minoti", hot_water: "issiq suv ta'minoti" };

    /** Choices of a select: the suggestions (and the saved value), labelled in the alphabet of the interface. */
    R.choices = function (key, current, only) {
        var options = (only || R.OPTIONS[key] || []).slice();
        if (FV.filled(current) && options.indexOf(current) < 0) options.push(current);
        var cyr = FV.currentLocale() === 'oz';
        var out = [];
        options.forEach(function (o) { out.push([o, cyr ? FV.toCyrillic(o) : ReportScript.latin(o)]); });
        return out;
    };
    R.choiceLabel = function (key, value) {
        var hit = R.choices(key, value, [value]).filter(function (p) { return p[0] === value; })[0];
        return hit ? hit[1] : value;
    };
    R.choicesOf = function (key, current) {
        var options = R.choices(key), have = options.map(function (p) { return p[0]; });
        (Array.isArray(current) ? current : current ? [current] : []).filter(FV.filled).forEach(function (v) {
            v = String(v);
            if (have.indexOf(v) < 0) { options = options.concat(R.choices(key, v, [v])); have.push(v); }
        });
        return options;
    };

    function clientsOf(o) { return FV.Obj.clients('real_estates', o); }

    R.values = function (o) {
        var saved = {};
        var rep = o.report && typeof o.report === 'object' ? o.report : {};
        Object.keys(rep).forEach(function (k) {
            var v = rep[k];
            if (v === null || v === '' || (Array.isArray(v) && !v.length)) return;
            saved[k] = v;
        });
        return Object.assign(R.defaults(o), saved);
    };

    R.defaults = function (o) {
        var residential = o.kind === 'residential';
        var applied = FV.Obj.approachList(o);
        var pledgee = FV.Obj.withRole('real_estates', o, 'pledgee');
        return {
            script: FV.Setting.get('report_script') === 'cyrl' ? 'cyrl' : 'latn',
            report_date: FV.date.format(o.completed_at ? FV.date.parse(o.completed_at) : FV.date.clock(), 'Y-m-d'),
            letter_number: o.contract_number || null,
            value_type: R.MARKET_VALUE,
            currency_text: "O'zbek so'mi, UZS",
            use_period: '12 oy',
            report_format: "Elektron ko'rinishda",
            intended_users: pledgee ? FV.Client.title(pledgee) : 'Mavjud emas',
            deadline: 'Barcha hujjatlar taqdim etilgandan keyin 3 ish kuni',
            initial_info: "Kadastr hujjatlari to'g'risida to'liq ma'lumot; mulk egasining shaxsini tasdiqlovchi hujjat.",
            special_assumptions: 'Mavjud emas',
            limiting_conditions: 'Mavjud emas',
            use_restrictions: 'Baholash hisobotini tarqatish va chop qilish taqiqlanadi (buyurtmachi bundan mustasno). Hisobotdan baholash xulosasida belgilangan maqsaddagina foydalanish mumkin.',
            property_type: 'Boshqa',
            identification: null,
            light: false,
            detached: false,
            'function': residential ? ((o.floors_total || 0) > 1 ? "Ko'p qavatli turar joy" : 'Turar joy') : 'Noturar joy',
            ownership_form: 'Xususiy mulk',
            rights: 'Egalik huquqi',
            rights_basis: null,
            land_rights: 'Doimiy foydalanish',
            encumbrances: 'Mavjud emas',
            ecology: "Ma'lumot topilmadi",
            development: "Ma'lumot berilmagan",
            land_category: residential ? 'Turar joy binosi' : 'Noturar joy binosi',
            geology: "Ma'lumot yo'q",
            hydrogeology: "Ma'lumot yo'q",
            topography: "Ma'lumot yo'q",
            land_improvements: "Taqdim qilingan hujjatlarda ma'lumot mavjud emas",
            land_hbu: 'Joriy foydalanish (yaxshilashlar bilan)',
            building_volume: null,
            completion: 100,
            foundation: 'Beton',
            walls: o.wall_material || null,
            roof_cover: 'Rulonli',
            roof_slab: 'Temirbeton',
            floor_type: 'Beton',
            windows_doors: 'Plastik',
            repair: o.condition || null,
            architecture: 'Oddiy',
            landscaping: 'Obodonlashtirilgan',
            surroundings: residential ? 'Turar joy binolari' : 'Turli maqsadli binolar',
            convertibility: "Baholash obyektidan foydalanishning joriy turi eng maqbul deb e'tirof etildi.",
            reason_comparative: applied.indexOf('comparative') >= 0
                ? "Baholash obyekti segmentida baholash sanasiga yaqin sanadagi sotuv takliflari to'g'risida yetarli ma'lumot mavjud. 10-son MBS talablariga muvofiq kamida uchta o'xshash analog tanlab olindi, shu sababli sotuvlarni taqqoslash usuli qo'llanildi."
                : "Baholash obyektiga o'xshash obyektlarning sotuvlari to'g'risida yetarli va ishonchli ma'lumot mavjud emasligi sababli qiyosiy yondashuv qo'llanilmadi.",
            reason_cost: applied.indexOf('cost') >= 0
                ? "Obyektni tiklash (almashtirish) xarajatlari va eskirishi to'g'risida yetarli ma'lumot mavjud bo'lganligi sababli xarajat yondashuvi qo'llanildi."
                : "Xarajat yondashuvi obyektning bozor qiymatini aniq ko'rsata olmaydi, chunki xaridor obyekt uchun uni qayta qurish xarajatlaridan ko'p yoki kam to'lashi mumkin; shuningdek loyiha-smeta hujjatlari taqdim etilmagan. Shu sababli xarajat yondashuvidan voz kechildi.",
            reason_income: applied.indexOf('income') >= 0
                ? "Obyekt ijaraga berilishi va barqaror daromad keltirishi mumkinligi hamda ijara stavkalari to'g'risida ishonchli ma'lumot mavjudligi sababli daromad yondashuvi qo'llanildi."
                : "Baholash davrida obyekt joylashgan hududda obyekt mansub bo'lgan bozor segmentiga xos ijara stavkalari to'g'risida ishonchli ma'lumot mavjud emasligi sababli daromad yondashuvi qo'llanilmadi.",
            hbu_conclusion: 'Obyektning eng samarali foydalanilishi iqtisodiy nuqtai nazardan joriy faoliyat turi hisoblanadi.',
            weighting: 'count',
            scores: R.defaultScores(applied),
            attachments: {},
            company_documents: true,
            include_macro: true,
            include_methodology: true,
            act: InspectionAct.defaults()
        };
    };

    R.defaultScores = function (applied) {
        return R.CRITERIA.map(function () {
            var row = {};
            FV.Enum.ValuationApproach.cases.forEach(function (a) { row[a] = applied.indexOf(a) >= 0 ? 1 : 0; });
            return row;
        });
    };

    R.reconciliation = function (o, scores) {
        scores = scores || R.values(o).scores;
        var applied = FV.Obj.approachList(o);
        var by = {}, sums = {}, total = 0, weights = {}, reconciled = 0;
        FV.Enum.ValuationApproach.cases.forEach(function (a) {
            by[a] = R.CRITERIA.map(function (c, i) { return applied.indexOf(a) >= 0 ? Math.max(0, Number(((scores || [])[i] || {})[a] || 0)) : 0; });
            sums[a] = by[a].reduce(function (s, x) { return s + x; }, 0);
            total += sums[a];
        });
        FV.Enum.ValuationApproach.cases.forEach(function (a) {
            var value = o['value_' + a];
            weights[a] = total > 0 && value !== null && value !== undefined ? sums[a] / total : 0;
            reconciled += weights[a] * Number(value || 0);
        });
        var wsum = Object.keys(weights).reduce(function (s, k) { return s + weights[k]; }, 0);
        if (wsum > 0 && Math.abs(wsum - 1) > 0.0001) {
            Object.keys(weights).forEach(function (k) { weights[k] = weights[k] / wsum; });
            reconciled /= wsum;
        }
        return { scores: by, weights: weights, reconciled: reconciled };
    };

    R.reconciledValue = function (o) {
        var rep = o.report && typeof o.report === 'object' ? o.report : {};
        var scores = rep.scores || R.defaultScores(FV.Obj.approachList(o));
        var r = R.reconciliation(o, scores).reconciled;
        return r > 0 ? Math.round(r / 1000) * 1000 : null;
    };

    function isImage(a) { return /^image\//.test(a.mime || '') || /\.(jpe?g|png|gif|webp|bmp)$/i.test(a.original_name || a.path || ''); }
    FV.isImage = isImage;

    /**
     * The page "Preparing the report" is not used for now: its buttons are
     * hidden and its address leads to the object. The page, its data and the
     * printed report stay as they are; true brings it back.
     */
    R.PREPARATION = false;

    R.checklist = function (o) {
        var applied = FV.Obj.approachList(o);
        var appraiser = o.appraiser_id ? FV.DB.find('users', o.appraiser_id) : null;
        var included = FV.Obj.analogs('real_estates', o).filter(function (a) { return a.included && FV.Analog && FV.Analog.isUsable(a); }).length;
        var out = [];
        out.push([FV.__('Owner or customer is linked'), clientsOf(o).length > 0]);
        out.push([FV.__('Appraiser with a qualification certificate'), !!(appraiser && FV.filled(appraiser.certificate_number))]);
        out.push([FV.__('Valuation and inspection dates'), !!o.valuation_date && !!o.inspection_date]);
        out.push([FV.__('Total area and cadastral number'), Number(o.total_area) > 0 && FV.filled(o.cadastral_number)]);
        out.push([FV.__('At least three analogues for the comparative approach'), applied.indexOf('comparative') < 0 || included >= 3]);
        out.push([FV.__('Values of the applied approaches'), applied.length > 0 && applied.every(function (a) { return o['value_' + a] !== null && o['value_' + a] !== undefined; })]);
        out.push([FV.__('Market value'), o.market_value !== null && o.market_value !== undefined]);
        // ENSO, NSO 6 pp. 128-129, 202-203: the results are reconciled by criteria, not simply averaged,
        // and a large gap between them is explained in the report.
        if (applied.length > 1) {
            var w = R.reconciliation(o).weights, ws = applied.map(function (a) { return w[a] || 0; });
            out.push([FV.__('Weights of the approaches set by the criteria (not a simple average)'), ws.some(function (x) { return Math.abs(x - ws[0]) > 0.0001; })]);
            var vals = applied.map(function (a) { return Number(o['value_' + a]); }).filter(function (v) { return v > 0; });
            if (vals.length > 1) {
                out.push([FV.__('Results of the approaches differ by less than 30% (otherwise explain why)'), Math.max.apply(null, vals) / Math.min.apply(null, vals) <= 1.3]);
            }
        }
        out.push([FV.__('Report number (given when the valuation is completed)'), FV.filled(o.report_number)]);
        out.push([FV.__('Photos of the object'), FV.Obj.attachments('real_estates', o).some(isImage)]);
        out.push([FV.__('Company details (TIN, bank account)'), FV.filled(FV.Setting.get('inn')) && FV.filled(FV.Setting.get('bank_account'))]);
        return out;
    };

    R.steps = function (o) {
        var applied = FV.Obj.approachList(o);
        var appraiser = o.appraiser_id ? FV.DB.find('users', o.appraiser_id) : null;
        var included = FV.Obj.analogs('real_estates', o).filter(function (a) { return a.included && FV.Analog && FV.Analog.isUsable(a); }).length;
        return {
            documents: clientsOf(o).length > 0 && FV.filled(o.cadastral_number),
            object: Number(o.total_area) > 0 && FV.filled(o.address) && !!o.region_id,
            inspection: !!o.inspection_date && FV.Obj.attachments('real_estates', o).some(isImage),
            analogs: applied.indexOf('comparative') < 0 || (included >= 3 && o.value_comparative !== null && o.value_comparative !== undefined),
            approaches: applied.length > 0 && applied.every(function (a) { return o['value_' + a] !== null && o['value_' + a] !== undefined; }) && o.market_value !== null && o.market_value !== undefined,
            report: !!(appraiser && FV.filled(appraiser.certificate_number)) && FV.filled(FV.Setting.get('inn')) && FV.filled(FV.Setting.get('bank_account'))
        };
    };

    /**
     * What keeps each step from being done (the same rules as R.steps), and
     * where it is filled in: the page shows it under the step, so nobody
     * looks for it on this page when it is on the object page or in Settings.
     * Where: 'object', 'analogs', 'settings', 'appraiser', 'field:<name>' or
     * 'step:<key>' (on this page).
     */
    R.gaps = function (o) {
        var applied = FV.Obj.approachList(o);
        var appraiser = o.appraiser_id ? FV.DB.find('users', o.appraiser_id) : null;
        var included = FV.Obj.analogs('real_estates', o).filter(function (a) { return a.included && FV.Analog && FV.Analog.isUsable(a); }).length;
        var none = function (v) { return v === null || v === undefined; };
        var g = { documents: [], object: [], inspection: [], analogs: [], approaches: [], report: [] };
        if (!clientsOf(o).length) g.documents.push([FV.__('Owner'), 'object']);
        if (!FV.filled(o.cadastral_number)) g.documents.push([FV.__('Cadastral number'), 'object']);
        if (!(Number(o.total_area) > 0)) g.object.push([FV.__('Total area'), 'object']);
        if (!FV.filled(o.address)) g.object.push([FV.__('Address'), 'object']);
        if (!o.region_id) g.object.push([FV.__('Region'), 'object']);
        if (!o.inspection_date) g.inspection.push([FV.__('Inspection date'), 'field:inspection_date']);
        if (!FV.Obj.attachments('real_estates', o).some(isImage)) g.inspection.push([FV.__('Photos of the object'), 'step:documents']);
        if (applied.indexOf('comparative') >= 0) {
            if (included < 3) g.analogs.push([FV.__('At least three analogues'), 'analogs']);
            if (none(o.value_comparative)) g.analogs.push([FV.__('Value by the comparative approach'), 'analogs']);
        }
        if (!applied.length) g.approaches.push([FV.__('The approaches are not chosen'), 'object']);
        applied.forEach(function (a) {
            if (none(o['value_' + a])) g.approaches.push([FV.__('Value by the approach') + ': ' + FV.Enum.ValuationApproach.label(a), 'object']);
        });
        if (none(o.market_value)) g.approaches.push([FV.__('Final market value'), 'field:market_value']);
        if (!appraiser) g.report.push([FV.__('Appraiser'), 'object']);
        else if (!FV.filled(appraiser.certificate_number)) g.report.push([FV.__('Qualification certificate of the appraiser'), 'appraiser']);
        if (!FV.filled(FV.Setting.get('inn')) || !FV.filled(FV.Setting.get('bank_account'))) g.report.push([FV.__('Company details (TIN, bank account)'), 'settings']);
        return g;
    };
    /** Steps that do not apply to the object: the analogues when the comparative approach is not chosen. */
    R.notNeeded = function (o) { return { analogs: FV.Obj.approachList(o).indexOf('comparative') < 0 }; };

    /** RealEstate::isFlat */
    R.isFlat = function (o) {
        var f = String(R.values(o)['function'] || '');
        return o.kind === 'residential' && f.replace(/[‘’ʻʼ]/g, "'").toLowerCase() === "ko'p qavatli turar joy";
    };

    /* ------------------------------------------------------------------ */
    /* Model hooks                                                         */
    /* ------------------------------------------------------------------ */

    function cadastral(value) {
        if (value === null || value === undefined) return null;
        value = String(value).replace(/\s+/g, '').replace(/[:/]+$/, '');
        var digits = value.replace(/\D/g, '');
        if (digits.length === 19 && /^[\d:/.\-]+$/.test(value)) {
            value = digits.slice(0, 10).match(/.{2}/g).join(':') + ':' + digits.slice(10, 15) + '/' + digits.slice(15);
        }
        return value !== '' ? value : null;
    }
    FV.cadastral = cadastral;

    FV.OBJECT_TABLES.forEach(function (t) {
        DB.hooks[t] = DB.hooks[t] || {};
        DB.hooks[t].creating = function (row) {
            if (!row.verify_code) row.verify_code = FV.verifyCode();
            if (row.created_by === undefined || row.created_by === null) row.created_by = FV.Auth.id();
            if (!row.status) row.status = 'new';
            if (row.organization_id === undefined) row.organization_id = FV.Tenant.id();
        };
        DB.hooks[t].saving = function (row, original) {
            if (row.status === 'completed') {
                if (!row.completed_at) row.completed_at = FV.date.now();
                if (FV.blank(row.report_number)) row.report_number = FV.DocumentNumber.next('report');
            } else if (original && original.status !== row.status) {
                row.completed_at = null;
            }
            if (t === 'real_estates') realEstateSaving(row, original);
            if (DB.hooks[t].after) DB.hooks[t].after(row, original);
        };
    });
    ['clients', 'users'].forEach(function (t) {
        DB.hooks[t] = DB.hooks[t] || {};
        var prev = DB.hooks[t].creating;
        DB.hooks[t].creating = function (row) {
            if (prev) prev(row);
            if (t === 'clients' && row.organization_id === undefined) row.organization_id = FV.Tenant.id();
            if (t === 'clients' && (row.created_by === undefined || row.created_by === null)) row.created_by = FV.Auth.id(); // Client::booted
        };
    });

    function realEstateSaving(o, original) {
        if ('cadastral_number' in o) o.cadastral_number = cadastral(o.cadastral_number);
        var report = o.report && typeof o.report === 'object' && !Array.isArray(o.report) ? Object.assign({}, o.report) : {};
        var origApproaches = original ? (original.approaches || []) : [];
        var dirtyApproaches = JSON.stringify(o.approaches || []) !== JSON.stringify(origApproaches);
        if (dirtyApproaches && Array.isArray(report.scores)) {
            var added = (o.approaches || []).filter(function (a) { return origApproaches.indexOf(a) < 0; });
            var scores = JSON.parse(JSON.stringify(report.scores));
            added.forEach(function (a) {
                if (scores.reduce(function (s, row) { return s + Number((row || {})[a] || 0); }, 0) === 0) {
                    scores.forEach(function (row, i) { scores[i] = Object.assign({}, row); scores[i][a] = 1; });
                }
            });
            if (JSON.stringify(scores) !== JSON.stringify(report.scores)) { report.scores = scores; o.report = report; }
        }
        var reconciled = R.reconciledValue(o);
        var value = o.market_value !== null && o.market_value !== undefined && o.market_value !== '' ? Number(o.market_value) : null;
        var dirtyValue = !original || String(original.market_value === undefined ? null : original.market_value) !== String(o.market_value === undefined ? null : o.market_value);
        if (!original && (value === null)) dirtyValue = false;
        var manual = dirtyValue
            ? value !== null && (reconciled === null || Math.abs(value - reconciled) >= 0.005)
            : !!report.final_typed && value !== null;
        if (manual !== !!report.final_typed) {
            report = Object.assign({}, o.report || {});
            if (manual) report.final_typed = true; else delete report.final_typed;
            o.report = report;
        }
        if (!manual) o.market_value = reconciled;
    }
})();
