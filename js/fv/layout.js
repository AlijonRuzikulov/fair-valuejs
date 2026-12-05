/* resources/views/components/layouts/admin.blade.php and App\Support\AdminMenu. */
(function () {
    'use strict';

    var FV = window.FV, e = FV.e, t = FV.t;
    FV.layouts = FV.layouts || {};

    FV.Menu = {
        items: function () {
            var classic = FV.Theme.classic();
            var R = FV.route;
            var items = [
                { key: 'clients', label: FV.__('Clients'), icon: 'puzzle', color: '#38bdf8', children: [
                    { key: 'clients.individual', mini: 'P', label: FV.__('Individuals'), url: R('admin.clients.index', { type: 'individual' }) },
                    { key: 'clients.legal', mini: 'L', label: FV.__('Legal entities'), url: R('admin.clients.index', { type: 'legal' }) }
                ] },
                { key: 'realestate', label: FV.__('New real estate'), icon: 'house', color: '#34d399', children: [
                    { key: 'realestate.nonresidential', mini: FV.__('Non-residential').charAt(0), label: FV.__('Non-residential'), url: R('admin.real-estates.index', { kind: 'nonresidential' }) },
                    { key: 'realestate.residential', mini: FV.__('Residential').charAt(0), label: FV.__('Residential'), url: R('admin.real-estates.index', { kind: 'residential' }) }
                ] },
                { key: 'assets', label: FV.__('Movable property'), icon: 'boxes', color: '#fbbf24', children: [
                    { key: 'assets', mini: 'A', label: FV.__('Movable property'), url: R('admin.assets.index') }
                ] },
                { key: 'vehicles', label: FV.__('Vehicles'), icon: 'car', color: '#22d3ee', children: [
                    { key: 'vehicles', mini: 'A', label: FV.__('Vehicles'), url: R('admin.vehicles.index') }
                ] },
                { key: 'damage', label: FV.__('Damage caused'), icon: 'wrench', color: '#fb7185', children: classic ? [
                    { key: 'damage.cases', label: FV.__('List of cars'), url: R('admin.damage-cases.index') },
                    { key: 'damage.parts', label: FV.__('Car spare parts'), url: R('admin.spare-parts.index') },
                    { key: 'damage.small', label: FV.__('Small spare parts'), url: R('admin.small-parts.index') },
                    { key: 'damage.norms', label: FV.__('Repair time norms of vehicle parts'), url: R('admin.repair-norms.index') },
                    { key: 'damage.models', label: FV.__('Car models'), url: R('admin.car-models.index') }
                ] : [
                    { key: 'damage.cases', label: FV.__('Damage assessments'), url: R('admin.damage-cases.index') },
                    { key: 'damage.models', label: FV.__('List of cars'), url: R('admin.car-models.index') },
                    { key: 'damage.parts', label: FV.__('Car spare parts'), url: R('admin.spare-parts.index') },
                    { key: 'damage.small', label: FV.__('Small spare parts'), url: R('admin.small-parts.index') },
                    { key: 'damage.norms', label: FV.__('Repair time norms'), url: R('admin.repair-norms.index') }
                ] },
                { key: 'other', label: FV.__('Other property'), icon: 'monitor', color: '#a78bfa', children: [
                    { key: 'other.list', label: FV.__('List of other property'), url: R('admin.other-assets.index') },
                    { key: 'other.tools', label: FV.__('Valuation plus'), url: R('admin.tools') }
                ] },
                { section: FV.__('Management') }
            ];
            if (!classic) items.push({ key: 'dashboard', label: FV.__('Dashboard'), icon: 'layout-dashboard', color: '#818cf8', url: R('admin.dashboard') });
            if (FV.can('main-workspace') && FV.Setting.get('public_site') === '1') {
                var n = FV.DB.where('leads', function (l) { return l.status === 'new'; }).length;
                items.push({ key: 'leads', label: FV.__('Website requests'), icon: 'inbox', color: '#f472b6', url: R('admin.leads.index'), badge: n || null });
            }
            if (FV.can('admin')) {
                items.push({ key: 'users', label: FV.__('Employees'), icon: 'user-cog', color: '#38bdf8', url: R('admin.users.index') });
                items.push({ key: 'organizations', label: FV.__('Organisations'), icon: 'building-2', color: '#fbbf24', url: R('admin.organizations.index') });
                items.push({ key: 'regions', label: FV.__('Regions and districts'), icon: 'map-pin', color: '#34d399', url: R('admin.regions.index') });
                items.push({ key: 'activity', label: FV.__('Audit log'), icon: 'history', color: '#fbbf24', url: R('admin.activity.index') });
                items.push({ key: 'system', label: FV.__('System status'), icon: 'activity', color: '#f87171', url: R('admin.system.index') });
                items.push({ key: 'settings', label: FV.__('Settings'), icon: 'settings', color: '#94a3b8', url: R('admin.settings.edit') });
            }
            if (items[items.length - 1].section) items.pop();
            return items;
        },
        isActive: function (key, current) { return !!current && (current === key || current.indexOf(key + '.') === 0); }
    };

    function sidebar(nav) {
        var html = '<aside class="sidebar" id="sidebar" aria-label="' + t('Main menu') + '">' +
            '<a class="sidebar-brand" href="' + FV.route('admin.dashboard') + '">' + FV.logoMark(38) +
            '<span><strong>' + e(FV.Setting.get('name')) + '</strong><small>' + t('Valuation system') + '</small></span></a><nav class="nav">';
        FV.Menu.items().forEach(function (item) {
            if (item.section) { html += '<p class="nav-section">' + e(item.section) + '</p>'; return; }
            if (item.children) {
                var open = FV.Menu.isActive(item.key, nav);
                html += '<details class="nav-group" style="--c: ' + item.color + '"' + (open ? ' open' : '') + '>' +
                    '<summary class="' + FV.cls('nav-link', { 'is-current': open }) + '"><span class="nav-ico">' + FV.icon(item.icon, 18) + '</span>' +
                    '<span>' + e(item.label) + '</span>' + FV.icon('chevron-down', 16, 'nav-caret') + '</summary><ul class="nav-sub">';
                item.children.forEach(function (c) {
                    var on = nav === c.key;
                    html += '<li><a href="' + e(c.url) + '" class="' + FV.cls('nav-sublink', { 'is-active': on }) + '"' + (on ? ' aria-current="page"' : '') + '>' +
                        '<span class="nav-mini" aria-hidden="true">' + e(c.mini || '') + '</span><span>' + e(c.label) + '</span></a></li>';
                });
                html += '</ul></details>';
                return;
            }
            html += '<a href="' + e(item.url) + '" style="--c: ' + item.color + '" class="' + FV.cls('nav-link', { 'is-active': FV.Menu.isActive(item.key, nav) }) + '"' + (nav === item.key ? ' aria-current="page"' : '') + '>' +
                '<span class="nav-ico">' + FV.icon(item.icon, 18) + '</span><span>' + e(item.label) + '</span>' +
                (item.badge ? '<span class="nav-badge">' + item.badge + '</span>' : '') + '</a>';
        });
        html += '</nav>';
        if (FV.Setting.get('public_site') === '1') {
            html += '<a class="sidebar-site" href="#/" target="_blank" rel="noopener">' + FV.icon('globe', 18) + ' <span>' + t('Open website') + '</span> ' + FV.icon('arrow-up-right', 14) + '</a>';
        }
        return html + '</aside><div class="sidebar-backdrop" data-sidebar-close></div>';
    }

    function topbar(v) {
        var u = FV.Auth.user();
        var locale = FV.currentLocale();
        var html = '<header class="topbar">' +
            '<button class="icon-btn menu-toggle" type="button" data-sidebar-toggle aria-controls="sidebar" aria-label="' + t('Menu') + '">' + FV.icon('menu', 22) + '</button>' +
            '<div class="page-heading"><span class="page-icon">' + FV.icon(v.icon || 'layout-dashboard', 20) + '</span><div><h1>' + e(v.title) + '</h1>' +
            (v.subtitle ? '<p>' + e(v.subtitle) + '</p>' : '') + '</div></div><div class="topbar-tools">';

        var until = FV.Access.until(u);
        if (until) {
            html += '<a class="' + FV.cls('tool-btn', 'license-chip', { 'is-soon': FV.Access.endsSoon(u), 'is-off': FV.Access.ended(u) }) + '" href="' + FV.route('admin.profile.edit') + '">' +
                '<span class="hide-sm">' + t('Access') + ' ·</span> <strong>' + t('until :date', { date: FV.Format.date(until) }) + '</strong></a>';
        }
        var rates = FV.Currency.latest(), usd = FV.Currency.get('USD');
        if (usd) {
            var day = FV.Format.date(usd.rate_date);
            html += '<details class="dropdown currency"><summary class="tool-btn" title="' + t('Central Bank rate on :date', { date: day }) + '">' +
                '<span class="hide-sm">1 USD =</span> <strong>' + FV.Format.number(usd.rate, 2) + '</strong> <span class="hide-sm">' + t('sum') + '</span> ' + FV.icon('chevron-down', 14) + '</summary>' +
                '<div class="dropdown-menu dropdown-right rates"><p class="dropdown-title">' + t('Central Bank rates') + ' · ' + day + '</p>';
            rates.forEach(function (r) {
                var diff = Number(r.diff) || 0;
                html += '<div class="rate-row"><span class="rate-code">' + (r.nominal > 1 ? r.nominal + ' ' : '1 ') + e(r.code) + '</span>' +
                    '<span class="rate-value">' + FV.Format.number(r.rate, 2) + '</span>' +
                    '<span class="' + FV.cls('rate-diff', { up: diff > 0, down: diff < 0 }) + '">' +
                    (diff !== 0 ? FV.icon(diff > 0 ? 'trending-up' : 'trending-down', 14) + FV.Format.number(Math.abs(diff), 2) : '') + '</span></div>';
            });
            html += '</div></details>';
        }
        var L = FV.LOCALES[locale];
        html += '<details class="dropdown"><summary class="tool-btn" aria-label="' + t('Language') + '">' + FV.icon('globe', 18) +
            ' <span class="hide-sm">' + e(L.label) + '</span><span class="show-sm">' + e(L.short) + '</span> ' + FV.icon('chevron-down', 14) + '</summary>' +
            '<div class="dropdown-menu dropdown-right">';
        Object.keys(FV.LOCALES).forEach(function (code) {
            html += '<a href="' + FV.route('locale', code) + '" class="' + FV.cls('dropdown-item', { 'is-active': code === locale }) + '">' + e(FV.LOCALES[code].label) + '</a>';
        });
        html += '</div></details>' +
            '<details class="dropdown"><summary class="user-btn"><span class="avatar">' + e(FV.User.initials(u)) + '</span>' +
            '<span class="user-meta hide-sm"><strong>' + e(u.name) + '</strong><span class="role-chip">' + e(FV.Enum.UserRole.label(u.role)) + '</span></span> ' + FV.icon('chevron-down', 14) + '</summary>' +
            '<div class="dropdown-menu dropdown-right"><p class="dropdown-title">' + e(u.email) + '</p>' +
            '<a class="dropdown-item" href="' + FV.route('admin.profile.edit') + '">' + FV.icon('user', 16) + ' ' + t('My profile') + '</a>' +
            '<form method="post" action="' + FV.route('logout') + '"><button class="dropdown-item" type="submit">' + FV.icon('log-out', 16) + ' ' + t('Sign out') + '</button></form>' +
            '</div></details></div></header>';
        return html;
    }

    function notices() {
        var u = FV.Auth.user(), html = '';
        if (FV.Access.endsSoon(u)) {
            var n = FV.Access.daysLeft(u);
            html += '<div class="license-note is-soon" role="status">' + FV.icon('clock', 18) + '<span>' +
                e(FV.trans_choice('Your access ends in :count day (:date). Ask the administrator to extend it.|Your access ends in :count days (:date). Ask the administrator to extend it.', n, { count: n, date: FV.Format.date(FV.Access.until(u)) })) + '</span></div>';
        } else if (FV.Access.ended(u)) {
            html += '<div class="license-note is-off" role="alert">' + FV.icon('lock', 18) + '<span>' + e(FV.Access.lockedMessage(u)) + ' ' + t('Ask the administrator to extend it.') + '</span></div>';
        }
        if (FV.session('status')) html += '<div class="toast toast-success" role="status" data-toast>' + FV.icon('circle-check', 18) + ' ' + e(FV.session('status')) + '</div>';
        if (FV.session('error')) html += '<div class="toast toast-error" role="alert" data-toast>' + FV.icon('triangle-alert', 18) + ' ' + e(FV.session('error')) + '</div>';
        if (FV.Session.get('initial_password') && !FV.routeIs('admin.profile.*')) {
            html += '<div class="security-note" role="alert">' + FV.icon('triangle-alert', 20) + '<span>' + t('You are signed in with the initial password, which anyone could know. Change it now.') + '</span>' +
                '<a class="btn btn-sm" href="' + FV.route('admin.profile.edit') + '">' + t('Change password') + '</a></div>';
        }
        return html;
    }

    /** view: {title, nav, icon, subtitle, back, actions, content} */
    FV.layouts.admin = function (v) {
        var bar = '';
        if (v.back || v.actions) {
            bar = '<div class="page-bar">' + (v.back ? '<a class="back-link" href="' + e(v.back) + '">' + FV.icon('arrow-left', 16) + ' ' + t('Back') + '</a>' : '<span></span>') +
                (v.actions ? '<div class="page-actions">' + v.actions + '</div>' : '') + '</div>';
        }
        return '<div class="shell" data-shell>' + sidebar(v.nav) + '<div class="main">' + topbar(v) +
            '<main class="content">' + notices() + bar + (v.content || '') + '</main>' +
            '<footer class="footer"><span>© ' + FV.date.clock().getFullYear() + ' ' + e(FV.Setting.get('legal_name')) + '</span><span>' + t('Valuation system') + '</span></footer>' +
            '</div></div>';
    };

    /** Pages drawn as they are (sign-in, print views). */
    FV.layouts.bare = function (v) { return v.content; };

    /** FV.page({...}) — a view for the admin layout. */
    FV.page = function (v) { v.layout = v.layout || 'admin'; return v; };
})();
