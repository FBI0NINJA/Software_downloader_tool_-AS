import { useState } from 'react';
import { Library } from 'lucide-react';
import { useApp } from '../lib/store';
import { useFetch } from '../lib/hooks';
import { Empty, ErrorState, Grid, PageTitle, SoftwareCard, Skeleton } from '../components/ui';
import type { Software } from '../lib/api';

export default function Collections() {
  const { t, lang } = useApp(); const [sel, setSel] = useState<number | null>(null);
  const list = useFetch<any[]>('/collections');
  const cur = useFetch<{ items: Software[]; name_en: string; name_ar: string; description: string }>(sel ? `/collections/${sel}` : null);
  if (list.error) return <ErrorState message={list.error} onRetry={list.reload} />;
  const nm = (c: any) => (lang === 'ar' ? c.name_ar : c.name_en);
  return <div><PageTitle title={t('collections')} />
    <div className="mb-6 flex flex-wrap gap-2">{list.data?.map((c) => <button key={c.id} onClick={() => setSel(c.id)} className={`chip cursor-pointer !px-4 !py-2 text-sm ${sel === c.id ? '!border-electric text-electric' : ''}`}>{nm(c)}</button>)}</div>
    {!sel ? <Empty title={t('collections')} sub="Pick a collection above." icon={<Library size={34} />} /> : cur.loading ? <Grid>{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} h={200} />)}</Grid>
      : cur.error ? <ErrorState message={cur.error} onRetry={cur.reload} /> : !cur.data?.items.length ? <Empty title={t('noResults')} /> : <Grid>{cur.data.items.map((s) => <SoftwareCard key={s.id} sw={s} />)}</Grid>}</div>;
}
