/*
 * What a browser cannot do by itself: the server part of the site on
 * Cloudflare Workers (worker/index.js) opens listing pages and their photos.
 * Here: the link to it (FV.Server) and the reading of a listing page
 * (ListingParser). No AI is used.
 */
(function () {
    'use strict';

    var FV = window.FV;
    var TOKEN_KEY = 'fairvalue-server-token';
    var DEFAULT_DOMAINS = ['olx.uz', 'uybor.uz', 'realt24.uz', 'domtut.uz'];
    var state = { reachable: false, domains: DEFAULT_DOMAINS.slice(), token: false };

    function ServerError(kind, message) { this.name = 'ServerError'; this.kind = kind; this.message = message || kind; }
    ServerError.prototype = Object.create(Error.prototype);

    /* ------------------------------------------------------------------ */
    /* FV.Server                                                          */
    /* ------------------------------------------------------------------ */

    var S = FV.Server = {
        Error: ServerError,

        /** Asks the server what it can do (before the first page is drawn). */
        load: function () {
            var timer = new Promise(function (resolve) { setTimeout(resolve, 3000); });
            var ask = fetch('api/status', { cache: 'no-store' }).then(function (r) {
                if (!r.ok || !/json/.test(r.headers.get('Content-Type') || '')) return;
                return r.json().then(function (data) {
                    state = {
                        reachable: true, token: !!data.token,
                        domains: Array.isArray(data.domains) && data.domains.length ? data.domains : DEFAULT_DOMAINS.slice()
                    };
                });
            }).catch(function () { /* no server part: a copy opened from files or a plain static server */ });
            return Promise.race([ask, timer]);
        },
        reachable: function () { return state.reachable; },
        /** The access key the server asks for is entered in this browser. */
        unlocked: function () { return !state.token || !!S.token(); },
        needsToken: function () { return state.reachable && state.token; },
        token: function () { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; } },
        setToken: function (value) {
            try { if (value) localStorage.setItem(TOKEN_KEY, value); else localStorage.removeItem(TOKEN_KEY); } catch (e) { /* storage unavailable */ }
        },
        domains: function () { return state.domains; },

        /** PageFetcher::allowed */
        allowed: function (url) {
            var u;
            try { u = new URL(String(url).trim()); } catch (e) { return false; }
            if (['http:', 'https:'].indexOf(u.protocol) < 0 || u.username || u.password || (u.port && ['80', '443'].indexOf(u.port) < 0)) return false;
            var host = u.hostname.toLowerCase();
            return state.domains.some(function (d) { d = String(d).toLowerCase(); return host === d || host.slice(-(d.length + 1)) === '.' + d; });
        },

        request: function (path, init) {
            init = init || {};
            var headers = Object.assign({}, init.headers || {});
            if (S.token()) headers['X-FV-Token'] = S.token();
            if (!state.reachable) return Promise.reject(new ServerError('unreachable'));
            return fetch('api/' + path, Object.assign({}, init, { headers: headers, cache: 'no-store' })).then(function (r) {
                if (r.status === 401) throw new ServerError('token');
                return r.json().catch(function () { throw new ServerError('server', 'HTTP ' + r.status); }).then(function (data) {
                    if (data && data.error && ['api', 'server', 'unavailable', 'token', 'not_found'].indexOf(data.error) >= 0) throw new ServerError(data.error, data.message || data.error);
                    return data;
                });
            }, function () { throw new ServerError('network'); });
        },

        /**
         * PageFetcher::fetch — {url, html}; throws an Error with the message
         * the original shows (InvalidArgumentException / RuntimeException) or
         * a ServerError when the page could not be asked for at all.
         */
        page: function (url) {
            return S.request('page?url=' + encodeURIComponent(url)).then(function (data) {
                if (data.html !== undefined) return { url: data.url, html: data.html };
                var message;
                switch (data.error) {
                    case 'domain': message = FV.__('Only links to these sites are accepted: :sites.', { sites: (data.domains || state.domains).join(', ') }); break;
                    case 'blocked': message = FV.__('The site did not let the server open the page (code :code). Paste the text of the listing below.', { code: data.code }); break;
                    case 'status': message = FV.__('The page could not be opened (code :code).', { code: data.code }); break;
                    case 'redirects': message = FV.__('The page could not be opened (too many redirects).'); break;
                    default: throw new ServerError(data.error || 'network');
                }
                var err = new Error(message);
                err.expected = true;
                throw err;
            });
        },
        /** The photo of a listing as a Blob, or null. */
        image: function (url) {
            if (!state.reachable) return Promise.resolve(null);
            var headers = {};
            if (S.token()) headers['X-FV-Token'] = S.token();
            return fetch('api/image?url=' + encodeURIComponent(url), { headers: headers, cache: 'no-store' }).then(function (r) {
                return r.status === 200 ? r.blob() : null;
            }).then(function (blob) {
                if (!blob || !/^image\/(jpeg|png|webp)$/.test(blob.type)) return null;
                // getimagesizefromstring(): it has to be a picture.
                return new Promise(function (resolve) {
                    var u = URL.createObjectURL(blob), img = new Image();
                    img.onload = function () { URL.revokeObjectURL(u); resolve(img.naturalWidth > 0 ? blob : null); };
                    img.onerror = function () { URL.revokeObjectURL(u); resolve(null); };
                    img.src = u;
                });
            }).catch(function () { return null; });
        },

        /** The message of a failed request, as the original puts the exception's message. */
        reason: function (err) {
            if (err instanceof ServerError) {
                if (err.kind === 'token') return FV.__('The server asks for an access key: enter it on the System page.');
                if (err.kind === 'unreachable' || err.kind === 'network') return FV.__('The server part of the site does not answer.');
                return String(err.message || err.kind);
            }
            return String((err && err.message) || err);
        }
    };
    function dateOnly(value) {
        var t = Date.parse(value);
        return value && !isNaN(t) ? FV.date.format(new Date(t), 'Y-m-d') : null;
    }

    /* ------------------------------------------------------------------ */
    /* ListingParser                                                       */
    /* ------------------------------------------------------------------ */

    var decoder = null;
    /** html_entity_decode */
    function decode(s) {
        s = String(s);
        if (s.indexOf('&') < 0) return s;
        decoder = decoder || document.createElement('textarea');
        decoder.innerHTML = s.replace(/</g, '&lt;');
        return decoder.value;
    }
    function clean(value) {
        if (value === null || value === undefined) return null;
        value = decode(value).replace(/\s+/gu, ' ').trim();
        return value === '' ? null : value.slice(0, 250);
    }
    function isNum(v) { return typeof v === 'number' && isFinite(v); }
    function isList(v) { return Array.isArray(v); }
    function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
    function today() { return FV.date.format(FV.date.clock(), 'Y-m-d'); }

    var L = FV.ListingParser = {
        /** A listing read from its page; missing values are null. */
        parse: function (html, url) {
            var dom = L.dom(html);
            var listing = L.empty(url);
            L.jsonLd(dom).forEach(function (node) { listing = L.merge(listing, L.fromSchema(node, url)); });
            var meta = L.meta(dom);
            if (listing.title === null) listing.title = clean(meta['og:title'] !== undefined ? meta['og:title'] : (firstText(dom, 'h1') !== null ? firstText(dom, 'h1') : firstText(dom, 'title')));
            if (listing.price === null && meta['product:price:amount'] !== undefined) {
                listing.price = L.number(meta['product:price:amount']);
                if (listing.currency === null) listing.currency = L.currency(meta['product:price:currency']);
            }
            if (listing.image === null) {
                var img = meta['og:image'] !== undefined ? meta['og:image'] : (meta['og:image:url'] !== undefined ? meta['og:image:url'] : (meta['twitter:image'] !== undefined ? meta['twitter:image'] : ''));
                listing.image = L.absolute(String(img).trim(), url);
            }
            var description = meta['og:description'] !== undefined ? meta['og:description'] : (meta.description !== undefined ? meta.description : '');
            var text = (listing.title || '') + ' ' + description + ' ' + L.text(html, 20000);
            return L.merge(listing, L.fromText(text));
        },


        empty: function (url) {
            return {
                url: url === undefined ? null : url, title: null, price: null, currency: null, area: null,
                rooms: null, floor: null, floors_total: null, location: null,
                condition: null, wall_material: null, communications: null, listed_at: null, image: null
            };
        },

        /** Fills the gaps of base with values from extra. */
        merge: function (base, extra) {
            base = Object.assign({}, base);
            Object.keys(extra).forEach(function (k) {
                var v = extra[k];
                if ((base[k] === undefined || base[k] === null) && v !== null && v !== undefined && v !== '') base[k] = v;
            });
            return base;
        },

        currency: function (raw) {
            raw = String(raw === null || raw === undefined ? '' : raw).trim().toLowerCase();
            if (raw === '') return null;
            if (['usd', '$', 'у.е.', 'у.е', 'уе', 'y.e.', 'y.e', 'ye', 'u.e.', 'доллар', 'dollar'].indexOf(raw) >= 0) return 'USD';
            if (['uzs', 'sum', 'сум', 'сўм', "so'm", 'so‘m', 'som', 'soʻm'].indexOf(raw) >= 0) return 'UZS';
            return null;
        },

        /** "1 250 000,50" / "1,250,000.50" / "65.4" → number */
        number: function (value) {
            if (isNum(value)) return value;
            value = String(value === null || value === undefined ? '' : value).replace(/[\s  ]/gu, '');
            if (!/\d/.test(value)) return null;
            if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(value)) value = value.replace(/,/g, '');
            value = value.replace(/,/g, '.');
            var m = value.match(/\d+(\.\d+)?/);
            return m ? parseFloat(m[0]) : null;
        },

        /** Labelled parameters and title patterns in Russian, Uzbek (Latin and Cyrillic). */
        fromText: function (text) {
            text = String(text);
            var found = {};
            var patterns = {
                area: [
                    /(?:Общая площадь|Umumiy maydon[i]?|Умумий майдон[и]?)\s*:?\s*(\d+(?:[.,]\d+)?)/iu,
                    /(\d+(?:[.,]\d+)?)\s*(?:м²|м2|m²|m2|кв\.?\s*м|kv\.?\s*m)/iu
                ],
                rooms: [
                    /(?:Количество комнат|Xonalar soni|Хоналар сони)\s*:?\s*(\d+)/iu,
                    /(\d+)\s*[-–]?\s*(?:комн|xonali|хонали)/iu
                ],
                floors_total: [
                    /(?:Этажность(?: дома)?|Uy qavatliligi|Қаватлар сони|Qavatlar soni|Уй қаватлилиги)\s*:?\s*(\d+)/iu,
                    /\b\d+\s*\/\s*(\d+)\s*(?:эт|qavat|қават)/iu,
                    /(\d+)\s*-?\s*(?:этажн|qavatli|қаватли)/iu
                ],
                floor: [
                    /(?:^|[\s,;])(?:Этаж|Qavat|Қават)\s*:\s*(\d+)/iu,
                    /\b(\d+)\s*\/\s*\d+\s*(?:эт|qavat|қават)/iu,
                    /(\d+)\s*-?\s*(?:этаж(?!н)|qavat(?!li)|қават(?!ли))/iu
                ]
            };
            Object.keys(patterns).forEach(function (key) {
                for (var i = 0; i < patterns[key].length; i++) {
                    var m = text.match(patterns[key][i]);
                    if (m) { found[key] = key === 'area' ? L.number(m[1]) : parseInt(m[1], 10); break; }
                }
            });
            if (found.area !== undefined && (found.area < 5 || found.area > 100000)) delete found.area;

            // The first price with a currency is the price of the listing (similar offers come later on the page).
            var m = text.match(/(\d[\d\s  ]{2,}(?:[.,]\d+)?)\s*(у\.\s?е\.?|y\.\s?e\.?|\$|USD|сум|сўм|so['‘’ʻ]?m|UZS)(?![a-zа-яё])/iu)
                || text.match(/(\$|USD)\s*(\d[\d\s  ]{2,}(?:[.,]\d+)?)/iu);
            if (m) {
                var first = /^\d+$/.test(m[1].replace(/[   ,.]/g, ''));
                var amount = first ? m[1] : m[2], unit = first ? m[2] : m[1];
                var price = L.number(amount);
                var currency = L.currency(unit.replace(/ /g, '')) || (/^(у|y)/iu.test(unit) ? 'USD' : 'UZS');
                if (price !== null && price >= 100) { found.price = price; found.currency = currency; }
            }

            var date = L.date(text);
            if (date) found.listed_at = date;

            var labels = {
                location: '(?:Местоположение|Расположение|Joylashuv|Manzil|Жойлашув|Манзил)',
                wall_material: '(?:Материал стен|Тип строения|Qurilish turi|Devor materiali|Қурилиш тури|Девор материали)',
                condition: "(?:Ремонт|Состояние|Ta'mir|Ta‘mir|Taʼmir|Holati|Таъмир|Ҳолати)"
            };
            Object.keys(labels).forEach(function (key) {
                // "Ремонт: Евроремонт" on one line, or the label and the value on two lines (pasted page text).
                var lm = text.match(new RegExp('(?:^|\\n)\\s*' + labels[key] + '\\s*:\\s*([^\\n:]{2,80})(?:\\n|$)', 'iu'))
                    || text.match(new RegExp('(?:^|\\n)\\s*' + labels[key] + '\\s*:?\\s*\\n\\s*([^\\n:]{2,80})(?:\\n|$)', 'iu'));
                if (lm) found[key] = clean(lm[1]);
            });
            return found;
        },

        /** The date a listing was published: "Опубликовано 12 августа 2026 г.", "12-avgust 2026", "Сегодня в 10:15". */
        date: function (text) {
            var months = [
                ['январ', 1], ['феврал', 2], ['март', 3], ['апрел', 4], ['ма[яй]', 5], ['июн', 6], ['июл', 7], ['август', 8], ['сентябр', 9], ['октябр', 10], ['ноябр', 11], ['декабр', 12],
                ['yanvar', 1], ['fevral', 2], ['mart', 3], ['aprel', 4], ['may', 5], ['iyun', 6], ['iyul', 7], ['avgust', 8], ['sentyabr', 9], ['oktyabr', 10], ['noyabr', 11], ['dekabr', 12]
            ];
            for (var i = 0; i < months.length; i++) {
                var m = text.match(new RegExp('(\\d{1,2})\\s*[-–]?\\s*' + months[i][0] + '[а-яa-z]*\\.?\\s+(20\\d{2})', 'iu'));
                if (m) {
                    var d = parseInt(m[1], 10), mo = months[i][1], y = parseInt(m[2], 10);
                    var probe = new Date(y, mo - 1, d);
                    if (probe.getFullYear() === y && probe.getMonth() === mo - 1 && probe.getDate() === d) {
                        var date = y + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0');
                        return date <= today() ? date : null;
                    }
                }
            }
            if (/(?:Сегодня|Bugun|Бугун)\s*(?:в|soat)?\s*\d{1,2}:\d{2}/iu.test(text)) return today();
            if (/(?:Вчера|Kecha|Кеча)\s*(?:в|soat)?\s*\d{1,2}:\d{2}/iu.test(text)) {
                var y1 = FV.date.clock(); y1 = new Date(y1.getFullYear(), y1.getMonth(), y1.getDate() - 1);
                return FV.date.format(y1, 'Y-m-d');
            }
            return null;
        },

        fromSchema: function (node, url) {
            var offer = node.offers !== undefined ? node.offers : {};
            if (isList(offer) && offer.length) offer = offer[0];
            if (!isObj(offer)) offer = {};
            var spec = isObj(offer.priceSpecification) ? offer.priceSpecification : {};
            var item = isObj(node.itemOffered) ? node.itemOffered : {};
            var pick = function () { for (var i = 0; i < arguments.length; i++) if (arguments[i] !== undefined && arguments[i] !== null) return arguments[i]; return null; };
            var price = pick(offer.price, offer.lowPrice, spec.price, node.price);
            var currency = pick(offer.priceCurrency, spec.priceCurrency, node.priceCurrency);
            var size = pick(node.floorSize, item.floorSize);
            var area = isObj(size) ? pick(size.value) : size;
            var address = pick(node.address, item.address);
            if (isObj(address)) {
                address = [address.addressRegion, address.addressLocality, address.streetAddress].filter(function (v) { return typeof v === 'string' && v !== ''; }).join(', ');
            }
            var rooms = pick(node.numberOfRooms, item.numberOfRooms);
            var posted = pick(node.datePosted, offer.availabilityStarts);
            var image = pick(node.image, item.image);
            if (isList(image)) {
                image = image.length ? image[0] : null;
                image = isObj(image) ? pick(image.url, image.contentUrl) : image;
            } else if (isObj(image)) {
                image = null;
            }
            if (isObj(node.image)) image = pick(node.image.url, node.image.contentUrl);
            return {
                title: typeof node.name === 'string' ? clean(node.name) : null,
                price: price !== null ? L.number(price) : null,
                currency: L.currency(typeof currency === 'string' ? currency : null),
                area: area !== null ? L.number(area) : null,
                rooms: rooms !== null && FV.isNumeric(rooms) ? parseInt(rooms, 10) : null,
                location: typeof address === 'string' && address !== '' ? clean(address) : null,
                listed_at: typeof posted === 'string' ? dateOnly(posted) : null,
                image: typeof image === 'string' ? L.absolute(image.trim(), url) : null
            };
        },

        /** schema.org nodes that describe something for sale */
        jsonLd: function (dom) {
            var nodes = [];
            dom.querySelectorAll('script[type="application/ld+json"]').forEach(function (script) {
                var data;
                try { data = JSON.parse(String(script.textContent).trim()); } catch (e) { return; }
                if (data === null || typeof data !== 'object') return;
                var stack = isList(data) ? data.slice() : [data];
                while (stack.length) {
                    var node = stack.shift();
                    if (!isObj(node)) continue;
                    if (isList(node['@graph'])) stack.push.apply(stack, node['@graph']);
                    if (node.offers !== undefined || node.floorSize !== undefined || node.price !== undefined) nodes.push(node);
                }
            });
            return nodes;
        },

        meta: function (dom) {
            var meta = {};
            dom.querySelectorAll('meta[content]').forEach(function (tag) {
                var key = String(tag.getAttribute('property') || tag.getAttribute('name') || '').toLowerCase();
                if (key !== '' && meta[key] === undefined) meta[key] = tag.getAttribute('content');
            });
            return meta;
        },

        text: function (html, limit) {
            html = String(html).replace(/<(script|style|noscript|svg|template)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ');
            html = html.replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr|\/dt|\/dd|\/section|\/article)\b[^>]*>/gi, '\n');
            var text = decode(html.replace(/<!--[\s\S]*?-->/g, '').replace(/<\/?[a-z!][^>]*>/gi, ''));
            text = text.replace(/[ \t ]+/gu, ' ').replace(/\s*\n\s*/gu, '\n');
            return text.trim().slice(0, limit);
        },

        dom: function (html) { return new DOMParser().parseFromString(String(html), 'text/html'); },

        absolute: function (href, base) {
            href = String(href || '');
            if (href === '' || href.charAt(0) === '#' || /^(javascript|mailto|tel):/i.test(href)) return null;
            var cut = function (s) { var i = s.indexOf('#'); return i < 0 ? s : s.slice(0, i); };
            if (/^https?:\/\//i.test(href)) return cut(href);
            var p;
            try { p = new URL(base); } catch (e) { return null; }
            if (href.slice(0, 2) === '//') return p.protocol + cut(href);
            var origin = p.protocol + '//' + p.hostname;
            if (href.charAt(0) === '/') return origin + cut(href);
            var dir = p.pathname ? p.pathname.replace(/\/[^/]*$/, '/') : '/';
            return origin + dir + cut(href);
        }
    };

    function firstText(dom, selector) {
        var node = dom.querySelector(selector);
        return node ? clean(node.textContent) : null;
    }
})();
