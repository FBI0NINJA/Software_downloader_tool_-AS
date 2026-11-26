import https from 'https';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import dns from 'dns/promises';
import { EventEmitter } from 'events';
import { isPrivateIp } from '../server/src/security';

export type DlStatus = 'queued' | 'downloading' | 'paused' | 'verifying' | 'completed' | 'failed' | 'cancelled';
export interface DlItem {
  id: string; serverDownloadId: number | null; softwareId: number; name: string; version: string; url: string; sha256: string | null;
  fileName: string; dir: string; filePath: string; status: DlStatus; received: number; total: number | null; speed: number; eta: number | null;
  resumable: boolean; error?: string; hashOk?: boolean | null; createdAt: string; finishedAt?: string;
}
export interface Opts { dir: string; maxConcurrent: number; speedLimitKBps: number; /** tests only: allow loopback hosts */ allowPrivate?: boolean }

const safeName = (n: string) => n.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/^\.+/, '').slice(0, 150) || 'download.bin';

export class DownloadManager extends EventEmitter {
  items = new Map<string, DlItem>();
  private reqs = new Map<string, { req: import('http').ClientRequest; res?: import('http').IncomingMessage; stop: 'pause' | 'cancel' | null }>();
  private hashers = new Map<string, crypto.Hash>();
  constructor(private histFile: string, public opts: Opts) {
    super();
    try {
      for (const i of JSON.parse(fs.readFileSync(histFile, 'utf8')) as DlItem[]) {
        // Anything that was in flight when the app closed becomes a paused, resumable item.
        if (['downloading', 'queued', 'verifying'].includes(i.status)) { i.status = 'paused'; i.speed = 0; i.eta = null; }
        this.items.set(i.id, i);
      }
    } catch { /* first run */ }
  }
  private save() { try { fs.writeFileSync(this.histFile, JSON.stringify([...this.items.values()].slice(-500))); } catch { /* ignore */ } }
  private emitItem(i: DlItem) { this.emit('update', { ...i }); }
  list() { return [...this.items.values()].map((i) => ({ ...i })).reverse(); }
  setOptions(o: Partial<Opts>) { Object.assign(this.opts, o); this.pump(); }

  add(p: { serverDownloadId: number | null; softwareId: number; name: string; version: string; url: string; sha256: string | null }): DlItem {
    const u = new URL(p.url);
    if (u.protocol !== 'https:') throw new Error('Only HTTPS downloads are allowed');
    const dir = this.opts.dir; fs.mkdirSync(dir, { recursive: true });
    const base = safeName(decodeURIComponent(path.basename(u.pathname)) || `${p.name}-${p.version}.bin`);
    let fileName = base; let n = 1;
    while (fs.existsSync(path.join(dir, fileName)) || [...this.items.values()].some((x) => x.filePath === path.join(dir, fileName) && !['failed', 'cancelled'].includes(x.status))) {
      const e = path.extname(base); fileName = `${path.basename(base, e)} (${n++})${e}`;
    }
    const item: DlItem = { id: crypto.randomUUID(), serverDownloadId: p.serverDownloadId, softwareId: p.softwareId, name: p.name, version: p.version, url: p.url, sha256: p.sha256?.toLowerCase() ?? null,
      fileName, dir, filePath: path.join(dir, fileName), status: 'queued', received: 0, total: null, speed: 0, eta: null, resumable: false, createdAt: new Date().toISOString() };
    this.items.set(item.id, item); this.emitItem(item); this.save(); this.pump();
    return item;
  }
  private active() { return [...this.items.values()].filter((i) => i.status === 'downloading' || i.status === 'verifying').length; }
  private pump() {
    for (const i of this.items.values()) {
      if (this.active() >= Math.max(1, this.opts.maxConcurrent)) break;
      if (i.status === 'queued') this.start(i);
    }
  }
  pause(id: string) { const i = this.items.get(id); const r = this.reqs.get(id); if (i?.status === 'downloading' && r) { r.stop = 'pause'; r.req.destroy(); } else if (i?.status === 'queued') { i.status = 'paused'; this.emitItem(i); this.save(); } }
  resume(id: string) { const i = this.items.get(id); if (i && ['paused', 'failed'].includes(i.status)) { i.status = 'queued'; i.error = undefined; this.emitItem(i); this.pump(); } }
  retry(id: string) {
    const i = this.items.get(id); if (!i || !['failed', 'cancelled'].includes(i.status)) return;
    if (i.status === 'cancelled' || !i.resumable) { this.removePart(i); i.received = 0; this.hashers.delete(id); }
    i.status = 'queued'; i.error = undefined; this.emitItem(i); this.pump();
  }
  cancel(id: string) {
    const i = this.items.get(id); if (!i) return;
    const r = this.reqs.get(id);
    if (r) { r.stop = 'cancel'; r.req.destroy(); }
    else if (['queued', 'paused', 'failed'].includes(i.status)) { this.removePart(i); i.status = 'cancelled'; this.emitItem(i); this.save(); this.pump(); }
  }
  private removePart(i: DlItem) { try { fs.rmSync(i.filePath + '.part', { force: true }); } catch { /* ignore */ } }
  clearHistory() {
    for (const [id, i] of this.items) if (['completed', 'failed', 'cancelled'].includes(i.status)) this.items.delete(id);
    this.save(); this.emit('cleared');
  }
  remove(id: string) { const i = this.items.get(id); if (i && ['completed', 'failed', 'cancelled'].includes(i.status)) { this.items.delete(id); this.save(); this.emit('cleared'); } }

