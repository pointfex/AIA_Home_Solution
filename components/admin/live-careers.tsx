"use client";
import {useState} from 'react';
import type {z} from 'zod';
import type {contentInput,jobPublicSchema} from '@/lib/business/validation';
import {hasAccess,type AccessProfile} from '@/lib/business/access';
import {formatAdminError,validateSlugField} from '@/lib/admin/format-error';
import {api,useRemote} from './live-api';
import {useConfirm} from './confirm-dialog';
import {Button,Field} from './ui';
type Job=z.infer<typeof jobPublicSchema>;type Draft=z.infer<typeof contentInput>;type Row={id:string;revision:number;status:string;draft:Draft};
const STATUS_LABELS:Record<string,string>={DRAFT:'Draft',PUBLISHED:'Published',ARCHIVED:'Archived'};
const JOB_LABELS: Record<'title'|'team'|'location'|'description', string> = {
  title: 'Job Title *',
  team: 'Team / Department',
  location: 'Work Location',
  description: 'Job Description',
};
const JOB_PLACEHOLDERS: Record<'title'|'team'|'location'|'description', string> = {
  title: 'e.g. Sales Executive',
  team: 'e.g. Sales & Client Relations',
  location: 'e.g. Dhaka, Bangladesh',
  description: 'Describe the role, day-to-day work, and goals…',
};
const JOB_LIST_LABELS: Record<'responsibilities'|'requirements', string> = {
  responsibilities: 'Responsibilities · one per line',
  requirements: 'Requirements · one per line',
};
export function LiveCareers({actor,notify}:{actor:AccessProfile;notify:(s:string)=>void}){
 const confirmAction=useConfirm();
 const [page,setPage]=useState(1),[selected,setSelected]=useState<Row|null>(null),[job,setJob]=useState<Job|null>(null),[formError,setFormError]=useState(''),[busy,setBusy]=useState(false),records=useRemote<Row[]>(`content?kind=CAREER&page=${page}`);
 function open(row?:Row){setFormError('');setSelected(row||null);setJob(row?.draft.body.en.job||{slug:'',title:{en:'',bn:''},team:{en:'',bn:''},location:{en:'',bn:''},description:{en:'',bn:''},responsibilities:[],requirements:[],status:'draft',applicationsOpen:true});}
 async function save(){
  if(!job||busy)return;
  if(!job.title.en.trim()){setFormError('Job Title is required.');return;}
  const slugError=validateSlugField(job.slug,'sales-executive');
  if(slugError){setFormError(slugError);return;}
  setBusy(true);setFormError('');
  try{
   const draft:Draft={...(selected?{id:selected.id}:{}),revision:selected?.revision||0,slug:job.slug.trim(),kind:'CAREER',title:job.title,body:{en:{copy:{},hiddenSections:[],job:{...job,slug:job.slug.trim()}},bn:{copy:{},hiddenSections:[],job:{...job,slug:job.slug.trim()}}},seo:{en:{title:job.title.en,description:job.description.en.slice(0,320)},bn:{title:job.title.bn,description:job.description.bn.slice(0,320)}}};
   await api('content',selected?'PUT':'POST',draft);
   setJob(null);records.reload();notify('Job posting draft saved. Publish it when ready.');
  }catch(e){setFormError(formatAdminError(e));}finally{setBusy(false);}
 }
 function confirmPublish(row:Row){
  const isPublished=row.status==='PUBLISHED';
  confirmAction({
   title:isPublished?'Unpublish job posting?':'Publish job posting?',
   message:isPublished?`Are you sure you want to unpublish "${row.draft.title.en}"? It will be hidden from the Careers page.`:`Are you sure you want to publish "${row.draft.title.en}"? It will appear live on the Careers page.`,
   confirmLabel:isPublished?'Unpublish':'Publish',
   variant:isPublished?'danger':'primary',
   onConfirm:async()=>{
    setBusy(true);
    try{await api(`content/${row.id}/${isPublished?'unpublish':'publish'}`,'POST',{revision:row.revision});records.reload();notify(isPublished?'Job posting unpublished.':'Job posting published.');}
    catch(e){notify(formatAdminError(e));}finally{setBusy(false);}
   },
  });
 }
 return <section className="a-panel a-panel-pad"><h2>Job Postings</h2><p className="a-support">Published job postings appear on the Careers page with an Apply button. Candidates fill in a form and upload a PDF CV (max 2 MB); you review them under Job Applications.</p><div className="a-register-actions"><Button disabled={!hasAccess(actor,'content.create')} onClick={()=>open()}>New job posting</Button></div>{records.error&&<p role="alert">{records.error}</p>}{records.data?.map(row=><article key={row.id}><h3>{row.draft.title.en}</h3><p>{STATUS_LABELS[row.status]||row.status}</p><div className="a-register-actions"><Button secondary disabled={!hasAccess(actor,'content.update')} onClick={()=>open(row)}>Edit</Button><Button secondary disabled={busy||!hasAccess(actor,'content.publish')} onClick={()=>confirmPublish(row)}>{row.status==='PUBLISHED'?'Unpublish':'Publish'}</Button></div></article>)}{!records.loading&&!records.data?.length&&<p className="a-support">No job postings yet.</p>}<div className="a-register-actions"><Button secondary disabled={page===1} onClick={()=>setPage(page-1)}>Previous</Button><Button secondary disabled={records.data?.length!==20} onClick={()=>setPage(page+1)}>Next</Button></div>{job&&<form noValidate onSubmit={e=>{e.preventDefault();void save();}}><Field label="Web Page Link * · lowercase letters, numbers, hyphens"><input name="jobSlug" required disabled={!!selected} placeholder="e.g. sales-executive" value={job.slug} onChange={e=>setJob({...job,slug:e.target.value})}/></Field>{(['en'] as const).map(locale=><fieldset key={locale}><legend>Job Details</legend>{(['title','team','location','description'] as const).map(key=><Field key={key} label={JOB_LABELS[key]}><textarea name={`job-${locale}-${key}`} required={key==='title'&&locale==='en'} placeholder={JOB_PLACEHOLDERS[key]} value={job[key][locale]} onChange={e=>setJob({...job,[key]:{...job[key],[locale]:e.target.value}})}/></Field>)}{(['responsibilities','requirements'] as const).map(key=><Field key={key} label={JOB_LIST_LABELS[key]}><textarea name={`job-${locale}-${key}`} placeholder="Enter one item per line…" value={job[key].map(row=>row[locale]).join('\n')} onChange={e=>{const lines=e.target.value.split('\n');setJob({...job,[key]:Array.from({length:Math.max(lines.length,job[key].length)},(_,i)=>({...job[key][i]||{en:'',bn:''},[locale]:lines[i]||''}))});}}/></Field>)}</fieldset>)}<label><input name="jobApplicationsOpen" type="checkbox" checked={job.applicationsOpen} onChange={e=>setJob({...job,applicationsOpen:e.target.checked})}/>Show the “Apply now” button and application form on the Careers page <span className="a-support">(applicants must upload a PDF CV, max 2 MB)</span></label>{formError&&<p role="alert" className="a-validation">{formError}</p>}<div className="a-register-actions"><button className="a-button" disabled={busy||!hasAccess(actor,`content.${selected?'update':'create'}`)}>{busy?'Saving…':'Save Job Draft'}</button><Button secondary onClick={()=>setJob(null)}>Cancel</Button></div></form>}</section>;
}
