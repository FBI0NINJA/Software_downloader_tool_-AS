import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { startServer } from '../server/src/index';

let base = ''; let close: () => void; let dir = '';
let adminTok = ''; let userTok = ''; let userId = 0;
const call = async (m: string, p: string, body?: any, tok?: string, headers: Record<string, string> = {}) => {
  const r = await fetch(base + p, { method: m, headers: { ...(body !== undefined && !(body instanceof Buffer) ? { 'Content-Type': 'application/json' } : {}), ...(tok ? { Authorization: 'Bearer ' + tok } : {}), ...headers }, body: body === undefined ? undefined : body instanceof Buffer ? body : JSON.stringify(body) });
  const ct = r.headers.get('content-type') || '';
  return { status: r.status, body: ct.includes('json') ? await r.json() : await r.text() } as { status: number; body: any };
};

before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-'));
  const s = await startServer({ dataDir: dir, port: 0, bcryptCost: 4, rateLimit: false });
  base = `http://127.0.0.1:${s.port}/api`; close = () => { s.server.close(); s.ctx.db.close(); };
});
after(() => { close(); fs.rmSync(dir, { recursive: true, force: true }); });

test('seeded catalog is real and complete', async () => {
  const c = await call('GET', '/categories'); assert.equal(c.body.length, 15);
  const s = await call('GET', '/software?pageSize=100'); assert.ok(s.body.total >= 30);
  assert.ok(s.body.items.some((x: any) => x.name === 'Microsoft Word'));
  const st = await call('GET', '/stats'); assert.equal(st.body.downloads, 0); assert.equal(st.body.users, 0);
});

test('first-run setup creates the only admin; second setup is refused', async () => {
  assert.equal((await call('GET', '/auth/status')).body.needsSetup, true);
  const a = await call('POST', '/auth/setup', { email: 'admin@test.io', username: 'Admin', password: 'Passw0rd!' });
  assert.equal(a.status, 201); adminTok = a.body.token; assert.equal(a.body.user.role, 'admin');
  assert.equal((await call('POST', '/auth/setup', { email: 'x@test.io', username: 'X', password: 'Passw0rd!' })).status, 403);
});

test('registration, login, validation, duplicate email', async () => {
  assert.equal((await call('POST', '/auth/register', { email: 'bad', username: 'u', password: '123' })).status, 400);
  const r = await call('POST', '/auth/register', { email: 'user@test.io', username: 'Sara', password: 'Passw0rd!' });
  assert.equal(r.status, 201); userTok = r.body.token; userId = r.body.user.id; assert.equal(r.body.user.role, 'user');
  assert.equal((await call('POST', '/auth/register', { email: 'USER@test.io', username: 'Dup', password: 'Passw0rd!' })).status, 409);
  assert.equal((await call('POST', '/auth/login', { email: 'user@test.io', password: 'wrong-pass' })).status, 401);
  assert.equal((await call('POST', '/auth/login', { email: 'user@test.io', password: 'Passw0rd!' })).status, 200);
  assert.equal((await call('GET', '/me', undefined, userTok)).body.email, 'user@test.io');
  assert.equal((await call('GET', '/me')).status, 401);
});

test('regular users cannot reach admin routes', async () => {
  for (const [m, p] of [['GET', '/admin/analytics'], ['GET', '/admin/users'], ['POST', '/admin/software'], ['GET', '/admin/backups']]) {
    assert.equal((await call(m, p, m === 'POST' ? {} : undefined, userTok)).status, 403, p);
    assert.equal((await call(m, p, m === 'POST' ? {} : undefined)).status, 401, p);
  }
});

