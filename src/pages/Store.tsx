import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { LayoutGrid, List, ChevronLeft, ChevronRight } from 'lucide-react';
import { useApp } from '../lib/store';
import { useFetch } from '../lib/hooks';
import { Empty, ErrorState, Grid, PageTitle, SoftwareCard, Skeleton } from '../components/ui';
import type { Category, Software } from '../lib/api';

export function Catalog({ extra = '', title, sub }: { extra?: string; title: string; sub?: string }) {
  const { t, lang, favs } = useApp(); const [sp, setSp] = useSearchParams();
  const q = sp.get('q') ?? ''; const category = sp.get('category') ?? '';
  const [sort, setSort] = useState('downloads'); const [mode, setMode] = useState<'grid' | 'list'>(() => (localStorage.getItem('hub.view') as any) || 'grid'); const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [q, category, sort, extra]);
  const cats = useFetch<Category[]>('/categories');
  const qs = `/software?page=${page}&pageSize=24&sort=${sort}${q ? `&q=${encodeURIComponent(q)}` : ''}${category ? `&category=${category}` : ''}${extra}`;
  const { data, loading, error, reload } = useFetch<{ items: Software[]; total: number; pageSize: number }>(qs);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const setCat = (c: string) => { const n = new URLSearchParams(sp); c ? n.set('category', c) : n.delete('category'); setSp(n); };
  void favs;
  return <div>
    <PageTitle title={title} sub={q ? `“${q}” — ${data?.total ?? 0}` : sub} right={<div className="flex items-center gap-2">
      <select className="input !w-auto" value={sort} onChange={(e) => setSort(e.target.value)} aria-label={t('sortBy')}>
        {[['downloads', 'mostDownloaded'], ['recent', 'recentlyAdded'], ['rating', 'highestRated'], ['name', 'alphabetical'], ['updated', 'recentlyUpdated']].map(([v, k]) => <option key={v} value={v}>{t(k as any)}</option>)}</select>
      <div className="flex overflow-hidden rounded-xl border" style={{ borderColor: 'var(--border)' }}>{(['grid', 'list'] as const).map((m) => <button key={m} aria-label={t(m)} className={`px-3 py-2 ${mode === m ? 'text-white' : 'muted'}`} style={mode === m ? { backgroundImage: 'linear-gradient(135deg,#2f7bff,#8b5cf6)' } : {}} onClick={() => { setMode(m); localStorage.setItem('hub.view', m); }}>{m === 'grid' ? <LayoutGrid size={15} /> : <List size={15} />}</button>)}</div></div>} />
    {!extra.includes('office') && <div className="mb-5 flex flex-wrap gap-2"><button className={`chip cursor-pointer ${!category ? '!border-electric text-electric' : ''}`} onClick={() => setCat('')}>{t('all')}</button>
      {cats.data?.map((c) => <button key={c.id} className={`chip cursor-pointer ${category === c.slug ? '!border-electric text-electric' : ''}`} onClick={() => setCat(c.slug)}>{lang === 'ar' ? c.name_ar : c.name_en} · {c.software_count}</button>)}</div>}
    {error ? <ErrorState message={error} onRetry={reload} /> : loading && !data ? <Grid>{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} h={210} />)}</Grid>
      : !data?.items.length ? <Empty title={t('noResults')} sub={t('noResultsSub')} />
      : mode === 'grid' ? <Grid>{data.items.map((s) => <SoftwareCard key={s.id} sw={s} />)}</Grid> : <div className="space-y-2">{data.items.map((s) => <SoftwareCard key={s.id} sw={s} mode="list" />)}</div>}
    {pages > 1 && <div className="mt-6 flex items-center justify-center gap-3"><button className="btn-ghost btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft size={14} className="flip-rtl" />{t('prev')}</button><span className="muted text-sm">{t('page')} {page} {t('of')} {pages}</span><button className="btn-ghost btn-sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>{t('next')}<ChevronRight size={14} className="flip-rtl" /></button></div>}
  </div>;
}
export default function StorePage() { const { t } = useApp(); return <Catalog title={t('store')} />; }
