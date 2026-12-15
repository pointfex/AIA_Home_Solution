"use client";
import {useRouter} from 'next/navigation';
import {useId,useState,type FormEvent} from 'react';
import type {z} from 'zod';
import type {contentInput,jobPublicSchema} from '@/lib/business/validation';
import {hasAccess,type AccessProfile} from '@/lib/business/access';
import {formatCareerDate,jobApplicationWindow} from '@/lib/careers-schedule';
import {AdminApiError,formatAdminError} from '@/lib/admin/format-error';
import {Icon} from '@/components/ui/icon';
import {api,useRemote} from './live-api';
import {useConfirm} from './confirm-dialog';
import {Button,Empty,Field,useDialogFocus} from './ui';

type Job=z.infer<typeof jobPublicSchema>;
type Draft=z.infer<typeof contentInput>;
type Row={id:string;revision:number;status:string;createdAt?:string;updatedAt?:string;draft:Draft};
type StoredRow=Omit<Row,'draft'>&{slug:string;draft:Draft|null;translations:{locale:string;title:string;body:Draft['body']['en'];seo:Draft['seo']['en']}[]};
type StatusFilter='all'|'published'|'draft';

function slugify(value:string){
 return value.toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,90);
}

const JOB_LABELS:Record<'title'|'team'|'location'|'description',string>={
 title:'Job Title *',
 team:'Department / Type',
 location:'Work Location',
 description:'Job Description',
};
const JOB_PLACEHOLDERS:Record<'title'|'team'|'location'|'description',string>={
 title:'e.g. Sales Executive',
 team:'e.g. Sales & Client Relations · Full-time',
 location:'e.g. Dhaka, Bangladesh',
 description:'Describe the role, day-to-day responsibilities, and goals…',
};

