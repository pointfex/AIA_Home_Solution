/** @jsxRuntime classic */
/** @jsx React.createElement */
"use client";
declare global {
 namespace JSX { interface IntrinsicElements { [elementName: string]: any } }
}
import * as React from 'react';
import {useState,type ChangeEvent,type FormEvent} from 'react';
import {hasAccess,type AccessProfile} from '@/lib/business/access';
import {formatAdminError,validateSlugField} from '@/lib/admin/format-error';
import {navigationKeys} from '@/lib/navigation';
import {api,useRemote} from './live-api';
import {useConfirm} from './confirm-dialog';
import {Button,Field} from './ui';

interface ReviewQuote{
 en:string;
 bn:string;
}

interface Review{
 name:string;
 companyName:string;
 quote:ReviewQuote;
 rating:number;
}

interface Nav{
 key:typeof navigationKeys[number];
 visible:boolean;
 label:{en:string;bn:string};
}

interface EditorialDraft{
 body:{en:{review?:Review;navigation?:Nav[]}};
}

interface Row{
 id:string;
 slug:string;
 revision:number;
 status:string;
 verifiedAt:string|null;
 consentAt:string|null;
 draft:EditorialDraft;
}

interface LiveEditorialProps{
 actor:AccessProfile;
 section:'reviews'|'navigation';
 notify:(s:string)=>void;
}

type EditorialAction='save'|'verify'|'publish'|'unpublish';

const emptyReview=():Review=>({name:'',companyName:'',quote:{en:'',bn:''},rating:5});
const STATUS_LABELS:Record<string,string>={DRAFT:'Draft',PUBLISHED:'Published',ARCHIVED:'Archived'};

