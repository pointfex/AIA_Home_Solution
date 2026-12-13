"use client";
import {useRouter} from 'next/navigation';
import {useId,useState,type FormEvent} from 'react';
import type {z} from 'zod';
import {contentInput} from '@/lib/business/validation';
import {hasAccess,type AccessProfile} from '@/lib/business/access';
import {formatAdminError} from '@/lib/admin/format-error';
import {Icon} from '@/components/ui/icon';
import Image from '@/components/ui/image';
import {api,useRemote} from './live-api';
import {useConfirm} from './confirm-dialog';
import {Button,Empty,Field,useDialogFocus} from './ui';
import {media} from '@/lib/public-content';
import {LiveImageFields} from './live-image-fields';
import {MediaAttachmentControl} from './media-attachment';

type Draft=z.infer<typeof contentInput>;
type Row={
 id:string;
 revision:number;
 status:string;
 slug:string;
 createdAt?:string;
 updatedAt?:string;
 draft:Draft;
};
type ClientDraft={id?:string;revision:number;slug:string;name:string;description:string;logo:string};
type SortMode='all'|'latest'|'oldest';
type TypeFilter='all'|'project'|'client';
type StatusFilter='all'|'published'|'draft';

type WorkItem=
 |{kind:'project';row:Row;title:string;subtitle:string;meta:string[];image:string;isConcept:boolean}
 |{kind:'client';row:Row;title:string;subtitle:string;meta:string[];image:string;isConcept:false};

function slugify(value:string){
 return value.toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,90);
}

function cleanLocalizedLines(items?:{en:string;bn:string}[]){
 return (items||[]).map(item=>({en:item.en.trim(),bn:item.bn.trim()})).filter(item=>item.en||item.bn);
}

function itemTimestamp(row:Pick<Row,'createdAt'|'updatedAt'>){
 const raw=row.createdAt||row.updatedAt;
 if(!raw)return 0;
 const ms=Date.parse(raw);
 return Number.isFinite(ms)?ms:0;
}

function clientInitials(name:string){
 const parts=name.trim().replace(/[^\p{L}\p{N}\s]+/gu,' ').split(/\s+/).filter(Boolean);
 if(!parts.length)return 'CL';
 if(parts.length===1)return parts[0].slice(0,2).toUpperCase();
 return `${parts[0][0]}${parts[parts.length-1][0]}`.toUpperCase();
}

