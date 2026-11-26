import { useState } from 'react';
import { Download as DlIcon, Pause, Play, X, RotateCcw, FolderOpen, FileCheck2, Trash2, ShieldCheck, ShieldAlert } from 'lucide-react';
import { useApp } from '../lib/store';
import { fmtBytes, fmtTime } from '../lib/api';
import { hub, isDesktop, type DlItem } from '../lib/bridge';
import { Confirm, Empty, PageTitle } from '../components/ui';

export default function Downloads() {
  const { t, dls, toast } = useApp(); const [confirm, setConfirm] = useState(false);
  const run = (fn: () => Promise<any>) => fn().catch((e: any) => toast(String(e.message).replace(/^Error invoking remote method '[^']+': Error: /, ''), 'err'));
  const d = hub.downloads;
  const active = dls.filter((x) => ['downloading', 'queued', 'paused', 'verifying'].includes(x.status));
  const done = dls.filter((x) => !active.includes(x));
  const Row = ({ i }: { i: DlItem }) => {
    const pct = i.total ? Math.min(100, (i.received / i.total) * 100) : i.status === 'completed' ? 100 : 0;
    const barColor = i.status === 'failed' ? 'bg-red-500' : i.status === 'completed' ? 'bg-emerald-500' : 'bg-gradient-to-r from-electric to-violet-accent';
    return <div className="card fade-in p-4"><div className="flex items-center gap-3">
      <div className="min-w-0 flex-1"><div className="flex items-center gap-2"><span className="truncate font-bold">{i.name}</span><span className="muted text-xs">{i.version}</span>
        <span className={`chip ${i.status === 'failed' ? 'text-red-400' : i.status === 'completed' ? 'text-emerald-400' : ''}`}>{t(i.status)}</span>
        {i.hashOk === true && <span className="chip text-emerald-400" title="SHA-256 verified"><ShieldCheck size={11} className="me-1" />SHA-256</span>}
        {i.hashOk === false && <span className="chip text-red-400"><ShieldAlert size={11} className="me-1" />Hash mismatch</span>}</div>
        <div className="muted truncate text-xs">{i.fileName}</div></div>
      <div className="flex gap-1.5">
        {i.status === 'downloading' && <button className="btn-ghost btn-sm" disabled={!i.resumable && false} onClick={() => run(() => d.pause(i.id))}><Pause size={13} />{t('pause')}</button>}
        {['paused', 'failed'].includes(i.status) && i.status === 'paused' && <button className="btn-ghost btn-sm" onClick={() => run(() => d.resume(i.id))}><Play size={13} />{t('resume')}</button>}
        {['failed', 'cancelled'].includes(i.status) && <button className="btn-ghost btn-sm" onClick={() => run(() => d.retry(i.id))}><RotateCcw size={13} />{t('retry')}</button>}
        {['queued', 'downloading', 'paused'].includes(i.status) && <button className="btn-ghost btn-sm" onClick={() => run(() => d.cancel(i.id))}><X size={13} />{t('cancel')}</button>}
        {i.status === 'completed' && <button className="btn-primary btn-sm" onClick={() => run(() => d.open(i.id))}><FileCheck2 size={13} />{t('openFile')}</button>}
        <button className="btn-ghost btn-sm" title={t('showFolder')} onClick={() => run(() => d.showInFolder(i.id))}><FolderOpen size={13} /></button>
        {['completed', 'failed', 'cancelled'].includes(i.status) && <button className="btn-ghost btn-sm" aria-label="Remove" onClick={() => run(() => d.remove(i.id))}><Trash2 size={13} /></button>}</div></div>
      {i.status !== 'completed' && <><div className="mt-3 h-2 overflow-hidden rounded-full" style={{ background: 'var(--panel2)' }}><div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: `${pct}%` }} /></div>
        <div className="muted mt-1.5 flex flex-wrap justify-between gap-2 text-xs"><span>{fmtBytes(i.received)} / {fmtBytes(i.total)} · {pct.toFixed(0)}%</span>
          {i.status === 'downloading' && <span>{fmtBytes(i.speed)}/s · ETA {fmtTime(i.eta)}</span>}{i.error && <span className="text-red-400">{i.error}</span>}</div></>}
    </div>;
  };
  return <div className="space-y-6"><PageTitle title={t('downloads')} right={done.length > 0 && <button className="btn-ghost btn-sm" onClick={() => setConfirm(true)}><Trash2 size={13} />{t('clearHistory')}</button>} />
    {!isDesktop && <div className="card p-3 text-sm text-amber-500">The in-app download manager runs in the Windows desktop app. In the browser preview, direct downloads open the official link instead.</div>}
    {dls.length === 0 ? <Empty title={t('noDownloads')} icon={<DlIcon size={34} />} /> : <>
      {active.length > 0 && <section className="space-y-3"><h2 className="font-bold">{t('downloading')} ({active.length})</h2>{active.map((i) => <Row key={i.id} i={i} />)}</section>}
      {done.length > 0 && <section className="space-y-3"><h2 className="font-bold">History</h2>{done.map((i) => <Row key={i.id} i={i} />)}</section>}</>}
    {confirm && <Confirm title={t('clearHistory')} text="Remove completed, failed and cancelled entries from the list? Downloaded files stay on disk." danger yes={t('clearHistory')} onNo={() => setConfirm(false)} onYes={() => { run(() => d.clear()); setConfirm(false); }} />}
  </div>;
}
