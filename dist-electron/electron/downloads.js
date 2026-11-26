"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DownloadManager = void 0;
exports.hashFile = hashFile;
const https_1 = __importDefault(require("https"));
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const crypto_1 = __importDefault(require("crypto"));
const promises_1 = __importDefault(require("dns/promises"));
const events_1 = require("events");
const security_1 = require("../server/src/security");
const safeName = (n) => n.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/^\.+/, '').slice(0, 150) || 'download.bin';
class DownloadManager extends events_1.EventEmitter {
    histFile;
    opts;
    items = new Map();
    reqs = new Map();
    hashers = new Map();
    constructor(histFile, opts) {
        super();
        this.histFile = histFile;
        this.opts = opts;
        try {
            for (const i of JSON.parse(fs_1.default.readFileSync(histFile, 'utf8'))) {
                // Anything that was in flight when the app closed becomes a paused, resumable item.
                if (['downloading', 'queued', 'verifying'].includes(i.status)) {
                    i.status = 'paused';
                    i.speed = 0;
                    i.eta = null;
                }
                this.items.set(i.id, i);
            }
        }
        catch { /* first run */ }
    }
    save() { try {
        fs_1.default.writeFileSync(this.histFile, JSON.stringify([...this.items.values()].slice(-500)));
    }
    catch { /* ignore */ } }
    emitItem(i) { this.emit('update', { ...i }); }
    list() { return [...this.items.values()].map((i) => ({ ...i })).reverse(); }
    setOptions(o) { Object.assign(this.opts, o); this.pump(); }
    add(p) {
        const u = new URL(p.url);
        if (u.protocol !== 'https:')
            throw new Error('Only HTTPS downloads are allowed');
        const dir = this.opts.dir;
        fs_1.default.mkdirSync(dir, { recursive: true });
        const base = safeName(decodeURIComponent(path_1.default.basename(u.pathname)) || `${p.name}-${p.version}.bin`);
        let fileName = base;
        let n = 1;
        while (fs_1.default.existsSync(path_1.default.join(dir, fileName)) || [...this.items.values()].some((x) => x.filePath === path_1.default.join(dir, fileName) && !['failed', 'cancelled'].includes(x.status))) {
            const e = path_1.default.extname(base);
            fileName = `${path_1.default.basename(base, e)} (${n++})${e}`;
        }
        const item = { id: crypto_1.default.randomUUID(), serverDownloadId: p.serverDownloadId, softwareId: p.softwareId, name: p.name, version: p.version, url: p.url, sha256: p.sha256?.toLowerCase() ?? null,
            fileName, dir, filePath: path_1.default.join(dir, fileName), status: 'queued', received: 0, total: null, speed: 0, eta: null, resumable: false, createdAt: new Date().toISOString() };
        this.items.set(item.id, item);
        this.emitItem(item);
        this.save();
        this.pump();
        return item;
    }
    active() { return [...this.items.values()].filter((i) => i.status === 'downloading' || i.status === 'verifying').length; }
    pump() {
        for (const i of this.items.values()) {
            if (this.active() >= Math.max(1, this.opts.maxConcurrent))
                break;
            if (i.status === 'queued')
                this.start(i);
        }
    }
    pause(id) { const i = this.items.get(id); const r = this.reqs.get(id); if (i?.status === 'downloading' && r) {
        r.stop = 'pause';
        r.req.destroy();
    }
    else if (i?.status === 'queued') {
        i.status = 'paused';
        this.emitItem(i);
        this.save();
    } }
    resume(id) { const i = this.items.get(id); if (i && ['paused', 'failed'].includes(i.status)) {
        i.status = 'queued';
        i.error = undefined;
        this.emitItem(i);
        this.pump();
    } }
    retry(id) {
        const i = this.items.get(id);
        if (!i || !['failed', 'cancelled'].includes(i.status))
            return;
        if (i.status === 'cancelled' || !i.resumable) {
            this.removePart(i);
            i.received = 0;
            this.hashers.delete(id);
        }
        i.status = 'queued';
        i.error = undefined;
        this.emitItem(i);
        this.pump();
    }
    cancel(id) {
        const i = this.items.get(id);
        if (!i)
            return;
        const r = this.reqs.get(id);
        if (r) {
            r.stop = 'cancel';
            r.req.destroy();
        }
        else if (['queued', 'paused', 'failed'].includes(i.status)) {
            this.removePart(i);
            i.status = 'cancelled';
            this.emitItem(i);
            this.save();
            this.pump();
        }
    }
    removePart(i) { try {
        fs_1.default.rmSync(i.filePath + '.part', { force: true });
    }
    catch { /* ignore */ } }
    clearHistory() {
        for (const [id, i] of this.items)
            if (['completed', 'failed', 'cancelled'].includes(i.status))
                this.items.delete(id);
        this.save();
        this.emit('cleared');
    }
    remove(id) { const i = this.items.get(id); if (i && ['completed', 'failed', 'cancelled'].includes(i.status)) {
        this.items.delete(id);
        this.save();
        this.emit('cleared');
    } }
    async start(i, redirects = 0, url = i.url) {
        i.status = 'downloading';
        i.error = undefined;
        i.speed = 0;
        this.emitItem(i);
        const part = i.filePath + '.part';
        let startAt = 0;
        try {
            startAt = fs_1.default.existsSync(part) ? fs_1.default.statSync(part).size : 0;
        }
        catch {
            startAt = 0;
        }
        if (startAt && !i.resumable)
            startAt = 0;
        const u = new URL(url);
        try {
            const addrs = await promises_1.default.lookup(u.hostname, { all: true });
            if (!addrs.length || (!this.opts.allowPrivate && addrs.some((a) => (0, security_1.isPrivateIp)(a.address))))
                throw new Error('Blocked: address is not public');
        }
        catch (e) {
            return this.fail(i, e.message || 'DNS error');
        }
        const headers = { 'User-Agent': 'AhmedSoftwareHub/1.0', Accept: '*/*' };
        if (startAt > 0)
            headers.Range = `bytes=${startAt}-`;
        const state = { req: null, stop: null, res: undefined };
        const req = https_1.default.get(u, { headers, timeout: 30000 }, (res) => {
            state.res = res;
            const code = res.statusCode ?? 0;
            if ([301, 302, 303, 307, 308].includes(code) && res.headers.location) {
                res.resume();
                this.reqs.delete(i.id);
                if (redirects >= 5)
                    return this.fail(i, 'Too many redirects');
                let next;
                try {
                    next = new URL(res.headers.location, u);
                }
                catch {
                    return this.fail(i, 'Bad redirect');
                }
                if (next.protocol !== 'https:')
                    return this.fail(i, 'Redirect to non-HTTPS blocked');
                return void this.start(i, redirects + 1, next.toString());
            }
            if (code !== 200 && code !== 206) {
                res.resume();
                return this.fail(i, `Server responded with HTTP ${code}`);
            }
            const resumed = code === 206 && startAt > 0;
            if (!resumed)
                startAt = 0;
            const len = Number(res.headers['content-length']);
            i.total = Number.isFinite(len) && len > 0 ? len + startAt : null;
            i.resumable = res.headers['accept-ranges'] === 'bytes' || code === 206;
            i.received = startAt;
            const ws = fs_1.default.createWriteStream(part, { flags: resumed ? 'a' : 'w' });
            const hasher = crypto_1.default.createHash('sha256');
            let hashValid = true;
            if (resumed) { // re-hash existing bytes so integrity check stays correct after resume
                hashValid = false;
            }
            let windowBytes = 0;
            let windowStart = Date.now();
            let lastEmit = 0;
            res.on('data', (chunk) => {
                ws.write(chunk);
                if (hashValid)
                    hasher.update(chunk);
                i.received += chunk.length;
                windowBytes += chunk.length;
                const now = Date.now();
                if (now - windowStart >= 1000) {
                    i.speed = (windowBytes * 1000) / (now - windowStart);
                    windowBytes = 0;
                    windowStart = now;
                    i.eta = i.total && i.speed > 0 ? Math.round((i.total - i.received) / i.speed) : null;
                }
                if (now - lastEmit > 250) {
                    lastEmit = now;
                    this.emitItem(i);
                }
                const limit = this.opts.speedLimitKBps * 1024;
                if (limit > 0) {
                    const elapsed = (now - windowStart) / 1000 || 0.001;
                    if (windowBytes / elapsed > limit) {
                        res.pause();
                        setTimeout(() => res.resume(), Math.max(20, (windowBytes / limit - elapsed) * 1000));
                    }
                }
            });
            res.on('end', () => ws.end(async () => {
                this.reqs.delete(i.id);
                if (i.total && i.received < i.total)
                    return this.fail(i, 'Connection closed before the download finished');
                await this.finalize(i, part, hashValid ? hasher.digest('hex') : null);
            }));
            res.on('error', () => ws.end());
            res.on('aborted', () => ws.end());
            state.res = res;
        });
        state.req = req;
        this.reqs.set(i.id, state);
        req.on('timeout', () => req.destroy(new Error('Connection timed out')));
        req.on('close', () => {
            const s = this.reqs.get(i.id);
            if (!s || s.req !== req)
                return;
            this.reqs.delete(i.id);
            if (i.status !== 'downloading')
                return;
            if (s.stop === 'pause') {
                i.status = 'paused';
                i.speed = 0;
                i.eta = null;
                this.emitItem(i);
                this.save();
                this.pump();
            }
            else if (s.stop === 'cancel') {
                this.removePart(i);
                i.status = 'cancelled';
                i.speed = 0;
                this.emitItem(i);
                this.save();
                this.pump();
            }
        });
        req.on('error', (e) => {
            const s = this.reqs.get(i.id);
            if (s?.stop)
                return; // intentional
            this.reqs.delete(i.id);
            if (i.status === 'downloading')
                this.fail(i, e.code === 'ENOTFOUND' || e.code === 'ECONNREFUSED' || e.code === 'ETIMEDOUT' ? 'Network problem: check your internet connection' : e.message);
        });
    }
    async finalize(i, part, liveHash) {
        try {
            i.status = 'verifying';
            this.emitItem(i);
            let digest = liveHash;
            if (!digest && i.sha256)
                digest = await hashFile(part); // resumed download: hash the whole file
            if (i.sha256) {
                i.hashOk = digest === i.sha256;
                if (!i.hashOk) {
                    this.removePart(i);
                    i.received = 0;
                    return this.fail(i, 'SHA-256 mismatch: the file was deleted because it does not match the published hash', true);
                }
            }
            else
                i.hashOk = null;
            fs_1.default.renameSync(part, i.filePath);
            i.status = 'completed';
            i.speed = 0;
            i.eta = 0;
            i.finishedAt = new Date().toISOString();
            this.emitItem(i);
            this.save();
            this.pump();
        }
        catch (e) {
            this.fail(i, e.message);
        }
    }
    fail(i, msg, final = false) {
        i.status = 'failed';
        i.error = msg;
        i.speed = 0;
        i.eta = null;
        i.finishedAt = new Date().toISOString();
        if (final)
            i.resumable = false;
        this.emitItem(i);
        this.save();
        this.pump();
    }
}
exports.DownloadManager = DownloadManager;
function hashFile(p) {
    return new Promise((resolve, reject) => { const h = crypto_1.default.createHash('sha256'); fs_1.default.createReadStream(p).on('data', (d) => h.update(d)).on('end', () => resolve(h.digest('hex'))).on('error', reject); });
}
