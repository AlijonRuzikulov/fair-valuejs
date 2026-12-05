/*
 * Bosh sahifa (fair-value: Admin\DashboardController + admin/dashboard.blade.php):
 * jarayondagi obyektlar, shu oyda yakunlanganlar, tushum, mijozlar, 12 oylik
 * grafik, holatlar, so‘nggi obyektlar, baholovchilar bandligi, valyuta kurslari.
 */
(function () {
    'use strict';

    var FV = window.FV;
    var esc = FV.esc, e = FV.e, icon = FV.icon;

    /* ---------------- Valyuta kurslari (Markaziy bank) ---------------- */

    FV.rates = {
        URL: 'https://cbu.uz/uz/arkhiv-kursov-valyut/json/',
        CODES: ['USD', 'EUR', 'RUB', 'GBP', 'CNY', 'KZT'],
        refresh: function (silent) {
            if (!window.fetch) return Promise.resolve(false);
            return fetch(FV.rates.URL, { cache: 'no-store' }).then(function (res) {
                if (!res.ok) throw new Error(res.status);
                return res.json();
            }).then(function (rows) {
                var list = FV.rates.CODES.map(function (code) {
                    var r = rows.find(function (x) { return x.Ccy === code; });
                    return r ? { code: code, nominal: Number(r.Nominal) || 1, rate: FV.parseNum(r.Rate), diff: FV.parseNum(r.Diff) } : null;
                }).filter(Boolean);
                if (!list.length) throw new Error('empty');
                var d = (rows[0] && rows[0].Date || '').split('.');
                FV.db.data.rates = { date: d.length === 3 ? d[2] + '-' + d[1] + '-' + d[0] : FV.today(), source: 'cbu', fetched: FV.today(), list: list };
                FV.db.save();
                if (!silent) FV.toast('Kurslar yangilandi.');
                return true;
            }).catch(function () {
                if (!silent) FV.toast('Kurslarni yuklab bo‘lmadi (internet yo‘q yoki cbu.uz javob bermadi). Oxirgi saqlangan kurslar ko‘rsatilmoqda.', 'error');
                return false;
            });
        }
    };

    /* ---------------- Grafik ---------------- */

    function monthsChart(objects) {
        var now = new Date();
        var months = [];
        for (var i = 11; i >= 0; i--) {
            var d = new Date(now.getFullYear(), now.getMonth() - i, 1);
            months.push({ y: d.getFullYear(), m: d.getMonth(), split: {}, total: 0 });
        }
        objects.forEach(function (o) {
            var d = new Date(o.created_at);
            var slot = months.find(function (x) { return x.y === d.getFullYear() && x.m === d.getMonth(); });
            if (!slot) return;
            slot.split[o._m.key] = (slot.split[o._m.key] || 0) + 1;
            slot.total++;
        });
        var max = Math.max(4, Math.max.apply(null, months.map(function (m) { return m.total; })));
        var step = Math.ceil(max / 4);
        max = step * 4;
        var W = 720, H = 250, L = 34, B = 26, T = 10, cw = (W - L - 6) / 12, bw = Math.min(30, cw * 0.56);
        var y = function (v) { return H - B - (v / max) * (H - B - T); };
        var svg = '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + e('Oylar bo‘yicha qo‘shilgan obyektlar') + '">';
        for (var g = 0; g <= 4; g++) {
            var gy = y(g * step);
            svg += '<line x1="' + L + '" x2="' + W + '" y1="' + gy + '" y2="' + gy + '" stroke="#eceef1"/><text x="' + (L - 8) + '" y="' + (gy + 4) + '" text-anchor="end">' + g * step + '</text>';
        }
        months.forEach(function (m, i) {
            var x = L + i * cw + (cw - bw) / 2;
            var base = 0;
            var tip = FV.t(FV.MONTHS[m.m]) + ' ' + m.y + ': ' + m.total;
            FV.OBJECT_MODULES.forEach(function (mod) {
                var n = m.split[mod.key] || 0;
                if (!n) return;
                var y1 = y(base + n), y0 = y(base);
                svg += '<rect x="' + x.toFixed(1) + '" y="' + y1.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(0, y0 - y1 - 1).toFixed(1) + '" rx="2" fill="' + mod.color + '"><title>' + esc(tip + ' · ' + FV.t(mod.label) + ': ' + n) + '</title></rect>';
                base += n;
            });
            if (m.total) svg += '<text x="' + (x + bw / 2) + '" y="' + (y(m.total) - 5) + '" text-anchor="middle" style="fill:#555;font-weight:500">' + m.total + '</text>';
            svg += '<text x="' + (x + bw / 2) + '" y="' + (H - 8) + '" text-anchor="middle">' + esc(FV.t(FV.MONTHS_SHORT[m.m])) + '</text>';
        });
        svg += '</svg>';
        var legend = '<div class="legend">' + FV.OBJECT_MODULES.map(function (m) { return '<span><i style="background:' + m.color + '"></i>' + e(m.label) + '</span>'; }).join('') + '</div>';
        return svg + legend;
    }

    /* ---------------- Sahifa ---------------- */

    FV.pages.dashboard = function () {
        var objects = FV.allObjects();
        var now = new Date();
        var monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
        var active = objects.filter(function (o) { return ['new', 'in_progress', 'review'].indexOf(o.status) !== -1; });
        var completedMonth = objects.filter(function (o) { return o.status === 'completed' && o.completed_at >= monthStart; });
        var fees = completedMonth.reduce(function (s, o) { return s + (Number(o.service_fee) || 0); }, 0);
        var valueMonth = completedMonth.reduce(function (s, o) { return s + (Number(o.market_value) || 0); }, 0);
        var debt = objects.filter(function (o) { return o.status !== 'cancelled'; }).reduce(function (s, o) { return s + Math.max(0, FV.ui.withVat(o.service_fee) - (Number(o.paid_amount) || 0)); }, 0);
        var clients = FV.db.all('clients');
        var clientsMonth = clients.filter(function (c) { return c.created_at >= monthStart; }).length;
        var user = FV.auth.user();

        var stat = function (cls, ic, label, value, sub, href) {
            return '<a class="stat" href="' + href + '" style="color:inherit;text-decoration:none"><span class="stat-ico ' + cls + '">' + icon(ic, 24) + '</span><div><div class="stat-label">' + e(label) + '</div><div class="stat-value">' + value + '</div><div class="stat-sub">' + sub + '</div></div></a>';
        };
        var newCount = active.filter(function (o) { return o.status === 'new'; }).length;
        var reviewCount = active.filter(function (o) { return o.status === 'review'; }).length;

        var stats = '<div class="stats">' +
            stat('c1', 'hourglass', 'Jarayondagi obyektlar', FV.num(active.length), e('Yangi') + ': ' + newCount + ' · ' + e('Tasdiqlashda') + ': ' + reviewCount, '#/real-estates?status=in_progress') +
            stat('c2', 'circle-check', 'Shu oyda yakunlangan', FV.num(completedMonth.length), e('Qiymati') + ': ' + FV.money(valueMonth), '#/real-estates?status=completed') +
            stat('c3', 'wallet', 'Shu oydagi tushum', FV.money(fees), e('Qarzdorlik') + ': ' + FV.money(debt), '#/real-estates') +
            stat('c4', 'users', 'Mijozlar', FV.num(clients.length), '+' + clientsMonth + ' ' + e('shu oyda'), '#/clients?type=individual') +
            '</div>';

        var mods = '<div class="mods">' + FV.OBJECT_MODULES.map(function (m) {
            var rows = objects.filter(function (o) { return o._m.key === m.key; });
            var act = rows.filter(function (o) { return o.status === 'new' || o.status === 'in_progress'; }).length;
            return '<a class="mod" style="--c:' + m.color + '" href="#/' + m.key + '"><span class="t">' + icon(m.icon, 18) + ' ' + e(m.label) + '</span><span class="n">' + rows.length + '</span><span class="muted small">' + e('Jarayonda') + ': ' + act + '</span></a>';
        }).join('') + '</div>';

        var statusTotals = FV.STATUSES.map(function (s) { return [s, objects.filter(function (o) { return o.status === s[0]; }).length]; });
        var maxStatus = Math.max(1, Math.max.apply(null, statusTotals.map(function (x) { return x[1]; })));
        var colors = { new: '#6c757d', in_progress: '#1f77d0', review: '#ffb300', completed: '#28a745', cancelled: '#dc3545' };
        var statusCard = '<div class="card"><div class="card-head"><h2>' + icon('chart-pie', 18) + ' ' + e('Holatlar bo‘yicha') + '</h2></div><div class="card-body"><div class="bar-list">' +
            statusTotals.map(function (x) {
                return '<div class="bar-row"><div class="top"><span>' + e(x[0][1]) + '</span><b>' + x[1] + '</b></div><div class="bar"><i style="width:' + (x[1] / maxStatus * 100).toFixed(1) + '%;background:' + colors[x[0][0]] + '"></i></div></div>';
            }).join('') + '</div></div></div>';

        var recent = objects.slice().sort(function (a, b) { return a.updated_at < b.updated_at ? 1 : -1; }).slice(0, 8);
        var recentCard = '<div class="card"><div class="card-head"><h2>' + icon('clock', 18) + ' ' + e('So‘nggi o‘zgargan obyektlar') + '</h2></div><div class="card-body flush">' +
            (recent.length ? '<div class="table-wrap"><table class="tbl"><thead><tr><th>' + e('Obyekt') + '</th><th>' + e('Baholovchi') + '</th><th>' + e('Holati') + '</th><th class="num">' + e('Qiymati') + '</th><th>' + e('O‘zgardi') + '</th></tr></thead><tbody>' +
                recent.map(function (o) {
                    return '<tr><td><a class="title-cell" href="#/' + o._m.key + '/' + o.id + '">' + esc(FV.titleOf(o._m.col, o)) + '</a><span class="sub">' + icon(o._m.icon, 13) + ' ' + e(o._m.label) + ' · ' + esc(FV.ui.clientName(FV.ui.client(o.owner_id))) + '</span></td>' +
                        '<td>' + esc(FV.ui.userName(o.appraiser_id) || '—') + '</td><td>' + FV.ui.status(o.status) + '</td><td class="num">' + FV.ui.value(o.market_value) + '</td><td class="nowrap">' + FV.dateTime(o.updated_at) + '</td></tr>';
                }).join('') + '</tbody></table></div>' : '<div class="empty">' + icon('inbox', 36) + e('Hozircha obyektlar yo‘q.') + '</div>') + '</div></div>';

        var appraisers = FV.db.all('users').filter(function (u) { return u.active && u.role !== 'operator'; });
        var load = appraisers.map(function (u) {
            var mine = objects.filter(function (o) { return o.appraiser_id === u.id; });
            return { u: u, active: mine.filter(function (o) { return ['new', 'in_progress', 'review'].indexOf(o.status) !== -1; }).length, done: mine.filter(function (o) { return o.status === 'completed' && o.completed_at >= monthStart; }).length };
        }).sort(function (a, b) { return b.active - a.active; });
        var maxLoad = Math.max(1, Math.max.apply(null, load.map(function (x) { return x.active; })));
        var loadCard = '<div class="card"><div class="card-head"><h2>' + icon('user-check', 18) + ' ' + e('Baholovchilar bandligi') + '</h2></div><div class="card-body"><div class="bar-list">' +
            (load.length ? load.map(function (x) {
                return '<div class="bar-row"><div class="top"><span>' + esc(x.u.name) + '</span><span class="muted small">' + e('jarayonda') + ' <b style="color:var(--fg)">' + x.active + '</b> · ' + e('shu oy') + ' ' + x.done + '</span></div><div class="bar"><i style="width:' + (x.active / maxLoad * 100).toFixed(1) + '%"></i></div></div>';
            }).join('') : '<p class="muted" style="margin:0">' + e('Baholovchilar yo‘q.') + '</p>') + '</div></div></div>';

        var rates = FV.db.data.rates;
        var ratesCard = '<div class="card"><div class="card-head"><h2>' + icon('coins', 18) + ' ' + e('Markaziy bank kurslari') + '</h2><span class="spacer"></span><button class="btn btn-ghost btn-sm" data-rates title="' + e('cbu.uz dan yangilash') + '">' + icon('refresh-cw', 14) + '</button></div><div class="card-body" style="padding:8px 8px 12px">' +
            rates.list.map(function (r) {
                return '<div class="rate-row"><span class="rate-code">' + r.nominal + ' ' + esc(r.code) + '</span><span class="rate-value">' + FV.num(r.rate, 2) + '</span><span class="rate-diff ' + (r.diff > 0 ? 'up' : r.diff < 0 ? 'down' : '') + '">' + (r.diff ? icon(r.diff > 0 ? 'trending-up' : 'trending-down', 13) + FV.num(Math.abs(r.diff), 2) : '') + '</span></div>';
            }).join('') +
            '<p class="muted small" style="margin:8px 10px 0">' + FV.date(rates.date) + (rates.source === 'cbu' ? ' · cbu.uz' : ' · ' + e('namuna kurslar')) + '</p></div></div>';

        var hour = now.getHours();
        var greet = hour < 12 ? 'Xayrli tong' : hour < 18 ? 'Xayrli kun' : 'Xayrli kech';
        var head = '<div class="page-bar"><div><h2 style="font-size:20px">' + e(greet) + ', ' + esc(user ? user.name : '') + '!</h2><span class="muted">' + FV.date(FV.today()) + ' · ' + e(FV.label(FV.ROLES, user && user.role)) + '</span></div>' +
            '<div class="page-actions"><a class="btn btn-add" href="#/real-estates/new?kind=nonresidential">' + icon('plus', 16) + ' ' + e('Ko‘chmas mulk') + '</a><a class="btn" href="#/clients/new?type=individual">' + icon('user-plus', 16) + ' ' + e('Mijoz') + '</a></div></div>';

        var html = head + stats + mods +
            '<div class="dash-grid"><div>' +
            '<div class="card"><div class="card-head"><h2>' + icon('chart-column', 18) + ' ' + e('Oylar bo‘yicha qo‘shilgan obyektlar') + ' <span class="muted">(' + e('12 oy') + ')</span></h2></div><div class="card-body">' + monthsChart(objects) + '</div></div>' +
            recentCard + '</div><div>' + statusCard + loadCard + ratesCard + '</div></div>';

        return {
            title: 'Bosh sahifa', icon: 'layout-dashboard', nav: 'dashboard', html: html,
            mount: function (root) {
                var btn = FV.$('[data-rates]', root);
                if (btn) btn.addEventListener('click', function () {
                    btn.disabled = true;
                    FV.rates.refresh(false).then(function (ok) { if (ok) FV.renderShell(); else btn.disabled = false; });
                });
            }
        };
    };
})();
