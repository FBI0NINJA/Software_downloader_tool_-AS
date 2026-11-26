import { Bell, Download, Package, RefreshCw, AlertTriangle, KeyRound } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../lib/store';
import { useFetch } from '../lib/hooks';
import { fmtDate, del, post } from '../lib/api';
import { Empty, ErrorState, PageTitle } from '../components/ui';

const icons: Record<string, any> = { new_software: Package, update: RefreshCw, download: Download, broken_links: AlertTriangle, reset_request: KeyRound };
export default function Notifications() {
  const { t, user, refreshUnread, lang } = useApp(); const nav = useNavigate();
  const { data, error, reload } = useFetch<{ items: any[]; unread: number }>(user ? '/me/notifications' : null, [user?.id]);
  if (!user) return <Empty title={t('noNotifications')} sub={t('needLogin')} icon={<Bell size={34} />} />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  const done = () => { reload(); refreshUnread(); };
  return <div><PageTitle title={t('notifications')} right={!!data?.items.length && <div className="flex gap-2"><button className="btn-ghost btn-sm" onClick={async () => { await post('/me/notifications/read'); done(); }}>{t('markAllRead')}</button><button className="btn-ghost btn-sm" onClick={async () => { await del('/me/notifications'); done(); }}>{t('clearHistory')}</button></div>} />
    {!data?.items.length ? <Empty title={t('noNotifications')} icon={<Bell size={34} />} /> : <div className="space-y-2">{data.items.map((n) => { const I = icons[n.type] ?? Bell; return <button key={n.id} className={`card flex w-full items-start gap-3 p-4 text-start ${n.is_read ? 'opacity-70' : ''}`}
      onClick={async () => { if (!n.is_read) { await post('/me/notifications/read', { ids: [n.id] }); done(); } if (n.software_id) nav(`/software/${n.software_id}`); else if (n.type === 'reset_request' || n.type === 'broken_links') nav('/admin'); }}>
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white" style={{ backgroundImage: 'linear-gradient(135deg,#2f7bff,#8b5cf6)' }}><I size={16} /></div>
      <div className="min-w-0 flex-1"><div className="flex items-center gap-2 font-semibold">{n.title}{!n.is_read && <span className="h-2 w-2 rounded-full bg-electric" />}</div>{n.body && <p className="muted text-sm">{n.body}</p>}<p className="muted mt-1 text-[11px]">{fmtDate(n.created_at, lang)}</p></div></button>; })}</div>}</div>;
}
