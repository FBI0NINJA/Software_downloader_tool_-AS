import { useEffect, useState } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Plus, Pencil, Trash2, RefreshCw, Download, Star, ShieldCheck, KeyRound, Link2, CheckCircle2, XCircle, Upload } from 'lucide-react';
import { useApp } from '../lib/store';
import { useFetch } from '../lib/hooks';
import { api, del, fmtBytes, fmtDate, get, getApiBase, getToken, patch, post, put, type Category, type Software } from '../lib/api';
import { hub } from '../lib/bridge';
import { Confirm, Counter, Empty, ErrorState, Modal, PageTitle, Skeleton, Spinner, AppIcon } from '../components/ui';

const TABS = ['analytics', 'software', 'links', 'users', 'collections', 'branding', 'backup', 'logs'] as const;
type Tab = (typeof TABS)[number];
const tip = { contentStyle: { background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 12 } };
const ax = { tick: { fontSize: 11, fill: 'var(--muted)' } };

async function downloadAuthed(path: string, name: string, toast: (s: string, k?: any) => void) {
  try { const r: Response = await api('GET', path, undefined, true); await hub.saveFile(name, await r.arrayBuffer()); } catch (e: any) { toast(e.message, 'err'); }
}
async function imageToDataUrl(file: File, max: number, type: 'image/png' | 'image/jpeg'): Promise<string> {
  const bmp = await createImageBitmap(file); const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL(type, 0.85);
}

export default function Admin() {
  const { t } = useApp(); const [tab, setTab] = useState<Tab>('analytics');
  const label: Record<Tab, string> = { analytics: t('admin_analytics'), software: t('admin_software'), links: t('admin_links'), users: t('admin_users'), collections: t('admin_collections'), branding: t('admin_branding'), backup: t('admin_backup'), logs: 'Logs' };
  return <div><PageTitle title={t('admin')} />
    <div className="mb-6 flex flex-wrap gap-2">{TABS.map((x) => <button key={x} onClick={() => setTab(x)} className={`btn-sm btn ${tab === x ? 'btn-primary' : 'btn-ghost'}`}>{label[x]}</button>)}</div>
    {tab === 'analytics' && <AnalyticsTab />}{tab === 'software' && <SoftwareTab />}{tab === 'links' && <LinksTab />}{tab === 'users' && <UsersTab />}
    {tab === 'collections' && <CollectionsTab />}{tab === 'branding' && <BrandingTab />}{tab === 'backup' && <BackupTab />}{tab === 'logs' && <LogsTab />}</div>;
}

function Big({ label, value, sub }: { label: string; value: number; sub?: string }) { return <div className="card p-4"><div className="text-2xl font-extrabold"><Counter value={value} /></div><div className="muted text-xs font-semibold">{label}</div>{sub && <div className="muted text-[11px]">{sub}</div>}</div>; }

function AnalyticsTab() {
  const { toast, t } = useApp();
  const { data: a, error, reload } = useFetch<any>('/admin/analytics');
  const [live, setLive] = useState<number | null>(null); const [at, setAt] = useState('');
  useEffect(() => { const f = () => get('/admin/analytics/live').then((r) => { setLive(r.online_now); setAt(new Date().toLocaleTimeString()); }).catch(() => {}); f(); const h = setInterval(() => { f(); reload(); }, 15000); return () => clearInterval(h); }, []);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!a) return <Skeleton h={300} />;
  return <div className="space-y-6">
    <div className="flex flex-wrap items-center gap-3"><span className="chip !border-emerald-500/40 !px-3 !py-1.5 text-emerald-400"><span className="live-dot me-2" />{t('live')} · {live ?? '…'} online now</span><span className="muted text-xs">Updated {at} · refreshes every 15 s</span>
      <div className="ms-auto flex flex-wrap gap-2">{(['downloads', 'users', 'software', 'daily'] as const).map((k) => <button key={k} className="btn-ghost btn-sm" onClick={() => downloadAuthed(`/admin/export/${k}`, `${k}.csv`, toast)}><Download size={12} />CSV: {k}</button>)}</div></div>
    <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))' }}>
      <Big label="Registered users" value={a.users.registered} sub={`+${a.users.new_7d} in 7 days`} /><Big label="Daily active users" value={a.users.dau} /><Big label="Weekly active" value={a.users.wau} /><Big label="Monthly active" value={a.users.mau} />
      <Big label="Download button clicks" value={a.downloads.clicks} /><Big label="Successful downloads" value={a.downloads.successful} sub={`${a.downloads.failed} failed`} /><Big label="Unique downloaders" value={a.downloads.unique_downloaders} />
      <Big label="Downloads today / week / month" value={a.downloads.today.completed ?? 0} sub={`${a.downloads.week.completed ?? 0} / ${a.downloads.month.completed ?? 0}`} /></div>
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="card p-5"><h3 className="mb-3 font-bold">Download trend (30 days)</h3><div style={{ height: 250 }}><ResponsiveContainer><AreaChart data={a.daily}><CartesianGrid strokeDasharray="3 3" stroke="var(--border)" /><XAxis dataKey="day" {...ax} /><YAxis allowDecimals={false} {...ax} /><Tooltip {...tip} /><Legend /><Area type="monotone" dataKey="clicks" name="Clicks" stroke="#8b5cf6" fill="#8b5cf633" /><Area type="monotone" dataKey="completed" name="Successful" stroke="#2f7bff" fill="#2f7bff44" /></AreaChart></ResponsiveContainer></div></section>
      <section className="card p-5"><h3 className="mb-3 font-bold">New registrations (30 days)</h3><div style={{ height: 250 }}><ResponsiveContainer><BarChart data={a.registrations}><CartesianGrid strokeDasharray="3 3" stroke="var(--border)" /><XAxis dataKey="day" {...ax} /><YAxis allowDecimals={false} {...ax} /><Tooltip {...tip} /><Bar dataKey="users" name="Users" fill="#2f7bff" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div></section>
      <section className="card p-5"><h3 className="mb-3 font-bold">Most popular software</h3><Table cols={['Software', 'Successful', 'Clicks', 'Views']} rows={a.top_software.map((s: any) => [s.name, s.completed, s.clicks, s.views])} /></section>
      <section className="card p-5"><h3 className="mb-3 font-bold">Popular categories</h3><Table cols={['Category', 'Downloads', 'Views']} rows={a.top_categories.map((s: any) => [s.name, s.downloads ?? 0, s.views ?? 0])} /></section>
      <section className="card p-5 lg:col-span-2"><h3 className="mb-3 font-bold">Most active users (30 days)</h3><Table cols={['User', 'Email', 'Events', 'Downloads']} rows={a.active_users.map((u: any) => [u.username, u.email, u.events, u.downloads ?? 0])} /></section></div></div>;
}
function Table({ cols, rows, empty = 'No data yet' }: { cols: string[]; rows: any[][]; empty?: string }) {
  if (!rows.length) return <p className="muted py-4 text-center text-sm">{empty}</p>;
  return <div className="overflow-x-auto"><table className="w-full"><thead><tr>{cols.map((c) => <th key={c} className="th">{c}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i} className="border-t" style={{ borderColor: 'var(--border)' }}>{r.map((c, j) => <td key={j} className="td">{c}</td>)}</tr>)}</tbody></table></div>;
}

