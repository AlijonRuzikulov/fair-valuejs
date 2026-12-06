/*
 * The server part of Fair Value on Cloudflare Workers: what the original
 * Laravel server does and a browser cannot.
 *
 *   GET  /api/status          what this server can do
 *   GET  /api/page?url=…      a listing page (PageFetcher: only the listing sites)
 *   GET  /api/image?url=…     the photo of a listing (AnalogPhoto::download)
 *   POST /api/ai/extract      sale offers described on a page (ClaudeListingAi::extract)
 *   POST /api/ai/search       addresses of similar listings (ClaudeListingAi::search)
 *   POST /api/ai/documents    data read from scans of documents (ClaudeDocumentAi::read)
 *
 * Everything else is the site itself (static assets).
 *
 * Settings (Cloudflare → Workers → fair-valuejs → Settings → Variables and Secrets):
 *   ANTHROPIC_API_KEY  secret; without it the AI parts stay off, as in the original without a key
 *   ANTHROPIC_MODEL    default claude-opus-5-5
 *   ANALOG_DOMAINS     default olx.uz,uybor.uz,realt24.uz,domtut.uz
 *   AI_DOCUMENTS       "false" turns reading documents off
 *   ACCESS_TOKEN       secret; when set, /api/* answers only requests that carry it
 *                      (entered once per browser on the System page)
 */

const DEFAULT_DOMAINS = 'olx.uz,uybor.uz,realt24.uz,domtut.uz';
const API = 'https://api.anthropic.com/v1/messages';
const API_VERSION = '2026-10-21';
// Routes a declined request to a substitute model on the server side.
const BETAS = 'server-side-fallback-2026-07-01';
const MAX_PAGE_BYTES = 5_000_000;
const MAX_IMAGE_BYTES = 4_000_000;
const MAX_REDIRECTS = 3;
const COMMUNICATIONS = ['electricity', 'gas', 'water', 'sewerage', 'heating', 'hot_water'];
const DOCUMENT_KINDS = ['id_card', 'passport', 'cadastral_extract', 'technical_passport', 'contract', 'photo', 'other'];
const PERSON = ['last_name', 'first_name', 'middle_name', 'birth_date', 'pinfl', 'passport_series', 'passport_number', 'passport_issued_by', 'passport_issued_at', 'address'];
const VEHICLE_TEXT = ['brand', 'model', 'color', 'plate_number', 'vin', 'engine_number', 'chassis_number', 'body_type', 'fuel_type', 'tech_passport', 'owner_name'];

const EXTRACT_SYSTEM = `You read real-estate sale listings from Uzbek listing sites (OLX.uz, Uybor.uz and similar) for a licensed appraiser.
The page text is given in Uzbek (Latin or Cyrillic) or Russian. Return every property offered FOR SALE on the page:
one item for a single listing page, every listing card for a page of search results. Skip rentals ("аренда", "ijara", "сдается").
Copy values exactly as the page states them; use null when a value is not on the page. Never estimate or invent values.
price: the asking price as a number; currency: "USD" for $, у.е., y.e. or USD, "UZS" for сум/so'm.
area_m2: total area in square metres (not living or kitchen area); for land plots in sotix (сотка) multiply by 100.
url: the address of the listing itself (from the links list for search results), or null if it is the page itself.
location: district and city as written, e.g. "Chilonzor tumani, Toshkent". listed_at: YYYY-MM-DD or null.
condition: the repair state if stated (e.g. "euro repair", "needs repair"), else null.
wall_material: the building's wall material if stated (e.g. "brick", "panel", "monolith"), else null.
communications: the engineering communications the listing states (electricity, gas, water, sewerage, heating, hot_water),
or null when the listing does not say.`;

const SEARCH_SYSTEM = `You help a licensed appraiser in Uzbekistan find comparable properties currently offered for sale.
Use web search to find individual sale listings on the allowed sites that match the object as closely as possible:
same city and district (or a neighbouring one), the same type of property, similar area and number of rooms.
Search in Uzbek and in Russian. Prefer pages of single listings over category pages, and recent listings over old ones.
Finish with the addresses of the best listings, one URL per line, the closest matches first. Never make up an address.`;

