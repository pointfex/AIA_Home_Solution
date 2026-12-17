"use client";
import {useEffect,useRef,useState,type FormEvent} from 'react';
import {customerProfileSchema,type CustomerProfile as Profile} from '@/lib/business/customer-profile';
import {BrandedLoading} from '@/components/site/branded-loading';
import {Icon} from '@/components/ui/icon';
import {CustomerHistory} from './customer-history';

const messages:Record<string,string>={
 AUTHENTICATION_REQUIRED:'Your session has expired. Sign in again to edit your profile.',
 CUSTOMER_ACCOUNT_REQUIRED:'Sign in with a customer account to edit your profile.',
 CONTACT_IMMUTABLE:'Email and phone are locked to your account. Contact us if you need help.',
 PROFILE_CHANGED:'Your profile changed elsewhere. Reload the profile before saving again.',
 CONTACT_UNAVAILABLE:'These contact details are unavailable. Contact us for help.',
 CUSTOMER_ARCHIVED:'This customer record is archived. Contact us to update your profile.',
 TRY_AGAIN_LATER:'Too many attempts. Please try again in 15 minutes.',
};
export function CustomerProfile({onSaved}:{onSaved:(name:string)=>void}){
 const [draft,setDraft]=useState<Profile|null>(null);
 const [error,setError]=useState(''),[notice,setNotice]=useState('');
 const [fields,setFields]=useState<Record<string,string>>({}),[saving,setSaving]=useState(false),[reload,setReload]=useState(0);
 const form=useRef<HTMLFormElement>(null);
 useEffect(()=>{
  const controller=new AbortController();
  fetch('/api/portal/profile',{cache:'no-store',signal:controller.signal}).then(async response=>{
   const data=await response.json();if(!response.ok)throw Error(messages[data.error]||'Could not load your profile. Please try again.');
   setDraft(data);setFields({});setNotice('');
  }).catch(error=>{if(error.name!=='AbortError')setError(error.message||'Could not connect. Please try again.');});
  return()=>controller.abort();
 },[reload]);
 async function save(event:FormEvent){
  event.preventDefault();if(!draft||saving)return;
  setError('');setNotice('');
  const {hasPassword:_,...values}=draft;void _;
  const result=customerProfileSchema.safeParse(values);
  if(!result.success){
   setFields(Object.fromEntries(result.error.issues.map(issue=>[String(issue.path[0]),issue.message])));
   requestAnimationFrame(()=>form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());return;
  }
  setSaving(true);setFields({});
  try{
   const response=await fetch('/api/portal/profile',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(result.data)});
   const data=await response.json();if(!response.ok){if(data.fields)setFields(Object.fromEntries(Object.entries(data.fields).map(([key,value])=>[key,(value as string[])[0]])));throw Error(messages[data.error]||'Could not save your profile. Please try again.');}
   setDraft(data);onSaved(data.name);setNotice('Profile saved.');
  }catch(error){setError(error instanceof TypeError?'Could not connect. Your changes are still here; please try again.':(error as Error).message);}
  finally{setSaving(false);}
 }
 return <div className="customer-stack" aria-labelledby="customer-profile-heading">
  <section className="customer-intro">
   <div>
    <div className="customer-intro-kicker">
     <span className="customer-overline">AIA CUSTOMER PORTAL</span>
     <span className="customer-connected-pill">Profile</span>
    </div>
    <h1 id="customer-profile-heading">My Profile</h1>
    <p>Update your name and address and track all your orders, consultations, and quotations.</p>
   </div>
  </section>
  <section className="customer-panel" aria-label="Account details">
   <div className="customer-panel-head">
    <div>
     <p className="customer-overline">ACCOUNT DETAILS</p>
     <h2>Personal &amp; contact information</h2>
    </div>
   </div>
   {error&&<p role="alert" className="notice security-alert">{error}</p>}
   {notice&&<p role="status" className="notice">{notice}</p>}
   {!draft&&!error&&<BrandedLoading compact/>}
   {draft&&<form ref={form} onSubmit={save} noValidate className="customer-profile-form">
    <fieldset disabled={saving} className="customer-profile-grid">
     {(['name','email','phone','address'] as const).map(key=><div key={key} className={`field${key==='address'?' customer-field-wide':''}`}>
      <label className="text-sm" htmlFor={'profile-'+key}>{({name:'Full name',email:'Email',phone:'Phone',address:'Primary address'})[key]}{(key==='address')?' (optional)':''}{(key==='email'||key==='phone')&&<span className="customer-contact-lock" aria-hidden="true"><Icon name="lock"/>Locked</span>}</label>
      {key==='address'?<textarea id={'profile-'+key} name={key} autoComplete="street-address" rows={3} maxLength={2000} value={draft[key]} aria-invalid={!!fields[key]} aria-describedby={fields[key]?'profile-'+key+'-error':undefined} onChange={event=>{setDraft({...draft,[key]:event.target.value});setNotice('');}}/>:
       <input readOnly={key==='email'||key==='phone'} id={'profile-'+key} name={key} autoComplete={key==='name'?'name':key==='phone'?'tel':'email'} type={key==='phone'?'tel':key==='email'?'email':'text'} required={key!=='email'} maxLength={key==='name'?80:key==='email'?254:40} value={draft[key]} aria-invalid={!!fields[key]} aria-describedby={fields[key]?'profile-'+key+'-error':(key==='email'||key==='phone')?'customer-contact-help':undefined} onChange={event=>{setDraft({...draft,[key]:event.target.value});setNotice('');}}/>}
      {fields[key]&&<span id={'profile-'+key+'-error'} className="security-note">{fields[key]}</span>}
     </div>)}
     <p id="customer-contact-help" className="security-note customer-field-wide">Email and phone are locked to your sign-in identity. Contact us if these details need correction.</p>
     <div className="security-actions customer-field-wide"><button type="submit" className="button button-gold" disabled={saving}>{saving?'Saving…':'Save profile'}</button></div>
    </fieldset>
   </form>}
   {error&&<div className="security-actions"><button type="button" className="button button-outline" disabled={saving} onClick={()=>{setError('');setReload(value=>value+1);}}>Reload profile</button></div>}
  </section>
  <CustomerHistory compactHeading requestHref="/request" browseHref="/" dashboardHref="/account" />
 </div>;
}
