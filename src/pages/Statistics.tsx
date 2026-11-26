import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Package, Download, Users, Activity } from 'lucide-react';
import { useApp } from '../lib/store';
import { useFetch } from '../lib/hooks';
import { ErrorState, PageTitle, Skeleton, StatCard } from '../components/ui';
import type { Category, Software } from '../lib/api';

export default function Statistics() {
  const { t, lang } = useApp();
  const st = useFetch<any>('/stats'); const top = useFetch<{ items: Software[] }>('/software?sort=downloads&pageSize=10'); const cats = useFetch<Category[]>('/categories');
  if (st.error) return <ErrorState message={st.error} onRetry={st.reload} />;
  const s = st.data; const tip = { contentStyle: { background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 12 } };
  const ax = { tick: { fontSize: 11, fill: 'var(--muted)' } };
  return <div className="space-y-6"><PageTitle title={t('statistics')} sub="All numbers come from real records in the database. Nothing is simulated." />
    {!s ? <Skeleton h={110} /> : <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))' }}>
      <StatCard label={t('totalSoftware')} value={s.software} icon={<Package size={18} />} grad="bg-gradient-to-br from-blue-500 to-blue-700" /><StatCard label={t('totalDownloads')} value={s.downloads} icon={<Download size={18} />} grad="bg-gradient-to-br from-violet-500 to-purple-700" />
      <StatCard label={t('registeredUsers')} value={s.users} icon={<Users size={18} />} grad="bg-gradient-to-br from-cyan-500 to-blue-600" /><StatCard label={t('activeUsers')} value={s.active_users} icon={<Activity size={18} />} grad="bg-gradient-to-br from-emerald-500 to-teal-700" /></div>}
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="card p-5"><h3 className="mb-3 font-bold">Most downloaded software</h3><div style={{ height: 280 }}><ResponsiveContainer><BarChart data={(top.data?.items ?? []).filter((x) => x.download_count > 0)} layout="vertical" margin={{ left: 20 }}><CartesianGrid strokeDasharray="3 3" stroke="var(--border)" /><XAxis type="number" allowDecimals={false} {...ax} /><YAxis type="category" dataKey="name" width={120} {...ax} /><Tooltip {...tip} /><Bar dataKey="download_count" name="Downloads" fill="#2f7bff" radius={[0, 6, 6, 0]} /></BarChart></ResponsiveContainer></div>
        {!(top.data?.items ?? []).some((x) => x.download_count > 0) && <p className="muted text-center text-xs">No completed downloads yet.</p>}</section>
      <section className="card p-5"><h3 className="mb-3 font-bold">Software per category</h3><div style={{ height: 280 }}><ResponsiveContainer><BarChart data={(cats.data ?? []).map((c) => ({ name: lang === 'ar' ? c.name_ar : c.name_en, count: c.software_count }))}><CartesianGrid strokeDasharray="3 3" stroke="var(--border)" /><XAxis dataKey="name" hide /><YAxis allowDecimals={false} {...ax} /><Tooltip {...tip} /><Bar dataKey="count" name="Software" fill="#8b5cf6" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div></section></div>
    <section className="card p-5 text-sm"><h3 className="mb-2 font-bold">How we count</h3><ul className="muted list-disc space-y-1 ps-5"><li><b>Download clicks</b> are requests to download. They are not counted as downloads.</li><li><b>Successful downloads</b> are files the app fully received (and verified when a SHA-256 hash is published). Links that open an official publisher page are never counted as successful.</li><li><b>Active users</b> are distinct accounts or anonymous devices seen in the last 30 days — each is counted once. Users can opt out in Settings → Privacy.</li></ul></section></div>;
}