const DOCUMENTS_SYSTEM = `You read documents for a licensed real-estate appraiser in Uzbekistan. The files are scans or phone photos of:
- an ID card or biometric passport of the Republic of Uzbekistan (front and back; the back has the personal number, PINFL, 14 digits);
- an extract from the state register of rights to real estate ("Davlat Reyestridan KO'CHIRMA", issued by the Cadastre Agency);
- a technical (cadastral) passport, a purchase or gift contract, or another document;
- the registration certificate of a vehicle ("Transport vositasini qayd etish guvohnomasi", the "texpasport"), front and back.
Copy every value exactly as the document shows it. Use null for anything that is not visible or not readable. Never guess.
person: the owner of the property / the holder of the ID document. Names in Latin letters as printed on the ID card
(last_name = surname, first_name = given name, middle_name = patronymic). Dates as YYYY-MM-DD.
passport_series: the two letters (e.g. "AE"); passport_number: the 7 digits; passport_issued_by: the issuing authority as printed.
property: from the extract or the technical passport. cadastral_number exactly with colons (e.g. "11:20:01:08:01:0079:0001:051").
address: a clean address in Uzbek Latin (region, city or district, street, house, flat), even if the document mixes Russian and Uzbek;
region and district separately (e.g. "Toshkent viloyati", "Chirchiq shahri"). Areas in square metres as numbers; built_up_area is the area under the building ("qurilish osti maydoni").
rights_basis: the document that establishes the right, as written (e.g. "notarial idoraning 27.10.2025 yildagi ... son oldi-sotdi shartnomasi").
encumbrances: mortgage, arrest or other restrictions as written, or null if the field is empty.
vehicle: from the registration certificate only, otherwise all null. brand and model separately (e.g. "Chevrolet", "Cobalt");
year_made as a number; plate_number as printed without spaces (e.g. "01A123BC"); vin is the body (VIN) number;
engine_volume in cubic centimetres as printed (e.g. 1485); fuel_type as printed; tech_passport is the series and number of the certificate (e.g. "AAF 1234567");
owner_name as printed.
documents: for every file (numbered from 0 in the order given) say what it is (technical_passport also for a vehicle's registration certificate).`;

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
                case 'POST /api/ai/extract': return await extract(env, await request.json());
                case 'POST /api/ai/search': return await search(env, await request.json());
                case 'POST /api/ai/documents': return await documents(env, await request.json());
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

function aiAvailable(env) {
    return !!env.ANTHROPIC_API_KEY;
}

