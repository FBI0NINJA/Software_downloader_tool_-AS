"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.like = exports.parse = exports.SW_BASE = void 0;
exports.listSoftware = listSoftware;
exports.createApp = createApp;
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const helmet_1 = __importDefault(require("helmet"));
const express_rate_limit_1 = __importDefault(require("express-rate-limit"));
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const crypto_1 = __importDefault(require("crypto"));
const zod_1 = require("zod");
const ctx_1 = require("./ctx");
const security_1 = require("./security");
const db_1 = require("./db");
const admin_1 = require("./admin");
const SW_BASE = (withFav) => `SELECT s.id,s.slug,s.name,s.category_id,c.slug category_slug,c.name_en category_en,c.name_ar category_ar,
 s.publisher,s.short_desc,s.icon_url,s.os_support,s.is_featured,s.is_office,s.status,s.download_count,s.created_at,s.updated_at,
 (SELECT ROUND(AVG(stars),1) FROM ratings r WHERE r.software_id=s.id) rating_avg,
 (SELECT COUNT(*) FROM ratings r WHERE r.software_id=s.id) rating_count,
 v.id latest_version_id, v.version latest_version, v.file_size latest_size, v.release_date latest_release_date,
 COALESCE(v.release_date, s.updated_at) last_update
 ${withFav ? ', EXISTS(SELECT 1 FROM favorites f WHERE f.software_id=s.id AND f.user_id=?) is_favorite' : ''}
 FROM software s JOIN categories c ON c.id=s.category_id
 LEFT JOIN software_versions v ON v.software_id=s.id AND v.is_latest=1`;
