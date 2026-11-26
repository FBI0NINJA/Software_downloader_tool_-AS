import { Heart, Pin } from 'lucide-react';
import { useApp } from '../lib/store';
import { useFetch } from '../lib/hooks';
import { Empty, ErrorState, Grid, PageTitle, SoftwareCard } from '../components/ui';
import { patch, type Software } from '../lib/api';

export default function Favorites() {
  const { t, user, favs, setLoginOpen, toast } = useApp();
  const { data, error, reload } = useFetch<Software[]>(user ? '/me/favorites' : null, [favs.size]);
  if (!user) return <Empty title={t('noFavorites')} sub={t('needLogin')} icon={<Heart size={34} />} />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  void setLoginOpen;
  return <div><PageTitle title={t('favorites')} />
    {!data?.length ? <Empty title={t('noFavorites')} icon={<Heart size={34} />} /> : <Grid>{data.map((s) => <div key={s.id} className="relative"><SoftwareCard sw={s} />
      <button className={`btn-ghost btn-sm absolute end-3 top-3 ${s.pinned ? '!border-electric text-electric' : ''}`} title={s.pinned ? t('unpin') : t('pin')} onClick={async () => { try { await patch(`/me/favorites/${s.id}/pin`, { pinned: !s.pinned }); reload(); } catch (e: any) { toast(e.message, 'err'); } }}><Pin size={13} /></button></div>)}</Grid>}</div>;
}
