/*
 * The "Akt" and the questionnaire windows of a real estate (the valuation
 * portal's windows): RealEstateController::act/saveAct/survey/saveSurvey,
 * admin/real-estates/_act.blade.php and _survey.blade.php. Opened over the
 * page (data-act-open asks the fragment), or as a page of their own.
 */
(function () {
    'use strict';
    var FV = window.FV, e = FV.e, t = FV.t, X = FV.X, F = FV.Format, R = FV.RealEstateReport, RE = FV.RealEstate;
    var A = FV.Attachment, K = FV.DocumentKind, Survey = FV.Survey;
    var TABLE = 'real_estates';
    var __ = FV.__;

    function canEdit(item) { return FV.can('edit-valuation', item); }
    function showRoute(item) { return FV.route('admin.real-estates.show', item.id); }
    function images(table, row) {
        return FV.sortBy(FV.DB.table('attachments').filter(function (a) { return a.attachable_type === FV.MORPH[table] && a.attachable_id === row.id && A.isImage(a); }), 'id');
    }
    /** "_back": where the window was opened from (url()->previous()), or the object page. */
    function backValue(item, inWindow) {
        return FV.old('_back', inWindow ? location.hash : showRoute(item));
    }
    function closeControl(item, inWindow) {
        return inWindow
            ? '<button type="button" class="btn btn-danger btn-sm" data-act-close>' + t('Close') + '</button>'
            : '<a class="btn btn-danger btn-sm" href="' + e(FV.old('_back', showRoute(item))) + '">' + t('Close') + '</a>';
    }
    function pageOf(item, title, content) {
        return FV.page({ title: title + ' · ' + FV.titleOf(TABLE, item), nav: 'realestate.' + item.kind, icon: 'house', back: showRoute(item),
            content: '<div class="card act-page">' + content + '</div>' });
    }

    /* ------------------------------------------------------------------ */
    /* The act                                                             */
    /* ------------------------------------------------------------------ */

    function actHtml(item, inWindow) {
        var rv = R.values(item), edit = canEdit(item);
        var persons = FV.Obj.clients(TABLE, item);
        var owner = FV.Obj.withRole(TABLE, item, 'owner');
        var residential = item.kind === 'residential';
        var choices = function (key, only) { return R.choices(key, rv[key] === undefined ? null : rv[key], only); };
        var applied = FV.old('approaches', item.approaches || []);
        applied = (Array.isArray(applied) ? applied : Object.values(applied || {})).map(String);
        var people = [], seen = {};
        persons.forEach(function (p) {
            if (seen[p.client.id] !== undefined) { people[seen[p.client.id]][1] = FV.Client.title(p.client); return; }
            seen[p.client.id] = people.length; people.push([p.client.id, FV.Client.title(p.client)]);
        });
        // As on the portal: the owner's passport first, then the documents of the object, its photos last.
        var ordered = persons.map(function (p, i) { return [p, i]; }).sort(function (a, b) {
            var x = owner && a[0].client.id === owner.id ? 1 : 0, y = owner && b[0].client.id === owner.id ? 1 : 0;
            return (y - x) || (a[1] - b[1]);
        });
        var documents = [];
        ordered.forEach(function (p) { documents = documents.concat(images('clients', p[0].client)); });
        documents = documents.concat(images(TABLE, item).map(function (a, i) { return [a, i]; }).sort(function (a, b) {
            return ((A.kind(a[0]) === 'photo' ? 1 : 0) - (A.kind(b[0]) === 'photo' ? 1 : 0)) || (a[1] - b[1]);
        }).map(function (x) { return x[0]; }));

        var h = '<form method="post" action="' + FV.route('admin.real-estates.act.update', item.id) + '" class="act-window" data-act-window>' + X.method('put') +
            '<input type="hidden" name="_back" value="' + e(backValue(item, inWindow)) + '">' +
            '<header class="act-head"><strong>' + t('Valued amount') + ': ' + e(item.market_value !== null && item.market_value !== undefined ? F.number(item.market_value, 2) + ' ' + __('sum') : '—') + '</strong>' +
            closeControl(item, inWindow) + '</header>' +
            '<fieldset class="act-body"' + (edit ? '' : ' disabled') + '><div class="act-approaches"><input type="hidden" name="approaches[]" value="">';
        ['cost', 'income', 'comparative'].forEach(function (a) {
            h += '<label class="tick"><input type="checkbox" name="approaches[]" value="' + a + '"' + (applied.indexOf(a) >= 0 ? ' checked' : '') + '> <span>' + e(FV.Enum.ValuationApproach.label(a)) + '</span></label>';
        });
        h += FV.errorP('approaches') + '</div><div class="act-grid"><div class="act-docs" data-act-carousel><div class="act-stage">';
        if (documents.length) {
            documents.forEach(function (d, i) {
                h += '<figure class="act-slide" data-act-slide' + (i ? ' hidden' : '') + (edit && A.isEditableImage(d) ? ' data-rotate-url="' + FV.route('admin.attachments.rotate', d.id) + '"' : '') + '>' +
                    '<img data-attachment="' + d.id + '" alt="' + e(d.name) + '" data-act-image' + (i ? ' loading="lazy"' : '') + '>' +
                    '<figcaption>' + e(K.label(A.kind(d))) + ' · ' + e(d.name) + '</figcaption></figure>';
            });
        } else {
            h += '<p class="act-empty">' + t('No pictures of the documents yet: they are added under "Documents" of the object.') + '</p>';
        }
        if (documents.length > 1) {
            h += '<button type="button" class="act-nav act-prev" data-act-prev aria-label="' + t('Previous') + '">' + FV.icon('chevron-left', 22) + '</button>' +
                '<button type="button" class="act-nav act-next" data-act-next aria-label="' + t('Next') + '">' + FV.icon('chevron-right', 22) + '</button>';
        }
        h += '</div>';
        if (documents.length > 1) {
            h += '<div class="act-dots">' + documents.map(function (d, i) { return '<button type="button"' + (i === 0 ? ' class="is-active"' : '') + ' data-act-dot="' + i + '" aria-label="' + (i + 1) + '"></button>'; }).join('') + '</div>';
        }
        if (edit && documents.some(function (d) { return A.isEditableImage(d); })) {
            h += '<div class="act-rotate"><button type="button" class="btn btn-success btn-sm" data-act-rotate="left" title="' + t('Turn left') + '" aria-label="' + t('Turn left') + '">' + FV.icon('rotate-ccw', 16) + '</button>' +
                '<button type="button" class="btn btn-success btn-sm" data-act-rotate="right" title="' + t('Turn right') + '" aria-label="' + t('Turn right') + '">' + FV.icon('rotate-cw', 16) + '</button></div>';
        }
        h += '</div><div class="act-fields form-grid">';
        if (people.length) h += X.select({ name: 'owner_id', label: __('Owner of the property'), options: people, value: owner ? owner.id : null, span: 12, required: true });
        h += X.select({ name: 'function', label: __('Purpose of use'), options: choices('function', R.OPTIONS[residential ? 'function_residential' : 'function_nonresidential']), value: rv['function'], placeholder: '', span: 12, required: true }) +
            X.select({ name: 'architecture', label: __('Architectural style (facade)'), options: choices('architecture'), value: rv.architecture, placeholder: '', span: 12, required: true }) +
            X.select({ name: 'amenities[]', label: __('Special amenities'), options: R.choicesOf('amenities', rv.amenities || []), value: rv.amenities || [], placeholder: '', span: 12, required: true }) +
            X.select({ name: 'repair', label: __('Repair condition'), options: choices('repair'), value: rv.repair, placeholder: '', span: 12, required: true }) +
            X.field({ name: 'completion', type: 'number', label: __('Construction completed (%)'), value: FV.number_format(Number(rv.completion) || 0, 2, '.', ''), span: 12, required: true, attrs: 'min="0" max="100" step="0.01"' }) +
            X.select({ name: 'ownership_form', label: __('Form of ownership'), options: choices('ownership_form'), value: rv.ownership_form === undefined ? null : rv.ownership_form, placeholder: '', span: 12, required: true }) +
            X.select({ name: 'land_rights', label: __('Ownership right to the land plot'), options: choices('land_rights'), value: rv.land_rights === undefined ? null : rv.land_rights, placeholder: '', span: 12, required: true }) +
            (R.PREPARATION ? '<p class="span-12 act-more"><a href="' + FV.route('admin.real-estates.report.edit', item.id) + '#step-inspection">' + FV.icon('list', 14) + ' ' + t('Condition and wear of the structural elements') + '</a></p>' : '') +
            '</div></div></fieldset>';
        if (edit) h += '<footer class="act-foot"><button class="btn btn-primary" type="submit">' + FV.icon('check', 16) + ' ' + t('Save') + '</button></footer>';
        return h + '</form>';
    }

    FV.on('GET', 'admin.real-estates.act', function (p, q, opts) {
        var item = RE.find(p.id);
        var inWindow = !!(opts && opts.partial);
        var html = actHtml(item, inWindow);
        return inWindow ? html : pageOf(item, __('Act'), html);
    });

    FV.on('PUT', 'admin.real-estates.act.update', function (p, input) {
        var item = RE.find(p.id);
        FV.authorize('edit-valuation', item);
        RE.prepare(input);
        var req = function (rules) { return ['required'].concat(rules); };
        var data;
        try {
            data = FV.validate(input, {
                approaches: ['required', 'array', 'min:1'],
                'approaches.*': [RE.inRule(FV.Enum.ValuationApproach)],
                owner_id: ['nullable', 'integer', RE.clientRule],
                'function': req(['string', 'max:150']),
                architecture: req(['string', 'max:150']),
                amenities: ['required', 'array', 'min:1', 'max:1'],
                'amenities.*': ['string', 'max:150'],
                repair: req(['string', 'max:150']),
                completion: req(['numeric', 'min:0', 'max:100']),
                ownership_form: req(['string', 'max:150']),
                land_rights: req(['string', 'max:150'])
            }, RE.attributeNames());
        } catch (err) {
            // A mistake is shown on the act as a page (the window would be gone after the reload).
            if (err && err.errors) return FV.redirect(FV.route('admin.real-estates.act', item.id)).withErrors(err.errors).withInput();
            throw err;
        }
        var attrs = { approaches: (data.approaches || []).filter(function (v, i, a) { return a.indexOf(v) === i; }) };
        FV.Enum.ValuationApproach.cases.forEach(function (a) { if (attrs.approaches.indexOf(a) < 0) attrs['value_' + a] = null; });
        var report = Object.assign({}, item.report && typeof item.report === 'object' ? item.report : {});
        RE.ACT_FIELDS.forEach(function (k) { report[k] = data[k]; });
        attrs.report = report;
        FV.DB.update(TABLE, item, attrs);

        // Another owner chosen: the others linked to the object stay with their roles.
        var current = FV.Obj.withRole(TABLE, item, 'owner');
        if (FV.filled(data.owner_id) && (!current || current.id !== Number(data.owner_id))) {
            var others = FV.Obj.clients(TABLE, item).filter(function (x) { return x.role !== 'owner' && x.client.id !== Number(data.owner_id); })
                .map(function (x) { return { client_id: x.client.id, role: x.role }; });
            FV.Obj.syncPersons(TABLE, item, [{ client_id: Number(data.owner_id), role: 'owner' }].concat(others));
        }

        var back = String(input._back || '');
        back = back.indexOf('#/') === 0 && back.indexOf('/act') < 0 ? back : showRoute(item);
        return FV.redirect(back).with('status', __('The act has been saved.'));
    });

    /* ------------------------------------------------------------------ */
    /* The questionnaire                                                   */
    /* ------------------------------------------------------------------ */

    function usuallyNone() {
        return Survey.keys(TABLE).filter(function (k) { return Survey.OPTIONS[k] && Survey.OPTIONS[k].indexOf('Mavjud emas') >= 0; });
    }

    function surveyHtml(item, inWindow) {
        var edit = canEdit(item);
        var saved = item.report && item.report.survey && typeof item.report.survey === 'object' ? item.report.survey : {};
        var answers = Object.assign({}, Survey.defaults(TABLE, item), saved);
        var none = usuallyNone();
        var h = '<form method="post" action="' + FV.route('admin.real-estates.survey.update', item.id) + '" class="act-window survey-window" data-act-window>' + X.method('put') +
            '<input type="hidden" name="_back" value="' + e(backValue(item, inWindow)) + '">' +
            '<header class="act-head"><strong>' + t('Questionnaire data') + '</strong>' + closeControl(item, inWindow) + '</header>' +
            '<div class="act-body survey-body"><fieldset class="survey-fields"' + (edit ? '' : ' disabled') + '><div class="qa-list">';
        Survey.keys(TABLE).forEach(function (k) {
            var v = FV.old('survey.' + k, answers[k] === undefined ? null : answers[k]);
            h += '<label class="qa-row" for="sv-' + k + '"><span class="qa-question">' + t(Survey.QUESTIONS[k][1]) + '</span>' +
                '<input class="input" id="sv-' + k + '" name="survey[' + k + ']" value="' + e(v) + '" maxlength="1000" autocomplete="off"' + (Survey.OPTIONS[k] ? ' list="sv-list-' + k + '"' : '') + '>' +
                (FV.errors.has('survey.' + k) ? '<span class="field-error">' + e(FV.errors.first('survey.' + k)) + '</span>' : '') + '</label>';
        });
        h += '</div>';
        Object.keys(Survey.OPTIONS).forEach(function (k) {
            h += '<datalist id="sv-list-' + k + '">' + Survey.OPTIONS[k].map(function (o) { return '<option value="' + e(o) + '">'; }).join('') + '</datalist>';
        });
        h += '</fieldset></div><footer class="act-foot">';
        if (edit && none.length) {
            h += '<button type="button" class="btn btn-sm survey-none" data-fill-empty=\'' + FV.bladeJson(none.map(function (k) { return 'survey[' + k + ']'; })) + '\' data-fill-value="Mavjud emas">' +
                FV.icon('check', 14) + ' ' + t('“None” where pledge, disputes, alterations and debts are empty') + '</button>';
        }
        h += '<a class="btn" href="' + FV.route('admin.real-estates.contract', { id: item.id, doc: 'questionnaire' }) + '" target="_blank">' + FV.icon('printer', 16) + ' ' + t('Print') + '</a>';
        if (edit) h += '<button class="btn btn-primary" type="submit">' + FV.icon('check', 16) + ' ' + t('Save') + '</button>';
        return h + '</footer></form>';
    }

    FV.on('GET', 'admin.real-estates.survey', function (p, q, opts) {
        var item = RE.find(p.id);
        var inWindow = !!(opts && opts.partial);
        var html = surveyHtml(item, inWindow);
        return inWindow ? html : pageOf(item, __('Questionnaire data'), html);
    });

    FV.on('PUT', 'admin.real-estates.survey.update', function (p, input) {
        var item = RE.find(p.id);
        FV.authorize('edit-valuation', item);
        try {
            FV.validate(input, { survey: ['nullable', 'array'], 'survey.*': ['nullable', 'string', 'max:1000'] }, { 'survey.*': __('Answer') });
        } catch (err) {
            if (err && err.errors) return FV.redirect(FV.route('admin.real-estates.survey', item.id)).withErrors(err.errors).withInput();
            throw err;
        }
        var given = input.survey && typeof input.survey === 'object' ? input.survey : {};
        var known = Survey.defaults(TABLE, item), survey = {}, any = false;
        Survey.keys(TABLE).forEach(function (k) {
            var answer = FV.phpTrim(given[k] === null || given[k] === undefined ? '' : String(given[k]));
            if (answer !== '' && answer !== (known[k] === undefined ? null : known[k])) { survey[k] = answer; any = true; }
        });
        var report = Object.assign({}, item.report && typeof item.report === 'object' ? item.report : {});
        if (any) report.survey = survey; else delete report.survey;
        FV.DB.update(TABLE, item, { report: report });

        var back = String(input._back || '');
        back = back.indexOf('#/') === 0 && back.indexOf('/survey') < 0 ? back : showRoute(item);
        return FV.redirect(back).with('status', __('Changes saved.'));
    });
})();