// ---------------- SOFTWARE ----------------
function SoftwareTab() {
  const { toast, lang } = useApp(); const cats = useFetch<Category[]>('/categories');
  const [q, setQ] = useState(''); const [page, setPage] = useState(1);
  const { data, error, reload } = useFetch<{ items: Software[]; total: number }>(`/admin/software?page=${page}&pageSize=20&sort=name&q=${encodeURIComponent(q)}`);
  const [edit, setEdit] = useState<number | 'new' | null>(null); const [rm, setRm] = useState<Software | null>(null);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  return <div className="space-y-4"><div className="flex gap-2"><input className="input max-w-sm" placeholder="Search software…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /><button className="btn-primary ms-auto" onClick={() => setEdit('new')}><Plus size={15} />Add software</button></div>
    <div className="card overflow-x-auto"><table className="w-full"><thead><tr><th className="th">Software</th><th className="th">Category</th><th className="th">Version</th><th className="th">Downloads</th><th className="th">Status</th><th className="th" /></tr></thead><tbody>
      {data?.items.map((s) => <tr key={s.id} className="border-t" style={{ borderColor: 'var(--border)' }}><td className="td"><div className="flex items-center gap-2"><AppIcon sw={s} size={30} /><b>{s.name}</b>{s.is_featured ? <Star size={13} className="fill-amber-400 text-amber-400" /> : null}</div></td>
        <td className="td muted">{lang === 'ar' ? s.category_ar : s.category_en}</td><td className="td">{s.latest_version ?? '—'}</td><td className="td">{s.download_count}</td><td className="td"><span className={`chip ${s.status === 'discontinued' ? 'text-red-400' : 'text-emerald-400'}`}>{s.status}</span></td>
        <td className="td"><div className="flex justify-end gap-1"><button className="btn-ghost btn-sm" onClick={() => setEdit(s.id)}><Pencil size={13} /></button><button className="btn-ghost btn-sm" onClick={() => setRm(s)}><Trash2 size={13} /></button></div></td></tr>)}</tbody></table>
      {!data?.items.length && <Empty title="No software" />}</div>
    {data && data.total > 20 && <div className="flex items-center justify-center gap-3"><button className="btn-ghost btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Prev</button><span className="muted text-sm">{page} / {Math.ceil(data.total / 20)}</span><button className="btn-ghost btn-sm" disabled={page >= Math.ceil(data.total / 20)} onClick={() => setPage(page + 1)}>Next</button></div>}
    {edit !== null && cats.data && <SoftwareEditor id={edit} cats={cats.data} onClose={() => { setEdit(null); reload(); }} />}
    {rm && <Confirm danger title="Delete software" text={`Delete “${rm.name}” with all its versions, links, ratings and download records? This cannot be undone.`} yes="Delete" onNo={() => setRm(null)} onYes={async () => { try { await del(`/admin/software/${rm.id}`); toast('Deleted', 'ok'); reload(); } catch (e: any) { toast(e.message, 'err'); } setRm(null); }} />}</div>;
}

function SoftwareEditor({ id, cats, onClose }: { id: number | 'new'; cats: Category[]; onClose: () => void }) {
  const { toast } = useApp();
  const [curId, setCurId] = useState<number | null>(id === 'new' ? null : id);
  const [f, setF] = useState<any>({ name: '', category_id: cats[0]?.id, publisher: '', short_desc: '', description: '', icon_url: null, screenshots: [], website_url: '', os_support: 'Windows 10, Windows 11', requirements: '', license: 'Free', is_featured: false, is_office: false, status: 'active' });
  const [busy, setBusy] = useState(false); const [dup, setDup] = useState<any[] | null>(null);
  const full = useFetch<any>(curId ? `/software/${curId}` : null);
  useEffect(() => { const s = full.data; if (s) setF({ name: s.name, category_id: s.category_id, publisher: s.publisher, short_desc: s.short_desc, description: s.description, icon_url: s.icon_url, screenshots: s.screenshots, website_url: s.website_url ?? '', os_support: s.os_support, requirements: s.requirements, license: s.license, is_featured: !!s.is_featured, is_office: !!s.is_office, status: s.status }); }, [full.data?.id]);
  const set = (k: string, v: any) => setF((p: any) => ({ ...p, [k]: v }));
  const save = async (force = false) => {
    setBusy(true);
    try {
      const body = { ...f, website_url: f.website_url || null, category_id: Number(f.category_id) };
      if (curId) { await put(`/admin/software/${curId}`, body); toast('Saved', 'ok'); full.reload(); }
      else { const r = await post('/admin/software', { ...body, force }); setCurId(r.id); toast('Created. Now add a version and a download link below.', 'ok'); }
    } catch (e: any) { if (e.status === 409 && e.data?.duplicates) setDup(e.data.duplicates); else toast(e.message, 'err'); } finally { setBusy(false); }
  };
  return <Modal wide title={curId ? `Edit: ${f.name || ''}` : 'Add software'} onClose={onClose}>
    <div className="grid gap-3 sm:grid-cols-2">
      <div><label className="label">Name *</label><input className="input" value={f.name} onChange={(e) => set('name', e.target.value)} /></div>
      <div><label className="label">Category *</label><select className="input" value={f.category_id} onChange={(e) => set('category_id', e.target.value)}>{cats.map((c) => <option key={c.id} value={c.id}>{c.name_en}</option>)}</select></div>
      <div><label className="label">Publisher</label><input className="input" value={f.publisher} onChange={(e) => set('publisher', e.target.value)} /></div>
      <div><label className="label">Official website (https)</label><input className="input" value={f.website_url} onChange={(e) => set('website_url', e.target.value)} /></div>
      <div className="sm:col-span-2"><label className="label">Short description</label><input className="input" maxLength={300} value={f.short_desc} onChange={(e) => set('short_desc', e.target.value)} /></div>
      <div className="sm:col-span-2"><label className="label">Full description</label><textarea className="input" rows={4} value={f.description} onChange={(e) => set('description', e.target.value)} /></div>
      <div><label className="label">Supported Windows versions</label><input className="input" value={f.os_support} onChange={(e) => set('os_support', e.target.value)} /></div>
      <div><label className="label">License</label><input className="input" value={f.license} onChange={(e) => set('license', e.target.value)} /></div>
      <div className="sm:col-span-2"><label className="label">System requirements</label><textarea className="input" rows={2} value={f.requirements} onChange={(e) => set('requirements', e.target.value)} /></div>
      <div className="flex items-center gap-3"><AppIcon sw={{ name: f.name || '?', icon_url: f.icon_url }} size={48} /><label className="btn-ghost btn-sm cursor-pointer"><Upload size={13} />Icon<input hidden type="file" accept="image/png,image/jpeg,image/webp" onChange={async (e) => { const x = e.target.files?.[0]; if (x) set('icon_url', await imageToDataUrl(x, 128, 'image/png')); }} /></label>{f.icon_url && <button className="btn-ghost btn-sm" onClick={() => set('icon_url', null)}>Remove</button>}</div>
      <div><label className="label">Screenshots ({f.screenshots.length}/6)</label><div className="flex flex-wrap items-center gap-2">{f.screenshots.map((u: string, i: number) => <div key={i} className="relative"><img src={u} className="h-12 rounded-lg" alt="" /><button className="absolute -end-1 -top-1 rounded-full bg-red-500 px-1 text-[10px] text-white" onClick={() => set('screenshots', f.screenshots.filter((_: any, j: number) => j !== i))}>×</button></div>)}
        {f.screenshots.length < 6 && <label className="btn-ghost btn-sm cursor-pointer"><Upload size={13} />Add<input hidden type="file" accept="image/png,image/jpeg,image/webp" onChange={async (e) => { const x = e.target.files?.[0]; if (x) set('screenshots', [...f.screenshots, await imageToDataUrl(x, 900, 'image/jpeg')]); }} /></label>}</div></div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.is_featured} onChange={(e) => set('is_featured', e.target.checked)} />Featured</label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.is_office} onChange={(e) => set('is_office', e.target.checked)} />Show in Microsoft Office center</label>
      <div><label className="label">Status</label><select className="input" value={f.status} onChange={(e) => set('status', e.target.value)}><option value="active">Active</option><option value="discontinued">Discontinued</option></select></div></div>
    <div className="mt-4 flex justify-end gap-2"><button className="btn-ghost" onClick={onClose}>Close</button><button className="btn-primary" disabled={busy || !f.name.trim()} onClick={() => save()}>{busy && <Spinner />}Save</button></div>
    {curId && full.data && <VersionsPanel sw={full.data} reload={full.reload} />}
    {dup && <Confirm title="Possible duplicate" text={`Similar software already exists: ${dup.map((d) => d.name).join(', ')}. Add it anyway?`} yes="Add anyway" onNo={() => setDup(null)} onYes={() => { setDup(null); save(true); }} />}
  </Modal>;
}

