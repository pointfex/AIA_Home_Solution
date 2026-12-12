"use client";
import {useState} from 'react';
import {hasAccess,type AccessProfile} from '@/lib/business/access';
import {formatAdminError} from '@/lib/admin/format-error';
import {navigationKeys} from '@/lib/navigation';
import {api,useRemote} from './live-api';
import {useConfirm} from './confirm-dialog';
import {Button,Field} from './ui';
type Nav={key:typeof navigationKeys[number];visible:boolean;label:{en:string;bn:string}};
type Row={id:string;slug:string;revision:number;status:string;draft:{body:{en:{navigation?:Nav[]}}}};
const STATUS_LABELS:Record<string,string>={DRAFT:'Draft',PUBLISHED:'Published',ARCHIVED:'Archived'};
/** Website navigation editor. Customer reviews live in live-reviews.tsx. */
export function LiveEditorial({actor,notify}:{actor:AccessProfile;section?:'navigation';notify:(s:string)=>void}){
 const confirmAction=useConfirm();
 const rows=useRemote<Row[]>('editorial/navigation'),[nav,setNav]=useState<Nav[]|null>(null),[busy,setBusy]=useState(false);
 const current=rows.data?.[0],links=nav||current?.draft.body.en.navigation||navigationKeys.map(key=>({key,visible:true,label:{en:'',bn:''}}));
 async function action(act:'save'|'publish'){
  setBusy(true);
  try{
   await api('editorial/navigation','POST',{action:act,revision:current?.revision||0,...(current?{id:current.id}:{}),...(act==='save'?{navigation:links}:{})});
   rows.reload();setNav(null);notify('Changes saved successfully.');
  }catch(e){notify(formatAdminError(e));}finally{setBusy(false);}
 }
 function move(index:number,delta:number){const next=[...links],to=index+delta;[next[index],next[to]]=[next[to],next[index]];setNav(next);}
 return <section className="a-panel a-panel-pad"><h2>Website Navigation</h2>{rows.error&&<p role="alert">{rows.error}</p>}{rows.loading&&<p role="status">Loading…</p>}<p className="a-support">Order and label approved pages across desktop, mobile, and footer. Home and Contact remain visible.</p>{links.map((link,i)=><fieldset key={link.key}><legend>{link.key}</legend><label><input name={`nav-${link.key}-visible`} type="checkbox" checked={link.visible} disabled={['home','contact'].includes(link.key)||!hasAccess(actor,'content.update')} onChange={e=>setNav(links.map(r=>r.key===link.key?{...r,visible:e.target.checked}:r))}/>Visible</label>{(['en'] as const).map(lang=><Field key={lang} label={`${link.key} display label`}><input name={`nav-${link.key}-label-${lang}`} maxLength={60} value={link.label[lang]} disabled={!hasAccess(actor,'content.update')} onChange={e=>setNav(links.map(r=>r.key===link.key?{...r,label:{...r.label,[lang]:e.target.value}}:r))}/></Field>)}<div className="a-register-actions"><Button secondary disabled={i===0||!hasAccess(actor,'content.update')} onClick={()=>move(i,-1)}>Move up</Button><Button secondary disabled={i===links.length-1||!hasAccess(actor,'content.update')} onClick={()=>move(i,1)}>Move down</Button></div></fieldset>)}<div className="a-register-actions"><Button disabled={busy||rows.loading||!hasAccess(actor,current?'content.update':'content.create')} onClick={()=>void action('save')}>Save Draft</Button>{current&&<Button secondary disabled={busy||!!nav||!hasAccess(actor,'content.publish')} onClick={()=>confirmAction({title:'Publish navigation?',message:'Are you sure you want to publish these navigation changes to the live website?',confirmLabel:'Publish',onConfirm:()=>action('publish')})}>Publish</Button>}</div>{current&&<p className="a-support">{STATUS_LABELS[current.status]||current.status}</p>}</section>;
}
