/* System status (SystemController, Services\Audit\SystemMonitor): checks, sessions, security events, errors and counts. */
(function () {
    'use strict';

    var FV = window.FV, X = FV.X, e = FV.e, F = FV.Format, DB = FV.DB;
    function t(k, r) { return FV.t(k, r); }
    function __(k, r) { return FV.__(k, r); }

    // config() of the original installation this panel reproduces.
    var CONFIG = { driver: 'sqlite', env: 'local', timezone: 'Asia/Tashkent', php: '8.4.27', laravel: '13.42.0', debug: false, secureCookie: false, telegram: false };
    var ADMIN_EMAIL = 'admin@fairvalue.uz', ADMIN_PASSWORD = 'admin12345';

    function cache() { return (DB.data.cache = DB.data.cache || {}); }
    /** With the server (server/backup.js): what GET api/system/backups said, asked when the page opens. */
    var backups = null;
    function onServer() { return !!(FV.Account && FV.Account.enabled()); }
    function stamp(d) { return FV.date.format(d || FV.date.clock(), 'Y-m-d H:i:s'); }
    function hourKey(d) { return 'monitor:errors:' + FV.date.format(d, 'YmdH'); }

    /** SystemMonitor::recordError — the 30 latest errors and a count per hour. */
    FV.Monitor = {
        recordError: function (err) {
            try {
                var c = cache(), now = FV.date.clock();
                var list = c['monitor:errors'] || [];
                var frame = String(err && err.stack || '').split('\n').filter(function (l) { return /:\d+:\d+\)?\s*$/.test(l); })[0] || '';
                var where = (frame.match(/([^\/\\\s(]+):(\d+):\d+\)?\s*$/) || []);
                var line = String(FV.requestLine || ''), method = line.split(' ')[0] || 'GET';
                var path = (line.split(' ')[1] || '/').split('?')[0].replace(/^\/+/, '') || '/';
                list.unshift({
                    time: stamp(now),
                    type: err && err.name ? err.name : 'Error',
                    message: String(err && err.message || err).slice(0, 300),
                    where: where.length ? where[1] + ':' + where[2] : '',
                    url: method + ' ' + path.slice(0, 200)
                });
                c['monitor:errors'] = list.slice(0, 30);
                var key = hourKey(now);
                c[key] = (c[key] || 0) + 1;
                // Hour counters are kept for two days.
                var oldest = hourKey(FV.date.addDays(now, -2));
                Object.keys(c).forEach(function (k) { if (/^monitor:errors:\d{10}$/.test(k) && k < oldest) delete c[k]; });
                DB.save();
            } catch (x) { /* monitoring must never cause a second error */ }
        },
        errorsLast24h: function () {
            var c = cache(), total = 0, now = FV.date.clock();
            for (var i = 0; i < 24; i++) total += c[hourKey(new Date(now.getTime() - i * 3600000))] || 0;
            return total;
        }
    };

    function bytes(n) {
        var units = ['B', 'KB', 'MB', 'GB', 'TB'];
        for (var i = 0; i < units.length; i++) {
            if (n < 1024) return phpRound(n) + ' ' + units[i];
            n /= 1024;
        }
        return phpRound(n) + ' PB';
    }
    /** round($n, 1) as PHP prints it. */
    function phpRound(n) { var r = Math.round(n * 10) / 10; return String(r); }

    /** Carbon diffForHumans() of a past moment: "49 сония аввал". */
    function ago(date) {
        var text = FV.date.diffForHumans(date, FV.date.clock(), 1);
        var loc = FV.currentLocale();
        if (loc === 'ru') return text.replace('неделя', 'неделю').replace('секунда', 'секунду').replace('минута', 'минуту') + ' назад';
        return text + (loc === 'uz' ? ' avval' : ' аввал');
    }

    function checks() {
        var list = [];
        function add(label, status, value, hint) { list.push({ label: label, status: status, value: value, hint: hint || null }); }

        add(__('Database'), 'ok', CONFIG.driver + ' · ' + bytes(DB.size()));
        var disk = onServer() ? (backups ? backups.free : null) : cache()['monitor:disk_free'];
        var free = disk === undefined || disk === null ? false : disk;
        add(__('Free disk space'), free === false ? 'warn' : (free < Math.pow(1024, 3) ? 'warn' : 'ok'), free === false ? '—' : bytes(free),
            free !== false && free < Math.pow(1024, 3) ? __('Less than 1 GB left: uploaded files and the database may stop being saved.') : null);
        var writable = true;
        if (!onServer()) try { localStorage.setItem('fairvalue-write-test', '1'); localStorage.removeItem('fairvalue-write-test'); } catch (x) { writable = false; }
        add(__('Storage folders'), writable ? 'ok' : 'fail', writable ? __('writable') : __('not writable'),
            writable ? null : __('Give the web server write access to storage/ and bootstrap/cache/.'));

        var heartbeat = cache()['monitor:scheduler'];
        if (!onServer()) {
        var late = !heartbeat || FV.date.parse(heartbeat) < new Date(FV.date.clock().getTime() - 5 * 60000);
        add(__('Scheduled tasks (cron)'), late ? 'warn' : 'ok', heartbeat ? ago(heartbeat) : __('never ran'),
            late ? __('Add the cron line from the README: rates, audit checks and cleanup run from it.') : null);
        }

        if (onServer()) {
            var last = backups && backups.last, failed = backups && backups.error;
            var late2 = !last || FV.date.parse(last.at) < FV.date.addDays(FV.date.clock(), -2);
            var broke = failed && (!last || failed.at > last.at);
            add(__('Database backup'), broke ? 'fail' : (late2 ? 'warn' : 'ok'), !backups ? '…' : (last ? ago(last.at) : __('never made')),
                broke ? __('The last backup failed: :error', { error: failed.error }) :
                    __('An encrypted copy of the database and the files is made every night at :time into :dir. Copy them to another computer in Uzbekistan too, and keep the key apart from them.', { time: backups ? backups.time : '02:30', dir: backups ? backups.dir : 'server/backups' }));
        } else {
            var backup = cache()['monitor:backup'];
            var old = !backup || FV.date.parse(backup) < FV.date.addDays(FV.date.clock(), -2);
            add(__('Database backup'), old ? 'warn' : 'ok', backup ? ago(backup) : __('never made'),
                old ? __('A copy is made every night by cron (php artisan db:backup) into storage/app/backups. Also keep copies on another computer.') : null);
        }

        var rateDate = DB.table('currency_rates').reduce(function (m, r) { return String(r.rate_date) > m ? String(r.rate_date) : m; }, '');
        var stale = !rateDate || FV.date.parse(FV.date.day(rateDate)) < FV.date.addDays(FV.date.clock(), -4);
        add(__('Exchange rates'), stale ? 'warn' : 'ok', rateDate ? FV.date.format(FV.date.parse(FV.date.day(rateDate)), 'd.m.Y') : __('not loaded'));

        add(__('Failed background tasks'), 'ok', '0');

        var errors = FV.Monitor.errorsLast24h();
        add(__('Errors in 24 hours'), errors > 20 ? 'fail' : (errors > 0 ? 'warn' : 'ok'), String(errors));

        var audit = cache()['audit:last_check'] || null;
        add(__('Audit log integrity'), audit === null ? 'warn' : (audit.ok ? 'ok' : 'fail'),
            audit === null ? __('not checked yet') : (audit.ok ? __(':count records intact', { count: audit.checked }) : __('changed outside the system (record #:id)', { id: audit.broken_id })),
            audit ? __('Checked: :date', { date: audit.checked_at }) : null);

        if (onServer()) return list.concat(serverChecks());

        // Configuration of a public site.
        add(__('Debug mode'), CONFIG.debug ? 'fail' : 'ok', CONFIG.debug ? __('on') : __('off'),
            CONFIG.debug ? __('APP_DEBUG=true shows error details to visitors. Set APP_DEBUG=false.') : null);
        add(__('Environment'), CONFIG.env === 'production' ? 'ok' : 'warn', CONFIG.env,
            CONFIG.env === 'production' ? null : __('On the real site set APP_ENV=production.'));
        var url = location.origin;
        var https = url.indexOf('https://') === 0;
        add(__('HTTPS'), https ? 'ok' : 'warn', url, https ? null : __('Serve the site over https and set APP_URL=https://….'));
        add(__('Secure session cookie'), CONFIG.secureCookie ? 'ok' : 'warn', CONFIG.secureCookie ? __('on') : __('off'),
            CONFIG.secureCookie ? null : __('Set SESSION_SECURE_COOKIE=true on an https site.'));
        var demo = !!FV.DEMO_MODE;
        add(__('Demo mode'), demo ? 'warn' : 'ok', demo ? __('on') : __('off'),
            demo ? __('The sign-in page shows the first login. Set DEMO_MODE=false on the real site.') : null);

        var first = DB.all('users').filter(function (u) { return u.email === ADMIN_EMAIL && u.is_active !== false; })[0];
        var weak = first && FV.Auth.checkPassword(ADMIN_PASSWORD, first.password);
        add(__('Initial password'), weak ? 'fail' : 'ok', weak ? __('still in use') : __('changed'),
            weak ? __('An account still signs in with ADMIN_PASSWORD from .env. Change it in the profile.') : null);

        add(__('Security alerts to Telegram'), CONFIG.telegram ? 'ok' : 'warn', CONFIG.telegram ? __('on') : __('off'),
            CONFIG.telegram ? null : __('Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID to receive alerts.'));
        return list;
    }

    /** The configuration checks of the Node.js server (server/index.js) in place of the Laravel ones. */
    function serverChecks() {
        var list = [], https = location.protocol === 'https:';
        function add(label, status, value, hint) { list.push({ label: label, status: status, value: value, hint: hint || null }); }
        add(__('HTTPS'), https ? 'ok' : 'warn', location.origin, https ? null : __('Put nginx with an HTTPS certificate in front of the server (deploy/nginx.conf).'));
        add(__('Secure session cookie'), https ? 'ok' : 'warn', https ? __('on') : __('off'), https ? null : __('It is on by itself once the site is opened over https.'));
        add(__('Demo mode'), 'ok', __('off'));
        return list;
    }

    var STAT_EVENTS = ['login', 'login_failed', 'login_locked', 'created', 'updated', 'deleted', 'exported', 'downloaded', 'printed', 'viewed', 'verified'];
    function stats() {
        var now = FV.date.clock();
        var week = stamp(FV.date.addDays(now, -7)), day = stamp(new Date(now.getTime() - 86400000));
        var out = {};
        STAT_EVENTS.forEach(function (ev) { out[ev] = { day: 0, week: 0 }; });
        DB.table('activities').forEach(function (a) {
            if (!out[a.event] || String(a.created_at) < week) return;
            out[a.event].week++;
            if (String(a.created_at) >= day) out[a.event].day++;
        });
        return out;
    }

    /** Carbon::createFromTimestamp() in the time zone of the clock. */
    function fromTimestamp(ts) { return new Date(ts * 1000 + (FV.date.clock().getTime() - Date.now())); }

    function sessions() {
        var since = Math.floor(Date.now() / 1000) - 120 * 60;
        return DB.table('sessions').filter(function (s) { return s.user_id && s.last_activity >= since; })
            .sort(function (a, b) { return b.last_activity - a.last_activity; }).slice(0, 100)
            .map(function (s) {
                return { id: s.id, user: DB.find('users', s.user_id), ip: s.ip_address, device: FV.Activity.deviceLabel({ user_agent: s.user_agent }), last: fromTimestamp(s.last_activity) };
            });
    }

    function page() {
        var statusIcon = { ok: 'circle-check', warn: 'triangle-alert', fail: 'circle-x' };
        var list = checks();
        var problems = list.filter(function (c) { return c.status === 'warn' || c.status === 'fail'; }).length;
        var statLabels = [
            ['login', __('Sign-ins')], ['login_failed', __('Failed sign-ins')], ['login_locked', __('Blocked sign-ins')],
            ['created', __('Records created')], ['updated', __('Records changed')], ['deleted', __('Records deleted')],
            ['viewed', __('Personal data viewed')], ['exported', __('Exports to Excel')], ['downloaded', __('Files opened')],
            ['printed', __('Certificates printed')], ['verified', __('Report checks on the website')]
        ];
        var st = stats();
        var security = DB.table('activities').filter(function (a) { return ['login_failed', 'login_locked', 'session_ended', 'password_changed', 'system'].indexOf(a.event) >= 0; })
            .sort(function (a, b) { return b.id - a.id; }).slice(0, 12);
        var recent = cache()['monitor:errors'] || [];
        var ss = sessions(), mine = FV.Auth.sessionId();

        var html = '<div class="grid grid-main"><div class="stack">';
        html += X.card({ title: __('Checks'), icon: 'shield-check', flush: true }, '<ul class="check-list-sys">' + list.map(function (c) {
            return '<li class="sys-' + c.status + '">' + FV.icon(statusIcon[c.status], 18) +
                '<div class="grow"><strong>' + e(c.label) + '</strong>' + (c.hint ? '<small>' + e(c.hint) + '</small>' : '') + '</div>' +
                '<span class="sys-value">' + e(c.value) + '</span></li>';
        }).join('') + '</ul>');

        var body;
        if (!ss.length) body = X.empty({ icon: 'monitor', title: __('Nobody is signed in') });
        else {
            body = '<div class="table-wrap"><table class="table"><thead><tr><th>' + t('Employee') + '</th><th>IP</th><th>' + t('Device') + '</th><th>' + t('Last action') + '</th><th></th></tr></thead><tbody>' +
                ss.map(function (s) {
                    return '<tr><td>' + e(s.user ? s.user.name : '—') + '<span class="cell-sub">' + e(s.user ? s.user.email : '') + '</span></td>' +
                        '<td class="num">' + e(s.ip) + '</td><td>' + e(s.device || '—') + '</td><td class="nowrap">' + e(ago(s.last)) + '</td><td class="t-right">' +
                        (s.id !== mine
                            ? '<form method="post" action="' + FV.route('admin.system.sessions.destroy', s.id) + '" data-confirm="' + t('Sign this employee out of this device?') + '">' + X.method('delete') +
                              '<button class="btn btn-sm" type="submit">' + FV.icon('log-out', 14) + ' ' + t('End') + '</button></form>'
                            : '<span class="badge badge-brand">' + t('You') + '</span>') +
                        '</td></tr>';
                }).join('') + '</tbody></table></div>';
        }
        html += X.card({ title: __('Active sessions'), icon: 'monitor', flush: true }, body);

        html += X.card({ title: __('Security events'), icon: 'shield-alert', flush: true,
            actions: '<a class="btn btn-sm" href="' + FV.route('admin.activity.index', { category: 'auth' }) + '">' + t('Audit log') + '</a>' },
            !security.length ? X.empty({ icon: 'shield-check', title: __('No security events') }) : '<ul class="mini-list">' + security.map(function (a) {
                var rose = a.event === 'login_failed' || a.event === 'login_locked';
                return '<li><span class="mini-icon" style="--c: var(' + (rose ? '--c-rose' : '--c-amber') + ')">' + FV.icon(a.event === 'system' ? 'server' : 'lock', 16) + '</span>' +
                    '<div class="grow"><strong>' + e(FV.Activity.eventLabel(a.event)) + '</strong> · ' + e(FV.Activity.subjectText(a) || FV.Activity.actorLabel(a)) +
                    '<small>' + e(F.datetime(a.created_at)) + ' · ' + e(a.ip_address || '—') + '</small></div></li>';
            }).join('') + '</ul>');

        html += X.card({ title: __('Recent errors'), icon: 'triangle-alert', flush: true },
            !recent.length ? X.empty({ icon: 'circle-check', title: __('No errors') }) : '<ul class="mini-list sys-errors">' + recent.slice(0, 15).map(function (er) {
                return '<li><div class="grow"><strong>' + e(er.type) + '</strong>: ' + e(er.message) + '<small>' + e(er.time) + ' · ' + e(er.url) + ' · ' + e(er.where) + '</small></div></li>';
            }).join('') + '</ul>');
        html += '</div><aside class="stack">';

        html += X.card({ title: __('Activity'), icon: 'activity', flush: true }, '<table class="table sys-stats"><thead><tr><th></th><th class="t-right">' + t('24 hours') + '</th><th class="t-right">' + t('7 days') + '</th></tr></thead><tbody>' +
            statLabels.map(function (s) {
                var alert = (s[0] === 'login_failed' || s[0] === 'login_locked') && st[s[0]].day > 0;
                return '<tr' + (alert ? ' class="is-alert"' : '') + '><td><a href="' + FV.route('admin.activity.index', { event: s[0] }) + '">' + e(s[1]) + '</a></td>' +
                    '<td class="t-right cell-num">' + st[s[0]].day + '</td><td class="t-right cell-num">' + st[s[0]].week + '</td></tr>';
            }).join('') + '</tbody></table>');

        var versions = onServer() ? [['Node.js', backups && backups.node || '—']] : [['PHP', CONFIG.php], ['Laravel', CONFIG.laravel], [__('Environment'), CONFIG.env]];
        versions = versions.concat([[__('Server time'), FV.date.format(FV.date.clock(), 'd.m.Y H:i') + ' (' + CONFIG.timezone + ')']]);
        html += X.card({ title: __('Server'), icon: 'server' }, '<dl class="details" style="grid-template-columns: 1fr">' + versions.map(function (v) { return X.detail(v[0], v[1]); }).join('') + '</dl>');
        html += onServer() ? backupCard() : serverCard();
        html += '</aside></div>';

        return FV.page({ title: __('System status'), subtitle: problems ? __(':count items need attention', { count: problems }) : __('Everything works'), nav: 'system', icon: 'activity', content: html, init: init });
    }

    /**
     * The server part of the site (Cloudflare Worker, worker/index.js): it reads
     * listing pages and their photos; its access key is kept in this browser.
     */
    function serverCard() {
        var S = FV.Server, yes = __('Yes'), no = __('No');
        var rows = [
            [__('Answers'), S.reachable() ? yes : no],
            [__('Listing sites'), S.domains().join(', ')]
        ];
        var body = '<dl class="details" style="grid-template-columns: 1fr">' + rows.map(function (r) { return X.detail(r[0], r[1]); }).join('') + '</dl>';
        if (S.needsToken()) {
            body += '<form method="post" action="' + FV.route('admin.system.server-token') + '" class="form-grid" style="margin-top: 12px">' +
                X.field({ name: 'token', type: 'password', label: __('Access key'), value: '', span: 12, attrs: 'autocomplete="off"' }) +
                '<p class="field-hint span-12">' + (S.unlocked() ? t('The access key is saved in this browser.') : t('The server asks for an access key: enter it on the System page.')) + '</p>' +
                '<div class="span-12"><button class="btn btn-primary btn-sm" type="submit">' + FV.icon('key-round', 14) + ' ' + t('Save') + '</button></div></form>';
        }
        return X.card({ title: __('Server part of the site'), icon: 'server' }, body);
    }

    /** The backups the server keeps, and one more now. */
    function backupCard() {
        var list = backups ? backups.list : [];
        var body = !backups ? '<p class="muted">…</p>' : !list.length ? X.empty({ icon: 'archive', title: __('No backups yet') }) :
            '<ul class="mini-list">' + list.slice(0, 7).map(function (b) {
                var m = /(\d{4})-(\d\d)-(\d\d)-(\d\d)(\d\d)/.exec(b.file);
                return '<li><span class="mini-icon" style="--c: var(--c-emerald)">' + FV.icon('archive', 16) + '</span><div class="grow"><strong>' +
                    e(m ? m[3] + '.' + m[2] + '.' + m[1] + ' ' + m[4] + ':' + m[5] : b.file) + '</strong><small>' + e(bytes(b.size)) + ' · ' + e(b.file) + '</small></div></li>';
            }).join('') + '</ul>' + (list.length > 7 ? '<p class="muted" style="margin-top: 8px">' + e(__('Kept: the last :count', { count: backups.keep })) + '</p>' : '');
        body += '<form method="post" action="' + FV.route('admin.system.backup') + '" style="margin-top: 12px">' +
            '<button class="btn btn-sm" type="submit">' + FV.icon('archive', 14) + ' ' + t('Make a backup now') + '</button></form>';
        return X.card({ title: __('Backups'), icon: 'archive' }, body);
    }

    FV.on('POST', 'admin.system.backup', function () {
        FV.authorize('admin');
        return FV.Account.request('POST', 'system/backup').then(function (res) {
            backups = res.status;
            return FV.redirect(FV.route('admin.system.index')).with('status', __('The backup has been made.'));
        });
    });

    FV.on('POST', 'admin.system.server-token', function (p, input) {
        FV.authorize('admin');
        FV.Server.setToken(String(input.token || '').trim());
        return FV.redirect(FV.route('admin.system.index')).with('status', FV.__('Saved.'));
    });

    /** disk_free_space(): what the browser still lets the site keep, measured after the page is drawn. */
    function init() {
        if (onServer()) {
            FV.Account.request('GET', 'system/backups').then(function (res) {
                var changed = JSON.stringify(res) !== JSON.stringify(backups);
                backups = res;
                if (changed) FV.render(true);
            }).catch(function () { /* shown as unknown */ });
            return;
        }
        if (!navigator.storage || !navigator.storage.estimate) return;
        navigator.storage.estimate().then(function (est) {
            var free = Math.max(0, (est.quota || 0) - (est.usage || 0));
            var before = cache()['monitor:disk_free'];
            cache()['monitor:disk_free'] = free;
            DB.save();
            if (before === undefined || Math.abs(before - free) > 1024 * 1024) FV.render(true);
        }).catch(function () { /* unknown */ });
    }

    FV.on('GET', 'admin.system.index', function () { FV.authorize('admin'); return page(); });

    FV.on('DELETE', 'admin.system.sessions.destroy', function (p) {
        FV.authorize('admin');
        var rows = DB.table('sessions');
        var row = rows.filter(function (r) { return r.id === p.session; })[0];
        if (!row || !row.user_id) FV.abort(404);
        rows.splice(rows.indexOf(row), 1);
        var user = DB.find('users', row.user_id);
        FV.Activity.record('session_ended', 'users', user, { reason: 'ended_by_admin', ip: row.ip_address }, user ? user.name : null);
        return FV.back().with('status', __('The session has been ended.'));
    });
})();