function VersionsPanel({ sw, reload }: { sw: any; reload: () => void }) {
  const { toast } = useApp(); const [ver, setVer] = useState<any | null>(null); const [link, setLink] = useState<any | null>(null); const [rmV, setRmV] = useState<any>(null);
  const [checking, setChecking] = useState<number | null>(null);
  const err = (e: any) => toast(e.message, 'err');
  const check = async (id: number) => { setChecking(id); try { const r = await post(`/admin/links/${id}/check`); toast(r.status === 'ok' ? 'Link is reachable' : `Link is broken (${r.code ?? r.error})`, r.status === 'ok' ? 'ok' : 'err'); reload(); } catch (e) { err(e); } setChecking(null); };
  return <div className="mt-6 border-t pt-4" style={{ borderColor: 'var(--border)' }}>
    <div className="mb-3 flex items-center justify-between"><h3 className="font-bold">Versions & download links</h3><button className="btn-primary btn-sm" onClick={() => setVer({ version: '', release_date: '', release_notes: '', file_size: '', system_requirements: '', description: '', sha256: '', is_latest: true })}><Plus size={13} />Add version</button></div>
    <div className="space-y-3">{sw.versions.map((v: any) => <div key={v.id} className="rounded-xl border p-3" style={{ borderColor: 'var(--border)' }}>
      <div className="flex flex-wrap items-center gap-2"><b>{v.version}</b>{v.is_latest ? <span className="chip text-emerald-400">Latest</span> : null}<span className="muted text-xs">{fmtDate(v.release_date)} · {fmtBytes(v.file_size)}{v.sha256 ? ' · SHA-256 set' : ''}</span>
        <div className="ms-auto flex gap-1"><button className="btn-ghost btn-sm" onClick={() => setLink({ version_id: v.id, label: 'Official download', url: '', kind: 'page', official_site: '', is_active: true })}><Link2 size={12} />Link</button><button className="btn-ghost btn-sm" onClick={() => setVer({ ...v, release_date: v.release_date ?? '', file_size: v.file_size ?? '', sha256: v.sha256 ?? '', is_latest: !!v.is_latest })}><Pencil size={12} /></button><button className="btn-ghost btn-sm" onClick={() => setRmV(v)}><Trash2 size={12} /></button></div></div>
      {v.links.map((l: any) => <div key={l.id} className="mt-2 flex flex-wrap items-center gap-2 rounded-lg p-2 text-xs" style={{ background: 'var(--panel2)' }}>
        {l.last_status === 'ok' ? <CheckCircle2 size={14} className="text-emerald-500" /> : l.last_status === 'broken' ? <XCircle size={14} className="text-red-500" /> : <span className="h-3.5 w-3.5 rounded-full border" />}
        <span className="chip">{l.kind}</span><b>{l.label}</b><span className="muted min-w-0 flex-1 truncate">{l.url}</span><span className="muted">{l.last_checked_at ? `checked ${fmtDate(l.last_checked_at)}` : 'not checked'}</span>
        <button className="btn-ghost btn-sm" disabled={checking === l.id} onClick={() => check(l.id)}>{checking === l.id ? <Spinner /> : <RefreshCw size={12} />}Check</button><button className="btn-ghost btn-sm" onClick={() => setLink({ ...l, version_id: v.id, official_site: l.official_site ?? '' })}><Pencil size={12} /></button>
        <button className="btn-ghost btn-sm" onClick={async () => { try { await del(`/admin/links/${l.id}`); reload(); } catch (e) { err(e); } }}><Trash2 size={12} /></button></div>)}</div>)}</div>
    {ver && <Modal title={ver.id ? 'Edit version' : 'Add version'} onClose={() => setVer(null)}><div className="space-y-3">
      <div className="grid grid-cols-2 gap-3"><div><label className="label">Version *</label><input className="input" value={ver.version} onChange={(e) => setVer({ ...ver, version: e.target.value })} /></div><div><label className="label">Release date</label><input className="input" type="date" value={ver.release_date} onChange={(e) => setVer({ ...ver, release_date: e.target.value })} /></div>
        <div><label className="label">File size (bytes)</label><input className="input" type="number" min={0} value={ver.file_size} onChange={(e) => setVer({ ...ver, file_size: e.target.value })} /></div><div><label className="label">SHA-256 (optional)</label><input className="input" value={ver.sha256} onChange={(e) => setVer({ ...ver, sha256: e.target.value.trim() })} /></div></div>
      <div><label className="label">System requirements</label><textarea className="input" rows={2} value={ver.system_requirements} onChange={(e) => setVer({ ...ver, system_requirements: e.target.value })} /></div><div><label className="label">Description</label><input className="input" value={ver.description} onChange={(e) => setVer({ ...ver, description: e.target.value })} /></div>
      <div><label className="label">Release notes</label><textarea className="input" rows={3} value={ver.release_notes} onChange={(e) => setVer({ ...ver, release_notes: e.target.value })} /></div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={ver.is_latest} onChange={(e) => setVer({ ...ver, is_latest: e.target.checked })} />Latest version (publishes an update notification to users who downloaded this software)</label>
      <div className="flex justify-end gap-2"><button className="btn-ghost" onClick={() => setVer(null)}>Cancel</button><button className="btn-primary" disabled={!ver.version.trim()} onClick={async () => {
        const b = { version: ver.version, release_date: ver.release_date || null, release_notes: ver.release_notes, file_size: ver.file_size === '' ? null : Number(ver.file_size), system_requirements: ver.system_requirements, description: ver.description, sha256: ver.sha256 || null, is_latest: ver.is_latest };
        try { ver.id ? await put(`/admin/versions/${ver.id}`, b) : await post(`/admin/software/${sw.id}/versions`, b); setVer(null); reload(); } catch (e) { err(e); } }}>{t0('Save')}</button></div></div></Modal>}
    {link && <Modal title={link.id ? 'Edit link' : 'Add download link'} onClose={() => setLink(null)}><div className="space-y-3">
      <div><label className="label">Label</label><input className="input" value={link.label} onChange={(e) => setLink({ ...link, label: e.target.value })} /></div>
      <div><label className="label">URL (https, official source domain)</label><input className="input" value={link.url} onChange={(e) => setLink({ ...link, url: e.target.value.trim() })} /></div>
      <div><label className="label">Type</label><select className="input" value={link.kind} onChange={(e) => setLink({ ...link, kind: e.target.value })}><option value="page">Official external download page (opens in browser)</option><option value="direct">Direct file download (managed by the app)</option></select></div>
      <div><label className="label">Official website</label><input className="input" value={link.official_site} onChange={(e) => setLink({ ...link, official_site: e.target.value.trim() })} /></div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={link.is_active} onChange={(e) => setLink({ ...link, is_active: e.target.checked })} />Active</label>
      <div className="flex justify-end gap-2"><button className="btn-ghost" onClick={() => setLink(null)}>Cancel</button><button className="btn-primary" disabled={!link.url} onClick={async () => { const b = { label: link.label, url: link.url, kind: link.kind, official_site: link.official_site || null, is_active: link.is_active };
        try { link.id ? await put(`/admin/links/${link.id}`, b) : await post(`/admin/versions/${link.version_id}/links`, b); setLink(null); reload(); } catch (e) { err(e); } }}>{t0('Save')}</button></div></div></Modal>}
    {rmV && <Confirm danger title="Delete version" text={`Delete version ${rmV.version} and its links?`} yes="Delete" onNo={() => setRmV(null)} onYes={async () => { try { await del(`/admin/versions/${rmV.id}`); reload(); } catch (e) { err(e); } setRmV(null); }} />}</div>;
}
const t0 = (s: string) => s;

