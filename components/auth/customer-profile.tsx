"use client";
import {useEffect,useRef,useState,type FormEvent} from 'react';
import {customerProfileSchema,type CustomerProfile as Profile} from '@/lib/business/customer-profile';

const messages:Record<string,string>={
 AUTHENTICATION_REQUIRED:'Your session has expired. Sign in again to edit your profile.',
 CUSTOMER_ACCOUNT_REQUIRED:'Sign in with a customer account to edit your profile.',
 CURRENT_PASSWORD_REQUIRED:'Enter your current password to set your sign-in email or phone.',
 RECENT_SIGN_IN_REQUIRED:'Sign out and sign in again before setting your sign-in email or phone.',
 EMAIL_IMMUTABLE:'Your sign-in email is already set and cannot be changed.',
 PHONE_IMMUTABLE:'Your sign-in phone number is already set and cannot be changed.',
 PROFILE_CHANGED:'Your profile changed elsewhere. Reload the profile before saving again.',
 CONTACT_UNAVAILABLE:'That email or phone cannot be used. Choose another or contact us.',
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
 const identityChanged=!!draft&&!!profile&&(draft.email.trim().toLowerCase()!==profile.email||customerProfileSchema.shape.phone.safeParse(draft.phone).data!==profile.phone);
 async function save(event:FormEvent){
  event.preventDefault();if(!draft||saving)return;
  setError('');setNotice('');
  const {hasPassword:_,...values}=draft;void _;
  const result=customerProfileSchema.safeParse({...values,currentPassword:password});
  if(!result.success){
   setFields(Object.fromEntries(result.error.issues.map(issue=>[String(issue.path[0]),issue.message])));
   requestAnimationFrame(()=>form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());return;
  }
  setSaving(true);setFields({});
  try{
   const response=await fetch('/api/portal/profile',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(result.data)});
   const data=await response.json();if(!response.ok){if(data.fields)setFields(Object.fromEntries(Object.entries(data.fields).map(([key,value])=>[key,(value as string[])[0]])));throw Error(messages[data.error]||'Could not save your profile. Please try again.');}
   setProfile(data);setDraft(data);setPassword('');onSaved(data.name);setNotice(identityChanged?'Profile saved. Your sign-in details are set and cannot be changed later. Other sessions have been signed out.':'Profile saved.');
  }catch(error){setError(error instanceof TypeError?'Could not connect. Your changes are still here; please try again.':(error as Error).message);}
  finally{setSaving(false);}
 }
 return <section className="security-panel" aria-labelledby="customer-profile-heading">
  <h1 id="customer-profile-heading">Your profile</h1>
  <p className="security-note">Keep your contact details and primary address up to date.</p>
  {error&&<p role="alert" className="notice security-alert">{error}</p>}
  {notice&&<p role="status" className="notice">{notice}</p>}
  {!draft&&!error&&<p role="status">Loading your profile…</p>}
  {draft&&<form ref={form} onSubmit={save} noValidate className="security-card max-w-2xl">
   <fieldset disabled={saving} className="grid">
    {(['name','email','phone','address'] as const).map(key=>{
     const identityLocked=(key==='email'&&!!profile?.email)||(key==='phone'&&!!profile?.phone);
     return <div key={key} className="field">
     <label className="text-sm" htmlFor={'profile-'+key}>{({name:'Full name',email:'Email',phone:'Phone',address:'Primary address'})[key]}{key==='address'?' (optional)':''}</label>
     {key==='address'?<textarea id={'profile-'+key} name={key} autoComplete="street-address" rows={4} maxLength={2000} value={draft[key]} aria-invalid={!!fields[key]} aria-describedby={fields[key]?'profile-'+key+'-error':undefined} onChange={event=>{setDraft({...draft,[key]:event.target.value});setNotice('');}}/>:
      <input id={'profile-'+key} name={key} autoComplete={key==='name'?'name':key==='phone'?'tel':'email'} type={key==='phone'?'tel':key==='email'?'email':'text'} required maxLength={key==='name'?80:key==='email'?254:40} value={draft[key]} disabled={identityLocked} aria-invalid={!!fields[key]} aria-describedby={fields[key]?'profile-'+key+'-error':undefined} onChange={event=>{setDraft({...draft,[key]:event.target.value});setNotice('');}}/>}
     {fields[key]&&<span id={'profile-'+key+'-error'} className="security-note">{fields[key]}</span>}
     {identityLocked&&<span className="security-note">This sign-in detail is set and cannot be changed.</span>}
    </div>})}
    <p className="security-note">Your phone number and email are used to sign in. Each can be set once; contact us if a saved detail needs correction. Issued quotations keep their original contact details.</p>
    {profile?.hasPassword&&<label className="field" htmlFor="profile-password"><span>Current password{identityChanged?' (required to set your sign-in email or phone)':' (only needed when setting a sign-in email or phone)'}</span><input id="profile-password" name="currentPassword" type="password" autoComplete="current-password" maxLength={128} required={identityChanged} value={password} onChange={event=>setPassword(event.target.value)}/></label>}
    {!profile?.hasPassword&&<p className="security-note">To set your email, sign in again within the next five minutes.</p>}
    <div className="security-actions"><button type="submit" className="button button-gold" disabled={saving}>{saving?'Saving…':'Save profile'}</button></div>
   </fieldset>
  </form>}
  {error&&<div className="security-actions"><button type="button" className="button button-outline" disabled={saving} onClick={()=>{setError('');setReload(value=>value+1);}}>Reload profile</button></div>}
 </section>;
}
