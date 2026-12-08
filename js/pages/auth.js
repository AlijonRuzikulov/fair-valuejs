/* Auth\LoginController, LocaleController and the dashboard entry of the classic look. */
(function () {
    'use strict';

    var FV = window.FV, e = FV.e, t = FV.t;

    var ADMIN_EMAIL = 'admin@fairvalue.uz', ADMIN_PASSWORD = 'admin12345';
    // DEMO_MODE: a copy without a server shows its first login on the sign-in page.
    FV.DEMO_MODE = true;

    function usesInitialPassword(u) { return FV.Auth.checkPassword(ADMIN_PASSWORD, u.password); }

    /** The first administrator's login, shown while its password is the initial one (DEMO_MODE). */
    function hint() {
        // On the server the first password is random and printed there: nothing to show.
        if (FV.Account.enabled()) return null;
        var admin = FV.DB.all('users').filter(function (u) { return u.email === ADMIN_EMAIL && u.is_active !== false; })[0];
        return admin && usesInitialPassword(admin) ? { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } : null;
    }

    FV.on('GET', 'login', function () {
        if (FV.Theme.classic()) FV._forcedLocale = 'uz';
        var name = FV.Setting.get('name'), h = hint();
        var phone = FV.Setting.get('phone');
        var html = '<main class="simple-login">' +
            '<a class="simple-login-logo" href="' + FV.route('login') + '">' + FV.logoMark(76) + '<span>' + e(name) + '<small>' + t('Valuation system') + '</small></span></a>' +
            '<form method="post" action="' + FV.route('login') + '" class="simple-login-form">' +
            (FV.errors.any() ? '<p class="simple-login-error" role="alert">' + e(FV.errors.first()) + '</p>' : '') +
            '<label class="login-box"><span class="login-box-icon">' + FV.icon('user', 16) + '</span>' +
            '<input id="f-email" name="email" type="email" value="' + e(FV.old('email')) + '" placeholder="' + t('E-mail') + '" required autofocus autocomplete="username" aria-label="' + t('E-mail') + '"></label>' +
            '<label class="login-box"><span class="login-box-icon">' + FV.icon('lock', 16) + '</span>' +
            '<input id="f-password" name="password" type="password" placeholder="' + t('Password') + '" required autocomplete="current-password" aria-label="' + t('Password') + '"></label>' +
            '<button class="simple-login-button" type="submit">' + t('Sign in') + '</button>' +
            (h ? '<div class="auth-demo"><span><strong>' + t('First sign-in') + ':</strong> <code>' + e(h.email) + '</code> / <code>' + e(h.password) + '</code></span>' +
                '<button type="button" class="btn btn-sm" data-demo-fill data-email="' + e(h.email) + '" data-password="' + e(h.password) + '">' + t('Fill in') + '</button></div>' : '') +
            '</form>' +
            '<p class="simple-login-foot">' + e(name) +
            (phone ? ' · <a href="' + e(FV.Format.telLink(phone)) + '">' + t('Get support') + ': ' + e(phone) + '</a>' : '') + '</p>' +
            '</main>';
        return {
            layout: 'bare', content: html, bodyClass: 'theme-classic simple-login-page',
            documentTitle: FV.__('Sign in') + ' — ' + name,
            init: function (root) {
                var b = root.querySelector('[data-demo-fill]');
                if (b) b.addEventListener('click', function () {
                    document.getElementById('f-email').value = this.dataset.email;
                    document.getElementById('f-password').value = this.dataset.password;
                });
                var f = document.getElementById('f-email');
                if (f) f.focus();
            }
        };
    }, { auth: false, guest: true });

    var IP = '127.0.0.1';
    function userByEmail(email) { return FV.DB.all('users').filter(function (u) { return u.email === email; })[0] || null; }

    FV.on('POST', 'login', function (p, input) {
        if (FV.Theme.classic()) FV._forcedLocale = 'uz';
        // throttle:login — password guessing per account and address, per account, and per address.
        var key = String(input.email === undefined || input.email === null ? '' : input.email).toLowerCase();
        FV.rateLimit([['login:' + key + '|' + IP, 5, 60], ['login:' + key, 50, 3600], ['login-ip:' + IP, 20, 60]], function () {
            var c = FV.DB.data.cache, lock = 'audit:locked:' + key + '|' + IP, now = Date.now();
            if (!c[lock] || c[lock] <= now) {
                c[lock] = now + 60000;
                FV.Activity.record('login_locked', 'users', userByEmail(key), { ip: IP }, key, null, key);
            }
        });
        input.email = String(input.email || '').trim().toLowerCase();
        FV._input = { email: input.email };
        FV.validate(input, { email: 'required|email', password: 'required|string' });
        // On the server: the password, the limit on guessing and the log are the server's.
        if (FV.Account.enabled()) {
            return FV.Account.login(input.email, String(input.password)).then(function (u) {
                FV.Activity.record('login', 'users', u, null, u.name, u);
                if (FV.Account.mustChangePassword()) {
                    return FV.redirect(FV.route('admin.profile.edit')).with('error', FV.__('Set a password of your own before you start working.'));
                }
                var intended = FV.Session.get('url_intended');
                FV.Session.forget('url_intended');
                return FV.redirect(intended ? '#' + intended : FV.route('admin.dashboard'));
            });
        }
        var remember = FV.bool(input.remember);
        var u = FV.Auth.attempt(input.email, String(input.password), remember);
        if (!u) {
            // The Failed event: the account found by the e-mail among the active ones, if any.
            var found = FV.DB.all('users').filter(function (x) { return x.email === input.email && x.is_active !== false; })[0] || null;
            var email = Array.from(input.email).slice(0, 255).join('');
            FV.Activity.record('login_failed', 'users', found, { reason: found ? 'wrong_password' : 'unknown_email' }, email, null, email);
            FV.fail({ email: FV.__('Incorrect e-mail or password.') });
        }
        FV.DB.update('users', u, { last_login_at: FV.date.now() }, { quiet: true });
        FV.Session.put('initial_password', usesInitialPassword(u));
        FV.Activity.record('login', 'users', u, remember ? { remember: true } : null, u.name, u);
        var to = FV.Session.get('url_intended');
        FV.Session.forget('url_intended');
        return FV.redirect(to ? '#' + to : FV.route('admin.dashboard'));
    }, { auth: false });

    FV.on('POST', 'logout', function () {
        var u = FV.Auth.user();
        if (u) FV.Activity.record('logout', 'users', u, null, null, u);
        // On the server: the last changes go first, then the session ends there.
        if (FV.Account.enabled()) {
            return FV.Sync.flush().catch(function () { /* signed out anyway */ }).then(function () {
                FV.Auth.logout();
                return FV.Account.logout();
            }).then(function () { return FV.redirect(FV.route('login')); });
        }
        FV.Auth.logout();
        return FV.redirect(FV.route('login'));
    }, { readonlyOk: true });

    FV.on('GET', 'locale', function (p) {
        if (!FV.LOCALES[p.locale]) FV.abort(404);
        FV.setLocale(p.locale);
        return FV.redirect(FV.previousUrl());
    }, { auth: false });

    FV.on('GET', 'home', function () { return FV.redirect(FV.route('admin.dashboard')); }, { auth: false });

    FV.on('GET', 'admin.dashboard', function () {
        if (FV.Theme.classic()) return FV.redirect(FV.route('admin.real-estates.index', { kind: 'nonresidential' }));
        return FV.Pages.dashboard();
    });

    FV.Pages = FV.Pages || {};
})();
