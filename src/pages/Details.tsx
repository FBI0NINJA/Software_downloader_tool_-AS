import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Download, Heart, Globe, CheckCircle2, AlertCircle, ExternalLink, ShieldCheck } from 'lucide-react';
import { useApp } from '../lib/store';
import { useFetch } from '../lib/hooks';
import { AppIcon, ErrorState, Grid, SoftwareCard, Skeleton, Stars } from '../components/ui';
import { deviceId, fmtBytes, fmtDate, post, put, type Software } from '../lib/api';
import { hub } from '../lib/bridge';

export default function Details() {
  const { id } = useParams(); const nav = useNavigate();
  const { t, lang, favs, toggleFav, startDownload, user, toast, needLogin } = useApp();
  const { data: s, error, reload } = useFetch<any>(`/software/${id}`, [user?.id]);
  const [sys, setSys] = useState<any>(null); const [stars, setStars] = useState(0); const [comment, setComment] = useState(''); const [shot, setShot] = useState<string | null>(null);
  useEffect(() => { hub.systemInfo().then(setSys).catch(() => {}); }, []);
  useEffect(() => { if (id) post(`/software/${id}/view`, { device_id: deviceId }).catch(() => {}); }, [id, user?.id]);
  useEffect(() => { setStars(s?.myRating?.stars ?? 0); setComment(s?.myRating?.comment ?? ''); }, [s?.myRating?.stars]);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!s) return <div className="space-y-4"><Skeleton h={180} /><Skeleton h={300} /></div>;
  const latest = s.versions.find((v: any) => v.is_latest) ?? s.versions[0];
  const win11 = /11/.test(s.os_support), win10 = /10/.test(s.os_support);
  const compat = sys && sys.build ? (sys.build >= 22000 ? win11 : win10) : null;
  const sw: Software = s;
  const submitRating = async () => { if (!user) return needLogin(); try { await put(`/software/${s.id}/rating`, { stars, comment }); toast('Thanks for your rating!', 'ok'); reload(); } catch (e: any) { toast(e.message, 'err'); } };
  const open = (u: string) => hub.openExternal(u).catch((e) => toast(e.message, 'err'));
  return <div className="space-y-6">
    <div className="card relative overflow-hidden p-6"><div className="absolute -end-16 -top-16 h-52 w-52 rounded-full opacity-20 blur-3xl" style={{ backgroundImage: 'linear-gradient(135deg,#2f7bff,#8b5cf6)' }} />
      <div className="relative flex flex-wrap items-center gap-6"><AppIcon sw={s} size={112} />
        <div className="min-w-0 flex-1"><div className="flex items-center gap-2"><h1 className="text-3xl font-extrabold">{s.name}</h1>{s.status === 'discontinued' && <span className="chip text-red-400">{t('discontinued')}</span>}</div>
          <p className="muted mt-1">{s.publisher} · {lang === 'ar' ? s.category_ar : s.category_en}</p><p className="mt-2 max-w-2xl text-sm">{s.short_desc}</p>
          <div className="mt-3 flex flex-wrap items-center gap-4 text-sm"><Stars value={s.rating_avg} count={s.rating_count} size={16} /><span>{t('version')} <b>{latest?.version ?? '—'}</b></span><span>{fmtBytes(latest?.file_size)}</span><span>{s.stats.completed.toLocaleString()} {t('downloads').toLowerCase()}</span></div>
          {compat !== null && <div className={`mt-3 inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-semibold ${compat ? 'bg-emerald-500/10 text-emerald-500' : 'bg-amber-500/10 text-amber-500'}`}>{compat ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}{compat ? `${t('compatible')} — ${sys.windows}, ${sys.ramGB} GB RAM` : `Not listed for ${sys.windows}`}</div>}</div>
        <div className="flex flex-col gap-2"><button className="btn-primary !px-8 !py-3 text-base" disabled={s.status === 'discontinued' || !latest} onClick={() => startDownload(sw, latest?.id)}><Download size={18} />{t('downloadNow')}</button>
          <button className="btn-ghost" onClick={() => toggleFav(s.id)}><Heart size={15} className={favs.has(s.id) ? 'fill-red-500 text-red-500' : ''} />{t('favorites')}</button>
          {s.website_url && <button className="btn-ghost" onClick={() => open(s.website_url)}><Globe size={15} />{t('website')}</button>}</div></div></div>

    <div className="grid gap-6 lg:grid-cols-3"><div className="space-y-6 lg:col-span-2">
      <section className="card p-5"><h2 className="mb-2 font-bold">About</h2><p className="muted whitespace-pre-line text-sm leading-relaxed">{s.description || s.short_desc}</p></section>
      {s.screenshots.length > 0 && <section className="card p-5"><h2 className="mb-3 font-bold">{t('screenshots')}</h2><div className="flex gap-3 overflow-x-auto pb-2">{s.screenshots.map((u: string, i: number) => <img key={i} src={u} alt="" className="h-40 cursor-zoom-in rounded-xl border object-cover" style={{ borderColor: 'var(--border)' }} onClick={() => setShot(u)} />)}</div></section>}
      <section className="card p-5"><h2 className="mb-3 font-bold">{t('versionHistory')}</h2><div className="space-y-3">{s.versions.map((v: any) => <div key={v.id} className="rounded-xl border p-3" style={{ borderColor: 'var(--border)' }}>
        <div className="flex flex-wrap items-center gap-2"><b>{v.version}</b>{v.is_latest ? <span className="chip text-emerald-400">Latest</span> : null}<span className="muted text-xs">{fmtDate(v.release_date, lang)} · {fmtBytes(v.file_size)}</span>
          {v.sha256 && <span className="chip" title={v.sha256}><ShieldCheck size={11} className="me-1" />SHA-256</span>}</div>
        {v.release_notes && <p className="muted mt-1 text-xs"><b>{t('releaseNotes')}:</b> {v.release_notes}</p>}
        <div className="mt-2 flex flex-wrap gap-2">{v.links.map((l: any) => <button key={l.id} className="btn-ghost btn-sm" disabled={s.status === 'discontinued'} onClick={() => startDownload(sw, v.id, l.id)}>{l.kind === 'page' ? <ExternalLink size={12} /> : <Download size={12} />}{l.label} · {l.kind === 'page' ? t('officialPage') : t('directDownload')}{l.last_status === 'broken' && <AlertCircle size={12} className="text-red-400" />}</button>)}{!v.links.length && <span className="muted text-xs">No active links</span>}</div></div>)}</div></section>
      <section className="card p-5"><h2 className="mb-3 font-bold">{t('reviews')}</h2>
        <div className="mb-4 rounded-xl p-3" style={{ background: 'var(--panel2)' }}><div className="flex items-center gap-1">{[1, 2, 3, 4, 5].map((n) => <button key={n} aria-label={`${n} stars`} onClick={() => setStars(n)} className={`text-2xl ${n <= stars ? 'text-amber-400' : 'muted'}`}>★</button>)}</div>
          <textarea className="input mt-2" rows={2} maxLength={1000} placeholder="Write a short review (optional)" value={comment} onChange={(e) => setComment(e.target.value)} /><button className="btn-primary btn-sm mt-2" disabled={!stars} onClick={submitRating}>{t('save')}</button></div>
        {s.ratings.length === 0 ? <p className="muted text-sm">No ratings yet.</p> : s.ratings.map((r: any, i: number) => <div key={i} className="border-t py-2 text-sm" style={{ borderColor: 'var(--border)' }}><div className="flex items-center gap-2"><b>{r.username}</b><Stars value={r.stars} /><span className="muted text-xs">{fmtDate(r.created_at, lang)}</span></div>{r.comment && <p className="muted">{r.comment}</p>}</div>)}</section>
    </div>
    <aside className="space-y-6"><section className="card p-5 text-sm"><dl className="space-y-3">
      {([[t('publisher'), s.publisher], [t('os'), s.os_support], [t('requirements'), latest?.system_requirements || s.requirements || '—'], ['License', s.license], [t('lastUpdate'), fmtDate(s.last_update, lang)]] as [string, string][]).map(([k, v]) => <div key={k}><dt className="muted text-xs font-semibold">{k}</dt><dd>{v}</dd></div>)}</dl></section>
      <section className="card p-5 text-sm"><h3 className="mb-3 font-bold">{t('downloadStats')}</h3><dl className="grid grid-cols-2 gap-3">
        {([['Successful', s.stats.completed], ['Button clicks', s.stats.clicks], ['Unique users', s.stats.unique_users], ['Last 30 days', s.stats.last_30_days], ['Page views', s.view_count ?? 0]] as [string, number][]).map(([k, v]) => <div key={k}><dd className="text-xl font-extrabold">{(v ?? 0).toLocaleString()}</dd><dt className="muted text-xs">{k}</dt></div>)}</dl></section></aside></div>
    {s.related.length > 0 && <section><h2 className="mb-3 text-lg font-bold">{t('related')}</h2><Grid>{s.related.map((r: Software) => <SoftwareCard key={r.id} sw={r} />)}</Grid></section>}
    {shot && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-6" onClick={() => setShot(null)}><img src={shot} alt="" className="max-h-full max-w-full rounded-xl" /></div>}
    <button className="btn-ghost btn-sm" onClick={() => nav(-1)}>← {t('prev')}</button>
  </div>;
}
