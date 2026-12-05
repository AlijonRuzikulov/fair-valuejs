/*
 * Til: interfeys o‘zbek tilida (lotin) yozilgan, kirill varianti avtomatik
 * transliteratsiya qilinadi (fair-value: App\Support\Transliterator).
 *   FV.lang  — 'uz' (lotin) yoki 'oz' (kirill)
 *   FV.t(s)  — matnni joriy yozuvga o‘giradi
 *   FV.name(s) — bazadagi nom (kirill/lotin) joriy yozuvda
 */
(function () {
    'use strict';

    var FV = window.FV;

    var WORDS = {
        'litsenziya': 'лицензия', 'litsenziyasi': 'лицензияси', 'sotsial': 'социал', 'tsex': 'цех',
        'kompyuter': 'компьютер', 'kompyuterlar': 'компьютерлар', 'aprel': 'апрель', 'iyun': 'июнь', 'iyul': 'июль',
        'sentabr': 'сентябрь', 'oktabr': 'октябрь', 'noyabr': 'ноябрь', 'dekabr': 'декабрь', 'fevral': 'февраль',
        'yanvar': 'январь', 'yevro': 'евро', 'panel': 'панель', 'dvigatel': 'двигатель', 'model': 'модель',
        'modeli': 'модели', 'modellar': 'моделлар', 'modellari': 'моделлари', 'aksiyalar': 'акциялар', 'aksiya': 'акция',
        'stansiya': 'станция', 'funksiya': 'функция', 'parol': 'пароль', 'parolni': 'паролни', 'paroli': 'пароли',
        'profil': 'профиль', 'profilni': 'профилни', 'profilim': 'профилим', 'fayl': 'файл', 'fayllar': 'файллар',
        'faylni': 'файлни', 'faylga': 'файлга', 'mebel': 'мебель', 'kalkulyator': 'калькулятор',
        'avtomobil': 'автомобиль', 'avtomobillar': 'автомобиллар', 'avtomobilni': 'автомобилни', 'servis': 'сервис',
        'dizel': 'дизель', 'gibrid': 'гибрид', 'elektr': 'электр', 'obyekt': 'объект', 'obyektlar': 'объектлар',
        'obyekti': 'объекти', 'obyektni': 'объектни', 'obyektlari': 'объектлари', 'obyektlarni': 'объектларни',
        'subyekt': 'субъект', 'sertifikat': 'сертификат', 'region': 'регион', 'shtamp': 'штамп', 'press': 'пресс',
        'kompensatsiya': 'компенсация', 'plyus': 'плюс', 'brauzer': 'браузер', 'brauzerda': 'браузерда',
        'brauzerning': 'браузернинг', 'eksport': 'экспорт', 'import': 'импорт', 'login': 'логин', 'loginni': 'логинни',
        'statistika': 'статистика', 'diagnostika': 'диагностика', 'texnika': 'техника', 'texnikasi': 'техникаси',
        'inventar': 'инвентарь', 'aktivlar': 'активлар', 'pasport': 'паспорт', 'pasporti': 'паспорти',
        'kurs': 'курс', 'kurslari': 'курслари', 'kursi': 'курси', 'valyuta': 'валюта', 'sentyabr': 'сентябрь',
        'yanvardan': 'январдан', 'tsentr': 'марказ', 'avgust': 'август', 'mart': 'март', 'may': 'май'
    };

    var STEMS = [
        ['konditsioner', 'кондиционер'], ['mototsikl', 'мотоцикл'], ['operatsion', 'операцион'],
        ['funksional', 'функционал'], ['funksiya', 'функция'], ['aksiya', 'акция'], ['litsenziya', 'лицензия'],
        ['jshshir', 'ЖШШИР'], ['aqsh', 'АҚШ'], ['stir', 'СТИР'], ['obyekt', 'объект'], ['subyekt', 'субъект'],
        ['kompensatsiya', 'компенсация']
    ];

    var KEEP = ['Fair', 'Value', 'FAIR', 'VALUE', 'FV', 'USD', 'EUR', 'RUB', 'GBP', 'CNY', 'KZT', 'UZS', 'QR', 'PDF',
        'CSV', 'Excel', 'Word', 'Telegram', 'E-mail', 'email', 'VIN', 'ID', 'OKED', 'Chevrolet', 'Daewoo', 'Nexia',
        'Cobalt', 'Spark', 'Gentra', 'Lacetti', 'Malibu', 'Damas', 'Labo', 'Matiz', 'Tracker', 'Onix', 'Captiva',
        'Equinox', 'Tahoe', 'Isuzu', 'MAN', 'BYD', 'Kia', 'Hyundai', 'Toyota', 'Lada', 'GM', 'MChJ', 'LLC', 'JSON',
        'HTML', 'CSS', 'JS', 'IP', 'AI', 'GitHub', 'localStorage'];

    var MAP = {
        'sh': 'ш', 'ch': 'ч', 'yo': 'ё', 'yu': 'ю', 'ya': 'я', 'ye': 'е',
        'a': 'а', 'b': 'б', 'd': 'д', 'e': 'е', 'f': 'ф', 'g': 'г', 'h': 'ҳ', 'i': 'и', 'j': 'ж', 'k': 'к', 'l': 'л',
        'm': 'м', 'n': 'н', 'o': 'о', 'p': 'п', 'q': 'қ', 'r': 'р', 's': 'с', 't': 'т', 'u': 'у', 'v': 'в', 'x': 'х',
        'y': 'й', 'z': 'з', 'c': 'с', 'w': 'в'
    };
    var VOWELS = 'aeiou';

    function matchCase(original, converted) {
        var letters = original.replace(/[^A-Za-z]/g, '');
        if (!letters) return converted;
        if (letters.length > 1 && letters.toUpperCase() === letters) return converted.toUpperCase();
        if (letters[0] === letters[0].toUpperCase()) return converted.charAt(0).toUpperCase() + converted.slice(1);
        return converted;
    }

    function word(w) {
        if (KEEP.indexOf(w) !== -1 || w.replace(/'/g, '') === '') return w;
        var m = w.match(/^([A-Za-z]+)'([a-z]+)$/);
        if (m && KEEP.indexOf(m[1]) !== -1) return m[1] + '’' + word(m[2]);
        if (/^[IVX]{2,}$/.test(w)) return w;
        m = w.match(/^([A-Z]{2,})(ga|ka|qa|da|ta|dan|tan|dagi|ning|ni|lar|larga|larning|larni|larda)$/);
        if (m) return word(m[1]).toUpperCase() + word(m[2]);

        var lower = w.toLowerCase();
        if (WORDS[lower]) return matchCase(w, WORDS[lower]);
        for (var s = 0; s < STEMS.length; s++) {
            if (lower.indexOf(STEMS[s][0]) === 0) { lower = STEMS[s][1] + lower.slice(STEMS[s][0].length); break; }
        }
        lower = lower.replace(/tsiya/g, 'ция');

        var out = '', i = 0, len = lower.length;
        while (i < len) {
            var ch = lower[i], next = lower[i + 1] || '', prev = i > 0 ? lower[i - 1] : '';
            if (ch.charCodeAt(0) > 127) { out += ch; i++; continue; }
            if (ch === "'") { out += (i > 0 && i < len - 1) ? 'ъ' : "'"; i++; continue; }
            if ((ch === 'o' || ch === 'g') && next === "'") { out += ch === 'o' ? 'ў' : 'ғ'; i += 2; continue; }
            if (ch === 's' && next === "'" && lower[i + 2] === 'h') { out += 'сҳ'; i += 3; continue; }
            if (ch === 'e' && (i === 0 || (prev && VOWELS.indexOf(prev) !== -1))) { out += 'э'; i++; continue; }
            if (ch === 'y' && next === 'o' && lower[i + 2] === "'") { out += 'й'; i++; continue; }
            if (ch === 't' && next === 's' && i === 0) { out += 'ц'; i += 2; continue; }
            if (next && MAP[ch + next]) { out += MAP[ch + next]; i += 2; continue; }
            out += MAP[ch] || ch;
            i++;
        }
        return matchCase(w, out);
    }

    /** Lotin → kirill. */
    FV.toCyrillic = function (text) {
        text = String(text).replace(/[‘’ʻʼ`´]/g, "'");
        return text.replace(/(<[^>]+>|https?:\/\/\S+|\S+@\S+|\{[^}]*\}|&[a-z]+;|\b[Ee]-mail\b|\b(?=[A-Z0-9-]*\d)[A-Z0-9]+(?:-[A-Z0-9]+)+\b|\b(?:[a-z0-9-]+\.)+(?:uz|ru|com|org|net|js|css|html)\b)|([A-Za-z']+)/g, function (all, keep, w) {
            return keep ? keep : word(w);
        });
    };

    var LATIN = {
        'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'ғ': 'g‘', 'д': 'd', 'е': 'e', 'ё': 'yo', 'ж': 'j', 'з': 'z', 'и': 'i',
        'й': 'y', 'к': 'k', 'қ': 'q', 'л': 'l', 'м': 'm', 'н': 'n', 'о': 'o', 'п': 'p', 'р': 'r', 'с': 's', 'т': 't',
        'у': 'u', 'ў': 'o‘', 'ф': 'f', 'х': 'x', 'ҳ': 'h', 'ц': 's', 'ч': 'ch', 'ш': 'sh', 'щ': 'sh', 'ъ': '’', 'ы': 'i',
        'ь': '', 'э': 'e', 'ю': 'yu', 'я': 'ya'
    };
    var CYR_VOWELS = 'аеёиоуўэюя';
    var isUpper = function (c) { return !!c && c !== c.toLowerCase() && c === c.toUpperCase(); };
    var isLowerLetter = function (c) { return !!c && c !== c.toUpperCase() && c === c.toLowerCase(); };
    var isLetter = function (c) { return !!c && c.toLowerCase() !== c.toUpperCase(); };

    /** Kirill → lotin (mo‘ljallar ro‘yxati kirillda saqlangan). */
    FV.toLatin = function (text) {
        var chars = Array.from(String(text)), out = '';
        for (var i = 0; i < chars.length; i++) {
            var ch = chars[i], lower = ch.toLowerCase();
            if (!(lower in LATIN)) { out += ch; continue; }
            var prev = (chars[i - 1] || '').toLowerCase();
            var afterVowel = prev && (CYR_VOWELS.indexOf(prev) !== -1 || prev === 'ъ' || prev === 'ь');
            var lat = lower === 'е' ? ((!prev || !isLetter(prev) || afterVowel) ? 'ye' : 'e')
                : lower === 'ц' ? (prev && CYR_VOWELS.indexOf(prev) !== -1 ? 'ts' : 's')
                    : LATIN[lower];
            if (ch !== lower && lat) {
                var next = chars[i + 1] || '', before = chars[i - 1] || '';
                var upperWord = isUpper(next) || (isUpper(before) && !isLowerLetter(next));
                lat = upperWord ? lat.toUpperCase() : lat.charAt(0).toUpperCase() + lat.slice(1);
            }
            out += lat;
        }
        return out;
    };

    /* ---------------- Joriy til ---------------- */

    FV.LANGS = { uz: { label: 'O‘zbekcha (lotin)', short: 'O‘z' }, oz: { label: 'Ўзбекча (кирилл)', short: 'Ўз' } };
    try { FV.lang = localStorage.getItem('fairvalue-lang') || 'uz'; } catch (e) { FV.lang = 'uz'; }
    if (!FV.LANGS[FV.lang]) FV.lang = 'uz';

    var cache = {};
    FV.t = function (s) {
        if (s === null || s === undefined) return '';
        s = String(s);
        if (FV.lang !== 'oz') return s;
        if (!(s in cache)) cache[s] = FV.toCyrillic(s);
        return cache[s];
    };
    /** t() + esc(): HTML ichiga qo‘yish uchun. */
    FV.e = function (s) { return FV.esc(FV.t(s)); };

    /** Foydalanuvchi kiritgan yoki ro‘yxatdagi nom: kirillda yozilgan bo‘lsa ham joriy yozuvda. */
    FV.name = function (s) {
        if (!s) return '';
        var hasCyr = /[Ѐ-ӿ]/.test(s);
        if (FV.lang === 'oz') return hasCyr ? s : FV.toCyrillic(s);
        return hasCyr ? FV.toLatin(s) : s;
    };

    FV.setLang = function (lang) {
        FV.lang = FV.LANGS[lang] ? lang : 'uz';
        try { localStorage.setItem('fairvalue-lang', FV.lang); } catch (e) { /* xotira to‘la */ }
        document.documentElement.lang = FV.lang === 'oz' ? 'uz-Cyrl' : 'uz';
    };
    document.documentElement.lang = FV.lang === 'oz' ? 'uz-Cyrl' : 'uz';
})();
