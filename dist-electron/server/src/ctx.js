"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.normName = exports.slugify = exports.requireAdmin = exports.requireAuth = exports.ah = exports.HttpError = void 0;
exports.authOptional = authOptional;
exports.audit = audit;
exports.notifyAll = notifyAll;
exports.notifyUsers = notifyUsers;
exports.csv = csv;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
class HttpError extends Error {
    status;
    extra;
    constructor(status, message, extra) {
        super(message);
        this.status = status;
        this.extra = extra;
    }
}
exports.HttpError = HttpError;
const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);
exports.ah = ah;
function authOptional(ctx) {
    return (req, _res, next) => {
        const h = req.headers.authorization;
        if (h?.startsWith('Bearer ')) {
            try {
                const p = jsonwebtoken_1.default.verify(h.slice(7), ctx.jwtSecret, { algorithms: ['HS256'] });
                const s = ctx.db.prepare(`SELECT s.revoked, s.expires_at, u.status, u.role, u.email FROM user_sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ? AND u.id = ?`).get(p.sid, p.uid);
                if (s && !s.revoked && s.status === 'active' && new Date(s.expires_at + 'Z') > new Date()) {
                    req.user = { id: p.uid, role: s.role, sid: p.sid, email: s.email };
                }
            }
            catch { /* invalid token = anonymous */ }
        }
        next();
    };
}
const requireAuth = (req, _res, next) => {
    if (!req.user)
        return next(new HttpError(401, 'Authentication required'));
    next();
};
exports.requireAuth = requireAuth;
const requireAdmin = (req, _res, next) => {
    const u = req.user;
    if (!u)
        return next(new HttpError(401, 'Authentication required'));
    if (u.role !== 'admin')
        return next(new HttpError(403, 'Administrator permission required'));
    next();
};
exports.requireAdmin = requireAdmin;
function audit(ctx, req, action, target = '', details = '') {
    ctx.db.prepare('INSERT INTO admin_logs (admin_id, action, target, details) VALUES (?,?,?,?)').run(req.user?.id ?? null, action, target, details.slice(0, 2000));
}
function notifyAll(ctx, type, title, body, softwareId) {
    ctx.db.prepare(`INSERT INTO notifications (user_id,type,title,body,software_id)
    SELECT id, ?, ?, ?, ? FROM users WHERE status='active'`).run(type, title, body, softwareId);
}
function notifyUsers(ctx, ids, type, title, body, softwareId) {
    const st = ctx.db.prepare('INSERT INTO notifications (user_id,type,title,body,software_id) VALUES (?,?,?,?,?)');
    for (const id of ids)
        st.run(id, type, title, body, softwareId);
}
const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'item';
exports.slugify = slugify;
const normName = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
exports.normName = normName;
function csv(rows) {
    if (!rows.length)
        return '';
    const cols = Object.keys(rows[0]);
    const esc = (v) => {
        let s = v == null ? '' : String(v);
        if (/^[=+\-@\t\r]/.test(s))
            s = "'" + s; // CSV/formula injection guard
        return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    return '﻿' + [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\r\n');
}
