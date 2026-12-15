"use client";
import {useId,useState,type FormEvent} from 'react';
import type {z} from 'zod';
import {contentInput} from '@/lib/business/validation';
import {organizationProfileType} from '@/lib/business/organization-profiles';
import {hasAccess,type AccessProfile} from '@/lib/business/access';
import {formatAdminError} from '@/lib/admin/format-error';
import {Icon} from '@/components/ui/icon';
import Image from '@/components/ui/image';
import {api,useRemote} from './live-api';
import {useConfirm} from './confirm-dialog';
import {Button,Empty,Field,useDialogFocus} from './ui';
import {media} from '@/lib/public-content';
import {MediaAttachmentControl} from './media-attachment';

type Draft=z.infer<typeof contentInput>;
type Row={
 id:string;
 revision:number;
 sortOrder:number;
 status:string;
 slug:string;
 createdAt?:string;
 updatedAt?:string;
 draft:Draft;
};
type OrganizationType='client'|'partner';
type OrganizationDraft={id?:string;revision:number;slug:string;type:OrganizationType;name:string;details:string;subtitle:string;role:string;sector:string;location:string;website:string;photoUrl:string};
type SortMode='all'|'latest'|'oldest';
type StatusFilter='all'|'published'|'draft';

type WorkItem=
 |{kind:'project';row:Row;title:string;subtitle:string;meta:string[];image:string;isConcept:boolean}
 |{kind:OrganizationType;row:Row;title:string;subtitle:string;meta:string[];image:string;isConcept:false;website:string};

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

function organizationType(row:Row):OrganizationType|null{
 return organizationProfileType(row.slug,row.draft.body.en.organizationProfile?.type);
}

