"use client";
import {useState} from 'react';
import {hasAccess,type AccessProfile} from '@/lib/business/access';
import {formatAdminError} from '@/lib/admin/format-error';
import {api,useRemote} from './live-api';
import {useConfirm} from './confirm-dialog';
import {Button,Field} from './ui';
type Application={resumeAssetId?:string|null;resumeAsset?:{status:string;mimeType:string}|null;id:string;reference:string;revision:number;name:string;email:string;phone:string;experience:string;state:string;archivedAt?:string|null;createdAt:string;jobSnapshot:{title:{en:string;bn:string}}};
type Summary={active:number;archived:number;byState:Record<string,number>};
const STATES=['RECEIVED','REVIEWING','SHORTLISTED','INTERVIEW','HIRED','REJECTED','WITHDRAWN'];
const STATE_LABELS:Record<string,string>={RECEIVED:'Received',REVIEWING:'Reviewing',SHORTLISTED:'Shortlisted',INTERVIEW:'Interview',HIRED:'Hired',REJECTED:'Rejected',WITHDRAWN:'Withdrawn'};
const STATE_TONE:Record<string,string>={RECEIVED:'status-brass',REVIEWING:'status-warn',SHORTLISTED:'status-brass',INTERVIEW:'status-warn',HIRED:'status-good',REJECTED:'status-muted',WITHDRAWN:'status-muted'};
export function LiveApplications({actor,notify}:{actor:AccessProfile;notify:(s:string)=>void}){
 const allowed=hasAccess(actor,'applications.view'),confirmAction=useConfirm();
 const [view,setView]=useState<'active'|'archived'>('active'),[page,setPage]=useState(1),[q,setQ]=useState(''),[state,setState]=useState(''),[selected,setSelected]=useState<Application|null>(null),[next,setNext]=useState(''),[note,setNote]=useState(''),[busy,setBusy]=useState(false),[formError,setFormError]=useState('');
 const rows=useRemote<Application[]>(allowed?`workflows/applications?page=${page}&q=${encodeURIComponent(q)}&state=${state}&view=${view}`:null),summary=useRemote<Summary>(allowed?'workflows/applications/summary':null),history=useRemote<{id:string;action:string;createdAt:string;metadata:{note?:string;to?:string;from?:string}}[]>(selected?`workflows/applications/${selected.id}/history`:null);
 if(!allowed)return null;
 const canUpdate=hasAccess(actor,'applications.update'),canArchive=hasAccess(actor,'applications.archive'),canDelete=hasAccess(actor,'applications.manage'),canExport=hasAccess(actor,'applications.export');
 function refresh(){rows.reload();summary.reload();}
 async function save(){
  if(!selected||busy)return;
  if(!note.trim()){setFormError('Add a short private note explaining this review decision.');return;}
  setBusy(true);setFormError('');
  try{await api('workflows/applications/'+selected.id,'POST',{revision:selected.revision,state:next,note:note.trim()});refresh();setSelected(null);setNote('');notify('Application review saved.');}
  catch(e){setFormError(formatAdminError(e));}finally{setBusy(false);}
 }
 function archive(a:Application,restore:boolean){
  confirmAction({title:restore?'Restore application?':'Archive application?',message:restore?`${a.name} (${a.reference}) will return to the active applications list.`:`${a.name} (${a.reference}) will move to the Archived tab. You can restore it at any time.`,confirmLabel:restore?'Restore':'Archive',variant:'primary',onConfirm:async()=>{
   setBusy(true);try{await api(`workflows/applications/${a.id}/archive`,'POST',{revision:a.revision,...(restore?{restore:true}:{})});if(selected?.id===a.id)setSelected(null);refresh();notify(restore?'Application restored.':'Application archived.');}catch(e){notify(formatAdminError(e));}finally{setBusy(false);}
  }});
 }
 function remove(a:Application){
  confirmAction({title:'Delete application permanently?',message:`This permanently deletes ${a.name} (${a.reference})${a.resumeAssetId?' and the uploaded CV file':''}. This cannot be undone. Archive it instead if you may need it later.`,confirmLabel:'Delete permanently',variant:'danger',onConfirm:async()=>{
   setBusy(true);try{await api(`workflows/applications/${a.id}/delete`,'POST',{revision:a.revision,confirm:true});if(selected?.id===a.id)setSelected(null);refresh();notify('Application deleted.');}catch(e){notify(formatAdminError(e));}finally{setBusy(false);}
  }});
 }
 const cv=(a:Application)=>a.resumeAssetId?(canExport?<a className="a-text-link" href={'/api/media/'+a.resumeAssetId} target="_blank" rel="noopener noreferrer" download>Download CV (PDF)</a>:<span className="a-support">CV attached · export permission required</span>):<span className="a-support">No CV</span>;
 return <section className="a-panel a-panel-pad"><h2>Job Applications</h2><p className="a-support">Candidates who apply from the Careers page appear here with their details and PDF CV. Update the review status, archive handled applications, or delete them permanently.</p>
  <div className="a-tabs" role="group" aria-label="Applications view" style={{marginBottom:12}}>
   <button type="button" aria-pressed={view==='active'} onClick={()=>{setView('active');setPage(1);setSelected(null);}}>Active{summary.data?` (${summary.data.active})`:''}</button>
   <button type="button" aria-pressed={view==='archived'} onClick={()=>{setView('archived');setPage(1);setSelected(null);}}>Archived{summary.data?` (${summary.data.archived})`:''}</button>
  </div>
  {summary.data&&view==='active'&&<p className="a-support">{STATES.filter(s=>summary.data!.byState[s]).map(s=>`${STATE_LABELS[s]}: ${summary.data!.byState[s]}`).join(' · ')||'No applications received yet.'}</p>}
  <div className="a-form-grid"><Field label="Search by name, email, phone or reference"><input name="applicationSearch" value={q} onChange={e=>{setQ(e.target.value);setPage(1);}}/></Field><Field label="Application status"><select name="applicationStateFilter" value={state} onChange={e=>{setState(e.target.value);setPage(1);}}><option value="">All statuses</option>{STATES.map(s=><option key={s} value={s}>{STATE_LABELS[s]}</option>)}</select></Field></div>
  {rows.error&&<p role="alert" className="a-validation">{rows.error}</p>}{rows.loading&&<p role="status" className="a-support">Loading applications…</p>}
  {!!rows.data?.length&&<div className="a-table-wrap" tabIndex={0} role="region" aria-label="Job applications"><table className="a-table a-table-responsive"><thead><tr><th>Applicant</th><th>Contact</th><th>Position</th><th>Status</th><th>CV</th><th>Applied</th><th>Actions</th></tr></thead><tbody>{rows.data.map(a=><tr key={a.id}>
   <td data-label="Applicant"><strong>{a.name}</strong><small>{a.reference}</small></td>
   <td data-label="Contact"><span>{a.email}</span><small>{a.phone}</small></td>
   <td data-label="Position">{a.jobSnapshot.title.en}</td>
   <td data-label="Status"><span className={`a-status-label ${STATE_TONE[a.state]||'status-muted'}`}>{STATE_LABELS[a.state]||a.state}</span></td>
   <td data-label="CV">{cv(a)}</td>
   <td data-label="Applied">{new Date(a.createdAt).toLocaleDateString()}</td>
   <td data-label="Actions"><div className="a-register-actions"><Button secondary onClick={()=>{setSelected(a);setNext(a.state);setNote('');setFormError('');}}>{a.archivedAt?'View':canUpdate?'Review':'View'}</Button>{canArchive&&<Button secondary disabled={busy} onClick={()=>archive(a,!!a.archivedAt)}>{a.archivedAt?'Restore':'Archive'}</Button>}{canDelete&&<Button secondary disabled={busy} onClick={()=>remove(a)}>Delete</Button>}</div></td>
  </tr>)}</tbody></table></div>}
  {!rows.loading&&!rows.data?.length&&!rows.error&&<p className="a-support">{view==='archived'?'No archived applications.':'No applications received.'}</p>}
  <div className="a-register-actions"><Button secondary disabled={page===1||rows.loading} onClick={()=>setPage(page-1)}>Previous</Button><span className="a-activity-meta">Page {page}</span><Button secondary disabled={rows.data?.length!==20||rows.loading} onClick={()=>setPage(page+1)}>Next</Button></div>
  {selected&&<div className="a-panel-pad" role="region" aria-label={`Application ${selected.reference}`}><h3>{selected.name} <small className="a-support">{selected.reference} · {selected.jobSnapshot.title.en}</small></h3><p>{selected.email} · {selected.phone}</p><p style={{whiteSpace:'pre-wrap'}}>{selected.experience}</p><p>{cv(selected)}</p>
   <h4>Review history</h4>{history.error&&<p role="alert">{history.error}</p>}{history.data?.map(h=><p key={h.id} className="a-support">{new Date(h.createdAt).toLocaleString()} · {h.metadata.to||h.action}{h.metadata.note?` · ${h.metadata.note}`:''}</p>)}
   {canUpdate&&!selected.archivedAt&&<><Field label="Review status"><select name="applicationReviewStatus" value={next} onChange={e=>setNext(e.target.value)}>{STATES.map(s=><option key={s} value={s}>{STATE_LABELS[s]}</option>)}</select></Field><Field label="Private review note *"><textarea name="applicationReviewNote" value={note} maxLength={4000} placeholder="Why are you changing the status? Only admins can see this." onChange={e=>{setNote(e.target.value);setFormError('');}}/></Field>{formError&&<p role="alert" className="a-validation">{formError}</p>}</>}
   {selected.archivedAt&&<p className="a-support">This application is archived. Restore it to change its status.</p>}
   <div className="a-register-actions">{canUpdate&&!selected.archivedAt&&<Button disabled={busy} onClick={()=>void save()}>{busy?'Saving…':'Save application review'}</Button>}{canArchive&&<Button secondary disabled={busy} onClick={()=>archive(selected,!!selected.archivedAt)}>{selected.archivedAt?'Restore':'Archive'}</Button>}{canDelete&&<Button secondary disabled={busy} onClick={()=>remove(selected)}>Delete</Button>}<Button secondary onClick={()=>setSelected(null)}>Close application</Button></div></div>}
 </section>;
}
