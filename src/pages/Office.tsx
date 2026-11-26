import { ShieldCheck } from 'lucide-react';
import { useApp } from '../lib/store';
import { Catalog } from './Store';

export default function OfficePage() {
  const { t, lang } = useApp();
  return <div className="space-y-5">
    <Catalog extra="&office=1" title={t('office')} sub={lang === 'ar' ? 'روابط رسمية من مايكروسوفت فقط' : 'Official Microsoft download pages only'} />
    <div className="card flex gap-3 p-4 text-sm"><ShieldCheck className="shrink-0 text-emerald-500" />
      <p className="muted">{lang === 'ar' ? 'يوفر مركز أحمد روابط رسمية وقانونية فقط. تتطلب منتجات أوفيس ترخيصًا أو اشتراكًا من مايكروسوفت. للتثبيت والدعم: ' : 'AHMED SOFTWARE HUB links only to official, legally authorized Microsoft downloads. Office products require a Microsoft license or subscription. Installation & support: '}
        <a className="text-electric underline" href="#" onClick={(e) => { e.preventDefault(); window.hub ? window.hub.openExternal('https://support.microsoft.com/office') : window.open('https://support.microsoft.com/office', '_blank', 'noopener'); }}>support.microsoft.com/office</a></p></div></div>;
}