exports.SW_BASE = SW_BASE;
const SORTS = {
    downloads: 's.download_count DESC, s.name COLLATE NOCASE',
    recent: 's.created_at DESC, s.id DESC',
    rating: 'rating_avg DESC NULLS LAST, rating_count DESC, s.name COLLATE NOCASE',
    name: 's.name COLLATE NOCASE ASC',
    updated: 'last_update DESC, s.id DESC'
};
const like = (q) => '%' + q.replace(/[\\%_]/g, (m) => '\\' + m) + '%';
exports.like = like;
const parse = (schema, data) => {
    const r = schema.safeParse(data);
    if (!r.success)
        throw new ctx_1.HttpError(400, r.error.issues.map((i) => `${i.path.join('.') || 'value'}: ${i.message}`).join('; '));
    return r.data;
};
exports.parse = parse;
function listSoftware(ctx, q, uid) {
    const where = [];
    const args = [];
    if (uid)
        args.push(uid);
    if (q.status !== 'all') {
        where.push("s.status = 'active'");
    }
    if (q.category) {
        where.push('(c.slug = ? OR c.id = ?)');
        args.push(String(q.category), Number(q.category) || -1);
    }
    if (q.office === '1')
        where.push('s.is_office = 1');
    if (q.featured === '1')
        where.push('s.is_featured = 1');
    if (q.q) {
        const t = like(String(q.q).slice(0, 100));
        where.push(`(s.name LIKE ? ESCAPE '\\' OR s.publisher LIKE ? ESCAPE '\\' OR s.short_desc LIKE ? ESCAPE '\\' OR s.description LIKE ? ESCAPE '\\'
      OR c.name_en LIKE ? ESCAPE '\\' OR c.name_ar LIKE ? ESCAPE '\\'
      OR EXISTS (SELECT 1 FROM software_versions vv WHERE vv.software_id=s.id AND vv.version LIKE ? ESCAPE '\\'))`);
        args.push(t, t, t, t, t, t, t);
    }
    const w = where.length ? ' WHERE ' + where.join(' AND ') : '';
    const page = Math.max(1, parseInt(q.page) || 1);
    const size = Math.min(100, Math.max(1, parseInt(q.pageSize) || 24));
    const countArgs = uid ? args.slice(1) : args;
    const total = ctx.db.prepare(`SELECT COUNT(*) c FROM software s JOIN categories c ON c.id=s.category_id${w}`).get(...countArgs).c;
    const order = SORTS[q.sort] ?? SORTS.downloads;
    const items = ctx.db.prepare(`${SW_BASE(!!uid)}${w} ORDER BY ${order} LIMIT ? OFFSET ?`).all(...args, size, (page - 1) * size);
    return { items, total, page, pageSize: size };
}
function createApp(ctx, opts = {}) {
    const app = (0, express_1.default)();
    app.disable('x-powered-by');
    app.use((0, helmet_1.default)({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
    app.use((0, cors_1.default)({ origin: (o, cb) => cb(null, !o || o === 'null' || /^(file:|app:|https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$)/.test(o) || (process.env.CORS_ORIGINS || '').split(',').includes(o)) }));
    app.use(express_1.default.json({ limit: '2mb' }));
    app.use((0, ctx_1.authOptional)(ctx));
    app.use((req, _res, next) => { req.ctx = ctx; next(); });
    const limiter = (max) => opts.rateLimit === false ? (_q, _s, n) => n() : (0, express_rate_limit_1.default)({ windowMs: 15 * 60_000, max, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many attempts. Please try again later.' } });
    const api = express_1.default.Router();
    api.get('/health', (_q, r) => r.json({ ok: true, time: new Date().toISOString() }));
    api.get('/brand', (_q, r) => r.json(JSON.parse((0, db_1.getSetting)(ctx.db, 'brand', '{}'))));
    // ---------- AUTH ----------
    const pwSchema = zod_1.z.string().min(8, 'Password must be at least 8 characters').max(128);
    const issue = (userId, role, device, appVersion) => {
        const sid = crypto_1.default.randomUUID();
        const exp = new Date(Date.now() + 30 * 86400_000);
        ctx.db.prepare('INSERT INTO user_sessions (id,user_id,device_id,app_version,expires_at) VALUES (?,?,?,?,?)').run(sid, userId, device ?? null, appVersion ?? null, exp.toISOString().slice(0, 19).replace('T', ' '));
        ctx.db.prepare("UPDATE users SET last_seen_at = datetime('now') WHERE id = ?").run(userId);
        return jsonwebtoken_1.default.sign({ uid: userId, sid, role }, ctx.jwtSecret, { algorithm: 'HS256', expiresIn: '30d' });
    };
    const pubUser = (u) => ({ id: u.id, email: u.email, username: u.username, role: u.role, status: u.status, avatar: u.avatar, preferences: JSON.parse(u.preferences || '{}'), created_at: u.created_at });
    const createUser = async (email, username, password, role) => {
        const hash = await bcryptjs_1.default.hash(password, ctx.bcryptCost);
        try {
            const r = ctx.db.prepare('INSERT INTO users (email,username,password_hash,role) VALUES (?,?,?,?)').run(email.trim(), username.trim(), hash, role);
            return ctx.db.prepare('SELECT * FROM users WHERE id=?').get(r.lastInsertRowid);
        }
        catch (e) {
            if (String(e.code).startsWith('SQLITE_CONSTRAINT'))
                throw new ctx_1.HttpError(409, 'An account with this email already exists');
            throw e;
        }
    };
    const regSchema = zod_1.z.object({ email: zod_1.z.string().email().max(200), username: zod_1.z.string().trim().min(2).max(60), password: pwSchema, device_id: zod_1.z.string().max(64).optional(), app_version: zod_1.z.string().max(20).optional() });
    api.get('/auth/status', (_q, r) => r.json({ needsSetup: ctx.db.prepare("SELECT COUNT(*) c FROM users WHERE role='admin'").get().c === 0 }));
    api.post('/auth/setup', limiter(10), (0, ctx_1.ah)(async (req, res) => {
        if (ctx.db.prepare("SELECT COUNT(*) c FROM users WHERE role='admin'").get().c > 0)
            throw new ctx_1.HttpError(403, 'Setup already completed');
        const b = parse(regSchema, req.body);
        const u = await createUser(b.email, b.username, b.password, 'admin');
        res.status(201).json({ token: issue(u.id, u.role, b.device_id, b.app_version), user: pubUser(u) });
    }));
    api.post('/auth/register', limiter(20), (0, ctx_1.ah)(async (req, res) => {
        const b = parse(regSchema, req.body);
        const u = await createUser(b.email, b.username, b.password, 'user');
        (0, ctx_1.notifyUsers)(ctx, [u.id], 'welcome', 'Welcome to AHMED SOFTWARE HUB', 'Browse the store, add favorites and download official software.', null);
        res.status(201).json({ token: issue(u.id, u.role, b.device_id, b.app_version), user: pubUser(u) });
    }));
    api.post('/auth/login', limiter(30), (0, ctx_1.ah)(async (req, res) => {
        const b = parse(zod_1.z.object({ email: zod_1.z.string().email(), password: zod_1.z.string().min(1).max(128), device_id: zod_1.z.string().max(64).optional(), app_version: zod_1.z.string().max(20).optional() }), req.body);
        const u = ctx.db.prepare('SELECT * FROM users WHERE email = ?').get(b.email);
        const ok = await bcryptjs_1.default.compare(b.password, u?.password_hash ?? '$2a$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvali');
        if (!u || !ok)
            throw new ctx_1.HttpError(401, 'Incorrect email or password');
        if (u.status !== 'active')
            throw new ctx_1.HttpError(403, 'This account has been suspended');
        res.json({ token: issue(u.id, u.role, b.device_id, b.app_version), user: pubUser(u) });
    }));
    api.post('/auth/logout', ctx_1.requireAuth, (req, res) => {
        ctx.db.prepare('UPDATE user_sessions SET revoked=1 WHERE id=?').run(req.user.sid);
        res.json({ ok: true });
    });
    api.post('/auth/forgot', limiter(10), (0, ctx_1.ah)(async (req, res) => {
        const { email } = parse(zod_1.z.object({ email: zod_1.z.string().email() }), req.body);
        const u = ctx.db.prepare('SELECT id,email FROM users WHERE email=?').get(email);
        if (u) {
            ctx.db.prepare('INSERT INTO password_resets (user_id) VALUES (?)').run(u.id);
            const admins = ctx.db.prepare("SELECT id FROM users WHERE role='admin' AND status='active'").all().map((a) => a.id);
            (0, ctx_1.notifyUsers)(ctx, admins, 'reset_request', 'Password reset requested', `${u.email} asked for a password reset. Open Admin → Users to issue a one-time reset code.`, null);
        }
        res.json({ ok: true, message: 'If the account exists, the administrator has been notified and can issue a one-time reset code.' });
    }));
    api.post('/auth/reset', limiter(10), (0, ctx_1.ah)(async (req, res) => {
        const b = parse(zod_1.z.object({ email: zod_1.z.string().email(), code: zod_1.z.string().min(6).max(32), password: pwSchema }), req.body);
        const u = ctx.db.prepare('SELECT id FROM users WHERE email=?').get(b.email);
        const row = u && ctx.db.prepare("SELECT * FROM password_resets WHERE user_id=? AND used=0 AND code_hash IS NOT NULL AND expires_at > datetime('now') ORDER BY id DESC LIMIT 1").get(u.id);
        if (!row || !(await bcryptjs_1.default.compare(b.code.trim(), row.code_hash)))
            throw new ctx_1.HttpError(400, 'Invalid or expired reset code');
        const hash = await bcryptjs_1.default.hash(b.password, ctx.bcryptCost);
        ctx.db.transaction(() => {
            ctx.db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(hash, u.id);
            ctx.db.prepare('UPDATE password_resets SET used=1 WHERE id=?').run(row.id);
            ctx.db.prepare('UPDATE user_sessions SET revoked=1 WHERE user_id=?').run(u.id);
        })();
        res.json({ ok: true });
    }));
    // ---------- CATALOG ----------
    api.get('/categories', (_q, r) => r.json(ctx.db.prepare(`SELECT c.*, (SELECT COUNT(*) FROM software s WHERE s.category_id=c.id AND s.status='active') software_count FROM categories c ORDER BY sort_order, id`).all()));
    api.get('/software', (req, res) => res.json(listSoftware(ctx, req.query, req.user?.id)));
    api.get('/search/suggest', (req, res) => {
        const q = String(req.query.q ?? '').trim().slice(0, 60);
        if (!q)
            return res.json([]);
        const t = like(q);
        const sw = ctx.db.prepare(`SELECT id, name, 'software' kind, icon_url FROM software WHERE status='active' AND name LIKE ? ESCAPE '\\' ORDER BY download_count DESC, name LIMIT 6`).all(t);
        const cats = ctx.db.prepare(`SELECT id, name_en name, 'category' kind, slug FROM categories WHERE name_en LIKE ? ESCAPE '\\' OR name_ar LIKE ? ESCAPE '\\' LIMIT 3`).all(t, t);
        res.json([...sw, ...cats]);
    });
    api.get('/software/:id', (req, res) => {
        const uid = req.user?.id;
        const id = Number(req.params.id);
        const row = ctx.db.prepare(`${SW_BASE(!!uid)} WHERE s.id = ?`).get(...(uid ? [uid, id] : [id]));
        if (!row)
            throw new ctx_1.HttpError(404, 'Software not found');
        const full = ctx.db.prepare('SELECT description,screenshots,website_url,requirements,license FROM software WHERE id=?').get(id);
        const versions = ctx.db.prepare('SELECT * FROM software_versions WHERE software_id=? ORDER BY is_latest DESC, COALESCE(release_date, created_at) DESC, id DESC').all(id);
        const links = ctx.db.prepare('SELECT l.* FROM download_links l JOIN software_versions v ON v.id=l.version_id WHERE v.software_id=? AND l.is_active=1').all(id);
        for (const v of versions)
            v.links = links.filter((l) => l.version_id === v.id).map((l) => ({ id: l.id, label: l.label, kind: l.kind, official_site: l.official_site, url: l.url, last_checked_at: l.last_checked_at, last_status: l.last_status }));
        const ratings = ctx.db.prepare('SELECT r.stars, r.comment, r.created_at, u.username FROM ratings r JOIN users u ON u.id=r.user_id WHERE r.software_id=? ORDER BY r.created_at DESC LIMIT 20').all(id);
        const myRating = uid ? ctx.db.prepare('SELECT stars, comment FROM ratings WHERE user_id=? AND software_id=?').get(uid, id) : null;
        const related = ctx.db.prepare(`${SW_BASE(false)} WHERE s.category_id=? AND s.id<>? AND s.status='active' ORDER BY s.download_count DESC LIMIT 6`).all(row.category_id, id);
        const stats = ctx.db.prepare(`SELECT
      SUM(status='completed') completed, SUM(status='initiated' OR status='completed' OR status='failed' OR status='cancelled') clicks,
      COUNT(DISTINCT CASE WHEN status='completed' THEN user_id END) unique_users,
      SUM(status='completed' AND created_at >= datetime('now','-30 days')) last_30_days FROM downloads WHERE software_id=?`).get(id);
        res.json({ ...row, ...full, screenshots: JSON.parse(full.screenshots || '[]'), versions, ratings, myRating, related, stats: { completed: stats.completed ?? 0, clicks: stats.clicks ?? 0, unique_users: stats.unique_users ?? 0, last_30_days: stats.last_30_days ?? 0 } });
    });
    api.post('/software/:id/view', (0, ctx_1.ah)(async (req, res) => {
        const id = Number(req.params.id);
        const uid = req.user?.id ?? null;
        const exists = ctx.db.prepare('SELECT id FROM software WHERE id=?').get(id);
        if (!exists)
            throw new ctx_1.HttpError(404, 'Software not found');
        const dev = typeof req.body?.device_id === 'string' ? req.body.device_id.slice(0, 64) : null;
        const recent = ctx.db.prepare(`SELECT 1 FROM analytics_events WHERE type='view' AND software_id=? AND ${uid ? 'user_id=?' : 'device_id=?'} AND created_at > datetime('now','-5 minutes')`).get(id, uid ?? dev);
        if (!recent && (uid || dev)) {
            ctx.db.prepare('UPDATE software SET view_count=view_count+1 WHERE id=?').run(id);
            ctx.db.prepare("INSERT INTO analytics_events (user_id,device_id,type,software_id) VALUES (?,?, 'view', ?)").run(uid, uid ? null : dev, id);
        }
        res.json({ ok: true });
    }));
    api.put('/software/:id/rating', ctx_1.requireAuth, (req, res) => {
        const b = parse(zod_1.z.object({ stars: zod_1.z.number().int().min(1).max(5), comment: zod_1.z.string().max(1000).default('') }), req.body);
        const id = Number(req.params.id);
        if (!ctx.db.prepare('SELECT id FROM software WHERE id=?').get(id))
            throw new ctx_1.HttpError(404, 'Software not found');
        ctx.db.prepare(`INSERT INTO ratings (user_id,software_id,stars,comment) VALUES (?,?,?,?) ON CONFLICT(user_id,software_id) DO UPDATE SET stars=excluded.stars, comment=excluded.comment, created_at=datetime('now')`).run(req.user.id, id, b.stars, b.comment);
        res.json({ ok: true });
    });
    api.get('/collections', (_q, r) => r.json(ctx.db.prepare(`SELECT c.*, CASE WHEN c.rule IS NULL THEN (SELECT COUNT(*) FROM collection_items i WHERE i.collection_id=c.id) ELSE NULL END item_count FROM collections c ORDER BY sort_order, id`).all()));
    api.get('/collections/:id', (req, res) => {
        const uid = req.user?.id;
        const c = ctx.db.prepare('SELECT * FROM collections WHERE id=? OR slug=?').get(Number(req.params.id) || -1, req.params.id);
        if (!c)
            throw new ctx_1.HttpError(404, 'Collection not found');
        let items;
        if (c.rule === 'new_this_month')
            items = ctx.db.prepare(`${SW_BASE(!!uid)} WHERE s.status='active' AND s.created_at >= datetime('now','-30 days') ORDER BY s.created_at DESC LIMIT 50`).all(...(uid ? [uid] : []));
        else if (c.rule === 'most_popular')
            items = ctx.db.prepare(`${SW_BASE(!!uid)} WHERE s.status='active' ORDER BY s.download_count DESC, s.view_count DESC LIMIT 20`).all(...(uid ? [uid] : []));
        else
            items = ctx.db.prepare(`${SW_BASE(!!uid)} JOIN collection_items ci ON ci.software_id=s.id WHERE ci.collection_id=? AND s.status='active' ORDER BY ci.position`).all(...(uid ? [uid, c.id] : [c.id]));
        res.json({ ...c, items });
    });
    api.get('/stats', (_q, res) => {
        const n = (sql) => ctx.db.prepare(sql).get().c;
        res.json({
            software: n("SELECT COUNT(*) c FROM software WHERE status='active'"),
            downloads: n("SELECT COUNT(*) c FROM downloads WHERE status='completed'"),
            users: n('SELECT COUNT(*) c FROM users'),
            active_users: n(`SELECT COUNT(DISTINCT COALESCE('u'||user_id,'d'||device_id)) c FROM analytics_events WHERE type IN ('app_open','heartbeat') AND created_at >= datetime('now','-30 days')`),
            new_software: n("SELECT COUNT(*) c FROM software WHERE created_at >= datetime('now','-30 days')"),
            categories: n('SELECT COUNT(*) c FROM categories'),
            daily: ctx.db.prepare(`SELECT date(created_at) day, SUM(status='completed') downloads FROM downloads WHERE created_at >= datetime('now','-14 days') GROUP BY day ORDER BY day`).all()
        });
    });
    api.post('/analytics/event', (0, ctx_1.ah)(async (req, res) => {
        const b = parse(zod_1.z.object({ type: zod_1.z.enum(['app_open', 'heartbeat', 'search']), device_id: zod_1.z.string().max(64).optional(), meta: zod_1.z.record(zod_1.z.string().max(100)).optional() }), req.body);
        const user = req.user;
        if (!user && !b.device_id)
            return res.json({ ok: true, skipped: true });
        if (user) {
            const p = JSON.parse(ctx.db.prepare('SELECT preferences FROM users WHERE id=?').get(user.id).preferences || '{}');
            if (p.privacy?.analytics === false)
                return res.json({ ok: true, skipped: true });
            ctx.db.prepare("UPDATE users SET last_seen_at=datetime('now') WHERE id=?").run(user.id);
            ctx.db.prepare("UPDATE user_sessions SET last_seen_at=datetime('now') WHERE id=?").run(user.sid);
        }
        const key = user ? 'user_id=?' : 'device_id=?';
        if (b.type === 'heartbeat') {
            const dup = ctx.db.prepare(`SELECT 1 FROM analytics_events WHERE type IN ('heartbeat','app_open') AND ${key} AND created_at > datetime('now','-4 minutes')`).get(user ? user.id : b.device_id);
            if (dup)
                return res.json({ ok: true, deduped: true });
        }
        const meta = b.type === 'search' ? JSON.stringify({ q: String(b.meta?.q ?? '').slice(0, 60) }) : '{}';
        ctx.db.prepare('INSERT INTO analytics_events (user_id,device_id,type,meta) VALUES (?,?,?,?)').run(user?.id ?? null, user ? null : b.device_id, b.type, meta);
        ctx.pgMirror?.({ type: b.type, actor: user ? 'u' + user.id : 'd' + b.device_id, software_id: null, created_at: new Date().toISOString() });
        res.json({ ok: true });
    }));
    // ---------- USER (authenticated) ----------
    const me = express_1.default.Router();
    me.use(ctx_1.requireAuth);
    const uidOf = (req) => req.user.id;
    api.use('/me', me);
    me.get('/', (req, res) => res.json(pubUser(ctx.db.prepare('SELECT * FROM users WHERE id=?').get(uidOf(req)))));
    me.patch('/', (0, ctx_1.ah)(async (req, res) => {
        const b = parse(zod_1.z.object({ username: zod_1.z.string().trim().min(2).max(60).optional(), avatar: zod_1.z.string().nullable().optional(), preferences: zod_1.z.record(zod_1.z.any()).optional() }), req.body);
        if (b.avatar !== undefined) {
            const e = (0, security_1.validateImage)(b.avatar, 300 * 1024);
            if (e)
                throw new ctx_1.HttpError(400, e);
        }
        const cur = ctx.db.prepare('SELECT * FROM users WHERE id=?').get(uidOf(req));
        const prefs = b.preferences ? JSON.stringify({ ...JSON.parse(cur.preferences || '{}'), ...b.preferences }).slice(0, 8000) : cur.preferences;
        ctx.db.prepare('UPDATE users SET username=?, avatar=?, preferences=? WHERE id=?').run(b.username ?? cur.username, b.avatar === undefined ? cur.avatar : b.avatar, prefs, cur.id);
        res.json(pubUser(ctx.db.prepare('SELECT * FROM users WHERE id=?').get(cur.id)));
    }));
    me.post('/password', (0, ctx_1.ah)(async (req, res) => {
        const b = parse(zod_1.z.object({ current: zod_1.z.string().max(128), password: pwSchema }), req.body);
        const u = ctx.db.prepare('SELECT * FROM users WHERE id=?').get(uidOf(req));
        if (!(await bcryptjs_1.default.compare(b.current, u.password_hash)))
            throw new ctx_1.HttpError(400, 'Current password is incorrect');
        ctx.db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(await bcryptjs_1.default.hash(b.password, ctx.bcryptCost), u.id);
        ctx.db.prepare('UPDATE user_sessions SET revoked=1 WHERE user_id=? AND id<>?').run(u.id, req.user.sid);
        res.json({ ok: true });
    }));
    me.delete('/', (0, ctx_1.ah)(async (req, res) => {
        const b = parse(zod_1.z.object({ password: zod_1.z.string().max(128) }), req.body);
        const u = ctx.db.prepare('SELECT * FROM users WHERE id=?').get(uidOf(req));
        if (!(await bcryptjs_1.default.compare(b.password, u.password_hash)))
            throw new ctx_1.HttpError(400, 'Password is incorrect');
        if (u.role === 'admin' && ctx.db.prepare("SELECT COUNT(*) c FROM users WHERE role='admin'").get().c <= 1)
            throw new ctx_1.HttpError(400, 'The last administrator cannot delete their account');
        ctx.db.prepare('DELETE FROM users WHERE id=?').run(u.id);
        res.json({ ok: true });
    }));
    me.get('/favorites', (req, res) => {
        const pins = new Map(ctx.db.prepare('SELECT software_id, pinned FROM favorites WHERE user_id=?').all(uidOf(req)).map((r) => [r.software_id, !!r.pinned]));
        const rows = ctx.db.prepare(`${SW_BASE(true)} JOIN favorites fv ON fv.software_id=s.id AND fv.user_id=? ORDER BY fv.pinned DESC, fv.created_at DESC`).all(uidOf(req), uidOf(req));
        res.json(rows.map((r) => ({ ...r, pinned: pins.get(r.id) ?? false })));
    });
    me.put('/favorites/:id', (req, res) => {
        const id = Number(req.params.id);
        if (!ctx.db.prepare('SELECT id FROM software WHERE id=?').get(id))
            throw new ctx_1.HttpError(404, 'Software not found');
        ctx.db.prepare('INSERT OR IGNORE INTO favorites (user_id,software_id) VALUES (?,?)').run(uidOf(req), id);
        res.json({ ok: true });
    });
    me.delete('/favorites/:id', (req, res) => { ctx.db.prepare('DELETE FROM favorites WHERE user_id=? AND software_id=?').run(uidOf(req), Number(req.params.id)); res.json({ ok: true }); });
    me.patch('/favorites/:id/pin', (req, res) => {
        const pinned = req.body?.pinned ? 1 : 0;
        const r = ctx.db.prepare('UPDATE favorites SET pinned=? WHERE user_id=? AND software_id=?').run(pinned, uidOf(req), Number(req.params.id));
        if (!r.changes)
            throw new ctx_1.HttpError(404, 'Add the software to favorites first');
        res.json({ ok: true });
    });
    me.get('/recent', (req, res) => res.json(ctx.db.prepare(`${SW_BASE(true)} JOIN (SELECT software_id, MAX(created_at) t FROM analytics_events WHERE user_id=? AND type='view' AND software_id IS NOT NULL GROUP BY software_id ORDER BY t DESC LIMIT 12) rv ON rv.software_id=s.id ORDER BY rv.t DESC`).all(uidOf(req), uidOf(req))));
    me.get('/recommendations', (req, res) => {
        const uid = uidOf(req);
        const rows = ctx.db.prepare(`${SW_BASE(true)} WHERE s.status='active'
      AND s.id NOT IN (SELECT software_id FROM favorites WHERE user_id=?)
      AND s.id NOT IN (SELECT software_id FROM downloads WHERE user_id=? AND status='completed')
      ORDER BY (SELECT COUNT(*) FROM (SELECT software_id FROM favorites WHERE user_id=? UNION ALL SELECT software_id FROM downloads WHERE user_id=? AND status='completed') x JOIN software xs ON xs.id=x.software_id WHERE xs.category_id=s.category_id) DESC,
      s.is_featured DESC, s.download_count DESC, rating_avg DESC NULLS LAST LIMIT 12`).all(uid, uid, uid, uid, uid);
        res.json(rows);
    });
    me.get('/updates', (req, res) => {
        res.json(ctx.db.prepare(`SELECT s.id, s.name, s.icon_url, s.slug, iv.version installed_version, lv.version latest_version, lv.release_date, lv.release_notes
      FROM (SELECT software_id, version_id, MAX(completed_at) t FROM downloads WHERE user_id=? AND status='completed' AND version_id IS NOT NULL GROUP BY software_id) d
      JOIN software s ON s.id=d.software_id AND s.status='active'
      JOIN software_versions iv ON iv.id=d.version_id
      JOIN software_versions lv ON lv.software_id=s.id AND lv.is_latest=1
      WHERE iv.version <> lv.version`).all(uidOf(req)));
    });
    me.get('/notifications', (req, res) => res.json({
        items: ctx.db.prepare('SELECT * FROM notifications WHERE user_id=? ORDER BY created_at DESC, id DESC LIMIT 100').all(uidOf(req)),
        unread: ctx.db.prepare('SELECT COUNT(*) c FROM notifications WHERE user_id=? AND is_read=0').get(uidOf(req)).c
    }));
    me.post('/notifications/read', (req, res) => {
        const ids = Array.isArray(req.body?.ids) ? req.body.ids.filter((n) => Number.isInteger(n)) : null;
        if (ids) {
            const st = ctx.db.prepare('UPDATE notifications SET is_read=1 WHERE user_id=? AND id=?');
            ids.forEach((i) => st.run(uidOf(req), i));
        }
        else
            ctx.db.prepare('UPDATE notifications SET is_read=1 WHERE user_id=?').run(uidOf(req));
        res.json({ ok: true });
    });
    me.delete('/notifications', (req, res) => { ctx.db.prepare('DELETE FROM notifications WHERE user_id=?').run(uidOf(req)); res.json({ ok: true }); });
    // downloads: click -> complete/fail, kept distinct for analytics
    me.get('/downloads', (req, res) => res.json(ctx.db.prepare(`SELECT d.id,d.status,d.bytes,d.created_at,d.completed_at,s.id software_id,s.name,s.icon_url,v.version FROM downloads d JOIN software s ON s.id=d.software_id LEFT JOIN software_versions v ON v.id=d.version_id WHERE d.user_id=? ORDER BY d.created_at DESC LIMIT 200`).all(uidOf(req))));
    me.delete('/downloads', (req, res) => { ctx.db.prepare("DELETE FROM downloads WHERE user_id=? AND status IN ('failed','cancelled','initiated')").run(uidOf(req)); res.json({ ok: true, note: 'Completed downloads stay in aggregate statistics' }); });
    me.post('/downloads', (req, res) => {
        const b = parse(zod_1.z.object({ software_id: zod_1.z.number().int(), version_id: zod_1.z.number().int().optional(), link_id: zod_1.z.number().int().optional() }), req.body);
        const sw = ctx.db.prepare('SELECT id,name,status FROM software WHERE id=?').get(b.software_id);
        if (!sw)
            throw new ctx_1.HttpError(404, 'Software not found');
        const ver = (b.version_id ? ctx.db.prepare('SELECT * FROM software_versions WHERE id=? AND software_id=?').get(b.version_id, sw.id) : ctx.db.prepare('SELECT * FROM software_versions WHERE software_id=? AND is_latest=1').get(sw.id));
        if (!ver)
            throw new ctx_1.HttpError(404, 'No version available');
        const link = (b.link_id ? ctx.db.prepare('SELECT * FROM download_links WHERE id=? AND version_id=? AND is_active=1').get(b.link_id, ver.id) : ctx.db.prepare('SELECT * FROM download_links WHERE version_id=? AND is_active=1 ORDER BY (kind=\'direct\') DESC, id LIMIT 1').get(ver.id));
        if (!link)
            throw new ctx_1.HttpError(404, 'No active download link for this version');
        const uid = uidOf(req);
        const dup = ctx.db.prepare("SELECT id FROM downloads WHERE user_id=? AND link_id=? AND status='initiated' AND created_at > datetime('now','-10 seconds')").get(uid, link.id);
        let id = dup?.id;
        if (!id) {
            id = ctx.db.prepare('INSERT INTO downloads (user_id,software_id,version_id,link_id) VALUES (?,?,?,?)').run(uid, sw.id, ver.id, link.id).lastInsertRowid;
            ctx.db.prepare("INSERT INTO analytics_events (user_id,type,software_id,meta) VALUES (?, 'download_click', ?, ?)").run(uid, sw.id, JSON.stringify({ kind: link.kind }));
        }
        res.json({ download_id: Number(id), url: link.url, kind: link.kind, sha256: ver.sha256, version: ver.version, file_size: ver.file_size, software: sw.name });
    });
    const finish = (status) => (req, res) => {
        const id = Number(req.params.id);
        const uid = uidOf(req);
        const d = ctx.db.prepare('SELECT * FROM downloads WHERE id=? AND user_id=?').get(id, uid);
        if (!d)
            throw new ctx_1.HttpError(404, 'Download not found');
        const link = ctx.db.prepare('SELECT kind FROM download_links WHERE id=?').get(d.link_id);
        if (status === 'completed' && link?.kind !== 'direct')
            throw new ctx_1.HttpError(400, 'Only direct downloads tracked by the app can be marked successful');
        if (d.status === 'initiated') {
            ctx.db.transaction(() => {
                ctx.db.prepare("UPDATE downloads SET status=?, bytes=?, completed_at=datetime('now') WHERE id=?").run(status, Number.isFinite(req.body?.bytes) ? req.body.bytes : null, id);
                if (status === 'completed')
                    ctx.db.prepare('UPDATE software SET download_count=download_count+1 WHERE id=?').run(d.software_id);
                ctx.db.prepare('INSERT INTO analytics_events (user_id,type,software_id) VALUES (?,?,?)').run(uid, status === 'completed' ? 'download_success' : 'download_failed', d.software_id);
                if (status !== 'cancelled') {
                    const nm = ctx.db.prepare('SELECT name FROM software WHERE id=?').get(d.software_id)?.name ?? 'Software';
                    (0, ctx_1.notifyUsers)(ctx, [uid], 'download', status === 'completed' ? `Download complete: ${nm}` : `Download failed: ${nm}`, '', d.software_id);
                }
            })();
        }
        res.json({ ok: true, status: ctx.db.prepare('SELECT status FROM downloads WHERE id=?').get(id).status });
    };
    me.post('/downloads/:id/complete', finish('completed'));
    me.post('/downloads/:id/fail', finish('failed'));
    me.post('/downloads/:id/cancel', finish('cancelled'));
    api.use('/admin', (0, admin_1.adminRouter)(ctx));
    app.use('/api', api);
    app.use('/api', (_req, _res, next) => next(new ctx_1.HttpError(404, 'Not found')));
    app.use((err, _req, res, _next) => {
        if (err instanceof ctx_1.HttpError)
            return res.status(err.status).json({ error: err.message, ...err.extra });
        if (err?.type === 'entity.too.large')
            return res.status(413).json({ error: 'Request too large' });
        if (err instanceof SyntaxError)
            return res.status(400).json({ error: 'Malformed JSON' });
        console.error('[server error]', err);
        try {
            require('fs').appendFileSync(require('path').join(ctx.dataDir, 'error.log'), `${new Date().toISOString()} ${err?.stack || err}\n`);
        }
        catch { /* ignore */ }
        res.status(500).json({ error: 'Internal server error' });
    });
    return app;
}
