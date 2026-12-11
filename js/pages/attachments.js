/*
 * Files of clients and valuation objects (AttachmentController, DocumentKind,
 * admin/objects/_documents). The files themselves are kept in IndexedDB
 * (FV.Files) under "attachment-<id>"; the rows in the "attachments" table.
 */
(function () {
    'use strict';

    var FV = window.FV, e = FV.e, t = FV.t, X = FV.X, F = FV.Format;

    var MAX_KB = 20480;
    var MIMES = 'pdf,doc,docx,xls,xlsx,jpg,jpeg,png,webp,heic,zip,rar,txt'.split(',');
    var ACCEPT = '.pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.webp,.heic,.zip,.rar,.txt';
    var OWNERS = ['client', 'real_estate', 'asset', 'vehicle', 'other_asset', 'damage_case'];
    var TABLE_OF = {};
    Object.keys(FV.MORPH).forEach(function (tb) { TABLE_OF[FV.MORPH[tb]] = tb; });

    /* ------------------------------------------------------------------ */
    /* DocumentKind                                                        */
    /* ------------------------------------------------------------------ */

    var K = FV.DocumentKind = {
        cases: ['passport', 'application', 'cadastral', 'technical_passport', 'contract', 'act', 'decision', 'writ', 'photo', 'other'],
        has: function (v) { return K.cases.indexOf(v) >= 0; },
        label: function (k) {
            return FV.__({
                passport: 'Copy of the passport (ID card)', application: 'Application', cadastral: 'Cadastral document',
                technical_passport: 'Technical passport', contract: 'Contract', act: 'Act', decision: 'Decision',
                writ: 'Writ of execution', photo: 'Photos of the object', other: 'Other files'
            }[k] || k);
        },
        icon: function (k) {
            return {
                passport: 'user', application: 'file-pen-line', cadastral: 'landmark', technical_passport: 'file-badge', contract: 'handshake',
                act: 'file-check', decision: 'gavel', writ: 'scroll-text', photo: 'camera', other: 'paperclip'
            }[k] || 'paperclip';
        },
        slotsFor: function (type) {
            return {
                real_estate: ['passport', 'application', 'cadastral', 'technical_passport', 'photo', 'other'],
                asset: ['passport', 'act', 'decision', 'writ', 'application', 'photo', 'other'],
                vehicle: ['passport', 'act', 'decision', 'writ', 'application', 'technical_passport', 'photo', 'other'],
                damage_case: ['passport', 'application', 'technical_passport', 'photo', 'other']
            }[type] || ['passport', 'application', 'photo', 'other'];
        },
        /** A flat in a multi-storey building has no technical passport of its own. */
        slotsForObject: function (table, owner) {
            var slots = K.slotsFor(FV.MORPH[table]);
            if (table === 'real_estates' && FV.RealEstateReport.isFlat(owner) &&
                !FV.Obj.attachments(table, owner).some(function (f) { return A.kind(f) === 'technical_passport'; })) {
                slots = slots.filter(function (k) { return k !== 'technical_passport'; });
            }
            return slots;
        },
        portalSlotsFor: function (type) {
            return type === 'asset' || type === 'vehicle' ? ['passport', 'act', 'decision', 'writ'] : K.slotsFor(type);
        },
        portalLabel: function (k) { return k === 'passport' ? FV.__('Copy of the passport') : K.label(k); },
        requiredFor: function (type) {
            return {
                real_estate: ['passport', 'cadastral', 'photo'],
                vehicle: ['passport', 'technical_passport', 'photo'],
                damage_case: ['passport', 'technical_passport', 'photo']
            }[type] || ['passport', 'photo'];
        },
        guess: function (name, isImage) {
            if (/pasport|passport|паспорт|id.?card|id.?karta/iu.test(name)) return 'passport';
            if (/ariza|ариза|zayavlen|заявлен/iu.test(name)) return 'application';
            if (/kadastr|кадастр|ko.?chirma|кўчирма|выписк|guvohnoma|гувоҳнома/iu.test(name)) return 'cadastral';
            if (/tex.?pas|тех.?пас|texnik|техник/iu.test(name)) return 'technical_passport';
            if (/shartnoma|шартнома|dogovor|договор|contract/iu.test(name)) return 'contract';
            if (/ijro|ижро|исполнит/iu.test(name)) return 'writ';
            if (/qaror|қарор|карор|решени|постановлени/iu.test(name)) return 'decision';
            if (/(^|[^a-zа-я])(akt|акт)([^a-zа-я]|$)|dalolatnoma|далолатнома/iu.test(name)) return 'act';
            return isImage ? 'photo' : 'other';
        },
        options: function (slots) { return slots.map(function (k) { return [k, K.label(k)]; }); }
    };

    /* ------------------------------------------------------------------ */
    /* Attachment                                                          */
    /* ------------------------------------------------------------------ */

    var A = FV.Attachment = {
        key: function (a) { return 'attachment-' + a.id; },
        isImage: function (a) { return /^image\//.test(String(a.mime || '')); },
        isEditableImage: function (a) { return ['image/jpeg', 'image/png', 'image/webp'].indexOf(a.mime) >= 0; },
        kind: function (a) { return K.has(a.kind) ? a.kind : K.guess(String(a.name || ''), A.isImage(a)); },
        extension: function (a) { var m = String(a.name || '').match(/\.([^.\/\\]+)$/); return m ? m[1].toUpperCase() : 'FILE'; },
        owner: function (a) {
            var table = TABLE_OF[a.attachable_type];
            return table ? FV.DB.find(table, a.attachable_id, true) : null;
        },
        /** Attachment::keep — the row, and the file in IndexedDB. */
        keep: function (table, owner, file, kind) {
            var name = String(file.name || 'file').slice(0, 250);
            var mime = file.type || mimeOf(name);
            var row = FV.DB.insert('attachments', {
                attachable_type: FV.MORPH[table], attachable_id: owner.id, name: name, path: null, mime: mime, size: file.size || 0,
                kind: kind || K.guess(name, /^image\//.test(mime)), uploaded_by: FV.Auth.id()
            });
            row.path = A.key(row);
            return FV.Files.put(A.key(row), file).then(function () { FV.DB.save(); return row; }, function (err) {
                FV.DB.remove('attachments', row, { force: true, quiet: true });
                throw err;
            });
        },
        remove: function (a) {
            FV.DB.remove('attachments', a, { force: true, quiet: true });
            if (FV.Files.urls[A.key(a)]) { URL.revokeObjectURL(FV.Files.urls[A.key(a)]); delete FV.Files.urls[A.key(a)]; }
            return FV.Files.remove(A.key(a));
        }
    };

    A.ACCEPT = ACCEPT;
    /** The rule of one uploaded file: its kind and size. */
    A.fileRule = function (key, file, fail) {
        if (!(file instanceof File)) { fail(FV.validationMessage('file', { attribute: FV.__('File') })); return; }
        var ext = FV.fileExt(file);
        if (MIMES.indexOf(ext) < 0) fail(FV.validationMessage('mimes', { attribute: FV.__('File'), values: MIMES.join(', ') }));
        else if (file.size / 1024 > MAX_KB) fail(FV.validationMessage('max.file', { attribute: FV.__('File'), max: MAX_KB }));
    };
    /** documents[kind][] of a form: only the files really chosen, { kind: [File, ...] } (null when none). */
    A.chosen = function (input) {
        var out = {}, any = false;
        var docs = input && input.documents;
        if (docs && typeof docs === 'object') {
            Object.keys(docs).forEach(function (k) {
                var list = [].concat(docs[k] || []).filter(function (f) { return f instanceof File && (f.name || f.size); });
                if (list.length && K.has(k)) { out[k] = list; any = true; }
            });
        }
        return any ? out : null;
    };
    /** The chosen files of each box, kept for the object one after another; then one line in the log. */
    A.keepChosen = function (table, owner, chosen) {
        var names = [], chain = Promise.resolve();
        Object.keys(chosen || {}).forEach(function (kind) {
            chosen[kind].forEach(function (f) {
                chain = chain.then(function () { return A.keep(table, owner, f, kind); });
                names.push(f.name);
            });
        });
        return chain.then(function () { if (names.length) FV.Activity.record('uploaded', table, owner, { files: names }); return names.length; });
    };

    function mimeOf(name) {
        var ext = (String(name).match(/\.([^.]+)$/) || [])[1];
        ext = String(ext || '').toLowerCase();
        return {
            pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', txt: 'text/plain',
            doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            zip: 'application/zip', rar: 'application/vnd.rar'
        }[ext] || 'application/octet-stream';
    }

    /** The files of a client or an object that may be changed by the user. */
    function authorizeChange(owner, table) {
        if (owner && FV.OBJECT_TABLES.indexOf(table) >= 0) FV.authorize('edit-valuation', owner);
    }

    /* ------------------------------------------------------------------ */
    /* objects/_documents                                                  */
    /* ------------------------------------------------------------------ */

    FV.ObjectPages.documents = function (table, owner) {
        var type = FV.MORPH[table];
        var slots = K.slotsForObject(table, owner);
        var required = K.requiredFor(type);
        var files = FV.Obj.attachments(table, owner).slice().sort(function (a, b) { return a.id - b.id; });
        var byKind = {};
        files.forEach(function (f) { var k = slots.indexOf(A.kind(f)) >= 0 ? A.kind(f) : 'other'; (byKind[k] = byKind[k] || []).push(f); });
        var missing = required.filter(function (k) { return !byKind[k]; });
        var canChange = FV.can('edit-valuation', owner);
        var kindOptions = K.options(slots);

        var actions = missing.length
            ? '<span class="badge badge-warning" title="' + e(missing.map(K.label).join(', ')) + '">' + t('Missing: :count', { count: missing.length }) + '</span>'
            : '<span class="badge badge-success">' + FV.icon('check', 12) + ' ' + t('All the documents are here') + '</span>';

        var html = '';
        if (canChange) {
            html += '<form method="post" action="' + FV.route('admin.attachments.store') + '" enctype="multipart/form-data" data-upload>' +
                X.hidden('type', type) + X.hidden('id', owner.id) +
                '<label class="dropzone dropzone-sm" data-dropzone>' + FV.icon('upload', 20) +
                '<span><strong>' + t('Choose files') + '</strong> ' + t('or drag them here') + ' — ' + t('the kind is told by the file name and can be changed') + '</span>' +
                '<input type="file" name="files[]" multiple accept="' + ACCEPT + '" data-upload-input></label>' +
                FV.errorP('files') + (FV.errors.hasPrefix('files') && !FV.errors.has('files') ? '<p class="field-error">' + e(firstPrefixed('files.')) + '</p>' : '') +
                '</form>';
        }
        html += '<div class="doc-slots">' + slots.map(function (kind) {
            var list = byKind[kind] || [], isMissing = missing.indexOf(kind) >= 0;
            var s = '<section class="' + FV.cls('doc-slot', { 'is-wide': kind === 'photo' || kind === 'other', 'is-missing': isMissing }) + '">' +
                '<header class="doc-slot-head"><span class="doc-slot-icon">' + FV.icon(K.icon(kind), 16) + '</span><strong>' + e(K.label(kind)) + '</strong>' +
                (list.length ? '<span class="chip">' + list.length + '</span>' : '') +
                (isMissing ? '<span class="badge badge-warning">' + t('Missing') + '</span>' : '');
            if (canChange) {
                s += '<form method="post" action="' + FV.route('admin.attachments.store') + '" enctype="multipart/form-data" class="doc-slot-add">' +
                    X.hidden('type', type) + X.hidden('id', owner.id) + X.hidden('kind', kind) +
                    '<label class="btn btn-sm btn-ghost">' + FV.icon('plus', 14) + ' ' + t('Add') +
                    '<input type="file" name="files[]" multiple accept="' + (kind === 'photo' ? 'image/*' : ACCEPT) + '"' + (kind === 'photo' ? ' capture="environment"' : '') + ' class="sr-only" data-submit-on-change></label></form>';
            }
            s += '</header>';
            if (!list.length) return s + '<p class="doc-slot-empty">' + t('No files yet') + '</p></section>';
            s += '<div class="doc-thumbs">' + list.map(function (file) {
                var up = file.uploaded_by ? FV.DB.find('users', file.uploaded_by) : null;
                var f = '<figure class="doc-thumb"><a class="doc-thumb-view" href="' + FV.route('admin.attachments.show', file.id) + '" target="_blank" title="' + e(file.name) + '" data-attachment-link="' + file.id + '">' +
                    (A.isEditableImage(file) ? '<img data-attachment="' + file.id + '" alt="' + e(file.name) + '" loading="lazy">' : '<span class="doc-thumb-file">' + e(A.extension(file)) + '</span>') + '</a>' +
                    '<figcaption><span class="doc-thumb-name" title="' + e(file.name) + '">' + e(file.name) + '</span><small>' + e(F.bytes(file.size)) + (up ? ' · ' + e(up.name) : '') + '</small></figcaption>' +
                    '<div class="doc-thumb-tools">';
                if (canChange && A.isEditableImage(file)) {
                    [['left', 'rotate-ccw', 'Turn left'], ['right', 'rotate-cw', 'Turn right']].forEach(function (d) {
                        f += '<form method="post" action="' + FV.route('admin.attachments.rotate', file.id) + '">' + X.hidden('direction', d[0]) +
                            '<button class="btn btn-sm btn-icon btn-ghost" type="submit" title="' + t(d[2]) + '" aria-label="' + t(d[2]) + '">' + FV.icon(d[1], 15) + '</button></form>';
                    });
                }
                f += '<a class="btn btn-sm btn-icon btn-ghost" href="' + FV.route('admin.attachments.show', { attachment: file.id, download: 1 }) + '" title="' + t('Download') + '" aria-label="' + t('Download') + '" data-attachment-link="' + file.id + '" data-download="' + e(file.name) + '">' + FV.icon('download', 15) + '</a>';
                if (FV.can('delete-records')) {
                    f += '<form method="post" action="' + FV.route('admin.attachments.destroy', file.id) + '" data-confirm="' + t('Delete this file?') + '">' + X.method('DELETE') +
                        '<button class="btn btn-sm btn-icon btn-ghost btn-danger" type="submit" title="' + t('Delete') + '" aria-label="' + t('Delete') + '">' + FV.icon('trash-2', 15) + '</button></form>';
                }
                if (canChange) {
                    f += '<form method="post" action="' + FV.route('admin.attachments.update', file.id) + '" class="doc-thumb-kind">' + X.method('PATCH') +
                        '<select name="kind" class="input input-sm" aria-label="' + t('What the file is') + '" data-submit-on-change>' +
                        kindOptions.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === kind ? ' selected' : '') + '>' + e(o[1]) + '</option>'; }).join('') + '</select></form>';
                }
                return f + '</div></figure>';
            }).join('') + '</div>';
            return s + '</section>';
        }).join('') + '</div>';

        return X.card({ title: FV.__('Documents for the valuation'), icon: 'folder-open', actions: actions }, html);
    };

    function firstPrefixed(prefix) {
        var keys = Object.keys(FV.current.errors).filter(function (k) { return k.indexOf(prefix) === 0; });
        return keys.length ? FV.current.errors[keys[0]][0] : '';
    }

    /* Pictures and links of the files are filled once the page is drawn. */
    function fillFiles(root) {
        FV.$$('img[data-attachment]', root).forEach(function (img) {
            var a = FV.DB.find('attachments', Number(img.dataset.attachment));
            if (!a) return;
            FV.Files.url(A.key(a)).then(function (url) { if (url) img.src = url; });
        });
        FV.$$('a[data-attachment-link]', root).forEach(function (link) {
            var a = FV.DB.find('attachments', Number(link.dataset.attachmentLink));
            if (!a) return;
            FV.Files.url(A.key(a)).then(function (url) {
                if (!url) return;
                link.href = url;
                if (link.hasAttribute('data-download')) link.setAttribute('download', link.getAttribute('data-download'));
                link.addEventListener('click', function () { FV.Activity.record('downloaded', TABLE_OF[a.attachable_type], A.owner(a), { file: a.name }); });
            });
        });
    }
    FV.fillFiles = fillFiles;
    var initPage = FV.initPage;
    FV.initPage = function () {
        if (initPage) initPage.apply(this, arguments);
        fillFiles(document.getElementById('app'));
    };

    /* ------------------------------------------------------------------ */
    /* AttachmentController                                                */
    /* ------------------------------------------------------------------ */

    function find(id) {
        var a = FV.DB.find('attachments', id);
        var owner = a ? A.owner(a) : null;
        if (!a || !owner || !FV.Tenant.owns(owner)) FV.abort(404);
        return a;
    }

    FV.on('POST', 'admin.attachments.store', function (p, input) {
        var files = (Array.isArray(input.files) ? input.files : []).filter(function (f) { return f instanceof File; });
        var data = FV.validate(Object.assign({}, input, { files: files }), {
            type: ['required', 'in:' + OWNERS.join(',')],
            id: ['required', 'integer'],
            files: ['required', 'array', 'max:20'],
            'files.*': ['file', function (key, file, fail) {
                if (!(file instanceof File)) return;
                var ext = FV.fileExt(file);
                if (MIMES.indexOf(ext) < 0) fail(FV.validationMessage('mimes', { attribute: FV.__('File'), values: MIMES.join(', ') }));
                else if (file.size / 1024 > MAX_KB) fail(FV.validationMessage('max.file', { attribute: FV.__('File'), max: MAX_KB }));
            }],
            kind: ['nullable', 'in:' + K.cases.join(',')]
        }, { files: FV.__('Files'), 'files.*': FV.__('File') });
        var table = TABLE_OF[data.type];
        var owner = FV.DB.find(table, data.id);
        if (!owner || owner.deleted_at || !FV.Tenant.owns(owner)) FV.abort(404);
        authorizeChange(owner, table);
        var chain = Promise.resolve();
        files.forEach(function (file) { chain = chain.then(function () { return A.keep(table, owner, file, data.kind || null); }); });
        return chain.then(function () {
            FV.Activity.record('uploaded', table, owner, { files: files.map(function (f) { return f.name; }) });
            return FV.back().with('status', FV.trans_choice('{1} File uploaded.|[2,*] :count files uploaded.', files.length));
        }, function () {
            return FV.back().with('error', FV.__('Server Error'));
        });
    });

    /** Opens a file: a picture or a PDF in the browser, other files are downloaded. */
    FV.on('GET', 'admin.attachments.show', function (p, query) {
        var a = find(p.attachment);
        var inline = !FV.bool(query.download) && (A.isImage(a) || a.mime === 'application/pdf');
        FV.Activity.record('downloaded', TABLE_OF[a.attachable_type], A.owner(a), { file: a.name });
        return {
            layout: 'bare', bodyClass: '', documentTitle: a.name,
            content: '<main style="padding:40px;font-family:Roboto,Arial,sans-serif"><p>' + e(a.name) + '</p><p class="muted" data-file-state>' + '…' + '</p></main>',
            init: function (root) {
                FV.Files.get(A.key(a)).then(function (blob) {
                    if (!blob) { root.querySelector('[data-file-state]').textContent = FV.__('Not Found'); return; }
                    var url = URL.createObjectURL(blob);
                    if (inline) { location.replace(url); return; }
                    var link = document.createElement('a');
                    link.href = url; link.download = a.name;
                    document.body.appendChild(link); link.click(); link.remove();
                    root.querySelector('[data-file-state]').textContent = FV.__('Download');
                });
            }
        };
    });

    /** Turns a picture taken sideways. */
    FV.on('POST', 'admin.attachments.rotate', function (p, input) {
        FV.throttle('attachments.rotate', 60, 1);
        var a = find(p.attachment);
        var owner = A.owner(a), table = TABLE_OF[a.attachable_type];
        authorizeChange(owner, table);
        var data = FV.validate(input, { direction: ['required', 'in:left,right'] });
        if (!A.isEditableImage(a)) FV.abort(422);
        return FV.Files.get(A.key(a)).then(function (blob) {
            if (!blob) throw new Error('missing');
            return rotate(blob, data.direction === 'left' ? -90 : 90, a.mime);
        }).then(function (turned) {
            return FV.Files.put(A.key(a), turned).then(function () {
                if (FV.Files.urls[A.key(a)]) { URL.revokeObjectURL(FV.Files.urls[A.key(a)]); delete FV.Files.urls[A.key(a)]; }
                FV.DB.update('attachments', a, { size: turned.size }, { quiet: true });
                FV.Activity.record('file_changed', table, owner, { file: a.name, rotated: data.direction === 'left' ? '↺ 90°' : '↻ 90°' });
                return FV.back().with('status', FV.__('The picture has been turned.'));
            });
        }).catch(function () { return FV.back().with('error', FV.__('The picture could not be turned.')); });
    });

    function rotate(blob, degrees, mime) {
        return new Promise(function (resolve, reject) {
            var url = URL.createObjectURL(blob), img = new Image();
            img.onload = function () {
                var c = document.createElement('canvas');
                c.width = img.naturalHeight; c.height = img.naturalWidth;
                var g = c.getContext('2d');
                g.translate(c.width / 2, c.height / 2);
                g.rotate(degrees * Math.PI / 180);
                g.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
                URL.revokeObjectURL(url);
                c.toBlob(function (b) { if (b) resolve(b); else reject(new Error('canvas')); }, mime === 'image/png' ? 'image/png' : mime, 0.92);
            };
            img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('image')); };
            img.src = url;
        });
    }

    /** Says what the file is. */
    FV.on('PATCH', 'admin.attachments.update', function (p, input) {
        var a = find(p.attachment);
        var owner = A.owner(a), table = TABLE_OF[a.attachable_type];
        authorizeChange(owner, table);
        var data = FV.validate(input, { kind: ['required', 'in:' + K.cases.join(',')] });
        var old = A.kind(a);
        FV.DB.update('attachments', a, { kind: data.kind }, { quiet: true });
        FV.Activity.record('file_changed', table, owner, { file: a.name, kind: { old: K.label(old), 'new': K.label(data.kind) } });
        return FV.back().with('status', FV.__('Changes saved.'));
    });

    FV.on('DELETE', 'admin.attachments.destroy', function (p) {
        FV.authorize('delete-records');
        var a = find(p.attachment);
        var owner = A.owner(a), table = TABLE_OF[a.attachable_type];
        return A.remove(a).then(function () {
            FV.Activity.record('file_deleted', table, owner, { file: a.name });
            return FV.back().with('status', FV.__('File deleted.'));
        });
    });
})();
