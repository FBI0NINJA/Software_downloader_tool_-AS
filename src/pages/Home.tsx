import { useNavigate } from 'react-router-dom';
import { Package, Download, Users, Activity, Sparkles, LayoutGrid, Heart, Pin } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useApp } from '../lib/store';
import { useFetch } from '../lib/hooks';
import { AppIcon, Empty, ErrorState, Grid, SoftwareCard, Skeleton, StatCard } from '../components/ui';
import { type Software, patch } from '../lib/api';

export default function Home() {
  const { t, user, brand, startDownload, setLoginOpen } = useApp(); const nav = useNavigate();
  const stats = useFetch<any>('/stats');
  const featured = useFetch<{ items: Software[] }>('/software?featured=1&pageSize=8');
  const recs = useFetch<Software[]>(user ? '/me/recommendations' : null, [user?.id]);
  const recent = useFetch<Software[]>(user ? '/me/recent' : null, [user?.id]);
  const favs = useFetch<Software[]>(user ? '/me/favorites' : null, [user?.id]);
  const pinned = (favs.data ?? []).filter((f) => f.pinned);
  if (stats.error) return <ErrorState message={stats.error} onRetry={stats.reload} />;
  const s = stats.data;
  return <div className="space-y-8">
    <section className="relative overflow-hidden rounded-3xl p-8 text-white shadow-glow" style={{ backgroundImage: 'linear-gradient(120deg,#1f62dd 0%,#5a3fd8 55%,#8b5cf6 100%)' }}>
      <div className="absolute -end-10 -top-10 h-56 w-56 rounded-full bg-white/10 blur-2xl" />
      <h1 className="text-3xl font-extrabold">{t('welcome')}{user ? `, ${user.username}` : ''}</h1>
      <p className="mt-1 max-w-xl text-white/80">{brand.tagline || t('welcomeSub')}</p>
      <div className="mt-5 flex flex-wrap gap-3"><button className="btn bg-white text-blue-700 hover:bg-white/90" onClick={() => nav('/store')}><Package size={16} />{t('store')}</button>
        <button className="btn border border-white/40 text-white hover:bg-white/10" onClick={() => nav('/collections')}>{t('collections')}</button>
        {!user && <button className="btn border border-white/40 text-white hover:bg-white/10" onClick={() => setLoginOpen(true)}>{t('signUp')}</button>}</div>
    </section>

    <section className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))' }}>
      {!s ? Array.from({ length: 6 }, (_, i) => <Skeleton key={i} h={110} />) : <>
        <StatCard label={t('totalSoftware')} value={s.software} icon={<Package size={18} />} grad="bg-gradient-to-br from-blue-500 to-blue-700" />
        <StatCard label={t('totalDownloads')} value={s.downloads} icon={<Download size={18} />} grad="bg-gradient-to-br from-violet-500 to-purple-700" />
        <StatCard label={t('registeredUsers')} value={s.users} icon={<Users size={18} />} grad="bg-gradient-to-br from-cyan-500 to-blue-600" />
        <StatCard label={t('activeUsers')} value={s.active_users} icon={<Activity size={18} />} grad="bg-gradient-to-br from-emerald-500 to-teal-700" />
        <StatCard label={t('newSoftware')} value={s.new_software} icon={<Sparkles size={18} />} grad="bg-gradient-to-br from-amber-500 to-orange-600" />
        <StatCard label={t('totalCategories')} value={s.categories} icon={<LayoutGrid size={18} />} grad="bg-gradient-to-br from-pink-500 to-rose-600" /></>}
    </section>

    {s && <section className="card p-5"><h3 className="mb-3 font-bold">{t('downloads')} · 14d</h3>
      {s.daily.length === 0 ? <p className="muted py-6 text-center text-sm">No completed downloads yet. Real numbers will appear here as users download software.</p> :
        <div style={{ height: 180 }}><ResponsiveContainer><AreaChart data={s.daily}><defs><linearGradient id="g1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#2f7bff" stopOpacity={0.6} /><stop offset="100%" stopColor="#2f7bff" stopOpacity={0} /></linearGradient></defs>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" /><XAxis dataKey="day" tick={{ fontSize: 11, fill: 'var(--muted)' }} /><YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--muted)' }} /><Tooltip contentStyle={{ background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 12 }} />
          <Area type="monotone" dataKey="downloads" stroke="#2f7bff" strokeWidth={2} fill="url(#g1)" /></AreaChart></ResponsiveContainer></div>}</section>}

    {pinned.length > 0 && <section><h2 className="mb-3 flex items-center gap-2 text-lg font-bold"><Pin size={18} />{t('quick')}</h2>
      <div className="flex flex-wrap gap-3">{pinned.map((p) => <div key={p.id} className="card card-hover flex items-center gap-3 p-3"><button onClick={() => nav(`/software/${p.id}`)}><AppIcon sw={p} size={40} /></button><div className="min-w-0"><div className="max-w-[140px] truncate text-sm font-bold">{p.name}</div>
        <button className="text-xs font-semibold text-electric hover:underline" onClick={() => startDownload(p)}>{t('download')}</button></div>
        <button className="muted hover:text-red-400" title={t('unpin')} onClick={async () => { await patch(`/me/favorites/${p.id}/pin`, { pinned: false }); favs.reload(); }}><Pin size={14} /></button></div>)}</div></section>}

    <Section title={t('featured')} data={featured.data?.items} loading={featured.loading} />
    {user && <Section title={t('recommended')} data={recs.data ?? undefined} loading={recs.loading} icon={<Heart size={18} />} limit={6} />}
    {user && (recent.data?.length ?? 0) > 0 && <Section title={t('recent')} data={recent.data ?? undefined} loading={false} limit={6} />}
  </div>;
}

function Section({ title, data, loading, icon, limit = 8 }: { title: string; data?: Software[]; loading: boolean; icon?: React.ReactNode; limit?: number }) {
  return <section><h2 className="mb-3 flex items-center gap-2 text-lg font-bold">{icon}{title}</h2>
    {loading ? <Grid>{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} h={200} />)}</Grid> : data?.length ? <Grid>{data.slice(0, limit).map((s) => <SoftwareCard key={s.id} sw={s} />)}</Grid> : <Empty title="Nothing here yet" />}</section>;
}
