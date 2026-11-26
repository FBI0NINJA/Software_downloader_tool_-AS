import { useState } from 'react';
import { ChevronDown, Mail, Globe, Copy, User } from 'lucide-react';
import { useApp } from '../lib/store';
import { PageTitle } from '../components/ui';
import { Logo } from '../components/Layout';
import { hub } from '../lib/bridge';

const FAQ: [string, string][] = [
  ['How do downloads work?', 'Entries with a direct link are downloaded by the built-in download manager (pause, resume, queue, speed limit). Entries with an official page open the publisher’s own download page in your browser.'],
  ['Does the app install programs automatically?', 'Never. After a download finishes you choose whether to open it, and executable files always ask for confirmation first.'],
  ['How is a download verified?', 'When the publisher’s SHA-256 hash is stored for a version, the file is checked after download. A mismatching file is deleted automatically.'],
  ['Is Microsoft Office free?', 'No. Office needs a Microsoft license or subscription. The hub links only to official Microsoft pages and never offers cracked or modified copies.'],
  ['I forgot my password.', 'Choose “Forgot password?” on the sign-in screen. Your administrator receives a notification and gives you a one-time code to set a new password.'],
  ['What data is collected?', 'Account email and name, your favorites/ratings/download history, and anonymous usage counts (app opened). You can turn off usage statistics in Settings → Privacy. Your Windows/CPU/RAM details never leave your device.'],
  ['A link does not work.', 'Administrators check links automatically and are alerted to broken ones. Please use Contact Us to report it.']
];
export function Help() {
  const { t } = useApp(); const [open, setOpen] = useState<number | null>(0);
  return <div className="max-w-3xl"><PageTitle title={t('help')} /><div className="space-y-2">{FAQ.map(([q, a], i) => <div key={i} className="card"><button className="flex w-full items-center justify-between p-4 text-start font-semibold" onClick={() => setOpen(open === i ? null : i)}>{q}<ChevronDown size={16} className={`transition ${open === i ? 'rotate-180' : ''}`} /></button>{open === i && <p className="muted fade-in px-4 pb-4 text-sm">{a}</p>}</div>)}</div></div>;
}
export function Contact() {
  const { t, brand, toast } = useApp();
  const open = (u: string) => hub.openExternal(u).catch((e) => toast(e.message, 'err'));
  return <div className="max-w-xl"><PageTitle title={t('contact')} /><div className="card space-y-4 p-6">
    <div className="flex items-center gap-3"><Mail className="text-electric" /><div className="min-w-0 flex-1"><div className="muted text-xs">Email</div><div className="font-semibold">{brand.email || '—'}</div></div>{brand.email && <button className="btn-ghost btn-sm" onClick={() => { navigator.clipboard.writeText(brand.email); toast('Copied', 'ok'); }}><Copy size={13} />Copy</button>}</div>
    {brand.website && <div className="flex items-center gap-3"><Globe className="text-electric" /><div className="flex-1"><div className="muted text-xs">Website</div><div className="font-semibold">{brand.website}</div></div><button className="btn-ghost btn-sm" onClick={() => open(brand.website)}>Open</button></div>}
    <p className="muted text-sm">Contact details are set by the administrator in Admin → Branding.</p></div></div>;
}
export function About() {
  const { t, brand } = useApp();
  return <div className="max-w-2xl space-y-5"><PageTitle title={t('about')} /><div className="card flex flex-col items-center gap-3 p-8 text-center"><Logo size={80} /><h2 className="text-2xl font-extrabold tracking-wide">{brand.name}</h2><div className="muted text-sm">Version 1.0.0</div><p className="max-w-lg text-sm">{brand.about}</p></div>
    <div className="card space-y-2 p-5 text-sm"><div className="flex items-center gap-2"><User size={15} className="text-electric" /><b>Developer:</b> {brand.developer}</div><div className="flex items-center gap-2"><Mail size={15} className="text-electric" /><b>Contact:</b> {brand.email || '—'}</div><div className="muted">{brand.copyright}</div></div></div>;
}
