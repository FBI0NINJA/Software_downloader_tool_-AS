import { useNavigate } from 'react-router-dom';
import { useApp } from '../lib/store';
import { useFetch } from '../lib/hooks';
import { ErrorState, Grid, ICONS, PageTitle, Skeleton } from '../components/ui';
import type { Category } from '../lib/api';

export default function Categories() {
  const { t, lang } = useApp(); const nav = useNavigate();
  const { data, error, reload } = useFetch<Category[]>('/categories');
  if (error) return <ErrorState message={error} onRetry={reload} />;
  return <div><PageTitle title={t('categories')} />
    {!data ? <Grid>{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} h={110} />)}</Grid> : <Grid>{data.map((c) => { const I = ICONS[c.icon] ?? ICONS.Package; return <button key={c.id} onClick={() => nav(`/store?category=${c.slug}`)} className="card card-hover flex items-center gap-4 p-5 text-start">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl text-white" style={{ backgroundImage: 'linear-gradient(135deg,#2f7bff,#8b5cf6)' }}><I size={26} /></div>
      <div><div className="font-bold">{lang === 'ar' ? c.name_ar : c.name_en}</div><div className="muted text-xs">{c.software_count} apps</div></div></button>; })}</Grid>}</div>;
}
