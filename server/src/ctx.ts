import type { Request, Response, NextFunction, RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import type { DB } from './db';

export interface Ctx {
  db: DB;
  dbFile: string;
  dataDir: string;
  jwtSecret: string;
  bcryptCost: number;
  reopen: () => void;
  pgMirror?: (ev: { type: string; actor: string; software_id: number | null; created_at: string }) => void;
}

export class HttpError extends Error {
  constructor(public status: number, message: string, public extra?: Record<string, unknown>) { super(message); }
}

export interface AuthUser { id: number; role: 'admin' | 'user'; sid: string; email: string }
export type AReq = Request & { user?: AuthUser; ctx?: Ctx };

export const ah = (fn: (req: AReq, res: Response) => any): RequestHandler => (req, res, next) =>
  Promise.resolve(fn(req as AReq, res)).catch(next);

export function authOptional(ctx: Ctx): RequestHandler {
  return (req, _res, next) => {
    const h = req.headers.authorization;
    if (h?.startsWith('Bearer ')) {
      try {
        const p = jwt.verify(h.slice(7), ctx.jwtSecret, { algorithms: ['HS256'] }) as any;
        const s = ctx.db.prepare(`SELECT s.revoked, s.expires_at, u.status, u.role, u.email FROM user_sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ? AND u.id = ?`).get(p.sid, p.uid) as any;
        if (s && !s.revoked && s.status === 'active' && new Date(s.expires_at + 'Z') > new Date()) {
          (req as AReq).user = { id: p.uid, role: s.role, sid: p.sid, email: s.email };
        }
      } catch { /* invalid token = anonymous */ }
    }
    next();
  };
}

export const requireAuth: RequestHandler = (req, _res, next) => {
  if (!(req as AReq).user) return next(new HttpError(401, 'Authentication required'));
  next();
};
export const requireAdmin: RequestHandler = (req, _res, next) => {
  const u = (req as AReq).user;
  if (!u) return next(new HttpError(401, 'Authentication required'));
  if (u.role !== 'admin') return next(new HttpError(403, 'Administrator permission required'));
  next();
};

export function audit(ctx: Ctx, req: AReq, action: string, target = '', details = '') {
  ctx.db.prepare('INSERT INTO admin_logs (admin_id, action, target, details) VALUES (?,?,?,?)').run(req.user?.id ?? null, action, target, details.slice(0, 2000));
}

export function notifyAll(ctx: Ctx, type: string, title: string, body: string, softwareId: number | null) {
  ctx.db.prepare(`INSERT INTO notifications (user_id,type,title,body,software_id)
    SELECT id, ?, ?, ?, ? FROM users WHERE status='active'`).run(type, title, body, softwareId);
}
export function notifyUsers(ctx: Ctx, ids: number[], type: string, title: string, body: string, softwareId: number | null) {
  const st = ctx.db.prepare('INSERT INTO notifications (user_id,type,title,body,software_id) VALUES (?,?,?,?,?)');
  for (const id of ids) st.run(id, type, title, body, softwareId);
}

export const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'item';
export const normName = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

export function csv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return '';
  const cols = Object.keys(rows[0]);
  const esc = (v: unknown) => {
    let s = v == null ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // CSV/formula injection guard
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  return '﻿' + [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\r\n');
}
