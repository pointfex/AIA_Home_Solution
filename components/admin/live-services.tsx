"use client";
import {useState,type FormEvent} from 'react';
import type {z} from 'zod';
import type {serviceInput} from '@/lib/business/validation';
import {hasAccess,type AccessProfile} from '@/lib/business/access';
import {formatAdminError,validateSlugField} from '@/lib/admin/format-error';
import {api,useRemote} from './live-api';
import {useConfirm} from './confirm-dialog';
import {LiveImageFields} from './live-image-fields';
import type {CategoryRow} from './live-catalog';
import {Button,Field} from './ui';
type Draft=z.infer<typeof serviceInput>;
type Row={id:string;revision:number;categoryId:string;status:string;draft:Draft['editorial'];products:{productId:string}[]};
const STATUS_LABELS:Record<string,string>={DRAFT:'Draft',PUBLISHED:'Published',ARCHIVED:'Archived'};
export function LiveServices({actor,notify}:{actor:AccessProfile;notify:(s:string)=>void}){
 const confirmAction=useConfirm();
 const [page,setPage]=useState(1),[query,setQuery]=useState(''),[draft,setDraft]=useState<Draft|null>(null),[formError,setFormError]=useState(''),[busy,setBusy]=useState(false);
 const remote=useRemote<Row[]>(`services?page=${page}&q=${encodeURIComponent(query)}`),categories=useRemote<CategoryRow[]>(hasAccess(actor,'categories.view')?'categories':null);
 function open(row?:Row){setFormError('');setDraft({...(row?{id:row.id}:{}),revision:row?.revision||0,categoryId:row?.categoryId||categories.data?.find(c=>c.status!=='ARCHIVED')?.id||'',editorial:row?.draft||{slug:'',name:{en:'',bn:''},description:{en:'',bn:''},scope:[],areas:[],image:{src:'',alt:{en:'',bn:''},kind:'verified'},status:'draft'},relatedProductIds:row?.products.map(p=>p.productId)||[]});}
 async function save(event:FormEvent){
  event.preventDefault();
  if(!draft||busy)return;
  if(!draft.editorial.name.en.trim()){setFormError('Service Name is required.');return;}
  const slugError=validateSlugField(draft.editorial.slug,'smart-lighting-installation');
  if(slugError){setFormError(slugError);return;}
  if(!draft.categoryId){setFormError('Please select a category.');return;}
  setBusy(true);setFormError('');
  try{await api('services',draft.id?'PUT':'POST',draft);setDraft(null);remote.reload();notify('Service draft saved. Publish it when ready for the website.');}
  catch(e){setFormError(formatAdminError(e));}finally{setBusy(false);}
 }
 function confirmPublish(row:Row){
  const isPublished=row.status==='PUBLISHED';
  const name=row.draft?.name.en||'this service';
  confirmAction({
   title:isPublished?'Unpublish service?':'Publish service?',
   message:isPublished?`Are you sure you want to unpublish "${name}"? It will be hidden from the public website.`:`Are you sure you want to publish "${name}"? It will become visible on the public website.`,
   confirmLabel:isPublished?'Unpublish':'Publish',
   variant:isPublished?'danger':'primary',
   onConfirm:async()=>{
    setBusy(true);
    try{await api(`services/${row.id}/${isPublished?'unpublish':'publish'}`,'POST',{revision:row.revision});remote.reload();notify(isPublished?'Service unpublished.':'Service published to the website.');}
    catch(e){notify(formatAdminError(e));}finally{setBusy(false);}
   },
  });
 }
 return <><section className="a-panel"><header className="a-panel-header"><h2>Services</h2><Button disabled={busy||!hasAccess(actor,'services.create')} onClick={()=>open()}>New service</Button></header><div className="a-panel-body"><Field label="Search services"><input name="serviceSearch" placeholder="Search by service name…" value={query} onChange={e=>{setQuery(e.target.value);setPage(1);}}/></Field>{remote.error&&<p role="alert">{remote.error}</p>}{remote.loading&&<p role="status">Loading services…</p>}{remote.data?.map(row=><article key={row.id}><h3>{row.draft?.name.en||row.id}</h3><p>{STATUS_LABELS[row.status]||row.status}</p><div className="a-register-actions"><Button secondary disabled={row.status==='ARCHIVED'||!hasAccess(actor,'services.update')} onClick={()=>open(row)}>Edit</Button><Button secondary disabled={busy||row.status==='ARCHIVED'||!hasAccess(actor,'services.publish')} onClick={()=>confirmPublish(row)}>{row.status==='PUBLISHED'?'Unpublish':'Publish'}</Button>{row.status!=='ARCHIVED'&&hasAccess(actor,'services.archive')&&<Button secondary disabled={busy} onClick={()=>confirmAction({title:'Archive service?',message:`Are you sure you want to archive "${row.draft?.name.en||'this service'}"?`,confirmLabel:'Archive',variant:'danger',onConfirm:async()=>{setBusy(true);try{await api(`services/${row.id}/archive`,'POST',{revision:row.revision});remote.reload();notify('Service archived.');}catch(e){notify(formatAdminError(e));}finally{setBusy(false);}}})}>Archive</Button>}</div></article>)}{!remote.loading&&!remote.data?.length&&<p className="a-support">No services added yet.</p>}<div className="a-register-actions"><Button secondary disabled={page===1} onClick={()=>setPage(page-1)}>Previous</Button><Button secondary disabled={remote.data?.length!==20} onClick={()=>setPage(page+1)}>Next</Button></div></div></section>{draft&&<section className="a-panel a-panel-pad"><h2>{draft.id?'Edit service':'New service'}</h2><form noValidate onSubmit={save}><div className="a-form-grid"><Field label="Web Page Link * · lowercase letters, numbers, hyphens"><input name="serviceSlug" required placeholder="e.g. smart-lighting-installation" value={draft.editorial.slug} onChange={e=>setDraft({...draft,editorial:{...draft.editorial,slug:e.target.value}})}/></Field><Field label="Category *">{categories.data?<select name="serviceCategoryId" required value={draft.categoryId} onChange={e=>setDraft({...draft,categoryId:e.target.value})}><option value="">Select category</option>{categories.data.filter(c=>c.status!=='ARCHIVED').map(c=><option key={c.id} value={c.id}>{c.translations.find(t=>t.locale==='en')?.name||c.slug}</option>)}</select>:<input name="serviceCategoryId" required value={draft.categoryId} onChange={e=>setDraft({...draft,categoryId:e.target.value})}/>}</Field>{(['en'] as const).map(locale=><fieldset key={locale}><legend>Service Details</legend><Field label="Service Name *"><input name={`service-name-${locale}`} required placeholder="e.g. Smart Lighting Installation" value={draft.editorial.name[locale]} onChange={e=>setDraft({...draft,editorial:{...draft.editorial,name:{...draft.editorial.name,[locale]:e.target.value}}})}/></Field><Field label="Description"><textarea name={`service-description-${locale}`} placeholder="Describe what this service includes…" value={draft.editorial.description[locale]} onChange={e=>setDraft({...draft,editorial:{...draft.editorial,description:{...draft.editorial.description,[locale]:e.target.value}}})}/></Field><Field label="Scope of Work · one item per line"><textarea name={`service-scope-${locale}`} placeholder="Site survey&#10;Wiring & installation&#10;Testing & handover" value={draft.editorial.scope.map(s=>s[locale]).join('\n')} onChange={e=>{const lines=e.target.value.split('\n');setDraft({...draft,editorial:{...draft.editorial,scope:Array.from({length:Math.max(lines.length,draft.editorial.scope.length)},(_,i)=>({...draft.editorial.scope[i]||{en:'',bn:''},[locale]:lines[i]||''}))}});}}/></Field></fieldset>)}<LiveImageFields key={draft.id??"new-service"} images={[draft.editorial.image]} limit={1} actor={actor} onChange={images=>setDraft({...draft,editorial:{...draft.editorial,image:images[0]||{src:'',alt:{en:'',bn:''},kind:'verified'}}})}/><Field label="Related Service Areas (optional, comma-separated)"><input name="serviceAreas" placeholder="e.g. smart-lighting, home-automation" value={draft.editorial.areas.join(',')} onChange={e=>setDraft({...draft,editorial:{...draft.editorial,areas:e.target.value?e.target.value.split(',').map(v=>v.trim()):[]}})}/></Field><Field label="Linked Product References (optional, comma-separated)"><input name="serviceRelatedProducts" placeholder="Optional product references" value={draft.relatedProductIds.join(',')} onChange={e=>setDraft({...draft,relatedProductIds:e.target.value?e.target.value.split(',').map(v=>v.trim()):[]})}/></Field></div>{formError&&<p role="alert" className="a-validation">{formError}</p>}<div className="a-register-actions"><button className="a-button" disabled={busy||!hasAccess(actor,`services.${draft.id?'update':'create'}`)}>{busy?'Saving…':'Save Draft'}</button><Button secondary onClick={()=>setDraft(null)}>Cancel</Button></div></form></section>}</>;
}