// ---------------- LINKS ----------------
function LinksTab() {
  const { toast } = useApp(); const { data, error, reload } = useFetch<any[]>('/admin/links'); const [busy, setBusy] = useState(false); const [one, setOne] = useState<number | null>(null);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  const broken = (data ?? []).filter((l) => l.last_status === 'broken').length;
  return <div className="space-y-4"><div className="flex flex-wrap items-center gap-3"><button className="btn-primary" disabled={busy} onClick={async () => { setBusy(true); try { const r = await post('/admin/links/check-all'); toast(`${r.checked} checked, ${r.broken} broken`, r.broken ? 'err' : 'ok'); reload(); } catch (e: any) { toast(e.message, 'err'); } setBusy(false); }}>{busy ? <Spinner /> : <RefreshCw size={15} />}Check all links</button>
    <span className="muted text-sm">{data?.length ?? 0} links · <b className={broken ? 'text-red-400' : ''}>{broken} broken</b></span></div>
    <div className="card overflow-x-auto"><table className="w-full"><thead><tr><th className="th">Status</th><th className="th">Software</th><th className="th">Version</th><th className="th">URL</th><th className="th">Last verified</th><th className="th" /></tr></thead><tbody>
      {data?.map((l) => <tr key={l.id} className="border-t" style={{ borderColor: 'var(--border)' }}><td className="td">{l.last_status === 'ok' ? <span className="chip text-emerald-400">OK</span> : l.last_status === 'broken' ? <span className="chip text-red-400">Broken {l.last_http_code ?? ''}</span> : <span className="chip">Unchecked</span>}</td>
        <td className="td font-medium">{l.software_name}</td><td className="td">{l.version}</td><td className="td muted max-w-[280px] truncate">{l.url}</td><td className="td muted text-xs">{l.last_checked_at ? fmtDate(l.last_checked_at) : 'Never'}</td>
        <td className="td"><button className="btn-ghost btn-sm" disabled={one === l.id} onClick={async () => { setOne(l.id); try { await post(`/admin/links/${l.id}/check`); reload(); } catch (e: any) { toast(e.message, 'err'); } setOne(null); }}>{one === l.id ? <Spinner /> : 'Check'}</button></td></tr>)}</tbody></table></div>
    <p className="muted text-xs">Edit a link from Software → Edit. Changes apply immediately to every installed app — no desktop update needed.</p></div>;
}

