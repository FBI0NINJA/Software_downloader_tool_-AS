import { app, BrowserWindow, dialog, ipcMain, Notification, shell, session } from 'electron';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { DownloadManager } from './downloads';
import { startServer } from '../server/src/index';

interface Config { serverUrl: string; downloadDir: string; maxConcurrent: number; speedLimitKBps: number; autoUpdateCheck: boolean; startWithWindows: boolean; notifications: boolean; language: 'en' | 'ar'; theme: 'dark' | 'light' | 'system' }
const EXEC_EXT = new Set(['.exe', '.msi', '.msix', '.msixbundle', '.appx', '.bat', '.cmd', '.ps1', '.vbs', '.js', '.jar', '.scr', '.com', '.lnk', '.reg', '.hta']);

let win: BrowserWindow | null = null; let splash: BrowserWindow | null = null;
let apiBase = ''; let config: Config; let dm: DownloadManager; let cfgFile = '';
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.quit();
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

const defaults = (): Config => ({ serverUrl: '', downloadDir: app.getPath('downloads'), maxConcurrent: 3, speedLimitKBps: 0, autoUpdateCheck: true, startWithWindows: false, notifications: true, language: 'en', theme: 'dark' });
function loadConfig() {
  cfgFile = path.join(app.getPath('userData'), 'config.json');
  try { config = { ...defaults(), ...JSON.parse(fs.readFileSync(cfgFile, 'utf8')) }; } catch { config = defaults(); }
}
const saveConfig = () => fs.writeFileSync(cfgFile, JSON.stringify(config, null, 2));
const isHttpsUrl = (u: unknown): u is string => { try { return typeof u === 'string' && new URL(u).protocol === 'https:'; } catch { return false; } };
const isServerUrl = (u: string) => { try { const x = new URL(u); return x.protocol === 'https:' || (x.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(x.hostname)); } catch { return false; } };

function createSplash() {
  splash = new BrowserWindow({ width: 460, height: 320, frame: false, resizable: false, transparent: false, alwaysOnTop: true, show: true, backgroundColor: '#070b1a', webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true } });
  const html = `<html><body style="margin:0;background:radial-gradient(circle at 30% 20%,#18235a,#070b1a);color:#fff;font-family:Segoe UI,Tahoma,sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;overflow:hidden">
  <div style="width:84px;height:84px;border-radius:22px;background:linear-gradient(135deg,#2f7bff,#8b5cf6);display:flex;align-items:center;justify-content:center;box-shadow:0 10px 40px rgba(47,123,255,.5);font-size:44px;font-weight:800">A</div>
  <h2 style="margin:18px 0 2px;letter-spacing:2px;font-size:20px">AHMED SOFTWARE HUB</h2><div style="opacity:.6;font-size:12px">Version ${app.getVersion()}</div>
  <div style="margin-top:26px;width:180px;height:4px;background:#ffffff22;border-radius:4px;overflow:hidden"><div style="width:40%;height:100%;background:linear-gradient(90deg,#2f7bff,#8b5cf6);border-radius:4px;animation:m 1.1s ease-in-out infinite alternate"></div></div>
  <style>@keyframes m{from{margin-left:0}to{margin-left:60%}}</style></body></html>`;
  splash.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
}