export function LiveCareers({actor,notify}:{actor:AccessProfile;notify:(s:string)=>void}){
 const router=useRouter();
 const confirmAction=useConfirm();
 const [query,setQuery]=useState('');
 const [statusFilter,setStatusFilter]=useState<StatusFilter>('all');
 const [selected,setSelected]=useState<Row|null>(null);
 const [job,setJob]=useState<Job|null>(null);
 const [formError,setFormError]=useState('');
 const [busy,setBusy]=useState(false);
 const [busyRowId,setBusyRowId]=useState<string|null>(null);

 const modalTitleId=useId();
 const dialog=useDialogFocus(Boolean(job));
 const records=useRemote<StoredRow[]>('content?kind=CAREER');

 const list:Row[]=(records.data??[]).filter(row=>row.status!=='ARCHIVED').map(row=>{
  if(row.draft)return {...row,draft:row.draft};
  const english=row.translations.find(translation=>translation.locale==='en');
  return {...row,draft:{
   slug:row.slug,kind:'CAREER',revision:row.revision,
   title:{en:english?.title||row.slug,bn:''},
   body:{en:english?.body||{copy:{},hiddenSections:[]},bn:{copy:{},hiddenSections:[]}},
   seo:{en:english?.seo||{title:'',description:''},bn:{title:'',description:''}},
  }};
 });
 const publishedCount=list.filter(row=>row.status==='PUBLISHED').length;
 const openCount=list.filter(row=>{
  const item=row.draft.body.en.job;
  return row.status==='PUBLISHED'&&item&&jobApplicationWindow(item).isOpen;
 }).length;

 const q=query.trim().toLowerCase();
 const visibleList=list.filter(row=>{
  if(statusFilter==='published'&&row.status!=='PUBLISHED')return false;
  if(statusFilter==='draft'&&row.status==='PUBLISHED')return false;
  if(q){
   const item=row.draft.body.en.job;
   const hay=`${row.draft.title.en} ${item?.team.en||''} ${item?.location.en||''} ${item?.description.en||''}`.toLowerCase();
   if(!hay.includes(q))return false;
  }
  return true;
 });

 const isFiltering=Boolean(q)||statusFilter!=='all';

 function resetFilters(){
  setQuery('');
  setStatusFilter('all');
 }

 function open(row?:Row){
  setFormError('');
  setSelected(row||null);
  setJob(row?.draft.body.en.job||{
   slug:'',
   title:{en:'',bn:''},
   team:{en:'',bn:''},
   location:{en:'',bn:''},
   description:{en:'',bn:''},
   responsibilities:[],
   requirements:[],
   status:'draft',
   applicationsOpen:true,
   startDate:undefined,
   closingDate:undefined,
  });
 }

 function nextJobSlug(title:string){
  const base=slugify(title)||'opportunity';
  if(!list.some(r=>r.draft.body.en.job?.slug===base))return base;
  return `${base.slice(0,80)}-${crypto.randomUUID().slice(0,6)}`;
 }

 async function performSave(publish:boolean){
  if(!job||busy)return;
  if(!job.title.en.trim()){setFormError('Job Title is required.');return;}
  if(job.startDate&&job.closingDate&&job.closingDate<job.startDate){
   setFormError('Ending date cannot be earlier than start date.');
   return;
  }
  setBusy(true);
  setFormError('');
  try{
   const trimmedTitle=job.title.en.trim();
   const resolvedSlug=selected?job.slug:nextJobSlug(trimmedTitle);
   const cleanJob:Job={
    slug:resolvedSlug,
    title:{en:trimmedTitle,bn:''},
    team:{en:job.team.en.trim(),bn:''},
    location:{en:job.location.en.trim(),bn:''},
    description:{en:job.description.en.trim(),bn:''},
    responsibilities:job.responsibilities.map(r=>({en:r.en.trim(),bn:''})).filter(r=>r.en),
    requirements:job.requirements.map(r=>({en:r.en.trim(),bn:''})).filter(r=>r.en),
    status:job.status,
    applicationsOpen:job.applicationsOpen,
    ...(job.startDate?{startDate:job.startDate}:{}),
    ...(job.closingDate?{closingDate:job.closingDate}:{}),
   };
   const draft:Draft={
    ...(selected?{id:selected.id}:{}),
    revision:selected?.revision||0,
    slug:resolvedSlug,
    kind:'CAREER',
    title:cleanJob.title,
    body:{en:{copy:{},hiddenSections:[],job:cleanJob},bn:{copy:{},hiddenSections:[],job:cleanJob}},
    seo:{en:{title:trimmedTitle,description:cleanJob.description.en.slice(0,320)},bn:{title:'',description:''}},
   };
   const saved=await api<Row>('content',selected?'PUT':'POST',draft);
   if(publish){
    await api(`content/${saved.id}/publish`,'POST',{revision:saved.revision});
   }
   setJob(null);
   setSelected(null);
   records.reload();
   router.refresh();
   notify(publish?'Job opportunity published to /careers.':selected?'Job opportunity updated.':'Job opportunity draft saved.');
  }catch(e){
   const msg=formatAdminError(e);
   if(e instanceof AdminApiError&&(e.status===409||e.code==='STALE_REVISION'||e.code==='CONTENT_NOT_FOUND')){
    records.reload();
    router.refresh();
   }
   setFormError(msg);
   notify(msg);
  }finally{
   setBusy(false);
  }
 }

 function handleSave(publish:boolean){
  if(!job||busy)return;
  if(!job.title.en.trim()){setFormError('Job Title is required.');return;}
  if(job.startDate&&job.closingDate&&job.closingDate<job.startDate){
   setFormError('Ending date cannot be earlier than start date.');
   return;
  }
  if(publish){
   confirmAction({
    title:'Publish job opportunity?',
    message:`Publish "${job.title.en.trim()}" to the public /careers page?`,
    confirmLabel:'Publish',
    onConfirm:()=>performSave(true),
   });
   return;
  }
  void performSave(false);
 }

 function confirmPublish(row:Row){
  const isPublished=row.status==='PUBLISHED';
  confirmAction({
   title:isPublished?'Unpublish job opportunity?':'Publish job opportunity?',
   message:isPublished
    ?`Unpublish "${row.draft.title.en}"? It will be hidden from /careers.`
    :`Publish "${row.draft.title.en}" to /careers?`,
   confirmLabel:isPublished?'Unpublish':'Publish',
   variant:isPublished?'danger':'primary',
   onConfirm:async()=>{
    setBusyRowId(row.id);
    try{
     await api(`content/${row.id}/${isPublished?'unpublish':'publish'}`,'POST',{revision:row.revision});
     records.reload();
     router.refresh();
     notify(isPublished?'Job opportunity unpublished.':'Job opportunity published.');
    }catch(e){
     if(e instanceof AdminApiError&&(e.status===409||e.code==='STALE_REVISION'||e.code==='CONTENT_NOT_FOUND')){
      records.reload();
      router.refresh();
     }
     notify(formatAdminError(e));
    }finally{
     setBusyRowId(null);
    }
   },
  });
 }

 function confirmDelete(row:Row){
  confirmAction({
   title:'Delete job opportunity?',
   message:`Delete "${row.draft.title.en}"? It will be removed from Job Postings and hidden from /careers.`,
   confirmLabel:'Delete',
   variant:'danger',
   onConfirm:async()=>{
    setBusyRowId(row.id);
    try{
     await api(`content/${row.id}/archive`,'POST',{revision:row.revision});
     records.reload();
     router.refresh();
     notify('Job opportunity deleted.');
    }catch(e){
     if(e instanceof AdminApiError&&(e.status===409||e.code==='STALE_REVISION'||e.code==='CONTENT_NOT_FOUND')){
      records.reload();
      router.refresh();
     }
     notify(formatAdminError(e));
    }finally{
     setBusyRowId(null);
    }
   },
  });
 }

 function confirmToggleApplications(row:Row){
  const item=row.draft.body.en.job;
  if(!item)return;
  const nextOpen=!item.applicationsOpen;
  confirmAction({
   title:nextOpen?'Open applications?':'Close applications?',
   message:nextOpen
    ?`Reopen online CV applications for "${row.draft.title.en}"?`
    :`Close online CV applications for "${row.draft.title.en}"? Candidates will no longer be able to submit CVs.`,
   confirmLabel:nextOpen?'Open Applications':'Close Applications',
   variant:nextOpen?'primary':'danger',
   onConfirm:async()=>{
    setBusyRowId(row.id);
    try{
     const updatedJob:Job={...item,applicationsOpen:nextOpen};
     const payload:Draft={
      id:row.id,
      revision:row.revision,
      slug:item.slug,
      kind:'CAREER',
      title:row.draft.title,
      body:{en:{copy:{},hiddenSections:[],job:updatedJob},bn:{copy:{},hiddenSections:[],job:updatedJob}},
      seo:row.draft.seo,
     };
     const saved=await api<Row>('content','PUT',payload);
     if(row.status==='PUBLISHED'){
      await api(`content/${saved.id}/publish`,'POST',{revision:saved.revision});
     }
     records.reload();
     router.refresh();
     notify(nextOpen?'Applications opened for this opportunity.':'Applications closed for this opportunity.');
    }catch(e){
     if(e instanceof AdminApiError&&(e.status===409||e.code==='STALE_REVISION'||e.code==='CONTENT_NOT_FOUND')){
      records.reload();
      router.refresh();
     }
     notify(formatAdminError(e));
    }finally{
     setBusyRowId(null);
    }
   },
  });
 }

 const canCreate=hasAccess(actor,'content.create');
 const canUpdate=hasAccess(actor,'content.update');
 const canPublish=hasAccess(actor,'content.publish');
 const canArchive=hasAccess(actor,'content.archive');

 return (
  <>
   <section className="a-panel a-works-panel">
    <header className="a-panel-header a-reviews-header">
     <div>
      <h2>Job Postings</h2>
      <p className="a-support">
       Published opportunities appear on /careers. Enable online applications to receive candidate PDF CVs.
      </p>
     </div>
     {canCreate&&(
      <Button disabled={busy||Boolean(busyRowId)} onClick={()=>open()}>
       <Icon name="plus"/>
       New opportunity
      </Button>
     )}
    </header>

    {list.length>0&&(
     <div className="a-reviews-summary" aria-label="Job postings summary">
      <div className="a-reviews-stat">
       <span>Total opportunities</span>
       <strong>{list.length}</strong>
      </div>
      <div className="a-reviews-stat">
       <span>Published</span>
       <strong>{publishedCount}</strong>
      </div>
      <div className="a-reviews-stat">
       <span>Accepting CVs</span>
       <strong>{openCount}</strong>
      </div>
      <div className="a-reviews-stat">
       <span>Drafts</span>
       <strong>{list.length-publishedCount}</strong>
      </div>
     </div>
    )}

    {list.length>0&&(
     <div className="a-reviews-toolbar" aria-label="Filter job postings">
      <label className="a-search-field">
       <span className="a-sr">Search opportunities</span>
       <input
        name="careerSearch"
        placeholder="Search by job title, department, or location…"
        value={query}
        onChange={e=>setQuery(e.target.value)}
       />
      </label>

      <div className="a-reviews-toolbar-right">
       {isFiltering&&(
        <span className="a-reviews-result-count" role="status" aria-live="polite">
         Showing {visibleList.length} of {list.length}
        </span>
       )}
       <label className="a-reviews-status-filter">
        <span className="a-sr">Filter by status</span>
        <select
         name="careerStatusFilter"
         value={statusFilter}
         onChange={e=>setStatusFilter(e.target.value as StatusFilter)}
        >
         <option value="all">All statuses</option>
         <option value="published">Published</option>
         <option value="draft">Drafts</option>
        </select>
       </label>
      </div>
     </div>
    )}

    <div className="a-panel-body a-reviews-body">
     {records.error&&(
      <div role="alert" className="a-reviews-alert">
       <p>{records.error}</p>
       <Button secondary onClick={records.reload}>Try again</Button>
      </div>
     )}

     {records.loading&&!records.data&&(
      <p role="status" className="a-support">Loading job opportunities…</p>
     )}

     {!records.loading&&!records.error&&list.length===0&&(
      <Empty
       icon="users"
       title="No job opportunities yet"
       action={canCreate?<Button onClick={()=>open()}><Icon name="plus"/>New opportunity</Button>:undefined}
      >
       Create an opportunity to publish open roles on /careers and collect candidate PDF CVs.
      </Empty>
     )}

     {!records.loading&&!records.error&&list.length>0&&visibleList.length===0&&(
      <Empty
       icon="search"
       title="No matching opportunities"
       action={<Button secondary onClick={resetFilters}>Show all opportunities</Button>}
      >
       No job opportunities match the current search or filter.
      </Empty>
     )}

     {visibleList.length>0&&(
      <div className="a-works-list">
       {visibleList.map(row=>{
        const item=row.draft.body.en.job;
        const isPublished=row.status==='PUBLISHED';
        const rowBusy=busyRowId===row.id;
        const win=item?jobApplicationWindow(item):{isOpen:false,statusLabel:'Closed'};
        const dateParts=[
         item?.startDate?`Starts ${formatCareerDate(item.startDate)}`:'',
         item?.closingDate?`Ends ${formatCareerDate(item.closingDate)}`:'',
        ].filter(Boolean).join(' · ');
        const meta=[item?.team.en,item?.location.en,dateParts].filter(Boolean).join(' · ');

        return (
         <article key={row.id} className={`a-work-card is-compact ${isPublished?'is-published':'is-draft'}`}>
          <div className="a-work-card-media">
           <span className="a-work-thumb-fallback is-brass" aria-hidden="true">
            <Icon name="users"/>
           </span>
          </div>

          <div className="a-work-card-main">
           <div className="a-work-card-head">
            <div>
             <div className="a-work-badges">
              <span className={`a-status-label ${isPublished?'status-good':'status-muted'}`}>
               {isPublished?'Published':'Draft'}
              </span>
              <span className={`a-status-label ${win.isOpen?'status-brass':item?.applicationsOpen?'status-warn':'status-muted'}`}>
               {win.statusLabel}
              </span>
             </div>
             <h3>{row.draft.title.en}</h3>
             {meta&&<p className="a-work-meta">{meta}</p>}
            </div>
            <div className="a-register-actions a-work-actions">
             <Button secondary disabled={rowBusy||!canUpdate} onClick={()=>open(row)}>
              Edit
             </Button>
             <Button secondary={isPublished} disabled={rowBusy||!canPublish} onClick={()=>confirmPublish(row)}>
              {isPublished?'Unpublish':'Publish'}
             </Button>
             <Button secondary disabled={rowBusy||!canUpdate||(isPublished&&!canPublish)} onClick={()=>confirmToggleApplications(row)}>
              {item?.applicationsOpen?'Close Applications':'Open Applications'}
             </Button>
             <Button secondary danger disabled={rowBusy||!canArchive} onClick={()=>confirmDelete(row)}>
              Delete
             </Button>
            </div>
           </div>
           {item?.description.en&&<p className="a-work-desc">{item.description.en}</p>}
          </div>
         </article>
        );
       })}
      </div>
     )}
    </div>
   </section>

   {job&&(
    <div
     className="a-modal-backdrop"
     onClick={event=>{
      if(event.target===event.currentTarget&&!busy)setJob(null);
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
        setJob(null);
       }
      }}
     >
      <header>
       <h2 id={modalTitleId}>{selected?'Edit opportunity':'New opportunity'}</h2>
       <button
        type="button"
        className="a-button a-button-secondary a-review-modal-close"
        aria-label="Close dialog"
        disabled={busy}
        onClick={()=>setJob(null)}
       >
        <Icon name="close"/>
       </button>
      </header>

      <form
       noValidate
       onSubmit={(event:FormEvent)=>{
        event.preventDefault();
        handleSave(false);
       }}
      >
       <div className="a-form-grid a-review-form-grid">
        <Field label={JOB_LABELS.title} wide>
         <input
          name="job-en-title"
          required
          placeholder={JOB_PLACEHOLDERS.title}
          value={job.title.en}
          onChange={e=>setJob({...job,title:{...job.title,en:e.target.value}})}
         />
        </Field>
        <Field label={JOB_LABELS.team}>
         <input
          name="job-en-team"
          placeholder={JOB_PLACEHOLDERS.team}
          value={job.team.en}
          onChange={e=>setJob({...job,team:{...job.team,en:e.target.value}})}
         />
        </Field>
        <Field label={JOB_LABELS.location}>
         <input
          name="job-en-location"
          placeholder={JOB_PLACEHOLDERS.location}
          value={job.location.en}
          onChange={e=>setJob({...job,location:{...job.location,en:e.target.value}})}
         />
        </Field>
        <Field label="Start date (optional)">
         <input
          name="jobStartDate"
          type="date"
          value={job.startDate||''}
          onChange={e=>setJob({...job,startDate:e.target.value||undefined})}
         />
        </Field>
        <Field label="Ending / closing date (optional)">
         <input
          name="jobClosingDate"
          type="date"
          value={job.closingDate||''}
          onChange={e=>setJob({...job,closingDate:e.target.value||undefined})}
         />
        </Field>
        <Field label={JOB_LABELS.description} wide>
         <textarea
          name="job-en-description"
          rows={3}
          placeholder={JOB_PLACEHOLDERS.description}
          value={job.description.en}
          onChange={e=>setJob({...job,description:{...job.description,en:e.target.value}})}
         />
        </Field>
        <Field label="Responsibilities · one per line">
         <textarea
          name="job-en-responsibilities"
          rows={3}
          placeholder="Enter one item per line…"
          value={job.responsibilities.map(row=>row.en).join('\n')}
          onChange={e=>{
           const lines=e.target.value.split('\n');
           setJob({...job,responsibilities:lines.map(line=>({en:line,bn:''}))});
          }}
         />
        </Field>
        <Field label="Requirements · one per line">
         <textarea
          name="job-en-requirements"
          rows={3}
          placeholder="Enter one item per line…"
          value={job.requirements.map(row=>row.en).join('\n')}
          onChange={e=>{
           const lines=e.target.value.split('\n');
           setJob({...job,requirements:lines.map(line=>({en:line,bn:''}))});
          }}
         />
        </Field>
        <div className="a-wide a-review-consent-box">
         <label className="a-review-consent-label">
          <input
           name="jobApplicationsOpen"
           type="checkbox"
           checked={job.applicationsOpen}
           onChange={e=>setJob({...job,applicationsOpen:e.target.checked})}
          />
          <span>
           <strong>Accept online applications when published</strong>
           <small>Shows an Apply form on /careers so candidates can submit their contact details and PDF CV.</small>
          </span>
         </label>
        </div>
       </div>

       {formError&&<p role="alert" className="a-validation a-review-modal-error">{formError}</p>}

       <footer className="a-modal-footer a-review-modal-footer">
        <Button secondary disabled={busy} onClick={()=>setJob(null)}>Cancel</Button>
        <button
         type="submit"
         className="a-button a-button-secondary"
         disabled={busy||!hasAccess(actor,`content.${selected?'update':'create'}`)}
        >
         {busy?'Saving…':'Save Draft'}
        </button>
        {canPublish&&(
         <button
          type="button"
          className="a-button"
          disabled={busy}
          onClick={()=>handleSave(true)}
         >
          {busy?'Publishing…':'Save & Publish'}
         </button>
        )}
       </footer>
      </form>
     </section>
    </div>
   )}
  </>
 );
}
