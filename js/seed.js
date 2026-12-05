/*
 * Namuna ma’lumotlar: birinchi ochilganda tizim bo‘sh ko‘rinmasligi uchun.
 * "Tizim holati" sahifasidan o‘chirib, bo‘sh tizim bilan boshlash mumkin.
 * Kirish: admin / admin12345, baholovchi / baho12345, operator / operator123.
 */
(function () {
    'use strict';

    var FV = window.FV;

    var PW = {
        admin: 'ac81c22ec1d884ef398738d33a44d56d2f515e45d69dba8569f8f252422c7684', // admin12345
        baho: 'f97f4d3cbb25f1d4e91209f6e6b6e7a0fc2ff205714c87afee27f0e32c1133ba', // baho12345
        operator: '390c275da1f04ce0d2967b338ccd3cc1ce801c35ff9a48d4edd9dd1aab93a5af' // operator123
    };

    function adminUser() {
        return { name: 'Administrator', email: 'admin', role: 'admin', position: 'Direktor', phone: '+998 90 000 00 01', active: true, password: PW.admin, created_by: null };
    }

    /** Bo‘sh tizim: faqat administrator (fair-value'dagi kabi). */
    FV.seedMinimal = function () {
        FV.db.insert('users', adminUser(), { quiet: true });
    };

    FV.seed = function () {
        var db = FV.db;
        var ins = function (col, rec) { return db.insert(col, rec, { quiet: true }); };

        // Takrorlanadigan tasodifiy sonlar (har safar bir xil namuna)
        var seed = 20261205;
        var rnd = function () {
            seed |= 0; seed = seed + 0x6D2B79F5 | 0;
            var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
            t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
            return ((t ^ t >>> 14) >>> 0) / 4294967296;
        };
        var pick = function (a) { return a[Math.floor(rnd() * a.length)]; };
        var int = function (a, b) { return a + Math.floor(rnd() * (b - a + 1)); };
        var round = function (n, step) { return Math.round(n / step) * step; };
        var daysAgo = function (n, h) {
            var d = new Date();
            d.setDate(d.getDate() - n);
            d.setHours(h == null ? int(9, 18) : h, int(0, 59), 0, 0);
            // Bugungi sana kelajakdagi soatga tushmasin
            if (d > new Date()) d = new Date(Date.now() - int(5, 90) * 60000);
            return d.toISOString();
        };
        var dateOnly = function (iso) { return iso.slice(0, 10); };

        /* ---------- Foydalanuvchilar ---------- */
        var admin = ins('users', Object.assign(adminUser(), { created_at: daysAgo(400) }));
        var a1 = ins('users', { name: 'Karimov Sardor', email: 'baholovchi', role: 'appraiser', position: 'Baholovchi', phone: '+998 90 123 45 67', active: true, password: PW.baho, created_by: admin.id, created_at: daysAgo(390) });
        var a2 = ins('users', { name: 'Yusupova Dilnoza', email: 'dilnoza@fairvalue.uz', role: 'appraiser', position: 'Katta baholovchi', phone: '+998 91 234 56 78', active: true, password: PW.baho, created_by: admin.id, created_at: daysAgo(380) });
        var a3 = ins('users', { name: 'Toshmatov Bekzod', email: 'bekzod@fairvalue.uz', role: 'appraiser', position: 'Baholovchi', phone: '+998 93 345 67 89', active: true, password: PW.baho, created_by: admin.id, created_at: daysAgo(200) });
        ins('users', { name: 'Rahimova Nigora', email: 'operator', role: 'operator', position: 'Operator', phone: '+998 94 456 78 90', active: true, password: PW.operator, created_by: admin.id, created_at: daysAgo(300) });
        var appraisers = [a1, a2, a3, a1, a2];

        /* ---------- Tashkilotlar ---------- */
        var org1 = ins('organizations', { name: '«Ipoteka-bank» ATB Yunusobod filiali', inn: '200 004 520', director: 'Saidov Anvar', phone: '+998 71 233 00 11', address: 'Toshkent sh., Yunusobod tumani', active: true, created_by: admin.id, created_at: daysAgo(360) });
        var org2 = ins('organizations', { name: 'Majburiy ijro byurosi Toshkent shahar boshqarmasi', inn: '201 122 334', director: 'Qodirov Botir', phone: '+998 71 239 45 67', address: 'Toshkent sh., Mirobod tumani', active: true, created_by: admin.id, created_at: daysAgo(350) });
        var orgs = [org1.id, org2.id, null, null, null];

        /* ---------- Hududlar ---------- */
        var REG = window.FV_REGIONS || [];
        var place = function () {
            var r = rnd() < 0.55 ? REG[0] : pick(REG);
            var d = pick(r.districts);
            return { region: r.name, district: d.name };
        };
        var STREETS = ['Amir Temur ko‘chasi', 'Mustaqillik shoh ko‘chasi', 'Navoiy ko‘chasi', 'Bobur ko‘chasi', 'Bunyodkor shoh ko‘chasi', 'Mirzo Ulug‘bek ko‘chasi', 'Istiqlol ko‘chasi', 'Farobiy ko‘chasi', 'Qatortol ko‘chasi', 'Shota Rustaveli ko‘chasi', 'Chilonzor-9 mavzesi', 'Yunusobod-4 mavzesi'];
        var address = function () { return pick(STREETS) + ', ' + int(1, 140) + '-uy' + (rnd() < 0.5 ? ', ' + int(1, 90) + '-xonadon' : ''); };

        /* ---------- Mijozlar ---------- */
        var PEOPLE = [
            ['Abdullayev', 'Jamshid', 'Rustamovich'], ['Karimova', 'Malika', 'Alisherovna'], ['Ergashev', 'Otabek', 'Olimovich'],
            ['Nazarova', 'Shahnoza', 'Baxtiyorovna'], ['Xolmatov', 'Ulug‘bek', 'Tohirovich'], ['Sobirova', 'Gulnora', 'Ikromovna'],
            ['Mirzayev', 'Sherzod', 'Akmalovich'], ['To‘xtayeva', 'Zilola', 'Farhodovna'], ['Qosimov', 'Davron', 'Shavkatovich'],
            ['Umarov', 'Behruz', 'Nodirovich'], ['Ismoilova', 'Feruza', 'Raxmatullayevna'], ['Jo‘rayev', 'Sanjar', 'Hamidovich']
        ];
        var clients = [];
        PEOPLE.forEach(function (p, i) {
            var pl = place();
            var created = daysAgo(int(5, 360));
            clients.push(ins('clients', {
                type: 'individual', last_name: p[0], first_name: p[1], middle_name: p[2],
                birth_date: (1965 + int(0, 35)) + '-' + String(int(1, 12)).padStart(2, '0') + '-' + String(int(1, 28)).padStart(2, '0'),
                pinfl: String(3 + i % 3) + String(int(1e12, 9.9e12)).slice(0, 13),
                passport_series: pick(['AA', 'AB', 'AC', 'AD']), passport_number: String(int(1000000, 9999999)),
                passport_issued_by: FV_REGIONS.length ? pl.district + ' IIB' : '', passport_issued_at: '20' + int(15, 23) + '-0' + int(1, 9) + '-1' + int(0, 9),
                phone: '+998 9' + int(0, 9) + ' ' + int(100, 999) + ' ' + int(10, 99) + ' ' + int(10, 99),
                region: pl.region, district: pl.district, address: address(),
                created_by: pick([a1.id, a2.id, admin.id]), created_at: created, updated_at: created
            }));
        });
        [
            ['«Orient Savdo» MChJ', 'Raximov Akmal'], ['«Buxoro Tekstil» AJ', 'Hasanov Rustam'], ['«Samarqand Agro Invest» MChJ', 'Nurmatov Ilhom'],
            ['«Toshkent Logistika» MChJ', 'Aliyev Sherzod'], ['«Farg‘ona Qurilish Servis» MChJ', 'Qurbonov Jahongir']
        ].forEach(function (c) {
            var pl = place();
            var created = daysAgo(int(10, 360));
            clients.push(ins('clients', {
                type: 'legal', company_name: c[0], director: c[1], inn: String(int(200000000, 309999999)), oked: String(int(10000, 96000)),
                bank_name: pick(['«Kapitalbank» ATB', '«Hamkorbank» ATB', '«Asaka» banki', '«Ipoteka-bank» ATB']), bank_mfo: '0' + int(1000, 1199),
                bank_account: '2020 8000 ' + int(1000, 9999) + ' ' + int(1000, 9999) + ' ' + int(1000, 9999),
                phone: '+998 71 ' + int(200, 299) + ' ' + int(10, 99) + ' ' + int(10, 99), email: 'info@' + c[0].replace(/[^A-Za-z]/g, '').toLowerCase().slice(0, 10) + '.uz',
                region: pl.region, district: pl.district, address: address(),
                created_by: pick([a1.id, a2.id, admin.id]), created_at: created, updated_at: created
            }));
        });

        /* ---------- Baholash obyektlari ---------- */
        var counter = 0;
        var objects = [];
        /** Yoshi bo‘yicha holat: eski obyektlar ko‘proq yakunlangan. */
        var common = function (age, value, purposePool, approaches) {
            var pl = place();
            var created = daysAgo(age);
            var status = age > 45 ? (rnd() < 0.85 ? 'completed' : 'cancelled')
                : age > 20 ? pick(['completed', 'completed', 'review', 'in_progress'])
                    : age > 7 ? (age % 2 === 0 ? 'completed' : pick(['in_progress', 'review']))
                        : pick(['new', 'new', 'in_progress']);
            var fee = round(value * (0.002 + rnd() * 0.003), 50000) || 300000;
            fee = Math.min(Math.max(fee, 300000), 15000000);
            var approachesSel = approaches.filter(function (a, i) { return i === 0 || rnd() < 0.6; });
            var values = {};
            approachesSel.forEach(function (a) { values['value_' + a] = round(value * (0.92 + rnd() * 0.16), 1000); });
            var done = status === 'completed' || status === 'review';
            var appraiser = pick(appraisers);
            var rec = Object.assign({
                owner_id: pick(clients).id, purpose: pick(purposePool), approaches: approachesSel,
                organization_id: pick(orgs),
                region: pl.region, district: pl.district, address: address(),
                market_value: status === 'new' ? null : round(value, 1000),
                valuation_date: dateOnly(daysAgo(Math.max(age - int(1, 5), 0))), inspection_date: dateOnly(daysAgo(Math.max(age - 1, 0))),
                contract_number: 'SH-' + (++counter) + '/' + new Date(created).getFullYear(), contract_date: dateOnly(created),
                service_fee: fee, paid_amount: done ? (rnd() < 0.8 ? FV.ui.withVat(fee) : round(fee / 2, 1000)) : (rnd() < 0.3 ? round(fee / 2, 1000) : 0),
                verify_code: FV.verifyCode(), status: status, appraiser_id: appraiser.id,
                created_by: pick([appraiser.id, admin.id]), created_at: created,
                updated_at: daysAgo(Math.max(age - int(1, Math.min(age, 9) || 1), 0))
            }, status === 'new' ? {} : values);
            // Yaqinda yakunlanganlar shu oyga tushsin (bosh sahifadagi "Shu oyda yakunlangan")
            if (status === 'completed') rec.completed_at = age <= 20 ? daysAgo(int(1, 3)) : daysAgo(Math.max(age - int(2, 8), 1));
            if (status === 'new') { rec.market_value = null; }
            return rec;
        };

        var RE_NON = [['Savdo do‘koni binosi', 'Savdo', 85, 600000000], ['Ofis binosi', 'Ofis', 240, 1900000000], ['Omborxona', 'Omborxona', 620, 1300000000],
            ['Ishlab chiqarish sexi', 'Ishlab chiqarish', 1200, 3100000000], ['Kafe binosi', 'Umumiy ovqatlanish binosi', 160, 950000000],
            ['Avtoservis binosi', 'Xizmat ko‘rsatish binosi', 310, 1150000000], ['Mehmonxona binosi', 'Maxsus bino', 980, 5400000000], ['Issiqxona majmuasi', 'Issiqxona', 2500, 1700000000]];
        var RE_RES = [['3 xonali kvartira', 'Ko‘p qavatli turar joy', 78, 820000000, 3], ['2 xonali kvartira', 'Ko‘p qavatli turar joy', 54, 610000000, 2],
            ['Xususiy turar-joy uyi', 'Xususiy turar joy', 210, 1450000000, 6], ['4 xonali kvartira', 'Ko‘p qavatli turar joy', 96, 1080000000, 4],
            ['1 xonali kvartira', 'Ko‘p qavatli turar joy', 38, 420000000, 1], ['Hovli joy', 'Xususiy turar joy', 160, 980000000, 5]];
        var cad = function (n) { var s = ''; for (var i = 0; i < n; i++) s += int(0, 9); return FV.formatCadastral('10' + s.slice(2)); };
        var ages = [350, 331, 305, 287, 262, 238, 215, 199, 176, 160, 141, 124, 108, 93, 79, 64, 52, 41, 33, 26, 19, 14, 9, 6, 3];
        ages.forEach(function (age, i) {
            var res = i % 3 === 1;
            var t = res ? pick(RE_RES) : pick(RE_NON);
            var area = round(t[2] * (0.8 + rnd() * 0.4), 0.1);
            var rec = Object.assign(common(age, t[3] * (0.85 + rnd() * 0.3), ['collateral', 'sale', 'notary', 'court', 'accounting', 'collateral'], ['comparative', 'cost', 'income']), {
                kind: res ? 'residential' : 'nonresidential', name: t[0], use: t[1],
                cadastral_number: cad(res ? 21 : 18), total_area: area, useful_area: round(area * 0.88, 0.1),
                living_area: res ? round(area * 0.6, 0.1) : null, land_area: res && t[1] !== 'Ko‘p qavatli turar joy' ? int(400, 900) : (res ? null : int(150, 3000)),
                floors_total: res ? int(4, 16) : int(1, 4), floor: 1, rooms: res ? t[4] : null, year_built: int(1965, 2022),
                wall_material: pick(FV.WALLS.slice(0, 6)), condition: pick(['good', 'fair', 'very_good', 'good']), completion: 100,
                features: FV.RE_FEATURES.map(function (f) { return f[0]; }).filter(function () { return rnd() < 0.75; })
            });
            if (res && rec.floors_total) rec.floor = int(1, rec.floors_total);
            objects.push(['real_estates', ins('real_estates', rec)]);
        });

        var ASSETS = [['Metall kesish dastgohi CNC-3020', 'machinery', 'Jinan Machinery', 1, 185000000], ['Kompyuter jamlanmasi (12 dona)', 'computers', 'HP', 12, 96000000],
            ['Ofis mebellari to‘plami', 'furniture', '«Mebel Lux»', 1, 42000000], ['Ekskavator JCB 3CX', 'special_vehicles', 'JCB', 1, 980000000],
            ['Traktor MTZ-82.1', 'agricultural', 'Belarus', 1, 310000000], ['Tikuv uskunalari liniyasi', 'equipment', 'Juki', 24, 260000000],
            ['Ombordagi qurilish materiallari', 'goods', '—', 1, 145000000]];
        [318, 245, 182, 120, 68, 37, 12].forEach(function (age, i) {
            var a = ASSETS[i];
            objects.push(['assets', ins('assets', Object.assign(common(age, a[4], ['collateral', 'charter_capital', 'accounting', 'liquidation'], ['cost', 'comparative']), {
                name: a[0], category: a[1], manufacturer: a[2], model: '', inventory_number: 'INV-' + int(1000, 9999),
                serial_number: 'SN' + int(100000, 999999), year_made: int(2012, 2024), quantity: a[3], unit: a[3] > 1 ? 'pcs' : 'set', condition: pick(['good', 'fair', 'very_good'])
            }))]);
        });

        var CARS = [['Chevrolet', 'Cobalt', 'Sedan', 1.5, 'petrol_methane', 132000000], ['Chevrolet', 'Gentra', 'Sedan', 1.5, 'petrol', 158000000],
            ['Chevrolet', 'Tracker', 'Krossover', 1.2, 'petrol', 248000000], ['Kia', 'K5', 'Sedan', 2.5, 'petrol', 395000000],
            ['BYD', 'Song Plus', 'Krossover', 1.5, 'hybrid', 430000000], ['Toyota', 'Camry', 'Sedan', 2.5, 'petrol', 470000000],
            ['Isuzu', 'NPR 75', 'Yuk mashinasi', 5.2, 'diesel', 520000000], ['Chevrolet', 'Malibu 2', 'Sedan', 2.0, 'petrol', 340000000]];
        var COLORS = ['Oq', 'Qora', 'Kumushrang', 'Kulrang', 'Ko‘k', 'Qizil'];
        var plate = function () { return String(int(1, 95)).padStart(2, '0') + ' ' + pick('ABDEFHKLMNOPQRSTUVXYZ'.split('')) + ' ' + int(100, 999) + ' ' + pick(['AA', 'BA', 'CA', 'DA', 'FB', 'KA']); };
        var vin = function () { var abc = 'ABCDEFGHJKLMNPRSTUVWXYZ0123456789', s = 'XWB'; for (var i = 0; i < 14; i++) s += abc[int(0, abc.length - 1)]; return s; };
        [276, 204, 152, 97, 58, 29, 17, 4].forEach(function (age, i) {
            var c = CARS[i];
            var year = int(2016, 2024);
            objects.push(['vehicles', ins('vehicles', Object.assign(common(age, c[5] * (1 - (2025 - year) * 0.04), ['collateral', 'sale', 'notary', 'court', 'inheritance'], ['comparative', 'cost']), {
                brand: c[0], model: c[1], body_type: c[2], engine_volume: c[3], fuel_type: c[4], year_made: year, color: pick(COLORS),
                plate_number: plate(), vin: vin(), engine_number: 'B15D2' + int(100000, 999999), tech_passport: 'AAF ' + int(1000000, 9999999),
                mileage: int(8, 160) * 1000, transmission: pick(['manual', 'automatic', 'automatic']), condition: pick(['good', 'very_good', 'fair'])
            }))]);
        });

        var OTHERS = [['«Orient Savdo» MChJ ustav kapitalidagi 40 % ulush', 'shares', 2300000000], ['«Ekopark» savdo belgisi', 'intangible', 380000000],
            ['Qurilishi tugallanmagan ko‘p qavatli uy (karkas)', 'unfinished_construction', 4100000000], ['Yer uchastkasidan foydalanish huquqi (0,5 ga)', 'land_rights', 760000000],
            ['Qoramollar podasi (42 bosh)', 'livestock', 650000000]];
        [341, 233, 166, 88, 21].forEach(function (age, i) {
            var o = OTHERS[i];
            objects.push(['other_assets', ins('other_assets', Object.assign(common(age, o[2], ['business', 'charter_capital', 'investment', 'sale'], ['income', 'cost', 'comparative']), {
                name: o[0], category: o[1], description: 'Hujjatlar to‘liq taqdim etilgan.'
            }))]);
        });

        /* ---------- Zarar kataloglari ---------- */
        var models = [
            ['Chevrolet', 'Cobalt', 'Yengil avtomobil', 'Sedan', '2013–2025', 120000], ['Chevrolet', 'Gentra', 'Yengil avtomobil', 'Sedan', '2013–2025', 120000],
            ['Chevrolet', 'Spark', 'Yengil avtomobil', 'Xetchbek', '2010–2022', 100000], ['Chevrolet', 'Nexia 3', 'Yengil avtomobil', 'Sedan', '2016–2020', 110000],
            ['Chevrolet', 'Tracker', 'Yengil avtomobil', 'Krossover', '2019–2025', 150000], ['Chevrolet', 'Malibu 2', 'Yengil avtomobil', 'Sedan', '2017–2025', 170000],
            ['Chevrolet', 'Damas', 'Yengil avtomobil', 'Miniven', '2005–2025', 90000], ['Kia', 'K5', 'Yengil avtomobil', 'Sedan', '2020–2025', 200000],
            ['BYD', 'Song Plus', 'Yengil avtomobil', 'Krossover', '2021–2025', 220000], ['Isuzu', 'NPR 75', 'Yuk avtomobili', 'Yuk mashinasi', '2008–2025', 180000]
        ].map(function (m) {
            return ins('car_models', { brand: m[0], model: m[1], category: m[2], body_type: m[3], years: m[4], labor_rate: m[5], created_by: admin.id, created_at: daysAgo(380) });
        });
        var priceDate = dateOnly(daysAgo(30));
        var parts = [
            ['Old bamper', 0, 1850000], ['Orqa bamper', 0, 1700000], ['Kapot', 0, 2400000], ['Old chap fara', 0, 1250000], ['Old o‘ng fara', 0, 1250000],
            ['Old chap qanot', 0, 980000], ['Old o‘ng eshik', 0, 2950000], ['Shamol oynasi', 0, 1600000], ['Radiator', 0, 1150000], ['Konditsioner radiatori', 0, 1320000],
            ['Old bamper', 1, 1950000], ['Kapot', 1, 2550000], ['Old bamper', 4, 2900000], ['Old chap fara', 4, 3400000], ['Old bamper', 7, 4600000], ['Yon oyna (chap)', 0, 450000]
        ];
        var spare = parts.map(function (p, i) {
            return ins('spare_parts', { name: p[0], car_model_id: models[p[1]].id, part_number: (models[p[1]].brand === 'Chevrolet' ? '9' : '8') + String(int(1000000, 9999999)), unit: 'pcs', price: p[2], price_date: priceDate, created_by: admin.id, created_at: daysAgo(370 - i) });
        });
        var small = [['Bamper qisqichlari (klipsa)', 'set', 85000], ['Fara mahkamlagichlari', 'set', 60000], ['Bolt va gaykalar to‘plami', 'set', 45000],
            ['Germetik', 'pcs', 70000], ['Ikki tomonlama yopishqoq lenta', 'm', 25000], ['Antifriz', 'l', 38000], ['Freon (konditsioner uchun)', 'kg', 180000],
            ['Shpaklyovka', 'kg', 65000], ['Gruntovka', 'l', 120000], ['Abraziv qog‘oz', 'set', 40000]].map(function (s, i) {
            return ins('small_parts', { name: s[0], unit: s[1], price: s[2], price_date: priceDate, created_by: admin.id, created_at: daysAgo(365 - i) });
        });
        [['Old bamper', 'replace', 1.2], ['Old bamper', 'paint', 2.5], ['Orqa bamper', 'replace', 1.1], ['Kapot', 'replace', 0.9], ['Kapot', 'paint', 3.2],
            ['Fara', 'replace', 0.6], ['Old qanot', 'replace', 1.8], ['Old qanot', 'paint', 2.4], ['Eshik', 'replace', 2.2], ['Eshik', 'repair', 3.0],
            ['Shamol oynasi', 'replace', 1.5], ['Radiator', 'replace', 1.4], ['Konditsioner tizimi', 'diagnostics', 1.0], ['G‘ildirak geometriyasi', 'diagnostics', 0.8]
        ].forEach(function (n, i) {
            ins('repair_norms', { part_name: n[0], car_model_id: i % 4 === 3 ? models[4].id : null, operation: n[1], hours: n[2], created_by: admin.id, created_at: daysAgo(360 - i) });
        });

        /* ---------- Zarar hisob-kitoblari ---------- */
        var incidents = ['Toshkent sh., Chilonzor tumani, Bunyodkor shoh ko‘chasi', 'Toshkent sh., Yunusobod tumani, Amir Temur ko‘chasi', 'Toshkent viloyati, Qibray tumani', 'Samarqand sh., Registon ko‘chasi'];
        [226, 133, 47, 11, 2].forEach(function (age, i) {
            var m = models[[0, 1, 4, 0, 7][i]];
            var rate = m.labor_rate;
            var items = [
                { type: 'part', name: 'Old bamper', quantity: 1, unit_price: (spare.find(function (s) { return s.car_model_id === m.id && s.name === 'Old bamper'; }) || spare[0]).price },
                { type: 'part', name: 'Old chap fara', quantity: 1, unit_price: 1250000 },
                { type: 'small_part', name: small[0].name, quantity: 1, unit_price: small[0].price },
                { type: 'small_part', name: small[1].name, quantity: 1, unit_price: small[1].price },
                { type: 'labor', name: 'Old bamper', operation: 'replace', quantity: 1, hours: 1.2, unit_price: rate },
                { type: 'labor', name: 'Old bamper', operation: 'paint', quantity: 1, hours: 2.5, unit_price: rate },
                { type: 'labor', name: 'Fara', operation: 'replace', quantity: 1, hours: 0.6, unit_price: rate },
                { type: 'paint', name: 'Bo‘yoq va lak (bamper)', quantity: 1, unit_price: 950000 }
            ];
            if (i % 2) items.push({ type: 'other', name: 'Evakuator xizmati', quantity: 1, unit_price: 350000 });
            var rec = Object.assign(common(age, 6000000, ['damage', 'insurance', 'court'], ['cost']), {
                car_model_id: m.id, vehicle_name: m.brand + ' ' + m.model, plate_number: plate(), vin: vin(), year_made: int(2017, 2024), color: pick(COLORS),
                mileage: int(10, 120) * 1000, incident_date: dateOnly(daysAgo(age + int(1, 6))), incident_place: incidents[i % incidents.length],
                incident_description: 'Yo‘l-transport hodisasi natijasida avtomobilning old qismi shikastlangan.',
                wear_percent: [0, 10, 15, 20, 5][i], labor_rate: rate, commodity_loss: [0, 1200000, 0, 800000, 0][i], items: items
            });
            var totals = FV.damageTotals(rec);
            rec.approaches = ['cost'];
            rec.value_cost = rec.market_value = totals.total;
            objects.push(['damage_cases', ins('damage_cases', rec)]);
        });

        /* ---------- Hisobot raqamlari (yakunlanganlar, sana tartibida) ---------- */
        objects.map(function (o) { return o[1]; })
            .filter(function (r) { return r.status === 'completed'; })
            .sort(function (x, y) { return x.completed_at < y.completed_at ? -1 : 1; })
            .forEach(function (r) {
                var y = new Date(r.completed_at).getFullYear();
                db.data.counters['report-' + y] = (db.data.counters['report-' + y] || 0) + 1;
                r.report_number = y + '/' + String(db.data.counters['report-' + y]).padStart(4, '0');
            });

        /* ---------- Jurnal ---------- */
        var acts = db.data.activity;
        var users = db.all('users');
        objects.slice(-12).forEach(function (o, i) {
            var r = o[1], u = users.find(function (x) { return x.id === r.created_by; }) || admin;
            acts.push({ id: acts.length + 1, at: r.created_at, user_id: u.id, user_name: u.name, action: 'create', subject: o[0], subject_id: r.id, title: FV.titleOf(o[0], r), details: '', agent: 'Chrome' });
            if (i % 3 === 0) acts.push({ id: acts.length + 1, at: daysAgo(i), user_id: u.id, user_name: u.name, action: 'login', subject: 'users', subject_id: u.id, title: u.name, details: '', agent: 'Chrome' });
        });
        acts.sort(function (x, y) { return x.at < y.at ? -1 : 1; }).forEach(function (a, i) { a.id = i + 1; });
        db.data.seq.activity = acts.length;
    };
})();