// ---------------- USERS ----------------
function UsersTab() {
  const { toast, user: me } = useApp(); const [q, setQ] = useState(''); const { data, error, reload } = useFetch<any[]>(`/admin/users?q=${encodeURIComponent(q)}`);
  const [sel, setSel] = useState<number | null>(null); const [code, setCode] = useState<{ email: string; code: string } | null>(null);
  const detail = useFetch<any>(sel ? `/admin/users/${sel}` : null);
  const upd = async (id: number, b: any) => { try { await patch(`/admin/users/${id}`, b); reload(); } catch (e: any) { toast(e.message, 'err'); } };
  if (error) return <ErrorState message={error} onRetry={reload} />;
  return <div className="space-y-4"><input className="input max-w-sm" placeholder="Search users…" value={q} onChange={(e) => setQ(e.target.value)} />
    <div className="card overflow-x-auto"><table className="w-full"><thead><tr><th className="th">User</th><th className="th">Role</th><th className="th">Status</th><th className="th">Downloads</th><th className="th">Joined</th><th className="th">Last seen</th><th className="th" /></tr></thead><tbody>
      {data?.map((u) => <tr key={u.id} className="border-t" style={{ borderColor: 'var(--border)' }}><td className="td"><button className="text-start hover:underline" onClick={() => setSel(u.id)}><b>{u.username}</b><div className="muted text-xs">{u.email}</div></button>{u.pending_reset > 0 && <span className="chip !border-amber-500/50 text-amber-400">reset requested</span>}</td>
        <td className="td"><select className="input !w-auto !py-1" value={u.role} disabled={u.id === me?.id} onChange={(e) => upd(u.id, { role: e.target.value })}><option value="user">User</option><option value="admin">Administrator</option></select></td>
        <td className="td"><select className="input !w-auto !py-1" value={u.status} disabled={u.id === me?.id} onChange={(e) => upd(u.id, { status: e.target.value })}><option value="active">Active</option><option value="suspended">Suspended</option></select></td>
        <td className="td">{u.downloads}</td><td className="td muted text-xs">{fmtDate(u.created_at)}</td><td className="td muted text-xs">{u.last_seen_at ? fmtDate(u.last_seen_at) : '—'}</td>
        <td className="td"><button className="btn-ghost btn-sm" onClick={async () => { try { const r = await post(`/admin/users/${u.id}/reset-code`); setCode({ email: u.email, code: r.code }); reload(); } catch (e: any) { toast(e.message, 'err'); } }}><KeyRound size={12} />Reset code</button></td></tr>)}</tbody></table></div>
    {code && <Modal title="One-time reset code" onClose={() => setCode(null)}><p className="muted mb-3 text-sm">Give this code to <b>{code.email}</b> through a trusted channel. It works once and expires in 30 minutes. It will not be shown again.</p><div className="rounded-xl p-4 text-center font-mono text-2xl font-bold tracking-widest" style={{ background: 'var(--panel2)' }}>{code.code}</div></Modal>}
    {sel && <Modal wide title="User activity" onClose={() => setSel(null)}>{!detail.data ? <Skeleton h={200} /> : <div className="grid gap-4 sm:grid-cols-2"><div><h4 className="mb-2 font-bold">Recent activity</h4><Table cols={['Event', 'Software', 'When']} rows={detail.data.activity.map((a: any) => [a.type, a.software ?? '—', fmtDate(a.created_at)])} /></div><div><h4 className="mb-2 font-bold">Downloads</h4><Table cols={['Software', 'Status', 'When']} rows={detail.data.downloads.map((a: any) => [a.name, a.status, fmtDate(a.created_at)])} /></div></div>}</Modal>}</div>;
}