export function LiveProjects({actor,notify}:{actor:AccessProfile;notify:(s:string)=>void}){
 const router=useRouter();
 const confirmAction=useConfirm();
 const records=useRemote<Row[]>('projects');
 const pages=useRemote<Row[]>('content?kind=PAGE');

 const [draft,setDraft]=useState<Draft|null>(null);
 const [formError,setFormError]=useState('');
 const [clientDraft,setClientDraft]=useState<ClientDraft|null>(null);
 const [clientFormError,setClientFormError]=useState('');
 const [busy,setBusy]=useState(false);
 const [busyRowId,setBusyRowId]=useState<string|null>(null);

 const [sortMode,setSortMode]=useState<SortMode>('all');
 const [typeFilter,setTypeFilter]=useState<TypeFilter>('all');
 const [statusFilter,setStatusFilter]=useState<StatusFilter>('all');

 const projectTitleId=useId();
 const clientTitleId=useId();
 const projectDialog=useDialogFocus(Boolean(draft));
 const clientDialog=useDialogFocus(Boolean(clientDraft));

 const projectsList=(records.data||[]).filter(row=>row.status!=='ARCHIVED');
 const clientsList=(pages.data||[]).filter(row=>row.status!=='ARCHIVED'&&row.slug.startsWith('partner-'));

 const allItems:WorkItem[]=[
  ...projectsList.map((row):WorkItem=>{
   const proj=row.draft.body.en.project;
   const category=proj?.category?.en?.trim()||'';
   const location=proj?.location?.en?.trim()||'';
   const client=proj?.client?.en?.trim()||'';
   const isConcept=proj?.contentKind==='concept';
   return {
    kind:'project',
    row,
    title:row.draft.title.en||proj?.name.en||'Untitled project',
    subtitle:proj?.description?.en?.trim()||'',
    meta:[category,location,client?`Client: ${client}`:''].filter(Boolean),
    image:proj?.cover?.src||'',
    isConcept,
   };
  }),
  ...clientsList.map((row):WorkItem=>({
   kind:'client',
   row,
   title:row.draft.title.en||row.slug,
   subtitle:row.draft.seo?.en?.description?.trim()||'',
   meta:[row.slug.replace(/^partner-/,'')],
   image:row.draft.body.en.heroImage||'',
   isConcept:false,
  })),
 ];

 const publishedProjectsCount=projectsList.filter(r=>r.status==='PUBLISHED').length;
 const publishedClientsCount=clientsList.filter(r=>r.status==='PUBLISHED').length;
 const draftCount=allItems.filter(item=>item.row.status!=='PUBLISHED').length;

 const filteredItems=allItems.filter(item=>{
  if(typeFilter!=='all'&&item.kind!==typeFilter)return false;
  if(statusFilter==='published'&&item.row.status!=='PUBLISHED')return false;
  if(statusFilter==='draft'&&item.row.status==='PUBLISHED')return false;
  return true;
 });

 const visibleItems=sortMode==='all'
  ?filteredItems
  :[...filteredItems].sort((a,b)=>{
   const diff=itemTimestamp(a.row)-itemTimestamp(b.row);
   return sortMode==='latest'?-diff:diff;
  });

 const isFiltering=sortMode!=='all'||typeFilter!=='all'||statusFilter!=='all';

 function resetFilters(){
  setSortMode('all');
  setTypeFilter('all');
  setStatusFilter('all');
 }

 function openProject(row?:Row){
  setFormError('');
  setDraft(row
   ?{...row.draft,id:row.id,revision:row.revision}
   :{
    slug:'',
    kind:'PROJECT',
    revision:0,
    title:{en:'',bn:''},
    body:{
     en:{
      copy:{},
      hiddenSections:[],
      project:{
       slug:'',
       name:{en:'',bn:''},
       category:{en:'',bn:''},
       location:{en:'',bn:''},
       client:{en:'',bn:''},
       scope:[],
       deliverables:[],
       cover:media.home,
       gallery:[],
       description:{en:'',bn:''},
       areas:[],
       status:'draft',
       contentKind:'completed-project',
      },
     },
     bn:{copy:{},hiddenSections:[]},
    },
    seo:{en:{title:'',description:''},bn:{title:'',description:''}},
   });
 }

 function validateProjectDraft(current:Draft):string|null{
  if(!current.title.en.trim())return 'Project Title is required.';
  return null;
 }

 function nextProjectSlug(title:string){
  const base=slugify(title)||'project';
  if(!projectsList.some(p=>p.slug===base))return base;
  return `${base.slice(0,80)}-${crypto.randomUUID().slice(0,6)}`;
 }

 async function performSaveProject(publish:boolean){
  if(!draft)return;
  const err=validateProjectDraft(draft);
  if(err){setFormError(err);return;}
  setBusy(true);
  setFormError('');
  try{
   const project=draft.body.en.project!;
   const normalizedSlug=draft.id?draft.slug:nextProjectSlug(draft.title.en);
   const normalizedProject={
    ...project,
    slug:normalizedSlug,
    name:draft.title,
    scope:cleanLocalizedLines(project.scope),
    deliverables:cleanLocalizedLines(project.deliverables),
   };
   const body={
    ...draft,
    slug:normalizedSlug,
    body:{
     en:{...draft.body.en,project:normalizedProject},
     bn:{...draft.body.bn,project:normalizedProject},
    },
   };
   const row=await api<Row>('projects',draft.id?'PUT':'POST',body);
   if(publish)await api(`projects/${row.id}/publish`,'POST',{revision:row.revision});
   setDraft(null);
   records.reload();
   router.refresh();
   notify(publish?'Project published to the website.':draft.id?'Project changes saved.':'Project draft saved.');
  }catch(e){
   const msg=formatAdminError(e);
   setFormError(msg);
   notify(msg);
  }finally{
   setBusy(false);
  }
 }

 function saveProject(publish:boolean){
  if(!draft)return;
  const err=validateProjectDraft(draft);
  if(err){setFormError(err);return;}
  if(publish){
   confirmAction({
    title:'Publish project?',
    message:`Are you sure you want to publish "${draft.title.en.trim()||'this project'}"? It will become visible on the public website.`,
    confirmLabel:'Publish',
    onConfirm:()=>performSaveProject(true),
   });
   return;
  }
  void performSaveProject(false);
 }

 function openClient(row?:Row){
  setClientFormError('');
  setClientDraft(row
   ?{
    id:row.id,
    revision:row.revision,
    slug:row.slug.replace(/^partner-/,''),
    name:row.draft.title.en,
    description:row.draft.seo?.en?.description||'',
    logo:row.draft.body.en.heroImage||'',
   }
   :{revision:0,slug:'',name:'',description:'',logo:''});
 }

 function validateClientDraft(current:ClientDraft):string|null{
  if(!current.name.trim())return 'Client Name is required.';
  if(current.description.trim().length>320)return 'Client details must be 320 characters or fewer.';
  return null;
 }

 function nextClientSlug(name:string){
  const base=slugify(name)||'client';
  const candidate=`partner-${base}`;
  if(!clientsList.some(c=>c.slug===candidate))return candidate;
  return `partner-${base.slice(0,72)}-${crypto.randomUUID().slice(0,6)}`;
 }

 async function performSaveClient(publish:boolean){
  if(!clientDraft)return;
  const err=validateClientDraft(clientDraft);
  if(err){setClientFormError(err);return;}
  setBusy(true);
  setClientFormError('');
  try{
   const trimmedName=clientDraft.name.trim();
   const trimmedDescription=clientDraft.description.trim();
   const slug=clientDraft.id
    ?(clientDraft.slug.startsWith('partner-')?clientDraft.slug:`partner-${clientDraft.slug}`)
    :nextClientSlug(trimmedName);
   const trimmedLogo=clientDraft.logo.trim();
   const body:Draft={
    ...(clientDraft.id?{id:clientDraft.id}:{}),
    revision:clientDraft.revision,
    slug,
    kind:'PAGE',
    title:{en:trimmedName,bn:''},
    body:{
     en:{copy:{},hiddenSections:[],...(trimmedLogo?{heroImage:trimmedLogo}:{})},
     bn:{copy:{},hiddenSections:[]},
    },
    seo:{en:{title:trimmedName,description:trimmedDescription},bn:{title:'',description:''}},
   };
   const row=await api<Row>('content',clientDraft.id?'PUT':'POST',body);
   if(publish)await api(`content/${row.id}/publish`,'POST',{revision:row.revision});
   setClientDraft(null);
   pages.reload();
   router.refresh();
   notify(publish?'Client profile published to the website.':clientDraft.id?'Client changes saved.':'Client draft saved.');
  }catch(e){
   const msg=formatAdminError(e);
   setClientFormError(msg);
   notify(msg);
  }finally{
   setBusy(false);
  }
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

 async function togglePublish(item:WorkItem){
  const isPublished=item.row.status==='PUBLISHED';
  const endpoint=item.kind==='project'?'projects':'content';
  const label=item.kind==='project'?'project':'client profile';
  confirmAction({
   title:isPublished?`Unpublish ${label}?`:`Publish ${label}?`,
   message:isPublished
    ?`Unpublish "${item.title}"? It will be hidden from the public website.`
    :`Publish "${item.title}"? It will become visible on the public website.`,
   confirmLabel:isPublished?'Unpublish':'Publish',
   ...(isPublished?{variant:'danger' as const}:{}),
   onConfirm:async()=>{
    setBusyRowId(item.row.id);
    try{
     await api(`${endpoint}/${item.row.id}/${isPublished?'unpublish':'publish'}`,'POST',{revision:item.row.revision});
     if(item.kind==='project')records.reload();else pages.reload();
     router.refresh();
     notify(isPublished?`${item.kind==='project'?'Project':'Client profile'} unpublished.`:`${item.kind==='project'?'Project':'Client profile'} published to the website.`);
    }catch(e){
     notify(formatAdminError(e));
    }finally{
     setBusyRowId(null);
    }
   },
  });
 }

 function deleteItem(item:WorkItem){
  const endpoint=item.kind==='project'?'projects':'content';
  const label=item.kind==='project'?'project':'client profile';
  confirmAction({
   title:`Delete ${label}?`,
   message:`Delete "${item.title}"? It will be removed from Projects & Clients and hidden from the public website.`,
   confirmLabel:'Delete',
   variant:'danger',
   onConfirm:async()=>{
    setBusyRowId(item.row.id);
    try{
     await api(`${endpoint}/${item.row.id}/archive`,'POST',{revision:item.row.revision});
     if(item.kind==='project')records.reload();else pages.reload();
     router.refresh();
     notify(`${item.kind==='project'?'Project':'Client profile'} deleted.`);
    }catch(e){
     notify(formatAdminError(e));
    }finally{
     setBusyRowId(null);
    }
   },
  });
 }

 const proj=draft?.body.en.project;
 const updateProj=(patch:Partial<NonNullable<typeof proj>>)=>{
  if(!draft||!proj)return;
  setDraft({...draft,body:{...draft.body,en:{...draft.body.en,project:{...proj,...patch}}}});
 };

 const canCreateProject=hasAccess(actor,'projects.create');
 const canUpdateProject=hasAccess(actor,'projects.update');
 const canPublishProject=hasAccess(actor,'projects.publish');
 const canArchiveProject=hasAccess(actor,'projects.archive');
 const canCreateClient=hasAccess(actor,'content.create');
 const canUpdateClient=hasAccess(actor,'content.update');
 const canPublishClient=hasAccess(actor,'content.publish');
 const canArchiveClient=hasAccess(actor,'content.archive');

 return (
  <>
   <section className="a-panel a-works-panel">
    <header className="a-panel-header a-reviews-header">
     <div>
      <h2>Projects &amp; Clients</h2>
      <p className="a-support">
       Manage completed project showcases for Our Works and published client profiles separately, with inline database-backed media.
      </p>
     </div>
     <div className="a-register-actions">
      {canCreateProject&&(
       <Button disabled={busy||Boolean(busyRowId)} onClick={()=>openProject()}>
        <Icon name="plus"/>
        Add project
       </Button>
      )}
      {canCreateClient&&(
       <Button secondary disabled={busy||Boolean(busyRowId)} onClick={()=>openClient()}>
        <Icon name="plus"/>
        Add client
       </Button>
      )}
     </div>
    </header>

    {allItems.length>0&&(
     <div className="a-reviews-summary" aria-label="Projects and clients summary">
      <div className="a-reviews-stat">
       <span>Total entries</span>
       <strong>{allItems.length}</strong>
      </div>
      <div className="a-reviews-stat">
       <span>Published projects</span>
       <strong>{publishedProjectsCount}</strong>
      </div>
      <div className="a-reviews-stat">
       <span>Published clients</span>
       <strong>{publishedClientsCount}</strong>
      </div>
      <div className="a-reviews-stat">
       <span>Drafts</span>
       <strong>{draftCount}</strong>
      </div>
     </div>
    )}

    {allItems.length>0&&(
     <div className="a-reviews-toolbar" aria-label="Filter and sort projects and clients">
      <div className="a-reviews-sort-group" role="group" aria-label="Sort by date">
       {([
        ['all','All'],
        ['latest','Latest'],
        ['oldest','Oldest'],
       ] as const).map(([mode,label])=>(
        <button
         key={mode}
         type="button"
         className={`a-reviews-sort-btn ${sortMode===mode?'is-active':''}`}
         aria-pressed={sortMode===mode}
         onClick={()=>setSortMode(mode)}
        >
         {label}
        </button>
       ))}
      </div>

      <div className="a-reviews-toolbar-right">
       {isFiltering&&(
        <span className="a-reviews-result-count" role="status" aria-live="polite">
         Showing {visibleItems.length} of {allItems.length}
        </span>
       )}
       <label className="a-reviews-status-filter">
        <span className="a-sr">Filter by type</span>
        <select
         name="worksTypeFilter"
         value={typeFilter}
         onChange={e=>setTypeFilter(e.target.value as TypeFilter)}
        >
         <option value="all">All types</option>
         <option value="project">Projects only</option>
         <option value="client">Clients only</option>
        </select>
       </label>
       <label className="a-reviews-status-filter">
        <span className="a-sr">Filter by status</span>
        <select
         name="worksStatusFilter"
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
     {(records.error||pages.error)&&(
      <div role="alert" className="a-reviews-alert">
       <p>{records.error||pages.error}</p>
       <Button secondary onClick={()=>{records.reload();pages.reload();}}>Try again</Button>
      </div>
     )}

     {(records.loading||pages.loading)&&!records.data&&!pages.data&&(
      <p role="status" className="a-support">Loading projects and clients…</p>
     )}

     {!records.loading&&!pages.loading&&!records.error&&!pages.error&&allItems.length===0&&(
      <Empty
       icon="architecture"
       title="No projects or clients yet"
       action={
        <div className="a-register-actions">
         {canCreateProject&&<Button onClick={()=>openProject()}><Icon name="plus"/>Add project</Button>}
         {canCreateClient&&<Button secondary onClick={()=>openClient()}><Icon name="plus"/>Add client</Button>}
        </div>
       }
      >
       Add completed projects for Our Works and client profiles with logos to showcase on the homepage.
      </Empty>
     )}

     {!records.loading&&!pages.loading&&allItems.length>0&&visibleItems.length===0&&(
      <Empty
       icon="search"
       title="No matching entries"
       action={<Button secondary onClick={resetFilters}>Show all entries</Button>}
      >
       No projects or clients match the selected filters.
      </Empty>
     )}

     {visibleItems.length>0&&(
      <div className="a-works-list">
       {visibleItems.map(item=>{
        const isPublished=item.row.status==='PUBLISHED';
        const rowBusy=busyRowId===item.row.id;
        const canEdit=item.kind==='project'?canUpdateProject:canUpdateClient;
        const canPublish=item.kind==='project'?canPublishProject:canPublishClient;
        const canDelete=item.kind==='project'?canArchiveProject:canArchiveClient;

        return (
         <article key={`${item.kind}-${item.row.id}`} className={`a-work-card ${isPublished?'is-published':'is-draft'}`}>
          <div className="a-work-card-media">
           {item.image?(
            <Image
             src={item.image}
             alt=""
             width={116}
             height={84}
             unoptimized
             className={item.kind==='client'?'a-work-thumb is-logo':'a-work-thumb'}
            />
           ):(
            <span className="a-work-thumb-fallback" aria-hidden="true">
             {item.kind==='client'?clientInitials(item.title):<Icon name="architecture"/>}
            </span>
           )}
          </div>

          <div className="a-work-card-main">
           <div className="a-work-card-head">
            <div>
             <div className="a-work-badges">
              <span className={`a-status-label ${item.kind==='project'?'status-brass':'status-muted'}`}>
               {item.kind==='project'?(item.isConcept?'Concept Project':'Project'):'Client'}
              </span>
              <span className={`a-status-label ${isPublished?'status-good':'status-muted'}`}>
               {isPublished?'Published':'Draft'}
              </span>
             </div>
             <h3>{item.title}</h3>
             {item.meta.length>0&&<p className="a-work-meta">{item.meta.join(' · ')}</p>}
            </div>
            <div className="a-register-actions a-work-actions">
             <Button
              secondary
              disabled={rowBusy||!canEdit}
              onClick={()=>item.kind==='project'?openProject(item.row):openClient(item.row)}
             >
              Edit
             </Button>
             <Button
              secondary={isPublished}
              disabled={rowBusy||!canPublish}
              onClick={()=>void togglePublish(item)}
             >
              {isPublished?'Unpublish':'Publish'}
             </Button>
             <Button
              secondary
              danger
              disabled={rowBusy||!canDelete}
              onClick={()=>deleteItem(item)}
             >
              Delete
             </Button>
            </div>
           </div>
           {item.subtitle&&<p className="a-work-desc">{item.subtitle}</p>}
          </div>
         </article>
        );
       })}
      </div>
     )}
    </div>
   </section>

   {draft&&proj&&(
    <div
     className="a-modal-backdrop"
     onClick={event=>{
      if(event.target===event.currentTarget&&!busy)setDraft(null);
     }}
    >
     <section
      {...projectDialog}
      className="a-modal a-work-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby={projectTitleId}
      onKeyDown={event=>{
       projectDialog.onKeyDown(event);
       if(event.key==='Escape'&&!busy){
        event.stopPropagation();
        setDraft(null);
       }
      }}
     >
      <header>
       <h2 id={projectTitleId}>{draft.id?'Edit project':'Add project'}</h2>
       <button
        type="button"
        className="a-button a-button-secondary a-review-modal-close"
        aria-label="Close dialog"
        disabled={busy}
        onClick={()=>setDraft(null)}
       >
        <Icon name="close"/>
       </button>
      </header>
      <form
       noValidate
       onSubmit={(event:FormEvent)=>{
        event.preventDefault();
        saveProject(false);
       }}
      >
       <div className="a-form-grid a-review-form-grid">
        <Field label="Project Title *" wide>
         <input
          name="project-title-en"
          required
          placeholder="e.g. Gulshan Residence Smart Lighting"
          value={draft.title.en}
          onChange={e=>setDraft({...draft,title:{...draft.title,en:e.target.value}})}
         />
        </Field>
        <Field label="Project Record Type">
         <select
          name="projectContentKind"
          value={proj.contentKind}
          onChange={e=>updateProj({contentKind:e.target.value as 'concept'|'completed-project'})}
         >
          <option value="completed-project">Completed project (Our Works showcase)</option>
          <option value="concept">Design concept</option>
         </select>
        </Field>
        <Field label="Project Category">
         <input
          name="project-category-en"
          placeholder="e.g. Residential Automation"
          value={proj.category.en||''}
          onChange={e=>updateProj({category:{...proj.category,en:e.target.value}})}
         />
        </Field>
        <Field label="Client">
         <input
          name="project-client-en"
          placeholder="e.g. Acme Residences Ltd."
          value={proj.client?.en||''}
          onChange={e=>updateProj({client:{...(proj.client||{en:'',bn:''}),en:e.target.value}})}
         />
        </Field>
        <Field label="Location">
         <input
          name="project-location-en"
          placeholder="e.g. Gulshan, Dhaka"
          value={proj.location?.en||''}
          onChange={e=>updateProj({location:{...(proj.location||{en:'',bn:''}),en:e.target.value}})}
         />
        </Field>
        <Field label="Description" wide>
         <textarea
          name="project-description-en"
          rows={3}
          placeholder="Describe the project scope and outcome…"
          value={proj.description.en||''}
          onChange={e=>updateProj({description:{...proj.description,en:e.target.value}})}
         />
        </Field>
        <Field label="Scope · one item per line">
         <textarea
          name="project-scope-en"
          rows={3}
          placeholder="e.g. Architectural dimming & scene control"
          value={(proj.scope||[]).map(s=>s.en).join('\n')}
          onChange={e=>{
           const lines=e.target.value.split('\n');
           updateProj({scope:lines.map((line,i)=>({...(proj.scope?.[i]||{en:'',bn:''}),en:line}))});
          }}
         />
        </Field>
        <Field label="Deliverables · one item per line">
         <textarea
          name="project-deliverables-en"
          rows={3}
          placeholder="e.g. As-built wiring schedule"
          value={(proj.deliverables||[]).map(s=>s.en).join('\n')}
          onChange={e=>{
           const lines=e.target.value.split('\n');
           updateProj({deliverables:lines.map((line,i)=>({...(proj.deliverables?.[i]||{en:'',bn:''}),en:line}))});
          }}
         />
        </Field>
        <div className="a-wide">
         <MediaAttachmentControl
          key={draft.id??'new-project'}
          label="Project cover image"
          src={proj.cover.src}
          actor={actor}
          disabled={busy}
          removable={proj.cover.src!==media.home.src}
          onChange={image=>updateProj({cover:image?{...image,kind:'verified'}:media.home})}
         />
        </div>
        <Field label="Cover image description" wide>
         <input
          name="coverImageDescription"
          maxLength={500}
          value={proj.cover.alt.en}
          onChange={e=>updateProj({cover:{...proj.cover,alt:{...proj.cover.alt,en:e.target.value}}})}
         />
        </Field>
        <div className="a-wide">
         <LiveImageFields
          key={draft.id??'new-project-gallery'}
          images={proj.gallery}
          actor={actor}
          limit={20}
          galleryOnly
          onChange={gallery=>updateProj({gallery})}
         />
        </div>
        <p className="a-wide a-support">
         Only published entries marked as Completed project appear in Our Works on the homepage and portfolio.
        </p>
       </div>
       {formError&&<p role="alert" className="a-validation a-review-modal-error">{formError}</p>}
       <footer className="a-modal-footer a-review-modal-footer">
        <Button secondary disabled={busy} onClick={()=>setDraft(null)}>Cancel</Button>
        <button type="submit" className="a-button a-button-secondary" disabled={busy}>
         {busy?'Saving…':'Save Draft'}
        </button>
        {canPublishProject&&(
         <button type="button" className="a-button" disabled={busy} onClick={()=>saveProject(true)}>
          {busy?'Publishing…':'Save & Publish'}
         </button>
        )}
       </footer>
      </form>
     </section>
    </div>
   )}

   {clientDraft&&(
    <div
     className="a-modal-backdrop"
     onClick={event=>{
      if(event.target===event.currentTarget&&!busy)setClientDraft(null);
     }}
    >
     <section
      {...clientDialog}
      className="a-modal a-review-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby={clientTitleId}
      onKeyDown={event=>{
       clientDialog.onKeyDown(event);
       if(event.key==='Escape'&&!busy){
        event.stopPropagation();
        setClientDraft(null);
       }
      }}
     >
      <header>
       <h2 id={clientTitleId}>{clientDraft.id?'Edit client':'Add client'}</h2>
       <button
        type="button"
        className="a-button a-button-secondary a-review-modal-close"
        aria-label="Close dialog"
        disabled={busy}
        onClick={()=>setClientDraft(null)}
       >
        <Icon name="close"/>
       </button>
      </header>
      <form
       noValidate
       onSubmit={(event:FormEvent)=>{
        event.preventDefault();
        saveClient(false);
       }}
      >
       <div className="a-form-grid a-review-form-grid">
        <Field label="Client Name *" wide>
         <input
          name="clientName"
          required
          placeholder="e.g. Acme Residences Ltd."
          value={clientDraft.name}
          onChange={e=>setClientDraft({...clientDraft,name:e.target.value})}
         />
        </Field>
        <Field label="Client details / description" wide>
         <textarea
          name="clientDescription"
          maxLength={320}
          rows={3}
          placeholder="e.g. Commercial smart lighting & automation partner in Dhaka."
          value={clientDraft.description}
          onChange={e=>setClientDraft({...clientDraft,description:e.target.value})}
         />
        </Field>
        <div className="a-wide">
         <MediaAttachmentControl
          key={clientDraft.id??'new-client'}
          label="Client logo"
          src={clientDraft.logo}
          actor={actor}
          disabled={busy}
          onChange={image=>setClientDraft({...clientDraft,logo:image?.src??''})}
         />
        </div>
       </div>
       {clientFormError&&<p role="alert" className="a-validation a-review-modal-error">{clientFormError}</p>}
       <footer className="a-modal-footer a-review-modal-footer">
        <Button secondary disabled={busy} onClick={()=>setClientDraft(null)}>Cancel</Button>
        <button type="submit" className="a-button a-button-secondary" disabled={busy}>
         {busy?'Saving…':'Save Draft'}
        </button>
        {canPublishClient&&(
         <button type="button" className="a-button" disabled={busy} onClick={()=>saveClient(true)}>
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
