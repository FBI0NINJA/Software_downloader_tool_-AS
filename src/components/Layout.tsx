import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Home, Store, FileText, LayoutGrid, Download, Heart, RefreshCw, Library, BarChart3, Bell, User as UserIcon, Settings, LifeBuoy, Mail, Info, Search, Sun, Moon, Monitor, Languages, ShieldCheck, LogOut, Clock, Package } from 'lucide-react';
import { useApp } from '../lib/store';
import { get, post, deviceId } from '../lib/api';
import { AppIcon, Modal, Spinner } from './ui';

export function Logo({ size = 36 }: { size?: number }) {
  return <div style={{ width: size, height: size }} className="flex items-center justify-center rounded-xl text-lg font-black text-white shadow-glow" ><div className="flex h-full w-full items-center justify-center rounded-xl" style={{ backgroundImage: 'linear-gradient(135deg,#2f7bff,#8b5cf6)' }}>A</div></div>;
}

export function AuthModal() {
  const { setLoginOpen, login, toast, t } = useApp();
  const [mode, setMode] = useState<'in' | 'up' | 'forgot' | 'reset' | 'setup'>('in');
  const [f, setF] = useState({ email: '', username: '', password: '', code: '' });
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  useEffect(() => { get('/auth/status').then((s) => s.needsSetup && setMode('setup')).catch(() => {}); }, []);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('');
    try {
      if (mode === 'forgot') { const r = await post('/auth/forgot', { email: f.email }); toast(r.message, 'info'); setMode('reset'); }
      else if (mode === 'reset') { await post('/auth/reset', { email: f.email, code: f.code, password: f.password }); toast('Password changed. Please sign in.', 'ok'); setMode('in'); }
      else {
        const body = mode === 'in' ? { email: f.email, password: f.password, device_id: deviceId } : { email: f.email, password: f.password, username: f.username, device_id: deviceId };
        const r = await post(mode === 'in' ? '/auth/login' : mode === 'setup' ? '/auth/setup' : '/auth/register', body);
        login(r.token, r.user); toast(`Welcome, ${r.user.username}!`, 'ok');
      }
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  const title = { in: t('signIn'), up: t('signUp'), forgot: t('forgot'), reset: 'Reset password', setup: 'Create the administrator account' }[mode];
  return <Modal title={title} onClose={() => setLoginOpen(false)}>
    {mode === 'setup' && <p className="muted mb-3 text-xs">First run: this account becomes the administrator of this installation.</p>}
    <form onSubmit={submit} className="space-y-3">
      {(mode === 'up' || mode === 'setup') && <div><label className="label">{t('username')}</label><input className="input" required minLength={2} value={f.username} onChange={set('username')} /></div>}
      <div><label className="label">{t('email')}</label><input className="input" type="email" required value={f.email} onChange={set('email')} autoFocus /></div>
      {mode === 'reset' && <div><label className="label">One-time reset code (from your administrator)</label><input className="input" required value={f.code} onChange={set('code')} /></div>}
      {mode !== 'forgot' && <div><label className="label">{mode === 'reset' ? 'New password' : t('password')}</label><input className="input" type="password" required minLength={mode === 'in' ? 1 : 8} value={f.password} onChange={set('password')} />{mode !== 'in' && <p className="muted mt-1 text-[11px]">At least 8 characters.</p>}</div>}
      {err && <p className="rounded-lg bg-red-500/10 p-2 text-xs text-red-400" role="alert">{err}</p>}
      <button className="btn-primary w-full" disabled={busy}>{busy && <Spinner />}{mode === 'forgot' ? 'Request reset' : mode === 'reset' ? 'Change password' : title}</button>
    </form>
    <div className="muted mt-4 flex justify-between text-xs">
      {mode === 'in' ? <><button className="hover:underline" onClick={() => setMode('up')}>{t('signUp')}</button><button className="hover:underline" onClick={() => setMode('forgot')}>{t('forgot')}</button></> : <button className="hover:underline" onClick={() => setMode('in')}>← {t('signIn')}</button>}
      {mode === 'forgot' && <button className="hover:underline" onClick={() => setMode('reset')}>I have a code</button>}
    </div></Modal>;
}

function SearchBox() {
  const { t, toast } = useApp(); const nav = useNavigate();
  const [q, setQ] = useState(''); const [open, setOpen] = useState(false); const [sug, setSug] = useState<any[]>([]);
  const [recent, setRecent] = useState<string[]>(() => JSON.parse(localStorage.getItem('hub.recent') || '[]'));
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!q.trim()) return setSug([]); const h = setTimeout(() => get(`/search/suggest?q=${encodeURIComponent(q)}`).then(setSug).catch(() => {}), 180); return () => clearTimeout(h); }, [q]);
  useEffect(() => { const h = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false); document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h); }, []);
  const go = (term: string) => {
    const s = term.trim(); if (!s) return; setOpen(false);
    const r = [s, ...recent.filter((x) => x !== s)].slice(0, 6); setRecent(r); localStorage.setItem('hub.recent', JSON.stringify(r));
    post('/analytics/event', { type: 'search', device_id: deviceId, meta: { q: s } }).catch(() => {});
    nav(`/store?q=${encodeURIComponent(s)}`);
  };
  void toast;
  return <div ref={box} className="relative w-full max-w-xl">
    <Search size={16} className="muted absolute start-3 top-1/2 -translate-y-1/2" />
    <input className="input ps-9" placeholder={t('search')} value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={(e) => e.key === 'Enter' && go(q)} aria-label="Search" />
    {open && (sug.length > 0 || (!q && recent.length > 0)) && <div className="card fade-in absolute z-40 mt-2 w-full overflow-hidden p-1 shadow-xl">
      {!q && recent.map((r) => <button key={r} className="nav-link w-full" onClick={() => go(r)}><Clock size={14} />{r}</button>)}
      {sug.map((s) => <button key={s.kind + s.id} className="nav-link w-full" onClick={() => { setOpen(false); setQ(''); s.kind === 'software' ? nav(`/software/${s.id}`) : nav(`/store?category=${s.slug}`); }}>
        {s.kind === 'software' ? <AppIcon sw={s} size={22} /> : <Package size={16} />}<span className="truncate">{s.name}</span><span className="chip ms-auto">{s.kind}</span></button>)}
    </div>}
  </div>;
}

