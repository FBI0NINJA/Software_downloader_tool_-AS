import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api, ApiError, deviceId, get, onUnauthorized, post, put, del, setApiBase, setToken, getToken, type User, type Software } from './api';
import { hub, isDesktop, type DlItem, type HubConfig } from './bridge';
import en from '../i18n/en';
import ar from '../i18n/ar';

type Toast = { id: number; kind: 'ok' | 'err' | 'info'; text: string };
interface Brand { name: string; tagline: string; about: string; developer: string; email: string; website: string; copyright: string }
interface Ctx {
  ready: boolean; user: User | null; setUser: (u: User | null) => void; brand: Brand; reloadBrand: () => void;
  lang: 'en' | 'ar'; t: (k: keyof typeof en) => string; config: HubConfig | null; updateConfig: (p: Partial<HubConfig>) => Promise<HubConfig | undefined>;
  toast: (text: string, kind?: Toast['kind']) => void; toasts: Toast[];
  favs: Set<number>; toggleFav: (id: number) => Promise<void>; unread: number; refreshUnread: () => void;
  dls: DlItem[]; startDownload: (sw: Pick<Software, 'id' | 'name'>, versionId?: number, linkId?: number) => Promise<void>;
  login: (token: string, user: User) => void; logout: () => Promise<void>; needLogin: () => void; loginOpen: boolean; setLoginOpen: (b: boolean) => void;
  updatesCount: number; refreshUpdates: () => void;
}
const C = createContext<Ctx>(null as any);
export const useApp = () => useContext(C);
const defaultBrand: Brand = { name: 'AHMED SOFTWARE', tagline: '', about: '', developer: '', email: '', website: '', copyright: '' };

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [config, setConfig] = useState<HubConfig | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [brand, setBrand] = useState<Brand>(defaultBrand);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [favs, setFavs] = useState<Set<number>>(new Set());
  const [unread, setUnread] = useState(0);
  const [updatesCount, setUpdatesCount] = useState(0);
  const [dls, setDls] = useState<DlItem[]>([]);
  const [loginOpen, setLoginOpen] = useState(false);
  const reported = useRef(new Set<string>());
  const lang = config?.language ?? 'en';
  const dict = lang === 'ar' ? ar : en;
  const t = useCallback((k: keyof typeof en) => dict[k] ?? en[k] ?? String(k), [dict]);

  const toast = useCallback((text: string, kind: Toast['kind'] = 'info') => {
    const id = Date.now() + Math.random(); setToasts((p) => [...p.slice(-3), { id, kind, text }]);
    setTimeout(() => setToasts((p) => p.filter((x) => x.id !== id)), 4500);
  }, []);

  const reloadBrand = useCallback(() => { get('/brand').then((b) => setBrand({ ...defaultBrand, ...b })).catch(() => {}); }, []);
  const refreshUnread = useCallback(() => { if (getToken()) get('/me/notifications').then((r) => setUnread(r.unread)).catch(() => {}); }, []);
  const refreshUpdates = useCallback(() => { if (getToken()) get('/me/updates').then((r) => setUpdatesCount(r.length)).catch(() => {}); }, []);
  const loadFavs = useCallback(() => { if (getToken()) get('/me/favorites').then((r: Software[]) => setFavs(new Set(r.map((x) => x.id)))).catch(() => {}); else setFavs(new Set()); }, []);

  // boot
  useEffect(() => {
    (async () => {
      const c = await hub.getConfig(); setConfig(c); setApiBase(c.apiBase);
      onUnauthorized.fn = () => { setUser(null); toast('Your session has expired. Please sign in again.', 'err'); };
      reloadBrand();
      if (getToken()) { try { setUser(await get('/me')); } catch { setToken(null); } }
      setDls(await hub.downloads.list().catch(() => []));
      setReady(true);
    })();
  }, []);

  // theme + direction
  useEffect(() => {
    if (!config) return;
    const dark = config.theme === 'dark' || (config.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', dark);
    document.documentElement.lang = config.language; document.documentElement.dir = config.language === 'ar' ? 'rtl' : 'ltr';
  }, [config?.theme, config?.language]);

  // user-bound data + analytics heartbeat
  useEffect(() => {
    if (!ready) return;
    loadFavs(); refreshUnread(); refreshUpdates();
    const send = (type: 'app_open' | 'heartbeat') => { if (user ? user.preferences?.privacy?.analytics !== false : true) post('/analytics/event', { type, device_id: deviceId }).catch(() => {}); };
    send('app_open');
    const h = setInterval(() => { send('heartbeat'); refreshUnread(); }, 5 * 60_000);
    return () => clearInterval(h);
  }, [ready, user?.id]);

  // download manager events -> report real outcomes to the server
  useEffect(() => {
    const off = hub.downloads.onUpdate((i) => {
      setDls((p) => { const idx = p.findIndex((x) => x.id === i.id); if (idx < 0) return [i, ...p]; const n = [...p]; n[idx] = i; return n; });
      const key = i.id + ':' + i.status;
      if (['completed', 'failed', 'cancelled'].includes(i.status) && i.serverDownloadId && !reported.current.has(key)) {
        reported.current.add(key);
        const ep = i.status === 'completed' ? 'complete' : i.status === 'failed' ? 'fail' : 'cancel';
        post(`/me/downloads/${i.serverDownloadId}/${ep}`, { bytes: i.received }).then(refreshUnread).catch(() => {});
        if (i.status === 'completed') hub.notify('Download complete', `${i.name} ${i.version} was downloaded${i.hashOk ? ' and verified (SHA-256)' : ''}.`);
        if (i.status === 'failed') hub.notify('Download failed', `${i.name}: ${i.error ?? 'unknown error'}`);
      }
    });
    const off2 = hub.downloads.onCleared(() => hub.downloads.list().then(setDls));
    return () => { off(); off2(); };
  }, []);

  const updateConfig = useCallback(async (p: Partial<HubConfig>) => { try { const c = await hub.setConfig(p); setConfig(c); if (c.restartRequired) toast('Restart the app to apply the new server URL.', 'info'); return c; } catch (e: any) { toast(e.message, 'err'); } }, []);
  const login = (token: string, u: User) => { setToken(token); setUser(u); setLoginOpen(false); };
  const logout = async () => { try { await post('/auth/logout'); } catch { /* ignore */ } setToken(null); setUser(null); setFavs(new Set()); setUnread(0); setUpdatesCount(0); };
  const needLogin = () => { toast(t('needLogin'), 'info'); setLoginOpen(true); };

  const toggleFav = async (id: number) => {
    if (!user) return needLogin();
    const has = favs.has(id);
    setFavs((p) => { const n = new Set(p); has ? n.delete(id) : n.add(id); return n; });
    try { has ? await del(`/me/favorites/${id}`) : await put(`/me/favorites/${id}`); } catch (e: any) { toast(e.message, 'err'); loadFavs(); }
  };

  const startDownload: Ctx['startDownload'] = async (sw, versionId, linkId) => {
    if (!user) return needLogin();
    try {
      const d = await post('/me/downloads', { software_id: sw.id, version_id: versionId, link_id: linkId });
      if (d.kind === 'page') { await hub.openExternal(d.url); toast(t('openedOfficial'), 'info'); return; }
      await hub.downloads.add({ serverDownloadId: d.download_id, softwareId: sw.id, name: sw.name, version: d.version, url: d.url, sha256: d.sha256 });
      toast(`${sw.name} ${d.version} added to downloads`, 'ok');
    } catch (e: any) {
      const msg = e instanceof ApiError || e instanceof Error ? e.message : 'Download failed';
      toast(msg.replace(/^Error invoking remote method '[^']+': Error: /, ''), 'err');
    }
  };

  const v = useMemo<Ctx>(() => ({ ready, user, setUser, brand, reloadBrand, lang, t, config, updateConfig, toast, toasts, favs, toggleFav, unread, refreshUnread, dls, startDownload, login, logout, needLogin, loginOpen, setLoginOpen, updatesCount, refreshUpdates }),
    [ready, user, brand, lang, t, config, toasts, favs, unread, dls, loginOpen, updatesCount]);
  return <C.Provider value={v}>{children}</C.Provider>;
}
void api; void isDesktop;
