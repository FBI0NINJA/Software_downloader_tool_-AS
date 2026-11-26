import { RefreshCw } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../lib/store';
import { useFetch } from '../lib/hooks';
import { AppIcon, Empty, ErrorState, PageTitle } from '../components/ui';

export default function Updates() {
  const { t, user, startDownload } = useApp(); const nav = useNavigate();
  const { data, error, reload } = useFetch<any[]>(user ? '/me/updates' : null, [user?.id]);
  if (!user) return <Empty title={t('noUpdates')} sub={t('needLogin')} icon={<RefreshCw size={34} />} />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  return <div><PageTitle title={t('updates')} sub="Based on the versions you downloaded through the hub." />
    {!data?.length ? <Empty title={t('noUpdates')} icon={<RefreshCw size={34} />} /> : <div className="space-y-3">{data.map((u) => <div key={u.id} className="card flex items-center gap-4 p-4"><AppIcon sw={u} size={46} />
      <div className="min-w-0 flex-1"><button className="font-bold hover:underline" onClick={() => nav(`/software/${u.id}`)}>{u.name}</button><div className="muted text-xs">{u.installed_version} → <b className="text-emerald-500">{u.latest_version}</b></div>{u.release_notes && <p className="muted mt-1 line-clamp-2 text-xs">{u.release_notes}</p>}</div>
      <button className="btn-primary btn-sm" onClick={() => startDownload(u)}>{t('download')}</button></div>)}</div>}</div>;
}
