"use client";
import {useState,type FormEvent} from 'react';
import {hasAccess,type AccessProfile} from '@/lib/business/access';
import {formatAdminError} from '@/lib/admin/format-error';
import {api,useRemote} from './live-api';
import {useConfirm} from './confirm-dialog';
import {Button,Field,useDialogFocus} from './ui';
type Review={name:string;quote:{en:string;bn:string};rating:number};
type Row={id:string;slug:string;revision:number;status:string;verifiedAt:string|null;consentAt:string|null;draft:{body:{en:{review?:Review}}}|null};
type Errors=Partial<Record<'name'|'text'|'evidence'|'consent'|'genuine',string>>;
const EMPTY:Review={name:'',quote:{en:'',bn:''},rating:5};
const stars=(n:number)=>'★'.repeat(n)+'☆'.repeat(5-n);
const slugFor=(name:string)=>`${name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60)||'review'}-${Date.now().toString(36)}`;
function validate(review:Review,publish:boolean,proof:{evidence:string;consent:boolean;genuine:boolean}):Errors{
 const errors:Errors={};
 if(review.name.trim().length<2)errors.name='Enter the customer’s name (at least 2 characters).';
 if(review.quote.en.trim().length<10)errors.text='Enter the review text (at least 10 characters).';
 if(publish){
  if(proof.evidence.trim().length<5)errors.evidence='Say where the customer’s permission came from (at least 5 characters), for example “WhatsApp message, 12 Dec 2026”.';
  if(!proof.consent)errors.consent='Confirm that the customer gave permission to publish this review.';
  if(!proof.genuine)errors.genuine='Confirm that this is a genuine customer review.';
 }
 return errors;
}
export function LiveReviews({actor,notify}:{actor:AccessProfile;notify:(s:string)=>void}){
 const confirmAction=useConfirm(),rows=useRemote<Row[]>('editorial/reviews');
 const [open,setOpen]=useState(false),[selected,setSelected]=useState<Row|null>(null),[review,setReview]=useState<Review>(EMPTY),[evidence,setEvidence]=useState(''),[consent,setConsent]=useState(false),[genuine,setGenuine]=useState(false),[errors,setErrors]=useState<Errors>({}),[formError,setFormError]=useState(''),[busy,setBusy]=useState(false);
 const dialog=useDialogFocus(open);
 const canCreate=hasAccess(actor,'content.create'),canUpdate=hasAccess(actor,'content.update'),canPublish=hasAccess(actor,'content.publish')&&hasAccess(actor,'content.approve');
 const list=rows.data||[],live=list.filter(r=>r.status==='PUBLISHED').length;
 function openForm(row?:Row){
  setSelected(row||null);setReview(row?.draft?.body.en.review?{...row.draft.body.en.review,quote:{en:row.draft.body.en.review.quote.en,bn:row.draft.body.en.review.quote.bn||''}}:EMPTY);
  setEvidence('');setConsent(false);setGenuine(false);setErrors({});setFormError('');setOpen(true);
 }
 function close(){if(!busy)setOpen(false);}
 async function submit(publish:boolean){
  if(busy)return;
  const found=validate(review,publish,{evidence,consent,genuine});setErrors(found);
  if(Object.keys(found).length){setFormError('Some details are missing. Please complete the highlighted fields.');return;}
  setBusy(true);setFormError('');
  try{
   await api('editorial/reviews','POST',{action:publish?'savePublish':'save',revision:selected?.revision||0,...(selected?{id:selected.id}:{}),slug:selected?.slug||slugFor(review.name),review:{name:review.name.trim(),quote:{en:review.quote.en.trim(),bn:review.quote.bn.trim()},rating:review.rating},...(publish?{consent:true,genuine:true,evidence:evidence.trim()}:{})});
   rows.reload();setOpen(false);setSelected(null);
   notify(publish?'Review published — it is now live in the “Client reviews” section of the homepage.':'Review draft saved. It is not visible on the website until you publish it.');
  }catch(e){setFormError(formatAdminError(e));}finally{setBusy(false);}
 }
 function toggle(row:Row){
  const live=row.status==='PUBLISHED',who=row.draft?.body.en.review?.name||'this customer';
  confirmAction({title:live?'Unpublish review?':'Publish review?',message:live?`The review from ${who} will be removed from the homepage.`:`The review from ${who} will appear on the homepage “Client reviews” section.`,confirmLabel:live?'Unpublish':'Publish',variant:live?'danger':'primary',onConfirm:async()=>{
   setBusy(true);try{await api('editorial/reviews','POST',{action:live?'unpublish':'publish',id:row.id,revision:row.revision});rows.reload();notify(live?'Review unpublished.':'Review published — it is now live on the homepage.');}catch(e){notify(formatAdminError(e));}finally{setBusy(false);}
  }});
 }
 const err=(key:keyof Errors)=>errors[key]?<p className="a-validation" role="alert">{errors[key]}</p>:null;
 return <section className="a-panel a-panel-pad"><h2>Customer Reviews</h2>
  <p className="a-support">Add genuine reviews with the customer’s permission. A published review appears automatically in the “Client reviews” section of the homepage{rows.data?` · ${live} live, ${list.length-live} not published`:''}.</p>
  {canCreate&&<div className="a-register-actions"><Button onClick={()=>openForm()}>Add review</Button></div>}
  {rows.error&&<p role="alert" className="a-validation">{rows.error}</p>}{rows.loading&&<p role="status" className="a-support">Loading reviews…</p>}
  {list.map(row=>{const r=row.draft?.body.en.review,verified=!!(row.verifiedAt&&row.consentAt),published=row.status==='PUBLISHED';return <article key={row.id}>
   <h3>{r?.name||row.slug} <span className={`a-status-label ${published?'status-good':verified?'status-brass':'status-warn'}`}>{published?'Live on homepage':verified?'Ready to publish':'Draft · needs permission check'}</span></h3>
   {r&&<p aria-label={`${r.rating} out of 5 stars`} className="a-stars" role="img">{stars(r.rating)}</p>}
   {r&&<blockquote>{r.quote.en}</blockquote>}{r?.quote.bn&&<blockquote lang="bn">{r.quote.bn}</blockquote>}
   <div className="a-register-actions"><Button secondary disabled={!canUpdate||busy} onClick={()=>openForm(row)}>{!published&&!verified&&canPublish?'Verify & publish':'Edit'}</Button>{(published||verified)&&<Button secondary disabled={busy||!hasAccess(actor,'content.publish')} onClick={()=>toggle(row)}>{published?'Unpublish':'Publish'}</Button>}</div>
  </article>;})}
  {!rows.loading&&!list.length&&!rows.error&&<p className="a-support">No customer reviews yet. Use “Add review” to create the first one.</p>}
  {open&&<div className="a-modal-backdrop"><section {...dialog} onKeyDown={e=>{dialog.onKeyDown(e);if(e.key==='Escape')close();}} className="a-modal" role="dialog" aria-modal="true" aria-labelledby="live-review-title">
   <header><h2 id="live-review-title">{selected?'Edit review':'Add customer review'}</h2><Button secondary disabled={busy} onClick={close}>Close</Button></header>
   <form noValidate onSubmit={(e:FormEvent)=>{e.preventDefault();void submit(canPublish);}}>
    <div className="a-form-grid">
     <div className="a-wide"><Field label="Customer name *"><input name="reviewCustomerName" required maxLength={160} placeholder="e.g. Tanvir Rahman" aria-invalid={!!errors.name} value={review.name} onChange={e=>{setReview({...review,name:e.target.value});setErrors({...errors,name:undefined});}}/></Field>{err('name')}</div>
     <div className="a-wide"><span className="a-field"><span id="review-rating-label">Rating *</span><span role="radiogroup" aria-labelledby="review-rating-label" className="a-stars-input">{[1,2,3,4,5].map(n=><button key={n} type="button" role="radio" aria-checked={review.rating===n} aria-label={`${n} star${n>1?'s':''}`} className={n<=review.rating?'is-on':''} onClick={()=>setReview({...review,rating:n})}>★</button>)}<span className="a-support">{review.rating} / 5</span></span></span></div>
     <div className="a-wide"><Field label="Review (English) *"><textarea name="review-text-en" required rows={4} maxLength={3000} placeholder="Enter the customer’s review…" aria-invalid={!!errors.text} value={review.quote.en} onChange={e=>{setReview({...review,quote:{...review.quote,en:e.target.value}});setErrors({...errors,text:undefined});}}/></Field><span className="a-support">{review.quote.en.trim().length}/3000</span>{err('text')}</div>
     <div className="a-wide"><Field label="Review (Bangla) · optional"><textarea name="review-text-bn" rows={3} maxLength={3000} lang="bn" placeholder="বাংলা সাইটে দেখাতে চাইলে এখানে লিখুন; খালি রাখলে ইংরেজি রিভিউ দেখানো হবে।" value={review.quote.bn} onChange={e=>setReview({...review,quote:{...review.quote,bn:e.target.value}})}/></Field></div>
     {canPublish&&<fieldset className="a-wide" style={{border:'1px solid var(--a-border)',borderRadius:8,padding:'12px 14px'}}><legend>Customer permission (required to publish)</legend>
      <Field label="Where did the permission come from? *"><input name="reviewEvidence" maxLength={1000} placeholder="e.g. WhatsApp confirmation on 12 Dec 2026" aria-invalid={!!errors.evidence} value={evidence} onChange={e=>{setEvidence(e.target.value);setErrors({...errors,evidence:undefined});}}/></Field>{err('evidence')}
      <label><input name="reviewConsent" type="checkbox" checked={consent} onChange={e=>{setConsent(e.target.checked);setErrors({...errors,consent:undefined});}}/> The customer gave permission to publish this review</label>{err('consent')}
      <label><input name="reviewGenuine" type="checkbox" checked={genuine} onChange={e=>{setGenuine(e.target.checked);setErrors({...errors,genuine:undefined});}}/> This is a genuine customer review</label>{err('genuine')}
     </fieldset>}
     {selected?.status==='PUBLISHED'&&<p className="a-support a-wide">This review is live. Saving a change takes it offline until it is published again — use “Save &amp; publish” to keep it live with your changes.</p>}
     {formError&&<p role="alert" className="a-validation a-wide">{formError}</p>}
    </div>
    <footer className="a-modal-footer"><Button secondary disabled={busy} onClick={close}>Cancel</Button>{(selected?canUpdate:canCreate)&&<Button secondary disabled={busy} onClick={()=>void submit(false)}>{busy?'Saving…':'Save draft'}</Button>}{canPublish&&<Button disabled={busy} onClick={()=>void submit(true)}>{busy?'Publishing…':'Save & publish to homepage'}</Button>}</footer>
   </form>
  </section></div>}
 </section>;
}