export function LiveProjects({actor,notify,view}:{actor:AccessProfile;notify:(s:string)=>void;view:'projects'|'clients'|'partners'}){
 const confirmAction=useConfirm();
 const records=useRemote<Row[]>(view==='clients'||view==='partners'?null:'projects');
 const pages=useRemote<Row[]>(view==='projects'?null:'content?kind=PAGE');

 const [draft,setDraft]=useState<Draft|null>(null);
 const [formError,setFormError]=useState('');
 const [organizationDraft,setOrganizationDraft]=useState<OrganizationDraft|null>(null);
 const [organizationFormError,setOrganizationFormError]=useState('');
 const [busy,setBusy]=useState(false);
 const [uploading,setUploading]=useState(false);
 const [busyRowId,setBusyRowId]=useState<string|null>(null);

 const [sortMode,setSortMode]=useState<SortMode>('all');
 const [statusFilter,setStatusFilter]=useState<StatusFilter>('all');

 const projectTitleId=useId();
 const organizationTitleId=useId();
 const projectDialog=useDialogFocus(Boolean(draft));
 const organizationDialog=useDialogFocus(Boolean(organizationDraft));

 const projectsList=(view==='clients'||view==='partners'?[]:records.data||[]).filter(row=>row.status!=='ARCHIVED');
 const organizationsList=(view==='projects'?[]:pages.data||[]).filter(row=>row.status!=='ARCHIVED'&&organizationType(row)!==null);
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
  ...organizationsList.map((row):WorkItem=>({
   kind:organizationType(row)!,
   row,
   title:row.draft.title.en||row.slug,
   subtitle:row.draft.body.en.organizationProfile?.details?.trim()||row.draft.seo?.en?.description?.trim()||'',
   meta:organizationType(row)==='client'
    ?[row.draft.body.en.organizationProfile?.sector?.trim()||row.draft.body.en.organizationProfile?.subtitle?.trim(),row.draft.body.en.organizationProfile?.location?.trim()].filter((value):value is string=>Boolean(value))
    :[row.draft.body.en.organizationProfile?.role?.trim(),row.draft.body.en.organizationProfile?.website?.trim()].filter((value):value is string=>Boolean(value)),
   image:row.draft.body.en.organizationProfile?.photoUrl||row.draft.body.en.heroImage||'',
   isConcept:false,
   website:row.draft.body.en.organizationProfile?.website||'',
  })),
 ].filter(item=>view==='projects'?item.kind==='project':item.kind===view.slice(0,-1));

 const isProjectPage=view==='projects';
 const viewLabel=isProjectPage?'Project':view==='clients'?'Client':'Partner';
 const pluralViewLabel=isProjectPage?'Projects':view==='clients'?'Clients':'Partners';

 const publishedCount=allItems.filter(item=>item.row.status==='PUBLISHED').length;
 const draftCount=allItems.filter(item=>item.row.status!=='PUBLISHED').length;

 const filteredItems=allItems.filter(item=>{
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

 const isFiltering=sortMode!=='all'||statusFilter!=='all';

 function resetFilters(){
  setSortMode('all');
  setStatusFilter('all');
 }

 async function moveItem(index:number,delta:-1|1){
  const next=allItems.slice();
  const target=index+delta;
  if(target<0||target>=next.length||isFiltering||busy||busyRowId)return;
  [next[index],next[target]]=[next[target],next[index]];
  const order=new Map(next.map((item,position)=>[item.row.id,position]));
  const remote=view==='projects'?records:pages;
  const previous=remote.data;
  remote.setData(current=>current?.map(row=>order.has(row.id)?{...row,sortOrder:order.get(row.id)!}:row).sort((a,b)=>{
   const ai=order.get(a.id),bi=order.get(b.id);
   if(ai!==undefined&&bi!==undefined)return ai-bi;
   if(ai!==undefined)return -1;
   if(bi!==undefined)return 1;
   return 0;
  })??null);
  setBusy(true);
  try{
   const kind=view==='projects'?'project':view==='clients'?'client':'partner';
   await api(`${view==='projects'?'projects':'content'}/reorder`,'POST',{kind,ids:next.map(item=>item.row.id)});
   notify(`${pluralViewLabel} order saved.`);
  }catch(error){
   remote.setData(previous);
   notify(formatAdminError(error));
  }finally{setBusy(false);}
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

 async function performSaveProject(publish:boolean,currentDraft:Draft|null=draft){
  if(!currentDraft||uploading)return;
  const err=validateProjectDraft(currentDraft);
  if(err){setFormError(err);return;}
  setBusy(true);
  setFormError('');
  try{
   const project=currentDraft.body.en.project!;
   const normalizedSlug=currentDraft.id?currentDraft.slug:nextProjectSlug(currentDraft.title.en);
   const normalizedProject={
    ...project,
    slug:normalizedSlug,
    name:currentDraft.title,
    scope:cleanLocalizedLines(project.scope),
    deliverables:cleanLocalizedLines(project.deliverables),
   };
   const body={
    ...currentDraft,
    slug:normalizedSlug,
    body:{
     en:{...currentDraft.body.en,project:normalizedProject},
     bn:{...currentDraft.body.bn,project:normalizedProject},
    },
   };
   const row=await api<Row>('projects',currentDraft.id?'PUT':'POST',body);
   if(publish)await api(`projects/${row.id}/publish`,'POST',{revision:row.revision});
   setDraft(null);
   records.reload();
   notify(publish?'Project published to the website.':currentDraft.id?'Project changes saved.':'Project draft saved.');
  }catch(e){
   const msg=formatAdminError(e);
   setDraft(currentDraft);
   setFormError(msg);
   notify(msg);
  }finally{
   setBusy(false);
  }
 }

 function saveProject(publish:boolean){
  if(!draft||uploading)return;
  const err=validateProjectDraft(draft);
  if(err){setFormError(err);return;}
  if(publish){
   const confirmingDraft=draft;
   setDraft(null);
   confirmAction({
    title:'Publish project?',
    message:`Are you sure you want to publish "${confirmingDraft.title.en.trim()||'this project'}"? It will become visible on the public website.`,
    confirmLabel:'Publish',
    onCancel:()=>setDraft(confirmingDraft),
    onConfirm:()=>performSaveProject(true,confirmingDraft),
   });
   return;
  }
  void performSaveProject(false);
 }

 function openOrganization(type:OrganizationType,row?:Row){
  setOrganizationFormError('');
  const profile=row?.draft.body.en.organizationProfile;
  setOrganizationDraft(row?{
   id:row.id,
   revision:row.revision,
   slug:row.slug,
   type:organizationType(row)??type,
   name:row.draft.title.en,
   details:profile?.details||row.draft.seo?.en?.description||'',
   subtitle:profile?.subtitle||'',
   role:profile?.role||'',
   sector:profile?.sector||profile?.subtitle||'',
   location:profile?.location||'',
   website:profile?.website||'',
   photoUrl:profile?.photoUrl||row.draft.body.en.heroImage||'',
  }:{revision:0,slug:'',type,name:'',details:'',subtitle:'',role:'',sector:'',location:'',website:'',photoUrl:''});
 }

 function validateOrganizationDraft(current:OrganizationDraft):string|null{
  const label=current.type==='partner'?'Partner':'Client';
  if(!current.name.trim())return `${label} name is required.`;
  if(current.details.trim().length>3000)return 'Details must be 3,000 characters or fewer.';
  if(current.website.trim()&&!/^https:\/\//i.test(current.website.trim()))return 'Website must start with https://.';
  return null;
 }

 function nextOrganizationSlug(name:string,type:OrganizationType){
  const prefix=`${type}-`;
  const base=slugify(name)||type;
  const candidate=`${prefix}${base}`;
  if(!(pages.data||[]).some(row=>row.slug===candidate))return candidate;
  return `${prefix}${base.slice(0,72)}-${crypto.randomUUID().slice(0,6)}`;
 }

 async function performSaveOrganization(publish:boolean,currentDraft:OrganizationDraft|null=organizationDraft){
  if(!currentDraft||uploading)return;
  const err=validateOrganizationDraft(currentDraft);
  if(err){setOrganizationFormError(err);return;}
  setBusy(true);
  setOrganizationFormError('');
  try{
   const savedDraft=currentDraft;
   const trimmedName=savedDraft.name.trim();
   const details=savedDraft.details.trim();
   const photoUrl=savedDraft.photoUrl.trim();
   const slug=savedDraft.id?savedDraft.slug:nextOrganizationSlug(trimmedName,savedDraft.type);
   const body:Draft={
    ...(savedDraft.id?{id:savedDraft.id}:{}),
    revision:savedDraft.revision,
    slug,
    kind:'PAGE',
    title:{en:trimmedName,bn:''},
    body:{en:{copy:{},hiddenSections:[],organizationProfile:{
     type:savedDraft.type,
     details,
     subtitle:savedDraft.type==='client'?savedDraft.sector.trim():savedDraft.subtitle.trim(),
     role:savedDraft.role.trim(),
     sector:savedDraft.type==='client'?savedDraft.sector.trim():'',
     location:savedDraft.type==='client'?savedDraft.location.trim():'',
     website:savedDraft.website.trim(),
     photoUrl,
    }},bn:{copy:{},hiddenSections:[]}},
    seo:{en:{title:trimmedName,description:details.slice(0,320)},bn:{title:'',description:''}},
   };
   const row=await api<Row>('content',savedDraft.id?'PUT':'POST',body);
   if(publish)await api(`content/${row.id}/publish`,'POST',{revision:row.revision});
   setOrganizationDraft(null);
   pages.reload();
   const label=savedDraft.type==='partner'?'Partner':'Client';
   notify(publish?`${label} published to the website.`:savedDraft.id?`${label} changes saved.`:`${label} draft saved.`);
  }catch(e){
   const msg=formatAdminError(e);
   setOrganizationDraft(currentDraft);
   setOrganizationFormError(msg);
   notify(msg);
  }finally{
   setBusy(false);
  }
 }

 function saveOrganization(publish:boolean){
  if(!organizationDraft||uploading)return;
  const err=validateOrganizationDraft(organizationDraft);
  if(err){setOrganizationFormError(err);return;}
  if(publish){
   const confirmingDraft=organizationDraft;
   const label=confirmingDraft.type==='partner'?'partner':'client';
   setOrganizationDraft(null);
   confirmAction({
    title:`Publish ${label} profile?`,
    message:`Publish "${confirmingDraft.name.trim()||`this ${label}`}"? It will become visible on the public website.`,
    confirmLabel:'Publish',
    onCancel:()=>setOrganizationDraft(confirmingDraft),
    onConfirm:()=>performSaveOrganization(true,confirmingDraft),
   });
   return;
  }
  void performSaveOrganization(false);
 }

 async function togglePublish(item:WorkItem){
  const isPublished=item.row.status==='PUBLISHED';
  const endpoint=item.kind==='project'?'projects':'content';
  const label=item.kind==='project'?'project':`${item.kind} profile`;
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
     const itemLabel=item.kind==='project'?'Project':item.kind==='client'?'Client':'Partner';
     notify(isPublished?`${itemLabel} unpublished.`:`${itemLabel} published to the website.`);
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
  const label=item.kind==='project'?'project':`${item.kind} profile`;
  confirmAction({
   title:`Delete ${label}?`,
   message:`Delete "${item.title}"? It will be removed from Projects, Clients & Partners and hidden from the public website.`,
   confirmLabel:'Delete',
   variant:'danger',
   onConfirm:async()=>{
    setBusyRowId(item.row.id);
    try{
     await api(`${endpoint}/${item.row.id}/archive`,'POST',{revision:item.row.revision});
     if(item.kind==='project')records.reload();else pages.reload();
     notify(`${item.kind==='project'?'Project':item.kind==='client'?'Client':'Partner'} deleted.`);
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
 const canCreateOrganization=hasAccess(actor,'content.create');
 const canUpdateOrganization=hasAccess(actor,'content.update');
 const canPublishOrganization=hasAccess(actor,'content.publish');
 const canArchiveOrganization=hasAccess(actor,'content.archive');

 return (
  <>
   <section className="a-panel a-works-panel" data-portfolio-view={view}>
    <header className="a-panel-header a-reviews-header a-portfolio-panel-actions">
     <div className="a-register-actions">
      {view==='projects'&&canCreateProject&&(
       <Button disabled={busy||Boolean(busyRowId)} onClick={()=>openProject()}>
        <Icon name="plus"/>
        Add Project
       </Button>
      )}
      {view==='clients'&&canCreateOrganization&&(
       <Button secondary disabled={busy||Boolean(busyRowId)} onClick={()=>openOrganization('client')}>
        <Icon name="plus"/>
        Add Client
       </Button>
      )}
      {view==='partners'&&canCreateOrganization&&(
       <Button secondary disabled={busy||Boolean(busyRowId)} onClick={()=>openOrganization('partner')}>
        <Icon name="plus"/>
        Add Partner
       </Button>
      )}
     </div>
    </header>

    <div className="a-reviews-summary" aria-label={`${pluralViewLabel} summary`}>
      <div className="a-reviews-stat">
       <span>Total {pluralViewLabel}</span>
       <strong>{allItems.length}</strong>
      </div>
      <div className="a-reviews-stat">
       <span>Published</span>
       <strong>{publishedCount}</strong>
      </div>
      <div className="a-reviews-stat">
       <span>Drafts</span>
       <strong>{draftCount}</strong>
      </div>
     </div>

    {allItems.length>0&&(
     <div className="a-reviews-toolbar" aria-label={`Filter and sort ${viewLabel.toLowerCase()}s`}>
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
       <p role="status" className="a-support">Loading {viewLabel.toLowerCase()}s…</p>
     )}

     {!records.loading&&!pages.loading&&!records.error&&!pages.error&&allItems.length===0&&(
      <Empty
       icon="architecture"
       title={`No ${viewLabel.toLowerCase()}s yet`}
       action={
        <div className="a-register-actions">
         {view==='projects'&&canCreateProject&&<Button onClick={()=>openProject()}><Icon name="plus"/>Add Project</Button>}
         {view==='clients'&&canCreateOrganization&&<Button secondary onClick={()=>openOrganization('client')}><Icon name="plus"/>Add Client</Button>}
         {view==='partners'&&canCreateOrganization&&<Button secondary onClick={()=>openOrganization('partner')}><Icon name="plus"/>Add Partner</Button>}
        </div>
       }
      >
       {view==='projects'?'Add completed or concept project showcases.':view==='clients'?'Add client details and an optional logo or photo.':'Add partner details and an optional logo or photo.'}
      </Empty>
     )}

     {!records.loading&&!pages.loading&&allItems.length>0&&visibleItems.length===0&&(
      <Empty
       icon="search"
       title="No matching entries"
       action={<Button secondary onClick={resetFilters}>Show all entries</Button>}
      >
       No {viewLabel.toLowerCase()} records match the selected filters.
      </Empty>
     )}

     {visibleItems.length>0&&(
      <div className="a-works-list a-portfolio-row-list">
       {visibleItems.map((item,index)=>{
        const isPublished=item.row.status==='PUBLISHED';
        const rowBusy=busyRowId===item.row.id;
        const canEdit=item.kind==='project'?canUpdateProject:canUpdateOrganization;
        const canPublish=item.kind==='project'?canPublishProject:canPublishOrganization;
        const canDelete=item.kind==='project'?canArchiveProject:canArchiveOrganization;

        return (
         <article key={`${item.kind}-${item.row.id}`} className={`a-work-card a-portfolio-row ${item.kind==='project'?'a-portfolio-row-project':''} ${isPublished?'is-published':'is-draft'}`}>
          <div className="a-work-card-media">
           {item.image?(
            <Image
             src={item.image}
             alt=""
             width={116}
             height={84}
             unoptimized
             className={item.kind!=='project'?'a-work-thumb is-logo':'a-work-thumb'}
            />
           ):(
            <span className="a-work-thumb-fallback" aria-hidden="true">
             {item.kind!=='project'?clientInitials(item.title):<Icon name="architecture"/>}
            </span>
           )}
          </div>

          <div className="a-work-card-main">
           <div className="a-work-card-head">
            <div className="a-work-card-copy">
             <div className="a-work-title-line">
              <h3>{item.title}</h3>
              <div className="a-work-badges">
               <span className={`a-status-label ${item.kind==='project'?'status-brass':'status-muted'}`}>
                {item.kind==='project'?(item.isConcept?'Concept Project':'Project'):item.kind==='client'?'Client':'Partner'}
               </span>
               <span className={`a-status-label ${isPublished?'status-good':'status-muted'}`}>
                {isPublished?'Published':'Draft'}
               </span>
              </div>
             </div>
             {item.meta.length>0&&<p className="a-work-meta">{item.meta.join(' · ')}</p>}
             {item.subtitle&&<p className="a-work-desc">{item.subtitle}</p>}
            </div>
           </div>
          </div>
           <div className="a-register-actions a-work-actions">
            <Button
             secondary
             disabled={rowBusy||!canEdit}
             onClick={()=>item.kind==='project'?openProject(item.row):openOrganization(item.kind,item.row)}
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
            <Button secondary disabled={isFiltering||busy||Boolean(busyRowId)||index===0||!(item.kind==='project'?canUpdateProject:canUpdateOrganization)} aria-label={`Move ${item.title} up`} onClick={()=>void moveItem(index,-1)}>↑</Button>
            <Button secondary disabled={isFiltering||busy||Boolean(busyRowId)||index===visibleItems.length-1||!(item.kind==='project'?canUpdateProject:canUpdateOrganization)} aria-label={`Move ${item.title} down`} onClick={()=>void moveItem(index,1)}>↓</Button>
            <Button
             secondary
             danger
             disabled={rowBusy||!canDelete}
             onClick={()=>deleteItem(item)}
            >
             Delete
            </Button>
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
      if(event.target===event.currentTarget&&!busy&&!uploading)setDraft(null);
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
       if(event.key==='Escape'&&!busy&&!uploading){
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
        disabled={busy||uploading}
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
          label="Project image"
          src={proj.cover.src}
          actor={actor}
          disabled={busy}
          instantPreview
          removable
          onUploadingChange={setUploading}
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
        <p className="a-wide a-support">
         Only published entries marked as Completed project appear in Our Works on the homepage and portfolio.
        </p>
       </div>
       {formError&&<p role="alert" className="a-validation a-review-modal-error">{formError}</p>}
       <footer className="a-modal-footer a-review-modal-footer">
        <Button secondary disabled={busy||uploading} onClick={()=>setDraft(null)}>Cancel</Button>
        <button type="submit" className="a-button a-button-secondary" disabled={busy||uploading}>
         {busy?'Saving…':'Save Draft'}
        </button>
        {canPublishProject&&(
          <button type="button" className="a-button" disabled={busy||uploading} onClick={()=>saveProject(true)}>
          {busy?'Publishing…':'Save & Publish'}
         </button>
        )}
       </footer>
      </form>
     </section>
    </div>
   )}

   {organizationDraft&&(
    <div
     className="a-modal-backdrop"
     onClick={event=>{
      if(event.target===event.currentTarget&&!busy&&!uploading)setOrganizationDraft(null);
     }}
    >
     <section
      {...organizationDialog}
      className="a-modal a-review-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby={organizationTitleId}
      onKeyDown={event=>{
       organizationDialog.onKeyDown(event);
       if(event.key==='Escape'&&!busy&&!uploading){
        event.stopPropagation();
        setOrganizationDraft(null);
       }
      }}
     >
      <header>
       <h2 id={organizationTitleId}>{organizationDraft.id?'Edit':'Add'} {organizationDraft.type}</h2>
       <button
        type="button"
        className="a-button a-button-secondary a-review-modal-close"
        aria-label="Close dialog"
        disabled={busy||uploading}
        onClick={()=>setOrganizationDraft(null)}
       >
        <Icon name="close"/>
       </button>
      </header>
      <form
       noValidate
       onSubmit={(event:FormEvent)=>{
        event.preventDefault();
        saveOrganization(false);
       }}
      >
       <div className="a-form-grid a-review-form-grid">
        <Field label={organizationDraft.type==='partner'?'Partner brand / company name *':'Client / organization name *'} wide>
         <input
          name="organizationName"
          required
          placeholder="e.g. Acme Residences Ltd."
          value={organizationDraft.name}
          onChange={e=>setOrganizationDraft({...organizationDraft,name:e.target.value})}
         />
        </Field>
        <Field label={organizationDraft.type==='client'?'Engagement details':'Partnership details'} wide>
         <textarea
          name="organizationDetails"
          maxLength={3000}
          rows={3}
          placeholder="Describe the client engagement or partner relationship."
          value={organizationDraft.details}
          onChange={e=>setOrganizationDraft({...organizationDraft,details:e.target.value})}
         />
        </Field>
        {organizationDraft.type==='client'?<>
         <Field label="Sector / property type">
          <input name="clientSector" maxLength={160} placeholder="Residential, hospitality, corporate" value={organizationDraft.sector} onChange={e=>setOrganizationDraft({...organizationDraft,sector:e.target.value})}/>
         </Field>
         <Field label="Location (optional)">
          <input name="clientLocation" maxLength={160} placeholder="Gulshan, Dhaka" value={organizationDraft.location} onChange={e=>setOrganizationDraft({...organizationDraft,location:e.target.value})}/>
         </Field>
        </>:<>
         <Field label="Partnership role / tier">
          <input name="partnerRole" maxLength={160} placeholder="Technology Partner, Authorized Distributor" value={organizationDraft.role} onChange={e=>setOrganizationDraft({...organizationDraft,role:e.target.value})}/>
         </Field>
         <Field label="Website URL (optional)" wide>
          <input name="partnerWebsite" type="url" inputMode="url" placeholder="https://example.com" value={organizationDraft.website} onChange={e=>setOrganizationDraft({...organizationDraft,website:e.target.value})}/>
         </Field>
        </>}
        <div className="a-wide">
         <MediaAttachmentControl
          key={`${organizationDraft.type}-${organizationDraft.id??'new'}`}
          label={`${organizationDraft.type==='partner'?'Partner logo':'Client photo or logo'} (optional)`}
          src={organizationDraft.photoUrl}
          actor={actor}
          disabled={busy}
          instantPreview
          removable
          onUploadingChange={setUploading}
          onChange={image=>setOrganizationDraft({...organizationDraft,photoUrl:image?.src??''})}
         />
        </div>
       </div>
       {organizationFormError&&<p role="alert" className="a-validation a-review-modal-error">{organizationFormError}</p>}
       <footer className="a-modal-footer a-review-modal-footer">
        <Button secondary disabled={busy||uploading} onClick={()=>setOrganizationDraft(null)}>Cancel</Button>
        <button type="submit" className="a-button a-button-secondary" disabled={busy||uploading}>
         {busy?'Saving…':'Save Draft'}
        </button>
        {canPublishOrganization&&(
         <button type="button" className="a-button" disabled={busy||uploading} onClick={()=>saveOrganization(true)}>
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
