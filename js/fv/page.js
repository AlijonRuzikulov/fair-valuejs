/*
 * Fair Value — admin panel behaviour. Plain JavaScript, no build step.
 * Every block looks for its own data-* hooks and does nothing when the
 * page has none, so the file is safe to include everywhere.
 */
/* public/js/admin.js of the original, run again after every page is drawn (FV.initPage). */
FV.initPage = function () {
  'use strict';
  var FVG = window.FV;

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  /* ---------- Numbers ------------------------------------------------- */

  // "1 250 000,50" → 1250000.5
  function parseNum(value) {
    if (value === null || value === undefined) return 0;
    var clean = String(value).replace(/[\s  ']/g, '');
    clean = clean.indexOf('.') !== -1 ? clean.replace(/,/g, '') : clean.replace(',', '.');
    var n = parseFloat(clean);
    return isFinite(n) ? n : 0;
  }

  // 1250000.5 → "1 250 000,50"
  function fmt(n, decimals) {
    if (!isFinite(n)) return '—';
    if (decimals === undefined) decimals = Math.abs(n % 1) > 0.0001 ? 2 : 0;
    var neg = n < 0;
    var fixed = Math.abs(n).toFixed(decimals).split('.');
    var int = fixed[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return (neg ? '−' : '') + int + (fixed[1] ? ',' + fixed[1] : '');
  }

  FVG.parseNum = parseNum; FVG.fmt = fmt;

  function formatMoneyInput(input) {
    if (input.value.trim() === '') return;
    var n = parseNum(input.value);
    input.value = fmt(n);
  }

  FVG.docOn('focusout', function (e) {
    if (e.target.matches && e.target.matches('[data-money]')) formatMoneyInput(e.target);
  });

  /* ---------- Sidebar ------------------------------------------------- */

  var shell = $('[data-shell]');
  if (shell) {
    FVG.docOn('click', function (e) {
      if (e.target.closest('[data-sidebar-toggle]')) shell.classList.toggle('is-open');
      else if (e.target.closest('[data-sidebar-close]')) shell.classList.remove('is-open');
    });
  }

  /* ---------- Dropdowns (<details class="dropdown">) ------------------ */

  var dropdowns = $$('details.dropdown');
  dropdowns.forEach(function (d) {
    d.addEventListener('toggle', function () {
      if (d.open) dropdowns.forEach(function (o) { if (o !== d) o.open = false; });
    });
  });
  FVG.docOn('click', function (e) {
    dropdowns.forEach(function (d) { if (d.open && !d.contains(e.target)) d.open = false; });
  });
  FVG.docOn('keydown', function (e) {
    if (e.key === 'Escape') {
      dropdowns.forEach(function (d) { d.open = false; });
      if (shell) shell.classList.remove('is-open');
    }
  });

  /* ---------- Toasts and confirmations -------------------------------- */

  $$('[data-toast]').forEach(function (t) {
    setTimeout(function () { t.classList.add('is-hidden'); }, 5000);
    setTimeout(function () { t.remove(); }, 5400);
  });

  /* ---------- Analogues: read the saved links one at a time ---------- */

  var fillBox = $('[data-analog-fill]');
  if (fillBox) {
    var fillUrls = JSON.parse(fillBox.getAttribute('data-analog-fill') || '[]');
    var counter = $('[data-progress]', fillBox);
    var csrf = $('meta[name="csrf-token"]');
    var done = 0;
    var failed = 0;
    var next = function () {
      if (!fillUrls.length) {
        if (failed && failed === done) {
          fillBox.textContent = fillBox.getAttribute('data-failed');
        } else {
          FVG.reload();
        }
        return;
      }
      FVG.fetch(fillUrls.shift(), {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'X-CSRF-TOKEN': csrf ? csrf.content : '', 'Accept': 'application/json' }
      }).then(function (r) { if (!r.ok) failed++; }, function () { failed++; })
        .then(function () { done++; if (counter) counter.textContent = done; next(); });
    };
    next();
  }

  /* A long request: show that it is running and prevent a second click. */
  FVG.docOn('submit', function (e) {
    var busy = e.target.querySelector && e.target.querySelector('[data-busy]');
    if (!busy || e.defaultPrevented) return;
    setTimeout(function () {
      busy.disabled = true;
      busy.textContent = busy.getAttribute('data-busy');
    }, 0);
  });

  /* The comparative approach was just chosen: search for analogues at once. */
  var autoForm = $('form[data-auto-submit]');
  if (autoForm) {
    autoForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (autoForm.requestSubmit) autoForm.requestSubmit(); else autoForm.submit();
  }

  $$('[data-print]').forEach(function (btn) {
    btn.addEventListener('click', function () { window.print(); });
  });

  FVG.docOn('submit', function (e) {
    var form = e.target;
    if (form.dataset && form.dataset.confirm && !window.confirm(form.dataset.confirm)) e.preventDefault();
  }, true);

  /* ---------- Filters applied as they change (classic look) ------------ */

  $$('form[data-auto-filter]').forEach(function (form) {
    form.addEventListener('change', function (e) {
      if (e.target.type === 'search') return; // the search box is sent with Enter or its button
      if (form.requestSubmit) form.requestSubmit(); else form.submit();
    });
  });

  /* ---------- Filters on small screens -------------------------------- */

  $$('[data-filter-toggle]').forEach(function (btn) {
    var filters = $('[data-filters]', btn.form);
    if (!filters) return;
    // Keep the panel open when any filter besides the search box is in use.
    var used = $$('input, select', filters).some(function (el) {
      return el.name && el.name !== 'q' && el.type !== 'hidden' && el.value;
    });
    if (used) filters.classList.add('is-open');
    btn.addEventListener('click', function () { filters.classList.toggle('is-open'); });
  });

  /* ---------- Region → district --------------------------------------- */

  $$('[data-region-select]').forEach(function (region) {
    var form = region.form || document;
    var district = $('[data-district-select]', form);
    if (!district) return;
    var url = (document.querySelector('meta[name="districts-url"]') || {}).content || '/admin/districts';

    region.addEventListener('change', function () {
      var placeholder = district.options[0] && district.options[0].value === '' ? district.options[0].text : '—';
      district.innerHTML = '';
      district.add(new Option(placeholder, ''));
      if (!region.value) return;
      FVG.fetch(url + '?region_id=' + encodeURIComponent(region.value), { headers: { Accept: 'application/json' } })
        .then(function (r) { return r.json(); })
        .then(function (rows) { rows.forEach(function (row) { district.add(new Option(row.name, row.id)); }); });
    });
  });

  // The landmarks of the chosen district fill a list under the landmark box: those typed before,
  // then the portal's list of the district (OpenStreetMap's where the portal has none). The list
  // scrolls, is narrowed by typing (in Latin or Cyrillic letters) and is used with the arrow keys;
  // another landmark may still be typed. Those with a place on the map are kept for the map below.
  var LATIN = { 'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'ғ': 'g', 'д': 'd', 'е': 'e', 'ё': 'yo', 'ж': 'j', 'з': 'z',
    'и': 'i', 'й': 'y', 'к': 'k', 'қ': 'q', 'л': 'l', 'м': 'm', 'н': 'n', 'о': 'o', 'п': 'p', 'р': 'r', 'с': 's',
    'т': 't', 'у': 'u', 'ў': 'o', 'ф': 'f', 'х': 'x', 'ҳ': 'h', 'ц': 's', 'ч': 'ch', 'ш': 'sh', 'щ': 'sh', 'ъ': '',
    'ы': 'i', 'ь': '', 'э': 'e', 'ю': 'yu', 'я': 'ya' };
  function searchable(text) {
    return String(text).toLowerCase().replace(/[‘’ʻʼ'`]/g, '').replace(/[а-яёғқўҳ]/g, function (c) { return LATIN[c]; });
  }
  $$('[data-landmarks-url]').forEach(function (input) {
    var form = input.form || document;
    var district = $('[data-district-select]', form);
    if (!district) return;
    var datalist = input.getAttribute('list') ? document.getElementById(input.getAttribute('list')) : null;
    var wrap = input.closest('.input-wrap') || input.parentNode;
    var status = document.createElement('p');
    status.className = 'field-hint landmark-status';
    wrap.after(status);

    // The browser's own list of a datalist cannot be scrolled everywhere: the page shows its own.
    input.removeAttribute('list');
    wrap.classList.add('combo');
    var box = document.createElement('div');
    box.className = 'combo-list landmark-list';
    box.id = input.id + '-list';
    box.setAttribute('role', 'listbox');
    box.tabIndex = -1;
    box.hidden = true;
    wrap.appendChild(box);
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-controls', box.id);
    input.setAttribute('aria-expanded', 'false');

    var all = datalist ? $$('option', datalist).map(function (o) { return { name: o.value, kind: '', lat: null, lng: null }; }) : [];
    var shown = [], focused = -1, quiet = false;
    input.landmarks = {};

    var close = function () {
      box.hidden = true;
      box.innerHTML = '';
      focused = -1;
      input.setAttribute('aria-expanded', 'false');
    };
    var reveal = function () {
      var options = $$('.combo-option', box);
      options.forEach(function (o, i) { o.classList.toggle('is-focused', i === focused); });
      var o = options[focused];
      if (!o) return;
      if (o.offsetTop < box.scrollTop) box.scrollTop = o.offsetTop - 6;
      else if (o.offsetTop + o.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = o.offsetTop + o.offsetHeight - box.clientHeight + 6;
    };
    var open = function (everything) {
      if (input.disabled || input.readOnly || !all.length) { close(); return; }
      var query = everything ? '' : searchable(input.value.trim());
      var current = input.value.trim().toLowerCase();
      shown = query ? all.filter(function (item) { return searchable(item.name).indexOf(query) !== -1; }) : all;
      focused = -1;
      box.innerHTML = shown.length ? shown.map(function (item, i) {
        var on = item.name.toLowerCase() === current;
        if (on) focused = i;
        return '<button type="button" tabindex="-1" class="combo-option' + (on ? ' is-current' : '') + '" role="option" aria-selected="' + on + '" data-i="' + i + '">'
          + escapeHtml(item.name) + (item.kind ? ' <small>' + escapeHtml(item.kind) + '</small>' : '') + '</button>';
      }).join('') : '<div class="combo-empty">' + escapeHtml(input.dataset.nothing || '') + '</div>';
      box.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      if (focused >= 0) reveal(); else box.scrollTop = 0;
    };
    var pick = function (i) {
      var item = shown[i];
      if (!item) return;
      input.value = item.name;
      close();
      quiet = true;
      if (document.activeElement !== input) input.focus();
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      quiet = false;
    };
    var move = function (step) {
      if (box.hidden) { open(true); return; }
      if (!shown.length) return;
      focused = focused < 0 ? (step > 0 ? 0 : shown.length - 1) : Math.max(0, Math.min(shown.length - 1, focused + step));
      reveal();
    };

    input.addEventListener('focus', function () { if (!quiet) open(true); });
    input.addEventListener('mousedown', function () { if (box.hidden && document.activeElement === input) open(true); });
    input.addEventListener('input', function () { if (!quiet) open(false); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); move(e.key === 'ArrowDown' ? 1 : -1); }
      else if ((e.key === 'PageDown' || e.key === 'PageUp') && !box.hidden) { e.preventDefault(); move(e.key === 'PageDown' ? 8 : -8); }
      else if (e.key === 'Enter' && !box.hidden && focused >= 0) { e.preventDefault(); pick(focused); }
      else if (e.key === 'Escape' && !box.hidden) { e.preventDefault(); e.stopPropagation(); close(); }
    });
    box.addEventListener('mousedown', function (e) {
      var option = e.target.closest('.combo-option');
      if (option) { e.preventDefault(); pick(+option.dataset.i); }
    });
    // Scrolling the list with its scroll bar moves the focus into it: the list stays open until
    // the focus leaves both the box and the list.
    var leave = function () {
      setTimeout(function () {
        if (document.activeElement !== input && !box.contains(document.activeElement)) close();
      }, 0);
    };
    input.addEventListener('blur', leave);
    box.addEventListener('focusout', leave);

    var asked = 0;
    var load = function () {
      if (!district.value) return;
      var mine = ++asked;
      status.textContent = input.dataset.loading || '';
      FVG.fetch(input.dataset.landmarksUrl + '?district_id=' + encodeURIComponent(district.value), { headers: { Accept: 'application/json' }, credentials: 'same-origin' })
        .then(function (r) { return r.json(); })
        .then(function (data) {
          if (mine !== asked) return;
          var items = Array.isArray(data.items) ? data.items : [];
          all = items;
          input.landmarks = {};
          items.forEach(function (item) {
            if (item.lat !== null && item.lng !== null) input.landmarks[item.name.toLowerCase()] = item;
          });
          status.textContent = items.length
            ? (input.dataset.count || '').replace(':count', items.length)
            : (data.failed ? input.dataset.failed : input.dataset.none) || '';
          if (document.activeElement === input) open(true); else close();
        })
        .catch(function () { if (mine === asked) status.textContent = input.dataset.failed || ''; });
    };
    district.addEventListener('change', function () { all = []; close(); load(); });
    if (district.value) load();
  });

  /* ---------- Combobox (client search) -------------------------------- */

  function debounce(fn, ms) {
    var t;
    return function () {
      var args = arguments, self = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(self, args); }, ms);
    };
  }

  function escapeHtml(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /**
   * Generic search-as-you-type list under an input.
   * options: { input, fetchItems(q) → Promise<items>, render(item) → html, onPick(item), emptyText }
   */
  function attachSearchList(options) {
    var input = options.input;
    var wrap = input.parentElement;
    var list = null, items = [], focused = -1;

    function close() { if (list) { list.remove(); list = null; } focused = -1; }

    function open(results) {
      close();
      items = results;
      list = document.createElement('div');
      list.className = 'combo-list';
      list.setAttribute('role', 'listbox');
      if (!items.length) {
        list.innerHTML = '<div class="combo-empty">' + escapeHtml(options.emptyText || '—') + '</div>';
      } else {
        list.innerHTML = items.map(function (item, i) {
          return '<button type="button" class="combo-option" role="option" data-i="' + i + '">' + options.render(item) + '</button>';
        }).join('');
      }
      wrap.appendChild(list);
    }

    function pick(i) {
      var item = items[i];
      close();
      if (item) options.onPick(item);
    }

    var search = debounce(function () {
      var q = input.value.trim();
      options.fetchItems(q).then(function (results) {
        if (document.activeElement === input) open(results);
      });
    }, 220);

    input.addEventListener('input', search);
    input.addEventListener('focus', search);
    input.addEventListener('keydown', function (e) {
      if (!list) return;
      var opts = $$('.combo-option', list);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        focused = (focused + (e.key === 'ArrowDown' ? 1 : -1) + opts.length) % Math.max(opts.length, 1);
        opts.forEach(function (o, i) { o.classList.toggle('is-focused', i === focused); });
      } else if (e.key === 'Enter') {
        if (focused >= 0) { e.preventDefault(); pick(focused); }
      } else if (e.key === 'Escape') {
        close();
      }
    });
    wrap.addEventListener('mousedown', function (e) {
      var opt = e.target.closest('.combo-option');
      if (opt) { e.preventDefault(); pick(+opt.dataset.i); }
    });
    input.addEventListener('blur', function () { setTimeout(close, 150); });
  }

  function getJson(url) {
    return FVG.fetch(url, { headers: { Accept: 'application/json' }, credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.json() : []; })
      .catch(function () { return []; });
  }

  /* ---------- Persons editor ("Шахслар") ------------------------------ */

  // A client chosen by searching for the name, passport, TIN or phone.
  function initClientCombo(combo, searchUrl, emptyText) {
    var input = $('[data-combo-input]', combo);
    var value = $('[data-combo-value]', combo);
    var selected = $('[data-combo-selected]', combo);

    attachSearchList({
      input: input,
      emptyText: emptyText,
      fetchItems: function (q) { return getJson(searchUrl + '?q=' + encodeURIComponent(q)); },
      render: function (c) { return '<strong>' + escapeHtml(c.title) + '</strong><small>' + escapeHtml(c.sub) + '</small>'; },
      onPick: function (c) {
        value.value = c.id;
        $('strong', selected).textContent = c.title;
        $('small', selected).textContent = c.sub;
        selected.hidden = false;
        input.hidden = true;
        input.value = '';
      }
    });

    $('[data-combo-clear]', combo).addEventListener('click', function () {
      value.value = '';
      selected.hidden = true;
      input.hidden = false;
      input.focus();
    });
  }

  // The owner of real estate, chosen on its own.
  $$('[data-client-pick]').forEach(function (combo) {
    initClientCombo(combo, combo.dataset.searchUrl, (document.querySelector('[data-combo-empty-text]') || {}).textContent);
  });

  // "By power of attorney / another organisation": the other persons; hidden ones are not sent.
  $$('[data-others-toggle]').forEach(function (box) {
    var others = document.querySelector('[data-others]');
    if (!others) return;
    function sync() {
      others.hidden = !box.checked;
      $$('input, select', others).forEach(function (el) { el.disabled = !box.checked; });
    }
    box.addEventListener('change', sync);
    sync();
  });

  $$('[data-persons]').forEach(function (box) {
    var rows = $('[data-person-rows]', box);
    var template = $('[data-person-template]', box);
    var next = +box.dataset.nextIndex || 0;
    var emptyText = ($('[data-combo-empty-text]', box) || {}).textContent;

    function initRow(row) {
      initClientCombo($('[data-combo]', row), box.dataset.searchUrl, emptyText);
      $('[data-person-remove]', row).addEventListener('click', function () { row.remove(); });
    }

    $$('[data-person-row]', rows).forEach(initRow);

    $('[data-person-add]', box).addEventListener('click', function () {
      var html = template.innerHTML.replace(/__i__/g, String(next++));
      var holder = document.createElement('div');
      holder.innerHTML = html.trim();
      var row = holder.firstElementChild;
      rows.appendChild(row);
      initRow(row);
      $('[data-combo-input]', row).focus();
    });
  });

  /* ---------- Approaches and kind toggles ----------------------------- */

  $$('[data-approach]').forEach(function (block) {
    var toggle = $('[data-approach-toggle]', block);
    var input = $('[data-approach-value]', block);
    if (!toggle || !input) return;
    function sync() { input.disabled = !toggle.checked; if (!toggle.checked) input.value = ''; }
    toggle.addEventListener('change', sync);
    input.disabled = !toggle.checked;
  });

  $$('[data-kind-toggle]').forEach(function (radio) {
    radio.addEventListener('change', function () {
      $$('[data-kind-only]').forEach(function (el) { el.hidden = el.dataset.kindOnly !== radio.value; });
    });
  });

  /* ---------- Report preparation ------------------------------------- */

  var numberText = function (n) { return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(n).replace(/\u00a0/g, ' '); };
  var readNumber = function (v) { var n = parseFloat(String(v || '').replace(/[\s\u00a0]/g, '').replace(',', '.')); return isNaN(n) ? 0 : n; };

  // Building type → typical construction values.
  $$('[data-preset-apply]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var select = $('[data-presets]');
      var presets = JSON.parse(select.dataset.presets || '{}');
      var values = presets[select.value];
      if (!values) return;
      Object.keys(values).forEach(function (name) {
        var input = btn.form ? btn.form.elements[name] : document.querySelector('[name="' + name + '"]');
        if (input) { input.value = values[name]; input.dispatchEvent(new Event('change')); }
      });
    });
  });

  // Building volume = area × ceiling height.
  $$('[data-volume]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var wrap = btn.parentNode;
      var height = readNumber($('[data-volume-height]', wrap).value);
      var area = readNumber(btn.dataset.area);
      if (area > 0 && height > 0) wrap.querySelector('input').value = numberText(Math.round(area * height * 100) / 100);
    });
  });

  // Weights of the approaches from the scores, and the reconciled value.
  $$('[data-scores]').forEach(function (table) {
    var form = table.closest('form');
    var reconciledOut = form && $('[data-reconciled]', form);
    var reconciled = 0;
    var update = function () {
      var sums = {}, total = 0;
      $$('[data-score]', table).forEach(function (input) {
        var v = Math.max(0, readNumber(input.value));
        sums[input.dataset.score] = (sums[input.dataset.score] || 0) + v;
        total += v;
      });
      reconciled = 0;
      $$('[data-weight]', table).forEach(function (cell) {
        var key = cell.dataset.weight;
        var w = total > 0 ? (sums[key] || 0) / total : 0;
        cell.textContent = sums[key] !== undefined ? numberText(Math.round(w * 1000) / 10) + ' %' : '—';
        var valueCell = $('[data-value="' + key + '"]', table);
        var amount = valueCell ? readNumber(valueCell.dataset.amount) : 0;
        reconciled += w * amount;
      });
      if (reconciledOut) reconciledOut.textContent = reconciled > 0 ? numberText(Math.round(reconciled)) : '—';
      // Nothing reconciled yet (no scores or no values): nothing to put in the field.
      if (use) use.disabled = !(reconciled > 0);
    };
    var use = form && $('[data-use-reconciled]', form);
    table.addEventListener('input', update);
    update();
    if (use) use.addEventListener('click', function () {
      if (reconciled > 0) form.elements.market_value.value = numberText(Math.round(reconciled / 1000) * 1000);
    });
  });

  // The step being viewed is highlighted, and remembered when the form is saved.
  var stepLinks = $$('[data-step-link]');
  if (stepLinks.length && 'IntersectionObserver' in window) {
    var current = $('[data-current-step]');
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var key = entry.target.dataset.step;
        stepLinks.forEach(function (a) { a.classList.toggle('is-current', a.dataset.stepLink === key); });
        if (current) current.value = key;
      });
    }, { rootMargin: '-40% 0px -55% 0px' });
    $$('[data-step]').forEach(function (el) { observer.observe(el); });
  }

  /* ---------- Attachments --------------------------------------------- */

  // A file field that belongs to another form (form="…") sends it as soon as a file is chosen.
  // A select (or a file field) that sends its form as soon as it is changed.
  $$('[data-submit-on-change]').forEach(function (input) {
    input.addEventListener('change', function () {
      if (input.form && (input.type !== 'file' || input.files.length)) {
        // A long reading: its label says so.
        var target = input.dataset.busyText && input.closest('label') && input.closest('label').querySelector('[data-busy-target]');
        if (target) target.textContent = input.dataset.busyText;
        input.form.submit();
      }
    });
  });

  $$('[data-upload]').forEach(function (form) {
    var input = $('[data-upload-input]', form);
    var zone = $('[data-dropzone]', form);
    input.addEventListener('change', function () { if (input.files.length) form.submit(); });
    ['dragenter', 'dragover'].forEach(function (ev) {
      zone.addEventListener(ev, function (e) { e.preventDefault(); zone.classList.add('is-over'); });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
      zone.addEventListener(ev, function (e) { e.preventDefault(); zone.classList.remove('is-over'); });
    });
    zone.addEventListener('drop', function (e) {
      if (e.dataTransfer && e.dataTransfer.files.length) {
        input.files = e.dataTransfer.files;
        form.submit();
      }
    });
  });

  /* ---------- QR codes ------------------------------------------------ */

  function renderQr() {
    if (typeof window.qrcode !== 'function') return;
    $$('[data-qr]').forEach(function (el) {
      var qr = window.qrcode(0, 'M');
      qr.addData(el.dataset.qr);
      qr.make();
      el.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
    });
  }
  if (document.readyState === 'loading') FVG.docOn('DOMContentLoaded', renderQr);
  else renderQr();
  setTimeout(renderQr, 0);

  /* ---------- Chart tooltips ------------------------------------------ */

  var tip = null;
  function showTip(target) {
    if (!tip) {
      tip = document.createElement('div');
      tip.style.cssText = 'position:fixed;z-index:60;pointer-events:none;padding:8px 10px;border-radius:8px;background:#172031;color:#fff;font-size:12px;font-weight:600;line-height:1.5;white-space:pre-line;box-shadow:0 8px 24px rgba(0,0,0,.2)';
      document.body.appendChild(tip);
    }
    tip.textContent = target.getAttribute('data-tip');
    var r = target.getBoundingClientRect();
    tip.style.display = 'block';
    var left = Math.min(window.innerWidth - tip.offsetWidth - 8, Math.max(8, r.left + r.width / 2 - tip.offsetWidth / 2));
    tip.style.left = left + 'px';
    tip.style.top = Math.max(8, r.top - tip.offsetHeight - 8) + 'px';
  }
  function hideTip() { if (tip) tip.style.display = 'none'; }
  $$('[data-tip]').forEach(function (el) {
    el.addEventListener('mouseenter', function () { showTip(el); });
    el.addEventListener('focus', function () { showTip(el); });
    el.addEventListener('mouseleave', hideTip);
    el.addEventListener('blur', hideTip);
  });

  /* ---------- Damage calculator --------------------------------------- */

  var calc = $('[data-damage-calc]');
  if (calc) {
    var body = $('[data-calc-rows]', calc);
    var tpl = $('[data-calc-template]', calc);
    var form = calc.closest('form');
    var carSelect = form ? $('[data-car-model]', form) : null;
    var nextLine = $$('[data-calc-row]', body).length + 1000;

    var wearInput = $('[data-calc-wear]', calc);
    var rateInput = $('[data-calc-rate]', calc);
    var utsInput = $('[data-calc-uts]', calc);

    function field(row, name) { return $('[data-line="' + name + '"]', row); }

    function syncRowType(row) {
      var type = field(row, 'type').value;
      var hours = field(row, 'hours');
      hours.disabled = type !== 'labor';
      if (type !== 'labor') hours.value = '';
      field(row, 'operation').disabled = type !== 'labor' && type !== 'paint';
      if (type === 'labor' && !field(row, 'unit_price').value) field(row, 'unit_price').value = fmt(parseNum(rateInput.value));
    }

    function recalc() {
      var totals = { part: 0, small_part: 0, labor: 0, paint: 0, other: 0 };
      $$('[data-calc-row]', body).forEach(function (row) {
        var type = field(row, 'type').value;
        var qty = parseNum(field(row, 'quantity').value) || 1;
        var price = parseNum(field(row, 'unit_price').value);
        var amount = type === 'labor' ? parseNum(field(row, 'hours').value) * price * qty : qty * price;
        field(row, 'amount').textContent = fmt(amount);
        totals[type] = (totals[type] || 0) + amount;
      });
      var wear = totals.part * parseNum(wearInput.value) / 100;
      var uts = parseNum(utsInput.value);
      var grand = totals.part - wear + totals.small_part + totals.labor + totals.paint + totals.other + uts;
      var set = function (key, v) { var el = $('[data-total="' + key + '"]', calc); if (el) el.textContent = fmt(v); };
      Object.keys(totals).forEach(function (k) { set(k, totals[k]); });
      set('wear', -wear);
      set('uts', uts);
      set('grand', grand);
    }

    function addLine(values) {
      var holder = document.createElement('tbody');
      holder.innerHTML = tpl.innerHTML.replace(/__i__/g, String(nextLine++)).trim();
      var row = holder.firstElementChild;
      body.appendChild(row);
      Object.keys(values || {}).forEach(function (key) {
        var el = field(row, key);
        if (!el || values[key] === undefined || values[key] === null) return;
        el.value = key === 'unit_price' ? fmt(values[key]) : values[key];
      });
      syncRowType(row);
      recalc();
      return row;
    }

    $$('[data-calc-row]', body).forEach(syncRowType);

    calc.addEventListener('input', recalc);
    calc.addEventListener('change', function (e) {
      var row = e.target.closest('[data-calc-row]');
      if (row && e.target.matches('[data-line="type"]')) syncRowType(row);
      recalc();
    });
    calc.addEventListener('click', function (e) {
      var add = e.target.closest('[data-calc-add]');
      if (add) {
        var row = addLine({ type: add.dataset.calcAdd });
        field(row, 'name').focus();
      }
      var remove = e.target.closest('[data-calc-remove]');
      if (remove) { remove.closest('[data-calc-row]').remove(); recalc(); }
    });

    // When the labour rate changes, labour lines follow it.
    rateInput.addEventListener('change', function () {
      $$('[data-calc-row]', body).forEach(function (row) {
        if (field(row, 'type').value === 'labor') field(row, 'unit_price').value = fmt(parseNum(rateInput.value));
      });
      recalc();
    });

    if (carSelect) {
      carSelect.addEventListener('change', function () {
        var opt = carSelect.selectedOptions[0];
        var name = $('[data-vehicle-name]', form);
        if (opt && opt.value && name && !name.value) name.value = opt.dataset.title;
        if (opt && +opt.dataset.rate > 0) { rateInput.value = fmt(+opt.dataset.rate); rateInput.dispatchEvent(new Event('change')); }
      });
    }

    // Search in the three catalogues at once.
    var picker = $('[data-catalog-input]', calc);
    if (picker) {
      attachSearchList({
        input: picker,
        emptyText: '—',
        fetchItems: function (q) {
          var model = carSelect && carSelect.value ? '&car_model_id=' + carSelect.value : '';
          var query = '?q=' + encodeURIComponent(q) + model;
          return Promise.all([
            getJson(calc.dataset.partsUrl + query),
            getJson(calc.dataset.smallUrl + '?q=' + encodeURIComponent(q)),
            getJson(calc.dataset.normsUrl + query)
          ]).then(function (r) { return r[0].slice(0, 8).concat(r[1].slice(0, 5), r[2].slice(0, 8)); });
        },
        render: function (i) {
          var price = i.kind === 'labor' ? '' : ' · ' + fmt(i.price);
          return '<strong>' + escapeHtml(i.name) + '</strong><small>' + escapeHtml(i.sub) + price + '</small>';
        },
        onPick: function (i) {
          if (i.kind === 'labor') {
            addLine({ type: 'labor', name: i.name, operation: i.operation, hours: i.hours, unit_price: parseNum(rateInput.value), quantity: 1 });
          } else {
            addLine({ type: i.kind, name: i.name, unit_price: i.price, quantity: 1 });
          }
          picker.value = '';
        }
      });
    }

    recalc();
  }

  /* ---------- Map: where the object is -------------------------------- */

  $$('[data-map-picker]').forEach(function (box) {
    if (!window.L) return;
    var form = box.closest('form');
    var lat = $('[data-map-lat]', form);
    var lng = $('[data-map-lng]', form);
    var hasPoint = function () { return lat.value.trim() !== '' && lng.value.trim() !== '' && !isNaN(parseFloat(lat.value)) && !isNaN(parseFloat(lng.value)); };
    var center = JSON.parse(box.dataset.center || '[41.3111, 69.2797]');
    var map = L.map($('[data-map-canvas]', box), { scrollWheelZoom: false })
      .setView(hasPoint() ? [parseFloat(lat.value), parseFloat(lng.value)] : center, hasPoint() ? 16 : 11);
    // A folded section gives the map no size: it is measured again when unfolded.
    var fold = box.closest('details');
    if (fold) fold.addEventListener('toggle', function () { if (fold.open) map.invalidateSize(); });
    map.attributionControl.setPrefix('Leaflet');
    var tiles = L.tileLayer(box.dataset.tiles, { maxZoom: 19, attribution: box.dataset.attribution }).addTo(map);
    // The same tiles in grey, where the pin stands out better.
    var names = JSON.parse(box.dataset.layers || '["Map", "Grey"]');
    var layers = {};
    layers[names[0]] = tiles;
    layers[names[1]] = L.tileLayer(box.dataset.tiles, { maxZoom: 19, attribution: box.dataset.attribution, className: 'map-tiles-grey' });
    var compact = box.hasAttribute('data-map-compact');
    // As on the valuation portal: the layers open on the left, and a search button under them.
    L.control.layers(layers, null, compact ? { position: 'topleft', collapsed: false } : { position: 'topright' }).addTo(map);
    if (compact) {
      var searchBox = $('[data-map-search-box]', box);
      var SearchButton = L.Control.extend({
        options: { position: 'topleft' },
        onAdd: function () {
          var button = L.DomUtil.create('button', 'map-search-button leaflet-bar');
          button.type = 'button';
          button.title = box.dataset.searchTitle || '';
          button.setAttribute('aria-label', button.title);
          button.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
          L.DomEvent.disableClickPropagation(button);
          L.DomEvent.on(button, 'click', function () {
            searchBox.hidden = !searchBox.hidden;
            if (!searchBox.hidden) $('[data-map-query]', searchBox).focus();
          });
          return button;
        }
      });
      new SearchButton().addTo(map);
    }
    // The map background could not be loaded: the point can still be marked, and the reason is told once.
    tiles.once('tileerror', function () {
      var note = $('[data-map-error]', box);
      if (note) note.hidden = false;
    });
    var icon = L.divIcon({ className: 'map-pin', html: '<span></span>', iconSize: [28, 40], iconAnchor: [14, 40] });
    var marker = null;

    function write(point) {
      lat.value = point.lat.toFixed(7);
      lng.value = point.lng.toFixed(7);
    }
    function place(point, zoomIn) {
      if (!marker) {
        marker = L.marker(point, { draggable: true, icon: icon }).addTo(map);
        marker.on('dragend', function () { write(marker.getLatLng()); });
      } else {
        marker.setLatLng(point);
      }
      if (zoomIn) map.setView(point, Math.max(map.getZoom(), 16));
    }

    if (hasPoint()) place([parseFloat(lat.value), parseFloat(lng.value)], false);
    map.on('click', function (e) { place(e.latlng, false); write(e.latlng); });

    // "41.311, 69.279" pasted into the latitude field fills both.
    [lat, lng].forEach(function (input) {
      input.addEventListener('change', function () {
        var pair = input.value.match(/^\s*(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)\s*$/);
        if (pair) { lat.value = pair[1]; lng.value = pair[2]; }
        if (hasPoint()) place([parseFloat(lat.value), parseFloat(lng.value)], true);
      });
    });

    // Address search: the places found are listed under the box, a click puts the pin there.
    var query = $('[data-map-query]', box);
    var results = $('[data-map-results]', box);
    var find = $('[data-map-find]', box);
    function showPlaces(places) {
      results.innerHTML = '';
      results.hidden = false;
      if (!places.length) {
        var none = document.createElement('p');
        none.className = 'muted';
        none.textContent = box.dataset.nothing;
        results.appendChild(none);
        return;
      }
      places.forEach(function (place) {
        var item = document.createElement('button');
        item.type = 'button';
        item.className = 'map-result';
        item.textContent = place.label;
        item.addEventListener('click', function () {
          placeAndWrite(L.latLng(place.lat, place.lng));
          results.hidden = true;
        });
        results.appendChild(item);
      });
    }
    function placeAndWrite(point) { place(point, true); write(point); }
    function lookFor(q) {
      return FVG.fetch(box.dataset.search + '?q=' + encodeURIComponent(q), { headers: { Accept: 'application/json' }, credentials: 'same-origin' })
        .then(function (r) {
          return r.json().catch(function () { return {}; }).then(function (body) {
            if (!r.ok) throw new Error(body.message || '');
            return Array.isArray(body) ? body : [];
          });
        });
    }
    // The first of the queries that finds something (the narrowest first).
    function searchAll(queries, found) {
      queries = queries.filter(function (q) { return q.trim().length >= 3; });
      if (!queries.length) return;
      find.disabled = true;
      var next = function (i) {
        return lookFor(queries[i]).then(function (places) {
          return places.length || i === queries.length - 1 ? places : next(i + 1);
        });
      };
      next(0)
        .then(function (places) {
          showPlaces(places);
          if (found) found(places);
        })
        .catch(function (error) {
          results.hidden = false;
          results.textContent = (error && error.message) || box.dataset.nothing;
        })
        .then(function () { find.disabled = false; });
    }
    function search() { searchAll([query.value.trim()]); }
    if (query && find && results) {
      find.addEventListener('click', search);
      query.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); search(); }
      });

      // The landmark is looked for on the map once it is written: with its district and
      // region, then with the region only, then by itself. A click on a place puts the pin.
      var landmark = $('[data-landmark-find]', form);
      if (landmark) landmark.addEventListener('change', function () {
        var text = landmark.value.trim();
        if (text.length < 3) return;
        var nameOf = function (selector) {
          var select = $(selector, form);
          return select && select.value && select.selectedIndex >= 0 ? select.options[select.selectedIndex].text.trim() : '';
        };
        var district = nameOf('[data-district-select]');
        var region = nameOf('[data-region-select]');
        var queries = [[text, district, region], [text, region], [text]].map(function (parts) {
          return parts.filter(Boolean).join(', ');
        }).filter(function (q, i, all) { return all.indexOf(q) === i; });
        query.value = queries[0];
        if (searchBox) searchBox.hidden = false;
        // The first place found is marked at once (another one can be chosen in the list on the map),
        // and the box of the landmark says so.
        var note = landmark.parentNode.querySelector('.landmark-found');
        if (!note) {
          note = document.createElement('p');
          note.className = 'field-hint landmark-found';
          (landmark.closest('.input-wrap') || landmark).after(note);
        }
        note.textContent = '';
        var known = landmark.landmarks && landmark.landmarks[text.toLowerCase()];
        if (known) {
          if (!marker) placeAndWrite(L.latLng(known.lat, known.lng));
          note.textContent = (landmark.dataset.found || '').replace(':place', known.kind ? known.name + ' (' + known.kind + ')' : known.name);
          return;
        }
        searchAll(queries, function (places) {
          if (!places.length) {
            note.textContent = landmark.dataset.notFound || '';
            return;
          }
          if (!marker) placeAndWrite(L.latLng(places[0].lat, places[0].lng));
          note.textContent = (landmark.dataset.found || '').replace(':place', places[0].label);
        });
      });
    }

    var locate = $('[data-map-locate]', form);
    if (locate) locate.addEventListener('click', function () {
      if (!navigator.geolocation) { alert(locate.dataset.error); return; }
      locate.disabled = true;
      navigator.geolocation.getCurrentPosition(function (pos) {
        locate.disabled = false;
        var point = L.latLng(pos.coords.latitude, pos.coords.longitude);
        place(point, true);
        write(point);
      }, function () {
        locate.disabled = false;
        alert(locate.dataset.error);
      }, { enableHighAccuracy: true, timeout: 15000 });
    });

    var clear = $('[data-map-clear]', form);
    if (clear) clear.addEventListener('click', function () {
      if (marker) { map.removeLayer(marker); marker = null; }
      lat.value = '';
      lng.value = '';
    });
  });

  /* ---------- Rows added and removed (buildings of the cost approach) -- */

  $$('form').forEach(function (form) {
    var table = $('[data-rows]', form);
    if (!table) return;
    var body = table.tBodies[0];
    var add = $('[data-row-add]', form);
    function renumber(row, index) {
      $$('[name]', row).forEach(function (input) { input.name = input.name.replace(/\[\d+\]/, '[' + index + ']'); });
    }
    if (add) add.addEventListener('click', function () {
      var last = body.rows[body.rows.length - 1];
      if (!last) return;
      var row = last.cloneNode(true);
      $$('input', row).forEach(function (input) { if (input.type === 'checkbox') input.checked = false; else input.value = ''; });
      renumber(row, Date.now());
      body.appendChild(row);
      $('input', row).focus();
    });
    body.addEventListener('click', function (e) {
      var button = e.target.closest('[data-row-remove]');
      if (!button) return;
      var row = button.closest('[data-row]');
      if (body.rows.length > 1) row.remove();
      else $$('input', row).forEach(function (input) { if (input.type === 'checkbox') input.checked = false; else input.value = ''; });
    });
  });

  /* ---------- Inspection act: wear of the elements and of the building - */

  $$('[data-act]').forEach(function (table) {
    var ranges = JSON.parse(table.dataset.conditions || '{}');
    var number = function (input) { var v = parseFloat(String(input.value).replace(/\s/g, '').replace(',', '.')); return isNaN(v) ? null : v; };
    var format = function (v) { return (Math.round(v * 10) / 10).toString().replace('.', ','); };

    function total() {
      var shares = 0, sum = 0, all = 0;
      $$('[data-act-row]', table).forEach(function (row) {
        var share = number($('[data-act-share]', row)) || 0;
        var wear = number($('[data-act-wear]', row));
        all += share;
        if (wear !== null && share > 0) { shares += share; sum += share * wear; }
      });
      $('[data-act-shares]', table).textContent = format(all) + ' %';
      $('[data-act-total]', table).textContent = shares > 0 ? format(sum / shares) + ' %' : '—';
    }

    $$('[data-act-row]', table).forEach(function (row) {
      var condition = $('[data-act-condition]', row);
      var wear = $('[data-act-wear]', row);
      // A condition without a wear gives the middle of its range; a wear picks its condition.
      condition.addEventListener('change', function () {
        var range = ranges[condition.value];
        if (range && number(wear) === null) wear.value = format((range[0] + range[1]) / 2);
        total();
      });
      wear.addEventListener('input', function () {
        var v = number(wear);
        if (v !== null) {
          Object.keys(ranges).some(function (name) {
            if (v <= ranges[name][1]) { condition.value = name; return true; }
            return false;
          });
        }
        total();
      });
      $('[data-act-share]', row).addEventListener('input', total);
    });
    total();
  });

  /* ---------- Folded sections and the type of value ------------------- */

  // The folds of an object page (main data, documents, approaches, reconciliation) are open one at a time,
  // as on the valuation portal: opening one closes the one that was open.
  function openAlone(details) {
    for (var el = details; el; el = el.parentElement) {
      if (el.tagName !== 'DETAILS') continue;
      if (el.classList.contains('portal-fold')) {
        $$('details.portal-fold[open]').forEach(function (other) {
          if (other !== el && !other.contains(el) && !el.contains(other)) other.open = false;
        });
      }
      el.open = true;
    }
  }
  $$('details.portal-fold > summary').forEach(function (summary) {
    summary.addEventListener('click', function (e) {
      var fold = summary.parentElement;
      if (fold.open) return; // being closed
      e.preventDefault();
      // The documents of an object not saved yet: the object is saved first, the page comes back with them open.
      var saveFirst = fold.hasAttribute('data-save-first') && $('[data-save-first-button]', fold);
      if (saveFirst && saveFirst.form) { saveFirst.form.requestSubmit(saveFirst); return; }
      // Closing a long fold above this one would leave the page scrolled far below:
      // the clicked heading stays where it was on the screen.
      var before = summary.getBoundingClientRect().top;
      openAlone(fold);
      var shift = summary.getBoundingClientRect().top - before;
      if (shift) window.scrollBy(0, shift);
    });
  });
  // A required field left empty in a closed fold: its fold opens, so the browser can point at it.
  FVG.docOn('invalid', function (e) {
    var closed = e.target.closest && e.target.closest('details:not([open])');
    if (closed) openAlone(closed);
  }, true);

  // A link to a part of a folded section (#survey, #approach-cost) unfolds it.
  function unfold() {
    var id = decodeURIComponent(FVG.fragment());
    var target = id && document.getElementById(id);
    if (!target) return;
    openAlone(target.tagName === 'DETAILS' ? target : target.parentElement && target.parentElement.closest('details'));
    target.scrollIntoView();
  }
  FVG.winOn('hashchange', unfold);
  if (FVG.fragment()) unfold();

  // E-IMZO on this computer: the warning turns into "connected".
  $$('[data-eimzo-status]').forEach(function (box) { if (FVG.EImzo) FVG.EImzo.status(box); });

  // "Detached building": it has a number of storeys, but no storey of its own.
  $$('[data-detached]').forEach(function (box) {
    var floor = $('[data-floor-field]', box.form || document);
    if (!floor) return;
    var sync = function () {
      floor.hidden = box.checked;
      $$('select, input', floor).forEach(function (el) { el.disabled = box.checked; });
    };
    box.addEventListener('change', sync);
    sync();
  });

  // "Other than the market value": the type is chosen from the list.
  $$('[data-value-kind]').forEach(function (box) {
    var other = $('[data-value-other]', box);
    $$('input[name="value_kind"]', box).forEach(function (radio) {
      radio.addEventListener('change', function () {
        var on = radio.value === 'other' && radio.checked;
        other.hidden = !on;
        other.disabled = !on;
        if (on) other.focus();
      });
    });
  });

  /* ---------- Real estate page of the classic look --------------------- */

  // The document boxes of the portal: the chosen files are named in the box and saved with the page; files can be dropped on it.
  $$('[data-portal-drop]').forEach(function (zone) {
    var input = $('[data-portal-drop-input]', zone);
    var text = $('[data-portal-drop-text]', zone);
    var empty = text.textContent;
    function sync() {
      var names = Array.prototype.map.call(input.files, function (file) { return file.name; });
      text.textContent = names.length ? names.join(', ') : empty;
      zone.classList.toggle('has-files', names.length > 0);
    }
    input.addEventListener('change', sync);
    ['dragenter', 'dragover'].forEach(function (ev) {
      zone.addEventListener(ev, function (e) { e.preventDefault(); zone.classList.add('is-over'); });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
      zone.addEventListener(ev, function (e) { e.preventDefault(); zone.classList.remove('is-over'); });
    });
    zone.addEventListener('drop', function (e) {
      if (e.dataTransfer && e.dataTransfer.files.length) {
        input.files = e.dataTransfer.files;
        sync();
      }
    });
  });

  // "Ulashish": the link of the report's public page, shared or copied.
  $$('[data-share]').forEach(function (link) {
    link.addEventListener('click', function (e) {
      if (navigator.share) {
        e.preventDefault();
        navigator.share({ url: link.href }).catch(function () {});
      } else if (navigator.clipboard) {
        e.preventDefault();
        navigator.clipboard.writeText(link.href);
      }
    });
  });

  // A generated key is selected at once, ready to copy.
  $$('[data-select-all]').forEach(function (box) {
    box.addEventListener('focus', function () { box.select(); });
  });

  // The contract sum with VAT, while it is typed.
  $$('[data-vat]').forEach(function (box) {
    var sum = $('[data-contract-sum]', box);
    var out = $('[data-contract-vat]', box);
    var rate = parseFloat(box.dataset.vat) || 0;
    if (!sum || !out) return;
    sum.addEventListener('input', function () { out.textContent = numberText(Math.round(readNumber(sum.value) * (1 + rate / 100))); });
  });

  // The price index of the comparative approach is typed while its box is ticked.
  $$('[data-index]').forEach(function (box) {
    var toggle = $('[data-index-toggle]', box);
    var value = $('[data-index-value]', box);
    var input = $('input', value);
    toggle.addEventListener('change', function () {
      value.hidden = !toggle.checked;
      input.disabled = !toggle.checked;
      if (toggle.checked) input.focus();
    });
  });

  // A required field in a folded section: the section opens so the browser can show what is missing.
  FVG.docOn('invalid', function (e) {
    for (var el = e.target.parentElement; el; el = el.parentElement) {
      if (el.tagName === 'DETAILS') el.open = true;
    }
  }, true);

  // Passport boxes: letters become capitals while they are typed.
  $$('[data-upper]').forEach(function (input) {
    input.addEventListener('input', function () {
      var at = input.selectionStart;
      input.value = input.value.toUpperCase();
      if (at !== null) input.setSelectionRange(at, at);
    });
  });

  // The passport series takes only letters; when both are typed the number box comes next.
  $$('[data-letters]').forEach(function (input) {
    input.addEventListener('input', function (e) {
      input.value = input.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2);
      var next = input.dataset.next && input.form ? input.form.elements[input.dataset.next] : null;
      if (next && input.value.length === 2 && (e.inputType || '').indexOf('delete') !== 0) next.focus();
    });
  });

  // Boxes of digits only (the passport number).
  $$('[data-digits]').forEach(function (input) {
    input.addEventListener('input', function () {
      var digits = input.value.replace(/\D/g, '');
      if (digits !== input.value) input.value = digits;
    });
  });

  // The passport in one box, "AA 1234567": two letters (made capitals), a space, then only the seven digits.
  $$('[data-passport]').forEach(function (input) {
    input.addEventListener('input', function (e) {
      var deleting = (e.inputType || '').indexOf('delete') === 0;
      var text = input.value.toUpperCase();
      var letters = '';
      var digits = '';
      for (var i = 0; i < text.length; i++) {
        var c = text.charAt(i);
        if (letters.length < 2) {
          if (c >= 'A' && c <= 'Z') letters += c;
        } else if (c >= '0' && c <= '9' && digits.length < 7) {
          digits += c;
        }
      }
      // The space comes by itself after the letters (and goes with the last digit when deleting).
      input.value = letters.length === 2 && (digits || !deleting) ? letters + ' ' + digits : letters;
    });
  });

  // Cadastral numbers: only the digits are typed, the colons and the slash come by themselves.
  // The kind is told by the number of digits:
  //   14  a land plot           AA:VV:SS:DD:EE:FFFF
  //   18  a building, a house   AA:VV:SS:DD:EE:FFFF:GGGG
  //   19  a newer land plot     AA:VV:SS:DD:EE:FFFFF/ZZZZ
  //   21  a flat, a premises    AA:VV:SS:DD:EE:FFFF:GGGG:HHH   (10:04:02:01:03:0045:0001:012)
  // A slash typed by hand after four or five digits of the sixth part is kept too.
  $$('[data-cadastral]').forEach(function (input) {
    var GROUPS = [2, 2, 2, 2, 2, 4, 4, 3];
    var MAX = GROUPS.reduce(function (a, b) { return a + b; }, 0);
    var HEAD = 10; // the digits of the first five parts
    var PLOT = 19; // the digits of a newer land plot
    var colons = function (digits, open) {
      var out = '';
      var at = 0;
      for (var g = 0; g < GROUPS.length && at < digits.length; g++) {
        out += (g ? ':' : '') + digits.substr(at, GROUPS[g]);
        at += GROUPS[g];
      }
      // A finished part is followed by its colon at once, while typing.
      var ends = 0;
      for (var k = 0; k < GROUPS.length - 1; k++) {
        ends += GROUPS[k];
        if (open && digits.length === ends) return out + ':';
      }
      return out;
    };
    // AA:VV:SS:DD:EE:FFFFF/ZZZZ: the sixth part, the slash, four digits.
    var plot = function (before, after) {
      return colons(before.slice(0, HEAD), false) + ':' + before.slice(HEAD) + '/' + after.slice(0, 4);
    };
    var byHand = false; // the slash was typed by hand
    var prev = input.value;
    input.addEventListener('input', function (e) {
      var deleting = (e.inputType || '').indexOf('delete') === 0;
      var raw = input.value;
      var slash = raw.indexOf('/');
      if (e.data === '/') byHand = true;
      if (slash < 0) byHand = false;
      var before = (slash < 0 ? raw : raw.slice(0, slash)).replace(/\D/g, '');
      var after = slash < 0 ? '' : raw.slice(slash + 1).replace(/\D/g, '');
      if (byHand && before.length >= HEAD + 4 && before.length <= HEAD + 5) {
        input.value = plot(before, after);
      } else {
        byHand = false;
        var digits = (before + after).slice(0, MAX);
        var slashGone = prev.indexOf('/') >= 0 && slash < 0;
        // A colon was deleted: the digit before it goes (a slash deleted goes by itself).
        if (deleting && !slashGone && digits === prev.replace(/\D/g, '')) digits = digits.slice(0, -1);
        input.value = digits.length === PLOT && !(deleting && slashGone)
          ? plot(digits.slice(0, HEAD + 5), digits.slice(HEAD + 5))
          : colons(digits, !deleting);
      }
      prev = input.value;
    });
    input.addEventListener('blur', function () {
      input.value = input.value.replace(/[:/]+$/, '');
      prev = input.value;
    });
  });

  // Phone numbers: +998 stands at the start, the rest is typed as (90) 123 4567.
  $$('input[type="tel"]').forEach(function (input) {
    var PREFIX = '+998 ';
    var format = function (rest) {
      if (!rest) return PREFIX;
      var out = '+998 (' + rest.slice(0, 2);
      if (rest.length >= 2) out += ')';
      if (rest.length > 2) out += ' ' + rest.slice(2, 5);
      if (rest.length > 5) out += ' ' + rest.slice(5, 9);
      return out;
    };
    var restOf = function (value) {
      var digits = value.replace(/\D/g, '');
      return value.indexOf('+998') === 0 || (digits.length > 9 && digits.indexOf('998') === 0) ? digits.slice(3) : digits;
    };
    var prev = input.value;
    input.addEventListener('focus', function () {
      if (input.value.trim() === '') input.value = PREFIX;
      prev = input.value;
      window.setTimeout(function () { input.setSelectionRange(input.value.length, input.value.length); }, 0);
    });
    input.addEventListener('input', function (e) {
      var deleting = (e.inputType || '').indexOf('delete') === 0;
      var before = restOf(prev);
      // The +998 itself is not deleted (all of it selected and deleted: the box starts again from +998).
      var rest = deleting && input.value.indexOf('+998') !== 0
        ? (/\d/.test(input.value) ? before : '')
        : restOf(input.value);
      // A bracket or a space was deleted: the digit before it goes.
      if (deleting && rest === before) rest = rest.slice(0, -1);
      // 998 typed again out of habit: it is already there.
      if (rest.length > 9 && rest.indexOf('998') === 0) rest = rest.slice(3);
      input.value = format(rest.slice(0, 9));
      prev = input.value;
    });
    input.addEventListener('blur', function () {
      if (input.value.replace(/\D/g, '') === '998') input.value = '';
      prev = input.value;
    });
  });

  // A red reminder under a required field while it is empty, as on the valuation portal.
  $$('[data-empty-alert]').forEach(function (input) {
    var note = document.createElement('p');
    note.className = 'field-alert';
    note.textContent = input.dataset.emptyAlert;
    (input.closest('.input-wrap') || input).after(note);
    // A phone box holding only its +998 counts as empty.
    function sync() { note.hidden = input.value.trim() !== '' && !(input.type === 'tel' && input.value.replace(/\D/g, '') === '998'); }
    input.addEventListener('input', sync);
    sync();
  });

  // A button that shows a note next to it.
  $$('[data-reveal]').forEach(function (button) {
    button.addEventListener('click', function () {
      var note = document.getElementById(button.dataset.reveal);
      if (note) note.hidden = !note.hidden;
    });
  });

  // The folding sections stay as the person left them (in this browser only); not the folds open one at a time.
  $$('details[data-remember][id]:not(.portal-fold)').forEach(function (section) {
    var key = 'fv-open:' + FVG.request.path + '#' + section.id;
    try {
      var saved = localStorage.getItem(key);
      if (saved !== null && !section.open) section.open = saved === '1';
    } catch (e) { /* storage unavailable */ }
    section.addEventListener('toggle', function () {
      try { localStorage.setItem(key, section.open ? '1' : '0'); } catch (e) { /* storage unavailable */ }
    });
  });

  /* ---------- Areas of real estate taken from the total area ----------- */

  $$('[data-area-copy]').forEach(function (box) {
    var form = box.closest('form');
    var total = $('[name="total_area"]', form);
    var others = ['useful_area', 'land_area', 'built_up_area'].map(function (name) { return $('[name="' + name + '"]', form); }).filter(Boolean);
    if (!total || !others.length) return;
    function sync() {
      others.forEach(function (input) {
        if (box.checked) input.value = total.value;
        input.readOnly = box.checked;
      });
    }
    box.addEventListener('change', sync);
    total.addEventListener('input', sync);
    // Already the same everywhere: the box starts ticked.
    if (total.value.trim() !== '' && others.every(function (input) { return input.value === total.value; })) {
      box.checked = true;
      sync();
    }
  });

  // PDF buttons: the file is made on the server in a few seconds; a second click would start another.
  $$('[data-pdf]').forEach(function (button) {
    button.addEventListener('click', function () {
      button.classList.add('is-busy');
      window.setTimeout(function () { button.classList.remove('is-busy'); }, 8000);
    });
  });
  // Where a passport, PINFL, TIN, cadastral number, VIN or car number was valued before
  // in another organisation: who and when, under the field, while it is typed.
  (function () {
    var meta = document.querySelector('meta[name="history-url"]');
    if (!meta) return;
    $$('[data-history]').forEach(function (input) {
      var note = document.createElement('div');
      note.className = 'history-note';
      note.hidden = true;
      note.setAttribute('aria-live', 'polite');
      (input.closest('.field') || input.parentNode).appendChild(note);
      var series = input.dataset.historySeries && input.form ? input.form.elements[input.dataset.historySeries] : null;
      var asked = '';
      var look = function () {
        var value = ((series ? series.value : '') + input.value).trim();
        if (value === asked) return;
        asked = value;
        if (value.replace(/[^0-9A-Za-z]/g, '').length < 6) {
          note.hidden = true;
          return;
        }
        FVG.fetch(meta.content + '?field=' + encodeURIComponent(input.dataset.history) + '&value=' + encodeURIComponent(value), { headers: { Accept: 'application/json' }, credentials: 'same-origin' })
          .then(function (r) { return r.ok ? r.json() : { items: [] }; })
          .then(function (data) {
            if (value !== asked) return;
            note.textContent = '';
            note.hidden = !data.items.length;
            if (!data.items.length) return;
            var title = document.createElement('strong');
            title.textContent = meta.dataset.title;
            var list = document.createElement('ul');
            data.items.forEach(function (item) {
              var li = document.createElement('li');
              li.textContent = '«' + item.organization + '» — ' + item.date + ', ' + item.kind;
              list.appendChild(li);
            });
            note.appendChild(title);
            note.appendChild(list);
          })
          .catch(function () {});
      };
      input.addEventListener('input', debounce(look, 500));
      input.addEventListener('change', look);
      if (series) series.addEventListener('change', look);
      if (input.value) look();
    });
  })();
  // "Akt": the window of the valuation portal over the list or the object page. Without the
  // window (an error, or a new tab) the same link opens the act as a page.
  function initAct(root, dialog) {
    if (FVG.fillFiles) FVG.fillFiles(root);
    $$('[data-act-close]', root).forEach(function (button) {
      button.addEventListener('click', function () { dialog.close(); });
    });
    var slides = $$('[data-act-slide]', root);
    var dots = $$('[data-act-dot]', root);
    var current = 0;
    var show = function (n) {
      if (!slides.length) return;
      current = (n + slides.length) % slides.length;
      slides.forEach(function (slide, k) { slide.hidden = k !== current; });
      dots.forEach(function (dot, k) { dot.classList.toggle('is-active', k === current); });
      var rotate = $('.act-rotate', root);
      if (rotate) rotate.hidden = !slides[current].dataset.rotateUrl;
    };
    var prev = $('[data-act-prev]', root);
    var next = $('[data-act-next]', root);
    if (prev) prev.addEventListener('click', function () { show(current - 1); });
    if (next) next.addEventListener('click', function () { show(current + 1); });
    dots.forEach(function (dot) {
      dot.addEventListener('click', function () { show(parseInt(dot.dataset.actDot, 10)); });
    });
    // A picture taken sideways is turned and kept so.
    $$('[data-act-rotate]', root).forEach(function (button) {
      button.addEventListener('click', function () {
        var slide = slides[current];
        if (!slide || !slide.dataset.rotateUrl) return;
        var body = new FormData();
        body.append('_token', (document.querySelector('meta[name="csrf-token"]') || {}).content || '');
        body.append('direction', button.dataset.actRotate);
        button.disabled = true;
        FVG.fetch(slide.dataset.rotateUrl, { method: 'POST', body: body, credentials: 'same-origin', headers: { 'X-Requested-With': 'XMLHttpRequest' } })
          .then(function (r) {
            if (!r.ok) return;
            var image = $('[data-act-image]', slide);
            // A picture kept in the browser (IndexedDB) is read again; the original asks the server anew.
            if (image.dataset.attachment && FVG.fillFiles) { FVG.fillFiles(slide); return; }
            image.src = image.src.split('?')[0] + '?v=' + Date.now();
          })
          .catch(function () {})
          .then(function () { button.disabled = false; });
      });
    });
    show(0);
  }

  FVG.docOn('click', function (e) {
    var link = e.target.closest('[data-act-open]');
    if (!link || e.ctrlKey || e.metaKey || e.shiftKey || typeof HTMLDialogElement === 'undefined') return;
    e.preventDefault();
    var dialog = document.getElementById('act-dialog');
    if (!dialog) {
      dialog = document.createElement('dialog');
      dialog.id = 'act-dialog';
      dialog.className = 'act-dialog';
      // A click on the dark background closes it, as does Esc.
      dialog.addEventListener('click', function (event) { if (event.target === dialog) dialog.close(); });
      document.body.appendChild(dialog);
    }
    dialog.innerHTML = '<p class="act-loading">' + (link.dataset.loading || '…') + '</p>';
    if (!dialog.open) dialog.showModal();
    FVG.fetch(link.href, { headers: { 'X-Requested-With': 'XMLHttpRequest', Accept: 'text/html' }, credentials: 'same-origin' })
      .then(function (r) {
        if (!r.ok) throw new Error(String(r.status));
        return r.text();
      })
      .then(function (html) {
        dialog.innerHTML = html;
        initAct(dialog, dialog);
      })
      .catch(function () { FVG.go(link.getAttribute('href')); });
  });

  // The act opened as a page: its pictures and buttons work as in the window.
  $$('.act-page [data-act-window]').forEach(function (form) { initAct(form, { close: function () {} }); });

  // Puts one answer into the listed boxes that are still empty ("None" in the questionnaire).
  // (Delegated: the button may come in a window loaded later.)
  FVG.docOn('click', function (e) {
    var button = e.target.closest('[data-fill-empty]');
    if (!button) return;
    var form = button.closest('form') || document;
    var value = button.getAttribute('data-fill-value');
    JSON.parse(button.getAttribute('data-fill-empty')).forEach(function (name) {
      var input = form.querySelector('[name="' + name + '"]');
      if (input && !input.value.trim()) {
        input.value = value;
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
    });
  });
};
