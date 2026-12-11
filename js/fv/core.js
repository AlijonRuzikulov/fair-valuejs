/*
 * Fair Value — the panel of the original Laravel project, in plain JavaScript.
 * Core: translations (lang/*.json of the original), the Uzbek transliterator,
 * number and date formatting (App\Support\Format, Carbon), named routes and
 * the small helpers the views share. Everything hangs on window.FV.
 */
(function () {
    'use strict';

    var FV = window.FV = window.FV || {};

    /* ------------------------------------------------------------------ */
    /* Locale                                                              */
    /* ------------------------------------------------------------------ */

    // As config('fairvalue.locales'): oz is the default (APP_LOCALE=oz).
    FV.LOCALES = {
        oz: { label: 'Ўзбекча', short: 'ЎЗ', html: 'uz-Cyrl' },
        uz: { label: "O'zbekcha", short: 'UZ', html: 'uz-Latn' },
        ru: { label: 'Русский', short: 'РУ', html: 'ru' }
    };

    function storedLocale() {
        try { return localStorage.getItem('fairvalue-locale'); } catch (e) { return null; }
    }

    FV.locale = FV.LOCALES[storedLocale()] ? storedLocale() : 'oz';

    FV.setLocale = function (locale) {
        if (!FV.LOCALES[locale]) return;
        FV.locale = locale;
        try { localStorage.setItem('fairvalue-locale', locale); } catch (e) { /* private mode */ }
    };

    /** The locale of the page being drawn (the sign-in page of the classic look is always Latin). */
    FV.currentLocale = function () { return FV._forcedLocale || FV.locale; };

    /* ------------------------------------------------------------------ */
    /* Translations: __(), trans_choice()                                  */
    /* ------------------------------------------------------------------ */

    function lang() { return (window.FV_LANG || {})[FV.currentLocale()] || { json: {}, php: {} }; }

    function replace(line, repl) {
        if (!repl) return line;
        var keys = Object.keys(repl).sort(function (a, b) { return b.length - a.length; });
        keys.forEach(function (k) {
            var v = repl[k] === null || repl[k] === undefined ? '' : String(repl[k]);
            line = line.split(':' + k.charAt(0).toUpperCase() + k.slice(1)).join(v.charAt(0).toUpperCase() + v.slice(1));
            line = line.split(':' + k.toUpperCase()).join(v.toUpperCase());
            line = line.split(':' + k).join(v);
        });
        return line;
    }

    FV.__ = function (key, repl) {
        if (key === null || key === undefined) return '';
        key = String(key);
        var L = lang();
        var line = L.json[key];
        if (line === undefined && /^[a-z]+\.[a-z_.]+$/i.test(key)) {
            var parts = key.split('.'), node = L.php;
            for (var i = 0; i < parts.length && node !== undefined; i++) node = node[parts[i]];
            if (typeof node === 'string') line = node;
        }
        if (line === undefined) line = key;
        return replace(line, repl);
    };

    // Laravel's MessageSelector: uz/oz have one form, Russian three.
    function pluralIndex(locale, n) {
        if (locale === 'ru') {
            return n % 10 === 1 && n % 100 !== 11 ? 0 : (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 1 : 2);
        }
        if (locale === 'en') return n === 1 ? 0 : 1;
        return 0;
    }

    function choose(line, n, locale) {
        var segments = line.split('|');
        // {1}...|[2,*]... ranges
        for (var i = 0; i < segments.length; i++) {
            var m = /^[{[]([^\]}]*)[}\]](.*)$/s.exec(segments[i].trim());
            if (!m) continue;
            var cond = m[1];
            if (cond.indexOf(',') < 0) { if (Number(cond) === n) return m[2]; } else {
                var lim = cond.split(','), from = lim[0] === '*' ? -Infinity : Number(lim[0]), to = lim[1] === '*' ? Infinity : Number(lim[1]);
                if (n >= from && n <= to) return m[2];
            }
        }
        segments = segments.map(function (s) { return s.replace(/^[{[][^\]}]*[}\]]/, ''); });
        if (segments.length === 1) return segments[0];
        var idx = pluralIndex(locale, n);
        return segments[Math.min(idx, segments.length - 1)];
    }

    FV.trans_choice = function (key, count, repl) {
        var line = FV.__(key);
        repl = Object.assign({ count: count }, repl || {});
        return replace(choose(line, Number(count), FV.currentLocale()), repl);
    };

    /* ------------------------------------------------------------------ */
    /* HTML helpers                                                        */
    /* ------------------------------------------------------------------ */

    var ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
    /** {{ }} of Blade. */
    FV.e = function (s) {
        if (s === null || s === undefined || s === false) return '';
        return String(s).replace(/[&<>"']/g, function (c) { return ESC[c]; });
    };
    /** __() escaped. */
    FV.t = function (key, repl) { return FV.e(FV.__(key, repl)); };

    FV.blank = function (v) {
        if (v === null || v === undefined) return true;
        if (typeof v === 'string') return v.trim() === '';
        if (Array.isArray(v)) return v.length === 0;
        if (typeof v === 'object') return Object.keys(v).length === 0;
        return false;
    };
    FV.filled = function (v) { return !FV.blank(v); };

    /** @class(['a', 'b' => cond]) */
    FV.cls = function () {
        var out = [];
        Array.prototype.forEach.call(arguments, function (a) {
            if (!a) return;
            if (typeof a === 'string') out.push(a);
            else if (Array.isArray(a)) out.push(FV.cls.apply(null, a));
            else Object.keys(a).forEach(function (k) { if (a[k]) out.push(k); });
        });
        return out.filter(Boolean).join(' ');
    };

    /** Attributes from an object: {name: 'x', required: true, hidden: false} → ' name="x" required'. */
    FV.attrs = function (o) {
        var s = '';
        Object.keys(o || {}).forEach(function (k) {
            var v = o[k];
            if (v === false || v === null || v === undefined) return;
            if (v === true) { s += ' ' + k + '="' + k + '"'; return; }
            s += ' ' + k + '="' + FV.e(v) + '"';
        });
        return s;
    };

    FV.icon = function (name, size, cls, extra) {
        size = size || 18;
        return '<svg class="' + FV.cls('icon', cls) + '" width="' + size + '" height="' + size + '" aria-hidden="true" focusable="false"' + (extra || '') + '><use href="#i-' + name + '"></use></svg>';
    };

    var logoSeq = 0;
    FV.logoMark = function (size, attrs) {
        size = size || 40;
        var gid = 'fv-g-' + (++logoSeq).toString(36) + Math.random().toString(36).slice(2, 6);
        return '<svg ' + (attrs || '') + ' width="' + size + '" height="' + size + '" viewBox="0 0 48 48" aria-hidden="true">' +
            '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6366F1"/><stop offset=".55" stop-color="#8B5CF6"/><stop offset="1" stop-color="#D946EF"/></linearGradient></defs>' +
            '<rect x="9" y="9" width="30" height="30" rx="7" transform="rotate(45 24 24)" fill="url(#' + gid + ')"/>' +
            '<path d="M13.5 28.5 20 22l5 4.5 9.5-9.5" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' +
            '<path d="M29 17h5.5v5.5" fill="none" stroke="#FCD34D" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    };

    /* ------------------------------------------------------------------ */
    /* Uzbek transliteration (App\Support\Transliterator)                  */
    /* ------------------------------------------------------------------ */

    var WORDS = {
        'litsenziya': 'лицензия', 'litsenziyasi': 'лицензияси', 'litsenziyalangan': 'лицензияланган',
        'sotsial': 'социал', 'tsex': 'цех', 'kompyuter': 'компьютер', 'kompyuterlar': 'компьютерлар',
        'evro': 'евро', 'yevro': 'евро', 'evroremont': 'евроремонт',
        'aprel': 'апрель', 'iyun': 'июнь', 'iyul': 'июль', 'sentabr': 'сентябрь', 'oktabr': 'октябрь',
        'noyabr': 'ноябрь', 'dekabr': 'декабрь', 'fevral': 'февраль', 'yanvar': 'январь',
        'pensiya': 'пенсия', 'yevro': 'евро', 'yeyish': 'ейиш', 'panel': 'панель', 'dvigatel': 'двигатель', 'model': 'модель', 'modeli': 'модели',
        'modellar': 'моделлар', 'modelini': 'моделини', 'modellari': 'моделлари', 'aktsiya': 'акция',
        'aksiyalar': 'акциялар', 'aksiya': 'акция', 'aksiyadorlik': 'акциядорлик', 'kvitansiya': 'квитанция',
        'konferensiya': 'конференция', 'stansiya': 'станция', 'funksiya': 'функция', 'funksiyalar': 'функциялар',
        'distansion': 'дистанцион', 'reyting': 'рейтинг', 'parol': 'пароль', 'parolni': 'паролни',
        'paroli': 'пароли', 'parollar': 'пароллар', 'profil': 'профиль', 'profilni': 'профилни',
        'fayl': 'файл', 'fayllar': 'файллар', 'faylni': 'файлни', 'faylga': 'файлга',
        'mebel': 'мебель', 'kalkulyator': 'калькулятор', 'kalkulyatorlar': 'калькуляторлар',
        'avtomobil': 'автомобиль', 'avtomobillar': 'автомобиллар', 'avtomobilni': 'автомобилни',
        'avtomobilning': 'автомобилнинг', 'servis': 'сервис', 'portfel': 'портфель',
        'dizel': 'дизель', 'gibrid': 'гибрид', 'elektr': 'электр', 'elektromobil': 'электромобиль',
        'kafolat': 'кафолат', 'kafolatlaymiz': 'кафолатлаймиз', 'senariy': 'сценарий',
        "ob'ekt": 'объект', 'obyekt': 'объект', 'obyektlar': 'объектлар', 'obyekti': 'объекти',
        'obyektni': 'объектни', 'obyektning': 'объектнинг', 'obyektlari': 'объектлари',
        'obyektlarni': 'объектларни', 'obyektlarning': 'объектларнинг', 'obyektga': 'объектга',
        'subyekt': 'субъект', 'aksessuar': 'аксессуар', 'yanvardan': 'январдан',
        'sertifikat': 'сертификат', 'sertifikati': 'сертификати', 'sertifikatlar': 'сертификатлар',
        'region': 'регион', 'shtamp': 'штамп', 'press': 'пресс'
    };
    var STEMS = [
        ['konditsioner', 'кондиционер'], ['mototsikl', 'мотоцикл'], ['operatsion', 'операцион'],
        ['potensial', 'потенциал'], ['spetsifikatsiya', 'спецификация'], ['funksional', 'функционал'],
        ['funksiya', 'функция'], ['aksiya', 'акция'], ['litsenziya', 'лицензия'], ['sotsial', 'социал'],
        ['jshshir', 'ЖШШИР'], ['aqsh', 'АҚШ'], ['yth', 'ЙТҲ'], ['stir', 'СТИР'],
        ['obyekt', 'объект'], ['subyekt', 'субъект']
    ];
    var KEEP = ['Fair', 'Value', 'FAIR', 'VALUE', 'FV', 'USD', 'EUR', 'RUB', 'GBP', 'CNY', 'KZT', 'UZS', 'QR', 'PDF',
        'CSV', 'Excel', 'Word', 'Telegram', 'Instagram', 'Facebook', 'E-mail', 'email', 'VIN', 'ID', 'OKED',
        'Chevrolet', 'Daewoo', 'Nexia', 'Cobalt', 'Spark', 'Gentra', 'Lacetti', 'Malibu', 'Damas', 'Labo',
        'Matiz', 'Tracker', 'Onix', 'Captiva', 'Equinox', 'Tahoe', 'Isuzu', 'MAN', 'BYD', 'Kia', 'Hyundai',
        'Toyota', 'Lada', 'GM', 'Cyrl', 'Latn', 'TEO', 'IT', 'HTML', 'CBU', 'Google', 'Yandex', 'MChJ', 'LLC',
        'HTTPS', 'https', 'IP', 'README', 'cron', 'SQLite', 'MySQL', 'JPG', 'JPEG', 'PNG', 'WEBP', 'Claude', 'Anthropic', 'AI',
        'cloudflared', 'Cloudflare', 'GitHub', 'Herd'];
    var MAP = {
        'sh': 'ш', 'ch': 'ч', 'yo': 'ё', 'yu': 'ю', 'ya': 'я', 'ye': 'е',
        'a': 'а', 'b': 'б', 'd': 'д', 'e': 'е', 'f': 'ф', 'g': 'г', 'h': 'ҳ',
        'i': 'и', 'j': 'ж', 'k': 'к', 'l': 'л', 'm': 'м', 'n': 'н', 'o': 'о',
        'p': 'п', 'q': 'қ', 'r': 'р', 's': 'с', 't': 'т', 'u': 'у', 'v': 'в',
        'x': 'х', 'y': 'й', 'z': 'з', 'c': 'с', 'w': 'в'
    };
    var VOWELS = 'aeiouAEIOU';

    function matchCase(original, converted) {
        var letters = original.replace(/[^A-Za-z]/g, '');
        if (letters === '') return converted;
        if (letters.length > 1 && letters.toUpperCase() === letters) return converted.toUpperCase();
        if (/[A-Z]/.test(letters.charAt(0))) return converted.charAt(0).toUpperCase() + converted.slice(1);
        return converted;
    }

    function word(w) {
        if (KEEP.indexOf(w) >= 0 || w.replace(/^'+|'+$/g, '') === '') return w;
        var m = /^([A-Za-z]+)'([a-z]+)$/.exec(w);
        if (m && KEEP.indexOf(m[1]) >= 0) return m[1] + '’' + word(m[2]);
        if (/^[IVX]{2,}$/.test(w)) return w;
        m = /^([A-Z]{2,})(ga|ka|qa|da|ta|dan|tan|dagi|ning|ni|lar|larga|larning|larni|larda)$/.exec(w);
        if (m) return word(m[1]).toUpperCase() + word(m[2]);
        var lower = w.toLowerCase();
        if (Object.prototype.hasOwnProperty.call(WORDS, lower)) return matchCase(w, WORDS[lower]);
        for (var s = 0; s < STEMS.length; s++) {
            if (lower.indexOf(STEMS[s][0]) === 0) { lower = STEMS[s][1] + lower.slice(STEMS[s][0].length); break; }
        }
        lower = lower.replace(/tsiya/g, 'ция');
        var out = '', len = lower.length, i = 0;
        while (i < len) {
            var ch = lower.charAt(i), next = lower.charAt(i + 1), prev = i > 0 ? lower.charAt(i - 1) : '';
            if (ch.charCodeAt(0) > 127) { out += ch; i++; continue; }
            if (ch === "'") { out += (i > 0 && i < len - 1) ? 'ъ' : "'"; i++; continue; }
            if ((ch === 'o' || ch === 'g') && next === "'") { out += ch === 'o' ? 'ў' : 'ғ'; i += 2; continue; }
            if (ch === 's' && next === "'" && lower.charAt(i + 2) === 'h') { out += 'сҳ'; i += 3; continue; }
            if (ch === 'e' && (i === 0 || (prev !== '' && VOWELS.indexOf(prev) >= 0))) { out += 'э'; i++; continue; }
            if (ch === 'y' && next === 'o' && lower.charAt(i + 2) === "'") { out += 'й'; i++; continue; }
            if (ch === 't' && next === 's' && i === 0) { out += 'ц'; i += 2; continue; }
            var pair = ch + next;
            if (next !== '' && MAP[pair]) { out += MAP[pair]; i += 2; continue; }
            out += MAP[ch] || ch;
            i++;
        }
        return matchCase(w, out);
    }

    var PROTECT = /(<[^>]+>|:[a-z_]+|https?:\/\/\S+|\S+@\S+|\{[^}]*\}|&[a-z]+;|\b[Ee]-mail\b|\b(?=[A-Z0-9-]*\d)[A-Z0-9]+(?:-[A-Z0-9]+)+\b|\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+(?:=[a-z0-9]+)?\b|\.env\b|\b[a-z]+\/(?:[a-z]+\/)*(?=[\s),.]|$)|\b(?:[a-z0-9-]+\.)+(?:uz|ru|com|org|net)\b)|([A-Za-z']+)/g;

    var tCache = {};
    FV.toCyrillic = function (text) {
        text = text === null || text === undefined ? '' : String(text);
        if (tCache[text] !== undefined) return tCache[text];
        var src = text.replace(/[‘’ʻʼ`´]/g, "'");
        var res = src.replace(PROTECT, function (all, keep, w) { return keep !== undefined && keep !== '' ? keep : word(w); });
        tCache[text] = res;
        return res;
    };

    var LATIN = {
        'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'ғ': 'g‘', 'д': 'd', 'е': 'e', 'ё': 'yo', 'ж': 'j',
        'з': 'z', 'и': 'i', 'й': 'y', 'к': 'k', 'қ': 'q', 'л': 'l', 'м': 'm', 'н': 'n', 'о': 'o',
        'п': 'p', 'р': 'r', 'с': 's', 'т': 't', 'у': 'u', 'ў': 'o‘', 'ф': 'f', 'х': 'x', 'ҳ': 'h',
        'ц': 's', 'ч': 'ch', 'ш': 'sh', 'щ': 'sh', 'ъ': '’', 'ы': 'i', 'ь': '', 'э': 'e', 'ю': 'yu',
        'я': 'ya'
    };
    var CYR_VOWELS = 'аеёиоуўэюя';

    FV.toLatin = function (text) {
        var chars = Array.from(String(text === null || text === undefined ? '' : text)), out = '';
        chars.forEach(function (ch, i) {
            var lower = ch.toLowerCase();
            if (LATIN[lower] === undefined) { out += ch; return; }
            var prev = (chars[i - 1] || '').toLowerCase();
            var afterVowel = prev !== '' && (CYR_VOWELS.indexOf(prev) >= 0 || prev === 'ъ' || prev === 'ь');
            var latin;
            if (lower === 'е') latin = (prev === '' || !/\p{L}/u.test(prev) || afterVowel) ? 'ye' : 'e';
            else if (lower === 'ц') latin = prev !== '' && CYR_VOWELS.indexOf(prev) >= 0 ? 'ts' : 's';
            else latin = LATIN[lower];
            if (ch !== lower && latin !== '') {
                var next = chars[i + 1] || '', before = chars[i - 1] || '';
                var upperNext = next !== '' && /\p{Lu}/u.test(next);
                var upperWord = upperNext || (/\p{Lu}/u.test(before) && !/\p{Ll}/u.test(next));
                latin = upperWord ? latin.toUpperCase() : latin.charAt(0).toUpperCase() + latin.slice(1);
            }
            out += latin;
        });
        return out;
    };

    /** Transliterator::forLocale */
    FV.forLocale = function (text, locale) {
        text = text === null || text === undefined ? '' : String(text);
        locale = locale || FV.currentLocale();
        if (locale === 'uz' && /\p{Script=Cyrillic}/u.test(text)) return FV.toLatin(text);
        if (locale === 'oz' && /[A-Za-z]/.test(text)) return FV.toCyrillic(text);
        return text;
    };

    /** ReportScript::latin — o‘ and g‘ with a turned comma, the glottal stop with an apostrophe. */
    FV.latinTypo = function (text) {
        text = String(text === null || text === undefined ? '' : text);
        text = text.replace(/([oOgG])['‘’ʻʼ`]/g, '$1‘');
        return text.replace(/(\p{L})['ʼ`](\p{L})/gu, '$1’$2');
    };

    /* ------------------------------------------------------------------ */
    /* Numbers (App\Support\Format)                                        */
    /* ------------------------------------------------------------------ */

    /** PHP number_format. */
    FV.number_format = function (value, decimals, point, sep) {
        decimals = decimals || 0;
        point = point === undefined ? '.' : point;
        sep = sep === undefined ? ',' : sep;
        var n = Number(value);
        if (!isFinite(n)) n = 0;
        var neg = n < 0;
        // PHP rounds half away from zero.
        var factor = Math.pow(10, decimals);
        var rounded = Math.round((Math.abs(n) * factor) + 1e-9 * (Math.abs(n) * factor >= 1 ? 1 : 0)) / factor;
        var fixed = rounded.toFixed(decimals);
        var parts = fixed.split('.');
        var int = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, sep);
        var out = int + (decimals ? point + parts[1] : '');
        if (neg && Number(fixed) !== 0) out = '-' + out;
        return out;
    };

    var NB = ' ';
    function isNum(v) { return v !== null && v !== undefined && v !== '' && !isNaN(Number(v)); }
    FV.isNumeric = isNum;

    FV.Format = {
        number: function (value, decimals) {
            if (value === null || value === undefined || value === '') return '—';
            return FV.number_format(Number(value), decimals || 0, ',', NB);
        },
        money: function (value, withCurrency) {
            if (value === null || value === undefined || value === '') return '—';
            var v = Number(value);
            var decimals = Math.abs(v % 1) < 1e-9 ? 0 : 2;
            return FV.Format.number(v, decimals) + (withCurrency === false ? '' : NB + FV.__('sum'));
        },
        compact: function (value) {
            var v = Number(value) || 0, a = Math.abs(v);
            if (a >= 1e12) return FV.Format.number(v / 1e12, 1) + ' ' + FV.__('trln');
            if (a >= 1e9) return FV.Format.number(v / 1e9, 1) + ' ' + FV.__('bn');
            if (a >= 1e6) return FV.Format.number(v / 1e6, 1) + ' ' + FV.__('mln');
            if (a >= 1e3) return FV.Format.number(v / 1e3, 0) + ' ' + FV.__('thsd');
            return FV.Format.number(v);
        },
        date: function (d) { d = FV.date.parse(d); return d ? FV.date.format(d, 'd.m.Y') : '—'; },
        datetime: function (d) { d = FV.date.parse(d); return d ? FV.date.format(d, 'd.m.Y H:i') : '—'; },
        bytes: function (b) {
            b = Number(b) || 0;
            if (b >= 1048576) return FV.Format.number(b / 1048576, 1) + ' MB';
            if (b >= 1024) return FV.Format.number(b / 1024, 0) + ' KB';
            return b + ' B';
        },
        phone: function (phone) {
            var digits = String(phone || '').replace(/\D/g, '');
            if (digits.length === 9) digits = '998' + digits;
            if (digits.length !== 12) return String(phone || '');
            return '+' + digits.slice(0, 3) + ' ' + digits.slice(3, 5) + ' ' + digits.slice(5, 8) + '-' + digits.slice(8, 10) + '-' + digits.slice(10, 12);
        },
        telLink: function (phone) { return 'tel:+' + String(phone || '').replace(/\D/g, '').replace(/^\+/, ''); }
    };

    /** App\Support\NumberInput::parse — "1 250 000,50" → 1250000.5 */
    FV.parseNumber = function (v) {
        if (v === null || v === undefined) return null;
        if (typeof v === 'number') return v;
        var s = String(v).replace(/[\s  ]/g, '').replace(/'/g, '');
        if (s === '') return null;
        if (s.indexOf(',') >= 0 && s.indexOf('.') >= 0) s = s.replace(/\./g, '').replace(',', '.');
        else s = s.replace(',', '.');
        var n = Number(s);
        return isFinite(n) ? n : null;
    };

    /** App\Support\NumberInput — normalize() and float() of the original. */
    FV.NumberInput = {
        normalize: function (v) {
            if (typeof v !== 'string') return v;
            var clean = v.trim().replace(/[ \u00A0\u202F']/g, '');
            if (clean === '') return null;
            // A comma is a decimal separator unless a dot is present too.
            return clean.indexOf('.') >= 0 ? clean.replace(/,/g, '') : clean.replace(/,/g, '.');
        },
        float: function (v) {
            var clean = FV.NumberInput.normalize(v === undefined ? null : v);
            return FV.isNumeric(clean) && /^\s*[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?\s*$/.test(String(clean)) ? Number(clean) : null;
        }
    };

    /** SQLite LIKE '%term%': % and _ are wildcards, only ASCII letters ignore case. */
    FV.sqlLike = function (value, term) { return FV.sqlLikePattern(value, '%' + term + '%'); };
    /** value LIKE pattern: the whole value must match. */
    FV.sqlLikePattern = function (value, pattern) {
        if (value === null || value === undefined) return false;
        function low(s) { return String(s).replace(/[A-Z]/g, function (c) { return c.toLowerCase(); }); }
        var re = low(pattern).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '[\\s\\S]*').replace(/_/g, '[\\s\\S]');
        return new RegExp('^' + re + '$').test(low(value));
    };

    /** ORDER BY a, b … of SQLite: NULL first, strings in binary order, numbers by value; ties keep their order. */
    FV.sqlSort = function (list, columns) {
        function cmp(x, y) {
            var xn = x === null || x === undefined, yn = y === null || y === undefined;
            if (xn || yn) return xn && yn ? 0 : xn ? -1 : 1;
            if (typeof x === 'number' && typeof y === 'number') return x - y;
            if (typeof x === 'number') return -1; // SQLite: numbers before text
            if (typeof y === 'number') return 1;
            x = String(x); y = String(y);
            return x === y ? 0 : x < y ? -1 : 1;
        }
        return list.map(function (r, i) { return [r, i]; }).sort(function (a, b) {
            for (var k = 0; k < columns.length; k++) {
                var c = columns[k], desc = false;
                if (Array.isArray(c)) { desc = c[1] === 'desc'; c = c[0]; }
                var r = cmp(typeof c === 'function' ? c(a[0]) : a[0][c], typeof c === 'function' ? c(b[0]) : b[0][c]);
                if (r) return desc ? -r : r;
            }
            return a[1] - b[1];
        }).map(function (p) { return p[0]; });
    };

    FV.round = function (n, precision) {
        precision = precision || 0;
        var f = Math.pow(10, precision);
        var x = Number(n) * f;
        var r = Math.sign(x) * Math.round(Math.abs(x) + 1e-9);
        return r / f;
    };

    /* ------------------------------------------------------------------ */
    /* Dates (strings "Y-m-d H:i:s" in local time, as the database keeps)   */
    /* ------------------------------------------------------------------ */

    function pad(n, w) { n = String(n); while (n.length < (w || 2)) n = '0' + n; return n; }

    FV.date = {
        parse: function (v) {
            if (!v) return null;
            if (v instanceof Date) return v;
            var m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(String(v));
            if (!m) { var d = new Date(v); return isNaN(d) ? null : d; }
            return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
        },
        format: function (d, f) {
            d = FV.date.parse(d);
            if (!d) return '';
            return f.replace(/[dmYyHisjn]/g, function (c) {
                switch (c) {
                    case 'd': return pad(d.getDate());
                    case 'j': return String(d.getDate());
                    case 'm': return pad(d.getMonth() + 1);
                    case 'n': return String(d.getMonth() + 1);
                    case 'Y': return String(d.getFullYear());
                    case 'y': return String(d.getFullYear()).slice(2);
                    case 'H': return pad(d.getHours());
                    case 'i': return pad(d.getMinutes());
                    case 's': return pad(d.getSeconds());
                }
                return c;
            });
        },
        /** Database form. */
        str: function (d) { return FV.date.format(d, 'Y-m-d H:i:s'); },
        day: function (d) { return FV.date.format(d, 'Y-m-d'); },
        /** The application's time zone (config/app.php: Asia/Tashkent, UTC+5, no summer time), in minutes east of UTC. */
        ZONE: 300,
        /** "Now" on the application's clock: a Date whose local fields read the wall time in Tashkent, whatever the browser's zone. */
        clock: function () { return new Date(Date.now() + (FV.date.ZONE + new Date().getTimezoneOffset()) * 60000); },
        now: function () { return FV.date.str(FV.date.clock()); },
        today: function () { return FV.date.day(FV.date.clock()); },
        addDays: function (d, n) { d = new Date(FV.date.parse(d).getTime()); d.setDate(d.getDate() + n); return d; },
        addMonths: function (d, n) { d = new Date(FV.date.parse(d).getTime()); d.setMonth(d.getMonth() + n); return d; },
        startOfMonth: function (d) { d = FV.date.parse(d || FV.date.clock()); return new Date(d.getFullYear(), d.getMonth(), 1); },
        /** Carbon diffForHumans(other, DIFF_ABSOLUTE, parts). */
        diffForHumans: function (from, to, parts) {
            from = FV.date.parse(from); to = FV.date.parse(to) || FV.date.clock();
            parts = parts || 1;
            var a = from < to ? from : to, b = from < to ? to : from;
            // Calendar difference like PHP DateInterval.
            var y = b.getFullYear() - a.getFullYear(), mo = b.getMonth() - a.getMonth(), d = b.getDate() - a.getDate();
            var h = b.getHours() - a.getHours(), mi = b.getMinutes() - a.getMinutes(), s = b.getSeconds() - a.getSeconds();
            if (s < 0) { s += 60; mi--; }
            if (mi < 0) { mi += 60; h--; }
            if (h < 0) { h += 24; d--; }
            if (d < 0) { var prevMonth = new Date(b.getFullYear(), b.getMonth(), 0).getDate(); d += prevMonth; mo--; }
            if (mo < 0) { mo += 12; y--; }
            var w = Math.floor(d / 7); d = d % 7;
            var units = [['year', y], ['month', mo], ['week', w], ['day', d], ['hour', h], ['minute', mi], ['second', s]];
            var out = [];
            for (var i = 0; i < units.length && out.length < parts; i++) {
                if (units[i][1] > 0) out.push(unit(units[i][0], units[i][1]));
                else if (out.length) { /* Carbon skips empty units between */ }
            }
            if (!out.length) out.push(unit('second', 0));
            return out.join(' ');
        }
    };

    var CARBON = {
        oz: { year: ':count йил', month: ':count ой', week: ':count ҳафта', day: ':count кун', hour: ':count соат', minute: ':count дақиқа', second: ':count сония' },
        uz: { year: ':count yil', month: ':count oy', week: ':count hafta', day: ':count kun', hour: ':count soat', minute: ':count daqiqa', second: ':count soniya' },
        ru: { year: ':count год|:count года|:count лет', month: ':count месяц|:count месяца|:count месяцев', week: ':count неделя|:count недели|:count недель', day: ':count день|:count дня|:count дней', hour: ':count час|:count часа|:count часов', minute: ':count минута|:count минуты|:count минут', second: ':count секунда|:count секунды|:count секунд' }
    };
    function unit(name, n) {
        var line = (CARBON[FV.currentLocale()] || CARBON.uz)[name];
        return choose(line, n, FV.currentLocale()).replace(':count', n);
    }

    /* ------------------------------------------------------------------ */
    /* Strings                                                             */
    /* ------------------------------------------------------------------ */

    FV.Str = {
        limit: function (s, n, end) {
            s = String(s || ''); end = end === undefined ? '...' : end;
            var chars = Array.from(s);
            return chars.length <= n ? s : chars.slice(0, n).join('').replace(/\s+$/, '') + end;
        },
        upperFirst: function (s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); },
        random: function (n) { var c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', s = ''; for (var i = 0; i < n; i++) s += c.charAt(Math.floor(Math.random() * c.length)); return s; },
        lower: function (s) { return String(s || '').toLowerCase(); },
        /** For searching: Latin, lower case, plain apostrophes. */
        fold: function (s) { return FV.toLatin(String(s || '')).toLowerCase().replace(/[‘’ʻʼ`´]/g, "'"); }
    };

    /* ------------------------------------------------------------------ */
    /* Routes (hash addresses: #/admin/real-estates?kind=residential)      */
    /* ------------------------------------------------------------------ */

    function buildQuery(params) {
        var parts = [];
        Object.keys(params).forEach(function (k) {
            var v = params[k];
            if (v === null || v === undefined) return;
            if (Array.isArray(v)) v.forEach(function (x) { parts.push(encodeURIComponent(k + '[]') + '=' + encodeURIComponent(x)); });
            else parts.push(encodeURIComponent(k) + '=' + encodeURIComponent(v === true ? 1 : v === false ? 0 : v));
        });
        return parts.join('&');
    }
    FV.buildQuery = buildQuery;

    /** route('admin.clients.show', 5) or route('admin.real-estates.index', {kind: 'residential'}). */
    FV.route = function (name, params) {
        var uri = (window.FV_ROUTES || {})[name];
        if (!uri) { console.warn('Unknown route', name); return '#/'; }
        var rest = {};
        if (params !== undefined && params !== null && typeof params !== 'object') params = [params];
        if (Array.isArray(params)) {
            var list = params.slice();
            uri = uri.replace(/\{(\w+)\??\}/g, function () { var v = list.length ? list.shift() : ''; return encodeURIComponent(v && v.id !== undefined ? v.id : v); });
            list.forEach(function (v) { if (v && typeof v === 'object') Object.assign(rest, v); });
        } else if (params) {
            Object.assign(rest, params);
            uri = uri.replace(/\{(\w+)\??\}/g, function (m, key) {
                var v = rest[key]; delete rest[key];
                if (v === undefined) {
                    // the first leftover value fills it, as Laravel does
                    var k = Object.keys(rest).filter(function (x) { return /^\d+$/.test(x); })[0];
                    if (k !== undefined) { v = rest[k]; delete rest[k]; }
                }
                return encodeURIComponent(v && v.id !== undefined ? v.id : (v === undefined ? '' : v));
            });
        }
        var q = buildQuery(rest);
        return '#' + uri + (q ? '?' + q : '');
    };

    FV.parseQuery = function (q) {
        var out = {};
        (q || '').replace(/^\?/, '').split('&').forEach(function (pair) {
            if (!pair) return;
            var i = pair.indexOf('='), k = decodeURIComponent((i < 0 ? pair : pair.slice(0, i)).replace(/\+/g, ' ')), v = i < 0 ? '' : decodeURIComponent(pair.slice(i + 1).replace(/\+/g, ' '));
            if (/\[\]$/.test(k)) { k = k.slice(0, -2); (out[k] = out[k] || []).push(v); } else out[k] = v;
        });
        return out;
    };

    /** The page being shown: path and query of the hash. */
    FV.request = {
        path: '/', query: {}, full: '#/',
        set: function (hash) {
            hash = (hash || '').replace(/^#/, '') || '/';
            var i = hash.indexOf('?');
            this.path = i < 0 ? hash : hash.slice(0, i);
            this.query = FV.parseQuery(i < 0 ? '' : hash.slice(i + 1));
            this.full = '#' + hash;
        },
        input: function (key, def) { var v = this.query[key]; return v === undefined || v === '' ? (def === undefined ? null : def) : v; },
        is: function (pattern) { return new RegExp('^' + pattern.replace(/\*/g, '.*') + '$').test(this.path.replace(/^\//, '')); },
        /** request()->query() without some keys. */
        except: function (keys) { var q = Object.assign({}, this.query); (keys || []).forEach(function (k) { delete q[k]; }); return q; }
    };

    /** url()->current() + new query, as the paginator builds its links. */
    FV.urlWith = function (params) {
        var q = Object.assign({}, FV.request.query, params);
        Object.keys(q).forEach(function (k) { if (q[k] === null || q[k] === '') delete q[k]; });
        var s = buildQuery(q);
        return '#' + FV.request.path + (s ? '?' + s : '');
    };

    /** request()->fullUrlWithQuery(): null values dropped, empty ones kept, and the "?" even when nothing is left. */
    FV.fullUrlWithQuery = function (params) {
        var current = FV.request.query || {};
        var q = Object.keys(current).length ? Object.assign({}, current, params) : Object.assign({}, params);
        return '#' + FV.request.path + '?' + buildQuery(q);
    };

    /* ------------------------------------------------------------------ */
    /* Misc                                                                */
    /* ------------------------------------------------------------------ */

    FV.$ = function (sel, root) { return (root || document).querySelector(sel); };
    FV.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

    FV.uid = function () { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); };

    /** collect()->groupBy */
    FV.groupBy = function (list, fn) {
        var out = {};
        list.forEach(function (x) { var k = typeof fn === 'function' ? fn(x) : x[fn]; (out[k] = out[k] || []).push(x); });
        return out;
    };
    FV.sum = function (list, fn) { return list.reduce(function (s, x) { return s + (Number(typeof fn === 'function' ? fn(x) : (fn ? x[fn] : x)) || 0); }, 0); };
    FV.sortBy = function (list, fn, desc) {
        return list.slice().sort(function (a, b) {
            var x = typeof fn === 'function' ? fn(a) : a[fn], y = typeof fn === 'function' ? fn(b) : b[fn];
            if (x === y) return 0;
            if (x === null || x === undefined) return 1;
            if (y === null || y === undefined) return -1;
            var r = x < y ? -1 : 1; // binary order, as SQLite and PHP sort strings
            return desc ? -r : r;
        });
    };

    /** SHA-256 (sync) for passwords and the audit chain. */
    FV.sha256 = function (ascii) {
        function rightRotate(value, amount) { return (value >>> amount) | (value << (32 - amount)); }
        var bytes = unescape(encodeURIComponent(ascii));
        var maxWord = Math.pow(2, 32), result = '', words = [], asciiBitLength = bytes.length * 8;
        var hash = [], k = [], primeCounter = 0, isComposite = {};
        for (var candidate = 2; primeCounter < 64; candidate++) {
            if (!isComposite[candidate]) {
                for (var i = 0; i < 313; i += candidate) isComposite[i] = candidate;
                hash[primeCounter] = (Math.pow(candidate, .5) * maxWord) | 0;
                k[primeCounter++] = (Math.pow(candidate, 1 / 3) * maxWord) | 0;
            }
        }
        hash = hash.slice(0, 8);
        bytes += '\x80';
        while (bytes.length % 64 - 56) bytes += '\x00';
        for (i = 0; i < bytes.length; i++) words[i >> 2] |= bytes.charCodeAt(i) << ((3 - i) % 4) * 8;
        words[words.length] = ((asciiBitLength / maxWord) | 0);
        words[words.length] = (asciiBitLength);
        for (var j = 0; j < words.length;) {
            var w = words.slice(j, j += 16), oldHash = hash;
            hash = hash.slice(0, 8);
            for (i = 0; i < 64; i++) {
                var w15 = w[i - 15], w2 = w[i - 2], a = hash[0], e = hash[4];
                var temp1 = hash[7] + (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) + ((e & hash[5]) ^ ((~e) & hash[6])) + k[i] +
                    (w[i] = (i < 16) ? w[i] : (w[i - 16] + (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) + w[i - 7] + (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) | 0);
                var temp2 = (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
                hash = [(temp1 + temp2) | 0].concat(hash);
                hash[4] = (hash[4] + temp1) | 0;
            }
            for (i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
        }
        for (i = 0; i < 8; i++) for (j = 3; j + 1; j--) { var b = (hash[i] >> (j * 8)) & 255; result += ((b < 16) ? 0 : '') + b.toString(16); }
        return result;
    };
    FV.hashPassword = function (pw) { return 'sha256$' + FV.sha256('fairvalue:' + pw); };

    /** Downloads a text file (CSV export). */
    FV.download = function (name, text, type) {
        var blob = new Blob([text], { type: type || 'text/plain;charset=utf-8' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = name;
        document.body.appendChild(a);
        a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    };
})();
