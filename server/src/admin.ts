import express from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import Database from 'better-sqlite3';
import { z } from 'zod';
import { ah, audit, csv, HttpError, normName, notifyAll, notifyUsers, requireAdmin, slugify, type AReq, type Ctx } from './ctx';
import { getSetting, setSetting } from './db';
import { checkLink, validateImage, validateUrl } from './security';
import { listSoftware, parse } from './app';

export function adminRouter(ctx: Ctx) {
  const r = express.Router();
  r.use(requireAdmin);
  const A = (req: express.Request) => req as AReq;
  const n = (sql: string, ...a: any[]) => (ctx.db.prepare(sql).get(...a) as any).c as number;

  // ---------- SOFTWARE ----------
  const swSchema = z.object({
    name: z.string().trim().min(1).max(120), category_id: z.number().int(), publisher: z.string().max(120).default(''),
    short_desc: z.string().max(300).default(''), description: z.string().max(10000).default(''),
    icon_url: z.string().nullable().optional(), screenshots: z.array(z.string()).max(6).default([]),
    website_url: z.string().nullable().optional(), os_support: z.string().max(200).default('Windows 10, Windows 11'),
    requirements: z.string().max(2000).default(''), license: z.string().max(100).default('Free'),
    is_featured: z.boolean().default(false), is_office: z.boolean().default(false), status: z.enum(['active', 'discontinued']).default('active'),
    force: z.boolean().optional()
  });
  const checkMedia = (b: z.infer<typeof swSchema>) => {
    const e = validateImage(b.icon_url, 300 * 1024) ?? b.screenshots.map((s) => validateImage(s, 600 * 1024)).find(Boolean) ?? (b.website_url ? validateUrl(ctx.db, b.website_url) : null);
    if (e) throw new HttpError(400, e);
  };
  r.get('/software', (req, res) => res.json(listSoftware(ctx, { ...req.query, status: 'all' }, A(req).user!.id)));
  r.get('/software/duplicates', (req, res) => {
    const nm = normName(String(req.query.name ?? ''));
    const rows = ctx.db.prepare('SELECT id,name,slug FROM software').all() as any[];
    res.json(rows.filter((s) => nm && (normName(s.name) === nm || normName(s.name).includes(nm) || nm.includes(normName(s.name)))));
  });
  r.post('/software', (req, res) => {
    const b = parse(swSchema, req.body); checkMedia(b);
    const dups = (ctx.db.prepare('SELECT id,name FROM software').all() as any[]).filter((s) => normName(s.name) === normName(b.name));
    if (dups.length && !b.force) throw new HttpError(409, `"${b.name}" already exists`, { duplicates: dups });
    let slug = slugify(b.name); let i = 2;
    while (ctx.db.prepare('SELECT 1 FROM software WHERE slug=?').get(slug)) slug = `${slugify(b.name)}-${i++}`;
    const id = ctx.db.prepare(`INSERT INTO software (slug,name,category_id,publisher,short_desc,description,icon_url,screenshots,website_url,os_support,requirements,license,is_featured,is_office,status) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(slug, b.name, b.category_id, b.publisher, b.short_desc, b.description, b.icon_url ?? null, JSON.stringify(b.screenshots), b.website_url ?? null, b.os_support, b.requirements, b.license, +b.is_featured, +b.is_office, b.status).lastInsertRowid as number;
    notifyAll(ctx, 'new_software', `New software: ${b.name}`, b.short_desc, id);
    audit(ctx, A(req), 'software.create', `#${id}`, b.name);
    res.status(201).json({ id });
  });
  r.put('/software/:id', (req, res) => {
    const id = Number(req.params.id);
    const b = parse(swSchema.omit({ force: true }).partial({ name: true, category_id: true }), req.body);
    const cur = ctx.db.prepare('SELECT * FROM software WHERE id=?').get(id) as any;
    if (!cur) throw new HttpError(404, 'Software not found');
    const m = { ...cur, ...b, screenshots: b.screenshots ?? JSON.parse(cur.screenshots) };
    checkMedia({ ...swSchema.parse({ ...m, is_featured: !!m.is_featured, is_office: !!m.is_office }) });
    ctx.db.prepare(`UPDATE software SET name=?,category_id=?,publisher=?,short_desc=?,description=?,icon_url=?,screenshots=?,website_url=?,os_support=?,requirements=?,license=?,is_featured=?,is_office=?,status=?,updated_at=datetime('now') WHERE id=?`)
      .run(m.name, m.category_id, m.publisher, m.short_desc, m.description, m.icon_url ?? null, JSON.stringify(m.screenshots), m.website_url ?? null, m.os_support, m.requirements, m.license, +!!m.is_featured, +!!m.is_office, m.status, id);
    audit(ctx, A(req), 'software.update', `#${id}`, m.name);
    res.json({ ok: true });
  });
  r.delete('/software/:id', (req, res) => {
    const s = ctx.db.prepare('SELECT name FROM software WHERE id=?').get(Number(req.params.id)) as any;
    if (!s) throw new HttpError(404, 'Software not found');
    ctx.db.prepare('DELETE FROM software WHERE id=?').run(Number(req.params.id));
    audit(ctx, A(req), 'software.delete', `#${req.params.id}`, s.name);
    res.json({ ok: true });
  });

  // ---------- VERSIONS & LINKS ----------
  const verSchema = z.object({
    version: z.string().trim().min(1).max(40), release_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
    release_notes: z.string().max(5000).default(''), file_size: z.number().int().nonnegative().nullable().optional(),
    system_requirements: z.string().max(2000).default(''), description: z.string().max(2000).default(''),
    sha256: z.string().regex(/^[a-fA-F0-9]{64}$/, 'SHA-256 must be 64 hex characters').nullable().optional().or(z.literal('').transform(() => null)),
    is_latest: z.boolean().default(true)
  });
  r.post('/software/:id/versions', (req, res) => {
    const sid = Number(req.params.id); const b = parse(verSchema, req.body);
    const sw = ctx.db.prepare('SELECT name FROM software WHERE id=?').get(sid) as any;
    if (!sw) throw new HttpError(404, 'Software not found');
    let vid: number;
    try {
      vid = ctx.db.transaction(() => {
        if (b.is_latest) ctx.db.prepare('UPDATE software_versions SET is_latest=0 WHERE software_id=?').run(sid);
        const id = ctx.db.prepare('INSERT INTO software_versions (software_id,version,release_date,release_notes,file_size,system_requirements,description,sha256,is_latest) VALUES (?,?,?,?,?,?,?,?,?)')
          .run(sid, b.version, b.release_date ?? null, b.release_notes, b.file_size ?? null, b.system_requirements, b.description, b.sha256?.toLowerCase() ?? null, +b.is_latest).lastInsertRowid as number;
        ctx.db.prepare("UPDATE software SET updated_at=datetime('now') WHERE id=?").run(sid);
        return id;
      })();
    } catch (e: any) { if (String(e.code).startsWith('SQLITE_CONSTRAINT')) throw new HttpError(409, 'This version already exists'); throw e; }
    if (b.is_latest) {
      const users = ctx.db.prepare("SELECT DISTINCT d.user_id id FROM downloads d JOIN users u ON u.id=d.user_id AND u.status='active' WHERE d.software_id=? AND d.status='completed' AND d.user_id IS NOT NULL").all(sid).map((x: any) => x.id);
      notifyUsers(ctx, users, 'update', `Update available: ${sw.name} ${b.version}`, b.release_notes.slice(0, 200), sid);
    }
    audit(ctx, A(req), 'version.create', `#${sid}`, `${sw.name} ${b.version}`);
    res.status(201).json({ id: vid });
  });
  r.put('/versions/:id', (req, res) => {
    const id = Number(req.params.id); const b = parse(verSchema, req.body);
    const cur = ctx.db.prepare('SELECT software_id FROM software_versions WHERE id=?').get(id) as any;
    if (!cur) throw new HttpError(404, 'Version not found');
    ctx.db.transaction(() => {
      if (b.is_latest) ctx.db.prepare('UPDATE software_versions SET is_latest=0 WHERE software_id=?').run(cur.software_id);
      ctx.db.prepare('UPDATE software_versions SET version=?,release_date=?,release_notes=?,file_size=?,system_requirements=?,description=?,sha256=?,is_latest=? WHERE id=?')
        .run(b.version, b.release_date ?? null, b.release_notes, b.file_size ?? null, b.system_requirements, b.description, b.sha256?.toLowerCase() ?? null, +b.is_latest, id);
    })();
    audit(ctx, A(req), 'version.update', `#${id}`, b.version);
    res.json({ ok: true });
  });
  r.delete('/versions/:id', (req, res) => { ctx.db.prepare('DELETE FROM software_versions WHERE id=?').run(Number(req.params.id)); audit(ctx, A(req), 'version.delete', `#${req.params.id}`); res.json({ ok: true }); });

  const linkSchema = z.object({ label: z.string().trim().max(80).default('Official download'), url: z.string().max(2000), kind: z.enum(['direct', 'page']), official_site: z.string().max(500).nullable().optional(), is_active: z.boolean().default(true) });
  const checkLinkInput = (b: z.infer<typeof linkSchema>) => {
    const e = validateUrl(ctx.db, b.url) ?? (b.official_site ? validateUrl(ctx.db, b.official_site) : null);
    if (e) throw new HttpError(400, e);
  };
  r.post('/versions/:id/links', (req, res) => {
    const b = parse(linkSchema, req.body); checkLinkInput(b);
    if (!ctx.db.prepare('SELECT 1 FROM software_versions WHERE id=?').get(Number(req.params.id))) throw new HttpError(404, 'Version not found');
    const id = ctx.db.prepare("INSERT INTO download_links (version_id,label,url,kind,official_site,is_active,last_status) VALUES (?,?,?,?,?,?,'unchecked')").run(Number(req.params.id), b.label, b.url, b.kind, b.official_site ?? null, +b.is_active).lastInsertRowid;
    audit(ctx, A(req), 'link.create', `#${id}`, b.url);
    res.status(201).json({ id: Number(id) });
  });
  r.put('/links/:id', (req, res) => {
    const b = parse(linkSchema, req.body); checkLinkInput(b);
    const x = ctx.db.prepare("UPDATE download_links SET label=?,url=?,kind=?,official_site=?,is_active=?,last_status='unchecked',last_checked_at=NULL,last_http_code=NULL WHERE id=?").run(b.label, b.url, b.kind, b.official_site ?? null, +b.is_active, Number(req.params.id));
    if (!x.changes) throw new HttpError(404, 'Link not found');
    audit(ctx, A(req), 'link.update', `#${req.params.id}`, b.url);
    res.json({ ok: true });
  });
  r.delete('/links/:id', (req, res) => { ctx.db.prepare('DELETE FROM download_links WHERE id=?').run(Number(req.params.id)); audit(ctx, A(req), 'link.delete', `#${req.params.id}`); res.json({ ok: true }); });

  const verifyLink = async (id: number) => {
    const l = ctx.db.prepare('SELECT * FROM download_links WHERE id=?').get(id) as any;
    if (!l) return null;
    const c = await checkLink(l.url);
    const status = c.ok ? 'ok' : 'broken';
    ctx.db.prepare("UPDATE download_links SET last_checked_at=datetime('now'), last_status=?, last_http_code=? WHERE id=?").run(status, c.code, id);
    return { id, status, code: c.code, error: c.error };
  };
  r.post('/links/:id/check', ah(async (req, res) => { const out = await verifyLink(Number(req.params.id)); if (!out) throw new HttpError(404, 'Link not found'); res.json(out); }));
  r.post('/links/check-all', ah(async (req, res) => {
    const ids = ctx.db.prepare('SELECT id FROM download_links WHERE is_active=1').all().map((x: any) => x.id as number);
    const results: any[] = []; let broken = 0;
    for (let i = 0; i < ids.length; i += 5) {
      const part = await Promise.all(ids.slice(i, i + 5).map(verifyLink));
      for (const p of part) if (p) { results.push(p); if (p.status === 'broken') broken++; }
    }
    if (broken) {
      const admins = ctx.db.prepare("SELECT id FROM users WHERE role='admin' AND status='active'").all().map((a: any) => a.id);
      notifyUsers(ctx, admins, 'broken_links', `${broken} broken download link(s) detected`, 'Open Admin → Links to review them.', null);
    }
    audit(ctx, A(req), 'links.check_all', '', `${results.length} checked, ${broken} broken`);
    res.json({ checked: results.length, broken, results });
  }));
  r.get('/links', (_q, res) => res.json(ctx.db.prepare(`SELECT l.*, v.version, s.id software_id, s.name software_name FROM download_links l JOIN software_versions v ON v.id=l.version_id JOIN software s ON s.id=v.software_id ORDER BY (l.last_status='broken') DESC, s.name`).all()));

  // ---------- CATEGORIES & COLLECTIONS ----------
  const catSchema = z.object({ name_en: z.string().trim().min(1).max(80), name_ar: z.string().trim().min(1).max(80), icon: z.string().max(40).default('Package'), sort_order: z.number().int().default(0) });
  r.post('/categories', (req, res) => {
    const b = parse(catSchema, req.body);
    let slug = slugify(b.name_en), i = 2; while (ctx.db.prepare('SELECT 1 FROM categories WHERE slug=?').get(slug)) slug = `${slugify(b.name_en)}-${i++}`;
    const id = ctx.db.prepare('INSERT INTO categories (slug,name_en,name_ar,icon,sort_order) VALUES (?,?,?,?,?)').run(slug, b.name_en, b.name_ar, b.icon, b.sort_order).lastInsertRowid;
    audit(ctx, A(req), 'category.create', `#${id}`, b.name_en); res.status(201).json({ id: Number(id) });
  });
  r.put('/categories/:id', (req, res) => {
    const b = parse(catSchema, req.body);
    ctx.db.prepare('UPDATE categories SET name_en=?,name_ar=?,icon=?,sort_order=? WHERE id=?').run(b.name_en, b.name_ar, b.icon, b.sort_order, Number(req.params.id));
    audit(ctx, A(req), 'category.update', `#${req.params.id}`, b.name_en); res.json({ ok: true });
  });
  r.delete('/categories/:id', (req, res) => {
    if (n('SELECT COUNT(*) c FROM software WHERE category_id=?', Number(req.params.id))) throw new HttpError(409, 'Move or delete the software in this category first');
    ctx.db.prepare('DELETE FROM categories WHERE id=?').run(Number(req.params.id)); audit(ctx, A(req), 'category.delete', `#${req.params.id}`); res.json({ ok: true });
  });
  const colSchema = z.object({ name_en: z.string().trim().min(1).max(100), name_ar: z.string().trim().min(1).max(100), description: z.string().max(500).default(''), software_ids: z.array(z.number().int()).max(200).default([]) });
  const setItems = (cid: number, ids: number[]) => { ctx.db.prepare('DELETE FROM collection_items WHERE collection_id=?').run(cid); const st = ctx.db.prepare('INSERT OR IGNORE INTO collection_items (collection_id,software_id,position) VALUES (?,?,?)'); ids.forEach((s, i) => { if (ctx.db.prepare('SELECT 1 FROM software WHERE id=?').get(s)) st.run(cid, s, i); }); };
  r.post('/collections', (req, res) => {
    const b = parse(colSchema, req.body);
    let slug = slugify(b.name_en), i = 2; while (ctx.db.prepare('SELECT 1 FROM collections WHERE slug=?').get(slug)) slug = `${slugify(b.name_en)}-${i++}`;
    const id = Number(ctx.db.prepare('INSERT INTO collections (slug,name_en,name_ar,description,sort_order) VALUES (?,?,?,?,99)').run(slug, b.name_en, b.name_ar, b.description).lastInsertRowid);
    setItems(id, b.software_ids); audit(ctx, A(req), 'collection.create', `#${id}`, b.name_en); res.status(201).json({ id });
  });
  r.put('/collections/:id', (req, res) => {
    const b = parse(colSchema, req.body); const id = Number(req.params.id);
    ctx.db.prepare('UPDATE collections SET name_en=?,name_ar=?,description=? WHERE id=?').run(b.name_en, b.name_ar, b.description, id);
    const col = ctx.db.prepare('SELECT rule FROM collections WHERE id=?').get(id) as any;
    if (col && !col.rule) setItems(id, b.software_ids);
    audit(ctx, A(req), 'collection.update', `#${id}`, b.name_en); res.json({ ok: true });
  });
  r.delete('/collections/:id', (req, res) => { ctx.db.prepare('DELETE FROM collections WHERE id=?').run(Number(req.params.id)); audit(ctx, A(req), 'collection.delete', `#${req.params.id}`); res.json({ ok: true }); });

  // ---------- USERS ----------
  r.get('/users', (req, res) => {
    const q = String(req.query.q ?? '').trim(); const t = `%${q.replace(/[\\%_]/g, (m) => '\\' + m)}%`;
    res.json(ctx.db.prepare(`SELECT u.id,u.email,u.username,u.role,u.status,u.created_at,u.last_seen_at,
      (SELECT COUNT(*) FROM downloads d WHERE d.user_id=u.id AND d.status='completed') downloads,
      (SELECT COUNT(*) FROM password_resets p WHERE p.user_id=u.id AND p.used=0 AND p.code_hash IS NULL) pending_reset
      FROM users u WHERE (? = '' OR u.email LIKE ? ESCAPE '\\' OR u.username LIKE ? ESCAPE '\\') ORDER BY u.created_at DESC LIMIT 200`).all(q, t, t));
  });
  r.get('/users/:id', (req, res) => {
    const id = Number(req.params.id);
    const u = ctx.db.prepare('SELECT id,email,username,role,status,avatar,created_at,last_seen_at FROM users WHERE id=?').get(id);
    if (!u) throw new HttpError(404, 'User not found');
    res.json({ user: u,
      activity: ctx.db.prepare(`SELECT e.type, e.created_at, s.name software FROM analytics_events e LEFT JOIN software s ON s.id=e.software_id WHERE e.user_id=? ORDER BY e.id DESC LIMIT 50`).all(id),
      downloads: ctx.db.prepare(`SELECT d.status,d.created_at,s.name FROM downloads d JOIN software s ON s.id=d.software_id WHERE d.user_id=? ORDER BY d.id DESC LIMIT 50`).all(id) });
  });
  r.patch('/users/:id', (req, res) => {
    const id = Number(req.params.id); const b = parse(z.object({ role: z.enum(['admin', 'user']).optional(), status: z.enum(['active', 'suspended']).optional() }), req.body);
    const u = ctx.db.prepare('SELECT * FROM users WHERE id=?').get(id) as any;
    if (!u) throw new HttpError(404, 'User not found');
    const role = b.role ?? u.role, status = b.status ?? u.status;
    if (u.role === 'admin' && (role !== 'admin' || status !== 'active') && n("SELECT COUNT(*) c FROM users WHERE role='admin' AND status='active'") <= 1) throw new HttpError(400, 'At least one active administrator is required');
    ctx.db.prepare('UPDATE users SET role=?, status=? WHERE id=?').run(role, status, id);
    if (status !== 'active' || role !== u.role) ctx.db.prepare('UPDATE user_sessions SET revoked=1 WHERE user_id=?').run(id);
    audit(ctx, A(req), 'user.update', `#${id}`, `role=${role} status=${status}`); res.json({ ok: true });
  });
  r.post('/users/:id/reset-code', ah(async (req, res) => {
    const id = Number(req.params.id);
    if (!ctx.db.prepare('SELECT 1 FROM users WHERE id=?').get(id)) throw new HttpError(404, 'User not found');
    const code = Array.from({ length: 10 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[crypto.randomInt(32)]).join('');
    ctx.db.prepare("UPDATE password_resets SET used=1 WHERE user_id=? AND used=0").run(id);
    ctx.db.prepare("INSERT INTO password_resets (user_id, code_hash, expires_at) VALUES (?,?, datetime('now','+30 minutes'))").run(id, await bcrypt.hash(code, ctx.bcryptCost));
    audit(ctx, A(req), 'user.reset_code', `#${id}`);
    res.json({ code, expires_in_minutes: 30 });
  }));

  // ---------- ANALYTICS ----------
  const actor = "COALESCE('u'||user_id,'d'||device_id)";
  r.get('/analytics/live', (_q, res) => res.json({
    live: true, at: new Date().toISOString(),
    online_now: n(`SELECT COUNT(DISTINCT ${actor}) c FROM analytics_events WHERE type IN ('app_open','heartbeat') AND created_at >= datetime('now','-10 minutes')`)
  }));
  r.get('/analytics', (_q, res) => {
    const dau = n(`SELECT COUNT(DISTINCT ${actor}) c FROM analytics_events WHERE type IN ('app_open','heartbeat') AND created_at >= datetime('now','-1 day')`);
    const wau = n(`SELECT COUNT(DISTINCT ${actor}) c FROM analytics_events WHERE type IN ('app_open','heartbeat') AND created_at >= datetime('now','-7 days')`);
    const mau = n(`SELECT COUNT(DISTINCT ${actor}) c FROM analytics_events WHERE type IN ('app_open','heartbeat') AND created_at >= datetime('now','-30 days')`);
    const dl = (w: string) => ctx.db.prepare(`SELECT SUM(status='completed') completed, COUNT(*) clicks FROM downloads WHERE created_at >= datetime('now','${w}')`).get() as any;
    res.json({
      users: { registered: n('SELECT COUNT(*) c FROM users'), dau, wau, mau, new_7d: n("SELECT COUNT(*) c FROM users WHERE created_at >= datetime('now','-7 days')") },
      downloads: { clicks: n('SELECT COUNT(*) c FROM downloads'), successful: n("SELECT COUNT(*) c FROM downloads WHERE status='completed'"), failed: n("SELECT COUNT(*) c FROM downloads WHERE status='failed'"),
        unique_downloaders: n("SELECT COUNT(DISTINCT user_id) c FROM downloads WHERE status='completed'"), today: dl('-1 day'), week: dl('-7 days'), month: dl('-30 days') },
      daily: ctx.db.prepare(`SELECT date(created_at) day, COUNT(*) clicks, SUM(status='completed') completed FROM downloads WHERE created_at >= datetime('now','-30 days') GROUP BY day ORDER BY day`).all(),
      registrations: ctx.db.prepare(`SELECT date(created_at) day, COUNT(*) users FROM users WHERE created_at >= datetime('now','-30 days') GROUP BY day ORDER BY day`).all(),
      top_software: ctx.db.prepare(`SELECT s.id,s.name,s.download_count completed, (SELECT COUNT(*) FROM downloads d WHERE d.software_id=s.id) clicks, s.view_count views FROM software s ORDER BY s.download_count DESC, clicks DESC LIMIT 10`).all(),
      top_categories: ctx.db.prepare(`SELECT c.name_en name, SUM(s.download_count) downloads, SUM(s.view_count) views FROM categories c LEFT JOIN software s ON s.category_id=c.id GROUP BY c.id ORDER BY downloads DESC, views DESC LIMIT 10`).all(),
      active_users: ctx.db.prepare(`SELECT u.id,u.username,u.email,COUNT(e.id) events, SUM(e.type='download_success') downloads FROM analytics_events e JOIN users u ON u.id=e.user_id WHERE e.created_at >= datetime('now','-30 days') GROUP BY u.id ORDER BY events DESC LIMIT 10`).all()
    });
  });
  r.get('/export/:kind', (req, res) => {
    const q: Record<string, string> = {
      downloads: `SELECT d.id, d.created_at, d.status, s.name software, v.version, u.email user FROM downloads d JOIN software s ON s.id=d.software_id LEFT JOIN software_versions v ON v.id=d.version_id LEFT JOIN users u ON u.id=d.user_id ORDER BY d.id`,
      users: `SELECT id,email,username,role,status,created_at,last_seen_at FROM users ORDER BY id`,
      software: `SELECT s.id,s.name,c.name_en category,s.publisher,s.status,s.download_count,s.view_count,s.created_at FROM software s JOIN categories c ON c.id=s.category_id ORDER BY s.name`,
      daily: `SELECT date(created_at) day, COUNT(*) clicks, SUM(status='completed') successful FROM downloads GROUP BY day ORDER BY day`,
      logs: `SELECT l.id,l.created_at,u.email admin,l.action,l.target,l.details FROM admin_logs l LEFT JOIN users u ON u.id=l.admin_id ORDER BY l.id DESC LIMIT 5000`
    };
    const sql = q[req.params.kind]; if (!sql) throw new HttpError(404, 'Unknown report');
    audit(ctx, A(req), 'export', req.params.kind);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8'); res.setHeader('Content-Disposition', `attachment; filename="${req.params.kind}-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send(csv(ctx.db.prepare(sql).all() as any[]) || '﻿');
  });
  r.get('/logs', (_q, res) => res.json(ctx.db.prepare('SELECT l.*, u.email admin FROM admin_logs l LEFT JOIN users u ON u.id=l.admin_id ORDER BY l.id DESC LIMIT 200').all()));

  // ---------- SETTINGS / BRANDING ----------
  r.get('/settings', (_q, res) => res.json({ brand: JSON.parse(getSetting(ctx.db, 'brand', '{}')), allowed_domains: JSON.parse(getSetting(ctx.db, 'allowed_domains', '[]')), allow_any_domain: getSetting(ctx.db, 'allow_any_domain') === 'true' }));
  r.put('/settings', (req, res) => {
    const b = parse(z.object({
      brand: z.object({ name: z.string().max(60), tagline: z.string().max(200), about: z.string().max(3000), developer: z.string().max(100), email: z.string().max(120), website: z.string().max(200), copyright: z.string().max(200) }).optional(),
      allowed_domains: z.array(z.string().regex(/^[a-z0-9.-]+\.[a-z]{2,}$/i)).max(500).optional(), allow_any_domain: z.boolean().optional()
    }), req.body);
    if (b.brand) setSetting(ctx.db, 'brand', JSON.stringify(b.brand));
    if (b.allowed_domains) setSetting(ctx.db, 'allowed_domains', JSON.stringify([...new Set(b.allowed_domains.map((d) => d.toLowerCase()))]));
    if (b.allow_any_domain !== undefined) setSetting(ctx.db, 'allow_any_domain', String(b.allow_any_domain));
    audit(ctx, A(req), 'settings.update', '', Object.keys(b).join(',')); res.json({ ok: true });
  });

  // ---------- BACKUP / RESTORE ----------
  const backupDir = () => { const d = path.join(ctx.dataDir, 'backups'); fs.mkdirSync(d, { recursive: true }); return d; };
  r.get('/backups', (_q, res) => res.json(fs.readdirSync(backupDir()).filter((f) => f.endsWith('.db')).sort().reverse().map((f) => ({ name: f, size: fs.statSync(path.join(backupDir(), f)).size }))));
  r.post('/backups', ah(async (req, res) => {
    if (ctx.dbFile === ':memory:') throw new HttpError(400, 'In-memory database cannot be backed up');
    const name = `backup-${new Date().toISOString().replace(/[:.]/g, '-')}.db`;
    await ctx.db.backup(path.join(backupDir(), name));
    audit(ctx, A(req), 'backup.create', name); res.status(201).json({ name });
  }));
  r.get('/backups/download', ah(async (req, res) => {
    const tmp = path.join(backupDir(), `export-${Date.now()}.tmp`);
    await ctx.db.backup(tmp);
    audit(ctx, A(req), 'backup.export');
    res.download(tmp, `ahmed-software-hub-${new Date().toISOString().slice(0, 10)}.db`, () => fs.rm(tmp, () => {}));
  }));
  r.post('/backups/restore', express.raw({ type: 'application/octet-stream', limit: '500mb' }), ah(async (req, res) => {
    if (req.headers['x-confirm'] !== 'RESTORE') throw new HttpError(400, 'Restore must be explicitly confirmed');
    const buf = req.body as Buffer;
    if (!Buffer.isBuffer(buf) || buf.length < 100 || buf.subarray(0, 15).toString() !== 'SQLite format 3') throw new HttpError(400, 'Not a valid SQLite backup file');
    const tmp = path.join(backupDir(), `restore-check-${Date.now()}.tmp`); fs.writeFileSync(tmp, buf);
    try {
      const t = new Database(tmp, { readonly: true });
      const tables = new Set((t.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as any[]).map((x) => x.name));
      t.close();
      for (const need of ['users', 'software', 'categories', 'schema_migrations']) if (!tables.has(need)) throw new HttpError(400, `Backup is missing table "${need}"`);
    } catch (e) { fs.rmSync(tmp, { force: true }); throw e instanceof HttpError ? e : new HttpError(400, 'Backup file is corrupt'); }
    // safety copy of the current DB first
    const safety = `pre-restore-${new Date().toISOString().replace(/[:.]/g, '-')}.db`;
    await ctx.db.backup(path.join(backupDir(), safety));
    ctx.db.close(); fs.rmSync(ctx.dbFile + '-wal', { force: true }); fs.rmSync(ctx.dbFile + '-shm', { force: true });
    fs.copyFileSync(tmp, ctx.dbFile); fs.rmSync(tmp, { force: true });
    ctx.reopen();
    res.json({ ok: true, safety_backup: safety, note: 'All sessions from the backup are restored; sign in again if needed.' });
  }));
  r.get('/export-config', (req, res) => {
    audit(ctx, A(req), 'config.export');
    res.setHeader('Content-Disposition', 'attachment; filename="ahmed-software-hub-config.json"');
    res.json({ exported_at: new Date().toISOString(), settings: ctx.db.prepare('SELECT key,value FROM application_settings').all(), categories: ctx.db.prepare('SELECT * FROM categories').all(), collections: ctx.db.prepare('SELECT * FROM collections').all() });
  });
  r.get('/export-software', (req, res) => {
    audit(ctx, A(req), 'software.export');
    res.setHeader('Content-Disposition', 'attachment; filename="software-database.json"');
    res.json({ exported_at: new Date().toISOString(), software: ctx.db.prepare('SELECT * FROM software').all(), versions: ctx.db.prepare('SELECT * FROM software_versions').all(), links: ctx.db.prepare('SELECT * FROM download_links').all() });
  });
  return r;
}
