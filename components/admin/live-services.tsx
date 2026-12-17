"use client";
import {useRouter} from 'next/navigation';
import {useId,useState,type FormEvent} from 'react';
import type {z} from 'zod';
import type {serviceInput} from '@/lib/business/validation';
import {hasAccess,type AccessProfile} from '@/lib/business/access';
import {formatAdminError} from '@/lib/admin/format-error';
import {Icon} from '@/components/ui/icon';
import Image from '@/components/ui/image';
import {api,useRemote} from './live-api';
import {useConfirm} from './confirm-dialog';
import {MediaAttachmentControl} from './media-attachment';
import type {CategoryRow} from './live-catalog';
import {Button,Empty,Field,useDialogFocus} from './ui';

type Draft=z.infer<typeof serviceInput>;
type Row={id:string;revision:number;sortOrder:number;categoryId:string;status:string;draft:Draft['editorial'];products:{productId:string}[]};
type StatusFilter='all'|'published'|'draft';

function slugify(value:string){
 return value.toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,90);
}

export function LiveServices({actor,notify}:{actor:AccessProfile;notify:(s:string)=>void}){
 const router=useRouter();
 const confirmAction=useConfirm();
 const [query,setQuery]=useState('');
 const [statusFilter,setStatusFilter]=useState<StatusFilter>('all');
 const [categoryFilter,setCategoryFilter]=useState<string>('all');
 const [draft,setDraft]=useState<Draft|null>(null);
 const [formError,setFormError]=useState('');
 const [busy,setBusy]=useState(false);
 const [imageUploading,setImageUploading]=useState(false);
 const [busyRowId,setBusyRowId]=useState<string|null>(null);

 const modalTitleId=useId();
 const dialog=useDialogFocus(Boolean(draft));

 const remote=useRemote<Row[]>('services');
 const categories=useRemote<CategoryRow[]>(hasAccess(actor,'categories.view')?'categories':null);

 const activeCategories=(categories.data??[]).filter(c=>c.status!=='ARCHIVED');
 const categoryNames=new Map(
  activeCategories.map(c=>[c.id,c.translations.find(t=>t.locale==='en')?.name||c.slug]),
 );

 const list=(remote.data??[]).filter(row=>row.status!=='ARCHIVED').sort((a,b)=>a.sortOrder-b.sortOrder||a.id.localeCompare(b.id));
 const publishedCount=list.filter(row=>row.status==='PUBLISHED').length;

 const normalizedQuery=query.trim().toLowerCase();
 const visibleList=list.filter(row=>{
  if(statusFilter==='published'&&row.status!=='PUBLISHED')return false;
  if(statusFilter==='draft'&&row.status==='PUBLISHED')return false;
  if(categoryFilter!=='all'&&row.categoryId!==categoryFilter)return false;
  if(normalizedQuery){
   const hay=`${row.draft?.name.en||''} ${row.draft?.description.en||''} ${categoryNames.get(row.categoryId)||''}`.toLowerCase();
   if(!hay.includes(normalizedQuery))return false;
  }
  return true;
 });

 const isFiltering=Boolean(normalizedQuery)||statusFilter!=='all'||categoryFilter!=='all';

 function resetFilters(){
  setQuery('');
  setStatusFilter('all');
  setCategoryFilter('all');
 }

 async function moveService(row:Row,direction:'up'|'down'){
  if(busy||busyRowId||remote.loading)return;
  setBusy(true);
  try{
   const changes=await api<{id:string;sortOrder:number;revision:number}[]>('services/reorder','POST',{id:row.id,revision:row.revision,direction});
   const order=new Map(changes.map(item=>[item.id,item]));
   remote.setData(current=>current?.map(item=>({...item,...order.get(item.id)}))??null);
   router.refresh();
   notify('Service order saved.');
  }catch(e){
   notify(formatAdminError(e));
   remote.reload();
  }finally{
   setBusy(false);
  }
 }

 function open(row?:Row){
  setFormError('');
  setDraft({
   ...(row?{id:row.id}:{}),
   revision:row?.revision||0,
   categoryId:row?.categoryId||activeCategories[0]?.id||'',
   editorial:row?.draft||{
    slug:'',
    name:{en:'',bn:''},
    description:{en:'',bn:''},
    scope:[],
    areas:[],
    status:'draft',
   },
   relatedProductIds:row?.products.map(p=>p.productId)||[],
  });
 }

 function nextServiceSlug(name:string){
  const base=slugify(name)||'service';
  if(!list.some(s=>s.draft?.slug===base))return base;
  return `${base.slice(0,80)}-${crypto.randomUUID().slice(0,6)}`;
 }

 function validateDraft(current:Draft):string|null{
  if(!current.editorial.name.en.trim())return 'Service Name is required.';
  if(!current.categoryId)return 'Please select a category.';
  return null;
 }

 async function performSave(publish:boolean){
  if(!draft||busy||imageUploading)return;
  const err=validateDraft(draft);
  if(err){setFormError(err);return;}
  setBusy(true);
  setFormError('');
  try{
   const trimmedName=draft.editorial.name.en.trim();
   const resolvedSlug=draft.id?draft.editorial.slug:nextServiceSlug(trimmedName);
   const cleanScope=draft.editorial.scope
    .map(item=>({en:item.en.trim(),bn:''}))
    .filter(item=>item.en);
   const cleanImage=draft.editorial.image?.src?.trim()
    ?{
     src:draft.editorial.image.src.trim(),
     alt:{en:draft.editorial.image.alt.en.trim()||trimmedName,bn:''},
     kind:'verified' as const,
    }
    :undefined;
   const payload:Draft={
    ...draft,
    editorial:{
     slug:resolvedSlug,
     name:{en:trimmedName,bn:''},
     description:{en:draft.editorial.description.en.trim(),bn:''},
     scope:cleanScope,
     areas:draft.editorial.areas.filter(Boolean),
     ...(cleanImage?{image:cleanImage}:{}),
     status:draft.editorial.status,
    },
   };
   const saved=await api<Row>('services',draft.id?'PUT':'POST',payload);
   if(publish){
    await api(`services/${saved.id}/publish`,'POST',{revision:saved.revision});
   }
   setDraft(null);
   remote.reload();
   router.refresh();
   notify(
    publish
     ?'Service published to the website.'
     :draft.id
      ?'Service changes saved.'
      :'Service draft saved.',
   );
  }catch(e){
   const msg=formatAdminError(e);
   setFormError(msg);
   notify(msg);
  }finally{
   setBusy(false);
  }
 }

 function handleSave(publish:boolean){
  if(!draft||busy||imageUploading)return;
  const err=validateDraft(draft);
  if(err){setFormError(err);return;}
  if(publish){
   confirmAction({
    title:'Publish service?',
    message:`Publish "${draft.editorial.name.en.trim()||'this service'}" to the public Services page and homepage?`,
    confirmLabel:'Publish',
    onConfirm:()=>performSave(true),
   });
   return;
  }
  void performSave(false);
 }

 function confirmPublish(row:Row){
  const isPublished=row.status==='PUBLISHED';
  const name=row.draft?.name.en||'this service';
  confirmAction({
   title:isPublished?'Unpublish service?':'Publish service?',
   message:isPublished
    ?`Unpublish "${name}"? It will be hidden from the public website.`
    :`Publish "${name}" to the public website?`,
   confirmLabel:isPublished?'Unpublish':'Publish',
   variant:isPublished?'danger':'primary',
   onConfirm:async()=>{
    setBusyRowId(row.id);
    try{
     await api(`services/${row.id}/${isPublished?'unpublish':'publish'}`,'POST',{revision:row.revision});
     remote.reload();
     router.refresh();
     notify(isPublished?'Service unpublished.':'Service published to the website.');
    }catch(e){
     notify(formatAdminError(e));
    }finally{
     setBusyRowId(null);
    }
   },
  });
 }

 function confirmDelete(row:Row){
  const name=row.draft?.name.en||'this service';
  confirmAction({
   title:'Delete service?',
   message:`Delete "${name}"? It will be removed from Services and hidden from the public website.`,
   confirmLabel:'Delete',
   variant:'danger',
   onConfirm:async()=>{
    setBusyRowId(row.id);
    try{
     await api(`services/${row.id}/archive`,'POST',{revision:row.revision});
     remote.reload();
     router.refresh();
     notify('Service deleted.');
    }catch(e){
     notify(formatAdminError(e));
    }finally{
     setBusyRowId(null);
    }
   },
  });
 }

 const canCreate=hasAccess(actor,'services.create');
 const canUpdate=hasAccess(actor,'services.update');
 const canPublish=hasAccess(actor,'services.publish');
 const canArchive=hasAccess(actor,'services.archive');

 return (
  <>
   <section className="a-panel a-works-panel">
    <header className="a-panel-header a-reviews-header">
     <div>
      <h2>Services</h2>
      <p className="a-support">
       Manage consultation, planning, and installation services shown on the homepage and public Services catalog.
      </p>
     </div>
     {canCreate&&(
      <Button disabled={busy||Boolean(busyRowId)} onClick={()=>open()}>
       <Icon name="plus"/>
       New service
      </Button>
     )}
    </header>

    {list.length>0&&(
     <div className="a-reviews-summary" aria-label="Services summary">
      <div className="a-reviews-stat">
       <span>Total services</span>
       <strong>{list.length}</strong>
      </div>
      <div className="a-reviews-stat">
       <span>Published on website</span>
       <strong>{publishedCount}</strong>
      </div>
      <div className="a-reviews-stat">
       <span>Drafts</span>
       <strong>{list.length-publishedCount}</strong>
      </div>
     </div>
    )}

    {list.length>0&&(
     <div className="a-reviews-toolbar" aria-label="Filter services">
      <label className="a-search-field">
       <span className="a-sr">Search services</span>
       <input
        name="serviceSearch"
        placeholder="Search by service name or description…"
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
       {activeCategories.length>0&&(
        <label className="a-reviews-status-filter">
         <span className="a-sr">Filter by category</span>
         <select
          name="serviceCategoryFilter"
          value={categoryFilter}
          onChange={e=>setCategoryFilter(e.target.value)}
         >
          <option value="all">All categories</option>
          {activeCategories.map(c=>(
           <option key={c.id} value={c.id}>{categoryNames.get(c.id)||c.slug}</option>
          ))}
         </select>
        </label>
       )}
       <label className="a-reviews-status-filter">
        <span className="a-sr">Filter by status</span>
        <select
         name="serviceStatusFilter"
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
     {remote.error&&(
      <div role="alert" className="a-reviews-alert">
       <p>{remote.error}</p>
       <Button secondary onClick={remote.reload}>Try again</Button>
      </div>
     )}

     {remote.loading&&!remote.data&&(
      <p role="status" className="a-support">Loading services…</p>
     )}

     {!remote.loading&&!remote.error&&list.length===0&&(
      <Empty
       icon="controls"
       title="No services added yet"
       action={canCreate?<Button onClick={()=>open()}><Icon name="plus"/>New service</Button>:undefined}
      >
       Add planning, consultation, and installation services to display on the website.
      </Empty>
     )}

     {!remote.loading&&!remote.error&&list.length>0&&visibleList.length===0&&(
      <Empty
       icon="search"
       title="No matching services"
       action={<Button secondary onClick={resetFilters}>Show all services</Button>}
      >
       No services match the current search or filter.
      </Empty>
     )}

     {visibleList.length>0&&(
      <div className="a-works-list">
       {visibleList.map(row=>{
        const isPublished=row.status==='PUBLISHED';
        const rowBusy=busy||busyRowId===row.id;
        const title=row.draft?.name.en||row.id;
        const description=row.draft?.description.en?.trim()||'';
        const categoryLabel=categoryNames.get(row.categoryId)||'';
        const scopeCount=row.draft?.scope?.length||0;
        const imageSrc=row.draft?.image?.src?.trim()||'';

        return (
         <article key={row.id} className={`a-work-card a-portfolio-row ${isPublished?'is-published':'is-draft'}`}>
          <div className="a-work-card-media">
           {imageSrc?(
            <Image src={imageSrc} alt="" width={116} height={84} unoptimized className="a-work-thumb"/>
           ):(
            <span className="a-work-thumb-fallback is-brass" aria-hidden="true">
             <Icon name="controls"/>
            </span>
           )}
          </div>

          <div className="a-work-card-main">
           <div className="a-work-card-head">
            <div>
             <div className="a-work-badges">
              <span className={`a-status-label ${isPublished?'status-good':'status-muted'}`}>
               {isPublished?'Published':'Draft'}
              </span>
              {categoryLabel&&<span className="a-status-label status-brass">{categoryLabel}</span>}
              {scopeCount>0&&(
               <span className="a-status-label status-muted">
                {scopeCount} {scopeCount===1?'step':'steps'}
               </span>
              )}
             </div>
             <h3>{title}</h3>
            </div>
           </div>
           {description&&<p className="a-work-desc">{description}</p>}
          </div>
          <div className="a-register-actions a-work-actions">
           {canUpdate&&<>
            <button type="button" className="a-button a-button-secondary" aria-label={`Move ${title} up`} disabled={busy||Boolean(busyRowId)||remote.loading||isFiltering||list[0]?.id===row.id} onClick={()=>void moveService(row,'up')}>↑</button>
            <button type="button" className="a-button a-button-secondary" aria-label={`Move ${title} down`} disabled={busy||Boolean(busyRowId)||remote.loading||isFiltering||list[list.length-1]?.id===row.id} onClick={()=>void moveService(row,'down')}>↓</button>
           </>}
           <Button secondary disabled={rowBusy||!canUpdate} onClick={()=>open(row)}>Edit</Button>
           <Button secondary={isPublished} disabled={rowBusy||!canPublish} onClick={()=>confirmPublish(row)}>{isPublished?'Unpublish':'Publish'}</Button>
           <Button secondary danger disabled={rowBusy||!canArchive} onClick={()=>confirmDelete(row)}>Delete</Button>
          </div>
         </article>
        );
       })}
      </div>
     )}
    </div>
   </section>

   {draft&&(
    <div
     className="a-modal-backdrop"
     onClick={event=>{
      if(event.target===event.currentTarget&&!busy&&!imageUploading)setDraft(null);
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
       if(event.key==='Escape'&&!busy&&!imageUploading){
        event.stopPropagation();
        setDraft(null);
       }
      }}
     >
      <header>
       <h2 id={modalTitleId}>{draft.id?'Edit service':'New service'}</h2>
       <button
        type="button"
        className="a-button a-button-secondary a-review-modal-close"
        aria-label="Close dialog"
        disabled={busy||imageUploading}
        onClick={()=>setDraft(null)}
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
        <Field label="Service Name *">
         <input
          name="service-name-en"
          required
          placeholder="e.g. Smart Lighting Installation"
          value={draft.editorial.name.en}
          onChange={e=>setDraft({
           ...draft,
           editorial:{...draft.editorial,name:{...draft.editorial.name,en:e.target.value}},
          })}
         />
        </Field>

        <Field label="Category *">
         {categories.data?(
          <select
           name="serviceCategoryId"
           required
           value={draft.categoryId}
           onChange={e=>setDraft({...draft,categoryId:e.target.value})}
          >
           <option value="">Select category</option>
           {activeCategories.map(c=>(
            <option key={c.id} value={c.id}>{categoryNames.get(c.id)||c.slug}</option>
           ))}
          </select>
         ):(
          <input
           name="serviceCategoryId"
           required
           value={draft.categoryId}
           onChange={e=>setDraft({...draft,categoryId:e.target.value})}
          />
         )}
        </Field>

        <Field label="Description" wide>
         <textarea
          name="service-description-en"
          rows={3}
          placeholder="Describe what this service includes…"
          value={draft.editorial.description.en}
          onChange={e=>setDraft({
           ...draft,
           editorial:{...draft.editorial,description:{...draft.editorial.description,en:e.target.value}},
          })}
         />
        </Field>

        <Field label="Scope of Work · one item per line" wide>
         <textarea
          name="service-scope-en"
          rows={4}
          placeholder={'Site survey\nWiring & installation\nTesting & handover'}
          value={draft.editorial.scope.map(s=>s.en).join('\n')}
          onChange={e=>{
           const lines=e.target.value.split('\n');
           setDraft({
            ...draft,
            editorial:{
             ...draft.editorial,
             scope:lines.map(line=>({en:line,bn:''})),
            },
           });
          }}
         />
        </Field>

        <Field label="Related Service Areas (optional, comma-separated)">
         <input
          name="serviceAreas"
          placeholder="e.g. smart-lighting, home-automation"
          value={draft.editorial.areas.join(', ')}
          onChange={e=>setDraft({
           ...draft,
           editorial:{
            ...draft.editorial,
            areas:e.target.value?e.target.value.split(',').map(v=>v.trim()).filter(Boolean):[],
           },
          })}
         />
        </Field>

        <Field label="Linked Product References (optional, comma-separated)">
         <input
          name="serviceRelatedProducts"
          placeholder="Optional product IDs"
          value={draft.relatedProductIds.join(', ')}
          onChange={e=>setDraft({
           ...draft,
           relatedProductIds:e.target.value?e.target.value.split(',').map(v=>v.trim()).filter(Boolean):[],
          })}
         />
        </Field>

        <div className="a-wide">
         <MediaAttachmentControl
          key={draft.id??'new-service'}
          label="Service image (optional)"
          src={draft.editorial.image?.src}
          actor={actor}
          disabled={busy}
          instantPreview
          onUploadingChange={setImageUploading}
          onChange={image=>setDraft({
           ...draft,
           editorial:{
            ...draft.editorial,
            image:image?{...image,kind:'verified'}:undefined,
           },
          })}
         />
        </div>

        {draft.editorial.image?.src&&(
         <Field label="Service image description" wide>
          <input
           name="serviceImageAlt"
           maxLength={500}
           placeholder="Describe the service photo for accessibility"
           value={draft.editorial.image.alt.en}
           onChange={e=>setDraft({
            ...draft,
            editorial:{
             ...draft.editorial,
             image:draft.editorial.image?{
              ...draft.editorial.image,
              alt:{en:e.target.value,bn:''},
             }:undefined,
            },
           })}
          />
         </Field>
        )}
       </div>

       {formError&&<p role="alert" className="a-validation a-review-modal-error">{formError}</p>}

       <footer className="a-modal-footer a-review-modal-footer">
        <Button secondary disabled={busy||imageUploading} onClick={()=>setDraft(null)}>Cancel</Button>
        <button
         type="submit"
         className="a-button a-button-secondary"
         disabled={busy||imageUploading||!hasAccess(actor,`services.${draft.id?'update':'create'}`)}
        >
         {busy?'Saving…':'Save Draft'}
        </button>
        {canPublish&&(
         <button
          type="button"
          className="a-button"
          disabled={busy||imageUploading}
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
