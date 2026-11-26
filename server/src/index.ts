import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import type { Server } from 'http';
import { openDb, getSetting, setSetting } from './db';
import { seed } from './seed';
import { createApp } from './app';
import type { Ctx } from './ctx';

export interface ServerOptions { dataDir: string; port?: number; host?: string; dbFile?: string; bcryptCost?: number; rateLimit?: boolean }

export function buildContext(o: ServerOptions): Ctx {
  const dbFile = o.dbFile ?? path.join(o.dataDir, 'hub.db');
  fs.mkdirSync(o.dataDir, { recursive: true });
  const ctx: Ctx = {
    db: openDb(dbFile), dbFile, dataDir: o.dataDir, jwtSecret: '', bcryptCost: o.bcryptCost ?? 12,
    reopen() { ctx.db = openDb(dbFile); }
  };
  seed(ctx.db);
  ctx.jwtSecret = process.env.JWT_SECRET || getSetting(ctx.db, 'jwt_secret') || (() => { const s = crypto.randomBytes(48).toString('hex'); setSetting(ctx.db, 'jwt_secret', s); return s; })();
  // Optional admin bootstrap for hosted deployments
  const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (ADMIN_EMAIL && ADMIN_PASSWORD && ADMIN_PASSWORD.length >= 8 && !ctx.db.prepare('SELECT 1 FROM users WHERE email=?').get(ADMIN_EMAIL)) {
    ctx.db.prepare("INSERT INTO users (email,username,password_hash,role) VALUES (?,?,?,'admin')").run(ADMIN_EMAIL, 'Administrator', bcrypt.hashSync(ADMIN_PASSWORD, ctx.bcryptCost));
  }
  attachPostgres(ctx);
  return ctx;
}

/** Optional shared analytics mirror to PostgreSQL / Supabase (set DATABASE_URL). */
function attachPostgres(ctx: Ctx) {
  const url = process.env.DATABASE_URL; if (!url) return;
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { Pool } = require('pg');
  const pool = new Pool({ connectionString: url, ssl: process.env.PGSSL === 'false' ? false : { rejectUnauthorized: true }, max: 3 });
  pool.query(`CREATE TABLE IF NOT EXISTS hub_analytics_events (id BIGSERIAL PRIMARY KEY, type TEXT NOT NULL, actor TEXT NOT NULL, software_id INT, created_at TIMESTAMPTZ NOT NULL)`)
    .catch((e: Error) => console.error('[pg] init failed:', e.message));
  ctx.pgMirror = (ev) => { pool.query('INSERT INTO hub_analytics_events (type,actor,software_id,created_at) VALUES ($1,$2,$3,$4)', [ev.type, ev.actor, ev.software_id, ev.created_at]).catch((e: Error) => console.error('[pg] insert failed:', e.message)); };
}

export function startServer(o: ServerOptions): Promise<{ server: Server; port: number; ctx: Ctx }> {
  const ctx = buildContext(o);
  const app = createApp(ctx, { rateLimit: o.rateLimit });
  return new Promise((resolve, reject) => {
    const server = app.listen(o.port ?? 0, o.host ?? '127.0.0.1', () => resolve({ server, port: (server.address() as any).port, ctx }));
    server.on('error', reject);
  });
}

if (require.main === module) {
  const dataDir = process.env.DATA_DIR || path.join(process.cwd(), 'data');
  startServer({ dataDir, port: Number(process.env.PORT) || 4777, host: process.env.HOST || '127.0.0.1' })
    .then(({ port }) => console.log(`AHMED SOFTWARE HUB API listening on http://${process.env.HOST || '127.0.0.1'}:${port} (data: ${dataDir})`))
    .catch((e) => { console.error(e); process.exit(1); });
}
