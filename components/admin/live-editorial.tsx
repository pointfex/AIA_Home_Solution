"use client";
import {useId,useState,type FormEvent} from 'react';
import {createPortal} from 'react-dom';
import {hasAccess,type AccessProfile} from '@/lib/business/access';
import {AdminApiError,formatAdminError} from '@/lib/admin/format-error';
import {navigationKeys} from '@/lib/navigation';
import {Icon} from '@/components/ui/icon';
import Image from '@/components/ui/image';
import {api,useRemote} from './live-api';
import {useConfirm} from './confirm-dialog';
import {Button,Empty,Field,useDialogFocus} from './ui';
import {MediaAttachmentControl} from './media-attachment';

type Review={name:string;context?:string;quote:{en:string;bn:string};rating:number;photo?:string};
type Nav={key:typeof navigationKeys[number];visible:boolean;label:{en:string;bn:string}};
type Row={
 id:string;
 slug:string;
 revision:number;
 sortOrder:number;
 status:string;
 verifiedAt:string|null;
 consentAt:string|null;
 createdAt?:string;
 updatedAt?:string;
 draft:{body:{en:{review?:Review;navigation?:Nav[]}}};
};

type ReviewSortMode='all'|'latest'|'oldest';
type ReviewStatusFilter='all'|'published'|'draft'|'unverified';

type ReviewModalState={
 id?:string;
 revision:number;
 name:string;
 context:string;
 rating:number;
 quote:string;
 photo:string;
 permission:boolean;
 wasVerified:boolean;
 wasPublished:boolean;
 initial:{name:string;context:string;rating:number;quote:string;photo:string};
};

type ReviewFieldErrors={
 name?:string;
 context?:string;
 rating?:string;
 quote?:string;
 permission?:string;
};

const STATUS_LABELS:Record<string,string>={DRAFT:'Draft',PUBLISHED:'Published',ARCHIVED:'Archived'};
const BENGALI_RANGE=/[\u0980-\u09ff]/u;

function clampRating(value:number|undefined):number{
 if(typeof value!=='number'||!Number.isFinite(value))return 5;
 return Math.min(5,Math.max(1,Math.round(value)));
}

function customerInitials(name:string):string{
 const parts=name.trim().replace(/[^\p{L}\p{N}\s]+/gu,' ').split(/\s+/).filter(Boolean);
 if(!parts.length)return 'CR';
 if(parts.length===1)return parts[0].slice(0,2).toUpperCase();
 return `${parts[0][0]}${parts[parts.length-1][0]}`.toUpperCase();
}

function isReviewVerified(row:Pick<Row,'verifiedAt'|'consentAt'>):boolean{
 return Boolean(row.verifiedAt&&row.consentAt);
}

function reviewTimestamp(row:Pick<Row,'createdAt'|'updatedAt'>):number{
 const raw=row.createdAt||row.updatedAt;
 if(!raw)return 0;
 const ms=Date.parse(raw);
 return Number.isFinite(ms)?ms:0;
}

function formatReviewError(err:unknown):string{
 if(err instanceof AdminApiError){
  switch(err.code){
   case 'GENUINE_REVIEW_VERIFICATION_REQUIRED':
    return 'Verify customer permission before publishing this review.';
   case 'GENUINE_CONSENT_EVIDENCE_REQUIRED':
    return 'Confirm customer permission before recording verification.';
   case 'REVIEW_ARCHIVED':
    return 'This review was already deleted. Refreshing the list.';
   case 'CONTENT_NOT_FOUND':
    return 'This review could not be found. Refreshing the list.';
  }
 }
 return formatAdminError(err);
}

function StarGlyph({filled}:{filled:boolean}){
 return (
  <svg viewBox="0 0 20 20" aria-hidden="true" className={filled?'a-review-star is-filled':'a-review-star'}>
   <path d="m10 2.2 2.38 4.83 5.33.77-3.85 3.76.91 5.31L10 14.36l-4.77 2.51.91-5.31L2.29 7.8l5.33-.77L10 2.2Z"/>
  </svg>
 );
}

function StarRatingBadge({rating}:{rating:number}){
 const safe=clampRating(rating);
 return (
  <span className="a-review-stars" role="img" aria-label={`Rated ${safe} out of 5 stars`}>
   {[1,2,3,4,5].map(star=><StarGlyph key={star} filled={star<=safe}/>)}
   <span className="a-review-stars-value" aria-hidden="true">{safe}/5</span>
  </span>
 );
}

