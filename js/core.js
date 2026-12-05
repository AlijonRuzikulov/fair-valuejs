/*
 * Yadro: umumiy yordamchi funksiyalar (formatlash, ikonkalar, toast, modal,
 * fayl yuklab olish, SHA-256). Hamma narsa window.FV nomlar fazosida.
 */
(function () {
    'use strict';

    var FV = window.FV = window.FV || {};

    FV.$ = function (sel, root) { return (root || document).querySelector(sel); };
    FV.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

    /** HTML uchun xavfsiz matn. */
    FV.esc = function (s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    };

    /** Lucide ikonkasi (js/icons.js). */
    FV.icon = function (name, size, cls) {
        size = size || 18;
        var body = (window.FV_ICONS || {})[name] || '';
        return '<svg class="ic ' + (cls || '') + '" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + body + '</svg>';
    };

    /** Logotip belgisi (fair-value: components/logo-mark). */
    FV.logo = function (size) {
        size = size || 38;
        return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 48 48" aria-hidden="true"><rect x="10" y="10" width="28" height="28" rx="4.5" transform="rotate(45 24 24)" fill="#fff"/><rect x="15.5" y="15.5" width="17" height="17" rx="2.5" transform="rotate(45 24 24)" fill="none" stroke="currentColor" stroke-width="2.6" style="color:var(--side-b)"/><path d="M19.5 25.5l3.2 3.2 6-7" fill="none" stroke="var(--side-b)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    };

    /* ---------------- Raqamlar ---------------- */

    /** "1 234 567,89" ko‘rinishida. */
    FV.num = function (n, digits) {
        if (n === null || n === undefined || n === '' || isNaN(n)) return '';
        digits = digits === undefined ? 0 : digits;
        var parts = Math.abs(Number(n)).toFixed(digits).split('.');
        var int = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
        // Kasr qismi faqat noldan farqli bo‘lsa ko‘rinadi: 1 200 / 1 200,50
        var dec = parts[1] && /[1-9]/.test(parts[1]) ? ',' + parts[1] : '';
        var neg = Number(n) < 0 && (int !== '0' || dec);
        return (neg ? '−' : '') + int + dec;
    };

    /** Pul: "1 234 567 so‘m". */
    FV.money = function (n, withCurrency) {
        if (n === null || n === undefined || n === '' || isNaN(n)) return '—';
        var s = FV.num(Math.round(Number(n) * 100) / 100, 2);
        return withCurrency === false ? s : s + ' ' + FV.t('so‘m');
    };

    /** "1 234,5" yoki "1234.5" → 1234.5 */
    FV.parseNum = function (v) {
        if (typeof v === 'number') return v;
        var s = String(v == null ? '' : v).replace(/[\s  ]/g, '').replace(/−/g, '-').replace(',', '.');
        var n = parseFloat(s);
        return isNaN(n) ? 0 : n;
    };

    FV.round = function (n, d) {
        var p = Math.pow(10, d || 0);
        return Math.round(n * p) / p;
    };

    /* ---------------- Sanalar ---------------- */

    var pad = function (n) { return String(n).padStart(2, '0'); };

    FV.now = function () { return new Date().toISOString(); };
    FV.today = function () {
        var d = new Date();
        return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    };
    /** 2026-12-05 → 05.12.2026 */
    FV.date = function (iso) {
        if (!iso) return '';
        var d = new Date(String(iso).length === 10 ? iso + 'T00:00:00' : iso);
        if (isNaN(d)) return '';
        return pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + '.' + d.getFullYear();
    };
    FV.dateTime = function (iso) {
        if (!iso) return '';
        var d = new Date(iso);
        if (isNaN(d)) return '';
        return FV.date(iso) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
    };
    FV.MONTHS = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'];
    FV.MONTHS_SHORT = ['Yan', 'Fev', 'Mar', 'Apr', 'May', 'Iyun', 'Iyul', 'Avg', 'Sen', 'Okt', 'Noy', 'Dek'];

    /** Ikki sana orasidagi vaqt: "3 kun 4 soat". */
    FV.duration = function (from, to) {
        var m = Math.max(0, Math.round((new Date(to || Date.now()) - new Date(from)) / 6e4));
        if (m < 60) return m + ' ' + FV.t('daq');
        var h = Math.floor(m / 60);
        if (h < 24) return h + ' ' + FV.t('soat') + ' ' + (m % 60) + ' ' + FV.t('daq');
        return Math.floor(h / 24) + ' ' + FV.t('kun') + ' ' + (h % 24) + ' ' + FV.t('soat');
    };

    /* ---------------- Turli ---------------- */

    FV.initials = function (name) {
        return String(name || '?').trim().split(/\s+/).slice(0, 2).map(function (w) { return w.charAt(0); }).join('').toUpperCase();
    };

    /** Tekshiruv kodi: FV-7K3M-9Q2X */
    FV.verifyCode = function () {
        var abc = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
        var part = function () {
            var s = '';
            for (var i = 0; i < 4; i++) s += abc.charAt(Math.floor(Math.random() * abc.length));
            return s;
        };
        return 'FV-' + part() + '-' + part();
    };

    FV.debounce = function (fn, ms) {
        var t;
        return function () {
            var args = arguments, self = this;
            clearTimeout(t);
            t = setTimeout(function () { fn.apply(self, args); }, ms || 250);
        };
    };

    /* ---------------- Fayllar ---------------- */

    FV.download = function (filename, content, mime) {
        var blob = content instanceof Blob ? content : new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    };

    /** Excel ochadigan CSV (UTF-8 BOM, nuqtali vergul). */
    FV.csv = function (rows) {
        var cell = function (v) {
            var s = String(v == null ? '' : v);
            return /[";\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
        };
        return '﻿' + rows.map(function (r) { return r.map(cell).join(';'); }).join('\r\n');
    };

    /** CSV matnini qatorlarga ajratish (; yoki , ajratuvchi). */
    FV.parseCsv = function (text) {
        text = text.replace(/^﻿/, '');
        var first = text.split(/\r?\n/)[0] || '';
        var sep = (first.match(/;/g) || []).length >= (first.match(/,/g) || []).length ? ';' : ',';
        var rows = [], row = [], cur = '', q = false;
        for (var i = 0; i < text.length; i++) {
            var c = text[i];
            if (q) {
                if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; }
                else if (c === '"') q = false;
                else cur += c;
            } else if (c === '"') q = true;
            else if (c === sep) { row.push(cur); cur = ''; }
            else if (c === '\n' || c === '\r') {
                if (c === '\r' && text[i + 1] === '\n') i++;
                row.push(cur); rows.push(row); row = []; cur = '';
            } else cur += c;
        }
        if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
        return rows.filter(function (r) { return r.some(function (c) { return c.trim() !== ''; }); });
    };

    FV.pickFile = function (accept) {
        return new Promise(function (resolve) {
            var input = document.createElement('input');
            input.type = 'file';
            input.accept = accept || '';
            input.onchange = function () {
                var file = input.files && input.files[0];
                if (!file) return resolve(null);
                var reader = new FileReader();
                reader.onload = function () { resolve({ name: file.name, text: String(reader.result) }); };
                reader.readAsText(file, 'utf-8');
            };
            input.click();
        });
    };

    /* ---------------- Toast va modal ---------------- */

    FV.toast = function (msg, type) {
        var box = FV.$('.toasts');
        if (!box) {
            box = document.createElement('div');
            box.className = 'toasts';
            box.setAttribute('role', 'status');
            document.body.appendChild(box);
        }
        var t = document.createElement('div');
        t.className = 'toast ' + (type || 'ok');
        t.innerHTML = FV.icon(type === 'error' ? 'triangle-alert' : 'circle-check', 18) + '<span>' + FV.esc(FV.t(msg)) + '</span>';
        box.appendChild(t);
        setTimeout(function () { t.remove(); }, 3500);
    };

    /** Tasdiqlash oynasi: Promise<boolean>. */
    FV.confirm = function (title, text, okLabel, danger) {
        return new Promise(function (resolve) {
            var back = document.createElement('div');
            back.className = 'modal-back';
            back.innerHTML = '<div class="modal" role="dialog" aria-modal="true"><div class="modal-body"><h3>' + FV.esc(FV.t(title)) + '</h3>' +
                (text ? '<p class="muted" style="margin:0">' + FV.esc(FV.t(text)) + '</p>' : '') + '</div>' +
                '<div class="modal-actions"><button class="btn btn-ghost" data-no>' + FV.esc(FV.t('Bekor qilish')) + '</button>' +
                '<button class="btn ' + (danger ? 'btn-danger' : 'btn-primary') + '" data-yes>' + FV.esc(FV.t(okLabel || 'Ha')) + '</button></div></div>';
            var close = function (v) { back.remove(); document.removeEventListener('keydown', onKey); resolve(v); };
            var onKey = function (e) { if (e.key === 'Escape') close(false); };
            back.addEventListener('click', function (e) {
                if (e.target === back || e.target.closest('[data-no]')) close(false);
                else if (e.target.closest('[data-yes]')) close(true);
            });
            document.addEventListener('keydown', onKey);
            document.body.appendChild(back);
            FV.$('[data-yes]', back).focus();
        });
    };

    /* ---------------- SHA-256 (parollar uchun) ---------------- */

    FV.sha256 = function (ascii) {
        var rightRotate = function (v, n) { return (v >>> n) | (v << (32 - n)); };
        var bytes = unescape(encodeURIComponent(ascii));
        var k = [], h = [], primes = [], i, j;
        for (var c = 2; primes.length < 64; c++) {
            var isPrime = true;
            for (j = 0; j < primes.length && primes[j] * primes[j] <= c; j++) if (c % primes[j] === 0) { isPrime = false; break; }
            if (isPrime) primes.push(c);
        }
        for (i = 0; i < 64; i++) {
            if (i < 8) h[i] = (Math.pow(primes[i], 1 / 2) * 4294967296) | 0;
            k[i] = (Math.pow(primes[i], 1 / 3) * 4294967296) | 0;
        }
        var words = [], bitLen = bytes.length * 8;
        bytes += '\x80';
        while (bytes.length % 64 - 56) bytes += '\x00';
        for (i = 0; i < bytes.length; i++) words[i >> 2] |= bytes.charCodeAt(i) << ((3 - i) % 4) * 8;
        words[words.length] = (bitLen / 4294967296) | 0;
        words[words.length] = bitLen;
        for (j = 0; j < words.length;) {
            var w = words.slice(j, j += 16), old = h.slice(0);
            for (i = 0; i < 64; i++) {
                var w15 = w[i - 15], w2 = w[i - 2];
                var a = h[0], e = h[4];
                var t1 = h[7] + (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) + ((e & h[5]) ^ (~e & h[6])) + k[i] +
                    (w[i] = i < 16 ? w[i] : (w[i - 16] + (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) + w[i - 7] + (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) | 0);
                var t2 = (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) + ((a & h[1]) ^ (a & h[2]) ^ (h[1] & h[2]));
                h = [(t1 + t2) | 0].concat(h);
                h[4] = (h[4] + t1) | 0;
                h.length = 8;
            }
            for (i = 0; i < 8; i++) h[i] = (h[i] + old[i]) | 0;
        }
        var hex = '';
        for (i = 0; i < 8; i++) for (j = 3; j + 1; j--) { var b = (h[i] >> (j * 8)) & 255; hex += (b < 16 ? '0' : '') + b.toString(16); }
        return hex;
    };

    FV.hashPassword = function (pw) { return FV.sha256('fairvalue:' + pw); };
})();
