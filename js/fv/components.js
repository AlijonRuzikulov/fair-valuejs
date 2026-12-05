/* The Blade components of the original (resources/views/components), as functions returning HTML. */
(function () {
    'use strict';

    var FV = window.FV, e = FV.e;
    var X = FV.X = {};

    function idOf(name) { return 'f-' + String(name).replace(/[\[\].]/g, '-'); }
    function keyOf(name) { return String(name).replace(/\[/g, '.').replace(/\]/g, ''); }
    /** Extra attributes: an object (FV.attrs) or a ready string. */
    function extra(a) { return !a ? '' : typeof a === 'string' ? ' ' + a.trim() : FV.attrs(a); }
    function isDate(v) { return v instanceof Date; }
    X.idOf = idOf;

    /** <x-field> */
    X.field = function (p) {
        var name = p.name, id = p.id || idOf(name), key = keyOf(name);
        var type = p.type || 'text', span = p.span === undefined ? 6 : p.span;
        var value = p.value;
        if (isDate(value)) value = FV.date.day(value); // Carbon → format('Y-m-d')
        var current = FV.old(key, value === undefined ? null : value);
        if (p.money && current !== null && current !== '' && FV.isNumeric(current)) {
            current = FV.Format.number(current, Number(current) % 1 ? 2 : 0);
        }
        var cls = FV.cls(p['class'], 'input', { 'is-invalid': FV.errors.has(key) });
        return '<div class="field span-' + span + '">' +
            (p.label ? '<label for="' + e(id) + '">' + e(p.label) + (p.required ? '<span class="req">*</span>' : '') + '</label>' : '') +
            '<div class="' + FV.cls('input-wrap', { 'has-suffix': p.suffix }) + '">' +
            '<input id="' + e(id) + '" name="' + e(name) + '" type="' + (p.money ? 'text' : type) + '" value="' + e(current) + '"' +
            (p.money ? ' inputmode="decimal" data-money autocomplete="off"' : '') +
            (type === 'number' ? ' step="any"' : '') +
            (p.required ? ' required="required"' : '') +
            extra(p.attrs) + ' class="' + cls + '">' +
            (p.suffix ? '<span class="input-suffix">' + e(p.suffix) + '</span>' : '') +
            '</div>' + FV.errorP(key) +
            (p.hint ? '<p class="field-hint">' + e(p.hint) + '</p>' : '') +
            '</div>';
    };

    /** Options: [[value, label]] or {value: label}. */
    function pairs(options) {
        if (!options) return [];
        if (Array.isArray(options)) return options.map(function (o) { return Array.isArray(o) ? o : [o, o]; });
        return Object.keys(options).map(function (k) { return [k, options[k]]; });
    }
    X.pairs = pairs;

    /** <x-select> */
    X.select = function (p) {
        var name = p.name, id = p.id || idOf(name);
        var key = keyOf(name).replace(/\.$/, '');
        var current = FV.old(key, p.value === undefined ? null : p.value);
        if (Array.isArray(current)) current = current.filter(FV.filled)[0];
        var span = p.span === undefined ? 6 : p.span;
        var cls = FV.cls(p['class'], 'input', { 'is-invalid': FV.errors.has(key) });
        var html = '<div class="field span-' + span + '">' +
            (p.label ? '<label for="' + e(id) + '">' + e(p.label) + (p.required ? '<span class="req">*</span>' : '') + '</label>' : '') +
            '<select id="' + e(id) + '" name="' + e(name) + '"' + (p.required ? ' required="required"' : '') + extra(p.attrs) + ' class="' + cls + '">';
        if (p.placeholder !== undefined && p.placeholder !== null) html += '<option value="">' + e(p.placeholder) + '</option>';
        pairs(p.options).forEach(function (o) {
            html += '<option value="' + e(o[0]) + '"' + (String(current === null || current === undefined ? '' : current) === String(o[0]) ? ' selected' : '') + '>' + e(o[1]) + '</option>';
        });
        return html + '</select>' + FV.errorP(key) + (p.hint ? '<p class="field-hint">' + e(p.hint) + '</p>' : '') + '</div>';
    };

    /** <x-textarea> */
    X.textarea = function (p) {
        var id = 'f-' + p.name;
        var cls = FV.cls(p['class'], 'input', { 'is-invalid': FV.errors.has(p.name) });
        return '<div class="field span-' + (p.span === undefined ? 12 : p.span) + '">' +
            (p.label ? '<label for="' + e(id) + '">' + e(p.label) + '</label>' : '') +
            '<textarea id="' + e(id) + '" name="' + e(p.name) + '" rows="' + (p.rows || 3) + '"' + extra(p.attrs) + ' class="' + cls + '">' + e(FV.old(p.name, p.value)) + '</textarea>' +
            FV.errorP(p.name) + (p.hint ? '<p class="field-hint">' + e(p.hint) + '</p>' : '') + '</div>';
    };

    /** <x-checkboxes> */
    X.checkboxes = function (p) {
        var current = FV.old(p.name, p.value || []);
        current = (Array.isArray(current) ? current : Object.values(current || {})).map(String);
        var html = '<fieldset class="field span-' + (p.span === undefined ? 12 : p.span) + '">' +
            (p.label ? '<legend>' + e(p.label) + '</legend>' : '') +
            '<div class="' + FV.cls('check-grid', p['class']) + '"' + extra(p.attrs) + '>';
        pairs(p.options).forEach(function (o) {
            html += '<label class="check"><input type="checkbox" name="' + e(p.name) + '[]" value="' + e(o[0]) + '"' + (current.indexOf(String(o[0])) >= 0 ? ' checked' : '') + '>' +
                '<span class="check-box">' + FV.icon('check', 14) + '</span><span>' + e(o[1]) + '</span></label>';
        });
        return html + '</div>' + FV.errorP(p.name) + '</fieldset>';
    };

    /** <x-status :status> */
    X.status = function (status, cls) {
        if (!status) return '';
        return '<span class="' + FV.cls('badge badge-' + FV.Enum.ValuationStatus.tone(status), cls) + '">' + e(FV.Enum.ValuationStatus.label(status)) + '</span>';
    };

    /** <x-empty> */
    X.empty = function (p) {
        p = p || {};
        return '<div class="empty"><span class="empty-icon">' + FV.icon(p.icon || 'inbox', 26) + '</span>' +
            '<p class="empty-title">' + e(p.title || FV.__('Nothing found')) + '</p>' +
            (p.text ? '<p class="empty-text">' + e(p.text) + '</p>' : '') + (p.slot || '') + '</div>';
    };

    /** <x-detail> — slot is ready HTML. */
    X.detail = function (label, value, opts) {
        opts = opts || {};
        var dd = opts.slot ? opts.slot : FV.filled(value) ? e(value) : '<span class="muted">—</span>';
        return '<div class="' + FV.cls('detail', { 'detail-wide': opts.wide }) + '"><dt>' + e(label) + '</dt><dd>' + dd + '</dd></div>';
    };

    /** <x-card> */
    X.card = function (p, slot) {
        var head = p.title || p.actions ? '<header class="card-head"><h2 class="card-title">' + (p.icon ? FV.icon(p.icon) : '') + e(p.title || '') + '</h2>' +
            (p.actions ? '<div class="card-actions">' + p.actions + '</div>' : '') + '</header>' : '';
        return '<section class="' + FV.cls('card', p['class']) + '"' + extra(p.attrs) + '>' + head + '<div class="' + FV.cls({ 'card-body': !p.flush }) + '">' + (slot || '') + '</div></section>';
    };

    /** {{ $items->links() }} */
    X.pagination = function (pg) {
        if (!pg || !pg.hasPages) return '';
        var html = '<nav class="pagination" aria-label="' + FV.t('Pagination') + '">' +
            '<p class="pagination-info">' + FV.t(':from–:to of :total', { from: pg.firstItem, to: pg.lastItem, total: pg.total }) + '</p><ul><li>';
        html += pg.onFirstPage() ? '<span class="page-link is-disabled">' + FV.icon('chevron-left', 16) + '</span>'
            : '<a class="page-link" href="' + e(pg.url(pg.currentPage - 1)) + '" rel="prev" aria-label="' + FV.t('Previous') + '">' + FV.icon('chevron-left', 16) + '</a>';
        html += '</li>';
        pg.elements.forEach(function (el) {
            if (typeof el === 'string') { html += '<li><span class="page-link is-gap">…</span></li>'; return; }
            Object.keys(el).forEach(function (n) {
                html += '<li>' + (+n === pg.currentPage ? '<span class="page-link is-active" aria-current="page">' + n + '</span>' : '<a class="page-link" href="' + e(el[n]) + '">' + n + '</a>') + '</li>';
            });
        });
        html += '<li>' + (pg.hasMorePages() ? '<a class="page-link" href="' + e(pg.url(pg.currentPage + 1)) + '" rel="next" aria-label="' + FV.t('Next') + '">' + FV.icon('chevron-right', 16) + '</a>'
            : '<span class="page-link is-disabled">' + FV.icon('chevron-right', 16) + '</span>') + '</li></ul></nav>';
        return html;
    };

    /** @csrf / @method */
    // The Blade views all write @method('put') / @method('delete') in lower case.
    X.method = function (m) { return '<input type="hidden" name="_method" value="' + String(m).toLowerCase() + '">'; };
    X.hidden = function (name, value) { return '<input type="hidden" name="' + e(name) + '" value="' + e(value) + '">'; };

    /** A delete button in its own form (the confirm text as in the original). */
    X.deleteForm = function (action, opts) {
        opts = opts || {};
        return '<form method="post" action="' + e(action) + '" data-confirm="' + e(opts.confirm || FV.__('Delete this record?')) + '"' + (opts.formAttrs || '') + '>' +
            X.method('DELETE') + (opts.button || '<button class="btn btn-danger" type="submit">' + FV.icon('trash-2', 16) + ' ' + FV.t('Delete') + '</button>') + '</form>';
    };

    /** <x-static-map>: OpenStreetMap tiles around the point, a pin in the middle. */
    X.staticMap = function (lat, lng, opts) {
        opts = opts || {};
        var zoom = opts.zoom || 16, w = opts.width || 640, h = opts.height || 300;
        var n = Math.pow(2, zoom);
        var x = (lng + 180) / 360 * n;
        var latRad = lat * Math.PI / 180;
        var y = (1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2 * n;
        var px = x * 256, py = y * 256;
        var left = px - w / 2, top = py - h / 2;
        var tiles = '';
        for (var tx = Math.floor(left / 256); tx <= Math.floor((left + w) / 256); tx++) {
            for (var ty = Math.floor(top / 256); ty <= Math.floor((top + h) / 256); ty++) {
                if (ty < 0 || ty >= n) continue;
                var wx = ((tx % n) + n) % n;
                tiles += '<img src="https://tile.openstreetmap.org/' + zoom + '/' + wx + '/' + ty + '.png" alt="" width="256" height="256" loading="' + (opts.lazy === false ? 'eager' : 'lazy') + '" style="left: ' + Math.round(tx * 256 - left) + 'px; top: ' + Math.round(ty * 256 - top) + 'px">';
            }
        }
        return '<div class="' + FV.cls('static-map', opts['class']) + '" style="width: ' + w + 'px; height: ' + h + 'px">' +
            '<div class="static-map-tiles" style="width: ' + w + 'px; height: ' + h + 'px; margin-left: -' + Math.floor(w / 2) + 'px">' + tiles + '</div>' +
            '<svg class="static-map-pin" viewBox="0 0 28 40" width="28" height="40" aria-hidden="true"><path d="M14 0C6.3 0 0 6.2 0 13.9 0 24.3 14 40 14 40s14-15.7 14-26.1C28 6.2 21.7 0 14 0z" fill="#e11d48"/><circle cx="14" cy="14" r="5.5" fill="#fff"/></svg>' +
            '<span class="static-map-credit">© OpenStreetMap</span></div>';
    };
})();
