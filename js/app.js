/*
 * Ilova: marshrutlash (hash), yon menyu, yuqori panel, kirish sahifasi.
 * Manzillar: #/ (bosh sahifa), #/clients?type=individual, #/real-estates/new?kind=residential,
 * #/vehicles/5, #/vehicles/5/edit, #/vehicles/5/print, #/tools, #/settings ...
 */
(function () {
    'use strict';

    var FV = window.FV;
    var esc = FV.esc, e = FV.e, icon = FV.icon;
    var app = document.getElementById('app');
    var openGroups = {};
    var lastPath = null;

    /* ---------------- Marshrut ---------------- */

    FV.qs = function (obj) {
        var parts = Object.keys(obj || {}).filter(function (k) { return obj[k] !== '' && obj[k] !== null && obj[k] !== undefined; })
            .map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(obj[k]); });
        return parts.length ? '?' + parts.join('&') : '';
    };

    function parseHash() {
        var h = location.hash.replace(/^#/, '') || '/';
        var qi = h.indexOf('?');
        var path = qi === -1 ? h : h.slice(0, qi);
        var query = {};
        if (qi !== -1) {
            h.slice(qi + 1).split('&').forEach(function (p) {
                if (!p) return;
                var kv = p.split('=');
                query[decodeURIComponent(kv[0])] = decodeURIComponent((kv[1] || '').replace(/\+/g, ' '));
            });
        }
        return { path: path, parts: path.split('/').filter(Boolean), query: query };
    }

    FV.go = function (hash) {
        if (location.hash === hash || (hash === '#/' && !location.hash)) FV.render();
        else location.hash = hash;
    };

    function resolve(r) {
        var p = r.parts;
        if (!p.length) return FV.pages.dashboard();
        var simple = { tools: FV.pages.tools, regions: FV.pages.regions, activity: FV.pages.activity, system: FV.pages.system, settings: FV.pages.settings, profile: FV.pages.profile };
        if (simple[p[0]] && p.length === 1) return simple[p[0]](r.query);
        var mod = FV.modules[p[0]];
        if (!mod) return FV.pages.notFound();
        if (p.length === 1) return FV.pages.list(mod, r.query);
        if (p[1] === 'new') return FV.pages.form(mod, null, r.query);
        var id = Number(p[1]);
        if (!id) return FV.pages.notFound();
        if (p[2] === 'edit') return FV.pages.form(mod, id, r.query);
        if (p[2] === 'print') return FV.pages.print(mod, id);
        if (mod.catalog || mod.key === 'users' || mod.key === 'organizations') return FV.pages.form(mod, id, r.query);
        return FV.pages.show(mod, id);
    }

    /* ---------------- Menyu (fair-value: App\Support\AdminMenu) ---------------- */

    function menu() {
        var items = [
            { key: 'dashboard', label: 'Bosh sahifa', icon: 'layout-dashboard', url: '#/' },
            { key: 'clients', label: 'Mijozlar', icon: 'puzzle', children: [
                { key: 'clients.individual', mini: 'P', label: 'Jismoniy shaxslar', url: '#/clients?type=individual' },
                { key: 'clients.legal', mini: 'L', label: 'Yuridik shaxslar', url: '#/clients?type=legal' }
            ] },
            { key: 'realestate', label: 'Yangi ko‘chmas mulk', icon: 'house', children: [
                { key: 'realestate.nonresidential', mini: 'N', label: 'Noturar joy', url: '#/real-estates?kind=nonresidential' },
                { key: 'realestate.residential', mini: 'T', label: 'Turar joy', url: '#/real-estates?kind=residential' }
            ] },
            { key: 'assets', label: 'Mol-mulklar', icon: 'boxes', children: [{ key: 'assets', mini: 'A', label: 'Mol-mulklar', url: '#/assets' }] },
            { key: 'vehicles', label: 'Avtotransport', icon: 'car', children: [{ key: 'vehicles', mini: 'A', label: 'Avtotransport', url: '#/vehicles' }] },
            { key: 'damage', label: 'Yetkazilgan zarar', icon: 'wrench', children: [
                { key: 'damage.cases', label: 'Avtolar ro‘yxati', url: '#/damage-cases' },
                { key: 'damage.parts', label: 'Avto ehtiyot qismlar', url: '#/spare-parts' },
                { key: 'damage.small', label: 'Kichik ehtiyot qismlar', url: '#/small-parts' },
                { key: 'damage.norms', label: 'Ta’mir muddati normalari', url: '#/repair-norms' },
                { key: 'damage.models', label: 'Avtomobil modellari', url: '#/car-models' }
            ] },
            { key: 'other', label: 'Boshqa mol-mulk', icon: 'monitor', children: [
                { key: 'other.list', label: 'Boshqa mol-mulklar ro‘yxati', url: '#/other-assets' },
                { key: 'other.tools', label: 'Baholash plyus', url: '#/tools' }
            ] }
        ];
        if (FV.auth.isAdmin()) {
            items.push({ section: 'Boshqaruv' });
            items.push({ key: 'users', label: 'Foydalanuvchilar', icon: 'user-cog', url: '#/users' });
            items.push({ key: 'organizations', label: 'Tashkilotlar', icon: 'building-2', url: '#/organizations' });
            items.push({ key: 'regions', label: 'Viloyat va tumanlar', icon: 'map-pin', url: '#/regions' });
            items.push({ key: 'activity', label: 'Audit jurnali', icon: 'history', url: '#/activity' });
            items.push({ key: 'system', label: 'Tizim holati', icon: 'activity', url: '#/system' });
            items.push({ key: 'settings', label: 'Sozlamalar', icon: 'settings', url: '#/settings' });
        }
        return items;
    }

    function isActive(key, nav) { return !!nav && (nav === key || nav.indexOf(key + '.') === 0); }

    function sidebar(nav) {
        var s = FV.db.settings();
        return '<aside class="sidebar" id="sidebar" aria-label="' + e('Asosiy menyu') + '">' +
            '<a class="sidebar-brand" href="#/">' + FV.logo(38) + '<span><strong>' + esc(s.name) + '</strong><small>' + e('Baholash tizimi') + '</small></span></a>' +
            '<nav class="nav">' + menu().map(function (it) {
                if (it.section) return '<p class="nav-section">' + e(it.section) + '</p>';
                if (it.children) {
                    var open = openGroups[it.key] !== undefined ? openGroups[it.key] : isActive(it.key, nav);
                    return '<div class="nav-group' + (open ? ' open' : '') + '"><button type="button" class="nav-link' + (isActive(it.key, nav) ? ' is-active' : '') + '" data-group="' + it.key + '" aria-expanded="' + open + '">' +
                        icon(it.icon, 18) + '<span>' + e(it.label) + '</span>' + icon('chevron-down', 16, 'caret') + '</button><ul class="nav-sub">' +
                        it.children.map(function (c) {
                            return '<li><a class="nav-sublink' + (nav === c.key ? ' is-active' : '') + '" href="' + c.url + '"' + (nav === c.key ? ' aria-current="page"' : '') + '><span class="nav-mini" aria-hidden="true">' + e(c.mini || '') + '</span><span>' + e(c.label) + '</span></a></li>';
                        }).join('') + '</ul></div>';
                }
                return '<a class="nav-link' + (isActive(it.key, nav) ? ' is-active' : '') + '" href="' + it.url + '"' + (nav === it.key ? ' aria-current="page"' : '') + '>' + icon(it.icon, 18) + '<span>' + e(it.label) + '</span></a>';
            }).join('') + '</nav>' +
            '<div class="sidebar-foot">© ' + new Date().getFullYear() + ' ' + esc(s.legal_name) + '</div></aside><div class="sidebar-backdrop" data-close-nav></div>';
    }

    function topbar(page) {
        var u = FV.auth.user();
        var rates = FV.db.data.rates;
        var usd = (rates.list || []).find(function (r) { return r.code === 'USD'; });
        return '<header class="topbar">' +
            '<button class="tool-btn menu-toggle" type="button" data-toggle-nav aria-controls="sidebar" aria-label="' + e('Menyu') + '">' + icon('menu', 22) + '</button>' +
            '<div class="page-heading"><span class="page-icon">' + icon(page.icon || 'layout-dashboard', 20) + '</span><div><h1>' + FV.esc(page.rawTitle ? page.title : FV.t(page.title)) + '</h1></div></div>' +
            '<div class="topbar-tools">' +
            (usd ? '<details class="dropdown rate-dd"><summary class="tool-btn" title="' + e('Markaziy bank kursi') + ' · ' + FV.date(rates.date) + '"><span class="hide-sm">1 USD =</span> <strong>' + FV.num(usd.rate, 2) + '</strong> <span class="hide-sm">' + e('so‘m') + '</span>' + icon('chevron-down', 14) + '</summary>' +
                '<div class="dropdown-menu"><p class="dropdown-title">' + e('Markaziy bank kurslari') + ' · ' + FV.date(rates.date) + '</p>' +
                rates.list.map(function (r) {
                    return '<div class="rate-row"><span class="rate-code">' + r.nominal + ' ' + esc(r.code) + '</span><span class="rate-value">' + FV.num(r.rate, 2) + '</span><span class="rate-diff ' + (r.diff > 0 ? 'up' : r.diff < 0 ? 'down' : '') + '">' + (r.diff ? icon(r.diff > 0 ? 'trending-up' : 'trending-down', 13) + FV.num(Math.abs(r.diff), 2) : '') + '</span></div>';
                }).join('') + '</div></details>' : '') +
            '<details class="dropdown"><summary class="tool-btn" aria-label="' + e('Til') + '">' + icon('globe', 18) + ' <span class="hide-sm">' + esc(FV.LANGS[FV.lang].label) + '</span>' + icon('chevron-down', 14) + '</summary><div class="dropdown-menu">' +
            Object.keys(FV.LANGS).map(function (l) { return '<button type="button" class="dropdown-item' + (l === FV.lang ? ' is-active' : '') + '" data-lang="' + l + '">' + esc(FV.LANGS[l].label) + '</button>'; }).join('') + '</div></details>' +
            '<details class="dropdown"><summary class="tool-btn" style="height:auto;padding:4px 8px"><span class="avatar">' + esc(FV.initials(u.name)) + '</span><span class="user-meta hide-sm"><strong>' + esc(u.name) + '</strong><span class="role-chip">' + e(FV.label(FV.ROLES, u.role)) + '</span></span>' + icon('chevron-down', 14) + '</summary>' +
            '<div class="dropdown-menu"><p class="dropdown-title">' + esc(u.email) + '</p><a class="dropdown-item" href="#/profile">' + icon('user', 16) + ' ' + e('Mening profilim') + '</a>' +
            (FV.auth.isAdmin() ? '<a class="dropdown-item" href="#/system">' + icon('database', 16) + ' ' + e('Zaxira nusxa') + '</a>' : '') +
            '<hr><button type="button" class="dropdown-item" data-logout>' + icon('log-out', 16) + ' ' + e('Chiqish') + '</button></div></details>' +
            '</div></header>';
    }

    function notes() {
        var u = FV.auth.user();
        if (!u || !u.access_until || u.role === 'admin') return '';
        var days = Math.ceil((new Date(u.access_until + 'T23:59:59') - new Date()) / 864e5);
        if (days < 0) return '<div class="note warn" role="alert">' + icon('lock', 18) + '<span>' + e('Kirish muddatingiz tugagan: tizim faqat ko‘rish uchun ochiq. Administratorga murojaat qiling.') + '</span></div>';
        if (days <= 7) return '<div class="note warn" role="status">' + icon('clock', 18) + '<span>' + e('Kirish muddatingiz') + ' ' + days + ' ' + e('kundan keyin tugaydi') + ' (' + FV.date(u.access_until) + ').</span></div>';
        return '';
    }

    /* ---------------- Kirish sahifasi ---------------- */

    function loginPage() {
        var s = FV.db.settings();
        var locked = FV.auth.locked();
        var point = function (ic, text) { return '<div class="auth-point"><i>' + icon(ic, 18) + '</i>' + e(text) + '</div>'; };
        var adminDefault = FV.db.all('users').some(function (u) { return u.email === 'admin' && u.password === FV.hashPassword('admin12345'); });
        return '<div class="auth"><section class="auth-side"><div class="auth-brand">' + FV.logo(42) + ' ' + esc(s.name) + '</div>' +
            '<div><h2>' + e('Baholash tizimi') + '</h2><p class="lead">' + e('Mijozlar, obyektlar, hisobotlar va zarar hisob-kitoblari bir joyda.') + '</p>' +
            '<div class="auth-points">' + point('house', 'Ko‘chmas mulk, avtotransport, uskuna va biznes') + point('calculator', 'Narxlar va ta’mir normalari bo‘yicha zarar hisobi') + point('shield-check', 'Faqat administrator bergan login bilan kirish') + '</div></div>' +
            '<p class="auth-copy">© ' + new Date().getFullYear() + ' ' + esc(s.legal_name) + '</p></section>' +
            '<main class="auth-main"><div class="auth-card"><form id="login" class="auth-form" novalidate>' +
            '<div><h1>' + e('Tizimga kirish') + '</h1><p class="sub">' + e('Administrator bergan login va parolni kiriting.') + '</p></div>' +
            (adminDefault ? '<div class="auth-demo"><span><strong>' + e('Namuna uchun') + ':</strong> <code>admin</code> / <code>admin12345</code></span><button type="button" class="btn btn-sm" data-fill>' + e('To‘ldirish') + '</button></div>' : '') +
            '<div class="field"><label for="l-user">' + e('Login') + '</label><input class="inp" id="l-user" name="login" autocomplete="username" autocapitalize="off" spellcheck="false"' + (locked ? ' disabled' : '') + '></div>' +
            '<div class="field"><label for="l-pass">' + e('Parol') + '</label><input class="inp" id="l-pass" name="password" type="password" autocomplete="current-password"' + (locked ? ' disabled' : '') + '></div>' +
            '<label class="chk"><input type="checkbox" name="remember" checked> ' + e('Meni eslab qol') + '</label>' +
            '<p class="auth-err" role="alert">' + (locked ? e('Ko‘p marta noto‘g‘ri kiritildi. 1 daqiqadan keyin qayta urinib ko‘ring.') : '') + '</p>' +
            '<button class="btn btn-primary btn-block"' + (locked ? ' disabled' : '') + '>' + e('Kirish') + ' ' + icon('arrow-right', 16) + '</button></form>' +
            '<div class="auth-foot"><span>' + e('Ro‘yxatdan o‘tish yo‘q') + '</span><nav class="lang-switch" aria-label="Til">' +
            Object.keys(FV.LANGS).map(function (l) { return '<button type="button" data-lang="' + l + '" class="' + (l === FV.lang ? 'on' : '') + '">' + esc(FV.LANGS[l].short) + '</button>'; }).join('') +
            '</nav></div></div></main></div>';
    }

    function mountLogin() {
        var form = document.getElementById('login');
        var fill = FV.$('[data-fill]', app);
        if (fill) fill.addEventListener('click', function () { form.login.value = 'admin'; form.password.value = 'admin12345'; form.password.focus(); });
        form.addEventListener('submit', function (ev) {
            ev.preventDefault();
            var res = FV.auth.login(form.login.value, form.password.value, form.remember.checked);
            if (!res.ok) {
                FV.$('.auth-err', form).textContent = FV.t(res.error);
                if (FV.auth.locked()) render();
                return;
            }
            var back = sessionStorage.getItem('fairvalue-back');
            sessionStorage.removeItem('fairvalue-back');
            location.hash = back && back !== '#/login' ? back : '#/';
            render();
        });
        if (!FV.auth.locked()) form.login.focus();
    }

    /* ---------------- Chizish ---------------- */

    function render() {
        var r = parseHash();
        document.body.classList.toggle('accent-orange', FV.db.settings().accent === 'orange');
        var user = FV.auth.user();
        if (!user) {
            if (r.path !== '/login') {
                try { sessionStorage.setItem('fairvalue-back', location.hash || '#/'); } catch (err) { /* */ }
                history.replaceState(null, '', '#/login');
            }
            document.title = FV.t('Tizimga kirish') + ' — ' + FV.db.settings().name;
            app.innerHTML = loginPage();
            mountLogin();
            lastPath = '/login';
            return;
        }
        if (r.path === '/login') { history.replaceState(null, '', '#/'); r = parseHash(); }

        var page;
        try {
            page = resolve(r);
        } catch (err) {
            console.error(err);
            page = { title: 'Xatolik', icon: 'triangle-alert', html: '<div class="card"><div class="empty">' + icon('triangle-alert', 40) + e('Sahifani ochishda xatolik yuz berdi.') + '<p class="small">' + esc(err.message) + '</p></div></div>' };
        }
        var samePath = lastPath === r.path;
        var y = window.scrollY;
        document.title = (page.rawTitle ? page.title : FV.t(page.title)) + ' — ' + FV.db.settings().name;
        app.innerHTML = '<div class="shell">' + sidebar(page.nav) + '<div class="main">' + topbar(page) +
            '<main class="content" id="content">' + notes() + page.html + '</main>' +
            '<footer class="footer"><span>© ' + new Date().getFullYear() + ' ' + esc(FV.db.settings().legal_name) + '</span><span>' + e('Baholash tizimi') + ' · HTML/CSS/JS</span></footer></div></div>';
        if (page.mount) page.mount(FV.$('#content', app));
        window.scrollTo(0, samePath ? y : 0);
        lastPath = r.path;
    }

    FV.render = render;
    FV.renderShell = render;

    /* ---------------- Umumiy hodisalar ---------------- */

    document.addEventListener('click', function (ev) {
        var t = ev.target;
        // Ochiq ro‘yxatlarni (dropdown) tashqariga bosilganda yopish
        FV.$$('details.dropdown[open]').forEach(function (d) { if (!d.contains(t)) d.removeAttribute('open'); });
        FV.$$('[data-dd] .dropdown-menu:not([hidden])').forEach(function (m) { if (!m.parentNode.contains(t)) m.hidden = true; });

        var g = t.closest('[data-group]');
        if (g) {
            var key = g.dataset.group;
            var grp = g.parentNode;
            var open = !grp.classList.contains('open');
            grp.classList.toggle('open', open);
            g.setAttribute('aria-expanded', open);
            openGroups[key] = open;
            return;
        }
        if (t.closest('[data-toggle-nav]')) { FV.$('.shell').classList.toggle('nav-open'); return; }
        if (t.closest('[data-close-nav]') || t.closest('.sidebar a')) { var sh = FV.$('.shell'); if (sh) sh.classList.remove('nav-open'); }
        var l = t.closest('[data-lang]');
        if (l) { FV.setLang(l.dataset.lang); render(); return; }
        if (t.closest('[data-logout]')) { FV.auth.logout(); location.hash = '#/login'; render(); }
    });

    document.addEventListener('keydown', function (ev) {
        if (ev.key === 'Escape') {
            FV.$$('details.dropdown[open]').forEach(function (d) { d.removeAttribute('open'); });
            var sh = FV.$('.shell');
            if (sh) sh.classList.remove('nav-open');
        }
    });

    // Pul maydonlari: yozib bo‘lingach "1 234 567" ko‘rinishi
    document.addEventListener('focusout', function (ev) {
        var el = ev.target;
        if (el.matches && el.matches('input[data-money]') && el.value.trim() !== '') el.value = FV.num(FV.parseNum(el.value), 2);
    });

    window.addEventListener('hashchange', render);
    window.addEventListener('storage', function (ev) {
        // Boshqa tabda o‘zgartirilsa — shu yerda ham yangilanadi
        if (ev.key === 'fairvalue-js-db') { FV.store.load(); render(); }
    });

    /* ---------------- Ishga tushirish ---------------- */

    FV.store.load();
    render();
    var rates = FV.db.data.rates;
    if (rates.fetched !== FV.today()) {
        // Faqat bosh sahifada qayta chiziladi: formada yozilayotgan narsa yo‘qolmasin.
        FV.rates.refresh(true).then(function (ok) { if (ok && FV.auth.user() && parseHash().path === '/') render(); });
    }
})();
