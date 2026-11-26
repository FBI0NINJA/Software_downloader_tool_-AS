import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import https from 'https';
import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import { DownloadManager, type DlItem } from '../electron/downloads';

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'; // local self-signed test server only
const DATA = crypto.randomBytes(2 * 1024 * 1024);
const SHA = crypto.createHash('sha256').update(DATA).digest('hex');
let srv: https.Server; let base = ''; let dir = '';

before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dm-'));
  srv = https.createServer({ key: fs.readFileSync(path.join(__dirname, 'fixtures/key.pem')), cert: fs.readFileSync(path.join(__dirname, 'fixtures/cert.pem')) }, (req, res) => {
    if (req.url === '/missing.exe') { res.writeHead(404); return res.end(); }
    if (req.url === '/redir.bin') { res.writeHead(302, { Location: '/file.bin' }); return res.end(); }
    if (req.url === '/downgrade.bin') { res.writeHead(302, { Location: 'http://example.com/x' }); return res.end(); }
    const range = /bytes=(\d+)-/.exec(req.headers.range ?? ''); const start = range ? Number(range[1]) : 0;
    const body = DATA.subarray(start);
    res.writeHead(range ? 206 : 200, { 'Content-Length': body.length, 'Accept-Ranges': 'bytes', ...(range ? { 'Content-Range': `bytes ${start}-${DATA.length - 1}/${DATA.length}` } : {}) });
    // send in slow chunks so pause/cancel can interrupt
    let off = 0; const t = setInterval(() => { if (off >= body.length || res.destroyed) { clearInterval(t); return res.end(); } res.write(body.subarray(off, off + 64 * 1024)); off += 64 * 1024; }, 15);
  });
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r)); base = `https://localhost:${(srv.address() as any).port}`;
});
after(() => { srv.close(); fs.rmSync(dir, { recursive: true, force: true }); });

const mk = (name: string, o: Partial<{ maxConcurrent: number }> = {}) => new DownloadManager(path.join(dir, name + '.json'), { dir: path.join(dir, name), maxConcurrent: o.maxConcurrent ?? 2, speedLimitKBps: 0, allowPrivate: true });
const until = (dm: DownloadManager, id: string, pred: (i: DlItem) => boolean, ms = 15000) => new Promise<DlItem>((res, rej) => {
  const cur = dm.items.get(id); if (cur && pred(cur)) return res({ ...cur });
  const to = setTimeout(() => rej(new Error('timeout, status=' + dm.items.get(id)?.status)), ms);
  dm.on('update', (i: DlItem) => { if (i.id === id && pred(i)) { clearTimeout(to); res(i); } });
});
const add = (dm: DownloadManager, p: string, sha: string | null = SHA) => dm.add({ serverDownloadId: 1, softwareId: 1, name: 'T', version: '1', url: base + p, sha256: sha });

test('rejects non-https URLs', () => assert.throws(() => add(mk('a'), '/x').constructor && mk('a').add({ serverDownloadId: null, softwareId: 1, name: 'x', version: '1', url: 'http://example.com/a.exe', sha256: null }), /HTTPS/));

test('completes, follows redirect, verifies SHA-256, progress is reported', async () => {
  const dm = mk('b'); const seen: number[] = []; dm.on('update', (i: DlItem) => seen.push(i.received));
  const it = add(dm, '/redir.bin'); const done = await until(dm, it.id, (i) => i.status === 'completed');
  assert.equal(done.hashOk, true); assert.equal(fs.statSync(done.filePath).size, DATA.length); assert.ok(!fs.existsSync(done.filePath + '.part'));
  assert.ok(seen.some((n) => n > 0 && n < DATA.length), 'intermediate progress emitted');
});

test('SHA-256 mismatch deletes the file and fails', async () => {
  const dm = mk('c'); const it = add(dm, '/file.bin', 'f'.repeat(64)); const f = await until(dm, it.id, (i) => i.status === 'failed');
  assert.match(f.error!, /SHA-256 mismatch/); assert.equal(fs.readdirSync(f.dir).length, 0);
});

test('pause then resume continues from partial file (Range) and still verifies', async () => {
  const dm = mk('d'); const it = add(dm, '/file.bin');
  await until(dm, it.id, (i) => i.status === 'downloading' && i.received > 200_000);
  dm.pause(it.id); const p = await until(dm, it.id, (i) => i.status === 'paused'); assert.ok(p.received > 0 && p.received < DATA.length);
  const partial = fs.statSync(p.filePath + '.part').size; assert.ok(partial > 0);
  dm.resume(it.id); const done = await until(dm, it.id, (i) => i.status === 'completed');
  assert.equal(done.hashOk, true); assert.equal(crypto.createHash('sha256').update(fs.readFileSync(done.filePath)).digest('hex'), SHA);
});

test('cancel removes partial file', async () => {
  const dm = mk('e'); const it = add(dm, '/file.bin'); await until(dm, it.id, (i) => i.status === 'downloading' && i.received > 100_000);
  dm.cancel(it.id); const c = await until(dm, it.id, (i) => i.status === 'cancelled'); assert.ok(!fs.existsSync(c.filePath + '.part'));
});

test('HTTP errors and HTTPS downgrade fail with clear messages; retry re-queues', async () => {
  const dm = mk('f'); const a = add(dm, '/missing.exe', null); assert.match((await until(dm, a.id, (i) => i.status === 'failed')).error!, /HTTP 404/);
  const b = add(dm, '/downgrade.bin', null); assert.match((await until(dm, b.id, (i) => i.status === 'failed')).error!, /non-HTTPS/);
  dm.retry(a.id); assert.ok(['queued', 'downloading'].includes(dm.items.get(a.id)!.status));
});

test('queue honours the simultaneous-download limit', async () => {
  const dm = mk('g', { maxConcurrent: 1 }); const a = add(dm, '/file.bin', null); const b = add(dm, '/file.bin', null);
  assert.equal(dm.items.get(b.id)!.status, 'queued'); await until(dm, a.id, (i) => i.status === 'completed'); await until(dm, b.id, (i) => i.status === 'completed');
  assert.notEqual(dm.items.get(a.id)!.fileName, dm.items.get(b.id)!.fileName, 'no overwrite');
});

test('history persists, interrupted items come back paused, clear works', async () => {
  const dm = mk('h'); const a = add(dm, '/file.bin', null); await until(dm, a.id, (i) => i.status === 'completed');
  const b = add(dm, '/file.bin', null); await until(dm, b.id, (i) => i.status === 'downloading'); (dm as any).save();
  const dm2 = new DownloadManager(path.join(dir, 'h.json'), { dir: path.join(dir, 'h'), maxConcurrent: 1, speedLimitKBps: 0 });
  assert.equal(dm2.items.get(a.id)!.status, 'completed'); assert.equal(dm2.items.get(b.id)!.status, 'paused');
  dm2.clearHistory(); assert.ok(!dm2.items.has(a.id)); assert.ok(dm2.items.has(b.id));
  dm.cancel(b.id); await until(dm, b.id, (i) => ['cancelled', 'completed'].includes(i.status));
});