export default function Layout() {
  const { t, user, config, updateConfig, unread, logout, setLoginOpen, loginOpen, toasts, brand, lang, updatesCount, dls } = useApp(); const nav = useNavigate();
  const [menu, setMenu] = useState(false);
  const active = dls.filter((d) => d.status === 'downloading' || d.status === 'queued').length;
  const items: [string, string, any, number?][] = [['/', t('home'), Home], ['/store', t('store'), Store], ['/office', t('office'), FileText], ['/categories', t('categories'), LayoutGrid], ['/downloads', t('downloads'), Download, active], ['/favorites', t('favorites'), Heart], ['/updates', t('updates'), RefreshCw, updatesCount], ['/collections', t('collections'), Library], ['/statistics', t('statistics'), BarChart3]];
  const bottom: [string, string, any][] = [['/notifications', t('notifications'), Bell], ['/account', t('account'), UserIcon], ['/settings', t('settings'), Settings], ['/help', t('help'), LifeBuoy], ['/contact', t('contact'), Mail], ['/about', t('about'), Info]];
  const ThemeIcon = config?.theme === 'light' ? Sun : config?.theme === 'system' ? Monitor : Moon;
  const cycle = () => updateConfig({ theme: config?.theme === 'dark' ? 'light' : config?.theme === 'light' ? 'system' : 'dark' });
  return <div className="flex h-full">
    <aside className="flex w-60 shrink-0 flex-col gap-1 overflow-y-auto border-e p-3" style={{ borderColor: 'var(--border)', background: 'var(--panel)' }}>
      <div className="mb-3 flex items-center gap-3 px-1"><Logo /><div className="min-w-0"><div className="text-[13px] font-extrabold leading-tight tracking-wide"><bdi>{brand.name}</bdi></div><div className="muted text-[10px]">v1.0</div></div></div>
      {items.map(([to, label, Icon, badge]) => <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}><Icon size={17} /><span className="flex-1">{label}</span>{!!badge && <span className="rounded-full bg-red-500 px-1.5 text-[10px] font-bold text-white">{badge}</span>}</NavLink>)}
      <div className="my-2 border-t" style={{ borderColor: 'var(--border)' }} />
      {bottom.map(([to, label, Icon]) => <NavLink key={to} to={to} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}><Icon size={17} />{label}</NavLink>)}
      {user?.role === 'admin' && <NavLink to="/admin" className={({ isActive }) => `nav-link mt-2 ${isActive ? 'active' : ''}`}><ShieldCheck size={17} />{t('admin')}</NavLink>}
    </aside>
    <div className="flex min-w-0 flex-1 flex-col">
      <header className="flex items-center gap-3 border-b px-5 py-3" style={{ borderColor: 'var(--border)', background: 'var(--panel)' }}>
        <SearchBox />
        <div className="ms-auto flex items-center gap-2">
          <button className="btn-ghost btn-sm" onClick={() => updateConfig({ language: lang === 'en' ? 'ar' : 'en' })} title={t('language')}><Languages size={15} />{lang === 'en' ? 'العربية' : 'English'}</button>
          <button className="btn-ghost btn-sm" onClick={cycle} title={t('theme')}><ThemeIcon size={15} />{config ? t(config.theme) : ''}</button>
          <button className="btn-ghost btn-sm relative" onClick={() => nav('/notifications')} aria-label={t('notifications')}><Bell size={15} />{unread > 0 && <span className="absolute -end-1 -top-1 rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">{unread > 99 ? '99+' : unread}</span>}</button>
          {user ? <div className="relative"><button className="flex items-center gap-2 rounded-xl p-1 pe-3" style={{ background: 'var(--panel2)' }} onClick={() => setMenu(!menu)}>
            {user.avatar ? <img src={user.avatar} className="h-8 w-8 rounded-lg object-cover" alt="" /> : <div className="flex h-8 w-8 items-center justify-center rounded-lg text-sm font-bold text-white" style={{ backgroundImage: 'linear-gradient(135deg,#2f7bff,#8b5cf6)' }}>{user.username[0]?.toUpperCase()}</div>}
            <span className="max-w-[110px] truncate text-sm font-semibold">{user.username}</span></button>
            {menu && <div className="card fade-in absolute end-0 z-40 mt-2 w-48 p-1 shadow-xl" onMouseLeave={() => setMenu(false)}>
              <button className="nav-link w-full" onClick={() => { setMenu(false); nav('/account'); }}><UserIcon size={15} />{t('account')}</button>
              <button className="nav-link w-full" onClick={async () => { setMenu(false); await logout(); nav('/'); }}><LogOut size={15} />{t('signOut')}</button></div>}</div>
            : <button className="btn-primary btn-sm" onClick={() => setLoginOpen(true)}>{t('signIn')}</button>}
        </div>
      </header>
      <main className="flex-1 overflow-y-auto p-6"><Outlet /></main>
    </div>
    {loginOpen && <AuthModal />}
    <div className="pointer-events-none fixed bottom-5 end-5 z-[60] flex flex-col gap-2">{toasts.map((x) => <div key={x.id} role="status" className={`card fade-in pointer-events-auto max-w-sm px-4 py-3 text-sm shadow-xl ${x.kind === 'err' ? 'border-red-500/50' : x.kind === 'ok' ? 'border-emerald-500/50' : ''}`}>{x.text}</div>)}</div>
  </div>;
}
