"use client";
import {useRef,useState,type ChangeEvent,type FormEvent} from 'react';
import type {Locale} from '@/lib/i18n';

type Receipt={reference:string;uploadToken?:string;resumeUploaded?:boolean};
const MAX_CV_BYTES=2*1024*1024;

export function CareerApplication({slug,locale}:{slug:string;locale:Locale}){
 const bn=locale==='bn';
 const key=useRef<string|null>(null);
 const receipt=useRef<Receipt|null>(null);
 const payload=useRef<Record<string,unknown>|null>(null);
 const [file,setFile]=useState<File|null>(null);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState('');
 const [done,setDone]=useState(false);
 const [saved,setSaved]=useState(false);
 const [resumeUploaded,setResumeUploaded]=useState(false);
 const [uploadAvailable,setUploadAvailable]=useState(false);

 async function getReceipt(){
  const response=await fetch('/api/careers',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload.current)});
  const data=await response.json();
  if(!response.ok)throw Error(data.error);
  const nextReceipt=data as Receipt;
  receipt.current=nextReceipt;
  setResumeUploaded(!!nextReceipt.resumeUploaded);
  setUploadAvailable(!!nextReceipt.uploadToken&&!nextReceipt.resumeUploaded);
  setSaved(true);
  return nextReceipt;
 }

 function chooseFile(event:ChangeEvent<HTMLInputElement>){
  const selected=event.target.files?.[0]||null;
  if(!selected){setFile(null);return;}
  if(!selected.name.toLowerCase().endsWith('.pdf')||selected.type!=='application/pdf'){
   setFile(null);event.target.value='';
   setMessage(bn?'শুধুমাত্র PDF ফাইল আপলোড করুন।':'Please upload a PDF file only.');
   return;
  }
  if(selected.size>MAX_CV_BYTES){
   setFile(null);event.target.value='';
   setMessage(bn?'CV ফাইলের আকার সর্বোচ্চ ২ MB হতে পারবে।':'CV must be 2 MB or smaller.');
   return;
  }
  setFile(selected);setMessage('');
 }

 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(busy||done)return;
  const form=new FormData(event.currentTarget);
  if(file&&(file.size>MAX_CV_BYTES||file.type!=='application/pdf'||!file.name.toLowerCase().endsWith('.pdf'))){
   setMessage(bn?'শুধুমাত্র ২ MB-এর মধ্যে PDF ফাইল দিন।':'Choose a PDF file no larger than 2 MB.');return;
  }
  setBusy(true);setMessage('');
  try{
   if(!receipt.current){
    key.current??=crypto.randomUUID();
    payload.current={jobSlug:slug,name:form.get('name'),email:form.get('email'),phone:form.get('phone'),experience:'',consent:form.get('consent')==='on',website:'',idempotencyKey:key.current,...(file?{resumeUpload:true}:{})};
    await getReceipt();
   }
   let note='';
   if(file&&!receipt.current!.resumeUploaded){
    let current=receipt.current!;
    const send=()=>{const data=new FormData();data.set('file',file);return fetch('/api/careers/resume',{method:'POST',headers:{Authorization:'Bearer '+current.uploadToken},body:data});};
    let response=await send();
    if(response.status===403){current=await getReceipt();if(!current.resumeUploaded)response=await send();}
    if(!current.resumeUploaded){
     const result=await response.json();
     if(!response.ok)throw Error(result.error);
     if(result.status==='QUARANTINED')note=bn?' CV নিরাপদে সংরক্ষিত হয়েছে; নিরাপত্তা স্ক্যান সম্পন্ন না হওয়া পর্যন্ত অ্যাডমিন থেকে ডাউনলোড করা যাবে না।':' Your CV was stored securely; it remains unavailable for admin download until security scanning is enabled.';
     receipt.current={...current,resumeUploaded:true,uploadToken:undefined};
     setResumeUploaded(true);
     setUploadAvailable(false);
    }
   }
   setDone(true);
   setMessage((bn?'আবেদন গৃহীত হয়েছে। রেফারেন্স: ':'Application received. Reference: ')+receipt.current!.reference+note);
  }catch{
   setMessage(saved||receipt.current?(bn?'আবেদন সংরক্ষিত হয়েছে। CV আপলোড সম্পন্ন হয়নি; নতুন আবেদন না করে আবার চেষ্টা করুন।':'Application saved. CV upload did not finish; retry without creating a new application.'):(bn?'তথ্য যাচাই করে আবার চেষ্টা করুন; পদটির আবেদন বন্ধ হয়ে থাকতে পারে।':'Check your details and retry; applications for this vacancy may have closed.'));
  }finally{setBusy(false);}
 }

 return <form id="job-application-form" className="request-form" onSubmit={submit} onChange={()=>{if(!busy&&!receipt.current)key.current=null;}}>
  <h2 className="subheading">{bn?'এই পদে আবেদন করুন':'Apply for this role'}</h2>
  <fieldset disabled={busy||done||saved}>
   <label>{bn?'নাম':'Name'}<input name="name" autoComplete="name" required minLength={2} maxLength={160}/></label>
   <label>{bn?'ফোন':'Phone'}<input name="phone" type="tel" autoComplete="tel" required minLength={7} maxLength={40}/></label>
   <label>{bn?'ইমেইল':'Email'}<input name="email" type="email" autoComplete="email" spellCheck={false} required maxLength={254}/></label>
   <label><input name="consent" type="checkbox" required/>{bn?'নিয়োগের জন্য আমার আবেদন ও CV সংরক্ষণ ও পর্যালোচনায় AIA-কে সম্মতি দিচ্ছি।':'I consent to AIA storing and reviewing my application and CV for recruitment.'}</label>
  </fieldset>
  <label>{bn?'CV (PDF, ঐচ্ছিক)':'CV (PDF, optional)'}<input name="resume" type="file" disabled={busy||done||(saved&&(!uploadAvailable||resumeUploaded))} accept=".pdf,application/pdf" onChange={chooseFile}/></label>
  <p className="content-note">{bn?'শুধুমাত্র PDF · সর্বোচ্চ ২ MB। নিরাপত্তা স্ক্যান সম্পন্ন না হওয়া পর্যন্ত CV কোয়ারেন্টাইনে থাকবে।':'PDF only · Maximum 2 MB. CV files remain quarantined until security scanning is enabled.'}</p>
  <button type="submit" disabled={busy||done} className="button button-gold">{busy?(bn?'জমা হচ্ছে…':'Submitting…'):saved?(bn?'CV পুনরায় আপলোড করুন':'Retry CV upload'):(bn?'আবেদন জমা দিন':'Submit application')}</button>
  {message&&<p role="status">{message}</p>}
 </form>;
}
