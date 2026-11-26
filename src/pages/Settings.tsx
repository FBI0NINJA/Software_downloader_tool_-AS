import { useEffect, useState } from 'react';
import { FolderOpen } from 'lucide-react';
import { useApp } from '../lib/store';
import { patch } from '../lib/api';
import { hub, isDesktop } from '../lib/bridge';
import { PageTitle } from '../components/ui';

const Row = ({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) => <div className="flex flex-wrap items-center justify-between gap-3 border-b py-3 last:border-0" style={{ borderColor: 'var(--border)' }}><div><div className="text-sm font-semibold">{label}</div>{hint && <div className="muted text-xs">{hint}</div>}</div><div>{children}</div></div>;
const Toggle = ({ on, set }: { on: boolean; set: (b: boolean) => void }) => <button role="switch" aria-checked={on} onClick={() => set(!on)} className="relative h-6 w-11 rounded-full transition" style={{ background: on ? 'linear-gradient(135deg,#2f7bff,#8b5cf6)' : 'var(--border)' }}><span className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all" style={{ insetInlineStart: on ? '1.4rem' : '0.15rem' }} /></button>;

export default function Settings() {
  const { t, config, updateConfig, user, setUser, toast } = useApp();
  const [info, setInfo] = useState<any>(null); const [server, setServer] = useState(config?.serverUrl ?? '');
  useEffect(() => { hub.appInfo().then(setInfo); }, []);
  if (!config) return null;
  const analytics = user?.preferences?.privacy?.analytics !== false;
  return <div className="max-w-3xl"><PageTitle title={t('settings')} />
    <section className="card px-5">
      <Row label={t('language')}><select className="input !w-auto" value={config.language} onChange={(e) => updateConfig({ language: e.target.value as any })}><option value="en">English</option><option value="ar">العربية</option></select></Row>
      <Row label={t('theme')}><select className="input !w-auto" value={config.theme} onChange={(e) => updateConfig({ theme: e.target.value as any })}><option value="dark">{t('dark')}</option><option value="light">{t('light')}</option><option value="system">{t('system')}</option></select></Row>
      <Row label={t('downloadFolder')} hint={config.downloadDir || '—'}><button className="btn-ghost btn-sm" disabled={!isDesktop} onClick={async () => { const f = await hub.chooseFolder(); if (f) updateConfig({ downloadDir: f }); }}><FolderOpen size={14} />{t('browse')}</button></Row>
      <Row label={t('simultaneous')}><input className="input !w-20" type="number" min={1} max={10} value={config.maxConcurrent} onChange={(e) => updateConfig({ maxConcurrent: Number(e.target.value) })} /></Row>
      <Row label={t('speedLimit')}><input className="input !w-28" type="number" min={0} value={config.speedLimitKBps} onChange={(e) => updateConfig({ speedLimitKBps: Number(e.target.value) })} /></Row>
      <Row label={t('notificationsOn')}><Toggle on={config.notifications} set={(b) => updateConfig({ notifications: b })} /></Row>
      <Row label={t('startup')}><Toggle on={config.startWithWindows} set={(b) => updateConfig({ startWithWindows: b })} /></Row>
      <Row label={t('autoUpdates')}><Toggle on={config.autoUpdateCheck} set={(b) => updateConfig({ autoUpdateCheck: b })} /></Row>
      <Row label={t('privacy')} hint={user ? 'Counts only that the app was opened. No IP address or personal data is stored.' : 'Sign in to change this setting.'}><Toggle on={analytics} set={async (b) => { if (!user) return; try { setUser(await patch('/me', { preferences: { privacy: { analytics: b } } })); } catch (e: any) { toast(e.message, 'err'); } }} /></Row>
      <Row label={t('serverUrl')} hint="Advanced: connect to a hosted AHMED SOFTWARE HUB server (https://…)."><div className="flex gap-2"><input className="input !w-64" placeholder="https://hub.example.com" value={server} onChange={(e) => setServer(e.target.value)} /><button className="btn-primary btn-sm" disabled={server === config.serverUrl} onClick={() => updateConfig({ serverUrl: server })}>{t('save')}</button></div></Row></section>
    <section className="card mt-6 p-5 text-sm"><h3 className="mb-2 font-bold">Application information</h3>{info && <dl className="muted grid grid-cols-2 gap-1"><dt>Version</dt><dd>{info.version}</dd><dt>Electron</dt><dd>{info.electron}</dd><dt>Node</dt><dd>{info.node}</dd><dt>Data folder</dt><dd className="break-all">{info.userData}</dd><dt>API</dt><dd className="break-all">{config.apiBase}</dd></dl>}</section></div>;
}