// ---------------- COLLECTIONS & CATEGORIES ----------------
function CollectionsTab() {
  const { toast } = useApp(); const cols = useFetch<any[]>('/collections'); const cats = useFetch<Category[]>('/categories'); const all = useFetch<{ items: Software[] }>('/software?pageSize=100&sort=name');
  const [ed, setEd] = useState<any>(null); const [ce, setCe] = useState<any>(null); const [rm, setRm] = useState<{ kind: 'c' | 'k'; id: number; name: string } | null>(null);
  const err = (e: any) => toast(e.message, 'err');
  return <div className="grid gap-6 lg:grid-cols-2">
    <section className="card p-5"><div className="mb-3 flex items-center justify-between"><h3 className="font-bold">Collections</h3><button className="btn-primary btn-sm" onClick={() => setEd({ name_en: '', name_ar: '', description: '', software_ids: [] })}><Plus size={13} />New</button></div>
      <div className="space-y-2">{cols.data?.map((c) => <div key={c.id} className="flex items-center gap-2 rounded-xl p-2" style={{ background: 'var(--panel2)' }}><div className="flex-1"><b className="text-sm">{c.name_en}</b><div className="muted text-xs">{c.rule ? `Automatic (${c.rule})` : `${c.item_count} items`}</div></div>
        <button className="btn-ghost btn-sm" onClick={async () => { const d = await get(`/collections/${c.id}`); setEd({ id: c.id, rule: c.rule, name_en: c.name_en, name_ar: c.name_ar, description: c.description, software_ids: c.rule ? [] : d.items.map((i: Software) => i.id) }); }}><Pencil size={12} /></button><button className="btn-ghost btn-sm" onClick={() => setRm({ kind: 'c', id: c.id, name: c.name_en })}><Trash2 size={12} /></button></div>)}</div></section>
    <section className="card p-5"><div className="mb-3 flex items-center justify-between"><h3 className="font-bold">Categories</h3><button className="btn-primary btn-sm" onClick={() => setCe({ name_en: '', name_ar: '', icon: 'Package', sort_order: 99 })}><Plus size={13} />New</button></div>
      <div className="space-y-2">{cats.data?.map((c) => <div key={c.id} className="flex items-center gap-2 rounded-xl p-2" style={{ background: 'var(--panel2)' }}><div className="flex-1"><b className="text-sm">{c.name_en}</b> <span className="muted text-xs">/ {c.name_ar} · {c.software_count}</span></div><button className="btn-ghost btn-sm" onClick={() => setCe(c)}><Pencil size={12} /></button><button className="btn-ghost btn-sm" onClick={() => setRm({ kind: 'k', id: c.id, name: c.name_en })}><Trash2 size={12} /></button></div>)}</div></section>
    {ed && <Modal wide title={ed.id ? 'Edit collection' : 'New collection'} onClose={() => setEd(null)}><div className="space-y-3"><div className="grid grid-cols-2 gap-3"><div><label className="label">Name (English)</label><input className="input" value={ed.name_en} onChange={(e) => setEd({ ...ed, name_en: e.target.value })} /></div><div><label className="label">Name (Arabic)</label><input className="input" dir="rtl" value={ed.name_ar} onChange={(e) => setEd({ ...ed, name_ar: e.target.value })} /></div></div>
      <div><label className="label">Description</label><input className="input" value={ed.description} onChange={(e) => setEd({ ...ed, description: e.target.value })} /></div>
      {ed.rule ? <p className="muted text-sm">This collection fills itself automatically ({ed.rule}).</p> : <div><label className="label">Software ({ed.software_ids.length})</label><div className="card grid max-h-60 gap-1 overflow-y-auto p-2 sm:grid-cols-2">{all.data?.items.map((s) => <label key={s.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={ed.software_ids.includes(s.id)} onChange={(e) => setEd({ ...ed, software_ids: e.target.checked ? [...ed.software_ids, s.id] : ed.software_ids.filter((x: number) => x !== s.id) })} />{s.name}</label>)}</div></div>}
      <div className="flex justify-end gap-2"><button className="btn-ghost" onClick={() => setEd(null)}>Cancel</button><button className="btn-primary" disabled={!ed.name_en || !ed.name_ar} onClick={async () => { const b = { name_en: ed.name_en, name_ar: ed.name_ar, description: ed.description, software_ids: ed.software_ids }; try { ed.id ? await put(`/admin/collections/${ed.id}`, b) : await post('/admin/collections', b); setEd(null); cols.reload(); } catch (e) { err(e); } }}>Save</button></div></div></Modal>}
    {ce && <Modal title={ce.id ? 'Edit category' : 'New category'} onClose={() => setCe(null)}><div className="space-y-3"><div><label className="label">Name (English)</label><input className="input" value={ce.name_en} onChange={(e) => setCe({ ...ce, name_en: e.target.value })} /></div><div><label className="label">Name (Arabic)</label><input className="input" dir="rtl" value={ce.name_ar} onChange={(e) => setCe({ ...ce, name_ar: e.target.value })} /></div>
      <div><label className="label">Icon</label><select className="input" value={ce.icon} onChange={(e) => setCe({ ...ce, icon: e.target.value })}>{['Package', 'FileText', 'Code2', 'Palette', 'Film', 'Globe', 'ShieldCheck', 'Wrench', 'AppWindow', 'Cpu', 'Music', 'GraduationCap', 'CheckSquare', 'FolderOpen', 'Archive', 'Gamepad2'].map((i) => <option key={i}>{i}</option>)}</select></div>
      <div className="flex justify-end gap-2"><button className="btn-ghost" onClick={() => setCe(null)}>Cancel</button><button className="btn-primary" disabled={!ce.name_en || !ce.name_ar} onClick={async () => { const b = { name_en: ce.name_en, name_ar: ce.name_ar, icon: ce.icon, sort_order: ce.sort_order ?? 0 }; try { ce.id ? await put(`/admin/categories/${ce.id}`, b) : await post('/admin/categories', b); setCe(null); cats.reload(); } catch (e) { err(e); } }}>Save</button></div></div></Modal>}
    {rm && <Confirm danger title="Delete" text={`Delete “${rm.name}”?`} yes="Delete" onNo={() => setRm(null)} onYes={async () => { try { await del(rm.kind === 'c' ? `/admin/collections/${rm.id}` : `/admin/categories/${rm.id}`); rm.kind === 'c' ? cols.reload() : cats.reload(); } catch (e) { err(e); } setRm(null); }} />}</div>;
}

// ---------------- BRANDING & SOURCES ----------------
function BrandingTab() {
  const { toast, reloadBrand } = useApp(); const { data, error, reload } = useFetch<any>('/admin/settings'); const [b, setB] = useState<any>(null); const [dom, setDom] = useState('');
  useEffect(() => { if (data) { setB(data.brand); setDom(data.allowed_domains.join('\n')); } }, [data]);
  if (error) return <ErrorState message={error} onRetry={reload} />; if (!b) return <Skeleton h={300} />;
  const save = async (body: any) => { try { await put('/admin/settings', body); toast('Saved', 'ok'); reloadBrand(); reload(); } catch (e: any) { toast(e.message, 'err'); } };
  return <div className="grid gap-6 lg:grid-cols-2">
    <section className="card space-y-3 p-5"><h3 className="font-bold">Branding</h3>{(['name', 'tagline', 'developer', 'email', 'website', 'copyright'] as const).map((k) => <div key={k}><label className="label capitalize">{k}</label><input className="input" value={b[k]} onChange={(e) => setB({ ...b, [k]: e.target.value })} /></div>)}
      <div><label className="label">About</label><textarea className="input" rows={4} value={b.about} onChange={(e) => setB({ ...b, about: e.target.value })} /></div><button className="btn-primary" onClick={() => save({ brand: b })}>Save branding</button></section>
    <section className="card space-y-3 p-5"><h3 className="flex items-center gap-2 font-bold"><ShieldCheck size={17} />Allowed software source domains</h3><p className="muted text-xs">Download and website URLs must be https and belong to one of these domains (subdomains included). Add only official publisher domains.</p>
      <textarea className="input font-mono text-xs" rows={14} value={dom} onChange={(e) => setDom(e.target.value)} />
      <button className="btn-primary" onClick={() => save({ allowed_domains: dom.split(/\s+/).filter(Boolean) })}>Save domains</button>
      <label className="flex items-center gap-2 text-xs text-amber-500"><input type="checkbox" checked={data.allow_any_domain} onChange={(e) => save({ allow_any_domain: e.target.checked })} />Disable domain restriction (not recommended — any https domain is accepted)</label></section></div>;
}

// ---------------- BACKUP ----------------
function BackupTab() {
  const { toast } = useApp(); const list = useFetch<any[]>('/admin/backups'); const [restore, setRestore] = useState<{ name: string; data: ArrayBuffer } | null>(null); const [busy, setBusy] = useState(false);
  return <div className="grid gap-6 lg:grid-cols-2">
    <section className="card space-y-3 p-5"><h3 className="font-bold">Database</h3>
      <button className="btn-primary" disabled={busy} onClick={async () => { setBusy(true); try { const r = await post('/admin/backups'); toast(`Backup created: ${r.name}`, 'ok'); list.reload(); } catch (e: any) { toast(e.message, 'err'); } setBusy(false); }}>Create backup now</button>
      <button className="btn-ghost" onClick={() => downloadAuthed('/admin/backups/download', 'ahmed-software-hub-backup.db', toast)}>Export database file…</button>
      <button className="btn-ghost" onClick={() => downloadAuthed('/admin/export-software', 'software-database.json', toast)}>Export software database (JSON)</button>
      <button className="btn-ghost" onClick={() => downloadAuthed('/admin/export-config', 'ahmed-software-hub-config.json', toast)}>Backup application configuration</button>
      <button className="btn-ghost" onClick={() => downloadAuthed('/admin/export/daily', 'analytics-report.csv', toast)}>Export analytics report (CSV)</button>
      <button className="btn-danger" onClick={async () => { const f = await hub.openFile(['db']); if (f) setRestore(f); }}>Restore from backup file…</button></section>
    <section className="card p-5"><h3 className="mb-3 font-bold">Server-side backups</h3>{!list.data?.length ? <p className="muted text-sm">None yet.</p> : <Table cols={['File', 'Size']} rows={list.data.map((b) => [b.name, fmtBytes(b.size)])} />}</section>
    {restore && <Confirm danger title="Restore database" yes="Replace current data" text={`This replaces ALL current data (software, users, downloads, settings) with the contents of “${restore.name}”. A safety copy of the current database is saved first. This cannot be undone from the app.`} onNo={() => setRestore(null)}
      onYes={async () => { try { const res = await fetch(getApiBase() + '/admin/backups/restore', { method: 'POST', headers: { Authorization: 'Bearer ' + getToken(), 'Content-Type': 'application/octet-stream', 'X-Confirm': 'RESTORE' }, body: restore.data }); const j = await res.json(); if (!res.ok) throw new Error(j.error); toast(`Restored. Safety copy: ${j.safety_backup}`, 'ok'); list.reload(); } catch (e: any) { toast(e.message, 'err'); } setRestore(null); }} />}</div>;
}

function LogsTab() {
  const { data, error, reload } = useFetch<any[]>('/admin/logs'); if (error) return <ErrorState message={error} onRetry={reload} />;
  return <div className="card p-5"><Table cols={['When', 'Admin', 'Action', 'Target', 'Details']} rows={(data ?? []).map((l) => [fmtDate(l.created_at), l.admin ?? '—', l.action, l.target, <span className="muted">{l.details}</span>])} empty="No activity logged" /></div>;
}
void Empty;
