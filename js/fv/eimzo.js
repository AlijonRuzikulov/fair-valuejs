/*
 * E-IMZO: the approval steps of a valuation are signed with the person's
 * electronic digital signature (ЭЦП).
 *
 * E-IMZO is a program on the person's own computer (by YT-Soft). The page
 * talks to it over a WebSocket on 127.0.0.1 (CAPIWS): it lists the keys,
 * loads the chosen one (the password is asked in E-IMZO's own window, the
 * page never sees it) and creates an attached PKCS#7 of the step's document.
 *
 * The signature, the signed document and the signer (from the certificate)
 * are kept with the step. The step is accepted only when the PKCS#7 holds
 * exactly the document of this valuation. A full check of the certificate
 * chain needs the E-IMZO server of the company; it is not done here.
 */
(function () {
    'use strict';

    var FV = window.FV;
    /** The steps that are signed (the four rows of "Holat"). */
    var SIGNED = ['submitted', 'invoiced', 'approved', 'accepted'];
    var MIN_VERSION = 336; // 3.36: PFX keys

    function url() {
        return (location.protocol === 'https:' ? 'wss://127.0.0.1:64443' : 'ws://127.0.0.1:64646') + '/service/cryptapi';
    }

    /** One call: a new socket, one message, one answer. */
    function call(message, timeout) {
        return new Promise(function (resolve, reject) {
            var socket, done = false;
            var finish = function (fn, value) { if (done) return; done = true; clearTimeout(timer); try { socket && socket.close(); } catch (e) { /* closed */ } fn(value); };
            var timer = setTimeout(function () { finish(reject, new Error('timeout')); }, timeout || 60000);
            try { socket = new WebSocket(url()); } catch (e) { finish(reject, new Error('connect')); return; }
            socket.onopen = function () { socket.send(JSON.stringify(message)); };
            socket.onmessage = function (event) {
                var data;
                try { data = JSON.parse(event.data); } catch (e) { finish(reject, new Error('answer')); return; }
                if (data && data.success === false) finish(reject, new Error(String(data.reason || 'E-IMZO')));
                else finish(resolve, data || {});
            };
            socket.onerror = function () { finish(reject, new Error('connect')); };
            socket.onclose = function (event) { if (event.code !== 1000) finish(reject, new Error('connect')); };
        });
    }

    /** "CN=ALIYEV VALI,1.2.860.3.16.1.2=12345678901234,..." → its fields (EIMZOClient._findPfxs2). */
    function parseAlias(alias) {
        var text = String(alias || '').toUpperCase().replace('1.2.860.3.16.1.1=', 'INN=').replace('1.2.860.3.16.1.2=', 'PINFL=');
        var get = function (key) {
            var m = new RegExp('(?:^|,)' + key + '=([^,]*)').exec(text);
            return m ? m[1].trim() : '';
        };
        var date = function (v) { var d = v ? new Date(v.replace(/\./g, '-').replace(' ', 'T')) : null; return d && !isNaN(d) ? d : null; };
        return {
            cn: get('CN'), name: get('NAME'), surname: get('SURNAME'), organization: get('O'), title: get('T'),
            tin: get('INN') || get('UID'), pinfl: get('PINFL'), serial: get('SERIALNUMBER'),
            validFrom: date(get('VALIDFROM')), validTo: date(get('VALIDTO'))
        };
    }

    function base64(text) {
        var bytes = new TextEncoder().encode(text), bin = '';
        for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
        return btoa(bin);
    }
    /** The PKCS#7 (attached) holds the bytes of the document. */
    function holds(pkcs7, text) {
        var raw;
        try { raw = atob(String(pkcs7 || '').replace(/\s+/g, '')); } catch (e) { return false; }
        var bytes = new TextEncoder().encode(text), bin = '';
        for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
        return bin.length > 0 && raw.indexOf(bin) >= 0;
    }

    /** Domain keys typed in the settings: "domain key" a line. */
    function apiKeys() {
        var list = [];
        String(FV.Setting.get('eimzo_api_keys') || '').split(/\r?\n/).forEach(function (line) {
            var p = line.trim().split(/\s+/);
            if (p.length === 2) list.push(p[0], p[1]);
        });
        return list;
    }

    var E = FV.EImzo = {
        SIGNED: SIGNED,
        parseAlias: parseAlias,
        holds: holds,
        required: function () { return String(FV.Setting.get('eimzo_signing') || '0') === '1'; },
        needs: function (action) { return E.required() && SIGNED.indexOf(action) >= 0; },

        version: function () {
            return call({ name: 'version' }, 4000).then(function (d) { return { major: Number(d.major) || 0, minor: Number(d.minor) || 0 }; });
        },
        /** Connected, the domain key given, and the list of keys. */
        keys: function () {
            return E.version().then(function (v) {
                if (v.major * 100 + v.minor < MIN_VERSION) throw new Error('version');
                var keys = apiKeys();
                return keys.length ? call({ name: 'apikey', arguments: keys }, 8000) : null;
            }).then(function () {
                return call({ plugin: 'pfx', name: 'list_all_certificates' }, 15000);
            }).then(function (d) {
                return (d.certificates || []).map(function (c) {
                    var info = parseAlias(c.alias);
                    info.key = c;
                    return info;
                }).filter(function (k) { return k.tin || k.pinfl; });
            });
        },
        /** The password is asked by E-IMZO itself. */
        sign: function (key, text) {
            var c = key.key;
            return call({ plugin: 'pfx', name: 'load_key', arguments: [c.disk, c.path, c.name, c.alias] }, 120000).then(function (d) {
                return call({ plugin: 'pkcs7', name: 'create_pkcs7', arguments: [base64(text), d.keyId, 'no'] }, 120000);
            }).then(function (d) {
                if (!d.pkcs7_64) throw new Error('sign');
                return d.pkcs7_64;
            });
        },
        /** What the signer signs for a step: the valuation as it is now. */
        document: function (table, item, action) {
            return [
                'FAIR VALUE — ' + FV.__('Electronic digital signature'),
                FV.__('Object') + ': ' + FV.titleOf(table, item) + ' (' + FV.MORPH[table] + ' #' + item.id + ')',
                FV.__('Contract') + ': ' + (item.contract_number || '—'),
                FV.__('Report') + ': ' + (item.report_number || '—'),
                FV.__('Market value') + ': ' + (item.market_value === null || item.market_value === undefined ? '—' : FV.Format.money(item.market_value)),
                FV.__('Valuation date') + ': ' + (item.valuation_date || '—'),
                FV.__('Step') + ': ' + FV.stepLabel(action)
            ].join('\n');
        },
        message: function (err) {
            var m = String((err && err.message) || err);
            if (m === 'connect' || m === 'timeout') return FV.__('E-IMZO does not answer. Install E-IMZO and start it on this computer.');
            if (m === 'version') return FV.__('Install a newer version of E-IMZO.');
            if (/BadPaddingException/i.test(m)) return FV.__('The password is wrong.');
            return FV.__('E-IMZO: :reason', { reason: m.slice(0, 200) });
        },

        /**
         * The step sent by a form is signed first. The signature goes with the
         * form: signature, signed_document and the signer's fields.
         */
        dialog: function (doc) {
            return new Promise(function (resolve) {
                var e = FV.e, t = function (k) { return e(FV.__(k)); };
                var dlg = document.createElement('dialog');
                dlg.className = 'eimzo-dialog';
                dlg.innerHTML = '<form method="dialog" data-native class="eimzo-box">' +
                    '<h2>' + FV.icon('file-pen-line', 18) + ' ' + t('Sign with E-IMZO') + '</h2>' +
                    '<pre class="eimzo-doc">' + e(doc) + '</pre>' +
                    '<p class="eimzo-state" data-state>' + t('Connecting to E-IMZO…') + '</p>' +
                    '<div class="eimzo-keys" data-keys></div>' +
                    '<div class="eimzo-actions"><button class="btn" value="cancel" type="submit">' + t('Cancel') + '</button>' +
                    '<button class="btn btn-primary" type="button" data-sign disabled>' + FV.icon('badge-check', 16) + ' ' + t('Sign') + '</button></div></form>';
                document.body.appendChild(dlg);
                var state = dlg.querySelector('[data-state]'), list = dlg.querySelector('[data-keys]'), button = dlg.querySelector('[data-sign]');
                var keys = [], result = null;
                var close = function () { if (dlg.open) dlg.close(); };
                dlg.addEventListener('close', function () { dlg.remove(); resolve(result); });
                dlg.showModal();

                E.keys().then(function (found) {
                    var now = new Date();
                    keys = found;
                    if (!keys.length) { state.textContent = FV.__('E-IMZO has no keys on this computer.'); return; }
                    state.textContent = FV.__('Choose your key:');
                    list.innerHTML = keys.map(function (k, i) {
                        var expired = k.validTo && k.validTo < now;
                        return '<label class="eimzo-key' + (expired ? ' is-expired' : '') + '"><input type="radio" name="eimzo-key" value="' + i + '"' + (expired ? ' disabled' : '') + '>' +
                            '<span><strong>' + e(k.cn || (k.surname + ' ' + k.name)) + '</strong>' +
                            '<small>' + (k.pinfl ? e(FV.__('PINFL')) + ' ' + e(k.pinfl) + ' · ' : '') + (k.tin ? e(FV.__('TIN')) + ' ' + e(k.tin) + ' · ' : '') +
                            (k.organization ? e(k.organization) + ' · ' : '') +
                            (k.validTo ? e(FV.__('valid until :date', { date: FV.Format.date(k.validTo) })) : '') +
                            (expired ? ' · ' + t('expired') : '') + '</small></span></label>';
                    }).join('');
                    list.addEventListener('change', function () { button.disabled = false; });
                }, function (err) {
                    state.textContent = E.message(err);
                    state.classList.add('is-error');
                });

                button.addEventListener('click', function () {
                    var chosen = list.querySelector('input:checked');
                    if (!chosen) return;
                    var key = keys[Number(chosen.value)];
                    var text = doc + '\n' + FV.__('Signed at') + ': ' + new Date().toISOString();
                    button.disabled = true;
                    state.classList.remove('is-error');
                    state.textContent = FV.__('Enter the password of the key in the E-IMZO window…');
                    E.sign(key, text).then(function (pkcs7) {
                        result = {
                            signature: pkcs7, signed_document: text,
                            signer_name: key.cn || (key.surname + ' ' + key.name).trim(), signer_pinfl: key.pinfl || '', signer_tin: key.tin || '',
                            signer_serial: key.serial || '', signer_valid_to: key.validTo ? key.validTo.toISOString() : ''
                        };
                        close();
                    }, function (err) {
                        state.textContent = E.message(err);
                        state.classList.add('is-error');
                        button.disabled = false;
                    });
                });
            });
        },

        /** The little bar of an object page: is E-IMZO running on this computer? */
        status: function (box) {
            E.version().then(function (v) {
                box.classList.add('is-ok');
                box.querySelector('strong').textContent = FV.__('E-IMZO is connected (version :version)', { version: v.major + '.' + v.minor });
            }, function () { /* the warning stays */ });
        }
    };

    /** The module of a workflow form: "#/admin/real-estates/43/workflow". */
    function workflowTarget(form) {
        var m = /#\/admin\/([a-z-]+)\/(\d+)\/workflow$/.exec(form.getAttribute('action') || '');
        if (!m) return null;
        var mod = Object.keys(FV.Modules || {}).map(function (k) { return FV.Modules[k]; }).filter(function (x) { return x && x.slug === m[1]; })[0];
        var item = mod ? FV.DB.find(mod.table, Number(m[2])) : null;
        return item ? { mod: mod, item: item } : null;
    }

    // Before the form goes (capture: before the router of app.js).
    document.addEventListener('submit', function (ev) {
        var form = ev.target;
        if (!form || form.dataset.signed === '1' || !form.elements || !form.elements.action) return;
        var action = form.elements.action.value;
        if (!E.needs(action)) return;
        var target = workflowTarget(form);
        if (!target) return;
        ev.preventDefault();
        ev.stopImmediatePropagation();
        var submitter = ev.submitter;
        E.dialog(E.document(target.mod.table, target.item, action)).then(function (signed) {
            if (!signed) return;
            Object.keys(signed).forEach(function (k) {
                var input = document.createElement('input');
                input.type = 'hidden'; input.name = k; input.value = signed[k];
                form.appendChild(input);
            });
            form.dataset.signed = '1';
            FV.submitForm(form, submitter);
        });
    }, true);
})();
