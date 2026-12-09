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
type Draft=z.infer<typeof contentInput>;type Row={id:string;revision:number;status:string;slug:string;draft:Draft};
const STATUS_LABELS:Record<string,string>={DRAFT:'Draft',PUBLISHED:'Published',ARCHIVED:'Archived'};
export function LiveProjects({actor,notify}:{actor:AccessProfile;notify:(s:string)=>void}){
 const confirmAction=useConfirm();
 const records=useRemote<Row[]>('projects'),[draft,setDraft]=useState<Draft|null>(null),[formError,setFormError]=useState(''),[busy,setBusy]=useState(false);
 function open(row?:Row){setFormError('');setDraft(row?{...row.draft,id:row.id,revision:row.revision}:{slug:'',kind:'PROJECT',revision:0,title:{en:'',bn:''},body:{en:{copy:{},hiddenSections:[],project:{slug:'',name:{en:'',bn:''},category:{en:'',bn:''},location:null,cover:media.home,gallery:[],description:{en:'',bn:''},areas:[],status:'draft',contentKind:'concept'}},bn:{copy:{},hiddenSections:[]}},seo:{en:{title:'',description:''},bn:{title:'',description:''}}});}
 async function performSave(publish:boolean){
  if(!draft)return;
  if(!draft.title.en.trim()){setFormError('Project Title is required.');return;}
  const slugError=validateSlugField(draft.slug,'gulshan-residence-lighting');
  if(slugError){setFormError(slugError);return;}
  setBusy(true);setFormError('');
  try{
   const project=draft.body.en.project!;
   const body={...draft,body:{en:{...draft.body.en,project:{...project,slug:draft.slug,name:draft.title}},bn:{...draft.body.bn,project:{...project,slug:draft.slug,name:draft.title}}}};
   const row=await api<Row>('projects',draft.id?'PUT':'POST',body);
   if(publish)await api(`projects/${row.id}/publish`,'POST',{revision:row.revision});
   setDraft(null);records.reload();notify(publish?'Project published to the website.':'Project draft saved.');
  }catch(e){setFormError(formatAdminError(e));}finally{setBusy(false);}
 }
 function save(publish:boolean){
  if(publish){
   confirmAction({
    title:'Publish project?',
    message:`Are you sure you want to publish "${draft?.title.en||'this project'}"? It will become visible on the public website.`,
    confirmLabel:'Publish',
    onConfirm:()=>performSave(true),
   });
   return;
  }
  void performSave(false);
 }
 return <section className="a-panel a-panel-pad"><h2>Projects &amp; Clients</h2>{records.error&&<p role="alert">{records.error}</p>}<div className="a-register-actions"><Button disabled={!hasAccess(actor,'projects.create')} onClick={()=>open()}>Add project</Button></div>{records.data?.map(row=><article key={row.id}><h3>{row.draft.title.en}</h3><p>{STATUS_LABELS[row.status]||row.status}</p><div className="a-register-actions"><Button secondary disabled={!hasAccess(actor,'projects.update')} onClick={()=>open(row)}>Edit project</Button><Button secondary disabled={!hasAccess(actor,'projects.publish')} onClick={()=>confirmAction({title:'Unpublish project?',message:`Are you sure you want to unpublish "${row.draft.title.en}"? It will be hidden from the public website.`,confirmLabel:'Unpublish',variant:'danger',onConfirm:async()=>{try{await api(`projects/${row.id}/unpublish`,'POST',{revision:row.revision});records.reload();notify('Project unpublished.');}catch(e){notify(formatAdminError(e));}}})}>Unpublish</Button></div></article>)}{!records.loading&&!records.data?.length&&<p className="a-support">No projects added yet.</p>}{draft&&<div className="a-form-grid"><Field wide label="Web Page Link * · lowercase letters, numbers, hyphens"><input name="projectSlug" disabled={!!draft.id} placeholder="e.g. gulshan-residence-lighting" value={draft.slug} onChange={e=>setDraft({...draft,slug:e.target.value})}/></Field>{(['en'] as const).map(locale=><fieldset key={locale}><legend>Project Details</legend><Field label="Project Title *"><input name={`project-title-${locale}`} required placeholder="e.g. Gulshan Residence Smart Lighting" value={draft.title[locale]} onChange={e=>setDraft({...draft,title:{...draft.title,[locale]:e.target.value}})}/></Field><Field label="Description"><textarea name={`project-description-${locale}`} placeholder="Describe the project scope and outcome…" value={draft.body.en.project?.description[locale]||''} onChange={e=>setDraft({...draft,body:{...draft.body,en:{...draft.body.en,project:{...draft.body.en.project!,description:{...draft.body.en.project!.description,[locale]:e.target.value}}}}})}/></Field><Field label="Project Category"><input name={`project-category-${locale}`} placeholder="e.g. Residential Automation" value={draft.body.en.project?.category[locale]||''} onChange={e=>setDraft({...draft,body:{...draft.body,en:{...draft.body.en,project:{...draft.body.en.project!,category:{...draft.body.en.project!.category,[locale]:e.target.value}}}}})}/></Field></fieldset>)}<LiveImageFields images={[draft.body.en.project!.cover,...draft.body.en.project!.gallery]} actor={actor} limit={21} onChange={images=>{if(!images.length)return;setDraft({...draft,body:{...draft.body,en:{...draft.body.en,project:{...draft.body.en.project!,cover:images[0],gallery:images.slice(1)}}}});}}/><p className="a-wide a-support">Keep conceptual designs clearly labeled so visitors can distinguish concepts from completed installations.</p>{formError&&<p role="alert" className="a-wide a-validation">{formError}</p>}<div className="a-wide a-register-actions"><Button disabled={busy} onClick={()=>save(false)}>Save Draft</Button><Button disabled={busy||!hasAccess(actor,'projects.publish')} onClick={()=>save(true)}>Save &amp; Publish</Button><Button secondary onClick={()=>setDraft(null)}>Cancel</Button></div></div>}</section>;
}
