"use client";
import {useEffect,useRef,useState,type FormEvent} from 'react';
import {customerProfileSchema,type CustomerProfile as Profile} from '@/lib/business/customer-profile';
import {BrandedLoading} from '@/components/site/branded-loading';
import {Icon} from '@/components/ui/icon';
import {CustomerHistory} from './customer-history';

const messages:Record<string,string>={
 AUTHENTICATION_REQUIRED:'Your session has expired. Sign in again to edit your profile.',
 CUSTOMER_ACCOUNT_REQUIRED:'Sign in with a customer account to edit your profile.',
 CURRENT_PASSWORD_REQUIRED:'Enter your current password to set your sign-in email or phone.',
 RECENT_SIGN_IN_REQUIRED:'Sign out and sign in again before setting your sign-in email or phone.',
 EMAIL_IMMUTABLE:'Your sign-in email is already set and cannot be changed.',
 PHONE_IMMUTABLE:'Your sign-in phone number is already set and cannot be changed.',
 CONTACT_IMMUTABLE:'Email and phone are locked to your account. Contact us if you need help.',
 PROFILE_CHANGED:'Your profile changed elsewhere. Reload the profile before saving again.',
 CONTACT_UNAVAILABLE:'These contact details are unavailable. Contact us for help.',
 CUSTOMER_ARCHIVED:'This customer record is archived. Contact us to update your profile.',
 TRY_AGAIN_LATER:'Too many attempts. Please try again in 15 minutes.',
};

export function CustomerProfile({onSaved}:{onSaved:(name:string)=>void}){
 const [profile,setProfile]=useState<Profile|null>(null),[draft,setDraft]=useState<Profile|null>(null);
 const [password,setPassword]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [fields,setFields]=useState<Record<string,string>>({}),[saving,setSaving]=useState(false),[reload,setReload]=useState(0);
 const form=useRef<HTMLFormElement>(null);
 useEffect(()=>{
  const controller=new AbortController();
  fetch('/api/portal/profile',{cache:'no-store',signal:controller.signal}).then(async response=>{
   const data=await response.json();if(!response.ok)throw Error(messages[data.error]||'Could not load your profile. Please try again.');
   setProfile(data);setDraft(data);setPassword('');setFields({});setNotice('');
  }).catch(error=>{if(error.name!=='AbortError')setError(error.message||'Could not connect. Please try again.');});
  return()=>controller.abort();
 },[reload]);
 const identityChanged=!!draft&&!!profile&&(
  draft.email.trim().toLowerCase()!==profile.email||
  customerProfileSchema.shape.phone.safeParse(draft.phone).data!==profile.phone
 );

 async function save(event:FormEvent){
  event.preventDefault();if(!draft||!profile||saving)return;
  setError('');setNotice('');
  if(identityChanged&&profile.hasPassword&&!password){
   setFields({currentPassword:'Enter your current password to set your sign-in email or phone.'});
   requestAnimationFrame(()=>form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());return;
  }
  const {hasPassword:_,...values}=draft;void _;
  const result=customerProfileSchema.safeParse({...values,...(identityChanged?{currentPassword:password}:{})});
  if(!result.success){
   setFields(Object.fromEntries(result.error.issues.map(issue=>[String(issue.path[0]),issue.message])));
   requestAnimationFrame(()=>form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());return;
  }
  setSaving(true);setFields({});
  try{
   const response=await fetch('/api/portal/profile',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(result.data)});
   const data=await response.json();if(!response.ok){if(data.fields)setFields(Object.fromEntries(Object.entries(data.fields).map(([key,value])=>[key,(value as string[])[0]])));throw Error(messages[data.error]||'Could not save your profile. Please try again.');}
   setProfile(data);setDraft(data);setPassword('');onSaved(data.name);
   setNotice(identityChanged?'Profile saved. Your sign-in details are set and cannot be changed later. Other sessions have been signed out.':'Profile saved.');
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
   {draft&&profile&&<form ref={form} onSubmit={save} noValidate className="customer-profile-form">
    <fieldset disabled={saving} className="customer-profile-grid">
     {(['name','email','phone','address'] as const).map(key=>{
      const identityLocked=(key==='email'&&!!profile.email)||(key==='phone'&&!!profile.phone);
      return <div key={key} className={`field${key==='address'?' customer-field-wide':''}`}>
       <label className="text-sm" htmlFor={'profile-'+key}>
        {({name:'Full name',email:'Email',phone:'Phone',address:'Primary address'})[key]}{key==='address'?' (optional)':''}
        {identityLocked&&<span className="customer-contact-lock" aria-hidden="true"><Icon name="lock"/>Set</span>}
       </label>
       {key==='address'?<textarea id={'profile-'+key} name={key} autoComplete="street-address" rows={3} maxLength={2000} value={draft[key]} aria-invalid={!!fields[key]} aria-describedby={fields[key]?'profile-'+key+'-error':undefined} onChange={event=>{setDraft({...draft,[key]:event.target.value});setNotice('');}}/>:
        <input readOnly={identityLocked} id={'profile-'+key} name={key} autoComplete={key==='name'?'name':key==='phone'?'tel':'email'} type={key==='phone'?'tel':key==='email'?'email':'text'} required maxLength={key==='name'?160:key==='email'?254:40} value={draft[key]} aria-invalid={!!fields[key]} aria-describedby={fields[key]?'profile-'+key+'-error':(key==='email'||key==='phone')?'customer-contact-help':undefined} onChange={event=>{setDraft({...draft,[key]:event.target.value});setNotice('');}}/>}
       {fields[key]&&<span id={'profile-'+key+'-error'} className="security-note">{fields[key]}</span>}
      </div>;
     })}
     <p id="customer-contact-help" className="security-note customer-field-wide">Your sign-in email and phone can each be set once. Contact us if a saved detail needs correction.</p>
     {identityChanged&&profile.hasPassword&&<label className="field customer-field-wide" htmlFor="profile-password">
      <span>Current password</span>
      <input id="profile-password" name="currentPassword" type="password" autoComplete="current-password" maxLength={128} required value={password} aria-invalid={!!fields.currentPassword} aria-describedby={fields.currentPassword?'profile-password-error':undefined} onChange={event=>{setPassword(event.target.value);setFields(current=>({...current,currentPassword:''}));}}/>
      {fields.currentPassword&&<span id="profile-password-error" className="security-note">{fields.currentPassword}</span>}
     </label>}
     {!profile.hasPassword&&identityChanged&&<p className="security-note customer-field-wide">Sign in again within five minutes to set your sign-in email or phone.</p>}
     <div className="security-actions customer-field-wide"><button type="submit" className="button button-gold" disabled={saving}>{saving?'Saving…':'Save profile'}</button></div>
    </fieldset>
   </form>}
   {error&&<div className="security-actions"><button type="button" className="button button-outline" disabled={saving} onClick={()=>{setError('');setReload(value=>value+1);}}>Reload profile</button></div>}
  </section>
  <CustomerHistory compactHeading requestHref="/request" browseHref="/" dashboardHref="/account" />
 </div>;
}
