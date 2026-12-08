/*
 * The server part of Fair Value on Cloudflare Workers: what the original
 * Laravel server does and a browser cannot.
 *
 *   GET  /api/status          what this server can do
 *   GET  /api/page?url=…      a listing page (PageFetcher: only the listing sites)
 *   GET  /api/image?url=…     the photo of a listing (AnalogPhoto::download)
 *
 * Everything else is the site itself (static assets). No AI is used.
 *
 * Settings (Cloudflare → Workers → fair-valuejs → Settings → Variables and Secrets):
 *   ANALOG_DOMAINS     default olx.uz,uybor.uz,realt24.uz,domtut.uz
 *   ACCESS_TOKEN       secret; when set, /api/* answers only requests that carry it
 *                      (entered once per browser on the System page)
 */

const DEFAULT_DOMAINS = 'olx.uz,uybor.uz,realt24.uz,domtut.uz';
const MAX_PAGE_BYTES = 5_000_000;
const MAX_IMAGE_BYTES = 4_000_000;
const MAX_REDIRECTS = 3;

/* ------------------------------------------------------------------ */

export default {
    async fetch(request, env) {
        const url = new URL(request.url);
        if (!url.pathname.startsWith('/api/')) {
            return env.ASSETS.fetch(request);
        }
        try {
            if (env.ACCESS_TOKEN && url.pathname !== '/api/status' && request.headers.get('X-FV-Token') !== env.ACCESS_TOKEN) {
                return json({ error: 'token' }, 401);
            }
            const route = request.method + ' ' + url.pathname;
            switch (route) {
                case 'GET /api/status': return status(env);
                case 'GET /api/page': return await page(env, url.searchParams.get('url') || '');
                case 'GET /api/image': return await image(url.searchParams.get('url') || '');
                default: return json({ error: 'not_found' }, 404);
            }
        } catch (e) {
            return json({ error: 'server', message: String((e && e.message) || e).slice(0, 300) }, 500);
        }
    },
};

function json(data, status = 200) {
    return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
}

function domains(env) {
    return String(env.ANALOG_DOMAINS || DEFAULT_DOMAINS).split(',').map((d) => d.trim().toLowerCase()).filter(Boolean);
}

function status(env) {
    return json({
        domains: domains(env),
        token: !!env.ACCESS_TOKEN,
    });
}

/** PageFetcher::allowed */
function allowed(env, raw) {
    let u;
    try { u = new URL(String(raw).trim()); } catch { return false; }
    if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password || (u.port && !['80', '443'].includes(u.port))) {
        return false;
    }
    const host = u.hostname.toLowerCase();
    return domains(env).some((d) => host === d || host.endsWith('.' + d));
}

/* ------------------------------------------------------------------ */
/* Pages and photos                                                    */
/* ------------------------------------------------------------------ */

async function page(env, raw) {
    let url = String(raw).trim();
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
        if (!allowed(env, url)) {
            return json({ error: 'domain', domains: domains(env) });
        }
        let response;
        try {
            // The headers a browser sends; some sites refuse requests that look like robots.
            response = await fetch(url, {
                redirect: 'manual',
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
                    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
                    'Accept-Language': 'ru-RU,ru;q=0.9,uz;q=0.8,en;q=0.7',
                    'Cache-Control': 'no-cache',
                    'Upgrade-Insecure-Requests': '1',
                    'Sec-Fetch-Dest': 'document',
                    'Sec-Fetch-Mode': 'navigate',
                    'Sec-Fetch-Site': 'none',
                    'Sec-Fetch-User': '?1',
                    'sec-ch-ua': '"Chromium";v="130", "Google Chrome";v="130", "Not?A_Brand";v="99"',
                    'sec-ch-ua-mobile': '?0',
                    'sec-ch-ua-platform': '"Windows"',
                },
                signal: AbortSignal.timeout(15000),
            });
        } catch {
            return json({ error: 'network' });
        }
        if ([301, 302, 303, 307, 308].includes(response.status)) {
            const location = response.headers.get('Location') || '';
            url = location.startsWith('/') ? new URL(url).origin + location : location;
            continue;
        }
        if ([401, 403, 429, 451].includes(response.status)) {
            return json({ error: 'blocked', code: response.status });
        }
        if (!response.ok) {
            return json({ error: 'status', code: response.status });
        }
        let html = await response.text();
        if (html.length > MAX_PAGE_BYTES) html = html.slice(0, MAX_PAGE_BYTES);
        return json({ url, html });
    }
    return json({ error: 'redirects' });
}

/** An http(s) address on the default port, without a user or a password (AnalogPhoto::target). */
async function image(raw) {
    let u;
    try { u = new URL(String(raw).trim()); } catch { return new Response(null, { status: 204 }); }
    if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password || (u.port && !['80', '443'].includes(u.port))) {
        return new Response(null, { status: 204 });
    }
    try {
        const response = await fetch(u.toString(), {
            redirect: 'manual',
            headers: { 'User-Agent': 'Mozilla/5.0 (FairValue analog photo)', 'Accept': 'image/*' },
            signal: AbortSignal.timeout(10000),
        });
        const type = (response.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
        if (!response.ok || !['image/jpeg', 'image/png', 'image/webp'].includes(type)) {
            return new Response(null, { status: 204 });
        }
        const body = await response.arrayBuffer();
        if (body.byteLength > MAX_IMAGE_BYTES) {
            return new Response(null, { status: 204 });
        }
        return new Response(body, { headers: { 'Content-Type': type, 'Cache-Control': 'no-store' } });
    } catch {
        return new Response(null, { status: 204 });
    }
}