async function boot() {
  if (process.env.HUB_SMOKE_DIR) console.log('BOOT_START');
  loadConfig();
  createSplash();
  if (config.serverUrl && isServerUrl(config.serverUrl)) apiBase = config.serverUrl.replace(/\/+$/, '') + '/api';
  else {
    const s = await startServer({ dataDir: path.join(app.getPath('userData'), 'data'), port: 0 });
    apiBase = `http://127.0.0.1:${s.port}/api`;
  }
  dm = new DownloadManager(path.join(app.getPath('userData'), 'downloads.json'), { dir: config.downloadDir, maxConcurrent: config.maxConcurrent, speedLimitKBps: config.speedLimitKBps });
  dm.on('update', (i) => win?.webContents.send('dl:update', i));
  dm.on('cleared', () => win?.webContents.send('dl:cleared'));
  app.setLoginItemSettings({ openAtLogin: config.startWithWindows });
  registerIpc();

  const csp = `default-src 'self'; img-src 'self' data: https: ${apiBase.startsWith('http://') ? new URL(apiBase).origin : ''}; connect-src 'self' ${new URL(apiBase).origin}; style-src 'self' 'unsafe-inline'; script-src 'self'`;
  session.defaultSession.webRequest.onHeadersReceived((d, cb) => cb({ responseHeaders: { ...d.responseHeaders, 'Content-Security-Policy': [csp] } }));
  session.defaultSession.setPermissionRequestHandler((_w, _p, cb) => cb(false));

  win = new BrowserWindow({
    width: 1360, height: 860, minWidth: 980, minHeight: 640, show: false, backgroundColor: '#070b1a', title: 'AHMED SOFTWARE HUB', icon: path.join(app.getAppPath(), 'build/icon.png'),
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true, additionalArguments: [`--api-base=${apiBase}`] }
  });
  win.removeMenu();
  win.webContents.setWindowOpenHandler(({ url }) => { if (isHttpsUrl(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file://') && !url.startsWith('http://localhost:5173')) e.preventDefault(); });
  if (process.env.HUB_SMOKE_DIR) { win.webContents.on('console-message', (_e, l, m) => console.log('RENDERER', l, m)); win.webContents.on('did-fail-load', (_e, c, d) => console.log('FAILLOAD', c, d)); win.webContents.on('render-process-gone', (_e, d) => console.log('GONE', d.reason)); console.log('BOOT', apiBase); }
  win.once('ready-to-show', () => { splash?.destroy(); splash = null; win?.show(); });
  const dev = process.env.VITE_DEV_SERVER_URL;
  if (dev) await win.loadURL(dev); else await win.loadFile(path.join(app.getAppPath(), 'dist/index.html'));
  if (process.env.HUB_SMOKE_DIR) smokeTest(process.env.HUB_SMOKE_DIR);
}

/** Headless smoke test used in CI: HUB_SMOKE_DIR=/tmp/out electron . */
async function smokeTest(dir: string) {
  const w = win!; const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const js = (code: string) => w.webContents.executeJavaScript(code);
  const shot = async (name: string) => { await wait(900); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, name + '.png'), (await w.webContents.capturePage()).toPNG()); };
  const out: Record<string, unknown> = {};
  try {
    await wait(2000);
    out.bridge = await js('typeof window.hub'); out.nodeLeak = await js('typeof require + "," + typeof process');
    out.apiHealth = await js(`fetch((window.__api||'${apiBase}')+'/health').then(r=>r.json()).then(j=>j.ok)`);
    await shot('home');
    const setup = await js(`fetch('${apiBase}/auth/setup',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'admin@hub.local',username:'Ahmed',password:'SuperSecret123'})}).then(r=>r.json())`) as any;
    await js(`localStorage.setItem('hub.token', ${JSON.stringify(setup.token)}); location.reload()`); await wait(1800);
    for (const r of ['store', 'software/1', 'office', 'downloads', 'statistics', 'admin', 'settings']) { await js(`location.hash='#/${r}'`); await shot(r.replace('/', '_')); }
    await js(`window.hub.setConfig({language:'ar',theme:'light'})`); await js(`location.hash='#/store'; location.reload()`); await wait(1500); await shot('arabic_light');
    out.dir = await js('document.documentElement.dir'); out.title = w.getTitle();
    out.sys = await js('window.hub.systemInfo()');
  } catch (e: any) { out.error = String(e?.message || e); }
  console.log('SMOKE_RESULT ' + JSON.stringify(out)); setTimeout(() => app.exit(0), 300);
}

function registerIpc() {
  const need = (id: unknown) => { if (typeof id !== 'string') throw new Error('Invalid id'); const i = dm.items.get(id); if (!i) throw new Error('Download not found'); return i; };
  ipcMain.handle('config:get', () => ({ ...config, apiBase }));
  ipcMain.handle('config:set', (_e, patch: Partial<Config>) => {
    if (!patch || typeof patch !== 'object') throw new Error('Invalid config');
    const n: Partial<Config> = {};
    if (typeof patch.serverUrl === 'string') { if (patch.serverUrl && !isServerUrl(patch.serverUrl)) throw new Error('Server URL must be https:// (or http://localhost)'); n.serverUrl = patch.serverUrl.trim(); }
    if (typeof patch.downloadDir === 'string' && path.isAbsolute(patch.downloadDir)) { fs.mkdirSync(patch.downloadDir, { recursive: true }); n.downloadDir = patch.downloadDir; }
    if (Number.isInteger(patch.maxConcurrent)) n.maxConcurrent = Math.min(10, Math.max(1, patch.maxConcurrent!));
    if (typeof patch.speedLimitKBps === 'number') n.speedLimitKBps = Math.max(0, Math.min(1_000_000, Math.floor(patch.speedLimitKBps)));
    for (const k of ['autoUpdateCheck', 'startWithWindows', 'notifications'] as const) if (typeof patch[k] === 'boolean') (n as any)[k] = patch[k];
    if (patch.language === 'en' || patch.language === 'ar') n.language = patch.language;
    if (['dark', 'light', 'system'].includes(patch.theme as string)) n.theme = patch.theme;
    Object.assign(config, n); saveConfig();
    dm.setOptions({ dir: config.downloadDir, maxConcurrent: config.maxConcurrent, speedLimitKBps: config.speedLimitKBps });
    app.setLoginItemSettings({ openAtLogin: config.startWithWindows });
    return { ...config, apiBase, restartRequired: n.serverUrl !== undefined };
  });
  ipcMain.handle('app:info', () => ({ name: app.getName(), version: app.getVersion(), electron: process.versions.electron, node: process.versions.node, userData: app.getPath('userData') }));
  ipcMain.handle('system:info', async () => {
    const build = Number((os.release().split('.')[2]) || 0);
    let freeGB: number | null = null;
    try { const s = await fs.promises.statfs(config.downloadDir); freeGB = Math.round((Number(s.bavail) * Number(s.bsize)) / 1e9 * 10) / 10; } catch { /* ignore */ }
    return { windows: process.platform === 'win32' ? (build >= 22000 ? 'Windows 11' : 'Windows 10') + ` (build ${build})` : `${os.type()} ${os.release()}`, cpu: os.cpus()[0]?.model?.trim() ?? 'Unknown', cores: os.cpus().length, ramGB: Math.round(os.totalmem() / 1e9 * 10) / 10, arch: os.arch(), freeStorageGB: freeGB, build };
  });
  ipcMain.handle('dialog:folder', async () => { const r = await dialog.showOpenDialog(win!, { properties: ['openDirectory', 'createDirectory'] }); return r.canceled ? null : r.filePaths[0]; });
  ipcMain.handle('shell:openExternal', (_e, url: unknown) => { if (!isHttpsUrl(url)) throw new Error('Only https links can be opened'); return shell.openExternal(url); });
  ipcMain.handle('notify', (_e, title: unknown, body: unknown) => { if (config.notifications && typeof title === 'string' && typeof body === 'string' && Notification.isSupported()) new Notification({ title: title.slice(0, 100), body: body.slice(0, 250) }).show(); });
  ipcMain.handle('file:save', async (_e, name: unknown, data: ArrayBuffer) => {
    if (typeof name !== 'string') throw new Error('Invalid name');
    const r = await dialog.showSaveDialog(win!, { defaultPath: path.basename(name) });
    if (r.canceled || !r.filePath) return null; fs.writeFileSync(r.filePath, Buffer.from(data)); return r.filePath;
  });
  ipcMain.handle('file:open', async (_e, exts: unknown) => {
    const filters = Array.isArray(exts) ? [{ name: 'Backup', extensions: exts.filter((x) => typeof x === 'string') }] : [];
    const r = await dialog.showOpenDialog(win!, { properties: ['openFile'], filters });
    if (r.canceled) return null;
    const stat = fs.statSync(r.filePaths[0]); if (stat.size > 500 * 1024 * 1024) throw new Error('File too large');
    const b = fs.readFileSync(r.filePaths[0]); return { name: path.basename(r.filePaths[0]), data: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) };
  });

  ipcMain.handle('dl:list', () => dm.list());
  ipcMain.handle('dl:add', (_e, p: any) => {
    if (!p || typeof p.url !== 'string' || !isHttpsUrl(p.url) || typeof p.name !== 'string') throw new Error('Invalid download request');
    return dm.add({ serverDownloadId: Number.isInteger(p.serverDownloadId) ? p.serverDownloadId : null, softwareId: Number(p.softwareId) || 0, name: p.name.slice(0, 120), version: String(p.version ?? '').slice(0, 40), url: p.url, sha256: typeof p.sha256 === 'string' && /^[a-f0-9]{64}$/i.test(p.sha256) ? p.sha256 : null });
  });
  for (const k of ['pause', 'resume', 'cancel', 'retry', 'remove'] as const) ipcMain.handle(`dl:${k}`, (_e, id) => { need(id); dm[k](id); });
  ipcMain.handle('dl:clear', () => dm.clearHistory());
  ipcMain.handle('dl:showInFolder', (_e, id) => { const i = need(id); const f = fs.existsSync(i.filePath) ? i.filePath : fs.existsSync(i.filePath + '.part') ? i.filePath + '.part' : null; if (f) shell.showItemInFolder(f); else shell.openPath(i.dir); });
  ipcMain.handle('dl:open', async (_e, id) => {
    const i = need(id);
    if (i.status !== 'completed' || !fs.existsSync(i.filePath)) throw new Error('File not found');
    if (EXEC_EXT.has(path.extname(i.filePath).toLowerCase())) {
      const r = await dialog.showMessageBox(win!, { type: 'warning', buttons: ['Cancel', 'Open installer'], defaultId: 0, cancelId: 0, title: 'Open downloaded program?', message: `Run "${i.fileName}"?`,
        detail: `${i.hashOk === true ? 'SHA-256 verified.' : 'No SHA-256 hash was available to verify this file.'}\nOnly run programs you trust. AHMED SOFTWARE HUB never runs installers automatically.` });
      if (r.response !== 1) return false;
    }
    const err = await shell.openPath(i.filePath); if (err) throw new Error(err); return true;
  });
}

app.whenReady().then(boot).catch((e) => { console.error('BOOT_FAILED', e?.stack || e); if (process.env.HUB_SMOKE_DIR) app.exit(1); dialog.showErrorBox('AHMED SOFTWARE HUB failed to start', String(e?.stack || e)); app.quit(); });
app.on('window-all-closed', () => app.quit());