test('admin adds software with duplicate detection and URL validation', async () => {
  const cats = (await call('GET', '/categories')).body;
  const mk = (extra = {}) => call('POST', '/admin/software', { name: 'Test App', category_id: cats[1].id, short_desc: 'x', ...extra }, adminTok);
  const a = await mk(); assert.equal(a.status, 201);
  const dup = await mk(); assert.equal(dup.status, 409); assert.ok(dup.body.duplicates.length);
  assert.equal((await mk({ name: 'test-app' })).status, 409);
  assert.equal((await mk({ force: true })).status, 201);
  const v = await call('POST', `/admin/software/${a.body.id}/versions`, { version: '1.0.0', release_date: '2026-01-01', file_size: 1000, sha256: 'a'.repeat(64) }, adminTok); assert.equal(v.status, 201);
  assert.equal((await call('POST', `/admin/versions/${v.body.id}/links`, { url: 'http://evil.example.com/a.exe', kind: 'direct' }, adminTok)).status, 400);
  assert.equal((await call('POST', `/admin/versions/${v.body.id}/links`, { url: 'https://evil.example.com/a.exe', kind: 'direct' }, adminTok)).status, 400);
  assert.equal((await call('POST', `/admin/versions/${v.body.id}/links`, { url: 'https://127.0.0.1/a.exe', kind: 'direct' }, adminTok)).status, 400);
  const ok = await call('POST', `/admin/versions/${v.body.id}/links`, { url: 'https://www.python.org/ftp/python/test.exe', kind: 'direct' }, adminTok); assert.equal(ok.status, 201);
  assert.equal((await call('POST', `/admin/software/${a.body.id}/versions`, { version: '1.0.0' }, adminTok)).status, 409);
  assert.equal((await call('POST', `/admin/software/${a.body.id}/versions`, { version: '2.0.0', sha256: 'zz' }, adminTok)).status, 400);
  const note = await call('GET', '/me/notifications', undefined, userTok); assert.ok(note.body.items.some((n: any) => n.type === 'new_software'));
});

test('download tracking separates clicks from successful downloads', async () => {
  const sw = (await call('GET', '/software?q=Test%20App')).body.items.find((x: any) => x.latest_version);
  const d = await call('POST', '/me/downloads', { software_id: sw.id }, userTok);
  assert.equal(d.status, 200); assert.equal(d.body.kind, 'direct');
  const again = await call('POST', '/me/downloads', { software_id: sw.id }, userTok); assert.equal(again.body.download_id, d.body.download_id, 'double click not double counted');
  let stats = (await call('GET', '/admin/analytics', undefined, adminTok)).body.downloads;
  assert.equal(stats.clicks, 1); assert.equal(stats.successful, 0);
  assert.equal((await call('POST', `/me/downloads/${d.body.download_id}/complete`, { bytes: 1000 }, userTok)).status, 200);
  await call('POST', `/me/downloads/${d.body.download_id}/complete`, { bytes: 1000 }, userTok); // idempotent
  stats = (await call('GET', '/admin/analytics', undefined, adminTok)).body.downloads;
  assert.equal(stats.successful, 1); assert.equal(stats.unique_downloaders, 1);
  assert.equal((await call('GET', `/software/${sw.id}`)).body.download_count, 1);
  // page-type links can never be marked successful
  const word = (await call('GET', '/software?q=Microsoft%20Word')).body.items[0];
  const pd = await call('POST', '/me/downloads', { software_id: word.id }, userTok); assert.equal(pd.body.kind, 'page');
  assert.equal((await call('POST', `/me/downloads/${pd.body.download_id}/complete`, {}, userTok)).status, 400);
});

test('update center, favorites, ratings, recommendations', async () => {
  const sw = (await call('GET', '/software?q=Test%20App')).body.items.find((x: any) => x.latest_version);
  await call('POST', `/admin/software/${sw.id}/versions`, { version: '2.0.0', release_notes: 'New' }, adminTok);
  const up = await call('GET', '/me/updates', undefined, userTok);
  assert.equal(up.body.length, 1); assert.equal(up.body[0].installed_version, '1.0.0'); assert.equal(up.body[0].latest_version, '2.0.0');
  assert.equal((await call('PUT', `/me/favorites/${sw.id}`, undefined, userTok)).status, 200);
  assert.equal((await call('PATCH', `/me/favorites/${sw.id}/pin`, { pinned: true }, userTok)).status, 200);
  assert.equal((await call('GET', '/me/favorites', undefined, userTok)).body[0].pinned, true);
  assert.equal((await call('PUT', `/software/${sw.id}/rating`, { stars: 6 }, userTok)).status, 400);
  assert.equal((await call('PUT', `/software/${sw.id}/rating`, { stars: 5 }, userTok)).status, 200);
  assert.equal((await call('GET', `/software/${sw.id}`)).body.rating_avg, 5);
  assert.equal((await call('GET', '/me/recommendations', undefined, userTok)).status, 200);
});

