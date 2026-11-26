"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.isPrivateIp = isPrivateIp;
exports.hostAllowed = hostAllowed;
exports.validateUrl = validateUrl;
exports.validateImage = validateImage;
exports.checkLink = checkLink;
const promises_1 = __importDefault(require("dns/promises"));
const net_1 = __importDefault(require("net"));
const https_1 = __importDefault(require("https"));
const http_1 = __importDefault(require("http"));
const db_1 = require("./db");
function isPrivateIp(ip) {
    if (net_1.default.isIPv4(ip)) {
        const [a, b] = ip.split('.').map(Number);
        return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
    }
    if (net_1.default.isIPv6(ip)) {
        const l = ip.toLowerCase();
        return l === '::1' || l === '::' || l.startsWith('fc') || l.startsWith('fd') || l.startsWith('fe80') || l.startsWith('::ffff:');
    }
    return true;
}
function hostAllowed(db, host) {
    if ((0, db_1.getSetting)(db, 'allow_any_domain', 'false') === 'true')
        return true;
    let list = [];
    try {
        list = JSON.parse((0, db_1.getSetting)(db, 'allowed_domains', '[]'));
    }
    catch { /* ignore */ }
    const h = host.toLowerCase();
    return list.some((d) => h === d || h.endsWith('.' + d));
}
/** Validates an admin-supplied URL. Returns an error string or null. */
function validateUrl(db, raw) {
    let u;
    try {
        u = new URL(raw);
    }
    catch {
        return 'Invalid URL';
    }
    if (u.protocol !== 'https:')
        return 'Only https:// URLs are allowed';
    if (u.username || u.password)
        return 'URLs with embedded credentials are not allowed';
    if (net_1.default.isIP(u.hostname.replace(/^\[|\]$/g, '')))
        return 'IP-address URLs are not allowed';
    if (!u.hostname.includes('.'))
        return 'Invalid host';
    if (!hostAllowed(db, u.hostname))
        return `Domain "${u.hostname}" is not in the allowed software sources list. Add it in Admin → Settings → Allowed domains if it is the publisher's official site.`;
    return null;
}
function validateImage(v, maxBytes) {
    if (!v)
        return null;
    if (v.startsWith('data:')) {
        const m = /^data:image\/(png|jpeg|webp|gif);base64,([A-Za-z0-9+/=]+)$/.exec(v);
        if (!m)
            return 'Images must be PNG, JPEG, WebP or GIF';
        if (Math.floor((m[2].length * 3) / 4) > maxBytes)
            return `Image too large (max ${Math.round(maxBytes / 1024)} KB)`;
        return null;
    }
    try {
        if (new URL(v).protocol !== 'https:')
            return 'Image URL must be https';
    }
    catch {
        return 'Invalid image URL';
    }
    return null;
}
/** Reachability check with SSRF protection (resolves DNS and rejects private ranges). */
async function checkLink(rawUrl, timeoutMs = 10000) {
    let u;
    try {
        u = new URL(rawUrl);
    }
    catch {
        return { ok: false, code: null, error: 'Invalid URL' };
    }
    if (u.protocol !== 'https:')
        return { ok: false, code: null, error: 'Not https' };
    try {
        const addrs = await promises_1.default.lookup(u.hostname, { all: true });
        if (!addrs.length || addrs.some((a) => isPrivateIp(a.address)))
            return { ok: false, code: null, error: 'Blocked address' };
    }
    catch (e) {
        return { ok: false, code: null, error: 'DNS: ' + (e.code || e.message) };
    }
    const attempt = (method) => new Promise((resolve) => {
        const req = https_1.default.request(u, { method, timeout: timeoutMs, headers: { 'User-Agent': 'AhmedSoftwareHub-LinkChecker/1.0', Range: 'bytes=0-0' } }, (res) => {
            const code = res.statusCode ?? 0;
            res.resume();
            resolve({ ok: code >= 200 && code < 400, code });
        });
        req.on('timeout', () => { req.destroy(); resolve({ ok: false, code: null, error: 'Timeout' }); });
        req.on('error', (e) => resolve({ ok: false, code: null, error: e.code || e.message }));
        req.end();
    });
    let r = await attempt('HEAD');
    // Some servers reject HEAD / Range; retry with GET and treat 401/403/405 as reachable-but-restricted → still report code.
    if (!r.ok)
        r = await attempt('GET');
    return r;
}
void http_1.default;
