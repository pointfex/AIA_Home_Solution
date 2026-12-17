"use client";
import {useEffect,useId,useState} from 'react';
import {hasAccess,type AccessProfile} from '@/lib/business/access';
import {AdminApiError,formatAdminError} from '@/lib/admin/format-error';
import {Icon} from '@/components/ui/icon';
import {api,useRemote} from './live-api';
import {Button,Empty,Field,useDialogFocus} from './ui';

type Application={
 resumeAssetId?:string|null;
 resumeAsset?:{status:string;mimeType:string}|null;
 id:string;
 reference:string;
 revision:number;
 name:string;
 email:string;
 phone:string;
 experience:string;
 state:string;
 createdAt:string;
 jobSnapshot:{title:{en:string;bn:string}};
};

const STATES=['RECEIVED','REVIEWING','SHORTLISTED','INTERVIEW','HIRED','REJECTED','WITHDRAWN'] as const;

function stateBadgeClass(state:string){
 if(['SHORTLISTED','INTERVIEW','HIRED'].includes(state))return 'status-good';
 if(['REVIEWING'].includes(state))return 'status-brass';
 if(['REJECTED','WITHDRAWN'].includes(state))return 'status-warn';
 return 'status-muted';
}

export function LiveApplications({actor,notify}:{actor:AccessProfile;notify:(s:string)=>void}){
 const allowed=hasAccess(actor,'applications.view');
 const canExport=hasAccess(actor,'applications.export');
 const canUpdate=hasAccess(actor,'applications.update');

 const [page,setPage]=useState(1);
 const [q,setQ]=useState('');
 const [state,setState]=useState('');
 const [selected,setSelected]=useState<Application|null>(null);
 const [pdfOpen,setPdfOpen]=useState(false);
 const [pdfUrl,setPdfUrl]=useState<string|null>(null);
 const [pdfLoading,setPdfLoading]=useState(false);
 const [pdfError,setPdfError]=useState('');
 const [next,setNext]=useState('');
 const [note,setNote]=useState('');
 const [busy,setBusy]=useState(false);

 const modalTitleId=useId();
 const dialog=useDialogFocus(Boolean(selected));

 const rows=useRemote<Application[]>(
  allowed?`workflows/applications?page=${page}&q=${encodeURIComponent(q)}&state=${state}`:null,
 );
 const history=useRemote<{id:string;action:string;createdAt:string;metadata:{note?:string;to?:string}}[]>(
  selected?`workflows/applications/${selected.id}/history`:null,
 );

 useEffect(()=>{
  if(!selected||!pdfOpen||!selected.resumeAssetId||selected.resumeAsset?.status!=='READY'||!canExport){
   return;
  }
  let active=true;
  let objectUrl:string|null=null;
  const controller=new AbortController();
  fetch(`/api/admin/applications/${selected.id}/cv`,{cache:'no-store',signal:controller.signal})
   .then(async response=>{
    if(!response.ok){
     const payload=await response.json().catch(()=>({})) as {error?:string};
     throw new Error(payload.error||'Unable to load CV PDF.');
    }
    return response.blob();
   })
   .then(blob=>{
    if(!active)return;
    const pdfBlob=blob.type==='application/pdf'?blob:new Blob([blob],{type:'application/pdf'});
    objectUrl=URL.createObjectURL(pdfBlob);
    setPdfUrl(objectUrl);
    setPdfError('');
   })
   .catch(err=>{
    if(active&&!(err instanceof DOMException&&err.name==='AbortError')){
     setPdfUrl(null);
     setPdfError(err instanceof Error?err.message:'Unable to load CV PDF.');
    }
   })
   .finally(()=>{
    if(active)setPdfLoading(false);
   });
  return()=>{
   active=false;
   controller.abort();
   if(objectUrl)URL.revokeObjectURL(objectUrl);
  };
 },[selected,pdfOpen,canExport]);

 if(!allowed)return null;

 function openApplication(app:Application,showPdf=false){
  setSelected(app);
  setNext(app.state);
  setNote('');
  setPdfError('');
  setPdfUrl(null);
  setPdfLoading(Boolean(showPdf&&app.resumeAssetId&&app.resumeAsset?.status==='READY'&&canExport));
  setPdfOpen(showPdf);
 }

 function togglePdf(){
  setPdfOpen(prev=>{
   const nextOpen=!prev;
   if(nextOpen){
    setPdfError('');
    setPdfUrl(null);
    setPdfLoading(Boolean(selected?.resumeAssetId&&selected.resumeAsset?.status==='READY'&&canExport));
   }else{
    setPdfLoading(false);
   }
   return nextOpen;
  });
 }

 function closeApplication(){
  if(busy)return;
  setSelected(null);
  setPdfOpen(false);
  setPdfUrl(null);
  setPdfError('');
 }

 async function save(){
  if(!selected||busy)return;
  setBusy(true);
  try{
   await api('workflows/applications/'+selected.id,'POST',{
    revision:selected.revision,
    state:next,
    note:note.trim(),
   });
   rows.reload();
   closeApplication();
   setNote('');
   notify('Application review saved.');
  }catch(e){
   if(e instanceof AdminApiError&&(e.status===409||e.code==='STALE_REVISION')){
    rows.reload();
   }
   notify(formatAdminError(e));
  }finally{
   setBusy(false);
  }
 }

 return (
  <>
   <section className="a-panel a-works-panel a-applications-panel">
    <header className="a-panel-header a-reviews-header">
     <div>
      <h2>Job Applications</h2>
      <p className="a-support">
       Review candidate submissions, update recruitment stages, and preview uploaded PDF CVs.
      </p>
     </div>
    </header>

    <div className="a-reviews-toolbar a-applications-toolbar" aria-label="Filter applications">
     <label className="a-search-field a-application-search">
      <span className="a-sr">Search applications</span>
      <input
       name="applicationSearch"
       placeholder="Search by applicant name or reference…"
       value={q}
       onChange={e=>{setQ(e.target.value);setPage(1);}}
      />
     </label>
     <div className="a-reviews-toolbar-right">
      <label className="a-reviews-status-filter">
       <span className="a-sr">Application status</span>
       <select
        name="applicationStateFilter"
        value={state}
        onChange={e=>{setState(e.target.value);setPage(1);}}
       >
        <option value="">All statuses</option>
        {STATES.map(s=><option key={s} value={s}>{s}</option>)}
       </select>
      </label>
     </div>
    </div>

    <div className="a-panel-body a-reviews-body">
     {rows.error&&(
      <div role="alert" className="a-reviews-alert">
       <p>{rows.error}</p>
       <Button secondary onClick={rows.reload}>Try again</Button>
      </div>
     )}

     {rows.loading&&!rows.data&&(
      <p role="status" className="a-support">Loading applications…</p>
     )}

     {!rows.loading&&!rows.error&&!rows.data?.length&&(
      <Empty icon="users" title="No applications received">
       Submitted candidate applications from /careers will appear here for review.
      </Empty>
     )}

     {rows.data&&rows.data.length>0&&(
      <div className="a-works-list a-applications-list">
       {rows.data.map(a=>{
        const hasPdf=Boolean(a.resumeAssetId&&a.resumeAsset?.status==='READY');
        const isQuarantined=Boolean(a.resumeAssetId&&a.resumeAsset?.status==='QUARANTINED');
        return (
         <article key={a.id} className="a-application-card">
          <div className="a-application-file" aria-hidden="true"><Icon name="file"/></div>
          <div className="a-application-content">
           <div className="a-application-heading">
            <h3>{a.name}</h3>
            <span className={`a-status-label ${stateBadgeClass(a.state)}`}>{a.state}</span>
           </div>
           <p className="a-application-job">{a.jobSnapshot.title.en}</p>
           <div className="a-application-details">
            <span>{a.email}</span><span>{a.phone}</span>
            <time dateTime={a.createdAt}>{new Date(a.createdAt).toLocaleDateString()}</time>
           </div>
           <div className="a-application-badges">
            <span className="a-status-label status-muted">{a.reference}</span>
            {hasPdf&&<span className="a-status-label status-brass">PDF CV</span>}
            {isQuarantined&&<span className="a-status-label status-warn">PDF Quarantined</span>}
           </div>
          </div>
          <div className="a-register-actions a-application-actions">
             {hasPdf&&canExport&&(
              <>
               <Button secondary onClick={()=>openApplication(a,true)}>
                View CV
               </Button>
               <a
                className="a-button a-button-secondary"
                href={`/api/admin/applications/${a.id}/cv?download=1`}
                download
               >
                Download CV
               </a>
              </>
             )}
             <Button onClick={()=>openApplication(a,false)}>
              Review
             </Button>
          </div>
         </article>
        );
       })}
      </div>
     )}

     <div className="a-register-actions mt-4">
      <Button secondary disabled={page===1||rows.loading} onClick={()=>setPage(page-1)}>Previous</Button>
      <span className="a-activity-meta">Page {page}</span>
      <Button secondary disabled={rows.data?.length!==20||rows.loading} onClick={()=>setPage(page+1)}>Next</Button>
     </div>
    </div>
   </section>

   {selected&&(
    <div
     className="a-modal-backdrop"
     onClick={event=>{
      if(event.target===event.currentTarget&&!busy)closeApplication();
     }}
    >
     <section
      {...dialog}
      className="a-modal a-work-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby={modalTitleId}
      onKeyDown={event=>{
       dialog.onKeyDown(event);
       if(event.key==='Escape'&&!busy){
        event.stopPropagation();
        closeApplication();
       }
      }}
     >
      <header>
       <h2 id={modalTitleId}>{selected.name} · {selected.reference}</h2>
       <button
        type="button"
        className="a-button a-button-secondary a-review-modal-close"
        aria-label="Close dialog"
        disabled={busy}
        onClick={closeApplication}
       >
        <Icon name="close"/>
       </button>
      </header>

      <div className="a-form-grid a-review-form-grid">
       <div className="a-wide">
        <p className="a-work-meta">
         <strong>Role:</strong> {selected.jobSnapshot.title.en} · <strong>Status:</strong> {selected.state}
        </p>
        <p className="a-work-meta">
         <strong>Email:</strong> {selected.email} · <strong>Phone:</strong> {selected.phone} · <strong>Submitted:</strong> {new Date(selected.createdAt).toLocaleString()}
        </p>
        {selected.experience.trim()&&(
         <div className="a-review-quote mt-3">
          <p>{selected.experience}</p>
         </div>
        )}
       </div>

       {selected.resumeAssetId&&(
        <div className="a-wide a-review-consent-box">
         <div className="a-work-card-head">
          <div>
           <strong>Candidate CV (PDF)</strong>
           <p className="a-support">
            {selected.resumeAsset?.status==='QUARANTINED'
             ?'This legacy PDF is marked as quarantined and cannot be opened.'
             :canExport
              ?'Preview the uploaded PDF inline or download it.'
              :'Export permission (applications.export) is required to view this CV.'}
           </p>
          </div>
          {selected.resumeAsset?.status==='READY'&&canExport&&(
           <div className="a-register-actions">
            <Button secondary onClick={togglePdf}>
             {pdfOpen?'Hide PDF':'View PDF'}
            </Button>
            {pdfUrl&&(
             <a
              className="a-button a-button-secondary"
              href={pdfUrl}
              target="_blank"
              rel="noopener noreferrer"
             >
              Open in new tab
             </a>
            )}
            <a
             className="a-button a-button-secondary"
             href={`/api/admin/applications/${selected.id}/cv?download=1`}
             download
            >
             Download PDF
            </a>
           </div>
          )}
         </div>
         {pdfOpen&&pdfLoading&&<p role="status" className="a-support mt-3">Loading CV PDF…</p>}
         {pdfOpen&&pdfError&&<p role="alert" className="a-validation mt-3">{pdfError}</p>}
         {pdfOpen&&pdfUrl&&selected.resumeAsset?.status==='READY'&&canExport&&(
          <iframe
           title={`CV PDF for ${selected.name}`}
           src={pdfUrl}
           className="mt-3 w-full rounded-lg border border-(--a-border)"
           style={{height:'480px',background:'var(--sf-white)'}}
          />
         )}
        </div>
       )}

       <div className="a-wide">
        <h3>Review history</h3>
        {history.error&&<p role="alert">{history.error}</p>}
        {history.data&&history.data.length>0?(
         <ul className="a-record-list a-activity-list">
          {history.data.map(h=>(
           <li key={h.id}>
            <span><strong>{h.metadata.to||h.action}</strong>{h.metadata.note?` — ${h.metadata.note}`:''}</span>
            <span className="a-activity-meta">{new Date(h.createdAt).toLocaleString()}</span>
           </li>
          ))}
         </ul>
        ):<p className="a-support">No review notes recorded yet.</p>}
       </div>

       {canUpdate&&(
        <>
         <Field label="Review status">
          <select
           name="applicationReviewStatus"
           value={next}
           onChange={e=>setNext(e.target.value)}
          >
           {STATES.map(s=><option key={s} value={s}>{s}</option>)}
          </select>
         </Field>
         <Field label="Private review note *" wide>
          <textarea
           name="applicationReviewNote"
           rows={3}
           value={note}
           maxLength={4000}
           placeholder="Add an internal review note before saving status…"
           onChange={e=>setNote(e.target.value)}
          />
         </Field>
        </>
       )}
      </div>

      <footer className="a-modal-footer a-review-modal-footer">
       <Button secondary disabled={busy} onClick={closeApplication}>
        Close
       </Button>
       {canUpdate&&(
        <Button disabled={busy||!note.trim()} onClick={()=>void save()}>
         {busy?'Saving…':'Save application review'}
        </Button>
       )}
      </footer>
     </section>
    </div>
   )}
  </>
 );
}
