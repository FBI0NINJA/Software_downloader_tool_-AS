"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildContext = buildContext;
exports.startServer = startServer;
const crypto_1 = __importDefault(require("crypto"));
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const db_1 = require("./db");
const seed_1 = require("./seed");
const app_1 = require("./app");
function buildContext(o) {
    const dbFile = o.dbFile ?? path_1.default.join(o.dataDir, 'hub.db');
    fs_1.default.mkdirSync(o.dataDir, { recursive: true });
    const ctx = {
        db: (0, db_1.openDb)(dbFile), dbFile, dataDir: o.dataDir, jwtSecret: '', bcryptCost: o.bcryptCost ?? 12,
        reopen() { ctx.db = (0, db_1.openDb)(dbFile); }
    };
    (0, seed_1.seed)(ctx.db);
    ctx.jwtSecret = process.env.JWT_SECRET || (0, db_1.getSetting)(ctx.db, 'jwt_secret') || (() => { const s = crypto_1.default.randomBytes(48).toString('hex'); (0, db_1.setSetting)(ctx.db, 'jwt_secret', s); return s; })();
    // Optional admin bootstrap for hosted deployments
    const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
    if (ADMIN_EMAIL && ADMIN_PASSWORD && ADMIN_PASSWORD.length >= 8 && !ctx.db.prepare('SELECT 1 FROM users WHERE email=?').get(ADMIN_EMAIL)) {
        ctx.db.prepare("INSERT INTO users (email,username,password_hash,role) VALUES (?,?,?,'admin')").run(ADMIN_EMAIL, 'Administrator', bcryptjs_1.default.hashSync(ADMIN_PASSWORD, ctx.bcryptCost));
    }
    attachPostgres(ctx);
    return ctx;
}
/** Optional shared analytics mirror to PostgreSQL / Supabase (set DATABASE_URL). */
function attachPostgres(ctx) {
    const url = process.env.DATABASE_URL;
    if (!url)
        return;
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { Pool } = require('pg');
    const pool = new Pool({ connectionString: url, ssl: process.env.PGSSL === 'false' ? false : { rejectUnauthorized: true }, max: 3 });
    pool.query(`CREATE TABLE IF NOT EXISTS hub_analytics_events (id BIGSERIAL PRIMARY KEY, type TEXT NOT NULL, actor TEXT NOT NULL, software_id INT, created_at TIMESTAMPTZ NOT NULL)`)
        .catch((e) => console.error('[pg] init failed:', e.message));
    ctx.pgMirror = (ev) => { pool.query('INSERT INTO hub_analytics_events (type,actor,software_id,created_at) VALUES ($1,$2,$3,$4)', [ev.type, ev.actor, ev.software_id, ev.created_at]).catch((e) => console.error('[pg] insert failed:', e.message)); };
}
function startServer(o) {
    const ctx = buildContext(o);
    const app = (0, app_1.createApp)(ctx, { rateLimit: o.rateLimit });
    return new Promise((resolve, reject) => {
        const server = app.listen(o.port ?? 0, o.host ?? '127.0.0.1', () => resolve({ server, port: server.address().port, ctx }));
        server.on('error', reject);
    });
}
if (require.main === module) {
    const dataDir = process.env.DATA_DIR || path_1.default.join(process.cwd(), 'data');
    startServer({ dataDir, port: Number(process.env.PORT) || 4777, host: process.env.HOST || '127.0.0.1' })
        .then(({ port }) => console.log(`AHMED SOFTWARE HUB API listening on http://${process.env.HOST || '127.0.0.1'}:${port} (data: ${dataDir})`))
        .catch((e) => { console.error(e); process.exit(1); });
}
