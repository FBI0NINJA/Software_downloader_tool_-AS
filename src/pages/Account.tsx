import { useEffect, useRef, useState } from 'react';
import { Camera, Cpu, MemoryStick, HardDrive, MonitorSmartphone } from 'lucide-react';
import { useApp } from '../lib/store';
import { useFetch } from '../lib/hooks';
import { del, fmtDate, patch, post, type User } from '../lib/api';
import { hub } from '../lib/bridge';
import { Confirm, Empty, PageTitle } from '../components/ui';

async function resizeAvatar(file: File): Promise<string> {
  const bmp = await createImageBitmap(file); const c = document.createElement('canvas'); c.width = c.height = 160;
  const s = Math.min(bmp.width, bmp.height); c.getContext('2d')!.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, 160, 160);
  return c.toDataURL('image/jpeg', 0.85);
}
export default function Account() {
  const { t, user, setUser, toast, logout, lang, setLoginOpen } = useApp();
  const [name, setName] = useState(user?.username ?? ''); const [pw, setPw] = useState({ current: '', password: '' }); const [delPw, setDelPw] = useState(''); const [confirmDel, setConfirmDel] = useState(false);
  const [sys, setSys] = useState<any>(null); const file = useRef<HTMLInputElement>(null);
  const hist = useFetch<any[]>(user ? '/me/downloads' : null, [user?.id]);
  useEffect(() => { hub.systemInfo().then(setSys).catch(() => {}); setName(user?.username ?? ''); }, [user?.id]);
  if (!user) return <Empty title={t('account')} sub={t('needLogin')} icon={<MonitorSmartphone size={34} />} />;
  const ok = (m: string) => toast(m, 'ok'); const err = (e: any) => toast(e.message, 'err');
  return <div className="space-y-6"><PageTitle title={t('account')} />
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="card space-y-4 p-5"><div className="flex items-center gap-4">
        <button className="relative" onClick={() => file.current?.click()} aria-label="Change photo">{user.avatar ? 
        <img src={user.avatar} className="h-20 w-20 rounded-2xl object-cover" alt="" /> : 
        <div className="flex h-20 w-20 items-center justify-center rounded-2xl text-3xl font-bold text-white" style={{ backgroundImage: 'linear-gradient(135deg,#2f7bff,#8b5cf6)' }}>{user.username[0]?.toUpperCase()}</div>}
        <span className="absolute -bottom-1 -end-1 rounded-full bg-electric p-1.5 text-white">
        <Camera size={12} />
        </span>
        </button>
        <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { setUser(await patch<User>('/me', { avatar: await resizeAvatar(f) })); ok('Photo updated'); } catch (x) { err(x); } }} />
        <div><div className="text-lg font-bold">{user.username}
        </div><div className="muted text-sm">{user.email}</div><span className="chip mt-1">{user.role === 'admin' ? 'Administrator' : 'Regular user'}</span><div className="muted mt-1 text-xs">Member since {fmtDate(user.created_at, lang)}</div></div></div>
        <div><label className="label">{t('username')}</label><div className="flex gap-2"><input className="input" value={name} onChange={(e) => setName(e.target.value)} /><button className="btn-primary" disabled={name.trim().length < 2 || name === user.username} onClick={async () => { try { setUser(await patch<User>('/me', { username: name })); ok('Saved'); } catch (x) { err(x); } }}>{t('save')}</button></div></div>
        <form className="space-y-2 border-t pt-4" style={{ borderColor: 'var(--border)' }} onSubmit={async (e) => { e.preventDefault(); try { await post('/me/password', pw); setPw({ current: '', password: '' }); ok('Password changed'); } catch (x) { err(x); } }}>
          <h3 className="font-bold">Change password</h3><input className="input" type="password" placeholder="Current password" required value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /><input className="input" type="password" placeholder="New password (8+ characters)" minLength={8} required value={pw.password} onChange={(e) => setPw({ ...pw, password: e.target.value })} /><button className="btn-primary">{t('save')}</button></form>
        <div className="border-t pt-4" style={{ borderColor: 'var(--border)' }}><h3 className="mb-2 font-bold text-red-400">Danger zone</h3><div className="flex gap-2"><input className="input" type="password" placeholder="Password" value={delPw} onChange={(e) => setDelPw(e.target.value)} /><button className="btn-danger" disabled={!delPw} onClick={() => setConfirmDel(true)}>Delete account</button></div></div></section>
      <div className="space-y-6">
        <section className="card p-5"><h3 className="mb-3 font-bold">{t('systemInfo')}</h3>{sys ? <dl className="grid grid-cols-2 gap-3 text-sm">
          {([[MonitorSmartphone, 'Windows', sys.windows], [Cpu, 'Processor', `${sys.cpu}`], [MemoryStick, 'RAM', `${sys.ramGB} GB`], [Cpu, 'Architecture', sys.arch], [HardDrive, 'Free storage', sys.freeStorageGB != null ? `${sys.freeStorageGB} GB` : '—']] as any[]).map(([I, k, v]) => <div key={k} className="flex gap-2"><I size={16} className="muted mt-0.5 shrink-0" /><div className="min-w-0"><dt className="muted text-xs">{k}</dt><dd className="break-words font-medium">{v}</dd></div></div>)}</dl> : <p className="muted text-sm">…</p>}
          <p className="muted mt-3 text-[11px]">Used only on this device to show compatibility. It is never uploaded.</p></section>
        <section className="card p-5"><h3 className="mb-3 font-bold">{t('downloads')}</h3>{!hist.data?.length ? <p className="muted text-sm">{t('noDownloads')}</p> : <div className="max-h-72 overflow-y-auto"><table className="w-full"><tbody>{hist.data.map((d) => <tr key={d.id} className="border-t" style={{ borderColor: 'var(--border)' }}><td className="td font-medium">{d.name}</td><td className="td muted">{d.version}</td><td className="td"><span className={`chip ${d.status === 'completed' ? 'text-emerald-400' : d.status === 'failed' ? 'text-red-400' : ''}`}>{d.status === 'initiated' ? 'link opened / pending' : d.status}</span></td><td className="td muted text-xs">{fmtDate(d.created_at, lang)}</td></tr>)}</tbody></table></div>}</section></div></div>
    {confirmDel && <Confirm danger title="Delete account" text="This permanently deletes your account, favorites and ratings." yes={t('delete')} onNo={() => setConfirmDel(false)} onYes={async () => { try { await del('/me', { password: delPw }); await logout(); setLoginOpen(false); } catch (x) { err(x); } setConfirmDel(false); }} />}</div>;
}
