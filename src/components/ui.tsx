import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Star, Download, Heart, Info, Package, FileText, Code2, Palette, Film, Globe, ShieldCheck, Wrench, AppWindow, Cpu, Music, GraduationCap, CheckSquare, FolderOpen, Archive, Gamepad2, X, Loader2, SearchX, AlertTriangle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { fmtBytes, fmtDate, type Software } from '../lib/api';
import { useApp } from '../lib/store';

export const ICONS: Record<string, any> = { Package, FileText, Code2, Palette, Film, Globe, ShieldCheck, Wrench, AppWindow, Cpu, Music, GraduationCap, CheckSquare, FolderOpen, Archive, Gamepad2 };

const hue = (s: string) => [...s].reduce((a, c) => a + c.charCodeAt(0), 0) % 360;
export function AppIcon({ sw, size = 56 }: { sw: Pick<Software, 'name' | 'icon_url'>; size?: number }) {
  const [bad, setBad] = useState(false);
  if (sw.icon_url && !bad) return <img src={sw.icon_url} alt="" onError={() => setBad(true)} style={{ width: size, height: size }} className="shrink-0 rounded-2xl object-cover" />;
  const h = hue(sw.name);
  return <div style={{ width: size, height: size, fontSize: size * 0.42, background: `linear-gradient(135deg, hsl(${h} 80% 55%), hsl(${(h + 50) % 360} 75% 45%))` }} className="flex shrink-0 items-center justify-center rounded-2xl font-extrabold text-white shadow-md">{sw.name.trim()[0]?.toUpperCase()}</div>;
}

export function Stars({ value, count, size = 14 }: { value: number | null; count?: number; size?: number }) {
  return <span className="inline-flex items-center gap-1 text-xs"><Star size={size} className={value ? 'fill-amber-400 text-amber-400' : 'muted'} /><b>{value ? value.toFixed(1) : '—'}</b>{count !== undefined && <span className="muted">({count})</span>}</span>;
}

export function Skeleton({ h = 120, className = '' }: { h?: number; className?: string }) { return <div className={`skeleton ${className}`} style={{ height: h }} />; }
export function Spinner() { return <Loader2 className="animate-spin" size={18} />; }

export function Empty({ title, sub, icon }: { title: string; sub?: string; icon?: ReactNode }) {
  return <div className="fade-in flex flex-col items-center justify-center gap-3 py-16 text-center"><div className="flex h-20 w-20 items-center justify-center rounded-3xl muted" style={{ background: 'var(--panel2)' }}>{icon ?? <SearchX size={34} />}</div><h3 className="text-lg font-bold">{title}</h3>{sub && <p className="muted max-w-sm text-sm">{sub}</p>}</div>;
}
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { t } = useApp();
  return <div className="card m-4 flex flex-col items-center gap-3 p-10 text-center"><AlertTriangle className="text-amber-500" size={36} /><p className="max-w-md text-sm">{message}</p>{onRetry && <button className="btn-primary" onClick={onRetry}>{t('retry')}</button>}</div>;
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => { const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, []);
  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
    <div className={`card fade-in max-h-[90vh] w-full overflow-y-auto p-6 ${wide ? 'max-w-3xl' : 'max-w-md'}`} role="dialog" aria-modal="true">
      <div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-bold">{title}</h2><button className="btn-ghost btn-sm" onClick={onClose} aria-label="Close"><X size={16} /></button></div>{children}</div></div>;
}
export function Confirm({ title, text, danger, onYes, onNo, yes = 'Confirm' }: { title: string; text: string; danger?: boolean; onYes: () => void; onNo: () => void; yes?: string }) {
  const { t } = useApp();
  return <Modal title={title} onClose={onNo}><p className="muted mb-5 text-sm">{text}</p><div className="flex justify-end gap-2"><button className="btn-ghost" onClick={onNo}>{t('cancel')}</button><button className={danger ? 'btn-danger' : 'btn-primary'} onClick={onYes}>{yes}</button></div></Modal>;
}

export function Counter({ value }: { value: number }) {
  const [v, setV] = useState(0); const prev = useRef(0);
  useEffect(() => {
    const from = prev.current; const t0 = performance.now(); let raf = 0;
    const step = (t: number) => { const p = Math.min(1, (t - t0) / 900); setV(Math.round(from + (value - from) * (1 - Math.pow(1 - p, 3)))); if (p < 1) raf = requestAnimationFrame(step); else prev.current = value; };
    raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{v.toLocaleString()}</>;
}
export function StatCard({ label, value, icon, grad }: { label: string; value: number; icon: ReactNode; grad: string }) {
  return <div className="card card-hover p-4"><div className={`mb-3 flex h-10 w-10 items-center justify-center rounded-xl text-white ${grad}`}>{icon}</div><div className="text-2xl font-extrabold"><Counter value={value} /></div><div className="muted text-xs font-medium">{label}</div></div>;
}

export function SoftwareCard({ sw, mode = 'grid' }: { sw: Software; mode?: 'grid' | 'list' }) {
  const { t, favs, toggleFav, startDownload, lang } = useApp(); const nav = useNavigate();
  const fav = favs.has(sw.id);
  const meta = <>
    <div className="muted flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
      <span>{t('version')} {sw.latest_version ?? '—'}</span><span>{fmtBytes(sw.latest_size)}</span><span>{sw.os_support}</span>
      <span className="inline-flex items-center gap-1"><Download size={11} />{sw.download_count.toLocaleString()}</span><Stars value={sw.rating_avg} count={sw.rating_count} size={11} /><span>{fmtDate(sw.last_update, lang)}</span></div></>;
  const actions = <div className="flex items-center gap-2">
    <button className="btn-primary btn-sm" disabled={sw.status === 'discontinued'} onClick={() => startDownload(sw)}><Download size={14} />{t('download')}</button>
    <button className="btn-ghost btn-sm" onClick={() => nav(`/software/${sw.id}`)}><Info size={14} />{t('details')}</button>
    <button className="btn-ghost btn-sm" aria-label="Favorite" onClick={() => toggleFav(sw.id)}><Heart size={14} className={fav ? 'fill-red-500 text-red-500' : ''} /></button></div>;
  if (mode === 'list') return <div className="card card-hover fade-in flex items-center gap-4 p-3"><AppIcon sw={sw} size={48} /><div className="min-w-0 flex-1"><div className="flex items-center gap-2"><button className="truncate font-bold hover:underline" onClick={() => nav(`/software/${sw.id}`)}><bdi>{sw.name}</bdi></button>{sw.status === 'discontinued' && <span className="chip text-red-400">{t('discontinued')}</span>}</div><p className="muted truncate text-xs">{sw.short_desc}</p>{meta}</div>{actions}</div>;
  return <div className="card card-hover fade-in flex flex-col gap-3 p-4"><div className="flex items-start gap-3"><AppIcon sw={sw} /><div className="min-w-0"><button className="block max-w-full truncate text-start font-bold hover:underline" onClick={() => nav(`/software/${sw.id}`)}><bdi>{sw.name}</bdi></button><span className="chip mt-1">{lang === 'ar' ? sw.category_ar : sw.category_en}</span></div></div>
    <p className="muted line-clamp-2 min-h-[2.5rem] text-xs">{sw.short_desc}</p>{meta}{actions}</div>;
}
export const Grid = ({ children }: { children: ReactNode }) => <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))' }}>{children}</div>;
export const PageTitle = ({ title, sub, right }: { title: string; sub?: string; right?: ReactNode }) => <div className="mb-5 flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-2xl font-extrabold">{title}</h1>{sub && <p className="muted text-sm">{sub}</p>}</div>{right}</div>;
