"use client";
import {useState} from 'react';
import type {z} from 'zod';
import {contentInput} from '@/lib/business/validation';
import {hasAccess,type AccessProfile} from '@/lib/business/access';
import {formatAdminError,validateSlugField} from '@/lib/admin/format-error';
import {api,useRemote} from './live-api';
import {useConfirm} from './confirm-dialog';
import {Button,Field} from './ui';
import {media} from '@/lib/public-content';
import {LiveImageFields} from './live-image-fields';
import {MediaAttachmentControl} from './media-attachment';
type Draft=z.infer<typeof contentInput>;type Row={id:string;revision:number;status:string;slug:string;draft:Draft};
const STATUS_LABELS:Record<string,string>={DRAFT:'Draft',PUBLISHED:'Published',ARCHIVED:'Archived'};
type ClientDraft={id?:string;revision:number;slug:string;name:string;logo:string};
function cleanLocalizedLines(items?:{en:string;bn:string}[]){
 return (items||[]).map(item=>({en:item.en.trim(),bn:item.bn.trim()})).filter(item=>item.en||item.bn);
}
export function LiveProjects({actor,notify}:{actor:AccessProfile;notify:(s:string)=>void}){
 const confirmAction=useConfirm();
 const records=useRemote<Row[]>('projects'),[draft,setDraft]=useState<Draft|null>(null),[formError,setFormError]=useState(''),[busy,setBusy]=useState(false);
 const pages=useRemote<Row[]>('content?kind=PAGE'),[clientDraft,setClientDraft]=useState<ClientDraft|null>(null),[clientFormError,setClientFormError]=useState('');
 const clients=(pages.data||[]).filter(row=>row.slug.startsWith('partner-'));
 function open(row?:Row){setFormError('');setDraft(row?{...row.draft,id:row.id,revision:row.revision}:{slug:'',kind:'PROJECT',revision:0,title:{en:'',bn:''},body:{en:{copy:{},hiddenSections:[],project:{slug:'',name:{en:'',bn:''},category:{en:'',bn:''},location:{en:'',bn:''},client:{en:'',bn:''},scope:[],deliverables:[],cover:media.home,gallery:[],description:{en:'',bn:''},areas:[],status:'draft',contentKind:'completed-project'}},bn:{copy:{},hiddenSections:[]}},seo:{en:{title:'',description:''},bn:{title:'',description:''}}});}
 function validateProjectDraft(current:Draft):string|null{
  if(!current.title.en.trim())return 'Project Title is required.';
  return validateSlugField(current.slug,'gulshan-residence-lighting');
 }
 async function performSave(publish:boolean){
  if(!draft)return;
  const err=validateProjectDraft(draft);
  if(err){setFormError(err);return;}
  setBusy(true);setFormError('');
  try{
   const project=draft.body.en.project!;
   const normalizedSlug=draft.slug.trim();
   const normalizedProject={...project,slug:normalizedSlug,name:draft.title,scope:cleanLocalizedLines(project.scope),deliverables:cleanLocalizedLines(project.deliverables)};
   const body={...draft,slug:normalizedSlug,body:{en:{...draft.body.en,project:normalizedProject},bn:{...draft.body.bn,project:normalizedProject}}};
   const row=await api<Row>('projects',draft.id?'PUT':'POST',body);
   if(publish)await api(`projects/${row.id}/publish`,'POST',{revision:row.revision});
   setDraft(null);records.reload();notify(publish?'Project published to the website.':'Project draft saved.');
  }catch(e){setFormError(formatAdminError(e));}finally{setBusy(false);}
 }
 function save(publish:boolean){
  if(!draft)return;
  const err=validateProjectDraft(draft);
  if(err){setFormError(err);return;}
  if(publish){
   confirmAction({
    title:'Publish project?',
    message:`Are you sure you want to publish "${draft.title.en||'this project'}"? It will become visible on the public website.`,
    confirmLabel:'Publish',
    onConfirm:()=>performSave(true),
   });
   return;
  }
  void performSave(false);
 }
 function openClient(row?:Row){setClientFormError('');setClientDraft(row?{id:row.id,revision:row.revision,slug:row.slug.replace(/^partner-/,''),name:row.draft.title.en,logo:row.draft.body.en.heroImage||''}:{revision:0,slug:'',name:'',logo:''});}
 function validateClientDraft(current:ClientDraft):string|null{
  if(!current.name.trim())return 'Client Name is required.';
  return validateSlugField(current.slug,'acme-group');
 }
 async function performSaveClient(publish:boolean){
  if(!clientDraft)return;
  const err=validateClientDraft(clientDraft);
  if(err){setClientFormError(err);return;}
  setBusy(true);setClientFormError('');
  try{
   const trimmedSlug=clientDraft.slug.trim();
   const slug=trimmedSlug.startsWith('partner-')?trimmedSlug:`partner-${trimmedSlug}`;
   const trimmedName=clientDraft.name.trim();
   const trimmedLogo=clientDraft.logo.trim();
   const body:Draft={...(clientDraft.id?{id:clientDraft.id}:{}),revision:clientDraft.revision,slug,kind:'PAGE',title:{en:trimmedName,bn:''},body:{en:{copy:{},hiddenSections:[],...(trimmedLogo?{heroImage:trimmedLogo}:{})},bn:{copy:{},hiddenSections:[]}},seo:{en:{title:trimmedName,description:''},bn:{title:'',description:''}}};
   const row=await api<Row>('content',clientDraft.id?'PUT':'POST',body);
   if(publish)await api(`content/${row.id}/publish`,'POST',{revision:row.revision});
   setClientDraft(null);pages.reload();notify(publish?'Client profile published to the website.':'Client draft saved.');
  }catch(e){setClientFormError(formatAdminError(e));}finally{setBusy(false);}
 }
 function saveClient(publish:boolean){
  if(!clientDraft)return;
  const err=validateClientDraft(clientDraft);
  if(err){setClientFormError(err);return;}
  if(publish){
   confirmAction({
    title:'Publish client profile?',
    message:`Are you sure you want to publish "${clientDraft.name.trim()||'this client'}"? It will become visible on the public website.`,
    confirmLabel:'Publish',
    onConfirm:()=>performSaveClient(true),
   });
   return;
  }
  void performSaveClient(false);
 }
 const proj=draft?.body.en.project;
 const updateProj=(patch:Partial<NonNullable<typeof proj>>)=>{if(!draft||!proj)return;setDraft({...draft,body:{...draft.body,en:{...draft.body.en,project:{...proj,...patch}}}});};
 return <>
  <section className="a-panel a-panel-pad"><h2>Projects &amp; Portfolio</h2>{records.error&&<p role="alert">{records.error}</p>}<div className="a-register-actions"><Button disabled={!hasAccess(actor,'projects.create')} onClick={()=>open()}>Add project</Button></div>{records.data?.map(row=><article key={row.id}><h3>{row.draft.title.en}</h3><p>{STATUS_LABELS[row.status]||row.status}</p><div className="a-register-actions"><Button secondary disabled={!hasAccess(actor,'projects.update')} onClick={()=>open(row)}>Edit project</Button><Button secondary disabled={busy||!hasAccess(actor,'projects.publish')} onClick={()=>confirmAction({title:'Unpublish project?',message:`Are you sure you want to unpublish "${row.draft.title.en}"? It will be hidden from the public website.`,confirmLabel:'Unpublish',variant:'danger',onConfirm:async()=>{setBusy(true);try{await api(`projects/${row.id}/unpublish`,'POST',{revision:row.revision});records.reload();notify('Project unpublished.');}catch(e){notify(formatAdminError(e));}finally{setBusy(false);}}})}>Unpublish</Button></div></article>)}{!records.loading&&!records.data?.length&&<p className="a-support">No projects added yet.</p>}{draft&&proj&&<div className="a-form-grid"><Field wide label="Web Page Link * · lowercase letters, numbers, hyphens"><input name="projectSlug" disabled={!!draft.id} placeholder="e.g. gulshan-residence-lighting" value={draft.slug} onChange={e=>setDraft({...draft,slug:e.target.value})}/></Field><Field label="Project Record Type"><select name="projectContentKind" value={proj.contentKind} onChange={e=>updateProj({contentKind:e.target.value as 'concept'|'completed-project'})}><option value="completed-project">Completed project (public portfolio)</option><option value="concept">Design concept</option></select></Field>{(['en'] as const).map(locale=><fieldset key={locale}><legend>Project Details</legend><Field label="Project Title *"><input name={`project-title-${locale}`} required placeholder="e.g. Gulshan Residence Smart Lighting" value={draft.title[locale]} onChange={e=>setDraft({...draft,title:{...draft.title,[locale]:e.target.value}})}/></Field><Field label="Client"><input name={`project-client-${locale}`} placeholder="e.g. Acme Residences Ltd." value={proj.client?.[locale]||''} onChange={e=>updateProj({client:{...(proj.client||{en:'',bn:''}),[locale]:e.target.value}})}/></Field><Field label="Location"><input name={`project-location-${locale}`} placeholder="e.g. Gulshan, Dhaka" value={proj.location?.[locale]||''} onChange={e=>updateProj({location:{...(proj.location||{en:'',bn:''}),[locale]:e.target.value}})}/></Field><Field label="Description"><textarea name={`project-description-${locale}`} placeholder="Describe the project scope and outcome…" value={proj.description[locale]||''} onChange={e=>updateProj({description:{...proj.description,[locale]:e.target.value}})}/></Field><Field label="Project Category"><input name={`project-category-${locale}`} placeholder="e.g. Residential Automation" value={proj.category[locale]||''} onChange={e=>updateProj({category:{...proj.category,[locale]:e.target.value}})}/></Field><Field label="Scope · one item per line"><textarea name={`project-scope-${locale}`} placeholder="e.g. Architectural dimming & scene control" value={(proj.scope||[]).map(s=>s[locale]).join('\n')} onChange={e=>{const lines=e.target.value.split('\n');updateProj({scope:lines.map((line,i)=>({...(proj.scope?.[i]||{en:'',bn:''}),[locale]:line}))});}}/></Field><Field label="Deliverables · one item per line"><textarea name={`project-deliverables-${locale}`} placeholder="e.g. As-built wiring schedule" value={(proj.deliverables||[]).map(s=>s[locale]).join('\n')} onChange={e=>{const lines=e.target.value.split('\n');updateProj({deliverables:lines.map((line,i)=>({...(proj.deliverables?.[i]||{en:'',bn:''}),[locale]:line}))});}}/></Field></fieldset>)}<MediaAttachmentControl key={draft.id??"new-project"} label="Project cover image" src={proj.cover.src} actor={actor} disabled={busy}
    removable={proj.cover.src!==media.home.src} onChange={image=>updateProj({cover:image?{...image,kind:'verified'}:media.home})}/>
    <Field label="Cover image description"><input name="coverImageDescription" maxLength={500} value={proj.cover.alt.en}
      onChange={e=>updateProj({cover:{...proj.cover,alt:{...proj.cover.alt,en:e.target.value}}})}/></Field>
    <LiveImageFields key={draft.id??"new-project-gallery"} images={proj.gallery} actor={actor} limit={20} galleryOnly onChange={gallery=>updateProj({gallery})}/><p className="a-wide a-support">Keep conceptual designs clearly labeled. Only completed-project entries appear in the public portfolio.</p>{formError&&<p role="alert" className="a-wide a-validation">{formError}</p>}<div className="a-wide a-register-actions"><Button disabled={busy} onClick={()=>save(false)}>Save Draft</Button><Button disabled={busy||!hasAccess(actor,'projects.publish')} onClick={()=>save(true)}>Save &amp; Publish</Button><Button secondary onClick={()=>setDraft(null)}>Cancel</Button></div></div>}</section>
  <section className="a-panel a-panel-pad"><h2>Clients &amp; Partners</h2><p className="a-support">Published client profiles appear on the homepage and Our Works Clients section.</p>{pages.error&&<p role="alert">{pages.error}</p>}<div className="a-register-actions"><Button disabled={!hasAccess(actor,'content.create')} onClick={()=>openClient()}>Add client</Button></div>{clients.map(row=>{const isPublished=row.status==='PUBLISHED';return <article key={row.id}><h3>{row.draft.title.en}</h3><p>{STATUS_LABELS[row.status]||row.status} · {row.slug}</p><div className="a-register-actions"><Button secondary disabled={!hasAccess(actor,'content.update')} onClick={()=>openClient(row)}>Edit client</Button><Button secondary disabled={busy||!hasAccess(actor,'content.publish')} onClick={()=>confirmAction({title:isPublished?'Unpublish client profile?':'Publish client profile?',message:isPublished?`Are you sure you want to unpublish "${row.draft.title.en}"? It will be hidden from the public website.`:`Are you sure you want to publish "${row.draft.title.en}"? It will become visible on the public website.`,confirmLabel:isPublished?'Unpublish':'Publish',...(isPublished?{variant:'danger' as const}:{}),onConfirm:async()=>{setBusy(true);try{await api(`content/${row.id}/${isPublished?'unpublish':'publish'}`,'POST',{revision:row.revision});pages.reload();notify(isPublished?'Client profile unpublished.':'Client profile published to the website.');}catch(e){notify(formatAdminError(e));}finally{setBusy(false);}}})}>{isPublished?'Unpublish':'Publish'}</Button></div></article>;})}{!pages.loading&&!clients.length&&<p className="a-support">No client profiles added yet.</p>}{clientDraft&&<div className="a-form-grid"><Field label="Web Page Link * · stored as partner-slug"><input name="clientSlug" disabled={!!clientDraft.id} placeholder="e.g. acme-group" value={clientDraft.slug} onChange={e=>setClientDraft({...clientDraft,slug:e.target.value})}/></Field><Field label="Client Name *"><input name="clientName" required placeholder="e.g. Acme Residences Ltd." value={clientDraft.name} onChange={e=>setClientDraft({...clientDraft,name:e.target.value})}/></Field><MediaAttachmentControl key={clientDraft.id??"new-client"} label="Client logo" src={clientDraft.logo} actor={actor} disabled={busy} onChange={image=>setClientDraft({...clientDraft,logo:image?.src??''})}/>{clientFormError&&<p role="alert" className="a-wide a-validation">{clientFormError}</p>}<div className="a-wide a-register-actions"><Button disabled={busy} onClick={()=>saveClient(false)}>Save Draft</Button><Button disabled={busy||!hasAccess(actor,'content.publish')} onClick={()=>saveClient(true)}>Save &amp; Publish</Button><Button secondary onClick={()=>setClientDraft(null)}>Cancel</Button></div></div>}</section>
 </>;
}