  private async start(i: DlItem, redirects = 0, url = i.url) {
    i.status = 'downloading'; i.error = undefined; i.speed = 0; this.emitItem(i);
    const part = i.filePath + '.part';
    let startAt = 0;
    try { startAt = fs.existsSync(part) ? fs.statSync(part).size : 0; } catch { startAt = 0; }
    if (startAt && !i.resumable) startAt = 0;
    const u = new URL(url);
    try {
      const addrs = await dns.lookup(u.hostname, { all: true });
      if (!addrs.length || (!this.opts.allowPrivate && addrs.some((a) => isPrivateIp(a.address)))) throw new Error('Blocked: address is not public');
    } catch (e: any) { return this.fail(i, e.message || 'DNS error'); }
    const headers: Record<string, string> = { 'User-Agent': 'AhmedSoftwareHub/1.0', Accept: '*/*' };
    if (startAt > 0) headers.Range = `bytes=${startAt}-`;
    const state = { req: null as any, stop: null as 'pause' | 'cancel' | null, res: undefined as any };
    const req = https.get(u, { headers, timeout: 30000 }, (res) => {
      state.res = res;
      const code = res.statusCode ?? 0;
      if ([301, 302, 303, 307, 308].includes(code) && res.headers.location) {
        res.resume(); this.reqs.delete(i.id);
        if (redirects >= 5) return this.fail(i, 'Too many redirects');
        let next: URL; try { next = new URL(res.headers.location, u); } catch { return this.fail(i, 'Bad redirect'); }
        if (next.protocol !== 'https:') return this.fail(i, 'Redirect to non-HTTPS blocked');
        return void this.start(i, redirects + 1, next.toString());
      }
      if (code !== 200 && code !== 206) { res.resume(); return this.fail(i, `Server responded with HTTP ${code}`); }
      const resumed = code === 206 && startAt > 0;
      if (!resumed) startAt = 0;
      const len = Number(res.headers['content-length']);
      i.total = Number.isFinite(len) && len > 0 ? len + startAt : null;
      i.resumable = res.headers['accept-ranges'] === 'bytes' || code === 206;
      i.received = startAt;
      const ws = fs.createWriteStream(part, { flags: resumed ? 'a' : 'w' });
      const hasher = crypto.createHash('sha256');
      let hashValid = true;
      if (resumed) { // re-hash existing bytes so integrity check stays correct after resume
        hashValid = false;
      }
      let windowBytes = 0; let windowStart = Date.now(); let lastEmit = 0;
      res.on('data', (chunk: Buffer) => {
        ws.write(chunk); if (hashValid) hasher.update(chunk);
        i.received += chunk.length; windowBytes += chunk.length;
        const now = Date.now();
        if (now - windowStart >= 1000) {
          i.speed = (windowBytes * 1000) / (now - windowStart); windowBytes = 0; windowStart = now;
          i.eta = i.total && i.speed > 0 ? Math.round((i.total - i.received) / i.speed) : null;
        }
        if (now - lastEmit > 250) { lastEmit = now; this.emitItem(i); }
        const limit = this.opts.speedLimitKBps * 1024;
        if (limit > 0) {
          const elapsed = (now - windowStart) / 1000 || 0.001;
          if (windowBytes / elapsed > limit) { res.pause(); setTimeout(() => res.resume(), Math.max(20, (windowBytes / limit - elapsed) * 1000)); }
        }
      });
      res.on('end', () => ws.end(async () => {
        this.reqs.delete(i.id);
        if (i.total && i.received < i.total) return this.fail(i, 'Connection closed before the download finished');
        await this.finalize(i, part, hashValid ? hasher.digest('hex') : null);
      }));
      res.on('error', () => ws.end());
      res.on('aborted', () => ws.end());
      state.res = res;
    });
    state.req = req; this.reqs.set(i.id, state as any);
    req.on('timeout', () => req.destroy(new Error('Connection timed out')));
    req.on('close', () => {
      const s = this.reqs.get(i.id);
      if (!s || s.req !== req) return;
      this.reqs.delete(i.id);
      if (i.status !== 'downloading') return;
      if (s.stop === 'pause') { i.status = 'paused'; i.speed = 0; i.eta = null; this.emitItem(i); this.save(); this.pump(); }
      else if (s.stop === 'cancel') { this.removePart(i); i.status = 'cancelled'; i.speed = 0; this.emitItem(i); this.save(); this.pump(); }
    });
    req.on('error', (e: any) => {
      const s = this.reqs.get(i.id);
      if (s?.stop) return; // intentional
      this.reqs.delete(i.id);
      if (i.status === 'downloading') this.fail(i, e.code === 'ENOTFOUND' || e.code === 'ECONNREFUSED' || e.code === 'ETIMEDOUT' ? 'Network problem: check your internet connection' : e.message);
    });
  }
  private async finalize(i: DlItem, part: string, liveHash: string | null) {
    try {
      i.status = 'verifying'; this.emitItem(i);
      let digest = liveHash;
      if (!digest && i.sha256) digest = await hashFile(part); // resumed download: hash the whole file
      if (i.sha256) {
        i.hashOk = digest === i.sha256;
        if (!i.hashOk) { this.removePart(i); i.received = 0; return this.fail(i, 'SHA-256 mismatch: the file was deleted because it does not match the published hash', true); }
      } else i.hashOk = null;
      fs.renameSync(part, i.filePath);
      i.status = 'completed'; i.speed = 0; i.eta = 0; i.finishedAt = new Date().toISOString(); this.emitItem(i); this.save(); this.pump();
    } catch (e: any) { this.fail(i, e.message); }
  }
  private fail(i: DlItem, msg: string, final = false) {
    i.status = 'failed'; i.error = msg; i.speed = 0; i.eta = null; i.finishedAt = new Date().toISOString();
    if (final) i.resumable = false;
    this.emitItem(i); this.save(); this.pump();
  }
}

export function hashFile(p: string): Promise<string> {
  return new Promise((resolve, reject) => { const h = crypto.createHash('sha256'); fs.createReadStream(p).on('data', (d) => h.update(d)).on('end', () => resolve(h.digest('hex'))).on('error', reject); });
}