test('search by name, publisher, category, version', async () => {
  assert.ok((await call('GET', '/software?q=videolan')).body.total >= 1);
  assert.ok((await call('GET', '/software?q=Graphic')).body.total >= 3);
  assert.ok((await call('GET', '/software?q=2.0.0')).body.total >= 1);
  assert.equal((await call('GET', '/software?q=zzzznothing')).body.total, 0);
  assert.equal((await call('GET', "/software?q=%25'%3B DROP TABLE users;--")).status, 200);
});

test('active users analytics, privacy opt-out, no double counting', async () => {
  await call('POST', '/analytics/event', { type: 'app_open' }, userTok);
  await call('POST', '/analytics/event', { type: 'heartbeat' }, userTok);
  await call('POST', '/analytics/event', { type: 'app_open', device_id: 'dev-1' });
  await call('POST', '/analytics/event', { type: 'app_open', device_id: 'dev-1' });
  const a = (await call('GET', '/admin/analytics', undefined, adminTok)).body;
  assert.equal(a.users.dau, 2); assert.equal(a.users.registered, 2);
  assert.equal((await call('GET', '/admin/analytics/live', undefined, adminTok)).body.online_now, 2);
  await call('PATCH', '/me', { preferences: { privacy: { analytics: false } } }, userTok);
  assert.equal((await call('POST', '/analytics/event', { type: 'app_open' }, userTok)).body.skipped, true);
});

test('user management: suspend revokes access, last admin protected, reset flow', async () => {
  assert.equal((await call('PATCH', '/admin/users/1', { role: 'user' }, adminTok)).status, 400);
  await call('POST', '/auth/forgot', { email: 'user@test.io' });
  const code = (await call('POST', `/admin/users/${userId}/reset-code`, undefined, adminTok)).body.code;
  assert.equal((await call('POST', '/auth/reset', { email: 'user@test.io', code: 'WRONGCODE1', password: 'NewPassw0rd!' })).status, 400);
  assert.equal((await call('POST', '/auth/reset', { email: 'user@test.io', code, password: 'NewPassw0rd!' })).status, 200);
  assert.equal((await call('POST', '/auth/reset', { email: 'user@test.io', code, password: 'Another0ne!' })).status, 400, 'code is single-use');
  assert.equal((await call('GET', '/me', undefined, userTok)).status, 401, 'old sessions revoked');
  const l = await call('POST', '/auth/login', { email: 'user@test.io', password: 'NewPassw0rd!' }); assert.equal(l.status, 200);
  await call('PATCH', `/admin/users/${userId}`, { status: 'suspended' }, adminTok);
  assert.equal((await call('GET', '/me', undefined, l.body.token)).status, 401);
  assert.equal((await call('POST', '/auth/login', { email: 'user@test.io', password: 'NewPassw0rd!' })).status, 403);
});

test('CSV export guards formula injection; logs recorded', async () => {
  await call('POST', '/admin/software', { name: '=HYPERLINK("x")', category_id: 1 }, adminTok);
  const csv = await call('GET', '/admin/export/software', undefined, adminTok);
  assert.ok(csv.body.includes(`"'=HYPERLINK(""x"")"`) || csv.body.includes("'=HYPERLINK"));
  assert.ok((await call('GET', '/admin/logs', undefined, adminTok)).body.length > 3);
});

test('backup and restore round-trip with confirmation', async () => {
  const b = await call('POST', '/admin/backups', undefined, adminTok); assert.equal(b.status, 201);
  const file = fs.readFileSync(path.join(dir, 'backups', b.body.name));
  await call('POST', '/admin/software', { name: 'After Backup', category_id: 1 }, adminTok);
  assert.equal((await call('POST', '/admin/backups/restore', file, adminTok, { 'Content-Type': 'application/octet-stream' })).status, 400, 'needs confirmation');
  assert.equal((await call('POST', '/admin/backups/restore', Buffer.from('not a database at all, nope nope nope nope nope nope nope nope nope nope nope nope nope nope nope nope nope'), adminTok, { 'Content-Type': 'application/octet-stream', 'X-Confirm': 'RESTORE' })).status, 400);
  const ok = await call('POST', '/admin/backups/restore', file, adminTok, { 'Content-Type': 'application/octet-stream', 'X-Confirm': 'RESTORE' });
  assert.equal(ok.status, 200);
  assert.equal((await call('GET', '/software?q=After%20Backup')).body.total, 0);
});