function status(env) {
    return json({
        ai: aiAvailable(env),
        documents: aiAvailable(env) && String(env.AI_DOCUMENTS || 'true') !== 'false',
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

/* ------------------------------------------------------------------ */
/* AI                                                                  */
/* ------------------------------------------------------------------ */

async function claude(env, body) {
    const response = await fetch(API, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'x-api-key': env.ANTHROPIC_API_KEY,
            'anthropic-version': API_VERSION,
            'anthropic-beta': BETAS,
        },
        body: JSON.stringify({ model: env.ANTHROPIC_MODEL || 'claude-opus-5-5', max_tokens: 16000, fallbacks: 'default', ...body }),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data) {
        const message = (data && data.error && data.error.message) || ('HTTP ' + response.status);
        throw new ApiError(message);
    }
    return data;
}

class ApiError extends Error {}

/** Errors of the AI service as the original reports them. */
async function guarded(run) {
    try {
        return await run();
    } catch (e) {
        if (e instanceof ApiError) return json({ error: 'api', message: e.message.slice(0, 300) }, 502);
        throw e;
    }
}

function textOf(message) {
    const block = (message.content || []).find((b) => b.type === 'text');
    return block ? block.text : null;
}

const nullable = (type) => ({ anyOf: [{ type }, { type: 'null' }] });
const object = (fields) => ({ type: 'object', properties: fields, required: Object.keys(fields), additionalProperties: false });
const fill = (keys, value) => Object.fromEntries(keys.map((k) => [k, value]));

function listingSchema() {
    return object({
        listings: {
            type: 'array',
            items: object({
                url: nullable('string'),
                title: nullable('string'),
                price: nullable('number'),
                currency: { anyOf: [{ type: 'string', enum: ['USD', 'UZS'] }, { type: 'null' }] },
                area_m2: nullable('number'),
                rooms: nullable('integer'),
                floor: nullable('integer'),
                floors_total: nullable('integer'),
                location: nullable('string'),
                condition: nullable('string'),
                wall_material: nullable('string'),
                communications: { anyOf: [{ type: 'array', items: { type: 'string', enum: COMMUNICATIONS } }, { type: 'null' }] },
                listed_at: nullable('string'),
            }),
        },
    });
}

function documentsSchema() {
    return object({
        documents: { type: 'array', items: object({ file: { type: 'integer' }, kind: { type: 'string', enum: DOCUMENT_KINDS } }) },
        person: object(fill(PERSON, nullable('string'))),
        property: object({
            ...fill(['cadastral_number', 'object_type', 'name', 'address', 'region', 'district', 'owner_name', 'share', 'rights_type', 'registration_date', 'rights_basis', 'encumbrances'], nullable('string')),
            ...fill(['total_area', 'living_area', 'useful_area', 'land_area', 'built_up_area'], nullable('number')),
            ...fill(['floors_total', 'floor', 'rooms', 'year_built'], nullable('integer')),
        }),
        vehicle: object({ ...fill(VEHICLE_TEXT, nullable('string')), year_made: nullable('integer'), engine_volume: nullable('number') }),
        notes: nullable('string'),
    });
}

/** ClaudeListingAi::extract — the listings as the AI returns them (the browser cleans them). */
async function extract(env, input) {
    if (!aiAvailable(env)) return json({ error: 'unavailable' }, 503);
    const digest = String((input && input.digest) || '').slice(0, 60000);
    return guarded(async () => {
        const message = await claude(env, {
            system: EXTRACT_SYSTEM,
            messages: [{ role: 'user', content: digest }],
            output_config: { effort: 'low', format: { type: 'json_schema', schema: listingSchema() } },
        });
        if (message.stop_reason === 'refusal') return json({ error: 'refusal' });
        if (message.stop_reason === 'max_tokens') return json({ error: 'too_long' });
        const text = textOf(message);
        const data = text ? JSON.parse(text) : null;
        return json({ listings: (data && Array.isArray(data.listings)) ? data.listings : [] });
    });
}

/** ClaudeListingAi::search — the model's own ranking first, then the other search results. */
async function search(env, input) {
    if (!aiAvailable(env)) return json({ error: 'unavailable' }, 503);
    const sites = domains(env);
    const messages = [{ role: 'user', content: String((input && input.text) || '').slice(0, 4000) }];
    const found = [];
    const listed = [];
    return guarded(async () => {
        // A server-side search loop can pause; it resumes from the same turn.
        for (let turn = 0; turn < 3; turn++) {
            const message = await claude(env, {
                system: SEARCH_SYSTEM,
                messages,
                tools: [{
                    type: 'web_search_20260209',
                    name: 'web_search',
                    max_uses: 5,
                    allowed_domains: sites,
                    user_location: { type: 'approximate', country: 'UZ', timezone: 'Asia/Tashkent' },
                }],
                output_config: { effort: 'low' },
            });
            for (const block of message.content || []) {
                if (block.type === 'web_search_tool_result' && Array.isArray(block.content)) {
                    for (const result of block.content) if (result && result.url) found.push(result.url);
                }
                if (block.type === 'text') {
                    listed.push(...(block.text.match(/https?:\/\/[^\s<>"')\]]+/gu) || []));
                }
            }
            if (message.stop_reason !== 'pause_turn') {
                if (message.stop_reason === 'refusal') return json({ error: 'refusal' });
                break;
            }
            messages.push({ role: 'assistant', content: message.content });
        }
        const urls = [...new Set([...listed, ...found].map((u) => u.replace(/[.,;]+$/, '')))];
        return json({ urls: urls.filter((u) => allowed(env, u)) });
    });
}

/** ClaudeDocumentAi::read — the data as the AI returns it (the browser cleans it). */
async function documents(env, input) {
    if (!aiAvailable(env) || String(env.AI_DOCUMENTS || 'true') === 'false') return json({ error: 'unavailable' }, 503);
    const files = (Array.isArray(input && input.files) ? input.files : []).slice(0, 6);
    const content = [];
    files.forEach((file, i) => {
        const mime = String(file.mime || '');
        content.push({ type: 'text', text: `File ${i}: ${String(file.name || '')}` });
        content.push(mime === 'application/pdf'
            ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: String(file.data || '') } }
            : { type: 'image', source: { type: 'base64', media_type: mime === 'image/png' ? 'image/png' : 'image/jpeg', data: String(file.data || '') } });
    });
    content.push({ type: 'text', text: 'Read these documents and return their data.' });
    return guarded(async () => {
        const message = await claude(env, {
            system: DOCUMENTS_SYSTEM,
            messages: [{ role: 'user', content }],
            output_config: { effort: 'medium', format: { type: 'json_schema', schema: documentsSchema() } },
        });
        if (message.stop_reason === 'refusal') return json({ error: 'refusal' });
        if (message.stop_reason === 'max_tokens') return json({ error: 'incomplete' });
        const text = textOf(message);
        let data = null;
        try { data = text ? JSON.parse(text) : null; } catch { data = null; }
        return data && typeof data === 'object' ? json({ data }) : json({ error: 'unreadable' });
    });
}
