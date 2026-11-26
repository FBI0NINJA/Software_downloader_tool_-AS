let base = '/api';
let token: string | null = localStorage.getItem('hub.token');
export const setApiBase = (b: string) => { base = b; };
export const getApiBase = () => base;
export const setToken = (t: string | null) => { token = t; t ? localStorage.setItem('hub.token', t) : localStorage.removeItem('hub.token'); };
export const getToken = () => token;
export const deviceId = (() => { let d = localStorage.getItem('hub.device'); if (!d) { d = crypto.randomUUID(); localStorage.setItem('hub.device', d); } return d; })();

export class ApiError extends Error { constructor(public status: number, message: string, public data?: any) { super(message); } }
export const onUnauthorized: { fn: () => void } = { fn: () => {} };

export async function api<T = any>(method: string, path: string, body?: unknown, raw = false): Promise<T> {
  let res: Response;
  try {
    res = await fetch(base + path, { method, headers: { ...(body !== undefined && !(body instanceof ArrayBuffer) ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body === undefined ? undefined : body instanceof ArrayBuffer ? body : JSON.stringify(body) });
  } catch { throw new ApiError(0, 'Cannot reach the server. Check your internet connection and try again.'); }
  if (raw) { if (!res.ok) throw new ApiError(res.status, (await res.json().catch(() => ({}))).error || 'Request failed'); return res as any; }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { if (res.status === 401 && token) { setToken(null); onUnauthorized.fn(); } throw new ApiError(res.status, data.error || `Request failed (${res.status})`, data); }
  return data as T;
}
export const get = <T = any>(p: string) => api<T>('GET', p);
export const post = <T = any>(p: string, b?: unknown) => api<T>('POST', p, b ?? {});
export const put = <T = any>(p: string, b?: unknown) => api<T>('PUT', p, b ?? {});
export const patch = <T = any>(p: string, b?: unknown) => api<T>('PATCH', p, b ?? {});
export const del = <T = any>(p: string, b?: unknown) => api<T>('DELETE', p, b);

export interface Software {
  id: number; slug: string; name: string; category_id: number; category_slug: string; category_en: string; category_ar: string; publisher: string; short_desc: string; icon_url: string | null;
  os_support: string; is_featured: number; is_office: number; status: 'active' | 'discontinued'; download_count: number; created_at: string; updated_at: string;
  rating_avg: number | null; rating_count: number; latest_version_id: number | null; latest_version: string | null; latest_size: number | null; latest_release_date: string | null; last_update: string; is_favorite?: number;
  pinned?: boolean;
}
export interface Category { id: number; slug: string; name_en: string; name_ar: string; icon: string; software_count: number; sort_order: number }
export interface User { id: number; email: string; username: string; role: 'admin' | 'user'; status: string; avatar: string | null; preferences: Record<string, any>; created_at: string }
export const fmtBytes = (n: number | null | undefined) => { if (!n) return '—'; const u = ['B', 'KB', 'MB', 'GB']; let i = 0; let v = n; while (v >= 1024 && i < 3) { v /= 1024; i++; } return `${v.toFixed(v >= 100 || i === 0 ? 0 : 1)} ${u[i]}`; };
export const fmtDate = (s: string | null | undefined, lang = 'en') => { if (!s) return '—'; const d = new Date(s.length <= 10 ? s + 'T00:00:00' : s.replace(' ', 'T') + 'Z'); return isNaN(+d) ? s : d.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { year: 'numeric', month: 'short', day: 'numeric' }); };
export const fmtTime = (sec: number | null) => { if (sec == null || !isFinite(sec)) return '—'; if (sec < 60) return `${sec}s`; if (sec < 3600) return `${Math.floor(sec / 60)}m ${sec % 60}s`; return `${Math.floor(sec / 3600)}h ${Math.floor((sec % 3600) / 60)}m`; };