export function LiveEditorial({actor,section,notify}:LiveEditorialProps){
 const confirmAction=useConfirm();
 const rows=useRemote<Row[]>('editorial/'+section);
 const [selected,setSelected]=useState<Row|null>(null);
 const [review,setReview]=useState<Review>(emptyReview);
 const [slug,setSlug]=useState<string>('');
 const [nav,setNav]=useState<Nav[]|null>(null);
 const [editing,setEditing]=useState<boolean>(false);
 const [formError,setFormError]=useState<string>('');
 const [busy,setBusy]=useState<boolean>(false);
 const [evidence,setEvidence]=useState<string>('');
 const [consent,setConsent]=useState<boolean>(false);
 const [genuine,setGenuine]=useState<boolean>(false);
 const current:Row|undefined=rows.data?.[0];
 const links:Nav[]=nav||current?.draft.body.en.navigation||navigationKeys.map(key=>({key,visible:true,label:{en:'',bn:''}}));

 async function action(act:EditorialAction,row?:Row):Promise<void>{
  if(act==='save'&&section==='reviews'){
   const slugError:string|null=validateSlugField(slug,'rahman-family-dhaka');
   if(slugError){setFormError(slugError);return;}
   if(review.name.trim().length<2){setFormError('Customer Name must contain at least 2 characters.');return;}
   if(review.companyName.trim().length<2){setFormError('Company Name must contain at least 2 characters.');return;}
   if(review.quote.en.trim().length<10){setFormError('Review Details must contain at least 10 characters.');return;}
  }
  setBusy(true);setFormError('');
  try{
   const target:Row|null=row||selected||(section==='navigation'?current||null:null);
   await api('editorial/'+section,'POST',{
    action:act,revision:target?.revision||0,...(target?{id:target.id}:{}),
    ...(act==='save'?section==='reviews'?{slug:slug.trim(),review}:{navigation:links}:{}),
    ...(act==='verify'?{evidence,consent,genuine}:{})
   });
   rows.reload();setEditing(false);setSelected(null);setNav(null);setConsent(false);setGenuine(false);setEvidence('');
   notify(act==='verify'?'Verification recorded. You can now publish this review.':'Changes saved successfully.');
  }catch(error){
   const message:string=formatAdminError(error);
   if(editing)setFormError(message);else notify(message);
  }finally{setBusy(false);}
 }

 function move(index:number,delta:number):void{const next:Nav[]=[...links],to:number=index+delta;[next[index],next[to]]=[next[to],next[index]];setNav(next);}
 function beginNewReview():void{setFormError('');setSelected(null);setSlug('');setReview(emptyReview());setEditing(true);}
 function beginEdit(row:Row):void{setFormError('');setSelected(row);setSlug(row.slug);setReview({...emptyReview(),...row.draft.body.en.review,companyName:row.draft.body.en.review?.companyName||''});setEditing(true);}

 return <section className="a-panel a-panel-pad">
  <h2>{section==='reviews'?'Customer Reviews':'Website Navigation'}</h2>
  {rows.error&&<p role="alert">{rows.error}</p>}
  {rows.loading&&<p role="status">Loading…</p>}
  {section==='navigation'?<>
   <p className="a-support">Order and label approved pages across desktop, mobile, and footer. Home and Contact remain visible.</p>
   {links.map((link:Nav,index:number)=><fieldset key={link.key}>
    <legend>{link.key}</legend>
    <label><input name={`nav-${link.key}-visible`} type="checkbox" checked={link.visible} disabled={['home','contact'].includes(link.key)||!hasAccess(actor,'content.update')} onChange={(event:ChangeEvent<HTMLInputElement>)=>setNav(links.map((row:Nav)=>row.key===link.key?{...row,visible:event.target.checked}:row))}/>Visible</label>
    <Field label={`${link.key} display label`}><input name={`nav-${link.key}-label-en`} maxLength={60} value={link.label.en} disabled={!hasAccess(actor,'content.update')} onChange={(event:ChangeEvent<HTMLInputElement>)=>setNav(links.map((row:Nav)=>row.key===link.key?{...row,label:{...row.label,en:event.target.value}}:row))}/></Field>
    <div className="a-register-actions"><Button secondary disabled={index===0||!hasAccess(actor,'content.update')} onClick={()=>move(index,-1)}>Move up</Button><Button secondary disabled={index===links.length-1||!hasAccess(actor,'content.update')} onClick={()=>move(index,1)}>Move down</Button></div>
   </fieldset>)}
   <div className="a-register-actions"><Button disabled={busy||rows.loading||!hasAccess(actor,current?'content.update':'content.create')} onClick={()=>void action('save')}>Save Draft</Button>{current&&<Button secondary disabled={busy||!!nav||!hasAccess(actor,'content.publish')} onClick={()=>confirmAction({title:'Publish navigation?',message:'Are you sure you want to publish these navigation changes to the live website?',confirmLabel:'Publish',onConfirm:()=>action('publish',current)})}>Publish</Button>}</div>
   {current&&<p className="a-support">{STATUS_LABELS[current.status]||current.status}</p>}
  </>:<>
   <p className="a-support">Add the customer and company details, preview the review, then verify genuine customer feedback and publication permission before publishing.</p>
   {hasAccess(actor,'content.create')&&<div className="a-register-actions"><Button onClick={beginNewReview}>New review</Button></div>}
   {rows.data?.map((row:Row)=><article key={row.id}>
    <h3>{row.draft.body.en.review?.name}</h3>
    <p>{row.draft.body.en.review?.companyName||'Company not provided'} · {STATUS_LABELS[row.status]||row.status} · {row.verifiedAt&&row.consentAt?'Verified':'Verification required'}</p>
    <blockquote>{row.draft.body.en.review?.quote.en}</blockquote>
    <div className="a-register-actions">
     <Button secondary disabled={!hasAccess(actor,'content.update')} onClick={()=>beginEdit(row)}>Edit</Button>
     {hasAccess(actor,'content.approve')&&<Button secondary onClick={()=>{setSelected(row);setEditing(false);setConsent(false);setGenuine(false);setEvidence('');}}>Verify permission</Button>}
     <Button secondary disabled={busy||!row.verifiedAt||!row.consentAt||!hasAccess(actor,'content.publish')} onClick={()=>{const published:boolean=row.status==='PUBLISHED';confirmAction({title:published?'Unpublish review?':'Publish review?',message:published?`Are you sure you want to unpublish the review from ${row.draft.body.en.review?.name||'this customer'}?`:`Are you sure you want to publish the review from ${row.draft.body.en.review?.name||'this customer'} to the public website?`,confirmLabel:published?'Unpublish':'Publish',variant:published?'danger':'primary',onConfirm:()=>action(published?'unpublish':'publish',row)});}}>{row.status==='PUBLISHED'?'Unpublish':'Publish'}</Button>
    </div>
   </article>)}
    {editing&&<form className="a-review-editor" noValidate onSubmit={(event:FormEvent<HTMLFormElement>)=>{event.preventDefault();void action('save');}}>
    <Field label="Web Page Link * · lowercase letters, numbers, hyphens"><input name="reviewSlug" required disabled={!!selected} placeholder="e.g. rahman-family-dhaka" value={slug} onChange={(event:ChangeEvent<HTMLInputElement>)=>setSlug(event.target.value)}/></Field>
    <Field label="Customer Name *"><input name="reviewCustomerName" required minLength={2} maxLength={160} placeholder="e.g. Tanvir Rahman" value={review.name} onChange={(event:ChangeEvent<HTMLInputElement>)=>setReview({...review,name:event.target.value})}/></Field>
    <Field label="Company Name *"><input name="reviewCompanyName" required minLength={2} maxLength={160} placeholder="e.g. Rahman Trading Ltd." value={review.companyName} onChange={(event:ChangeEvent<HTMLInputElement>)=>setReview({...review,companyName:event.target.value})}/></Field>
    <Field label="Review Details *"><textarea name="reviewDetails" required minLength={10} maxLength={3000} rows={5} placeholder="Enter the customer's review…" value={review.quote.en} onChange={(event:ChangeEvent<HTMLTextAreaElement>)=>setReview({...review,quote:{...review.quote,en:event.target.value}})}/></Field>
    <Field label="Rating"><select name="reviewRating" value={review.rating} onChange={(event:ChangeEvent<HTMLSelectElement>)=>setReview({...review,rating:Number(event.target.value)})}>{[1,2,3,4,5].map((number:number)=><option key={number} value={number}>{number} Star{number>1?'s':''}</option>)}</select></Field>
    <section className="a-review-preview" aria-live="polite">
     <p className="a-support">Live review preview</p>
     <article><blockquote>{review.quote.en.trim()||'Your review details will appear here.'}</blockquote><p className="a-review-stars" aria-label={`${review.rating} out of 5 stars`}>{'★'.repeat(review.rating)}{'☆'.repeat(5-review.rating)}</p><strong>{review.name.trim()||'Customer Name'}</strong><p>{review.companyName.trim()||'Company Name'}</p></article>
    </section>
    {formError&&<p role="alert" className="a-validation">{formError}</p>}
    <div className="a-register-actions"><button className="a-button" disabled={busy||!hasAccess(actor,selected?'content.update':'content.create')}>{busy?'Saving…':'Save Review Draft'}</button><Button secondary onClick={()=>{setEditing(false);setSelected(null);setFormError('');}}>Cancel</Button></div>
   </form>}
   {selected&&!editing&&hasAccess(actor,'content.approve')&&<div>
    <h3>Verify permission for {selected.draft.body.en.review?.name}</h3>
    <Field label="Consent & source reference *"><textarea name="reviewEvidence" minLength={5} maxLength={1000} placeholder="e.g. WhatsApp confirmation on 12 Dec 2026" value={evidence} onChange={(event:ChangeEvent<HTMLTextAreaElement>)=>setEvidence(event.target.value)}/></Field>
    <label><input name="reviewConsent" type="checkbox" checked={consent} onChange={(event:ChangeEvent<HTMLInputElement>)=>setConsent(event.target.checked)}/>Customer gave permission to publish this review</label>
    <label><input name="reviewGenuine" type="checkbox" checked={genuine} onChange={(event:ChangeEvent<HTMLInputElement>)=>setGenuine(event.target.checked)}/>Verified as a genuine customer review</label>
    <div className="a-register-actions"><Button disabled={busy||!consent||!genuine||evidence.trim().length<5} onClick={()=>void action('verify',selected)}>Record Verification</Button></div>
   </div>}
   {!rows.loading&&!rows.data?.length&&<p className="a-support">No customer reviews yet.</p>}
  </>}
 </section>;
}