function LiveReviews({actor,notify}:{actor:AccessProfile;notify:(s:string)=>void}){
 const confirmAction=useConfirm();
 const rows=useRemote<Row[]>('editorial/reviews');
 const [modal,setModal]=useState<ReviewModalState|null>(null);
 const [fieldErrors,setFieldErrors]=useState<ReviewFieldErrors>({});
 const [modalError,setModalError]=useState('');
 const [modalBusy,setModalBusy]=useState(false);
 const [imageUploading,setImageUploading]=useState(false);
 const [busyRowId,setBusyRowId]=useState<string|null>(null);
 const [sortMode,setSortMode]=useState<ReviewSortMode>('all');
 const [statusFilter,setStatusFilter]=useState<ReviewStatusFilter>('all');
 const modalTitleId=useId();
 const dialog=useDialogFocus(Boolean(modal));

 const canCreate=hasAccess(actor,'content.create');
 const canUpdate=hasAccess(actor,'content.update');
 const canApprove=hasAccess(actor,'content.approve');
 const canPublish=hasAccess(actor,'content.publish');
 const canDelete=hasAccess(actor,'content.archive');

 const list=(rows.data??[]).filter(row=>row.status!=='ARCHIVED');
 const publishedCount=list.filter(row=>row.status==='PUBLISHED').length;
 const unverifiedCount=list.filter(row=>!isReviewVerified(row)).length;

 const filteredList=list.filter(row=>{
  if(statusFilter==='published')return row.status==='PUBLISHED';
  if(statusFilter==='draft')return row.status!=='PUBLISHED';
  if(statusFilter==='unverified')return !isReviewVerified(row);
  return true;
 });
 const visibleList=sortMode==='all'
  ?filteredList
  :[...filteredList].sort((a,b)=>{
   const diff=reviewTimestamp(a)-reviewTimestamp(b);
   return sortMode==='latest'?-diff:diff;
  });
 const isFiltering=sortMode!=='all'||statusFilter!=='all';

 function resetFilters(){
  setSortMode('all');
  setStatusFilter('all');
 }

 async function moveReview(index:number,delta:-1|1){
  const next=list.slice();
  const target=index+delta;
  if(target<0||target>=next.length||isFiltering||busyRowId||modalBusy)return;
  [next[index],next[target]]=[next[target],next[index]];
  const order=new Map(next.map((row,position)=>[row.id,position]));
  const previous=rows.data;
  rows.setData(current=>current?.map(row=>order.has(row.id)?{...row,sortOrder:order.get(row.id)!}:row).sort((a,b)=>{
   const ai=order.get(a.id),bi=order.get(b.id);
   if(ai!==undefined&&bi!==undefined)return ai-bi;
   if(ai!==undefined)return -1;
   if(bi!==undefined)return 1;
   return 0;
  })??null);
  setBusyRowId('__order__');
  try{
   await api('content/reorder','POST',{kind:'review',ids:next.map(row=>row.id)});
   notify('Customer review order saved.');
  }catch(error){
   rows.setData(previous);
   notify(formatReviewError(error));
  }finally{setBusyRowId(null);}
 }

 function hasContentChanged(state:ReviewModalState,next:{name:string;context:string;rating:number;quote:string;photo:string}){
  return (
   next.name.trim()!==state.initial.name||
   next.context.trim()!==state.initial.context||
   next.rating!==state.initial.rating||
   next.quote.trim()!==state.initial.quote||next.photo!==state.initial.photo
  );
 }

 function openNewModal(){
  setFieldErrors({});
  setModalError('');
  setModal({
   revision:0,
   name:'',
   context:'',
   rating:5,
   quote:'',
   photo:'',
   permission:false,
   wasVerified:false,
   wasPublished:false,
   initial:{name:'',context:'',rating:5,quote:'',photo:''},
  });
 }

 function openEditModal(row:Row){
  const existing=row.draft.body.en.review;
  const name=(existing?.name??'').trim();
  const context=(existing?.context??'').trim();
  const rating=clampRating(existing?.rating);
  const quote=(existing?.quote.en??'').trim();
  const photo=existing?.photo??'';
  const verified=isReviewVerified(row);
  setFieldErrors({});
  setModalError('');
  setModal({
   id:row.id,
   revision:row.revision,
   name:existing?.name??'',
   context:existing?.context??'',
   rating,
   quote:existing?.quote.en??'',
   photo,
   permission:verified,
   wasVerified:verified,
   wasPublished:row.status==='PUBLISHED',
   initial:{name,context,rating,quote,photo},
  });
 }

 function closeModal(){
  if(modalBusy||imageUploading)return;
  setModal(null);
  setFieldErrors({});
  setModalError('');
 }

 function updateModalFields(patch:Partial<Pick<ReviewModalState,'name'|'context'|'rating'|'quote'|'photo'>>){
  setModal(current=>{
   if(!current)return null;
   const prevChanged=hasContentChanged(current,current);
   const nextValues={
    name:patch.name??current.name,
    context:patch.context??current.context,
    rating:patch.rating??current.rating,
    quote:patch.quote??current.quote,
    photo:patch.photo??current.photo,
   };
   const nextChanged=hasContentChanged(current,nextValues);
   const resetPermission=current.wasVerified&&!prevChanged&&nextChanged;
   return {
    ...current,
    ...nextValues,
    permission:resetPermission?false:current.permission,
   };
  });
  if(patch.name!==undefined&&fieldErrors.name)setFieldErrors(prev=>({...prev,name:undefined}));
  if(patch.context!==undefined&&fieldErrors.context)setFieldErrors(prev=>({...prev,context:undefined}));
  if(patch.rating!==undefined&&fieldErrors.rating)setFieldErrors(prev=>({...prev,rating:undefined}));
  if(patch.quote!==undefined&&fieldErrors.quote)setFieldErrors(prev=>({...prev,quote:undefined}));
 }

 function validateModal(state:ReviewModalState,publish:boolean):ReviewFieldErrors{
  const errors:ReviewFieldErrors={};
  const trimmedName=state.name.trim();
  const trimmedContext=state.context.trim();
  const trimmedQuote=state.quote.trim();

  if(!trimmedName){
   errors.name='Customer name is required.';
  }else if(trimmedName.length<2){
   errors.name='Enter at least 2 characters for the customer name.';
  }else if(trimmedName.length>160){
   errors.name='Customer name must be 160 characters or fewer.';
  }else if(BENGALI_RANGE.test(trimmedName)){
   errors.name='Enter the customer name in English.';
  }

  if(trimmedContext.length>160){
   errors.context='Location or role must be 160 characters or fewer.';
  }else if(BENGALI_RANGE.test(trimmedContext)){
   errors.context='Enter location or role details in English.';
  }

  if(!Number.isInteger(state.rating)||state.rating<1||state.rating>5){
   errors.rating='Select a star rating between 1 and 5.';
  }

  if(!trimmedQuote){
   errors.quote='Review details are required.';
  }else if(trimmedQuote.length>3000){
   errors.quote='Review details must be 3,000 characters or fewer.';
  }else if(BENGALI_RANGE.test(trimmedQuote)){
   errors.quote='Enter review details in English.';
  }

  if(publish&&!state.permission){
   errors.permission='Confirm customer permission before publishing, or click Save to keep as a draft.';
  }
  return errors;
 }

 async function submitModal(publish:boolean){
  if(!modal||modalBusy||imageUploading)return;
  const errors=validateModal(modal,publish);
  if(Object.keys(errors).length>0){
   setFieldErrors(errors);
   setModalError('');
   return;
  }

  setModalBusy(true);
  setFieldErrors({});
  setModalError('');
  try{
   const trimmedContext=modal.context.trim();
   await api('editorial/reviews','POST',{
    action:'save',
    ...(modal.id?{id:modal.id}:{}),
    revision:modal.revision,
    review:{
     name:modal.name.trim(),
     ...(trimmedContext?{context:trimmedContext}:{}),
     rating:modal.rating,
     quote:{en:modal.quote.trim(),bn:''},
     ...(modal.photo?{photo:modal.photo}:{}),
    },
    consent:modal.permission,
    publish,
   });
   rows.reload();
   setModal(null);
   notify(
    publish
     ?'Review saved and published on the homepage.'
     :modal.wasPublished&&!modal.permission
      ?'Changes saved as draft. Re-verify customer permission before publishing.'
      :'Customer review saved.',
   );
  }catch(err){
   if(err instanceof AdminApiError&&(err.code==='STALE_REVISION'||err.code==='REVIEW_ARCHIVED'||err.code==='CONTENT_NOT_FOUND')){
    rows.reload();
   }
   setModalError(formatReviewError(err));
  }finally{
   setModalBusy(false);
  }
 }

 async function runRowAction(row:Row,act:'verify'|'publish'|'unpublish'|'delete',successMessage:string){
  setBusyRowId(row.id);
  try{
   await api('editorial/reviews','POST',{
    action:act,
    id:row.id,
    revision:row.revision,
    ...(act==='verify'?{consent:true,genuine:true,evidence:'Confirmed customer permission in Admin Reviews'}:{}),
   });
   rows.reload();
   notify(successMessage);
  }catch(err){
   if(err instanceof AdminApiError&&(err.code==='STALE_REVISION'||err.code==='REVIEW_ARCHIVED'||err.code==='CONTENT_NOT_FOUND')){
    rows.reload();
   }
   notify(formatReviewError(err));
  }finally{
   setBusyRowId(null);
  }
 }

 function handleVerifyClick(row:Row){
  const name=row.draft.body.en.review?.name?.trim()||'this customer';
  confirmAction({
   title:'Verify customer permission?',
   message:`Confirm that ${name} is a genuine customer and gave permission to publish this review on the homepage.`,
   confirmLabel:'Verify permission',
   onConfirm:()=>runRowAction(row,'verify','Customer permission verified. You can now publish this review.'),
  });
 }

 function handlePublishToggle(row:Row){
  const isPublished=row.status==='PUBLISHED';
  const name=row.draft.body.en.review?.name?.trim()||'this customer';
  if(!isPublished&&!isReviewVerified(row)){
   notify('Verify customer permission before publishing this review.');
   return;
  }
  confirmAction({
   title:isPublished?'Unpublish review?':'Publish review?',
   message:isPublished
    ?`Unpublish the review from ${name}? It will be hidden from the homepage and kept as a draft.`
    :`Publish the verified review from ${name} on the public homepage?`,
   confirmLabel:isPublished?'Unpublish':'Publish',
   variant:isPublished?'danger':'primary',
   onConfirm:()=>runRowAction(
    row,
    isPublished?'unpublish':'publish',
    isPublished?'Review unpublished from the homepage.':'Review published on the homepage.',
   ),
  });
 }

 function handleDeleteClick(row:Row){
  const name=row.draft.body.en.review?.name?.trim()||'this customer';
  const isPublished=row.status==='PUBLISHED';
  confirmAction({
   title:'Delete customer review?',
   message:isPublished
    ?`Delete the published review from ${name}? It will be removed from the homepage and deleted from this list.`
    :`Delete the draft review from ${name}? This will remove it from Customer Reviews.`,
   confirmLabel:'Delete',
   variant:'danger',
   onConfirm:()=>runRowAction(row,'delete','Customer review deleted.'),
  });
 }

 const modalContentChanged=modal?hasContentChanged(modal,modal):false;
 const modalUnchangedVerified=Boolean(modal&&modal.wasVerified&&!modalContentChanged);
 const canVerifyInModal=canApprove||modalUnchangedVerified;
 const canSaveModal=modal?(modal.id?canUpdate:canCreate):false;
 const canPublishInModal=Boolean(modal&&canSaveModal&&canPublish&&canVerifyInModal);

 return (
  <>
   <section className="a-panel a-reviews-panel">
    <header className="a-panel-header a-reviews-header a-portfolio-panel-actions">
     {canCreate&&(
      <Button disabled={Boolean(busyRowId)||modalBusy} onClick={openNewModal}>
       <Icon name="plus"/>
       New review
      </Button>
     )}
    </header>

    {list.length>0&&(
     <div className="a-reviews-summary" aria-label="Customer reviews summary">
      <div className="a-reviews-stat">
       <span>Total reviews</span>
       <strong>{list.length}</strong>
      </div>
      <div className="a-reviews-stat">
       <span>Published on homepage</span>
       <strong>{publishedCount}</strong>
      </div>
      <div className="a-reviews-stat">
       <span>Drafts</span>
       <strong>{list.length-publishedCount}</strong>
      </div>
      <div className="a-reviews-stat">
       <span>Verification required</span>
       <strong>{unverifiedCount}</strong>
      </div>
     </div>
    )}

    {list.length>0&&(
     <div className="a-reviews-toolbar" aria-label="Filter and sort customer reviews">
      <div className="a-reviews-sort-group" role="group" aria-label="Sort reviews by date">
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
         Showing {visibleList.length} of {list.length}
        </span>
       )}
       <label className="a-reviews-status-filter">
        <span className="a-sr">Filter by status</span>
        <select
         name="reviewStatusFilter"
         value={statusFilter}
         onChange={event=>setStatusFilter(event.target.value as ReviewStatusFilter)}
        >
         <option value="all">All statuses</option>
         <option value="published">Published</option>
         <option value="draft">Drafts</option>
         <option value="unverified">Verification required</option>
        </select>
       </label>
      </div>
     </div>
    )}

    <div className="a-panel-body a-reviews-body">
     {rows.error&&(
      <div role="alert" className="a-reviews-alert">
       <p>{rows.error}</p>
       <Button secondary onClick={rows.reload}>Try again</Button>
      </div>
     )}

     {rows.loading&&!rows.data&&(
      <p role="status" className="a-support">Loading customer reviews…</p>
     )}

     {!rows.loading&&!rows.error&&list.length===0&&(
      <Empty
       icon="clipboard"
       title="No customer reviews yet"
       action={canCreate?<Button onClick={openNewModal}><Icon name="plus"/>New review</Button>:undefined}
      >
       Add verified customer feedback to display in the Customer Reviews section on the homepage.
      </Empty>
     )}

     {!rows.loading&&!rows.error&&list.length>0&&visibleList.length===0&&(
      <Empty
       icon="search"
       title="No matching reviews"
       action={<Button secondary onClick={resetFilters}>Show all reviews</Button>}
      >
       No customer reviews match the current filter.
      </Empty>
     )}

     {visibleList.length>0&&(
      <div className="a-reviews-list a-portfolio-row-list">
       {visibleList.map((row,index)=>{
        const data=row.draft.body.en.review;
        const customerName=data?.name?.trim()||'Unnamed customer';
        const context=data?.context?.trim()||'';
        const quote=data?.quote.en?.trim()||'';
        const rating=clampRating(data?.rating);
        const isPublished=row.status==='PUBLISHED';
        const isVerified=isReviewVerified(row);
        const rowBusy=busyRowId===row.id;

        return (
         <article
          key={row.id}
          className={`a-review-card a-executive-row ${isPublished?'is-published':'is-draft'}`}
          aria-label={`Review from ${customerName}`}
         >
          <div className="a-review-card-media">
           {data?.photo?<Image src={data.photo} alt="" width={56} height={56} unoptimized className="a-review-photo"/>:<span className="a-review-avatar" aria-hidden="true">{customerInitials(customerName)}</span>}
          </div>
          <div className="a-review-card-main">
           <div className="a-review-title-line">
            <h3>{customerName}</h3>
            <div className="a-review-badges">
             <StarRatingBadge rating={rating}/>
             <span className={`a-status-label ${isPublished?'status-good':'status-muted'}`}>{isPublished?'Published':'Draft'}</span>
             <span className={`a-status-label ${isVerified?'status-brass':'status-warn'}`}>{isVerified?'Verified':'Verification required'}</span>
            </div>
           </div>
           <p className="a-review-meta">{[context,`${rating} stars`].filter(Boolean).join(' · ')}</p>
           {quote&&<p className="a-review-summary">{quote}</p>}
          </div>
          <div className="a-register-actions a-review-actions">
            <Button
             secondary
             disabled={rowBusy||!canUpdate}
             onClick={()=>openEditModal(row)}
            >
             Edit
            </Button>
            <Button
             secondary
             disabled={rowBusy||isVerified||!canApprove}
             onClick={()=>handleVerifyClick(row)}
            >
             Verify permission
            </Button>
            <Button
             secondary={isPublished}
             disabled={rowBusy||(!isPublished&&!isVerified)||!canPublish}
             onClick={()=>handlePublishToggle(row)}
            >
             {isPublished?'Unpublish':'Publish'}
            </Button>
            <Button secondary disabled={isFiltering||Boolean(busyRowId)||index===0||!canUpdate} aria-label={`Move review from ${customerName} up`} onClick={()=>void moveReview(index,-1)}>↑</Button>
            <Button secondary disabled={isFiltering||Boolean(busyRowId)||index===visibleList.length-1||!canUpdate} aria-label={`Move review from ${customerName} down`} onClick={()=>void moveReview(index,1)}>↓</Button>
            <Button
             secondary
             danger
             disabled={rowBusy||!canDelete}
             onClick={()=>handleDeleteClick(row)}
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

   {modal&&(
    <div
     className="a-modal-backdrop"
     onClick={event=>{
      if(event.target===event.currentTarget&&!modalBusy&&!imageUploading)closeModal();
     }}
    >
     <section
      {...dialog}
      className="a-modal a-review-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby={modalTitleId}
      onKeyDown={event=>{
       dialog.onKeyDown(event);
       if(event.key==='Escape'&&!modalBusy&&!imageUploading){
        event.stopPropagation();
        closeModal();
       }
      }}
     >
      <header>
       <h2 id={modalTitleId}>{modal.id?'Edit customer review':'New customer review'}</h2>
       <button
        type="button"
        className="a-button a-button-secondary a-review-modal-close"
        aria-label="Close dialog"
        disabled={modalBusy||imageUploading}
        onClick={closeModal}
       >
        <Icon name="close"/>
       </button>
      </header>

      <form
       noValidate
       onSubmit={(event:FormEvent)=>{
        event.preventDefault();
        void submitModal(false);
       }}
      >
       <div className="a-form-grid a-review-form-grid">
        <Field label="Customer name *">
         <input
          name="reviewCustomerName"
          required
          maxLength={160}
          placeholder="e.g. Tanvir Rahman"
          aria-invalid={Boolean(fieldErrors.name)}
          value={modal.name}
          onChange={event=>updateModalFields({name:event.target.value})}
         />
         {fieldErrors.name&&<small role="alert" className="a-review-field-error">{fieldErrors.name}</small>}
        </Field>

        <Field label="Location / role / context">
         <input
          name="reviewContext"
          maxLength={160}
          placeholder="e.g. Homeowner, Gulshan"
          aria-invalid={Boolean(fieldErrors.context)}
          value={modal.context}
          onChange={event=>updateModalFields({context:event.target.value})}
         />
         {fieldErrors.context&&<small role="alert" className="a-review-field-error">{fieldErrors.context}</small>}
        </Field>

        <MediaAttachmentControl label="Reviewer photo (optional)" src={modal.photo} actor={actor}
         onChange={image=>updateModalFields({photo:image?.src??''})} disabled={modalBusy} instantPreview onUploadingChange={setImageUploading}/>

        <fieldset className="a-field a-wide a-review-rating-fieldset">
         <legend>Rating *</legend>
         <div className="a-review-rating-picker" role="radiogroup" aria-label="Star rating">
          {[1,2,3,4,5].map(star=>{
           const active=star<=modal.rating;
           const selected=star===modal.rating;
           return (
            <label
             key={star}
             className={`a-review-star-option ${active?'is-active':''} ${selected?'is-selected':''}`}
             title={`${star} ${star===1?'star':'stars'}`}
            >
             <input
              type="radio"
              name="reviewRating"
              className="a-sr"
              value={star}
              checked={selected}
              onChange={()=>updateModalFields({rating:star})}
             />
             <StarGlyph filled={active}/>
             <span className="a-sr">{star} {star===1?'star':'stars'}</span>
            </label>
           );
          })}
          <span className="a-review-rating-text" aria-live="polite">
           {modal.rating} out of 5 stars
          </span>
         </div>
         {fieldErrors.rating&&<small role="alert" className="a-review-field-error">{fieldErrors.rating}</small>}
        </fieldset>

        <Field label="Review details *" wide>
         <textarea
          name="reviewDetails"
          required
          rows={4}
          maxLength={3000}
          placeholder="Enter the customer's genuine review…"
          aria-invalid={Boolean(fieldErrors.quote)}
          value={modal.quote}
          onChange={event=>updateModalFields({quote:event.target.value})}
         />
         <div className="a-review-field-meta">
          {fieldErrors.quote
           ?<small role="alert" className="a-review-field-error">{fieldErrors.quote}</small>
           :<small className="a-support">Shown verbatim on the homepage when published.</small>}
          <small className="a-review-char-count">{modal.quote.length}/3000</small>
         </div>
        </Field>

        <div className="a-wide a-review-consent-box">
         <label className="a-review-consent-label">
          <input
           type="checkbox"
           name="reviewPermission"
           checked={modal.permission}
           disabled={modalBusy||(!canApprove&&!modalUnchangedVerified)}
           onChange={event=>{
            const checked=event.target.checked;
            setModal(current=>current?{...current,permission:checked}:null);
            if(fieldErrors.permission)setFieldErrors(prev=>({...prev,permission:undefined}));
           }}
          />
          <span>
           <strong>Customer permission verified</strong>
           <small>
            Confirm this is a genuine customer review and the customer gave permission to publish it on the website.
           </small>
          </span>
         </label>

         {modal.wasVerified&&modalContentChanged&&!modal.permission&&(
          <p className="a-review-reverify-note" role="status">
           {modal.wasPublished
            ?'Editing a published review resets verification. Re-confirm customer permission to publish immediately, or click Save to keep it as a draft.'
            :'Review details changed. Re-confirm customer permission before publishing.'}
          </p>
         )}

         {!canApprove&&!modalUnchangedVerified&&(
          <p className="a-support">
           Save your draft first; an administrator with approval access can verify customer permission before publishing.
          </p>
         )}

         {fieldErrors.permission&&(
          <small role="alert" className="a-review-field-error">{fieldErrors.permission}</small>
         )}
        </div>
       </div>

       {modalError&&(
        <p role="alert" className="a-validation a-review-modal-error">
         {modalError}
        </p>
       )}

       <footer className="a-modal-footer a-review-modal-footer">
        <Button secondary disabled={modalBusy||imageUploading} onClick={closeModal}>
         Cancel
        </Button>
        <button
         type="submit"
         className={`a-button ${canPublish?'a-button-secondary':''}`}
         disabled={modalBusy||imageUploading||!canSaveModal}
        >
         {modalBusy?'Saving…':'Save'}
        </button>
        {canPublish&&(
         <button
          type="button"
          className="a-button"
          disabled={modalBusy||imageUploading||!modal.permission||!canPublishInModal}
          title={!modal.permission?'Check customer permission to enable Save & Publish':undefined}
          onClick={()=>void submitModal(true)}
         >
          {modalBusy?'Publishing…':'Save & Publish'}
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

export function LiveEditorial({actor,section,notify}:{actor:AccessProfile;section:'reviews'|'navigation';notify:(s:string)=>void}){
 const confirmAction=useConfirm();
 const rows=useRemote<Row[]>(section==='navigation'?'editorial/navigation':null);
 const [nav,setNav]=useState<Nav[]|null>(null);
 const [navEditor,setNavEditor]=useState<Nav|null>(null);
 const [busy,setBusy]=useState(false);
 const navTitleId=useId();
 const navDialog=useDialogFocus(Boolean(navEditor));

 if(section==='reviews'){
  return <LiveReviews actor={actor} notify={notify}/>;
 }

 const current=rows.data?.[0];
 const links=nav||current?.draft.body.en.navigation||navigationKeys.map(key=>({key,visible:true,label:{en:'',bn:''}}));
 const linkPaths:Record<Nav['key'],string>={home:'/',products:'/products',services:'/services',projects:'/our-works',about:'/about',careers:'/careers',contact:'/contact'};

 function updateNavigationLink(next:Nav){
  setNav(links.map(link=>link.key===next.key?next:link));
  setNavEditor(null);
 }

 function addNavigationLink(){
  const hidden=links.find(link=>!link.visible);
  if(hidden)setNavEditor({...hidden,visible:true});
 }

 async function action(act:'save'|'publish',row?:Row){
  setBusy(true);
  try{
   const target=row||current||null;
   await api('editorial/navigation','POST',{
    action:act,
    revision:target?.revision||0,
    ...(target?{id:target.id}:{}),
    ...(act==='save'?{navigation:links}:{}),
   });
   rows.reload();
   setNav(null);
   notify('Changes saved successfully.');
  }catch(e){
   notify(formatAdminError(e));
  }finally{
   setBusy(false);
  }
 }

 function moveLink(key:Nav['key'],delta:number){
  const isExplore=['home','products','services','projects','careers','contact'].includes(key);
  const groupLinks=links.filter(link=>isExplore?['home','products','services','projects','careers','contact'].includes(link.key):['about'].includes(link.key));
  const position=groupLinks.findIndex(link=>link.key===key),target=groupLinks[position+delta];
  if(position<0||!target)return;
  const next=[...links],from=links.findIndex(link=>link.key===key),to=links.findIndex(link=>link.key===target.key);
  [next[from],next[to]]=[next[to],next[from]];
  setNav(next);
 }

 return <>
  <section className="a-panel a-panel-pad">
   <div className="a-info-sections-header"><div><h2>Website Navigation</h2><p className="a-support">Manage approved destinations and labels. Routes are fixed; Home and Contact remain visible. Legal footer links are currently fixed in the storefront.</p></div><Button disabled={busy||rows.loading||!links.some(link=>!link.visible)||!hasAccess(actor,'content.update')} onClick={addNavigationLink}><Icon name="plus"/>Add Link</Button></div>
   {rows.error&&<p role="alert">{rows.error}</p>}{rows.loading&&<p role="status">Loading…</p>}
   {(['Explore','Company & Policies'] as const).map((group,groupIndex)=><section className="a-footer-nav-group" key={group} aria-label={group}>
    <h3>{group}</h3>
    <div className="a-info-section-list">{links.filter(link=>groupIndex===0?['home','products','services','projects','careers','contact'].includes(link.key):['about'].includes(link.key)).map(link=>{
     const groupLinks=links.filter(item=>groupIndex===0?['home','products','services','projects','careers','contact'].includes(item.key):['about'].includes(item.key));
     const groupPosition=groupLinks.findIndex(item=>item.key===link.key);
     return <article className="a-info-section-row" key={link.key}>
      <div className="a-info-section-media"><span className="a-footer-nav-initials" aria-hidden="true">{link.key.slice(0,2).toUpperCase()}</span></div>
      <div className="a-info-section-main"><div className="a-info-section-title"><strong>{link.label.en.trim()||link.key.replace(/-/g,' ').replace(/^./,letter=>letter.toUpperCase())}</strong><span className={link.visible?'a-status-label status-good':'a-status-label status-muted'}>{link.visible?'Visible':'Hidden'}</span></div><p className="a-work-meta">{linkPaths[link.key]}</p></div>
      <div className="a-info-section-actions"><Button secondary disabled={groupPosition===0||busy||!hasAccess(actor,'content.update')} aria-label={`Move ${link.key} up`} onClick={()=>moveLink(link.key,-1)}>↑</Button><Button secondary disabled={groupPosition===groupLinks.length-1||busy||!hasAccess(actor,'content.update')} aria-label={`Move ${link.key} down`} onClick={()=>moveLink(link.key,1)}>↓</Button><Button secondary disabled={busy||!hasAccess(actor,'content.update')} onClick={()=>setNavEditor({...link})}>Edit</Button><Button secondary danger disabled={busy||['home','contact'].includes(link.key)||!hasAccess(actor,'content.update')} onClick={()=>setNav(links.map(item=>item.key===link.key?{...item,visible:false}:item))}>Delete</Button></div>
     </article>;
    })}</div>
   </section>)}
   <div className="a-register-actions"><Button disabled={busy||rows.loading||!hasAccess(actor,current?'content.update':'content.create')} onClick={()=>void action('save')}>Save Draft</Button>{current&&<Button secondary disabled={busy||!!nav||!hasAccess(actor,'content.publish')} onClick={()=>confirmAction({title:'Publish navigation?',message:'Are you sure you want to publish these navigation changes to the live website?',confirmLabel:'Publish',onConfirm:()=>action('publish',current)})}>Publish</Button>}</div>
   {current&&<p className="a-support">{STATUS_LABELS[current.status]||current.status}</p>}
  </section>
  {navEditor&&typeof document!=='undefined'&&createPortal(<div className="a-modal-backdrop" onClick={event=>{if(event.target===event.currentTarget)setNavEditor(null);}}><section {...navDialog} className="a-modal a-modal-small" role="dialog" aria-modal="true" aria-labelledby={navTitleId} onKeyDown={event=>{navDialog.onKeyDown(event);if(event.key==='Escape'){event.stopPropagation();setNavEditor(null);}}}>
   <header><h2 id={navTitleId}>Edit {navEditor.label.en.trim()||navEditor.key.replace(/-/g,' ')}</h2><button type="button" className="a-button a-button-secondary a-review-modal-close" aria-label="Close dialog" onClick={()=>setNavEditor(null)}><Icon name="close"/></button></header>
   <div className="a-info-section-modal-body a-form-grid"><Field label="Link label"><input name="navigationLinkLabel" maxLength={60} value={navEditor.label.en} onChange={event=>setNavEditor({...navEditor,label:{...navEditor.label,en:event.target.value}})}/></Field><Field label="Destination"><input name="navigationLinkPath" value={linkPaths[navEditor.key]} readOnly/></Field><Field label="Visibility"><select name="navigationLinkVisibility" value={String(navEditor.visible)} disabled={['home','contact'].includes(navEditor.key)} onChange={event=>setNavEditor({...navEditor,visible:event.target.value==='true'})}><option value="true">Visible</option><option value="false">Hidden</option></select></Field></div>
   <footer className="a-modal-footer"><Button secondary onClick={()=>setNavEditor(null)}>Cancel</Button><Button disabled={!hasAccess(actor,'content.update')} onClick={()=>updateNavigationLink(navEditor)}>Save link</Button></footer>
  </section></div>,document.body)}
 </>;
}
